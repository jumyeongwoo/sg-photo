import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import PushNotificationManager from '@/components/PushNotificationManager';

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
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
    <html lang="ko" className={`${inter.variable} h-full antialiased`}>
      <head>
        {/* 1. 애플(iOS)용 PWA 설정 */}
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="신구대학교 사진영상콘텐츠과" />
        
        {/* 2. 안드로이드용 PWA 및 전체화면 설정 */}
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#17130E" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>

      <body className={`${jetbrainsMono.variable} min-h-full flex flex-col`}>
        {/* 모든 페이지에서 알림 구독을 관리하는 매니저 컴포넌트 */}
        <PushNotificationManager />
        
        {children}
      </body>
    </html>
  );
}