"use client";
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { extractYoutubeId, youtubeEmbedUrl } from '@/lib/youtube';
import { Play, X, ChevronLeft, ChevronRight, Sun, Moon, Wrench, ExternalLink } from 'lucide-react';

const THEME_KEY = 'portfolio_theme';
const ADMIN_UNLOCK_KEY = 'portfolio_admin_unlocked';
const ADMIN_PASSWORD = 'sg2685';

const navItemClass = (active: boolean) =>
  `shrink-0 px-4 md:px-5 py-3.5 text-sm font-bold transition border-b-2 ${active
    ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400'
    : 'text-slate-500 dark:text-neutral-400 border-transparent hover:text-slate-800 dark:hover:text-neutral-200'}`;

const iconButtonClass = "w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 transition";

export default function PortfolioPage() {
  const router = useRouter();
  const [years, setYears] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeYear, setActiveYear] = useState<number | 'all'>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const [showAdminGate, setShowAdminGate] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminError, setAdminError] = useState('');

  useEffect(() => {
    let stored: string | null = null;
    try { stored = localStorage.getItem(THEME_KEY); } catch { /* 프라이빗 모드 등 접근 불가 시 무시 */ }
    const initial = stored === 'dark' ? 'dark' : 'light';
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'light' ? 'dark' : 'light';
      try { localStorage.setItem(THEME_KEY, next); } catch { /* 무시 */ }
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  };

  const openAdminGate = () => { setAdminPassword(''); setAdminError(''); setShowAdminGate(true); };
  const handleAdminSubmit = () => {
    if (adminPassword === ADMIN_PASSWORD) {
      try { sessionStorage.setItem(ADMIN_UNLOCK_KEY, '1'); } catch { /* 무시 */ }
      router.push('/portfolio/admin');
    } else {
      setAdminError('비밀번호가 올바르지 않습니다.');
    }
  };

  const fetchAll = async () => {
    const [{ data: yearsData }, { data: itemsData }] = await Promise.all([
      supabase.from('portfolio_years').select('*').order('sort_order', { ascending: false }),
      supabase.from('portfolio_items').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
    ]);
    setYears(yearsData || []);
    setItems(itemsData || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    const channel = supabase.channel('public_portfolio_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_years' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_items' }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const filteredItems = useMemo(() => activeYear === 'all' ? items : items.filter(i => i.year_id === activeYear), [items, activeYear]);
  // 라이트박스로 확대해 볼 수 있는 항목(이미지/영상/유튜브)만 별도로 추림 — 링크형 작품은 외부 사이트로 바로 이동하므로 제외
  const mediaItems = useMemo(() => filteredItems.filter(i => i.media_type !== 'link'), [filteredItems]);
  const yearLabel = (id: number) => years.find(y => y.id === id)?.label || '';

  const closeLightbox = () => setLightboxIndex(null);
  const showPrev = useCallback(() => setLightboxIndex(i => (i === null ? null : (i - 1 + mediaItems.length) % mediaItems.length)), [mediaItems.length]);
  const showNext = useCallback(() => setLightboxIndex(i => (i === null ? null : (i + 1) % mediaItems.length)), [mediaItems.length]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') showPrev();
      else if (e.key === 'ArrowRight') showNext();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [lightboxIndex, showPrev, showNext]);

  const activeItem = lightboxIndex !== null ? mediaItems[lightboxIndex] : null;

  return (
    <div className="min-h-dvh bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 font-sans selection:bg-indigo-400/30 transition-colors">

      {/* 관리자 접속 비밀번호 모달 */}
      {showAdminGate && (
        <div className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowAdminGate(false)}>
          <div className="bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl w-full max-w-xs p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-slate-900 dark:text-neutral-100 mb-3 flex items-center gap-1.5"><Wrench size={14} className="text-indigo-500 dark:text-indigo-400" /> 관리자 페이지 접속</h3>
            <input
              type="password"
              autoFocus
              value={adminPassword}
              onChange={e => { setAdminPassword(e.target.value); setAdminError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') handleAdminSubmit(); }}
              placeholder="비밀번호"
              className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md p-2.5 text-sm text-slate-900 dark:text-neutral-100 outline-none focus:border-indigo-400"
            />
            {adminError && <p className="text-xs text-red-500 mt-2">{adminError}</p>}
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowAdminGate(false)} className="px-3 py-2 text-xs font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-800 dark:hover:text-neutral-200 transition">취소</button>
              <button onClick={handleAdminSubmit} className="px-4 py-2 text-xs font-bold bg-indigo-600 text-white rounded-md hover:bg-indigo-500 transition">입장</button>
            </div>
          </div>
        </div>
      )}

      {/* 상단 네비 */}
      <header className="border-b border-slate-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-3.5 flex items-center justify-between">
          <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과 로고" className="h-8 md:h-9 w-auto invert dark:invert-0 transition-[filter]" />
          <div className="flex items-center gap-2">
            <button onClick={toggleTheme} aria-label={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'} title={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'} className={iconButtonClass}>
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <button onClick={openAdminGate} aria-label="관리자 페이지" title="관리자 페이지" className={iconButtonClass}>
              <Wrench size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* 연도(게시판) 메뉴바 */}
      <nav className="sticky top-0 z-20 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-slate-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-5 md:px-8 flex gap-1 overflow-x-auto scrollbar-hide">
          <button onClick={() => setActiveYear('all')} className={navItemClass(activeYear === 'all')}>전체</button>
          {years.map(y => (
            <button key={y.id} onClick={() => setActiveYear(y.id)} className={navItemClass(activeYear === y.id)}>{y.label}</button>
          ))}
        </div>
      </nav>

      {/* 히어로 */}
      <section className="relative isolate overflow-hidden border-b border-slate-200 dark:border-neutral-800">
        <div className="absolute inset-0 -z-10">
          <img src="/background_login.png" alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-white/85 dark:bg-neutral-900/85" />
        </div>
        <div className="max-w-5xl mx-auto px-5 md:px-8 py-16 md:py-24 text-center">
          <p className="text-indigo-600 dark:text-indigo-400 text-xs md:text-sm font-bold tracking-[0.2em] uppercase mb-4">Shingu College</p>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight mb-5 break-keep">사진영상콘텐츠과<br className="md:hidden" /> 포트폴리오</h1>
          <p className="text-slate-500 dark:text-neutral-400 text-sm md:text-base max-w-xl mx-auto break-keep">학생들이 직접 기획하고 촬영한 사진과 영상 작품을 만나보세요.</p>
        </div>
      </section>

      {/* 갤러리 */}
      <main className="max-w-7xl mx-auto px-5 md:px-8 py-10 md:py-14 min-h-[40vh]">
        {loading ? (
          <div className="py-32 text-center text-slate-400 dark:text-neutral-600 text-sm">불러오는 중입니다...</div>
        ) : filteredItems.length === 0 ? (
          <div className="py-32 text-center text-slate-400 dark:text-neutral-600 text-sm">등록된 작품이 없습니다.</div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 md:gap-5">
            {filteredItems.map(item => {
              const cardClass = "group relative block w-full mb-4 md:mb-5 break-inside-avoid rounded-xl overflow-hidden bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 hover:border-indigo-300 dark:hover:border-neutral-600 shadow-sm hover:shadow-md transition text-left";
              const overlay = (
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition">
                  <p className="text-sm font-bold text-white truncate">{item.title}</p>
                  {item.author_name && <p className="text-xs text-neutral-300 mt-0.5 truncate">{item.author_name}</p>}
                </div>
              );

              if (item.media_type === 'link') {
                return (
                  <a key={item.id} href={item.link_url || '#'} target="_blank" rel="noopener noreferrer" className={cardClass}>
                    <img src={item.thumbnail_url} alt={item.title} loading="lazy" className="w-full h-auto block transition duration-500 group-hover:scale-[1.03]" />
                    <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 backdrop-blur flex items-center justify-center">
                      <ExternalLink size={13} className="text-white" />
                    </div>
                    {overlay}
                  </a>
                );
              }

              const idx = mediaItems.indexOf(item);
              return (
                <button key={item.id} onClick={() => setLightboxIndex(idx)} className={cardClass}>
                  {item.media_type === 'video' && !item.thumbnail_url ? (
                    <video src={item.media_url} muted playsInline preload="metadata" className="w-full h-auto block" />
                  ) : (
                    <img src={item.thumbnail_url || item.media_url} alt={item.title} loading="lazy" className="w-full h-auto block transition duration-500 group-hover:scale-[1.03]" />
                  )}
                  {(item.media_type === 'video' || item.media_type === 'youtube') && (
                    <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 backdrop-blur flex items-center justify-center">
                      <Play size={14} className="text-white fill-white ml-0.5" />
                    </div>
                  )}
                  {overlay}
                </button>
              );
            })}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-neutral-800 py-10 text-center">
        <p className="text-sm font-bold text-slate-700 dark:text-neutral-300 mb-2">신구대학교 사진영상콘텐츠과</p>
        <p className="text-xs text-slate-500 dark:text-neutral-500 leading-relaxed break-keep px-5">
          13174 성남시 중원구 광명로 377(금광2동 2685) 남관 105호 정보미디어학부 사진영상콘텐츠과<br />
          문의 : 031-740-1319
        </p>
        <p className="text-[11px] text-slate-400 dark:text-neutral-600 mt-3 px-5 break-keep">
          ⓒ 2026 Dept. of Photography &amp; Visual Contents, Shingu College ALL RIGHTS RESERVED.
        </p>
      </footer>

      {/* 라이트박스 (항상 다크 배경 — 미디어 감상용) */}
      {activeItem && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-sm flex flex-col" onClick={closeLightbox}>
          <div className="flex justify-end p-4 shrink-0">
            <button onClick={closeLightbox} aria-label="닫기" className="w-10 h-10 rounded-full bg-neutral-900/80 flex items-center justify-center text-white hover:bg-neutral-800 transition"><X size={18} /></button>
          </div>
          <div className="relative flex-1 flex items-center justify-center px-4 md:px-20 min-h-0" onClick={e => e.stopPropagation()}>
            {mediaItems.length > 1 && (
              <button onClick={showPrev} aria-label="이전 작품" className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-neutral-900/80 items-center justify-center text-white hover:bg-neutral-800 transition"><ChevronLeft size={20} /></button>
            )}
            {activeItem.media_type === 'video' ? (
              <video src={activeItem.media_url} controls autoPlay className="max-w-full max-h-[65vh] rounded-lg" />
            ) : activeItem.media_type === 'youtube' ? (
              (() => {
                const ytId = extractYoutubeId(activeItem.link_url || '');
                return ytId ? (
                  <iframe
                    src={youtubeEmbedUrl(ytId)}
                    title={activeItem.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full max-w-3xl aspect-video rounded-lg"
                  />
                ) : null;
              })()
            ) : (
              <img src={activeItem.media_url} alt={activeItem.title} className="max-w-full max-h-[65vh] object-contain rounded-lg" />
            )}
            {mediaItems.length > 1 && (
              <button onClick={showNext} aria-label="다음 작품" className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-neutral-900/80 items-center justify-center text-white hover:bg-neutral-800 transition"><ChevronRight size={20} /></button>
            )}
          </div>
          <div className="px-5 md:px-8 py-5 md:py-6 text-center max-w-2xl mx-auto shrink-0" onClick={e => e.stopPropagation()}>
            <p className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider mb-1">{yearLabel(activeItem.year_id)}</p>
            <h3 className="text-lg md:text-xl font-bold text-white mb-1.5 break-keep">{activeItem.title}</h3>
            {activeItem.author_name && <p className="text-xs text-neutral-400 mb-2">{activeItem.author_name}</p>}
            {activeItem.description && <p className="text-sm text-neutral-400 break-keep leading-relaxed">{activeItem.description}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
