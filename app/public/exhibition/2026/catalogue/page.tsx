import type { Metadata, Viewport } from 'next';
import Catalogue from './Catalogue';
import { EXHIBITION as E } from '../content';

// 졸업전시 도록 보기. 링크로 들어오면 바로 열린다 (초대장은 오픈식까지 카운트다운 유지).
export const metadata: Metadata = {
  metadataBase: new URL(E.siteUrl),
  title: `${E.title} · 작품집 | ${E.hostKo}`,
  description: `${E.hostKo} ${E.year} 졸업전시회 「${E.title}」 도록`,
  alternates: { canonical: E.catalogue.path },
  openGraph: {
    type: 'website',
    url: E.catalogue.path,
    title: `${E.hostKo} ${E.year} 졸업전시회 도록`,
    description: `${E.hostKo} · ${E.periodText} · ${E.venueName}`,
    images: [{ url: E.ogImage, width: 1200, height: 630, alt: `${E.title} ${E.year} 졸업전시회` }],
    locale: 'ko_KR',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${E.hostKo} ${E.year} 졸업전시회 도록`,
    images: [E.ogImage],
  },
};

export const viewport: Viewport = {
  themeColor: '#efeeea',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// PDF 임시 주소는 /api/exhibition/2026/catalogue 에서 받는다.
export default function CataloguePage() {
  return <Catalogue />;
}
