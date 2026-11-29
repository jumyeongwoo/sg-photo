"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { EXHIBITION as E } from '../content';
import { Countdown, OPENING_MS, Star, useNow } from '../shared';
import styles from './catalogue.module.css';

// pdf.js 작업 파일은 패키지 버전과 같은 것을 public/pdfjs 에 둔다 (pdfjs-dist 버전을 올리면 같이 교체)
const PDF_WORKER = '/pdfjs/pdf.worker-6.4.299.min.mjs';

type Loaded =
  | { state: 'loading'; unlocked?: boolean }
  | { state: 'locked'; wrong: boolean }
  | { state: 'config' }
  | { state: 'empty'; preview: boolean }
  | { state: 'error' }
  | { state: 'ready'; preview: boolean; doc: PDFDocumentProxy; aspect: number };

/* ───────────── PDF 한 쪽을 캔버스에 그림 (lazy면 화면에 보일 때 그림) ───────────── */
function PdfPage({ doc, n, width, lazy = false, className }: { doc: PDFDocumentProxy; n: number; width: number; lazy?: boolean; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(!lazy);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    if (!lazy) return;
    const el = canvasRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setVisible(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [lazy]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !visible || width <= 0) return;
    let task: RenderTask | null = null;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(n);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: (width * dpr) / base.width });
      const off = document.createElement('canvas');
      off.width = Math.round(viewport.width);
      off.height = Math.round(viewport.height);
      task = page.render({ canvas: off, viewport });
      try { await task.promise; } catch { return; }
      if (cancelled) return;
      // 다 그린 뒤 한 번에 옮겨서 크기 바꿀 때 깜빡이지 않게 함
      canvas.width = off.width;
      canvas.height = off.height;
      canvas.getContext('2d')?.drawImage(off, 0, 0);
      setDrawn(true);
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, n, width, visible]);

  return <canvas ref={canvasRef} className={`${styles.pdfCanvas} ${drawn ? styles.pdfCanvasOn : ''} ${className || ''}`} aria-label={`${n}쪽`} role="img" />;
}

// 펼침면 구성: 첫 장(표지)과 마지막 장은 늘 한 쪽만, 그 사이는 2·3, 4·5 … 로 펼침
function buildSpreads(count: number, spread: boolean): number[][] {
  if (!spread || count <= 2) return Array.from({ length: count }, (_, i) => [i + 1]);
  const out: number[][] = [[1]];
  for (let p = 2; p < count; p += 2) out.push(p + 1 < count ? [p, p + 1] : [p]);
  out.push([count]);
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
function Waiting({ now, mode, onRetry, onPassword, wrong, checking }: {
  now: number | null;
  mode: 'locked' | 'empty' | 'error' | 'config';
  onRetry?: () => void;
  onPassword?: (pw: string) => void;
  wrong?: boolean;
  checking?: boolean;
}) {
  const [pw, setPw] = useState('');
  return (
    <div className={styles.waiting}>
      <div className={styles.waitingArt} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={E.heroImage} alt="" />
      </div>
      <div className={styles.waitingBody}>
        <Star className={styles.waitingStar} />
        <p className={styles.waitingEyebrow}>Catalogue</p>
        <h1 className={styles.waitingTitle}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={E.wordmark} alt={E.title} width={1316} height={113} />
        </h1>
        {mode === 'locked' ? (
          <>
            <p className={styles.waitingText}>도록은 오픈식과 함께 공개됩니다</p>
            <p className={styles.waitingWhen}>{E.openingText}</p>
            <Countdown now={now} className={styles.waitingCountdown} />
            {/* 오픈식 전 미리보기: 비밀번호는 서버에서 확인 */}
            <form className={styles.pwForm} onSubmit={e => { e.preventDefault(); if (pw.trim()) onPassword?.(pw.trim()); }}>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pw}
                onChange={e => setPw(e.target.value)}
                placeholder="미리보기 비밀번호"
                aria-label="미리보기 비밀번호"
                className={`${styles.pwInput} ${wrong ? styles.pwInputWrong : ''}`}
              />
              <button type="submit" className={styles.pwButton} disabled={checking || !pw.trim()}>{checking ? '확인 중' : '열기'}</button>
            </form>
            {wrong && <p className={styles.pwError}>비밀번호가 맞지 않습니다.</p>}
          </>
        ) : mode === 'empty' ? (
          <p className={styles.waitingText}>도록을 준비하고 있습니다. 조금만 기다려주세요.</p>
        ) : mode === 'config' ? (
          <p className={styles.waitingText}>미리보기 설정이 아직 끝나지 않았습니다. 관리자에게 문의해주세요.</p>
        ) : (
          <>
            <p className={styles.waitingText}>도록을 불러오지 못했습니다.</p>
            <button type="button" className={styles.waitingRetry} onClick={onRetry}>다시 시도</button>
          </>
        )}
        <Link href={E.path} className={styles.waitingBack}>← 초대장으로 돌아가기</Link>
      </div>
    </div>
  );
}

