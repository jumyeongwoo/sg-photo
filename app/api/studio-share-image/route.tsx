import { ImageResponse } from 'next/og';

// 카카오톡 공유 카드용 이미지를 즉석에서 그려줌 — 검은 배경에 흰 글씨로 주차 제목과,
// 그 아래 더 작은 글씨로 공유 대상 학년을 보여줌. 쿼리스트링으로 내용만 받아 그림.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const title = searchParams.get('title') || '스튜디오 스케줄 안내';
  const subtitle = searchParams.get('subtitle') || '';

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
          padding: '80px',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 64, fontWeight: 800, color: '#ffffff', lineHeight: 1.35 }}>{title}</div>
        {subtitle && (
          <div style={{ fontSize: 34, fontWeight: 500, color: '#b3b3b3', marginTop: 28 }}>{subtitle}</div>
        )}
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
