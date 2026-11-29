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
/* eslint-disable @typescript-eslint/no-explicit-any */
type KakaoMapWindow = Window & { kakao?: any };
const kakaoMapWindow = () => window as KakaoMapWindow;
const isTouchDevice = () => window.matchMedia('(hover: none)').matches;

/* ───────────── 카카오맵: 갤러리 은 위치에 별 표시 (카톡 공유와 같은 앱 키, 카카오맵 사용 설정 필요) ───────────── */
function KakaoVenueMap({ onFail }: { onFail: () => void }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [drawn, setDrawn] = useState(false);

  // 앱에서 카카오맵이 꺼져 있거나 도메인이 맞지 않으면 지도가 그려지지 않으므로 잠시 뒤 약도로 바꿈
  useEffect(() => {
    if (drawn) return;
    const t = setTimeout(onFail, 8000);
    return () => clearTimeout(t);
  }, [drawn, onFail]);

  useEffect(() => {
    const el = boxRef.current;
    const kakao = kakaoMapWindow().kakao;
    if (!sdkReady || !el || !kakao?.maps?.load) return;
    let cancelled = false;
    let relayoutTimer: ReturnType<typeof setTimeout> | undefined;
    kakao.maps.load(() => {
      if (cancelled) return;
      try {
        const touch = isTouchDevice();
        const center = new kakao.maps.LatLng(E.venueLatLng.lat, E.venueLatLng.lng);
        const map = new kakao.maps.Map(el, { center, level: 3 });
        // 휠·핀치로 확대되면서 페이지 스크롤이 막히지 않게 하고, 휴대폰에서는 지도를 고정
        map.setZoomable(false);
        if (touch) map.setDraggable(false);
        else map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);

        const pin = document.createElement('div');
        pin.className = styles.kmPin;
        pin.innerHTML = `<span class="${styles.nmPinStar}">★</span>${E.venueName}`;
        const overlay = new kakao.maps.CustomOverlay({ position: center, content: pin, xAnchor: 0.5, yAnchor: 1, zIndex: 3 });
        overlay.setMap(map);

        // 주소로 정확한 좌표를 다시 찾음
        if (kakao.maps.services?.Geocoder) {
          new kakao.maps.services.Geocoder().addressSearch(E.venueAddress, (result: any[], status: string) => {
            if (status !== kakao.maps.services.Status.OK || !result?.[0]) return;
            const pos = new kakao.maps.LatLng(Number(result[0].y), Number(result[0].x));
            overlay.setPosition(pos);
            map.setCenter(pos);
          });
        }
        // 스크롤 등장 애니메이션이 끝난 뒤 크기를 다시 맞춤
        relayoutTimer = setTimeout(() => { map.relayout(); map.setCenter(overlay.getPosition()); }, 1300);
        setDrawn(true);
      } catch (err) {
        console.error('카카오맵을 그리지 못했습니다:', err);
        onFail();
      }
    });
    return () => { cancelled = true; clearTimeout(relayoutTimer); };
  }, [sdkReady, onFail]);

  return (
    <>
      <Script
        id="kakao-map-sdk"
        src={`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_JS_KEY}&autoload=false&libraries=services`}
        strategy="afterInteractive"
        onReady={() => setSdkReady(true)}
        onError={onFail}
      />
      <div ref={boxRef} className={styles.kakaoMap} role="region" aria-label={`${E.venueName} 위치 지도`} />
    </>
  );
}
/* eslint-enable @typescript-eslint/no-explicit-any */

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

