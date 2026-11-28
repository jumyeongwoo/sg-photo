"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EXHIBITION as E } from '../content';
import { Countdown, OPENING_MS, Star, useNow } from '../shared';
import styles from './catalogue.module.css';

// 도록 쪽 이미지 정보. 오픈식 전에는 서버가 내려주지 않아 경로가 화면 코드에 드러나지 않는다
export type CataloguePages = { dir: string; count: number; width: number; height: number };

// 펼침면 구성: 표지(1쪽)는 혼자, 그다음부터 2·3, 4·5 … (마지막이 남으면 혼자)
function buildSpreads(count: number, spread: boolean): number[][] {
  if (!spread) return Array.from({ length: count }, (_, i) => [i + 1]);
  const out: number[][] = [[1]];
  for (let p = 2; p <= count; p += 2) out.push(p + 1 <= count ? [p, p + 1] : [p]);
  return out;
}

const readPageParam = (count: number) => {
  const n = Number(new URLSearchParams(window.location.search).get('p'));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, count) : 1;
};

const writePageParam = (page: number) => {
  const url = new URL(window.location.href);
  if (page <= 1) url.searchParams.delete('p'); else url.searchParams.set('p', String(page));
  window.history.replaceState(null, '', url.toString());
};

/* ───────────── 공개 전 / 준비 중 화면 ───────────── */
function Waiting({ now, ready }: { now: number | null; ready: boolean }) {
  return (
    <div className={styles.waiting}>
      <div className={styles.waitingArt} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={E.heroImage} alt="" />
      </div>
      <div className={styles.waitingBody}>
        <Star className={styles.waitingStar} />
        <p className={styles.waitingEyebrow}>Catalogue</p>
        <h1 className={styles.waitingTitle}>{E.title}</h1>
        {!ready ? (
          <>
            <p className={styles.waitingText}>도록은 오픈식과 함께 공개됩니다</p>
            <p className={styles.waitingWhen}>{E.openingText}</p>
            <Countdown now={now} className={styles.waitingCountdown} />
          </>
        ) : (
          <p className={styles.waitingText}>도록을 준비하고 있습니다. 조금만 기다려주세요.</p>
        )}
        <Link href={E.path} className={styles.waitingBack}>← 초대장으로 돌아가기</Link>
      </div>
    </div>
  );
}

