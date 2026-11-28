"use client";

import React, { useEffect, useState } from 'react';
import { EXHIBITION as E } from './content';
import styles from './shared.module.css';

/* ───────────── 포스터의 ★ ───────────── */
export function Star({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 95" className={className} aria-hidden="true">
      <path d="M50 0 L61.8 36.3 L100 36.3 L69.1 58.8 L80.9 95 L50 72.6 L19.1 95 L30.9 58.8 L0 36.3 L38.2 36.3 Z" fill="currentColor" />
    </svg>
  );
}

/* ───────────── 갤러리 은 로고 (원·평행사변형·삼각형 + 글자) ───────────── */
// src(원본 로고 PNG)가 있으면 그 이미지를, 없으면 포스터를 보고 다시 그린 SVG를 보여줌
export function GalleryMark({ className, src }: { className?: string; src?: string }) {
  if (src) {
    return (
      <span className={`${styles.gallery} ${className || ''}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="Gallery Eun 갤러리 은" className={styles.galleryImg} />
      </span>
    );
  }
  return (
    <span className={`${styles.gallery} ${className || ''}`} role="img" aria-label="Gallery Eun 갤러리 은">
      <svg viewBox="0 0 768 236" className={styles.galleryShapes} aria-hidden="true">
        <circle cx="118" cy="118" r="118" fill="currentColor" />
        <path d="M205 0 H273 L503 236 H435 Z" fill="currentColor" />
        <path d="M523 0 V236 H768 Z" fill="currentColor" />
      </svg>
      <span className={styles.galleryText} aria-hidden="true">
        <span className={styles.galleryEn}>Gallery Eun</span>
        <span className={styles.galleryKo}>갤러리 은</span>
      </span>
    </span>
  );
}

/* ───────────── 현재 시각 (1초마다). 서버 렌더와 첫 화면에서는 null ───────────── */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t0 = setTimeout(tick, 0);
    const t = setInterval(tick, intervalMs);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [intervalMs]);
  return now;
}

export const OPENING_MS = Date.parse(E.openingAt);
export const CLOSING_MS = Date.parse(E.closingAt);

export type Phase = 'before' | 'open' | 'closed';
export const phaseAt = (now: number): Phase => (now < OPENING_MS ? 'before' : now < CLOSING_MS ? 'open' : 'closed');

/* ───────────── 오픈식까지 남은 시간: 숫자가 바뀔 때 위로 굴러 올라감 ───────────── */
function Digit({ value }: { value: string }) {
  return (
    <span className={styles.digit}>
      <span key={value} className={styles.digitInner}>{value}</span>
    </span>
  );
}

function Unit({ value, label, pad = 2 }: { value: number | null; label: string; pad?: number }) {
  const text = value === null ? '-'.repeat(pad) : String(value).padStart(pad, '0');
  return (
    <span className={styles.unit}>
      <span className={styles.unitNum} aria-hidden="true">
        {Array.from(text).map((ch, i) => <Digit key={i} value={ch} />)}
      </span>
      <span className={styles.unitLabel}>{label}</span>
    </span>
  );
}

export function Countdown({ now, className, tone = 'light' }: { now: number | null; className?: string; tone?: 'light' | 'dark' }) {
  const left = now === null ? null : Math.max(0, OPENING_MS - now);
  const d = left === null ? null : Math.floor(left / 86400000);
  const h = left === null ? null : Math.floor(left / 3600000) % 24;
  const m = left === null ? null : Math.floor(left / 60000) % 60;
  const s = left === null ? null : Math.floor(left / 1000) % 60;
  const sr = left === null ? '' : `오픈식까지 ${d}일 ${h}시간 ${m}분 남았습니다`;
  return (
    <div className={`${styles.countdown} ${tone === 'dark' ? styles.countdownDark : ''} ${className || ''}`}>
      <span className={styles.srOnly} aria-live="off">{sr}</span>
      <Unit value={d} label="Days" pad={d !== null && d >= 100 ? 3 : 2} />
      <span className={styles.colon} aria-hidden="true">:</span>
      <Unit value={h} label="Hours" />
      <span className={styles.colon} aria-hidden="true">:</span>
      <Unit value={m} label="Minutes" />
      <span className={styles.colon} aria-hidden="true">:</span>
      <Unit value={s} label="Seconds" />
    </div>
  );
}
