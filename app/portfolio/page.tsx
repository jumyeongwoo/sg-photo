"use client";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { extractYoutubeId, youtubeEmbedUrl } from '@/lib/youtube';
import { Play, X, ChevronLeft, ChevronRight, Sun, Moon, Wrench, ExternalLink, Images, Globe } from 'lucide-react';

const THEME_KEY = 'portfolio_theme';

// lucide-react(고정된 구버전)에는 유튜브·인스타그램 전용 아이콘이 없어, 실제 로고와 닮은
// 단색 글리프(simple-icons 제공 path, MIT 라이선스)를 직접 SVG로 그려 사용함.
const YoutubeIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);
const InstagramIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077" />
  </svg>
);

const navItemClass = (active: boolean) =>
  `shrink-0 px-4 md:px-5 py-3.5 text-sm font-bold transition border-b-2 ${active
    ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400'
    : 'text-slate-500 dark:text-neutral-400 border-transparent hover:text-slate-800 dark:hover:text-neutral-200'}`;

const iconButtonClass = "w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 transition";

const sideNavItemClass = (active: boolean) =>
  `text-left px-3 py-2 rounded-lg text-sm font-bold transition truncate ${active
    ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
    : 'text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-800 hover:text-slate-800 dark:hover:text-neutral-200'}`;

