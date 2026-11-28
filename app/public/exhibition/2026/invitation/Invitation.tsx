"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import { EXHIBITION as E } from '../content';
import { Countdown, GalleryMark, Star, phaseAt, useNow } from '../shared';
import styles from './invitation.module.css';

declare global {
  interface Window {
    Kakao?: {
      init: (key: string) => void;
      isInitialized: () => boolean;
      Share: { sendDefault: (settings: Record<string, unknown>) => void };
    };
  }
}

const KAKAO_JS_KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;

/* ───────────── 지도 앱 아이콘 ───────────── */
function NaverMapIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#03C75A" />
      <path d="M14 13h7.2l6 9.3V13H34v22h-7.2l-6-9.3V35H14z" fill="#fff" />
    </svg>
  );
}

function KakaoMapIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#FEE500" />
      <path d="M24 9.5c-6.4 0-11.5 5-11.5 11.3 0 7.9 9.4 16.4 10.6 17.5.5.4 1.3.4 1.8 0 1.2-1.1 10.6-9.6 10.6-17.5C35.5 14.5 30.4 9.5 24 9.5z" fill="#3C1E1E" />
      <circle cx="24" cy="20.8" r="4.4" fill="#FEE500" />
    </svg>
  );
}

function GoogleMapIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#fff" />
      <defs>
        <clipPath id="gmPin">
          <path d="M24 8c-6.9 0-12.5 5.4-12.5 12.2 0 8.6 10.3 17.9 11.6 19.1.5.5 1.3.5 1.8 0 1.3-1.2 11.6-10.5 11.6-19.1C36.5 13.4 30.9 8 24 8z" />
        </clipPath>
      </defs>
      <g clipPath="url(#gmPin)">
        <rect x="0" y="0" width="48" height="48" fill="#34A853" />
        <path d="M24 20.2 L0 0 H48 V8 Z" fill="#EA4335" />
        <path d="M24 20.2 L0 0 V30 Z" fill="#4285F4" />
        <path d="M24 20.2 L48 8 V40 Z" fill="#FBBC04" />
        <path d="M24 20.2 L48 2 V8 Z" fill="#EA4335" />
      </g>
      <circle cx="24" cy="20.2" r="4.6" fill="#fff" />
    </svg>
  );
}

function KakaoTalkIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.5c-5.2 0-9.4 3.3-9.4 7.4 0 2.6 1.7 4.9 4.3 6.2l-1 3.8c-.1.3.3.6.6.4l4.4-2.9c.4 0 .7.1 1.1.1 5.2 0 9.4-3.3 9.4-7.4S17.2 3.5 12 3.5z" fill="currentColor" />
    </svg>
  );
}

