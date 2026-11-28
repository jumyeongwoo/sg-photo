import type { Metadata, Viewport } from 'next';
import { existsSync } from 'node:fs';
import path from 'node:path';
import Invitation from './Invitation';
import { EXHIBITION } from '../content';

// 외부 공개용 졸업전시 초대장. 로그인 없이 누구나 볼 수 있고, 카카오톡·SNS 공유 미리보기가 잘 나오도록 메타데이터를 채운다.
export const metadata: Metadata = {
  metadataBase: new URL(EXHIBITION.siteUrl),
  // 브라우저 탭 제목. 카카오톡·SNS 미리보기 제목은 아래 openGraph.title
  title: `${EXHIBITION.title} | ${EXHIBITION.hostKo}`,
  description: `${EXHIBITION.periodText} · ${EXHIBITION.venueName} (${EXHIBITION.venueAddress})`,
  alternates: { canonical: EXHIBITION.path },
  openGraph: {
    type: 'website',
    url: EXHIBITION.path,
    title: `${EXHIBITION.hostKo} ${EXHIBITION.year} 졸업전시회`,
    description: `${EXHIBITION.periodText} · ${EXHIBITION.venueName}`,
    images: [{ url: EXHIBITION.ogImage, width: 1200, height: 630, alt: `${EXHIBITION.title} ${EXHIBITION.year} 졸업전시회` }],
    locale: 'ko_KR',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${EXHIBITION.hostKo} ${EXHIBITION.year} 졸업전시회`,
    description: `${EXHIBITION.periodText} · ${EXHIBITION.venueName}`,
    images: [EXHIBITION.ogImage],
  },
};

export const viewport: Viewport = {
  themeColor: '#f6f5f2',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// 갤러리 은 원본 로고(public/exhibition/2026/gallery-eun.png)를 올려두면 자동으로 그 파일을 씀
const GALLERY_LOGO = '/exhibition/2026/gallery-eun.png';
const hasGalleryLogo = existsSync(path.join(process.cwd(), 'public', GALLERY_LOGO));

export default function InvitationPage() {
  return <Invitation galleryLogo={hasGalleryLogo ? GALLERY_LOGO : undefined} />;
}
