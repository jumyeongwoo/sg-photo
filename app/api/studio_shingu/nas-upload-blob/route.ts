import { NextResponse } from 'next/server';
import { del } from '@vercel/blob';
import {
  describeError, resolveDateFolder, resolveDateTimeLabel, sanitizeSegment,
  dsmCreateShareLink, dsmCountFiles, dsmRelayFromBlobViaDownloadStation, withNasSession,
  resolveTargetFolder, filenamePrefixFor, extOf, timestampForFilename, destFilenameFor,
} from '@/lib/studioShinguNas';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';
// 실제 파일 전송은 NAS가 Blob URL에서 직접 받아오고(Download Station) 이 함수는 그
// 작업이 끝날 때까지 짧게짧게 상태만 확인하므로, 300초면 대부분의 파일은 충분함.
export const maxDuration = 300;

// 브라우저가 nas-upload-blob-token으로 받은 권한으로 Vercel Blob에 파일을 직접 올린 뒤,
// 그 Blob URL만 여기로 보내면: 이 서버가 그 URL을 NAS에게 넘겨서 NAS가 직접 받아오게
// 하고(Download Station), 다 받으면 임시 Blob은 지움. 예전엔 이 서버가 Blob에서 받은
// 바이트를 NAS로 그대로 중계(스트리밍)했는데, 전송에 몇 분 걸리는 큰 파일에서 Vercel의
// outbound 연결이 중간에 끊겨 실패하는 문제가 있었음 — NAS가 직접 끌어오게 하면 그 긴
// 전송 연결을 Vercel이 들고 있지 않아도 되므로 파일 크기/전송 시간과 무관해짐.
export async function POST(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다. Vercel 환경변수(STUDIO_SHINGU_NAS_URL / STUDIO_SHINGU_NAS_ACCOUNT / STUDIO_SHINGU_NAS_PASSWORD / STUDIO_SHINGU_NAS_RAW_FOLDER)를 먼저 등록해주세요.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    blob_url?: string; filename?: string; kind?: string; mode?: string; category?: string;
    representative_name?: string; phone?: string; reservation_date?: string; reservation_label?: string;
    seq?: string; queue_id?: number;
  } | null;
  const blobUrl = String(body?.blob_url || '');
  const filename = String(body?.filename || '');
  // 클라이언트가 nas-upload-queue-join/status로 대기열 자리를 받은 뒤에만 넘어오는 id —
  // 실제 중계가 끝나면(성공/실패 모두) 그 대기열 행을 지우고 걸린 시간을 평균 처리 시간에
  // 반영해서, 다음 사람들 예상 대기시간 계산에 쓰이게 함.
  const queueId = Number.isFinite(Number(body?.queue_id)) ? Number(body?.queue_id) : null;
  const relayStartedAt = Date.now();
  // 여러 장을 한꺼번에 병렬로 올릴 때, 매번 "지금 몇 장 있나" 세어서 번호를 매기면 두 요청이
  // 동시에 같은 번호를 매겨버릴 수 있음(경쟁 조건) — 그래서 클라이언트가 업로드 시작 전에
  // nas-upload-count로 시작 번호를 미리 받아와 파일마다 겹치지 않는 번호를 계산해 넘겨주면
  // 그 번호를 그대로 씀. 안 주면(예: 다른 호출부가 아직 없는 경우) 기존처럼 그때그때 세서 매김.
  const explicitSeq = body?.seq && /^\d+$/.test(body.seq) ? body.seq : null;
  const kind = body?.kind === 'psd' ? 'psd' : body?.kind === 'print' ? 'print' : body?.kind === 'final' ? 'final' : 'raw';
  const mode = body?.mode === 'folder' ? 'folder' : 'select';
  // 인화PSD/최종JPG에만 쓰는 인화 구분(4x6/A4/여권신분증 등) — 파일명에 섞여 들어가므로 경로 조작 방지용으로 정제.
  const category = (kind === 'print' || kind === 'final') && body?.category ? sanitizeSegment(body.category) : undefined;
  const representativeName = String(body?.representative_name || '');
  const phone = String(body?.phone || '');
  const reservationDate = resolveDateFolder(String(body?.reservation_date || ''));
  const reservationLabel = resolveDateTimeLabel(String(body?.reservation_label || ''));
  if (!blobUrl || !filename) {
    return NextResponse.json({ error: '업로드된 파일 정보가 없습니다.' }, { status: 400 });
  }
  if (!representativeName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 만들 수 없습니다.' }, { status: 400 });
  }

  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }
  const { targetFolder, shareFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);

  try {
    // Blob URL만 NAS에게 넘겨서 NAS가 직접 받아오게 함(Download Station) — 실제 파일
    // 전송은 NAS 자신의 네트워크로 진행되므로 이 함수는 긴 연결을 들고 있지 않음.
    const result = await withNasSession(nasUrl, account, password, async (sid) => {
      const seqNumber = explicitSeq ? Number(explicitSeq) : (await dsmCountFiles(nasUrl, sid, targetFolder, filenamePrefixFor(kind))) + 1;
      const seq = String(seqNumber).padStart(3, '0');
      const destFilename = destFilenameFor(kind, mode, seq, extOf(filename), timestampForFilename(), representativeName, category);
      await dsmRelayFromBlobViaDownloadStation(nasUrl, sid, targetFolder, blobUrl, destFilename);
      const url = await dsmCreateShareLink(nasUrl, sid, shareFolder);
      return { url, count: seqNumber };
    });
    return NextResponse.json({ path: targetFolder, url: result.url, count: result.count });
  } catch (err) {
    console.error('[nas-upload-blob]', describeError(err));
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    // 지우기 실패해도 조용히 무시 — 임시 Blob이 좀 남아도 NAS 업로드 결과 자체엔 영향 없음.
    await del(blobUrl).catch(() => {});
    if (queueId !== null) {
      await supabase.rpc('studio_shingu_release_upload_slot', { p_id: queueId, p_duration_ms: Date.now() - relayStartedAt }).then(() => {}, () => {});
    }
  }
}