/* ───────────── 스크롤하면 나타나는 블록 ───────────── */
function Reveal({ children, className = '', delay = 0, as: Tag = 'div' }: { children: React.ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'p' | 'h2' | 'li' }) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: '0px 0px -12% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const Comp = Tag as 'div';
  return (
    <Comp ref={ref as React.RefObject<HTMLDivElement>} className={`${styles.reveal} ${shown ? styles.revealIn : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </Comp>
  );
}

export default function Invitation() {
  const heroRef = useRef<HTMLElement | null>(null);
  const posterRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState('');
  const [lightbox, setLightbox] = useState(false);
  const [kakaoReady, setKakaoReady] = useState(false);
  const now = useNow();
  const phase = now === null ? null : phaseAt(now);
  const catalogueOpen = phase === 'open' || phase === 'closed';
  const pageUrl = `${E.siteUrl}${E.path}`;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  }, []);

  // 첫 화면: 마우스와 스크롤에 따라 포스터 그래픽이 살짝 움직임
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const set = (x: number, y: number) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { hero.style.setProperty('--mx', x.toFixed(3)); hero.style.setProperty('--my', y.toFixed(3)); });
    };
    const onMove = (e: PointerEvent) => { if (e.pointerType === 'mouse') set(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5); };
    const onScroll = () => hero.style.setProperty('--sy', String(Math.min(1, window.scrollY / window.innerHeight)));
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); window.removeEventListener('scroll', onScroll); };
  }, []);

  // 포스터: 마우스를 따라 살짝 기울고 빛이 지나감
  const onPosterMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = posterRef.current;
    if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
    el.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(1)}%`);
  };
  const onPosterLeave = () => {
    const el = posterRef.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg');
  };

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLightbox(false); };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); };
  }, [lightbox]);

  const copy = async (text: string, msg: string) => {
    try { await navigator.clipboard.writeText(text); showToast(msg); }
    catch { showToast('복사하지 못했습니다. 길게 눌러 직접 복사해주세요.'); }
  };

  // 사이트의 다른 카카오톡 공유(스튜디오·알림)와 같은 SDK·피드 템플릿 사용
  const shareKakao = () => {
    if (!window.Kakao || !kakaoReady) { showToast('카카오톡을 불러오는 중입니다. 잠시 후 다시 눌러주세요.'); return; }
    try {
      window.Kakao.Share.sendDefault({
        objectType: 'feed',
        content: {
          title: `${E.title} — ${E.hostKo} ${E.year} 졸업전시회`,
          description: `${E.periodText} · ${E.venueName}`,
          imageUrl: `${E.siteUrl}${E.ogImage}`,
          imageWidth: 1200,
          imageHeight: 630,
          link: { webUrl: pageUrl, mobileWebUrl: pageUrl },
        },
        buttons: [{ title: '초대장 보기', link: { webUrl: pageUrl, mobileWebUrl: pageUrl } }],
      });
    } catch (err) {
      console.error('카카오톡 공유 실패:', err);
      showToast('카카오톡 공유 창을 열지 못했습니다. 링크 복사를 이용해주세요.');
    }
  };

  const q = encodeURIComponent(E.mapQuery);
  const maps = [
    { label: '네이버 지도', href: `https://map.naver.com/p/search/${q}`, Icon: NaverMapIcon },
    { label: '카카오맵', href: `https://map.kakao.com/link/search/${q}`, Icon: KakaoMapIcon },
    { label: '구글 지도', href: `https://www.google.com/maps/search/?api=1&query=${q}`, Icon: GoogleMapIcon },
  ];

  return (
    <div className={styles.page}>
      {KAKAO_JS_KEY && (
        <Script src="https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js" strategy="afterInteractive" onLoad={() => {
          if (!window.Kakao) return;
          if (!window.Kakao.isInitialized()) window.Kakao.init(KAKAO_JS_KEY);
          setKakaoReady(true);
        }} />
      )}

      {/* ───────── 첫 화면 ───────── */}
      <header ref={heroRef} className={styles.hero}>
        {/* 포스터 배경 그대로: 가운데 로고가 화면 중앙에 오도록 배치 */}
        <div className={styles.heroArt} aria-hidden="true">
          <div className={styles.heroArtInner}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={E.heroImage} alt="" className={styles.heroImg} fetchPriority="high" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={E.heroImage} alt="" className={styles.heroGlow} />
          </div>
        </div>
        <div className={styles.heroSheen} aria-hidden="true" />

        {catalogueOpen && (
          <Link href={E.catalogue.path} className={styles.heroCatalogue}>
            <Star className={styles.heroCatalogueStar} /> 도록 보기 <span aria-hidden="true">→</span>
          </Link>
        )}

        <div className={styles.dates}>
          <p className={styles.dateLine}><span className={styles.dateNum}>{E.startLabel.date}</span> <span className={styles.dateDay}>{E.startLabel.day}</span></p>
          <p className={styles.dateLine}><span className={styles.dash} aria-hidden="true" /><span className={styles.dateNum}>{E.endLabel.date}</span> <span className={styles.dateDay}>{E.endLabel.day}</span></p>
        </div>

        <h1 className={styles.srOnly}>{E.title} — {E.hostKo} {E.year} 졸업전시회</h1>

        <div className={styles.heroFoot}>
          <div className={styles.host}>
            <p className={styles.hostKo}>{E.hostKo}</p>
            <p className={styles.hostKoStrong}>{E.year} 졸업전시회</p>
            <p className={styles.hostEn}>{E.hostEn}</p>
            <p className={styles.hostEnStrong}>{E.year} Graduate Exhibition</p>
          </div>
          <div className={styles.venueMark}>
            <GalleryMark className={styles.venueLogo} />
            <p className={styles.venueKo}>{E.venueAddress} {E.venueName}</p>
          </div>
        </div>

        <a href="#invite" className={styles.scrollCue} aria-label="초대장 내용 보기"><span /></a>
      </header>

      <main>
        {/* ───────── 초대 글 ───────── */}
        <section id="invite" className={styles.invite}>
          <div className={styles.inviteGlow} aria-hidden="true" />
          <Reveal className={styles.eyebrow}><Star className={styles.eyebrowStar} /> {E.greeting.eyebrow}</Reveal>
          <Reveal as="h2" className={styles.inviteHeading} delay={80}>
            {E.greeting.heading.map((l, i) => <span key={i}>{l}</span>)}
          </Reveal>
          <Reveal className={styles.inviteBody} delay={160}>
            {E.greeting.body.map((l, i) => (l ? <p key={i}>{l}</p> : <br key={i} />))}
          </Reveal>
          <Reveal className={styles.inviteSign} delay={240}>{E.greeting.sign}</Reveal>
        </section>

        {/* ───────── 오픈식 카운트다운 → 오픈 후 도록 ───────── */}
        <section className={styles.opening} aria-label="오픈식">
          <Reveal className={styles.openingCard}>
            <div className={styles.openingGlow} aria-hidden="true" />
            {!catalogueOpen ? (
              <>
                <p className={styles.openingLabel}>Opening Ceremony</p>
                <p className={styles.openingWhen}>{E.openingText}</p>
                <Countdown now={now} className={styles.openingCountdown} />
                <p className={styles.openingNote}>오픈식과 함께 도록이 공개됩니다</p>
              </>
            ) : (
              <>
                <p className={styles.openingLabel}>{phase === 'open' ? 'Now Showing' : 'Thank you'}</p>
                <p className={styles.openingWhen}>{phase === 'open' ? '전시가 열렸습니다' : '전시가 끝났습니다'}</p>
                <p className={styles.openingNote}>
                  {phase === 'open' ? `${E.endLabel.date} (월)까지 ${E.venueName}에서 만나요` : '함께해 주셔서 감사합니다'}
                </p>
                <Link href={E.catalogue.path} className={`${styles.solidBtn} ${styles.catalogueBtn}`}>
                  도록 보기 <span aria-hidden="true">→</span>
                </Link>
              </>
            )}
          </Reveal>
        </section>

        {/* ───────── 일정·장소 ───────── */}
        <section className={styles.info} aria-label="전시 정보">
          <Reveal className={styles.card}>
            <p className={styles.cardLabel}>Date</p>
            <p className={styles.cardMain}>{E.periodText}</p>
            {E.opening && <p className={styles.cardSub}>{E.opening}</p>}
            {E.hours && <p className={styles.cardSub}>{E.hours}</p>}
          </Reveal>
          <Reveal className={styles.card} delay={90}>
            <p className={styles.cardLabel}>Venue</p>
            <p className={styles.cardMain}>{E.venueName} <span className={styles.cardEn}>{E.venueNameEn}</span></p>
            <p className={styles.cardSub}>{E.venueAddress}</p>
          </Reveal>
        </section>

        {/* ───────── 포스터 ───────── */}
        <section className={styles.posterSection} aria-label="포스터">
          <Reveal className={styles.posterWrap}>
            <div ref={posterRef} className={styles.poster} onPointerMove={onPosterMove} onPointerLeave={onPosterLeave} onClick={() => setLightbox(true)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setLightbox(true); }} aria-label="포스터 크게 보기">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={E.poster} alt={`${E.title} ${E.year} 졸업전시회 포스터`} width={1061} height={1500} loading="lazy" />
              <span className={styles.posterShine} aria-hidden="true" />
            </div>
          </Reveal>
        </section>

        {/* ───────── 오시는 길 ───────── */}
        <section className={styles.directions} aria-label="오시는 길">
          <Reveal className={styles.eyebrow}><Star className={styles.eyebrowStar} /> Location</Reveal>
          <Reveal className={styles.directionsLogo} delay={60}>
            <h2 className={styles.srOnly}>{E.venueName}</h2>
            <GalleryMark />
          </Reveal>
          <Reveal className={styles.address} delay={120}>
            <span>{E.venueAddress}</span>
            <button type="button" onClick={() => copy(`${E.venueAddress} ${E.venueName}`, '주소를 복사했습니다.')} className={styles.copyBtn}>주소 복사</button>
          </Reveal>
          <Reveal className={styles.mapButtons} delay={180}>
            {maps.map(({ label, href, Icon }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={styles.mapBtn} aria-label={`${label}에서 보기`}>
                <span className={styles.mapIcon}><Icon /></span>
                <span className={styles.mapLabel}>{label}</span>
              </a>
            ))}
          </Reveal>
        </section>

        {/* ───────── 공유 ───────── */}
        <section className={styles.shareSection} aria-label="공유하기">
          <Reveal className={styles.shareCard}>
            <div className={styles.shareGlow} aria-hidden="true" />
            <p className={styles.shareTitle}>함께 보고 싶은 분께 초대장을 전해주세요</p>
            <div className={styles.shareButtons}>
              {KAKAO_JS_KEY && (
                <button type="button" onClick={shareKakao} className={`${styles.solidBtn} ${styles.kakaoBtn}`}>
                  <span className={styles.kakaoIcon}><KakaoTalkIcon /></span>카카오톡으로 공유하기
                </button>
              )}
              <button type="button" onClick={() => copy(pageUrl, '초대장 링크를 복사했습니다.')} className={styles.ghostBtn}>링크 복사</button>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className={styles.footer}>
        <Star className={styles.footerStar} />
        <p className={styles.footerTitle}>{E.title}</p>
        <p>{E.hostKo} {E.year} 졸업전시회</p>
        <p className={styles.footerEn}>{E.hostEn} · {E.year} Graduate Exhibition</p>
      </footer>

      {lightbox && (
        <div className={styles.lightbox} onClick={() => setLightbox(false)} role="dialog" aria-modal="true" aria-label="포스터">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={E.poster} alt={`${E.title} ${E.year} 졸업전시회 포스터`} />
          <button type="button" className={styles.lightboxClose} onClick={() => setLightbox(false)} aria-label="닫기">×</button>
        </div>
      )}

      <div className={`${styles.toast} ${toast ? styles.toastShow : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
