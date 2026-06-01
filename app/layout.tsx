import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "신구대학교 사진영상콘텐츠과",
  description: "신구대학교 사진영상콘텐츠과 기자재 및 스튜디오 예약 시스템",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${inter.variable} h-full antialiased`}
    >
      <head>
        {/* 🔥 사파리용 아이콘 및 앱 설정 */}
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="신구대학교 사진영상콘텐츠과" />
      </head>
      {/* 🔥 기존 body 클래스 유지 */}
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}