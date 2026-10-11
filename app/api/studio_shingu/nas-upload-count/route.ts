import { NextResponse } from 'next/server';
import {
  describeError, resolveDateFolder, resolveDateTimeLabel,
  dsmCountFiles, withNasSession, resolveTargetFolder, filenamePrefixFor,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 30;

// 여러 장을 한꺼번에 병렬로 NAS에 올리기 전에, 지금 그 폴더에 이미 몇 장 있는지 딱 한 번만
// 세어서 돌려주는 라우트 — 클라이언트가 이 값을 기준으로 파일마다 겹치지 않는 번호를 미리
// 계산해 nas-upload-blob에 넘기면, 각 업로드 요청이 매번 다시 세지 않고도(경쟁 조건 없이)
// 병렬로 처리될 수 있음.
export async function POST(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    kind?: string; mode?: string; representative_name?: string; phone?: string;
    reservation_date?: string; reservation_label?: string;
  } | null;
  const kind = body?.kind === 'psd' ? 'psd' : body?.kind === 'print' ? 'print' : body?.kind === 'final' ? 'final' : 'raw';
  const mode = body?.mode === 'folder' ? 'folder' : 'select';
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

  try {
    const count = await withNasSession(nasUrl, account, password, (sid) => dsmCountFiles(nasUrl, sid, targetFolder, filenamePrefixFor(kind)));
    return NextResponse.json({ count });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