/* ───────────── 도록 넘겨보기 ───────────── */
function Reader({ pages }: { pages: CataloguePages }) {
  const count = pages.count;
  const ASPECT = pages.width > 0 && pages.height > 0 ? pages.width / pages.height : 1 / Math.SQRT2;
  const pageSrc = useCallback((n: number) => `${pages.dir}/${String(n).padStart(3, '0')}.jpg`, [pages.dir]);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [page, setPage] = useState(1); // 지금 보고 있는 펼침면의 첫 쪽
  const [dir, setDir] = useState<1 | -1>(1);
  const [grid, setGrid] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [hintHidden, setHintHidden] = useState(false);
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);

  // 가로가 충분히 넓으면 두 쪽씩 펼쳐 보여줌
  const spreadMode = stage.w >= 760 && stage.w / Math.max(stage.h, 1) > ASPECT * 1.6;
  const spreads = useMemo(() => buildSpreads(count, spreadMode), [count, spreadMode]);
  const index = Math.max(0, spreads.findIndex(s => s.includes(page)));
  const current = useMemo(() => spreads[index] || [1], [spreads, index]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setStage({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 주소의 ?p=쪽 으로 시작 위치를 정하고, 넘길 때마다 주소에 반영 (링크로 특정 쪽 공유 가능)
  const [urlReady, setUrlReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => { setPage(readPageParam(count)); setUrlReady(true); }, 0);
    return () => clearTimeout(t);
  }, [count]);

  useEffect(() => { if (urlReady) writePageParam(current[0]); }, [current, urlReady]);

  const go = useCallback((delta: number) => {
    const next = spreads[index + delta];
    if (!next) return;
    setDir(delta > 0 ? 1 : -1);
    setPage(next[0]);
    setHintHidden(true);
  }, [spreads, index]);

  const jump = useCallback((p: number) => {
    setDir(p >= page ? 1 : -1);
    setPage(p);
    setGrid(false);
    setHintHidden(true);
  }, [page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setGrid(false); setZoom(false); return; }
      if (grid || zoom) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
      if (e.key === 'Home') jump(1);
      if (e.key === 'End') jump(count);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, jump, grid, zoom, count]);

  // 앞뒤 펼침면 이미지를 미리 받아 둠
  useEffect(() => {
    [spreads[index + 1], spreads[index - 1], spreads[index + 2]].forEach(s => s?.forEach(n => { const img = new Image(); img.src = pageSrc(n); }));
  }, [spreads, index, pageSrc]);

  const onPointerDown = (e: React.PointerEvent) => { swipe.current = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) { go(dx < 0 ? 1 : -1); return; }
    // 짧게 누르면 화면 왼쪽/오른쪽으로 넘김
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && performance.now() - s.t < 400) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      if (x < 0.3) go(-1); else if (x > 0.7) go(1);
    }
  };

  // 화면에 꽉 차게 쪽 크기 계산
  const cols = current.length === 2 || (spreadMode && current[0] !== 1) ? 2 : 1;
  const pad = stage.w < 600 ? 20 : 48;
  const pageH = Math.max(0, Math.min(stage.h - pad * 2, (stage.w - pad * 2) / (ASPECT * (spreadMode ? 2 : 1))));
  const pageW = pageH * ASPECT;
  const label = current.length === 2 ? `${current[0]}–${current[1]}` : `${current[0]}`;

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return (
    <div className={styles.reader}>
      <header className={styles.bar}>
        <Link href={E.path} className={styles.barBack} aria-label="초대장으로 돌아가기">
          <span aria-hidden="true">←</span><span className={styles.barBackText}>초대장</span>
        </Link>
        <h1 className={styles.barTitle}><Star className={styles.barStar} /> {E.title} <span className={styles.barSub}>도록</span></h1>
        <div className={styles.barActions}>
          <span className={styles.barPage}>{label} <span>/ {count}</span></span>
          <button type="button" className={styles.iconBtn} onClick={() => setGrid(true)} aria-label="전체 쪽 보기">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
          </button>
          <button type="button" className={styles.iconBtn} onClick={() => setZoom(true)} aria-label="크게 보기">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M16 16l4.5 4.5M11 8.2v5.6M8.2 11h5.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </button>
          <button type="button" className={`${styles.iconBtn} ${styles.hideOnTouch}`} onClick={toggleFullscreen} aria-label="전체 화면">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </header>

      <div ref={stageRef} className={styles.stage} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onDoubleClick={() => setZoom(true)}>
        {pageH > 0 && (
          <div
            key={current.join('-')}
            className={`${styles.spread} ${dir > 0 ? styles.fromRight : styles.fromLeft}`}
            style={{ width: pageW * cols, height: pageH, justifyContent: cols === 2 && current.length === 1 ? (current[0] === 1 ? 'flex-end' : 'flex-start') : 'center' }}
          >
            {current.map((n, i) => (
              <div key={n} className={`${styles.sheet} ${current.length === 2 ? (i === 0 ? styles.sheetLeft : styles.sheetRight) : ''}`} style={{ width: pageW, height: pageH }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={pageSrc(n)} alt={`${n}쪽`} draggable={false} />
              </div>
            ))}
            {current.length === 2 && <span className={styles.gutter} aria-hidden="true" />}
          </div>
        )}

        <button type="button" className={`${styles.nav} ${styles.navPrev}`} onClick={e => { e.stopPropagation(); go(-1); }} onPointerUp={e => e.stopPropagation()} disabled={index === 0} aria-label="이전 쪽">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" className={`${styles.nav} ${styles.navNext}`} onClick={e => { e.stopPropagation(); go(1); }} onPointerUp={e => e.stopPropagation()} disabled={index === spreads.length - 1} aria-label="다음 쪽">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>

        <p className={`${styles.hint} ${hintHidden ? styles.hintHidden : ''}`} aria-hidden="true">옆으로 밀거나 화살표를 눌러 넘겨보세요</p>
      </div>

      <footer className={styles.scrub}>
        <input
          type="range"
          min={1}
          max={count}
          value={current[0]}
          onChange={e => jump(Number(e.target.value))}
          aria-label="쪽 이동"
          style={{ '--progress': `${count > 1 ? ((current[0] - 1) / (count - 1)) * 100 : 100}%` } as React.CSSProperties}
        />
      </footer>

      {grid && (
        <div className={styles.grid} role="dialog" aria-modal="true" aria-label="전체 쪽">
          <div className={styles.gridHead}>
            <p>전체 {count}쪽</p>
            <button type="button" className={styles.iconBtn} onClick={() => setGrid(false)} aria-label="닫기">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          </div>
          <ul className={styles.gridList}>
            {Array.from({ length: count }, (_, i) => i + 1).map(n => (
              <li key={n}>
                <button type="button" onClick={() => jump(n)} className={`${styles.thumb} ${current.includes(n) ? styles.thumbOn : ''}`} style={{ aspectRatio: `${ASPECT}` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pageSrc(n)} alt="" loading="lazy" />
                </button>
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {zoom && (
        <div className={styles.zoom} role="dialog" aria-modal="true" aria-label={`${label}쪽 크게 보기`}>
          <div className={styles.zoomScroll}>
            {current.map(n => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={n} src={pageSrc(n)} alt={`${n}쪽`} />
            ))}
          </div>
          <button type="button" className={`${styles.iconBtn} ${styles.zoomClose}`} onClick={() => setZoom(false)} aria-label="닫기">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
      )}
    </div>
  );
}

export default function Catalogue({ openedOnServer, pages }: { openedOnServer: boolean; pages: CataloguePages | null }) {
  const router = useRouter();
  const now = useNow();
  const opened = now === null ? openedOnServer : now >= OPENING_MS;
  // 화면을 열어 둔 채 오픈식 시각이 지나면 서버에서 도록 정보를 다시 받아옴
  useEffect(() => { if (opened && !openedOnServer) router.refresh(); }, [opened, openedOnServer, router]);
  return (
    <div className={styles.page}>
      {opened && pages && pages.count > 0 ? <Reader pages={pages} /> : <Waiting now={now} ready={opened} />}
    </div>
  );
}