export default function PortfolioPage() {
  const router = useRouter();
  const [years, setYears] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [itemImages, setItemImages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeYear, setActiveYear] = useState<number | 'all'>('all');
  const [activeCategory, setActiveCategory] = useState<number | 'all'>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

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

  const fetchAll = async () => {
    const [{ data: yearsData }, { data: categoriesData }, { data: itemsData }, { data: itemImagesData }] = await Promise.all([
      supabase.from('portfolio_years').select('*').order('sort_order', { ascending: false }),
      supabase.from('portfolio_categories').select('*').order('sort_order', { ascending: true }),
      supabase.from('portfolio_items').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
      supabase.from('portfolio_item_images').select('*').order('sort_order', { ascending: true }),
    ]);
    setYears(yearsData || []);
    setCategories(categoriesData || []);
    setItems(itemsData || []);
    setItemImages(itemImagesData || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    const channel = supabase.channel('public_portfolio_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_years' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_categories' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_items' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_item_images' }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // 선택한 카테고리가 사라지거나(삭제 등) 더 이상 현재 연도에 속하지 않으면 "전체"로 되돌립니다.
  useEffect(() => {
    if (activeCategory !== 'all' && !categories.some(c => c.id === activeCategory && c.year_id === activeYear)) setActiveCategory('all');
  }, [categories, activeYear, activeCategory]);

  const activeYearCategories = useMemo(() => activeYear === 'all' ? [] : categories.filter(c => c.year_id === activeYear), [categories, activeYear]);

  const filteredItems = useMemo(() => {
    let result = activeYear === 'all' ? items : items.filter(i => i.year_id === activeYear);
    if (activeCategory !== 'all') result = result.filter(i => i.category_id === activeCategory);
    return result;
  }, [items, activeYear, activeCategory]);
  // 라이트박스로 확대해 볼 수 있는 항목(이미지/영상/유튜브)만 별도로 추림 — 링크형 작품은 외부 사이트로 바로 이동하므로 제외
  const mediaItems = useMemo(() => filteredItems.filter(i => i.media_type !== 'link'), [filteredItems]);
  const yearLabel = (id: number) => years.find(y => y.id === id)?.label || '';
  const categoryLabel = (id: number | null) => categories.find(c => c.id === id)?.label || '';

  // 연도를 선택하고(카테고리는 "전체") 해당 연도에 카테고리가 하나라도 있으면,
  // 갤러리를 카테고리별 섹션으로 나눠 보여줍니다. 그 외(연도가 "전체"이거나
  // 특정 카테고리를 선택한 경우)에는 기존처럼 하나의 그리드로 보여줍니다.
  const categoryGroups = useMemo(() => {
    if (activeYear === 'all' || activeCategory !== 'all' || activeYearCategories.length === 0) return null;
    const groups: { id: number | 'none'; label: string; items: typeof filteredItems }[] = [];
    activeYearCategories.forEach(c => {
      const its = filteredItems.filter(i => i.category_id === c.id);
      if (its.length) groups.push({ id: c.id, label: c.label, items: its });
    });
    const uncategorized = filteredItems.filter(i => !activeYearCategories.some(c => c.id === i.category_id));
    if (uncategorized.length) groups.push({ id: 'none', label: '카테고리 없음', items: uncategorized });
    return groups;
  }, [activeYear, activeCategory, activeYearCategories, filteredItems]);

  // 연도가 "전체"일 때는, 등록된 작품이 있는 연도별로 섹션을 나누고 그 안에서 다시
  // 카테고리가 있으면 카테고리별로 더 나눠 보여줍니다.
  const yearSections: any[] | null = useMemo(() => {
    if (activeYear !== 'all' || activeCategory !== 'all') return null;
    const sections: any[] = [];
    years.forEach(y => {
      const yearItems = filteredItems.filter(i => i.year_id === y.id);
      if (yearItems.length === 0) return;
      const yCats = categories.filter(c => c.year_id === y.id);
      let catGroups: { id: number | 'none'; label: string; items: any[] }[] | null = null;
      if (yCats.length > 0) {
        const groups: { id: number | 'none'; label: string; items: any[] }[] = [];
        yCats.forEach(c => {
          const its = yearItems.filter(i => i.category_id === c.id);
          if (its.length) groups.push({ id: c.id, label: c.label, items: its });
        });
        const uncategorized = yearItems.filter(i => !yCats.some(c => c.id === i.category_id));
        if (uncategorized.length) groups.push({ id: 'none', label: '카테고리 없음', items: uncategorized });
        if (groups.length > 0) catGroups = groups;
      }
      sections.push({ year: y, categoryGroups: catGroups, items: yearItems });
    });
    return sections;
  }, [activeYear, activeCategory, years, categories, filteredItems]);

  const renderItemCard = (item: any) => {
    const cardClass = "group relative block w-full aspect-video rounded-xl overflow-hidden bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 hover:border-indigo-300 dark:hover:border-neutral-600 shadow-sm hover:shadow-md transition text-left";
    const overlay = (
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 bg-black/55">
        <p className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1 truncate max-w-full">
          {yearLabel(item.year_id)}
          {item.category_id && categoryLabel(item.category_id) && ` · ${categoryLabel(item.category_id)}`}
        </p>
        <p className="text-sm md:text-base font-bold text-white truncate max-w-full">{item.title}</p>
        {item.author_name && <p className="text-xs text-neutral-200 mt-1 truncate max-w-full">{item.author_name}</p>}
      </div>
    );

    if (item.media_type === 'link') {
      return (
        <a key={item.id} href={item.link_url || '#'} target="_blank" rel="noopener noreferrer" className={cardClass}>
          <img src={item.thumbnail_url} alt={item.title} loading="lazy" className="w-full h-full object-cover transition duration-500 group-hover:scale-[1.03]" />
          {overlay}
          <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 backdrop-blur flex items-center justify-center">
            <ExternalLink size={13} className="text-white" />
          </div>
        </a>
      );
    }

    const idx = mediaItems.indexOf(item);
    return (
      <button key={item.id} onClick={() => setLightboxIndex(idx)} className={cardClass}>
        {item.media_type === 'video' && !item.thumbnail_url ? (
          <video src={item.media_url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
        ) : (
          <img src={item.thumbnail_url || item.media_url} alt={item.title} loading="lazy" className="w-full h-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        )}
        {overlay}
        {(item.media_type === 'video' || item.media_type === 'youtube') && (
          <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 backdrop-blur flex items-center justify-center">
            <Play size={14} className="text-white fill-white ml-0.5" />
          </div>
        )}
        {item.media_type === 'image' && itemImages.some(img => img.item_id === item.id) && (
          <div className="absolute top-3 right-3 flex items-center gap-1 px-2 h-8 rounded-full bg-black/60 backdrop-blur text-white text-xs font-bold">
            <Images size={13} /> {itemImages.filter(img => img.item_id === item.id).length + 1}
          </div>
        )}
      </button>
    );
  };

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

  // 이미지형 작품의 추가 이미지(슬라이드쇼). 보고 있는 작품이 바뀌면 첫 장으로 되돌립니다.
  const activeItemImages = useMemo(
    () => activeItem ? itemImages.filter(img => img.item_id === activeItem.id) : [],
    [itemImages, activeItem]
  );
  const slides = useMemo(
    () => activeItem && activeItem.media_type === 'image' ? [activeItem.media_url, ...activeItemImages.map(img => img.media_url)] : [],
    [activeItem, activeItemImages]
  );
  const [slideIndex, setSlideIndex] = useState(0);
  useEffect(() => { setSlideIndex(0); }, [activeItem?.id]);

  // 이미지 위에서 마우스 휠을 돌리면 슬라이드를 넘김 — 트랙패드 등에서 휠 이벤트가
  // 한 번의 제스처에 여러 번 발생해도 한 번만 넘어가도록 쿨다운을 둠.
  const slideWheelCooldownRef = useRef(false);
  const handleSlideWheel = (e: React.WheelEvent) => {
    if (slides.length <= 1) return;
    e.preventDefault();
    if (slideWheelCooldownRef.current) return;
    slideWheelCooldownRef.current = true;
    setTimeout(() => { slideWheelCooldownRef.current = false; }, 350);
    if (e.deltaY > 0) setSlideIndex(i => (i + 1) % slides.length);
    else if (e.deltaY < 0) setSlideIndex(i => (i - 1 + slides.length) % slides.length);
  };

  // 유튜브 임베드는 video/img와 달리 실제 크기 정보가 없는 요소라 CSS만으로
  // width:fit-content 부모 안에서 비율/가용 공간에 맞춰 커지지 못하고(항상
  // 같은 작은 크기로 고정됨) — 헤더/설명의 실제 렌더링 높이를 측정해 남는
  // 공간만큼 직접 픽셀 크기를 계산해 적용함.
  const ytHeaderRef = useRef<HTMLDivElement>(null);
  const ytDescRef = useRef<HTMLParagraphElement>(null);
  const [ytSize, setYtSize] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    if (!activeItem || activeItem.media_type !== 'youtube') { setYtSize(null); return; }
    const recalc = () => {
      const headerH = ytHeaderRef.current?.offsetHeight ?? 0;
      const descH = ytDescRef.current?.offsetHeight ?? 0;
      const chrome = 72 /* 닫기 버튼 영역 */ + 32 /* 상하 여백 */ + headerH + 12 /* 헤더 아래 간격 */
        + (descH ? descH + 12 : 0) + 24 /* 여유 */;
      const availW = Math.min(window.innerWidth * 0.85, 1152);
      const availH = Math.max(window.innerHeight - chrome, 160);
      const w = Math.min(availW, availH * 16 / 9);
      setYtSize({ width: w, height: w * 9 / 16 });
    };
    recalc();
    window.addEventListener('resize', recalc);
    return () => window.removeEventListener('resize', recalc);
  }, [activeItem]);

  return (
    <div className="min-h-dvh bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 font-sans selection:bg-indigo-400/30 transition-colors">

      {/* 상단 네비 (헤더+메뉴바 함께 스크롤 고정) */}
      <div className="sticky top-0 z-20 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md">
        <header className="border-b border-slate-200 dark:border-neutral-800">
          <div className="max-w-7xl mx-auto px-5 md:px-8 py-3.5 flex items-center justify-between">
            {/* 이미 /portfolio에 있을 때는 Link만으로는 라우트가 안 바뀌어 아무 반응이 없어 보이므로,
                클릭 시 항상 "전체" 보기로 돌아가도록 명시적으로 필터를 초기화함. */}
            <Link href="/portfolio" onClick={() => { setActiveYear('all'); setActiveCategory('all'); }}>
              <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과 로고" className="h-8 md:h-9 w-auto invert dark:invert-0 transition-[filter]" />
            </Link>
            <div className="flex items-center gap-2">
              <a href="https://www.shingu.ac.kr/intro/photo.html" target="_blank" rel="noopener noreferrer" aria-label="학과 홈페이지" title="학과 홈페이지" className={iconButtonClass}>
                <Globe size={16} />
              </a>
              <a href="https://www.youtube.com/@shingu_photo" target="_blank" rel="noopener noreferrer" aria-label="학과 유튜브" title="학과 유튜브" className={iconButtonClass}>
                <YoutubeIcon size={16} />
              </a>
              <a href="https://www.instagram.com/shingu_photo/" target="_blank" rel="noopener noreferrer" aria-label="학과 인스타그램" title="학과 인스타그램" className={iconButtonClass}>
                <InstagramIcon size={16} />
              </a>
              <button onClick={toggleTheme} aria-label={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'} title={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'} className={iconButtonClass}>
                {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              </button>
              <button onClick={() => router.push('/portfolio/admin')} aria-label="관리자 페이지" title="관리자 페이지" className={iconButtonClass}>
                <Wrench size={16} />
              </button>
            </div>
          </div>
        </header>

        {/* 연도(게시판) 메뉴바 — 화면이 넓어 사이드바가 함께 보일 때도 그대로 유지 */}
        <nav className="border-b border-slate-200 dark:border-neutral-800">
          <div className="max-w-7xl mx-auto px-5 md:px-8 flex gap-1 overflow-x-auto scrollbar-hide">
            <button onClick={() => { setActiveYear('all'); setActiveCategory('all'); }} className={navItemClass(activeYear === 'all')}>전체</button>
            {years.map(y => (
              <button key={y.id} onClick={() => { setActiveYear(y.id); setActiveCategory('all'); }} className={navItemClass(activeYear === y.id)}>{y.label}</button>
            ))}
          </div>
        </nav>

      </div>

      {/* 히어로 */}
      <section className="relative isolate overflow-hidden border-b border-slate-200 dark:border-neutral-800">
        <div className="absolute inset-0 -z-10">
          <img src="/background_login.png" alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-white/85 dark:bg-neutral-900/85" />
        </div>
        <div className="max-w-5xl mx-auto px-5 md:px-8 py-12 md:py-24 text-center">
          <p className="text-indigo-600 dark:text-indigo-400 text-xs md:text-sm font-bold tracking-[0.2em] uppercase mb-4">Shingu College</p>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight mb-5 break-keep">사진영상콘텐츠과<br className="md:hidden" /> 포트폴리오</h1>
          <p className="text-slate-500 dark:text-neutral-400 text-sm md:text-base max-w-xl mx-auto break-keep">학생들이 직접 기획하고 촬영한 사진과 영상 작품을 만나보세요.</p>
        </div>
      </section>

      {/* 옆에 따라다니는 사이드바 — 본문(max-w-7xl) 바깥 여백에 고정 배치해서, 본문 폭(썸네일 크기)에는
          전혀 영향을 주지 않도록 함. 본문 바깥쪽에 사이드바+여백이 들어갈 만큼 화면이 넓을 때만 표시.
          연도와 그 연도의 카테고리를 한 트리로 묶어서 보여줌 — "전체"일 땐 모든 연도가 카테고리까지
          펼쳐져 보이고, 특정 연도를 선택하면 그 연도만 펼쳐지고(연도 이름 자체는 이미 보고 있는
          중이라 클릭 불가) 나머지 연도는 이름만 보임. */}
      <aside
        className="hidden min-[1728px]:block fixed top-[480px] w-48 z-10"
        style={{ left: 'max(1rem, calc(50% - 54rem))' }}
      >
        <nav className="flex flex-col gap-1">
          <button onClick={() => { setActiveYear('all'); setActiveCategory('all'); }} className={sideNavItemClass(activeYear === 'all')}>전체</button>
          {years.map(y => {
            const yCats = categories.filter(c => c.year_id === y.id);
            const isActiveYear = activeYear === y.id;
            const expanded = activeYear === 'all' || isActiveYear;
            return (
              <div key={y.id} className="flex flex-col gap-0.5">
                {isActiveYear ? (
                  <p className="px-3 py-2 text-sm font-bold text-slate-400 dark:text-neutral-500">{y.label}</p>
                ) : (
                  <button onClick={() => { setActiveYear(y.id); setActiveCategory('all'); }} className={sideNavItemClass(false)}>{y.label}</button>
                )}
                {expanded && yCats.length > 0 && (
                  <div className="flex flex-col gap-0.5 pl-3">
                    {isActiveYear && (
                      <button onClick={() => setActiveCategory('all')} className={sideNavItemClass(activeCategory === 'all')}>전체</button>
                    )}
                    {yCats.map(c => (
                      <button key={c.id} onClick={() => { setActiveYear(y.id); setActiveCategory(c.id); }} className={sideNavItemClass(isActiveYear && activeCategory === c.id)}>{c.label}</button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* 갤러리 */}
      <main className="max-w-7xl mx-auto px-5 md:px-8 py-10 md:py-14 min-h-[40vh]">
        {/* 카테고리 메뉴바 (연도를 선택했을 때만 표시) — 상단 고정 바가 아니라 갤러리 바로 위에 둬서,
            카테고리 유무에 따라 고정 헤더 높이가 변해 페이지가 늘었다 줄었다 하는 느낌이 들지 않도록 함. */}
        {activeYear !== 'all' && activeYearCategories.length > 0 && (
          <nav className="flex gap-1 overflow-x-auto scrollbar-hide border-b border-slate-200 dark:border-neutral-800 mb-8 md:mb-10">
            <button onClick={() => setActiveCategory('all')} className={navItemClass(activeCategory === 'all')}>전체</button>
            {activeYearCategories.map(c => (
              <button key={c.id} onClick={() => setActiveCategory(c.id)} className={navItemClass(activeCategory === c.id)}>{c.label}</button>
            ))}
          </nav>
        )}
        {loading ? (
          <div className="py-32 text-center text-slate-400 dark:text-neutral-600 text-sm">불러오는 중입니다...</div>
        ) : filteredItems.length === 0 ? (
          <div className="py-32 text-center text-slate-400 dark:text-neutral-600 text-sm">등록된 작품이 없습니다.</div>
        ) : yearSections ? (
          <div className="space-y-16 md:space-y-24">
            {yearSections.map(section => (
              <section key={section.year.id}>
                <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight mb-6 md:mb-8 pb-3 border-b border-slate-200 dark:border-neutral-800">{section.year.label}</h2>
                {section.categoryGroups ? (
                  <div className="space-y-10 md:space-y-14">
                    {section.categoryGroups.map((group: any) => (
                      <section key={group.id}>
                        <h3 className="flex items-baseline gap-2 text-lg md:text-xl font-bold mb-4 md:mb-5">
                          {group.label}
                          <span className="text-xs font-normal text-slate-400 dark:text-neutral-500">{group.items.length}개</span>
                        </h3>
                        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-5">
                          {group.items.map((item: any) => renderItemCard(item))}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-5">
                    {section.items.map((item: any) => renderItemCard(item))}
                  </div>
                )}
              </section>
            ))}
          </div>
        ) : categoryGroups ? (
          <div className="space-y-10 md:space-y-14">
            {categoryGroups.map(group => (
              <section key={group.id}>
                <h2 className="flex items-baseline gap-2 text-lg md:text-xl font-bold mb-4 md:mb-5">
                  {group.label}
                  <span className="text-xs font-normal text-slate-400 dark:text-neutral-500">{group.items.length}개</span>
                </h2>
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-5">
                  {group.items.map(item => renderItemCard(item))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-5">
            {filteredItems.map(item => renderItemCard(item))}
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
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-sm" onClick={closeLightbox}>
          {/* 닫기 버튼을 플렉스 행이 아니라 오버레이로 띄워서, 아래 콘텐츠 영역이 화면 전체 높이를
              기준으로 가운데 정렬되도록 함(버튼이 레이아웃 높이를 차지하면 그만큼 중심이 아래로
              쏠려 보임). */}
          <button onClick={closeLightbox} aria-label="닫기" className="absolute top-4 right-4 z-20 text-white/70 hover:text-white transition"><X size={28} /></button>
          {/* 배경(빈 공간) 클릭 시 닫히도록, 실제 콘텐츠 블록과 이전/다음 버튼에서만 클릭 전파를 막음 */}
          <div className="relative h-full overflow-y-auto">
            {mediaItems.length > 1 && (
              <button onClick={e => { e.stopPropagation(); showPrev(); }} aria-label="이전 작품" className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 items-center justify-center text-white/70 hover:text-white transition z-10"><ChevronLeft size={32} /></button>
            )}
            {/* 세로 스크롤은 화면 폭 전체를 쓰는 바깥쪽 컨테이너가 맡고(스크롤바가 화면 가장자리에 생김),
                안쪽은 미디어 가로폭에 맞춰 가운데 정렬만 담당(스크롤바가 미디어 옆에 붙어 보이는 것 방지).
                alignItems: 'safe center'는 내용이 세로로 넘칠 때 위쪽이 잘려 보이지 않도록 함
                (Tailwind의 items-* 유틸은 고정된 키워드만 지원해 임의값을 못 받아 인라인 스타일로 지정). */}
            <div className="flex justify-center min-h-full px-4 md:px-20 py-4" style={{ alignItems: 'safe center' }}>
              <div className="flex flex-col w-fit max-w-full" onClick={e => e.stopPropagation()}>
                <div ref={ytHeaderRef} className="text-center mb-3 shrink-0">
                  <p className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider mb-1">
                    {yearLabel(activeItem.year_id)}
                    {activeItem.category_id && categoryLabel(activeItem.category_id) && ` · ${categoryLabel(activeItem.category_id)}`}
                  </p>
                  <h3 className="text-lg md:text-xl font-bold text-white mb-1.5 break-keep">{activeItem.title}</h3>
                  {activeItem.author_name && <p className="text-xs text-neutral-400">{activeItem.author_name}</p>}
                </div>
                {/* self-center: 설명 텍스트 등 형제 요소가 미디어보다 자연스러운 폭이 더 넓으면
                    width:fit-content인 바깥 컨테이너가 그 폭에 맞춰 넓어지는데, 미디어 요소는
                    명시적인 width(또는 자기 실제 크기)를 가지고 있어 늘어나지(stretch) 않고
                    그 넓어진 컨테이너 안에서 기본값(flex-start)대로 왼쪽에 붙어버림 — 항상
                    가운데 정렬되도록 명시. */}
                {activeItem.media_type === 'video' ? (
                  <video src={activeItem.media_url} controls autoPlay playsInline preload="metadata" className="max-w-full max-h-[55vh] aspect-video object-contain rounded-lg shrink-0 self-center" />
                ) : activeItem.media_type === 'youtube' ? (
                  (() => {
                    const ytId = extractYoutubeId(activeItem.link_url || '');
                    return ytId ? (
                      <iframe
                        src={youtubeEmbedUrl(ytId)}
                        title={activeItem.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        style={{ ...(ytSize ? { width: ytSize.width, height: ytSize.height } : { width: 'min(85vw, 1152px)', aspectRatio: '16 / 9' }), alignSelf: 'center' }}
                        className="max-w-full rounded-lg shrink-0"
                      />
                    ) : null;
                  })()
                ) : (
                  <div className="relative shrink-0 self-center" onWheel={handleSlideWheel} style={slides.length > 1 ? { cursor: 'ns-resize' } : undefined}>
                    <img src={slides[slideIndex] ?? activeItem.media_url} alt={activeItem.title} className="max-w-full max-h-[55vh] aspect-[auto_16/9] object-contain rounded-lg" />
                    {slides.length > 1 && (
                      <>
                        <button onClick={() => setSlideIndex(i => (i - 1 + slides.length) % slides.length)} aria-label="이전 이미지" className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-white hover:bg-black/80 transition"><ChevronLeft size={16} /></button>
                        <button onClick={() => setSlideIndex(i => (i + 1) % slides.length)} aria-label="다음 이미지" className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-white hover:bg-black/80 transition"><ChevronRight size={16} /></button>
                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[11px] font-bold">{slideIndex + 1} / {slides.length}</div>
                      </>
                    )}
                  </div>
                )}
                {activeItem.description && (
                  <p ref={ytDescRef} className="mt-3 text-sm text-neutral-400 break-keep leading-relaxed whitespace-pre-wrap text-center shrink-0">{activeItem.description}</p>
                )}
              </div>
            </div>
            {mediaItems.length > 1 && (
              <button onClick={e => { e.stopPropagation(); showNext(); }} aria-label="다음 작품" className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 items-center justify-center text-white/70 hover:text-white transition z-10"><ChevronRight size={32} /></button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