/* ───────────── 약도: 안국역 6번 출구 → 인사동길 → 갤러리 은 (쌈지길 맞은편) ───────────── */
function VenueMap() {
  const road = 'M505 60 C 470 180, 420 230, 380 290 S 290 390, 250 470';
  return (
    <svg viewBox="0 0 720 440" className={styles.venueMap} role="img" aria-label="약도: 안국역 6번 출구에서 인사동길을 따라 도보 5분, 쌈지길 맞은편 갤러리 은">
      <defs>
        <clipPath id="vmClip"><rect width="720" height="440" rx="24" /></clipPath>
        <pattern id="vmDots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="0.9" fill="#d9d7d0" /></pattern>
      </defs>
      <g clipPath="url(#vmClip)">
        <rect width="720" height="440" fill="#f3f2ee" />
        <rect width="720" height="440" fill="url(#vmDots)" opacity="0.6" />
        {/* 건물 블록 */}
        <g fill="#e7e5df">
          <rect x="24" y="112" width="190" height="120" rx="10" /><rect x="236" y="112" width="160" height="70" rx="10" />
          <rect x="24" y="254" width="150" height="160" rx="10" /><rect x="196" y="204" width="140" height="70" rx="10" />
          <rect x="560" y="112" width="140" height="150" rx="10" /><rect x="540" y="284" width="160" height="130" rx="10" />
          <rect x="380" y="330" width="140" height="90" rx="10" /><rect x="420" y="250" width="100" height="60" rx="10" />
          <rect x="24" y="16" width="420" height="22" rx="8" /><rect x="580" y="16" width="120" height="22" rx="8" />
        </g>
        {/* 쌈지길 */}
        <rect x="452" y="196" width="88" height="48" rx="10" fill="#dcefe9" stroke="#9fd3c5" />
        <text x="496" y="225" textAnchor="middle" className={styles.vmLandmark}>쌈지길</text>
        {/* 율곡로 */}
        <rect x="-10" y="54" width="740" height="34" fill="#fff" stroke="#dedcd5" />
        <text x="40" y="76" className={styles.vmRoad}>율곡로</text>
        {/* 인사동길 */}
        <path d={road} fill="none" stroke="#dedcd5" strokeWidth="26" strokeLinecap="round" />
        <path d={road} fill="none" stroke="#fff" strokeWidth="23" strokeLinecap="round" />
        <text className={styles.vmRoad} transform="translate(300 372) rotate(-52)" textAnchor="middle">인사동길</text>
        {/* 걷는 길 */}
        <path d="M505 96 C 480 160, 452 196, 431 220 L 406 212" fill="none" className={styles.vmRoute} />
        <g transform="translate(470 150)">
          <rect x="-4" y="-15" width="78" height="26" rx="13" fill="#1b1b1d" />
          <text x="35" y="3" textAnchor="middle" className={styles.vmWalk}>도보 5분</text>
        </g>
        {/* 안국역 6번 출구 */}
        <g transform="translate(560 71)">
          <circle r="15" fill="#EF7C1C" />
          <text y="5" textAnchor="middle" className={styles.vmLine}>3</text>
          <text x="24" y="-2" className={styles.vmStation}>안국역</text>
          <text x="24" y="14" className={styles.vmExit}>6번 출구</text>
        </g>
        <circle cx="505" cy="96" r="6" fill="#EF7C1C" stroke="#fff" strokeWidth="3" />
        {/* 갤러리 은 */}
        <g transform="translate(396 210)" className={styles.vmPin}>
          <path d="M0 0 C -14 -16, -20 -24, -20 -34 A 20 20 0 1 1 20 -34 C 20 -24, 14 -16, 0 0 Z" fill="#1b1b1d" />
          <path d="M0 -45 L3.2 -37.6 L11 -37.6 L4.8 -33 L7 -25.4 L0 -29.8 L-7 -25.4 L-4.8 -33 L-11 -37.6 L-3.2 -37.6 Z" fill="#fff" />
        </g>
        <g transform="translate(372 196)">
          <text x="-6" y="0" textAnchor="end" className={styles.vmVenue}>갤러리 은</text>
          <text x="-6" y="18" textAnchor="end" className={styles.vmVenueSub}>인사동길 45-1</text>
        </g>
        {/* 아래쪽 방면 · 방위 */}
        <text x="236" y="428" className={styles.vmHint}>종로 · 탑골공원 방면</text>
        <g transform="translate(676 122)">
          <circle r="16" fill="#fff" stroke="#dedcd5" />
          <path d="M0 -10 L5 4 L0 1 L-5 4 Z" fill="#1b1b1d" />
          <text y="13" textAnchor="middle" className={styles.vmNorth}>N</text>
        </g>
      </g>
    </svg>
  );
}

