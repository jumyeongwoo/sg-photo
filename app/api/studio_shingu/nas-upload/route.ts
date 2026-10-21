import { NextResponse } from 'next/server';
import {
  describeError, resolveDateFolder, resolveDateTimeLabel, sanitizeSegment,
  dsmLogin, dsmLogout, dsmListFilePaths, dsmDeletePaths, resolveTargetFolder, filenamePrefixFor,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 실제 업로드는 nas-upload-blob(+ 토큰 발급용 nas-upload-blob-token)이 맡음 — 브라우저가
// Vercel Blob에 직접 올린 뒤 그 URL만 서버로 넘겨서, 이 라우트가 올라가는 Vercel 서버리스
// 함수의 요청 본문 4.5MB 제한(RAW 파일 같은 큰 파일에서 걸림)을 피해감. 이 라우트는 이제
// 업로드한 파일을 지우는 것만 담당.

// 이미 올라간 파일을 전부 삭제(업로드 초기화)하기 위함 — 셀렉/전체 중 고른 쪽 폴더의 파일만 지움.
export async function DELETE(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    kind?: string; mode?: string; category?: string; representative_name?: string; phone?: string;
    reservation_date?: string; reservation_label?: string;
  } | null;
  const kind = body?.kind === 'psd' ? 'psd' : body?.kind === 'print' ? 'print' : body?.kind === 'final' ? 'final' : 'raw';
  const mode = body?.mode === 'folder' ? 'folder' : 'select';
  // 인화 구분별로 삭제할 때만 씀(예: 인화PSD/최종JPG의 "A4" 구분만 지우기) — 안 주면 그
  // kind의 파일을 전부 지움(기존 동작 그대로).
  const category = (kind === 'print' || kind === 'final') && body?.category ? sanitizeSegment(body.category) : undefined;
  const representativeName = String(body?.representative_name || '');
  const phone = String(body?.phone || '');
  const reservationDate = resolveDateFolder(String(body?.reservation_date || ''));
  const reservationLabel = resolveDateTimeLabel(String(body?.reservation_label || ''));
  if (!representativeName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 찾을 수 없습니다.' }, { status: 400 });
  }

  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }
  const { targetFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    // 보정PSD/인화PSD는 같은 "보정" 폴더를 쓰므로, 접두사로 걸러야 서로 안 건드림.
    const prefix = filenamePrefixFor(kind);
    let paths = await dsmListFilePaths(nasUrl, sid, targetFolder, prefix);
    if (category && prefix) {
      const categoryPrefix = `${prefix}${category}_`;
      paths = paths.filter(p => (p.split('/').pop() || '').startsWith(categoryPrefix));
    }
    await dsmDeletePaths(nasUrl, sid, paths);
    return NextResponse.json({ deleted: paths.length });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
