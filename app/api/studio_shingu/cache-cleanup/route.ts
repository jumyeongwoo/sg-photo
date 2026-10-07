import { NextResponse } from 'next/server';
import { cleanupFinalPhotoCache, describeError } from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Vercel Cron(vercel.json)이 하루 한 번 호출 — 최종JPG 캐시(nas-photo 참고) 중 3일 지난
// 것만 실제로 지워서 Blob 용량이 계속 쌓이지 않게 함. CRON_SECRET을 설정해두면(선택) 그
// 값으로만 호출을 허용하고, 설정 안 했으면(이 환경변수를 안 만들었으면) 그냥 통과시킴.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: '권한이 없습니다.' }, { status: 401 });
  }
  try {
    const result = await cleanupFinalPhotoCache();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