/* ───────────── PC: 휠 한 번에 한 섹션씩 이동 (화면보다 긴 섹션은 끝까지 본 뒤 다음으로) ───────────── */
function useSectionWheel() {
  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!mq.matches) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let locked = false;
    let lockStart = 0;
    let lastWheel = 0;
    let timer: ReturnType<typeof setInterval> | undefined;

    const sections = () => Array.from(document.querySelectorAll<HTMLElement>('[data-snap]')).map(el => {
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top + window.scrollY), height: Math.round(r.height) };
    });

    const unlockWhenCalm = () => {
      clearInterval(timer);
      // 트랙패드 관성 스크롤이 끝날 때까지 기다렸다가 다음 이동을 받음
      timer = setInterval(() => {
        const now = performance.now();
        if (now - lockStart > 700 && now - lastWheel > 180) { locked = false; clearInterval(timer); }
      }, 60);
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      lastWheel = performance.now();
      if (locked) { e.preventDefault(); return; }
      if (Math.abs(e.deltaY) < 2) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const list = sections();
      const y = window.scrollY;
      const vh = window.innerHeight;
      let idx = 0;
      list.forEach((sec, i) => { if (sec.top <= y + 4) idx = i; });
      const cur = list[idx];
      if (!cur) return;
      // 긴 섹션 안에서는 끝(또는 처음)에 닿을 때까지 평소처럼 스크롤
      if (dir > 0 && y + vh < cur.top + cur.height - 4) return;
      if (dir < 0 && y > cur.top + 4) return;
      const target = list[idx + dir];
      if (!target) return;
      e.preventDefault();
      const top = dir > 0 ? target.top : target.top + Math.max(0, target.height - vh);
      locked = true;
      lockStart = performance.now();
      window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
      unlockWhenCalm();
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    return () => { window.removeEventListener('wheel', onWheel); clearInterval(timer); };
  }, []);
}

/* ───────────── 첫 화면 아래 배경: 섹션마다 색이 바뀌는 은은한 빛 + 별자리 ───────────── */
// 별 위치는 매번 같도록 고정된 씨앗값으로 만듦 (화면 크기와 무관하게 1600×1000 기준, 넘치는 부분은 잘림)
const SKY_STARS = (() => {
  let seed = 20261216;
  const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  return Array.from({ length: 70 }, () => ({
    x: Math.round(rand() * 1600), y: Math.round(rand() * 1000),
    r: +(0.9 + rand() * 1.6).toFixed(2),
  }));
})();
// 별자리 선 (몇 개의 별을 잇는 꺾은선)
const SKY_CONSTELLATIONS: [number, number][][] = [
  [[120, 180], [230, 120], [330, 170], [400, 90], [520, 140]],
  [[1180, 120], [1290, 210], [1420, 170], [1500, 280]],
  [[1240, 640], [1330, 560], [1450, 610], [1390, 720], [1240, 640]],
  [[90, 700], [200, 780], [180, 900], [320, 860]],
];
// 섹션 순서: 처음, 초대의 글, 일정, 오시는 길, 공유
const SKY_TONES = ['invite', 'invite', 'schedule', 'location', 'share'] as const;

function Sky() {
  const [tone, setTone] = useState<(typeof SKY_TONES)[number]>('invite');
  const starsRef = useRef<SVGSVGElement | null>(null);
  const linesRef = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-snap]'));
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setTone(SKY_TONES[els.indexOf(e.target as HTMLElement)] || 'invite'); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    els.forEach(el => io.observe(el));
    // 스크롤에 따라 별은 천천히, 별자리 선은 조금 더 움직여 깊이감을 줌 (휴대폰은 스크롤이 끊기지 않도록 고정)
    const still = window.matchMedia('(hover: none), (max-width: 760px)').matches;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (starsRef.current) starsRef.current.style.transform = `translate3d(0, ${(-y * 0.03).toFixed(1)}px, 0)`;
        if (linesRef.current) linesRef.current.style.transform = `translate3d(0, ${(-y * 0.06).toFixed(1)}px, 0)`;
      });
    };
    if (!still) {
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }
    return () => { io.disconnect(); cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); };
  }, []);
  return (
    <div className={`${styles.sky} ${styles[`sky_${tone}`]}`} aria-hidden="true">
      <span className={`${styles.skyGlow} ${styles.sg1}`} />
      <span className={`${styles.skyGlow} ${styles.sg2}`} />
      <span className={`${styles.skyGlow} ${styles.sg3}`} />
      <div className={styles.skyDots} />
      <svg ref={linesRef} className={styles.skyLines} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        {SKY_CONSTELLATIONS.map((pts, i) => (
          <g key={i}>
            <polyline points={pts.map(p => p.join(',')).join(' ')} />
            {pts.map(([x, y], j) => <circle key={j} cx={x} cy={y} r={2.6} />)}
          </g>
        ))}
      </svg>
      <svg ref={starsRef} className={styles.skyStars} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        {/* 별 하나하나가 아니라 세 묶음으로 반짝이게 해서 화면을 다시 그리는 일을 줄임 */}
        {[0, 1, 2].map(g => (
          <g key={g}>
            {SKY_STARS.filter((_, i) => i % 3 === g).map((st, i) => <circle key={i} cx={st.x} cy={st.y} r={st.r} />)}
          </g>
        ))}
      </svg>
    </div>
  );
}

