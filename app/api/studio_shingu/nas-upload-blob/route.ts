import { NextResponse } from 'next/server';
import { del } from '@vercel/blob';
import {
  describeError, resolveDateFolder, resolveDateTimeLabel, sanitizeSegment,
  dsmCreateShareLink, dsmCountFiles, dsmUpload, withNasSession,
  resolveTargetFolder, filenamePrefixFor, extOf, timestampForFilename, destFilenameFor,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
// 업로드 용량 제한을 풀면서 큰 파일(Blob에서 내려받아 NAS로 올리는 이 중계 단계)도
// 시간 안에 끝날 수 있게 300초로 늘림(기존 60초는 큰 파일엔 짧음). 메모리는
// vercel.json에서 이 플랜(Hobby)이 허용하는 최대치인 2048MB로 맞춰둠.
export const maxDuration = 300;

// 브라우저가 nas-upload-blob-token으로 받은 권한으로 Vercel Blob에 파일을 직접 올린 뒤,
// 그 Blob URL만 여기로 보내면: 이 서버가 Blob에서 파일을 내려받아(서버→서버 요청이라
// Vercel 함수의 "들어오는 요청 본문" 크기 제한과 무관함) NAS에 올리고, 끝나면 임시
// Blob은 지움. 작은 JSON 요청 하나만 우리 서버리스 함수를 거치므로 RAW 파일처럼 큰
// 파일도 안전하게 처리됨.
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
    const blobRes = await fetch(blobUrl);
    if (!blobRes.ok) throw new Error('임시 저장소에서 파일을 가져오지 못했습니다.');
    const fileBlob = await blobRes.blob();

    const result = await withNasSession(nasUrl, account, password, async (sid) => {
      const seqNumber = explicitSeq ? Number(explicitSeq) : (await dsmCountFiles(nasUrl, sid, targetFolder, filenamePrefixFor(kind))) + 1;
      const seq = String(seqNumber).padStart(3, '0');
      const destFilename = destFilenameFor(kind, mode, seq, extOf(filename), timestampForFilename(), representativeName, category);
      await dsmUpload(nasUrl, sid, targetFolder, fileBlob, destFilename);
      const url = await dsmCreateShareLink(nasUrl, sid, shareFolder);
      return { url, count: seqNumber };
    });
    return NextResponse.json({ path: targetFolder, url: result.url, count: result.count });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    // 지우기 실패해도 조용히 무시 — 임시 Blob이 좀 남아도 NAS 업로드 결과 자체엔 영향 없음.
    await del(blobUrl).catch(() => {});
  }
}
