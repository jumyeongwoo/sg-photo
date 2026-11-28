"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { EXHIBITION as E } from './content';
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
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap';

/* ───────────── 별 모양 (포스터의 ★) ───────────── */
function Star({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 95" className={className} aria-hidden="true">
      <path d="M50 0 L61.8 36.3 L100 36.3 L69.1 58.8 L80.9 95 L50 72.6 L19.1 95 L30.9 58.8 L0 36.3 L38.2 36.3 Z" fill="currentColor" />
    </svg>
  );
}

/* ───────────── 글자 하나씩 떠오르는 제목 ───────────── */
function SplitWord({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <span className={styles.word} aria-label={text}>
      {Array.from(text).map((ch, i) => (
        <span key={i} aria-hidden="true" className={styles.char} style={{ '--i': i, '--d': `${delay}ms` } as React.CSSProperties}>{ch}</span>
      ))}
    </span>
  );
}

/* ───────────── 별자리 캔버스: 떠다니는 점과 가까운 점을 잇는 선 ───────────── */
function ConstellationCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    type P = { x: number; y: number; vx: number; vy: number; r: number; tw: number };
    let pts: P[] = [];
    let w = 0, h = 0, dpr = 1, raf = 0, running = true;
    const pointer = { x: -9999, y: -9999, active: false };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width; h = rect.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(90, Math.max(28, Math.round((w * h) / 16000)));
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
        r: Math.random() * 1.3 + 0.5, tw: Math.random() * Math.PI * 2,
      }));
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const linkDist = Math.min(150, Math.max(90, w / 9));
      for (const p of pts) {
        if (!reduce) {
          p.x += p.vx; p.y += p.vy;
          if (pointer.active) {
            const dx = pointer.x - p.x, dy = pointer.y - p.y, d = Math.hypot(dx, dy);
            if (d < 180 && d > 1) { p.x += (dx / d) * 0.35; p.y += (dy / d) * 0.35; }
          }
          if (p.x < -20) p.x = w + 20; if (p.x > w + 20) p.x = -20;
          if (p.y < -20) p.y = h + 20; if (p.y > h + 20) p.y = -20;
        }
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < linkDist) {
            ctx.strokeStyle = `rgba(28,28,30,${(1 - d / linkDist) * 0.22})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        if (pointer.active) {
          const d = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (d < 200) {
            ctx.strokeStyle = `rgba(28,28,30,${(1 - d / 200) * 0.35})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(pointer.x, pointer.y); ctx.stroke();
          }
        }
      }
      for (const p of pts) {
        const alpha = reduce ? 0.6 : 0.45 + Math.sin(t / 900 + p.tw) * 0.3;
        ctx.fillStyle = `rgba(20,20,22,${alpha})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      if (running && !reduce) raf = requestAnimationFrame(draw);
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left; pointer.y = e.clientY - rect.top; pointer.active = e.pointerType === 'mouse';
    };
    const onLeave = () => { pointer.active = false; };

    // 화면 밖이면 멈춰서 배터리를 아낌
    const io = new IntersectionObserver(([entry]) => {
      const vis = entry.isIntersecting;
      if (vis && !running) { running = true; raf = requestAnimationFrame(draw); }
      if (!vis) { running = false; cancelAnimationFrame(raf); }
    });

    resize();
    raf = requestAnimationFrame(draw);
    io.observe(canvas);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      running = false; cancelAnimationFrame(raf); io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <canvas ref={ref} className={styles.canvas} aria-hidden="true" />;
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

/* ───────────── 날짜 계산 (한국 시간) ───────────── */
const kstToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const dayDiff = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

function useExhibitionStatus() {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const update = () => setToday(kstToday());
    const t0 = setTimeout(update, 0);
    const t = setInterval(update, 60_000);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, []);
  if (!today) return null;
  if (today < E.startDate) return { kind: 'before' as const, days: dayDiff(today, E.startDate) };
  if (today <= E.endDate) return { kind: 'during' as const, days: dayDiff(today, E.endDate) };
  return { kind: 'after' as const, days: 0 };
}

const icsText = () => {
  const d = (s: string) => s.replace(/-/g, '');
  const end = new Date(Date.parse(E.endDate) + 86400000).toISOString().slice(0, 10);
  const url = `${E.siteUrl}${E.path}`;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SG Photo//Exhibition//KO', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:constellation-${E.year}@sg-photo.site`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`,
    `DTSTART;VALUE=DATE:${d(E.startDate)}`,
    `DTEND;VALUE=DATE:${d(end)}`,
    `SUMMARY:${E.title} — ${E.hostKo} ${E.year} 졸업전시회`,
    `LOCATION:${E.venueName}\\, ${E.venueAddress}`,
    `DESCRIPTION:${url}`,
    `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
};

