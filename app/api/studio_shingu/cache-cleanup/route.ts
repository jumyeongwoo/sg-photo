import { NextResponse } from 'next/server';
import { cleanupFinalPhotoCache, cleanupOrphanedUploadBlobs, describeError } from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Vercel Cron(vercel.json)이 하루 한 번 호출 — 최종JPG 캐시(nas-photo 참고) 중 3일 지난
// 것과, NAS 중계용으로 올렸다가 중계 함수가 죽는 바람에(예: 메모리 부족) 못 지워지고
// 남은 임시 업로드 블롭(한 시간 넘은 것만)을 지워서 Blob 용량이 계속 쌓이지 않게 함.
// CRON_SECRET을 설정해두면(선택) 그 값으로만 호출을 허용하고, 설정 안 했으면(이
// 환경변수를 안 만들었으면) 그냥 통과시킴.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: '권한이 없습니다.' }, { status: 401 });
  }
  try {
    const [finalPhotoCache, orphanedUploads] = await Promise.all([
      cleanupFinalPhotoCache(),
      cleanupOrphanedUploadBlobs(),
    ]);
    return NextResponse.json({ finalPhotoCache, orphanedUploads });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
