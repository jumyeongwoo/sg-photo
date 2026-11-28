import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import Catalogue from './Catalogue';
import { EXHIBITION as E } from '../content';
import { CATALOGUE_PAGES } from './pages';

// 졸업전시 도록 보기. 오픈식 시각(E.openingAt) 전에는 카운트다운만 보이고, 이후에 도록이 열린다.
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

const isOpened = () => Date.now() >= Date.parse(E.openingAt);

export default async function CataloguePage() {
  // 요청 시각 기준으로 공개 여부를 정해 첫 화면이 깜빡이지 않게 함 (이후에는 화면에서 1초마다 다시 확인)
  await connection();
  const openedOnServer = isOpened();
  return <Catalogue openedOnServer={openedOnServer} pages={openedOnServer ? CATALOGUE_PAGES : null} />;
}
