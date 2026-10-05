import { NextResponse } from 'next/server';
import { describeError, dsmLogin, dsmLogout, dsmCreateShareLink } from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 30;

// 헤더의 "NAS 폴더" 버튼이 쓰는 주소. 클릭하면 DSM 로그인 화면을 거치지 않고 바로 RAW
// 베이스 폴더가 열리게, 서버가 환경변수 계정으로 로그인해서 그 폴더의 공유 링크를 만들고
// 그쪽으로 리다이렉트함(NAS 계정 정보 자체는 브라우저에 노출되지 않음).
export async function GET() {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!nasUrl || !account || !password || !baseFolder) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    const url = await dsmCreateShareLink(nasUrl, sid, baseFolder);
    return NextResponse.redirect(url);
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
