import { NextResponse } from 'next/server';
import { del, head } from '@vercel/blob';
import {
  describeError, resolveDateFolder, resolveDateTimeLabel, sanitizeSegment,
  dsmCreateShareLink, dsmCountFiles, dsmUploadFromBlobWithRetry, withNasSession,
  resolveTargetFolder, filenamePrefixFor, extOf, timestampForFilename, destFilenameFor,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
// 큰 파일(Blob에서 내려받아 NAS로 중계하는 이 단계)도 시간 안에 끝날 수 있게
// 300초로 늘림(기존 60초는 큰 파일엔 짧음). dsmUpload가 스트리밍으로 중계해서
// 메모리는 더 이상 파일 크기에 안 묶이지만, vercel.json 메모리를 Pro 플랜 최대치
// (3009MB)로 맞춰서 여유분을 최대한 둠.
export const maxDuration = 300;

// 브라우저가 nas-upload-blob-token으로 받은 권한으로 Vercel Blob에 파일을 직접 올린 뒤,
// 그 Blob URL만 여기로 보내면: 이 서버가 Blob에서 파일을 내려받아(서버→서버 요청이라
// Vercel 함수의 "들어오는 요청 본문" 크기 제한과 무관함) NAS에 올리고, 끝나면 임시
// Blob은 지움. 작은 JSON 요청 하나만 우리 서버리스 함수를 거치고, 실제 파일 바이트는
// 메모리에 담기지 않고 받는 즉시 NAS로 그대로 흘려보내므로(dsmUpload) RAW 파일처럼
// 큰 파일도 메모리 걱정 없이 처리됨.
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
    seq?: string;
  } | null;
  const blobUrl = String(body?.blob_url || '');
  const filename = String(body?.filename || '');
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
    // 파일 크기는 다운로드 응답의 content-length 헤더로 재지 않음 — Blob 응답이
    // 압축(Content-Encoding)되어 오면 fetch가 압축을 푼 뒤 그 헤더를 지워버려서 크기를
    // 못 읽는 경우가 실제로 있었음(운영에서 "파일 크기를 확인할 수 없습니다" 에러 발생).
    // head()는 Blob 메타데이터 API를 직접 조회해서 전송 방식과 무관하게 정확한 바이트
    // 수를 돌려줌.
    const blobInfo = await head(blobUrl);
    const fileSize = blobInfo.size;

    // 파일 스트림은 nas-upload-blob-token으로 Blob에 올린 결과를 Blob URL로만 갖고 있다가,
    // dsmUploadFromBlobWithRetry 안에서 시도마다 새로 fetch(blobUrl)해서 씀 — 한 번 읽으면
    // 재사용 불가능한 스트림을 미리 열어두면 재시도가 아예 불가능해지므로(응답 본문이 이미
    // 소비된 뒤라서), 여기서는 fetch하지 않고 Blob URL과 크기만 넘김.
    const result = await withNasSession(nasUrl, account, password, async (sid) => {
      const seqNumber = explicitSeq ? Number(explicitSeq) : (await dsmCountFiles(nasUrl, sid, targetFolder, filenamePrefixFor(kind))) + 1;
      const seq = String(seqNumber).padStart(3, '0');
      const destFilename = destFilenameFor(kind, mode, seq, extOf(filename), timestampForFilename(), representativeName, category);
      await dsmUploadFromBlobWithRetry(nasUrl, sid, targetFolder, blobUrl, fileSize, destFilename);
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
  }
}
