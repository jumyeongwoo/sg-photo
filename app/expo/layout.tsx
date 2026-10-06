import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '예약 조회 | 스튜디오 신구',
  description: '대표자명과 전화번호로 촬영 진행 상황을 확인하고, 완성된 사진을 받아보세요.',
};

export default function ExpoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
