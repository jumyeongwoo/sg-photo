import { ImageResponse } from 'next/og';
import { readFile } from 'fs/promises';
import path from 'path';

// edge 런타임으로 폰트 파일(약 3MB)을 fetch(new URL(...))로 번들하면 Edge Function 용량 제한
// (플랜당 2MB)을 넘어 배포가 실패함 — Node 런타임 + fs로 읽으면 이 제한이 적용되지 않음.
const FONTS_DIR = path.join(process.cwd(), 'app/api/studio-share-image/fonts');

// 카카오톡 공유 카드용 이미지를 즉석에서 그려줌 — 검은 배경에 흰 글씨로 주차 제목과,
// 그 아래 더 작은 글씨로 공유 대상 학년을 보여줌. 쿼리스트링으로 내용만 받아 그림.
// 카카오톡 피드 카드는 2:1 비율이 아니면 썸네일이 확대/크롭되어 보이므로 800x400으로 고정.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const week = searchParams.get('week') || '이번 주';
  const subtitle = searchParams.get('subtitle') || '';

  const [bold, medium] = await Promise.all([
    readFile(path.join(FONTS_DIR, 'Pretendard-Bold.otf')),
    readFile(path.join(FONTS_DIR, 'Pretendard-Medium.otf')),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#000000',
          padding: '50px',
          textAlign: 'center',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', fontFamily: 'Pretendard', fontWeight: 700, fontSize: 46, color: '#ffffff', lineHeight: 1.35 }}>
          <span>{week} 스튜디오</span>
          <span>스케줄 안내</span>
        </div>
        {subtitle && (
          <div style={{ fontFamily: 'Pretendard', fontWeight: 500, fontSize: 26, color: '#b3b3b3', marginTop: 20 }}>{subtitle}</div>
        )}
      </div>
    ),
    {
      width: 800,
      height: 400,
      fonts: [
        { name: 'Pretendard', data: bold, weight: 700, style: 'normal' },
        { name: 'Pretendard', data: medium, weight: 500, style: 'normal' },
      ],
    }
  );
}
