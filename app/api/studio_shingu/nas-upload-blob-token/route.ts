import { NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';

export const runtime = 'nodejs';

// 클라이언트가 Vercel Blob에 파일을 직접 올리기 전에 거치는 토큰 발급 단계. 실제 파일
// 바이트는 이 서버리스 함수를 거치지 않고 브라우저에서 Blob으로 곧장 올라가므로, RAW
// 카메라 파일처럼 큰 파일도 Vercel 함수의 요청 본문 4.5MB 제한에 안 걸림. Blob에 올라간
// 뒤 실제 NAS 업로드는 클라이언트가 nas-upload-blob을 따로 호출해서 처리함(여기서는
// onUploadCompleted 웹훅에 기대지 않음 — 배포 URL이 필요해서 로컬/미리보기 환경에서
// 타이밍이 불안정할 수 있음).
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: ['image/*', 'application/octet-stream'],
        // 200MB로 걸어뒀던 제한을 없앰 — Vercel Blob이 허용하는 최댓값(5TB)으로 열어둠.
        // 큰 파일은 클라이언트의 upload() 호출에서 multipart: true로 나눠서 올림.
        maximumSizeInBytes: 5 * 1024 * 1024 * 1024 * 1024,
        addRandomSuffix: true,
      }),
      onUploadCompleted: async () => { /* NAS 업로드는 nas-upload-blob이 별도로 처리 */ },
    });
    return NextResponse.json(jsonResponse);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : '업로드 토큰 발급에 실패했습니다.' }, { status: 400 });
  }
}
