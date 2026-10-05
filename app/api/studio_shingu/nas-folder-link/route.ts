import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

// 헤더의 "NAS 폴더" 버튼이 쓰는 주소. 공유 링크로 보내면 File Station 전체가 아니라
// 그 폴더 하나만 보여주는 공유 페이지(sharing/...)로 들어가서 탐색이 불편하다는 피드백으로,
// 그냥 NAS 로그인 페이지(STUDIO_SHINGU_NAS_URL)를 새 탭으로 열어서 평소처럼 직접
// 로그인해 들어가게 함.
export async function GET() {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  if (!nasUrl) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }
  return NextResponse.redirect(nasUrl);
}