/* ───────────── 화면 밖 섹션의 반복 애니메이션 멈춤 (스크롤이 부드럽도록) ───────────── */
function usePauseOffscreen() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-snap]'));
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        const el = e.target as HTMLElement;
        if (e.isIntersecting) delete el.dataset.off; else el.dataset.off = '';
      });
    }, { rootMargin: '15% 0px' });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);
}

/* ───────────── 섹션 위치 점 (PC): 지금 보고 있는 섹션 표시, 누르면 이동 ───────────── */
function SectionDots() {
  const [items, setItems] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-snap]'));
    const t = setTimeout(() => setItems(els.map(el => el.dataset.snap || '')), 0);
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setActive(els.indexOf(e.target as HTMLElement)); });
    }, { threshold: 0.55 });
    els.forEach(el => io.observe(el));
    return () => { clearTimeout(t); io.disconnect(); };
  }, []);
  const go = (i: number) => document.querySelectorAll<HTMLElement>('[data-snap]')[i]?.scrollIntoView({ behavior: 'smooth' });
  if (!items.length) return null;
  return (
    <nav className={styles.dots} aria-label="섹션 이동">
      {items.map((label, i) => (
        <button key={label} type="button" onClick={() => go(i)} className={`${styles.dot} ${i === active ? styles.dotOn : ''}`} aria-label={label} aria-current={i === active ? 'true' : undefined}>
          <span className={styles.dotLabel}>{label}</span>
        </button>
      ))}
    </nav>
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

export default function Invitation({ galleryLogo }: { galleryLogo?: string }) {
  const heroRef = useRef<HTMLElement | null>(null);
  const [toast, setToast] = useState('');
  const [kakaoReady, setKakaoReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const onMapFail = useCallback(() => setMapFailed(true), []);
  const now = useNow();
  const phase = now === null ? null : phaseAt(now);
  const catalogueOpen = phase === 'open' || phase === 'closed';
  const pageUrl = `${E.siteUrl}${E.path}`;
  useSectionWheel();
  usePauseOffscreen();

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
    // 스크롤하는 동안에는 첫 화면의 느린 반복 움직임을 잠깐 멈춰 스크롤이 끊기지 않게 함 (멈춘 티는 거의 나지 않음)
    let sy = -1, syRaf = 0, idle = 0;
    const onScroll = () => {
      if (!('scrolling' in hero.dataset)) hero.dataset.scrolling = '';
      clearTimeout(idle);
      idle = window.setTimeout(() => { delete hero.dataset.scrolling; }, 220);
      cancelAnimationFrame(syRaf);
      syRaf = requestAnimationFrame(() => {
        const next = Math.round(Math.min(1, window.scrollY / window.innerHeight) * 100) / 100;
        if (next !== sy) { sy = next; hero.style.setProperty('--sy', String(next)); }
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(syRaf); clearTimeout(idle); window.removeEventListener('pointermove', onMove); window.removeEventListener('scroll', onScroll); };
  }, []);

  const copy = async (text: string, msg: string) => {
    try { await navigator.clipboard.writeText(text); showToast(msg); }
    catch { showToast('복사하지 못했습니다. 길게 눌러 직접 복사해주세요.'); }
  };

  // 사이트의 다른 카카오톡 공유(스튜디오·알림)와 같은 SDK·피드 템플릿 사용
  const mapLink = `${E.siteUrl}/go?to=${encodeURIComponent(`https://map.kakao.com/link/search/${E.mapQuery}`)}`;
  const shareKakao = () => {
    if (!window.Kakao || !kakaoReady) { showToast('카카오톡을 불러오는 중입니다. 잠시 후 다시 눌러주세요.'); return; }
    try {
      window.Kakao.Share.sendDefault({
        objectType: 'feed',
        content: {
          title: E.share.bodyTitle,
          description: E.share.bodyText,
          imageUrl: `${E.siteUrl}${E.ogImage}`,
          imageWidth: 1200,
          imageHeight: 630,
          link: { webUrl: pageUrl, mobileWebUrl: pageUrl },
        },
        // 이미지 바로 아래: 굵은 제목(학과 2026 졸업전시회 「Constellation」) + 일시·오픈식·장소 표
        itemContent: {
          titleImageText: E.share.subtitle,
          titleImageCategory: E.share.title,
          items: E.share.items.map(it => ({ item: it.label, itemOp: it.value })),
        },
        buttons: [
          { title: '초대장 보기', link: { webUrl: pageUrl, mobileWebUrl: pageUrl } },
          // 카카오맵은 등록된 도메인이 아니라서 /go 를 거쳐 이동
          { title: '오시는 길', link: { webUrl: mapLink, mobileWebUrl: mapLink } },
        ],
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
      <Sky />
      {KAKAO_JS_KEY && (
        <Script src="https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js" strategy="afterInteractive" onLoad={() => {
          if (!window.Kakao) return;
          if (!window.Kakao.isInitialized()) window.Kakao.init(KAKAO_JS_KEY);
          setKakaoReady(true);
        }} />
      )}

      {/* ───────── 첫 화면 ───────── */}
      <header ref={heroRef} className={styles.hero} data-snap="처음">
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

        {catalogueOpen && (
          <Link href={E.catalogue.path} className={styles.heroCatalogue}>
            <Star className={styles.heroCatalogueStar} /> 도록 보기 <span aria-hidden="true">→</span>
          </Link>
        )}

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
            <GalleryMark className={styles.venueLogo} src={galleryLogo} />
            <p className={styles.venueKo}>{E.venueAddress} {E.venueName}</p>
          </div>
        </div>

        <a href="#invite" className={styles.scrollCue} aria-label="초대장 내용 보기"><span /></a>
      </header>

      <main>
        {/* ───────── 초대 글 ───────── */}
        <section id="invite" className={`${styles.invite} ${styles.snap}`} data-snap="초대의 글">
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

        <div className={`${styles.snap} ${styles.snapInfo}`} data-snap="일정">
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
                <p className={styles.openingWhen}>{phase === 'open' ? '전시 진행 중입니다' : '전시가 끝났습니다'}</p>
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
        </div>

        {/* ───────── 오시는 길 ───────── */}
        <div className={styles.snap} data-snap="오시는 길">
        <section className={styles.directions} aria-label="오시는 길">
          <Reveal className={styles.eyebrow}><Star className={styles.eyebrowStar} /> Location</Reveal>
          <Reveal className={styles.directionsLogo} delay={60}>
            <h2 className={styles.srOnly}>{E.venueName}</h2>
            <GalleryMark src={galleryLogo} />
          </Reveal>
          <Reveal className={styles.address} delay={120}>
            <span>{E.venueAddress}</span>
            <button type="button" onClick={() => copy(`${E.venueAddress} ${E.venueName}`, '주소를 복사했습니다.')} className={styles.copyBtn}>주소 복사</button>
          </Reveal>
          <Reveal className={styles.mapFrame} delay={160}>
            {KAKAO_JS_KEY && !mapFailed ? <KakaoVenueMap onFail={onMapFail} /> : <VenueMap />}
          </Reveal>
          <Reveal className={styles.routes} delay={200}>
            {E.directions.map(d => (
              <div key={d.label} className={styles.route}>
                <span className={`${styles.routeBadge} ${styles[`route_${d.kind}`]}`}>{d.label}</span>
                <p className={styles.routeText}>{d.text}</p>
              </div>
            ))}
          </Reveal>
          <Reveal className={styles.mapButtons} delay={240}>
            {maps.map(({ label, href, Icon }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={styles.mapBtn} aria-label={`${label}에서 보기`}>
                <span className={styles.mapIcon}><Icon /></span>
                <span className={styles.mapLabel}>{label}</span>
              </a>
            ))}
          </Reveal>
        </section>
        </div>

      </main>

      <div className={`${styles.snap} ${styles.snapLast}`} data-snap="공유">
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
      <footer className={styles.footer}>
        <Star className={styles.footerStar} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={E.wordmark} alt={E.title} className={styles.footerWordmark} width={1316} height={113} />
        <p>{E.hostKo} {E.year} 졸업전시회</p>
        <p className={styles.footerEn}>{E.hostEn} · {E.year} Graduate Exhibition</p>
      </footer>
      </div>

      <SectionDots />

      <div className={`${styles.toast} ${toast ? styles.toastShow : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
