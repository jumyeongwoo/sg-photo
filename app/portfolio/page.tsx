"use client";
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Play, X, ChevronLeft, ChevronRight } from 'lucide-react';

const chipClass = (active: boolean) =>
  `shrink-0 px-4 py-1.5 rounded-full text-xs font-bold border transition ${active
    ? 'bg-indigo-500 border-indigo-400 text-white shadow-sm'
    : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-neutral-200'}`;

export default function PortfolioPage() {
  const [years, setYears] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeYear, setActiveYear] = useState<number | 'all'>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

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
  const yearLabel = (id: number) => years.find(y => y.id === id)?.label || '';
  const heroImage = useMemo(() => items.find(i => i.media_type === 'image'), [items]);

  const closeLightbox = () => setLightboxIndex(null);
  const showPrev = useCallback(() => setLightboxIndex(i => (i === null ? null : (i - 1 + filteredItems.length) % filteredItems.length)), [filteredItems.length]);
  const showNext = useCallback(() => setLightboxIndex(i => (i === null ? null : (i + 1) % filteredItems.length)), [filteredItems.length]);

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

  const activeItem = lightboxIndex !== null ? filteredItems[lightboxIndex] : null;

  return (
    <div className="min-h-dvh bg-neutral-950 text-white font-sans selection:bg-indigo-400/30">

      {/* 상단 네비 */}
      <header className="border-b border-neutral-900">
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-4 flex items-center gap-2.5">
          <img src="/logo_photo.png" alt="로고" className="h-7 w-auto opacity-90" />
          <span className="font-bold tracking-tight text-sm md:text-base">사진영상콘텐츠과 포트폴리오</span>
        </div>
      </header>

      {/* 히어로 */}
      <section className="relative overflow-hidden border-b border-neutral-900">
        <div className="absolute inset-0 -z-10">
          {heroImage && <img src={heroImage.media_url} alt="" className="w-full h-full object-cover opacity-20 blur-sm scale-110" />}
          <div className="absolute inset-0 bg-gradient-to-b from-neutral-950/30 via-neutral-950/80 to-neutral-950" />
        </div>
        <div className="max-w-5xl mx-auto px-5 md:px-8 py-20 md:py-32 text-center">
          <p className="text-indigo-400 text-xs md:text-sm font-bold tracking-[0.2em] uppercase mb-4">Sinku University</p>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight mb-5 break-keep">사진영상콘텐츠과<br className="md:hidden" /> 포트폴리오</h1>
          <p className="text-neutral-400 text-sm md:text-base max-w-xl mx-auto break-keep">학생들이 직접 기획하고 촬영한 사진과 영상 작품을 만나보세요.</p>
        </div>
      </section>

      {/* 연도 필터 */}
      <div className="sticky top-0 z-20 bg-neutral-950/90 backdrop-blur-md border-b border-neutral-900">
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-3 flex gap-2 overflow-x-auto scrollbar-hide">
          <button onClick={() => setActiveYear('all')} className={chipClass(activeYear === 'all')}>전체</button>
          {years.map(y => (
            <button key={y.id} onClick={() => setActiveYear(y.id)} className={chipClass(activeYear === y.id)}>{y.label}</button>
          ))}
        </div>
      </div>

      {/* 갤러리 */}
      <main className="max-w-7xl mx-auto px-5 md:px-8 py-10 md:py-14 min-h-[40vh]">
        {loading ? (
          <div className="py-32 text-center text-neutral-600 text-sm">불러오는 중입니다...</div>
        ) : filteredItems.length === 0 ? (
          <div className="py-32 text-center text-neutral-600 text-sm">등록된 작품이 없습니다.</div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 md:gap-5">
            {filteredItems.map((item, idx) => (
              <button
                key={item.id}
                onClick={() => setLightboxIndex(idx)}
                className="group relative block w-full mb-4 md:mb-5 break-inside-avoid rounded-xl overflow-hidden bg-neutral-900 border border-neutral-800 hover:border-neutral-700 transition text-left"
              >
                {item.media_type === 'video' ? (
                  <video src={item.media_url} muted playsInline preload="metadata" className="w-full h-auto block" />
                ) : (
                  <img src={item.media_url} alt={item.title} loading="lazy" className="w-full h-auto block transition duration-500 group-hover:scale-[1.03]" />
                )}
                {item.media_type === 'video' && (
                  <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 backdrop-blur flex items-center justify-center">
                    <Play size={14} className="text-white fill-white ml-0.5" />
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition">
                  <p className="text-sm font-bold text-white truncate">{item.title}</p>
                  {item.author_name && <p className="text-xs text-neutral-300 mt-0.5 truncate">{item.author_name}</p>}
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-neutral-900 py-8 text-center text-xs text-neutral-600">
        신구대학교 사진영상콘텐츠과
      </footer>

      {/* 라이트박스 */}
      {activeItem && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-sm flex flex-col" onClick={closeLightbox}>
          <div className="flex justify-end p-4 shrink-0">
            <button onClick={closeLightbox} aria-label="닫기" className="w-10 h-10 rounded-full bg-neutral-900/80 flex items-center justify-center text-white hover:bg-neutral-800 transition"><X size={18} /></button>
          </div>
          <div className="relative flex-1 flex items-center justify-center px-4 md:px-20 min-h-0" onClick={e => e.stopPropagation()}>
            {filteredItems.length > 1 && (
              <button onClick={showPrev} aria-label="이전 작품" className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-neutral-900/80 items-center justify-center text-white hover:bg-neutral-800 transition"><ChevronLeft size={20} /></button>
            )}
            {activeItem.media_type === 'video' ? (
              <video src={activeItem.media_url} controls autoPlay className="max-w-full max-h-[65vh] rounded-lg" />
            ) : (
              <img src={activeItem.media_url} alt={activeItem.title} className="max-w-full max-h-[65vh] object-contain rounded-lg" />
            )}
            {filteredItems.length > 1 && (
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
