import { NextResponse } from 'next/server';
import {
  resolveDateFolder, resolveDateTimeLabel, describeError,
  dsmListFilePaths, resolveTargetFolder, filenamePrefixFor, withNasSession,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 30;

// 인수 탭 "사진 확인" 모달과, 관리 페이지의 다운로드 모달(원본 셀렉/보정PSD/인화PSD/최종JPG)이
// 처음 열릴 때 호출 — 해당 폴더 안의 파일명 목록만 가져옴(실제 바이트는 nas-photo/nas-download가
// 한 장씩 또는 묶어서 따로 내려줌). kind/mode를 안 주면 기존 "사진 확인" 모달과 그대로 호환되게
// final/select로 기본값을 둠.
export async function GET(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const { searchParams } = new URL(req.url);
  const kindParam = searchParams.get('kind');
  const kind = kindParam === 'psd' ? 'psd' : kindParam === 'print' ? 'print' : kindParam === 'raw' ? 'raw' : 'final';
  const mode = searchParams.get('mode') === 'folder' ? 'folder' : 'select';
  const representativeName = searchParams.get('representative_name') || '';
  const phone = searchParams.get('phone') || '';
  const reservationDate = resolveDateFolder(searchParams.get('reservation_date') || '');
  const reservationLabel = resolveDateTimeLabel(searchParams.get('reservation_label') || '');
  if (!representativeName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 찾을 수 없습니다.' }, { status: 400 });
  }

  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }
  const { targetFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);

  try {
    const files = await withNasSession(nasUrl, account, password, async (sid) => {
      const paths = await dsmListFilePaths(nasUrl, sid, targetFolder, filenamePrefixFor(kind));
      return paths.map(p => p.split('/').pop() || '').filter(Boolean).sort();
    });
    return NextResponse.json({ files });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
