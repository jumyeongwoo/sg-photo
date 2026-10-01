import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "포트폴리오 | 신구대학교 사진영상콘텐츠과",
  description: "신구대학교 사진영상콘텐츠과 학생들의 사진·영상 작품을 소개하는 포트폴리오 갤러리입니다.",
};

export default function PortfolioLayout({ children }: { children: React.ReactNode }) {
  return children;
}
