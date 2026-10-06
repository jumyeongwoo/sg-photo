import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '관리 | 스튜디오 신구',
};

export default function StudioShinguLayout({ children }: { children: React.ReactNode }) {
  return children;
}