const googleCalendarUrl = () => {
  const end = new Date(Date.parse(E.endDate) + 86400000).toISOString().slice(0, 10).replace(/-/g, '');
  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${E.title} — ${E.hostKo} ${E.year} 졸업전시회`,
    dates: `${E.startDate.replace(/-/g, '')}/${end}`,
    location: `${E.venueName}, ${E.venueAddress}`,
    details: `${E.siteUrl}${E.path}`,
  });
  return `https://calendar.google.com/calendar/render?${qs.toString()}`;
};

export default function Invitation() {
  const heroRef = useRef<HTMLElement | null>(null);
  const posterRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState('');
  const [lightbox, setLightbox] = useState(false);
  const [kakaoReady, setKakaoReady] = useState(false);
  const status = useExhibitionStatus();
  const pageUrl = `${E.siteUrl}${E.path}`;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  }, []);

  // 첫 화면: 마우스(또는 스크롤)에 따라 색 번짐이 살짝 움직임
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

  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: `${E.title} — ${E.year} 졸업전시회`, text: `${E.hostKo} ${E.year} 졸업전시회 · ${E.periodText}`, url: pageUrl }); return; }
      catch { /* 사용자가 닫은 경우 */ return; }
    }
    copy(pageUrl, '초대장 링크를 복사했습니다.');
  };

  const shareKakao = () => {
    if (!window.Kakao || !kakaoReady) { share(); return; }
    try {
      window.Kakao.Share.sendDefault({
        objectType: 'feed',
        content: {
          title: `${E.title} — ${E.year} 졸업전시회`,
          description: `${E.periodText}\n${E.venueName} · ${E.venueAddress}`,
          imageUrl: `${E.siteUrl}${E.ogImage}`,
          imageWidth: 1200, imageHeight: 630,
          link: { webUrl: pageUrl, mobileWebUrl: pageUrl },
        },
        buttons: [{ title: '초대장 보기', link: { webUrl: pageUrl, mobileWebUrl: pageUrl } }],
      });
    } catch { share(); }
  };

  const downloadIcs = () => {
    const blob = new Blob([icsText()], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `constellation-${E.year}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  const q = encodeURIComponent(E.mapQuery);
  const maps = [
    { label: '네이버 지도', href: `https://map.naver.com/p/search/${q}` },
    { label: '카카오맵', href: `https://map.kakao.com/link/search/${q}` },
    { label: 'Google 지도', href: `https://www.google.com/maps/search/?api=1&query=${q}` },
  ];

  return (
    <div className={styles.page}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={FONT_HREF} precedence="default" />
      {KAKAO_JS_KEY && (
        <Script src="https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js" strategy="lazyOnload" onLoad={() => {
          if (!window.Kakao) return;
          if (!window.Kakao.isInitialized()) window.Kakao.init(KAKAO_JS_KEY);
          setKakaoReady(true);
        }} />
      )}

      {/* ───────── 첫 화면 ───────── */}
      <header ref={heroRef} className={styles.hero}>
        <div className={styles.blobs} aria-hidden="true">
          <span className={`${styles.blob} ${styles.b1}`} />
          <span className={`${styles.blob} ${styles.b2}`} />
          <span className={`${styles.blob} ${styles.b3}`} />
          <span className={`${styles.blob} ${styles.b4}`} />
          <span className={`${styles.blob} ${styles.b5}`} />
          <span className={`${styles.blob} ${styles.b6}`} />
          <span className={`${styles.blob} ${styles.b7}`} />
        </div>
        <svg className={styles.orbits} viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="orbitStroke" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38b39a" />
              <stop offset="55%" stopColor="#7c8cf0" />
              <stop offset="100%" stopColor="#e9563c" />
            </linearGradient>
            <linearGradient id="lensFill" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#2fae96" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#bfe8de" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#2fae96" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          <g className={styles.orbitTall}><ellipse cx="500" cy="500" rx="210" ry="330" fill="none" stroke="url(#orbitStroke)" strokeWidth="2.2" /></g>
          <g className={styles.orbitLens}><path d="M40 500 C 260 330, 420 470, 500 500 C 580 470, 740 330, 960 500 C 740 670, 580 530, 500 500 C 420 530, 260 670, 40 500 Z" fill="url(#lensFill)" /></g>
        </svg>
        <div className={styles.halftone} aria-hidden="true" />
        <ConstellationCanvas />

        <div className={styles.dates}>
          <p className={styles.dateLine}><span className={styles.dateNum}>{E.startLabel.date}</span> <span className={styles.dateDay}>{E.startLabel.day}</span></p>
          <p className={styles.dateLine}><span className={styles.dash} aria-hidden="true" /><span className={styles.dateNum}>{E.endLabel.date}</span> <span className={styles.dateDay}>{E.endLabel.day}</span></p>
        </div>

        <div className={styles.lockup}>
          <Star className={styles.star} />
          <h1 className={styles.title}>
            <SplitWord text={E.title} delay={350} />
            <SplitWord text={E.title} delay={650} />
          </h1>
        </div>

        <div className={styles.heroFoot}>
          <div className={styles.host}>
            <p className={styles.hostKo}>{E.hostKo}</p>
            <p className={styles.hostKoStrong}>{E.year} 졸업전시회</p>
            <p className={styles.hostEn}>{E.hostEn}</p>
            <p className={styles.hostEnStrong}>{E.year} Graduate Exhibition</p>
          </div>
          <div className={styles.venueMark}>
            <p className={styles.venueEn}>{E.venueNameEn}</p>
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

        {/* ───────── 일정·장소 ───────── */}
        <section className={styles.info} aria-label="전시 정보">
          <Reveal className={styles.card}>
            <p className={styles.cardLabel}>Date</p>
            <p className={styles.cardMain}>{E.periodText}</p>
            {E.hours && <p className={styles.cardSub}>{E.hours}</p>}
            {E.opening && <p className={styles.cardSub}>{E.opening}</p>}
          </Reveal>
          <Reveal className={styles.card} delay={90}>
            <p className={styles.cardLabel}>Venue</p>
            <p className={styles.cardMain}>{E.venueName} <span className={styles.cardEn}>{E.venueNameEn}</span></p>
            <p className={styles.cardSub}>{E.venueAddress}</p>
          </Reveal>
          <Reveal className={`${styles.card} ${styles.cardCount}`} delay={180}>
            <p className={styles.cardLabel}>{status?.kind === 'during' ? 'Now Showing' : status?.kind === 'after' ? 'Thank you' : 'Opening'}</p>
            <p className={styles.countNum}>
              {!status ? ' ' : status.kind === 'before' ? `D-${status.days}` : status.kind === 'during' ? (status.days === 0 ? '오늘 마지막 날' : '전시 중') : '전시 종료'}
            </p>
            <p className={styles.cardSub}>
              {!status ? ' ' : status.kind === 'before' ? '전시 개막까지' : status.kind === 'during' ? (status.days > 0 ? `${status.days}일 남았습니다` : '놓치지 마세요') : '함께해 주셔서 감사합니다'}
            </p>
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
          <Reveal className={styles.posterActions} delay={100}>
            <button type="button" onClick={() => setLightbox(true)} className={styles.ghostBtn}>크게 보기</button>
            <a href={E.poster} download={`constellation-${E.year}-poster.jpg`} className={styles.ghostBtn}>포스터 저장</a>
          </Reveal>
        </section>

        {/* ───────── 오시는 길 ───────── */}
        <section className={styles.directions} aria-label="오시는 길">
          <Reveal className={styles.eyebrow}><Star className={styles.eyebrowStar} /> Location</Reveal>
          <Reveal as="h2" className={styles.sectionHeading} delay={60}>{E.venueName}</Reveal>
          <Reveal className={styles.address} delay={120}>
            <span>{E.venueAddress}</span>
            <button type="button" onClick={() => copy(`${E.venueAddress} ${E.venueName}`, '주소를 복사했습니다.')} className={styles.copyBtn}>주소 복사</button>
          </Reveal>
          <Reveal className={styles.mapButtons} delay={180}>
            {maps.map(m => (
              <a key={m.label} href={m.href} target="_blank" rel="noopener noreferrer" className={styles.mapBtn}>
                {m.label}<span aria-hidden="true">↗</span>
              </a>
            ))}
          </Reveal>
        </section>

        {/* ───────── 공유·일정 저장 ───────── */}
        <section className={styles.shareSection} aria-label="공유하기">
          <Reveal className={styles.shareCard}>
            <div className={styles.shareGlow} aria-hidden="true" />
            <p className={styles.shareTitle}>함께 보고 싶은 분께 초대장을 전해주세요</p>
            <div className={styles.shareButtons}>
              {KAKAO_JS_KEY && <button type="button" onClick={shareKakao} className={`${styles.solidBtn} ${styles.kakaoBtn}`}>카카오톡으로 보내기</button>}
              <button type="button" onClick={share} className={styles.solidBtn}>초대장 공유하기</button>
              <button type="button" onClick={() => copy(pageUrl, '초대장 링크를 복사했습니다.')} className={styles.ghostBtn}>링크 복사</button>
            </div>
            <div className={styles.calendarRow}>
              <span>캘린더에 추가</span>
              <button type="button" onClick={downloadIcs} className={styles.textBtn}>iPhone · Outlook</button>
              <a href={googleCalendarUrl()} target="_blank" rel="noopener noreferrer" className={styles.textBtn}>Google 캘린더</a>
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
