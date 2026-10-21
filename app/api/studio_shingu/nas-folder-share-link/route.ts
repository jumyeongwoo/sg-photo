import { NextResponse } from 'next/server';
import {
  resolveDateFolder, resolveDateTimeLabel, describeError,
  dsmCreateShareLink, resolveTargetFolder, withNasSession,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 30;

// 관리 페이지(스태프용)의 원본/최종/인화 다운로드 버튼이 쓰는 주소 — 실제 파일 바이트를
// 우리 Vercel 서버가 중계하지 않고, NAS 공유 링크만 만들어서 돌려줌. 스태프가 그 링크를
// 새 탭으로 열어서 NAS에서 직접 받으면(로그인 한 번 필요할 수 있음), 큰 원본/PSD 파일이
// Vercel을 안 거쳐서 Fast Origin Transfer 사용량이 쌓이지 않음. 방문자용 /expo 페이지는
// 로그인 없이 바로 받아야 해서 이 방식을 안 쓰고 기존 nas-download(서버 중계)를 그대로 씀.
export async function GET(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const { searchParams } = new URL(req.url);
  const kindParam = searchParams.get('kind');
  const kind = kindParam === 'psd' ? 'psd' : kindParam === 'print' ? 'print' : kindParam === 'final' ? 'final' : 'raw';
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
  const { shareFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);

  try {
    const url = await withNasSession(nasUrl, account, password, (sid) => dsmCreateShareLink(nasUrl, sid, shareFolder));
    return NextResponse.json({ url });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
