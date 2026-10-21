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
        // "무제한"으로 열었다가(5TB) nas-upload-blob이 Blob 응답 전체를 메모리에 올려서
        // NAS로 중계하는 구조라 큰 파일에서 "instance was killed because it ran out of
        // available memory"로 바로 터짐. 그 라우트 메모리를 vercel.json에서 이 플랜
        // (Hobby) 최대치인 2048MB로 올려도 파일 하나를 통째로 메모리에 올리는 구조는 안
        // 바뀌므로, 인코딩 중 복사까지 감안해 그 한도 안에서 안전한 512MB로 둠(기존
        // 200MB보다 2.5배).
        maximumSizeInBytes: 512 * 1024 * 1024,
        addRandomSuffix: true,
      }),
      onUploadCompleted: async () => { /* NAS 업로드는 nas-upload-blob이 별도로 처리 */ },
    });
    return NextResponse.json(jsonResponse);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : '업로드 토큰 발급에 실패했습니다.' }, { status: 400 });
  }
}