/* ───────────── 도록 넘겨보기 ───────────── */
function Reader({ doc, aspect: ASPECT, preview }: { doc: PDFDocumentProxy; aspect: number; preview: boolean }) {
  const count = doc.numPages;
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
    [spreads[index + 1], spreads[index - 1]].forEach(s => s?.forEach(n => { doc.getPage(n).catch(() => {}); }));
  }, [spreads, index, doc]);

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
  const cols = current.length; // 한 쪽만 보일 때(첫 장·마지막 장)는 가운데에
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
        <h1 className={styles.barTitle}>
          <Star className={styles.barStar} />
          <span className={styles.barName}>{E.title}</span>
          <span className={styles.barSub}>도록</span>
          {preview && <span className={styles.previewBadge}>미리보기</span>}
        </h1>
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

      <div ref={stageRef} className={styles.stage} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        {pageH > 0 && (
          <div
            key={current.join('-')}
            className={`${styles.spread} ${dir > 0 ? styles.fromRight : styles.fromLeft}`}
            style={{ width: pageW * cols, height: pageH }}
          >
            {current.map((n, i) => (
              <div key={n} className={`${styles.sheet} ${current.length === 2 ? (i === 0 ? styles.sheetLeft : styles.sheetRight) : ''}`} style={{ width: pageW, height: pageH }}>
                <PdfPage doc={doc} n={n} width={pageW} />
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
                  <PdfPage doc={doc} n={n} width={160} lazy />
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
              <PdfPage key={n} doc={doc} n={n} width={Math.min(1100, Math.max(320, stage.w - 32))} className={styles.zoomPage} />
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

/* ───────────── 불러오는 중 ───────────── */
function Loading({ unlocked }: { unlocked?: boolean }) {
  return (
    <div className={styles.loading}>
      <Star className={styles.loadingStar} />
      {unlocked && <p className={styles.loadingOk}>비밀번호가 확인되었습니다</p>}
      <p>도록을 불러오는 중입니다</p>
    </div>
  );
}

// 오픈식 전 미리보기 비밀번호는 이 탭에 있는 동안만 기억 (새로고침해도 다시 묻지 않게)
const PW_KEY = 'catalogue-preview-password';
const savedPassword = () => { try { return sessionStorage.getItem(PW_KEY) || ''; } catch { return ''; } };
const savePassword = (pw: string) => { try { if (pw) sessionStorage.setItem(PW_KEY, pw); else sessionStorage.removeItem(PW_KEY); } catch { /* 저장 불가 */ } };

async function fetchCatalogue(password: string): Promise<{ state: string; preview?: boolean; url?: string; wrongPassword?: boolean }> {
  const res = await fetch('/api/exhibition/2026/catalogue', { cache: 'no-store', headers: password ? { 'x-catalogue-password': password } : {} });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

export default function Catalogue() {
  const now = useNow();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const passwordRef = useRef<string | null>(null);
  const [checking, setChecking] = useState(false);
  const opened = now !== null && now >= OPENING_MS;

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    (async () => {
      try {
        if (passwordRef.current === null) passwordRef.current = savedPassword();
        const password = passwordRef.current;
        const info = await fetchCatalogue(password);
        if (cancelled) return;
        setChecking(false);
        if (info.state === 'locked') {
          if (password) savePassword('');
          setLoaded({ state: 'locked', wrong: !!info.wrongPassword });
          return;
        }
        if (password) savePassword(password);
        if (info.state === 'config') { setLoaded({ state: 'config' }); return; }
        if (info.state !== 'ready' || !info.url) { setLoaded({ state: 'empty', preview: !!info.preview }); return; }
        // 비밀번호가 맞으면 PDF를 받는 동안 잠금 화면 대신 불러오는 화면을 보여줌
        setLoaded({ state: 'loading', unlocked: !!password && !!info.preview });
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER;
        // 용량이 큰 PDF라 전체를 미리 받지 않고 보는 쪽에 필요한 부분만 나눠 받음
        const loadingTask = pdfjs.getDocument({ url: info.url, disableAutoFetch: true, disableStream: true, rangeChunkSize: 1 << 19 });
        task = loadingTask;
        const doc = await loadingTask.promise;
        const first = (await doc.getPage(1)).getViewport({ scale: 1 });
        if (cancelled) return;
        setLoaded({ state: 'ready', preview: !!info.preview, doc, aspect: first.width / first.height });
      } catch (err) {
        console.error('도록을 불러오지 못했습니다:', err);
        if (!cancelled) { setChecking(false); setLoaded({ state: 'error' }); }
      }
    })();
    return () => { cancelled = true; task?.destroy(); };
  }, [attempt]);

  // 화면을 열어 둔 채 오픈식 시각이 지나면 다시 불러옴
  useEffect(() => {
    if (opened && loaded.state === 'locked') {
      const t = setTimeout(() => setAttempt(a => a + 1), 1500);
      return () => clearTimeout(t);
    }
  }, [opened, loaded.state]);

  return (
    <div className={styles.page}>
      {loaded.state === 'ready' ? (
        <Reader doc={loaded.doc} aspect={loaded.aspect} preview={loaded.preview} />
      ) : loaded.state === 'loading' ? (
        <Loading unlocked={loaded.unlocked} />
      ) : loaded.state === 'error' ? (
        <Waiting now={now} mode="error" onRetry={() => { setLoaded({ state: 'loading' }); setAttempt(a => a + 1); }} />
      ) : (
        <Waiting
          now={now}
          mode={loaded.state === 'config' ? 'config' : loaded.state === 'locked' && !opened ? 'locked' : 'empty'}
          wrong={loaded.state === 'locked' && loaded.wrong}
          checking={checking}
          onPassword={pw => { passwordRef.current = pw; setChecking(true); setAttempt(a => a + 1); }}
        />
      )}
    </div>
  );
}
