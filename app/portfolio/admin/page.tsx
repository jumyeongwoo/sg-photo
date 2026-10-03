"use client";
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { extractYoutubeId, youtubeThumbnailUrl } from '@/lib/youtube';
import { Plus, Trash2, X, Settings2, CalendarDays, Upload, Play, Sun, Moon, Lock, Link2, ExternalLink, Video, Sparkles, Loader2, ArrowLeft, Tag, ChevronUp, ChevronDown, Images, GripVertical, Pencil, Check } from 'lucide-react';

const THEME_KEY = 'portfolio_theme';
const ADMIN_UNLOCK_KEY = 'portfolio_admin_unlocked';
const ADMIN_PASSWORD = 'sg2685';
const MAX_FILE_SIZE_MB = 100;
const LINK_DEFAULT_THUMB = '/portfolio_link_default_thumb.svg';

type ItemMode = 'upload' | 'youtube' | 'link';

const iconButtonClass = "w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 transition shrink-0";
const navItemClass = (active: boolean) =>
  `shrink-0 px-4 md:px-5 py-3.5 text-sm font-bold transition border-b-2 ${active
    ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400'
    : 'text-slate-500 dark:text-neutral-400 border-transparent hover:text-slate-800 dark:hover:text-neutral-200'}`;
const sideNavItemClass = (active: boolean) =>
  `text-left px-3 py-2 rounded-lg text-sm font-bold transition truncate ${active
    ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
    : 'text-slate-500 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-800 hover:text-slate-800 dark:hover:text-neutral-200'}`;
const inputClass = "w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md p-2.5 text-sm text-slate-900 dark:text-neutral-100 outline-none focus:border-indigo-400 transition";
const modalShellClass = "bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl w-full shadow-2xl flex flex-col gap-4";

const modeOf = (mediaType: string): ItemMode => mediaType === 'link' ? 'link' : mediaType === 'youtube' ? 'youtube' : 'upload';

const normalizeUrl = (v: string) => {
  const t = v.trim();
  return t && !/^https?:\/\//i.test(t) ? `https://${t}` : t;
};

// 캡처가 서버 제한 시간을 넘기면 JSON이 아닌 플랫폼 오류 페이지가 올 수 있어 안전하게 파싱한다.
const parseThumbResponse = async (res: Response) => {
  try {
    return await res.json();
  } catch {
    return { error: '썸네일을 가져오는 데 시간이 너무 오래 걸려 실패했습니다. 다시 시도하거나 직접 업로드해주세요.' };
  }
};

export default function AdminPortfolio() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [checkedAuth, setCheckedAuth] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [gatePassword, setGatePassword] = useState('');
  const [gateError, setGateError] = useState('');

  useEffect(() => {
    let storedTheme: string | null = null;
    let storedUnlock: string | null = null;
    try { storedTheme = localStorage.getItem(THEME_KEY); } catch { /* 무시 */ }
    try { storedUnlock = sessionStorage.getItem(ADMIN_UNLOCK_KEY); } catch { /* 무시 */ }
    const initialTheme = storedTheme === 'dark' ? 'dark' : 'light';
    setTheme(initialTheme);
    document.documentElement.classList.toggle('dark', initialTheme === 'dark');
    setUnlocked(storedUnlock === '1');
    setCheckedAuth(true);
  }, []);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'light' ? 'dark' : 'light';
      try { localStorage.setItem(THEME_KEY, next); } catch { /* 무시 */ }
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  };

  const handleGateSubmit = () => {
    if (gatePassword === ADMIN_PASSWORD) {
      try { sessionStorage.setItem(ADMIN_UNLOCK_KEY, '1'); } catch { /* 무시 */ }
      setUnlocked(true);
    } else {
      setGateError('비밀번호가 올바르지 않습니다.');
    }
  };

  const handleLock = () => {
    try { sessionStorage.removeItem(ADMIN_UNLOCK_KEY); } catch { /* 무시 */ }
    setUnlocked(false);
  };

  if (!checkedAuth) return null;

  if (!unlocked) {
    return (
      <div className="min-h-dvh bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 flex items-center justify-center p-4 transition-colors">
        <div className="w-full max-w-xs text-center">
          <img src="/logo_photo.png" alt="로고" className="h-10 w-auto invert dark:invert-0 mx-auto mb-6" />
          <p className="text-xs text-slate-500 dark:text-neutral-500 mb-6">비밀번호를 입력해주세요.</p>
          <input
            type="password"
            autoFocus
            value={gatePassword}
            onChange={e => { setGatePassword(e.target.value); setGateError(''); }}
            onKeyDown={e => { if (e.key === 'Enter') handleGateSubmit(); }}
            placeholder="비밀번호"
            className={`${inputClass} text-center`}
          />
          {gateError && <p className="text-xs text-red-500 mt-2">{gateError}</p>}
          <button onClick={handleGateSubmit} className="w-full mt-4 py-3 bg-indigo-600 text-white text-sm font-bold rounded-md hover:bg-indigo-500 transition">확인</button>
          <Link href="/portfolio" className="block mt-4 text-xs text-slate-400 dark:text-neutral-600 hover:text-slate-600 dark:hover:text-neutral-400 transition">← 사이트로 돌아가기</Link>
        </div>
      </div>
    );
  }

  return <PortfolioAdminPanel theme={theme} toggleTheme={toggleTheme} onLock={handleLock} />;
}

function PortfolioAdminPanel({ theme, toggleTheme, onLock }: { theme: 'light' | 'dark'; toggleTheme: () => void; onLock: () => void }) {
  const [years, setYears] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeYear, setActiveYear] = useState<number | 'all'>('all');
  const [activeCategory, setActiveCategory] = useState<number | 'all'>('all');

  const [yearsManageModal, setYearsManageModal] = useState(false);
  const [addYearModal, setAddYearModal] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState('');
  const [deleteYearTarget, setDeleteYearTarget] = useState<any>(null);
  const [deletingYear, setDeletingYear] = useState(false);

  const [categoriesManageModal, setCategoriesManageModal] = useState(false);
  const [addCategoryModal, setAddCategoryModal] = useState(false);
  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<any>(null);
  const [deletingCategory, setDeletingCategory] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [editingCategoryLabel, setEditingCategoryLabel] = useState('');

  const [addItemModal, setAddItemModal] = useState(false);
  const [newItemMode, setNewItemMode] = useState<ItemMode>('upload');
  const [newItem, setNewItem] = useState({ year_id: '', category_id: '', title: '', description: '', author_name: '', link_url: '' });
  const [newItemFile, setNewItemFile] = useState<File | null>(null);
  const [newItemThumbFile, setNewItemThumbFile] = useState<File | null>(null);
  const [newItemThumbPreview, setNewItemThumbPreview] = useState<string | null>(null);
  const [newItemAutoThumb, setNewItemAutoThumb] = useState<{ url: string; path: string } | null>(null);
  const [autoFetching, setAutoFetching] = useState(false);
  const [autoFetchError, setAutoFetchError] = useState('');
  const [addingItem, setAddingItem] = useState(false);
  const [addItemError, setAddItemError] = useState('');

  const [manageItemTarget, setManageItemTarget] = useState<any>(null);
  const [manageItemMode, setManageItemMode] = useState<ItemMode>('upload');
  const [manageItemForm, setManageItemForm] = useState({ year_id: '', category_id: '', title: '', description: '', author_name: '', link_url: '' });
  const [manageItemFile, setManageItemFile] = useState<File | null>(null);
  const [manageItemFilePreview, setManageItemFilePreview] = useState<string | null>(null);
  const [manageItemThumbFile, setManageItemThumbFile] = useState<File | null>(null);
  const [manageItemThumbPreview, setManageItemThumbPreview] = useState<string | null>(null);
  const [manageItemAutoThumb, setManageItemAutoThumb] = useState<{ url: string; path: string } | null>(null);
  const [manageAutoFetching, setManageAutoFetching] = useState(false);
  const [manageAutoFetchError, setManageAutoFetchError] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [manageItemError, setManageItemError] = useState('');
  const [deleteItemTarget, setDeleteItemTarget] = useState<any>(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [itemImages, setItemImages] = useState<any[]>([]);
  const [uploadingExtraImages, setUploadingExtraImages] = useState(false);
  const [extraImagesError, setExtraImagesError] = useState('');
  const [dragEnabled, setDragEnabled] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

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
    const channel = supabase.channel('admin_portfolio_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_years' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_categories' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_items' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_item_images' }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // 선택한 썸네일 파일의 미리보기 URL을 생성/해제합니다.
  useEffect(() => {
    if (!newItemThumbFile) { setNewItemThumbPreview(null); return; }
    const url = URL.createObjectURL(newItemThumbFile);
    setNewItemThumbPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [newItemThumbFile]);

  useEffect(() => {
    if (!manageItemThumbFile) { setManageItemThumbPreview(null); return; }
    const url = URL.createObjectURL(manageItemThumbFile);
    setManageItemThumbPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [manageItemThumbFile]);

  useEffect(() => {
    if (!manageItemFile) { setManageItemFilePreview(null); return; }
    const url = URL.createObjectURL(manageItemFile);
    setManageItemFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [manageItemFile]);

  // 연도 선택 화면은 더 이상 "전체"를 지원하지 않습니다 — 연도가 있으면 항상 그중 하나(기본: 첫 번째)가
  // 선택돼 있어야 하고, 선택된 연도가 삭제되면 첫 번째 연도로 되돌립니다. 연도가 하나도 없을 때만 'all'을
  // 내부 placeholder로 사용합니다.
  useEffect(() => {
    if (years.length === 0) { if (activeYear !== 'all') setActiveYear('all'); return; }
    if (activeYear === 'all' || !years.some(y => y.id === activeYear)) setActiveYear(years[0].id);
  }, [years, activeYear]);

  // 선택했던 카테고리가 삭제되면(또는 연도가 바뀌어 더 이상 유효하지 않으면) "전체" 보기로 되돌립니다.
  useEffect(() => {
    if (activeCategory !== 'all' && !categories.some(c => c.id === activeCategory && c.year_id === activeYear)) setActiveCategory('all');
  }, [categories, activeYear, activeCategory]);

  const activeYearCategories = useMemo(() => activeYear === 'all' ? [] : categories.filter(c => c.year_id === activeYear), [categories, activeYear]);
  const manageItemImages = useMemo(() => manageItemTarget ? itemImages.filter(i => i.item_id === manageItemTarget.id) : [], [itemImages, manageItemTarget]);

  const activeYearItems = useMemo(() => activeYear === 'all' ? [] : items.filter(i => i.year_id === activeYear), [items, activeYear]);
  const visibleItems = useMemo(
    () => activeCategory === 'all' ? activeYearItems : activeYearItems.filter(i => i.category_id === activeCategory),
    [activeYearItems, activeCategory]
  );
  // 카테고리를 "전체"로 보고 있고 이 연도에 카테고리가 하나라도 있으면, 작품 목록을 카테고리별 섹션으로 나눕니다.
  const adminCategoryGroups = useMemo(() => {
    if (activeCategory !== 'all' || activeYearCategories.length === 0) return null;
    const groups: { id: number | 'none'; label: string; items: typeof activeYearItems }[] = [];
    activeYearCategories.forEach(c => {
      const its = activeYearItems.filter(i => i.category_id === c.id);
      if (its.length) groups.push({ id: c.id, label: c.label, items: its });
    });
    const uncategorized = activeYearItems.filter(i => !activeYearCategories.some(c => c.id === i.category_id));
    if (uncategorized.length) groups.push({ id: 'none', label: '카테고리 없음', items: uncategorized });
    return groups;
  }, [activeCategory, activeYearCategories, activeYearItems]);

  const discardAutoThumb = async (thumb: { url: string; path: string } | null) => {
    if (thumb?.path) { try { await supabase.storage.from('portfolio').remove([thumb.path]); } catch { /* 무시 */ } }
  };

  const uploadMainFile = async (file: File) => {
    const mediaType = file.type.startsWith('video') ? 'video' : 'image';
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
    const { error } = await supabase.storage.from('portfolio').upload(path, file);
    if (error) throw error;
    const { data } = supabase.storage.from('portfolio').getPublicUrl(path);
    return { storage_path: path, media_url: data.publicUrl, media_type: mediaType };
  };

  const uploadThumbFile = async (file: File) => {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-thumb-${safeName}`;
    const { error } = await supabase.storage.from('portfolio').upload(path, file);
    if (error) throw error;
    const { data } = supabase.storage.from('portfolio').getPublicUrl(path);
    return { thumbnail_path: path, thumbnail_url: data.publicUrl };
  };

  const handleAddYear = async () => {
    if (!newYearLabel.trim()) return;
    const maxOrder = years.length ? Math.max(...years.map(y => y.sort_order)) : 0;
    await supabase.from('portfolio_years').insert([{ label: newYearLabel.trim(), sort_order: maxOrder + 10 }]);
    setNewYearLabel('');
    setAddYearModal(false);
    fetchAll();
  };

  const handleDeleteYear = async () => {
    if (!deleteYearTarget) return;
    setDeletingYear(true);
    const yearItemIds = items.filter(i => i.year_id === deleteYearTarget.id).map(i => i.id);
    const paths = items.filter(i => i.year_id === deleteYearTarget.id).flatMap(i => [i.storage_path, i.thumbnail_path].filter(Boolean));
    const extraPaths = itemImages.filter(i => yearItemIds.includes(i.item_id)).map(i => i.storage_path).filter(Boolean);
    if (paths.length || extraPaths.length) await supabase.storage.from('portfolio').remove([...paths, ...extraPaths]);
    await supabase.from('portfolio_years').delete().eq('id', deleteYearTarget.id);
    setDeletingYear(false);
    setDeleteYearTarget(null);
    fetchAll();
  };

  const handleAddCategory = async () => {
    if (!newCategoryLabel.trim() || activeYear === 'all') return;
    const existing = categories.filter(c => c.year_id === activeYear);
    const maxOrder = existing.length ? Math.max(...existing.map(c => c.sort_order)) : 0;
    await supabase.from('portfolio_categories').insert([{ year_id: activeYear, label: newCategoryLabel.trim(), sort_order: maxOrder + 10 }]);
    setNewCategoryLabel('');
    setAddCategoryModal(false);
    fetchAll();
  };

  const handleDeleteCategory = async () => {
    if (!deleteCategoryTarget) return;
    setDeletingCategory(true);
    await supabase.from('portfolio_categories').delete().eq('id', deleteCategoryTarget.id);
    setDeletingCategory(false);
    setDeleteCategoryTarget(null);
    fetchAll();
  };

  const startEditCategory = (c: any) => { setEditingCategoryId(c.id); setEditingCategoryLabel(c.label); };
  const cancelEditCategory = () => { setEditingCategoryId(null); setEditingCategoryLabel(''); };
  const saveEditCategory = async () => {
    if (!editingCategoryLabel.trim() || editingCategoryId === null) { cancelEditCategory(); return; }
    await supabase.from('portfolio_categories').update({ label: editingCategoryLabel.trim() }).eq('id', editingCategoryId);
    cancelEditCategory();
    fetchAll();
  };

  // 현재 화면에 보이는 순서(list) 기준으로 인접한 두 행의 sort_order를 맞바꿔 노출 순서를 바꿉니다.
  const moveSortOrder = async (table: 'portfolio_years' | 'portfolio_categories' | 'portfolio_items' | 'portfolio_item_images', list: any[], index: number, direction: -1 | 1) => {
    const otherIndex = index + direction;
    if (otherIndex < 0 || otherIndex >= list.length) return;
    const a = list[index];
    const b = list[otherIndex];
    await Promise.all([
      supabase.from(table).update({ sort_order: b.sort_order }).eq('id', a.id),
      supabase.from(table).update({ sort_order: a.sort_order }).eq('id', b.id),
    ]);
    fetchAll();
  };

  // 이미지형 작품에 추가 이미지를 여러 장 업로드해 슬라이드쇼 구성에 사용합니다.
  const handleAddExtraImages = async (files: FileList) => {
    if (!manageItemTarget) return;
    setExtraImagesError('');
    const arr = Array.from(files);
    const tooBig = arr.find(f => f.size > MAX_FILE_SIZE_MB * 1024 * 1024);
    if (tooBig) { setExtraImagesError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }
    setUploadingExtraImages(true);
    try {
      let maxOrder = manageItemImages.length ? Math.max(...manageItemImages.map(i => i.sort_order)) : 0;
      for (const file of arr) {
        const uploaded = await uploadMainFile(file);
        maxOrder += 10;
        await supabase.from('portfolio_item_images').insert([{ item_id: manageItemTarget.id, media_url: uploaded.media_url, storage_path: uploaded.storage_path, sort_order: maxOrder }]);
      }
      fetchAll();
    } catch (err: any) {
      setExtraImagesError(err?.message || '이미지 업로드에 실패했습니다.');
    } finally {
      setUploadingExtraImages(false);
    }
  };

  const handleDeleteExtraImage = async (img: any) => {
    if (img.storage_path) await supabase.storage.from('portfolio').remove([img.storage_path]);
    await supabase.from('portfolio_item_images').delete().eq('id', img.id);
    fetchAll();
  };

  const openAddItem = () => {
    setNewItem({ year_id: activeYear !== 'all' ? String(activeYear) : (years[0] ? String(years[0].id) : ''), category_id: '', title: '', description: '', author_name: '', link_url: '' });
    setNewItemMode('upload');
    setNewItemFile(null);
    setNewItemThumbFile(null);
    setNewItemAutoThumb(null);
    setAutoFetchError('');
    setAddItemError('');
    setAddItemModal(true);
  };

  const changeNewItemMode = (mode: ItemMode) => {
    if (newItemMode === 'link') discardAutoThumb(newItemAutoThumb);
    setNewItemMode(mode);
    setNewItemFile(null);
    setNewItemThumbFile(null);
    setNewItemAutoThumb(null);
    setAutoFetchError('');
  };

  const closeAddItemModal = () => {
    discardAutoThumb(newItemAutoThumb);
    setAddItemModal(false);
  };

  const handleAutoFetchNew = async () => {
    if (!newItem.link_url.trim()) { setAutoFetchError('먼저 링크 주소를 입력해주세요.'); return; }
    setAutoFetching(true);
    setAutoFetchError('');
    try {
      const res = await fetch(`/api/portfolio/fetch-thumbnail?url=${encodeURIComponent(newItem.link_url.trim())}`);
      const data = await parseThumbResponse(res);
      if (!res.ok || !data.thumbnail_url) throw new Error(data?.error || '썸네일을 가져오지 못했습니다.');
      await discardAutoThumb(newItemAutoThumb);
      setNewItemThumbFile(null);
      setNewItemAutoThumb({ url: data.thumbnail_url, path: data.thumbnail_path });
    } catch (err: any) {
      setAutoFetchError(err?.message || '썸네일을 가져오지 못했습니다.');
    } finally {
      setAutoFetching(false);
    }
  };

  const handleAddItem = async () => {
    setAddItemError('');
    if (!newItem.year_id || !newItem.title.trim()) { setAddItemError('연도와 제목은 필수입니다.'); return; }

    let youtubeId: string | null = null;
    if (newItemMode === 'youtube') {
      youtubeId = extractYoutubeId(newItem.link_url.trim());
      if (!youtubeId) { setAddItemError('올바른 유튜브 영상 주소가 아닙니다.'); return; }
    }
    if (newItemMode === 'link' && !newItem.link_url.trim()) { setAddItemError('링크 주소를 입력해주세요.'); return; }
    if (newItemMode === 'upload' && !newItemFile) { setAddItemError('파일을 선택해주세요.'); return; }
    if (newItemFile && newItemFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setAddItemError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }
    if (newItemThumbFile && newItemThumbFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setAddItemError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }

    setAddingItem(true);
    try {
      let mediaFields: { media_type: string; media_url: string | null; storage_path: string | null; link_url: string | null };
      let thumbFields: { thumbnail_url: string | null; thumbnail_path: string | null };

      if (newItemMode === 'upload') {
        const uploaded = await uploadMainFile(newItemFile as File);
        mediaFields = { media_type: uploaded.media_type, media_url: uploaded.media_url, storage_path: uploaded.storage_path, link_url: null };
        thumbFields = newItemThumbFile ? await uploadThumbFile(newItemThumbFile) : { thumbnail_url: null, thumbnail_path: null };
      } else if (newItemMode === 'youtube') {
        mediaFields = { media_type: 'youtube', media_url: null, storage_path: null, link_url: newItem.link_url.trim() };
        thumbFields = newItemThumbFile ? await uploadThumbFile(newItemThumbFile) : { thumbnail_url: youtubeThumbnailUrl(youtubeId as string), thumbnail_path: null };
      } else {
        mediaFields = { media_type: 'link', media_url: null, storage_path: null, link_url: newItem.link_url.trim() };
        thumbFields = newItemAutoThumb
          ? { thumbnail_url: newItemAutoThumb.url, thumbnail_path: newItemAutoThumb.path }
          : newItemThumbFile
            ? await uploadThumbFile(newItemThumbFile)
            : { thumbnail_url: LINK_DEFAULT_THUMB, thumbnail_path: null };
      }

      const maxOrder = items.length ? Math.max(...items.map(i => i.sort_order)) : 0;
      await supabase.from('portfolio_items').insert([{
        year_id: Number(newItem.year_id),
        category_id: newItem.category_id ? Number(newItem.category_id) : null,
        title: newItem.title.trim(),
        description: newItem.description.trim() || null,
        author_name: newItem.author_name.trim() || null,
        sort_order: maxOrder + 10,
        ...mediaFields,
        ...thumbFields,
      }]);
      setAddItemModal(false);
      fetchAll();
    } catch (err: any) {
      setAddItemError(err?.message || '업로드에 실패했습니다.');
    } finally {
      setAddingItem(false);
    }
  };

  const openManageItem = (item: any) => {
    setManageItemTarget(item);
    setManageItemMode(modeOf(item.media_type));
    setManageItemForm({ year_id: String(item.year_id), category_id: item.category_id ? String(item.category_id) : '', title: item.title, description: item.description || '', author_name: item.author_name || '', link_url: item.link_url || '' });
    setManageItemFile(null);
    setManageItemThumbFile(null);
    setManageItemAutoThumb(null);
    setManageAutoFetchError('');
    setManageItemError('');
  };

  const changeManageItemMode = (mode: ItemMode) => {
    if (manageItemMode === 'link') discardAutoThumb(manageItemAutoThumb);
    setManageItemMode(mode);
    setManageItemFile(null);
    setManageItemThumbFile(null);
    setManageItemAutoThumb(null);
    setManageAutoFetchError('');
  };

  const closeManageModal = () => {
    discardAutoThumb(manageItemAutoThumb);
    setManageItemTarget(null);
  };

  const handleAutoFetchManage = async () => {
    if (!manageItemForm.link_url.trim()) { setManageAutoFetchError('먼저 링크 주소를 입력해주세요.'); return; }
    setManageAutoFetching(true);
    setManageAutoFetchError('');
    try {
      const res = await fetch(`/api/portfolio/fetch-thumbnail?url=${encodeURIComponent(manageItemForm.link_url.trim())}`);
      const data = await parseThumbResponse(res);
      if (!res.ok || !data.thumbnail_url) throw new Error(data?.error || '썸네일을 가져오지 못했습니다.');
      await discardAutoThumb(manageItemAutoThumb);
      setManageItemThumbFile(null);
      setManageItemAutoThumb({ url: data.thumbnail_url, path: data.thumbnail_path });
    } catch (err: any) {
      setManageAutoFetchError(err?.message || '썸네일을 가져오지 못했습니다.');
    } finally {
      setManageAutoFetching(false);
    }
  };

  const handleSaveItem = async () => {
    if (!manageItemTarget) return;
    setManageItemError('');
    if (!manageItemForm.year_id || !manageItemForm.title.trim()) { setManageItemError('연도와 제목은 필수입니다.'); return; }

    let youtubeId: string | null = null;
    if (manageItemMode === 'youtube') {
      youtubeId = extractYoutubeId(manageItemForm.link_url.trim());
      if (!youtubeId) { setManageItemError('올바른 유튜브 영상 주소가 아닙니다.'); return; }
    }
    if (manageItemMode === 'link' && !manageItemForm.link_url.trim()) { setManageItemError('링크 주소를 입력해주세요.'); return; }

    const currentMode = modeOf(manageItemTarget.media_type);
    if (manageItemMode === 'upload' && currentMode !== 'upload' && !manageItemFile) { setManageItemError('업로드 방식으로 변경하려면 새 파일을 선택해주세요.'); return; }
    if (manageItemFile && manageItemFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setManageItemError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }
    if (manageItemThumbFile && manageItemThumbFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setManageItemError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }

    setSavingItem(true);
    try {
      let mediaFields: { media_type: string; media_url: string | null; storage_path: string | null; link_url: string | null };
      const oldPaths: string[] = [];

      if (manageItemMode === 'upload') {
        if (manageItemFile) {
          const uploaded = await uploadMainFile(manageItemFile);
          mediaFields = { media_type: uploaded.media_type, media_url: uploaded.media_url, storage_path: uploaded.storage_path, link_url: null };
          if (manageItemTarget.storage_path) oldPaths.push(manageItemTarget.storage_path);
        } else {
          mediaFields = { media_type: manageItemTarget.media_type, media_url: manageItemTarget.media_url, storage_path: manageItemTarget.storage_path, link_url: null };
        }
      } else if (manageItemMode === 'youtube') {
        mediaFields = { media_type: 'youtube', media_url: null, storage_path: null, link_url: manageItemForm.link_url.trim() };
        if (currentMode === 'upload' && manageItemTarget.storage_path) oldPaths.push(manageItemTarget.storage_path);
      } else {
        mediaFields = { media_type: 'link', media_url: null, storage_path: null, link_url: manageItemForm.link_url.trim() };
        if (currentMode === 'upload' && manageItemTarget.storage_path) oldPaths.push(manageItemTarget.storage_path);
      }

      let thumbFields: { thumbnail_url: string | null; thumbnail_path: string | null };
      if (manageItemMode === 'link' && manageItemAutoThumb) {
        thumbFields = { thumbnail_url: manageItemAutoThumb.url, thumbnail_path: manageItemAutoThumb.path };
        if (manageItemTarget.thumbnail_path) oldPaths.push(manageItemTarget.thumbnail_path);
      } else if (manageItemThumbFile) {
        thumbFields = await uploadThumbFile(manageItemThumbFile);
        if (manageItemTarget.thumbnail_path) oldPaths.push(manageItemTarget.thumbnail_path);
      } else if (manageItemMode === 'youtube' && !manageItemTarget.thumbnail_path) {
        // 커스텀 썸네일이 없던 항목(또는 방금 유튜브로 전환) → 현재 영상 ID 기준 기본 썸네일 사용
        thumbFields = { thumbnail_url: youtubeThumbnailUrl(youtubeId as string), thumbnail_path: null };
      } else if (manageItemMode === 'link' && !manageItemTarget.thumbnail_url) {
        // 링크 모드로 전환했는데 이어받을 기존 썸네일도 없는 경우 기본 이미지 사용
        thumbFields = { thumbnail_url: LINK_DEFAULT_THUMB, thumbnail_path: null };
      } else {
        thumbFields = { thumbnail_url: manageItemTarget.thumbnail_url, thumbnail_path: manageItemTarget.thumbnail_path };
      }

      await supabase.from('portfolio_items').update({
        year_id: Number(manageItemForm.year_id),
        category_id: manageItemForm.category_id ? Number(manageItemForm.category_id) : null,
        title: manageItemForm.title.trim(),
        description: manageItemForm.description.trim() || null,
        author_name: manageItemForm.author_name.trim() || null,
        ...mediaFields,
        ...thumbFields,
      }).eq('id', manageItemTarget.id);

      const uniqueOldPaths = Array.from(new Set(oldPaths)).filter(Boolean);
      if (uniqueOldPaths.length) await supabase.storage.from('portfolio').remove(uniqueOldPaths);

      setManageItemTarget(null);
      fetchAll();
    } catch (err: any) {
      setManageItemError(err?.message || '저장에 실패했습니다.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!deleteItemTarget) return;
    setDeletingItem(true);
    const extraPaths = itemImages.filter(i => i.item_id === deleteItemTarget.id).map(i => i.storage_path).filter(Boolean);
    const paths = [deleteItemTarget.storage_path, deleteItemTarget.thumbnail_path, ...extraPaths].filter(Boolean);
    if (paths.length) await supabase.storage.from('portfolio').remove(paths);
    await supabase.from('portfolio_items').delete().eq('id', deleteItemTarget.id);
    setDeletingItem(false);
    setDeleteItemTarget(null);
    fetchAll();
  };

  const YearSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <select value={value} onChange={e => onChange(e.target.value)} className={inputClass}>
      <option value="">연도를 선택하세요</option>
      {years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}
    </select>
  );

  const CategorySelect = ({ yearId, value, onChange }: { yearId: string; value: string; onChange: (v: string) => void }) => {
    const opts = categories.filter(c => String(c.year_id) === yearId);
    return (
      <select value={value} onChange={e => onChange(e.target.value)} className={inputClass}>
        <option value="">카테고리 없음</option>
        {opts.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    );
  };

  const ModeToggle = ({ value, onChange }: { value: ItemMode; onChange: (v: ItemMode) => void }) => (
    <div className="flex gap-1.5">
      <button type="button" onClick={() => onChange('upload')} className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-md border text-[11px] md:text-xs font-bold transition ${value === 'upload' ? 'bg-indigo-500 border-indigo-400 text-white' : 'bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 text-slate-500 dark:text-neutral-400'}`}><Upload size={13} /> 파일 업로드</button>
      <button type="button" onClick={() => onChange('youtube')} className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-md border text-[11px] md:text-xs font-bold transition ${value === 'youtube' ? 'bg-indigo-500 border-indigo-400 text-white' : 'bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 text-slate-500 dark:text-neutral-400'}`}><Video size={13} /> 유튜브 링크</button>
      <button type="button" onClick={() => onChange('link')} className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-md border text-[11px] md:text-xs font-bold transition ${value === 'link' ? 'bg-indigo-500 border-indigo-400 text-white' : 'bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 text-slate-500 dark:text-neutral-400'}`}><Link2 size={13} /> 포폴 링크</button>
    </div>
  );

  const FileInput = ({ file, onChange, label, accept }: { file: File | null; onChange: (f: File | null) => void; label: string; accept: string }) => (
    <label className="flex items-center gap-2 w-full bg-slate-50 dark:bg-neutral-900 border border-dashed border-slate-300 dark:border-neutral-700 rounded-md p-3 text-sm text-slate-500 dark:text-neutral-400 cursor-pointer hover:border-indigo-400 transition">
      <Upload size={15} className="shrink-0" />
      <span className="truncate">{file ? file.name : label}</span>
      <input type="file" accept={accept} className="hidden" onChange={e => onChange(e.target.files?.[0] || null)} />
    </label>
  );

  // 드래그로 작품을 끌어다 놓으면, 현재 보이는 목록(list) 순서대로 sort_order를 10 간격으로
  // 다시 매겨 저장합니다(여러 칸을 한 번에 건너뛰어도 정확히 반영되도록 위/아래 버튼의
  // "인접 교환" 방식과 달리 전체를 재정렬).
  const handleItemDrop = async (list: any[], dropIndex: number) => {
    if (dragIndex === null || dragIndex === dropIndex) { setDragIndex(null); return; }
    const reordered = [...list];
    const [moved] = reordered.splice(dragIndex, 1);
    reordered.splice(dropIndex, 0, moved);
    setDragIndex(null);
    await Promise.all(reordered.map((item, i) => supabase.from('portfolio_items').update({ sort_order: (i + 1) * 10 }).eq('id', item.id)));
    fetchAll();
  };

  const renderAdminItemGrid = (list: any[]) => (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
      {list.map((item, idx) => (
        <div
          key={item.id}
          draggable={dragEnabled}
          onDragStart={() => setDragIndex(idx)}
          onDragOver={e => { if (dragEnabled) e.preventDefault(); }}
          onDrop={() => handleItemDrop(list, idx)}
          className={`group relative aspect-video rounded-lg overflow-hidden bg-slate-100 dark:bg-neutral-800 border transition ${dragEnabled ? 'cursor-move border-indigo-300 dark:border-indigo-500/40' : 'border-slate-200 dark:border-neutral-700 hover:border-indigo-400/50'}`}
        >
          <button onClick={() => openManageItem(item)} disabled={dragEnabled} className="absolute inset-0 w-full h-full text-left">
            {item.media_type === 'video' && !item.thumbnail_url ? (
              <video src={item.media_url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
            ) : (
              <img src={item.thumbnail_url || item.media_url} alt={item.title} loading="lazy" className="w-full h-full object-cover" />
            )}
            {(item.media_type === 'video' || item.media_type === 'youtube') && (
              <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"><Play size={11} className="text-white fill-white ml-0.5" /></div>
            )}
            {item.media_type === 'link' && (
              <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"><ExternalLink size={11} className="text-white" /></div>
            )}
            {item.media_type === 'image' && itemImages.some(img => img.item_id === item.id) && (
              <div className="absolute top-2 right-2 flex items-center gap-1 px-1.5 h-6 rounded-full bg-black/60 text-white text-[10px] font-bold"><Images size={11} /> {itemImages.filter(img => img.item_id === item.id).length + 1}</div>
            )}
            <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/95 via-black/65 to-transparent">
              <p className="text-[9px] font-bold text-indigo-300 uppercase tracking-wider truncate">
                {years.find(y => y.id === item.year_id)?.label}
                {item.category_id && categories.find(c => c.id === item.category_id)?.label && ` · ${categories.find(c => c.id === item.category_id)?.label}`}
              </p>
              <p className="text-[11px] font-bold text-white truncate">{item.title}</p>
            </div>
            {!dragEnabled && (
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition flex items-center justify-center">
                <Settings2 size={18} className="text-white opacity-0 group-hover:opacity-100 transition" />
              </div>
            )}
          </button>
          {dragEnabled ? (
            <div className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center text-white pointer-events-none"><GripVertical size={12} /></div>
          ) : (
            <div className="absolute top-2 left-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition">
              <button onClick={() => moveSortOrder('portfolio_items', list, idx, -1)} disabled={idx === 0} aria-label="노출 순서 앞으로" title="노출 순서 앞으로" className="w-6 h-6 rounded-full bg-black/60 flex items-center justify-center text-white disabled:opacity-30"><ChevronUp size={12} /></button>
              <button onClick={() => moveSortOrder('portfolio_items', list, idx, 1)} disabled={idx === list.length - 1} aria-label="노출 순서 뒤로" title="노출 순서 뒤로" className="w-6 h-6 rounded-full bg-black/60 flex items-center justify-center text-white disabled:opacity-30"><ChevronDown size={12} /></button>
            </div>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-dvh bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 font-sans transition-colors">

      {/* 연도 관리 모달 */}
      {yearsManageModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-lg p-6 max-h-[80vh]`} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold flex items-center gap-2"><CalendarDays className="text-indigo-500 dark:text-indigo-400 w-4 h-4" /> 연도 관리</h3>
              <button onClick={() => setAddYearModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-md hover:bg-emerald-500 transition shrink-0"><Plus size={13} /> 연도 추가</button>
            </div>
            <div className="overflow-y-auto flex flex-col gap-2">
              {years.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-neutral-600">등록된 연도가 없습니다.</p>
              ) : years.map((y, idx) => (
                <div key={y.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-900 text-sm font-bold">
                  <span>{y.label}</span>
                  <div className="flex items-center gap-1">
                    <button onClick={() => moveSortOrder('portfolio_years', years, idx, -1)} disabled={idx === 0} aria-label={`${y.label} 위로`} title="위로" className="text-slate-400 dark:text-neutral-500 hover:text-indigo-500 transition disabled:opacity-30 disabled:hover:text-slate-400 dark:disabled:hover:text-neutral-500"><ChevronUp size={14} /></button>
                    <button onClick={() => moveSortOrder('portfolio_years', years, idx, 1)} disabled={idx === years.length - 1} aria-label={`${y.label} 아래로`} title="아래로" className="text-slate-400 dark:text-neutral-500 hover:text-indigo-500 transition disabled:opacity-30 disabled:hover:text-slate-400 dark:disabled:hover:text-neutral-500"><ChevronDown size={14} /></button>
                    <button onClick={() => setDeleteYearTarget(y)} aria-label={`${y.label} 삭제`} title="연도 삭제" className="text-slate-400 dark:text-neutral-500 hover:text-red-500 transition ml-1"><X size={14} /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-neutral-700 shrink-0">
              <button onClick={() => setYearsManageModal(false)} className="px-4 py-2 text-sm font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition">닫기</button>
            </div>
          </div>
        </div>
      )}

      {/* 연도 추가 모달 */}
      {addYearModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-sm p-6`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 연도 추가</h3>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">연도명</label>
              <input autoFocus type="text" value={newYearLabel} onChange={e => setNewYearLabel(e.target.value)} placeholder="예: 2026" className={inputClass} onKeyDown={e => { if (e.key === 'Enter') handleAddYear(); }} />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={() => setAddYearModal(false)} className="px-4 py-2.5 text-sm font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition">취소</button>
              <button onClick={handleAddYear} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97]">추가</button>
            </div>
          </div>
        </div>
      )}

      {/* 연도 삭제 확인 모달 */}
      {deleteYearTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-sm p-6`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold">연도 삭제</h3>
            <p className="text-sm text-slate-600 dark:text-neutral-300 break-keep"><span className="font-bold text-slate-900 dark:text-white">{deleteYearTarget.label}</span>을(를) 삭제하시겠습니까? 이 연도에 등록된 모든 작품이 함께 삭제되며 되돌릴 수 없습니다.</p>
            <div className="flex gap-3 pt-1 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={() => setDeleteYearTarget(null)} className="flex-1 py-2.5 rounded-lg bg-slate-100 dark:bg-neutral-700 text-slate-600 dark:text-neutral-300 text-sm font-bold hover:bg-slate-200 dark:hover:bg-neutral-600 transition">취소</button>
              <button onClick={handleDeleteYear} disabled={deletingYear} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2 active:scale-[0.97] disabled:opacity-50"><Trash2 size={15} /> {deletingYear ? '삭제 중...' : '삭제'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 카테고리 관리 모달 */}
      {categoriesManageModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-lg p-6 max-h-[80vh]`} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold flex items-center gap-2"><Tag className="text-indigo-500 dark:text-indigo-400 w-4 h-4" /> 카테고리 관리 {activeYear !== 'all' && <span className="text-xs font-normal text-slate-400 dark:text-neutral-500">({years.find(y => y.id === activeYear)?.label})</span>}</h3>
              <button onClick={() => setAddCategoryModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-md hover:bg-emerald-500 transition shrink-0"><Plus size={13} /> 카테고리 추가</button>
            </div>
            <div className="overflow-y-auto flex flex-col gap-2">
              {activeYearCategories.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-neutral-600">등록된 카테고리가 없습니다.</p>
              ) : activeYearCategories.map((c, idx) => (
                <div key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-900 text-sm font-bold">
                  {editingCategoryId === c.id ? (
                    <input
                      autoFocus
                      type="text"
                      value={editingCategoryLabel}
                      onChange={e => setEditingCategoryLabel(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveEditCategory(); else if (e.key === 'Escape') cancelEditCategory(); }}
                      onBlur={saveEditCategory}
                      className="flex-1 bg-white dark:bg-neutral-800 border border-indigo-400 rounded px-2 py-1 text-sm font-bold text-slate-900 dark:text-neutral-100 outline-none min-w-0"
                    />
                  ) : (
                    <span className="truncate">{c.label}</span>
                  )}
                  <div className="flex items-center gap-1 shrink-0">
                    {editingCategoryId === c.id ? (
                      <button onMouseDown={e => e.preventDefault()} onClick={saveEditCategory} aria-label="저장" title="저장" className="text-emerald-500 hover:text-emerald-600 transition"><Check size={14} /></button>
                    ) : (
                      <>
                        <button onClick={() => startEditCategory(c)} aria-label={`${c.label} 이름 수정`} title="이름 수정" className="text-slate-400 dark:text-neutral-500 hover:text-indigo-500 transition"><Pencil size={13} /></button>
                        <button onClick={() => moveSortOrder('portfolio_categories', activeYearCategories, idx, -1)} disabled={idx === 0} aria-label={`${c.label} 위로`} title="위로" className="text-slate-400 dark:text-neutral-500 hover:text-indigo-500 transition disabled:opacity-30 disabled:hover:text-slate-400 dark:disabled:hover:text-neutral-500"><ChevronUp size={14} /></button>
                        <button onClick={() => moveSortOrder('portfolio_categories', activeYearCategories, idx, 1)} disabled={idx === activeYearCategories.length - 1} aria-label={`${c.label} 아래로`} title="아래로" className="text-slate-400 dark:text-neutral-500 hover:text-indigo-500 transition disabled:opacity-30 disabled:hover:text-slate-400 dark:disabled:hover:text-neutral-500"><ChevronDown size={14} /></button>
                        <button onClick={() => setDeleteCategoryTarget(c)} aria-label={`${c.label} 삭제`} title="카테고리 삭제" className="text-slate-400 dark:text-neutral-500 hover:text-red-500 transition ml-1"><X size={14} /></button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-neutral-700 shrink-0">
              <button onClick={() => { cancelEditCategory(); setCategoriesManageModal(false); }} className="px-4 py-2 text-sm font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition">닫기</button>
            </div>
          </div>
        </div>
      )}

      {/* 카테고리 추가 모달 */}
      {addCategoryModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-sm p-6`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 카테고리 추가</h3>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">카테고리명</label>
              <input autoFocus type="text" value={newCategoryLabel} onChange={e => setNewCategoryLabel(e.target.value)} placeholder="예: 사진, 영상, 졸업작품전" className={inputClass} onKeyDown={e => { if (e.key === 'Enter') handleAddCategory(); }} />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={() => setAddCategoryModal(false)} className="px-4 py-2.5 text-sm font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition">취소</button>
              <button onClick={handleAddCategory} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97]">추가</button>
            </div>
          </div>
        </div>
      )}

      {/* 카테고리 삭제 확인 모달 */}
      {deleteCategoryTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-sm p-6`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold">카테고리 삭제</h3>
            <p className="text-sm text-slate-600 dark:text-neutral-300 break-keep"><span className="font-bold text-slate-900 dark:text-white">{deleteCategoryTarget.label}</span>을(를) 삭제하시겠습니까? 이 카테고리로 분류된 작품은 삭제되지 않고 &ldquo;카테고리 없음&rdquo; 상태가 됩니다.</p>
            <div className="flex gap-3 pt-1 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={() => setDeleteCategoryTarget(null)} className="flex-1 py-2.5 rounded-lg bg-slate-100 dark:bg-neutral-700 text-slate-600 dark:text-neutral-300 text-sm font-bold hover:bg-slate-200 dark:hover:bg-neutral-600 transition">취소</button>
              <button onClick={handleDeleteCategory} disabled={deletingCategory} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2 active:scale-[0.97] disabled:opacity-50"><Trash2 size={15} /> {deletingCategory ? '삭제 중...' : '삭제'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 작품 추가 모달 */}
      {addItemModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-2xl p-6 max-h-[90vh] overflow-y-auto`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 작품 추가</h3>
            <ModeToggle value={newItemMode} onChange={changeNewItemMode} />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">연도</label>
                <YearSelect value={newItem.year_id} onChange={v => setNewItem({ ...newItem, year_id: v, category_id: '' })} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">카테고리 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택)</span></label>
                <CategorySelect yearId={newItem.year_id} value={newItem.category_id} onChange={v => setNewItem({ ...newItem, category_id: v })} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">제목</label>
                <input type="text" value={newItem.title} onChange={e => setNewItem({ ...newItem, title: e.target.value })} placeholder="작품 제목" className={inputClass} />
              </div>
            </div>
            {(newItemMode === 'youtube' || newItemMode === 'link') && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">{newItemMode === 'youtube' ? '유튜브 영상 주소' : '포트폴리오 사이트 주소'}</label>
                <input type="url" value={newItem.link_url} onChange={e => setNewItem({ ...newItem, link_url: e.target.value })} onBlur={e => setNewItem(prev => ({ ...prev, link_url: normalizeUrl(e.target.value) }))} placeholder={newItemMode === 'youtube' ? 'https://www.youtube.com/watch?v=...' : 'https://...'} className={inputClass} />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">작가 / 참여자 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택)</span></label>
              <input type="text" value={newItem.author_name} onChange={e => setNewItem({ ...newItem, author_name: e.target.value })} placeholder="예: 홍길동" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">설명 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택)</span></label>
              <textarea value={newItem.description} onChange={e => setNewItem({ ...newItem, description: e.target.value })} placeholder="작품 설명" className={`${inputClass} h-36 resize-none`} />
            </div>

            {newItemMode === 'upload' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">이미지 / 영상 파일 <span className="text-slate-400 dark:text-neutral-500 font-normal">(최대 {MAX_FILE_SIZE_MB}MB)</span></label>
                <FileInput file={newItemFile} onChange={setNewItemFile} label="파일 선택" accept="image/*,video/*" />
              </div>
            )}

            {newItemMode === 'upload' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">썸네일 이미지 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택, 미지정시 파일 그대로 사용)</span></label>
                <FileInput file={newItemThumbFile} onChange={setNewItemThumbFile} label="썸네일 선택" accept="image/*" />
                {newItemThumbPreview && <img src={newItemThumbPreview} alt="썸네일 미리보기" className="mt-2 w-full rounded-md border border-slate-200 dark:border-neutral-700 aspect-video object-cover" />}
              </div>
            )}

            {newItemMode === 'youtube' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">썸네일 이미지 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택, 미지정시 유튜브 기본 썸네일 사용)</span></label>
                <FileInput file={newItemThumbFile} onChange={setNewItemThumbFile} label="썸네일 선택" accept="image/*" />
                {newItemThumbPreview ? (
                  <img src={newItemThumbPreview} alt="썸네일 미리보기" className="mt-2 w-full rounded-md border border-slate-200 dark:border-neutral-700 aspect-video object-cover" />
                ) : extractYoutubeId(newItem.link_url) ? (
                  <img src={youtubeThumbnailUrl(extractYoutubeId(newItem.link_url) as string)} alt="유튜브 기본 썸네일" className="mt-2 w-full rounded-md border border-slate-200 dark:border-neutral-700 aspect-video object-cover" />
                ) : null}
              </div>
            )}

            {newItemMode === 'link' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">썸네일 이미지 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택, 미지정시 기본 이미지 사용)</span></label>
                <div className="flex gap-2">
                  <button type="button" onClick={handleAutoFetchNew} disabled={autoFetching} className="flex items-center gap-1.5 px-3 py-2.5 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold rounded-md hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition disabled:opacity-50 shrink-0">
                    {autoFetching ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} 자동 가져오기
                  </button>
                  <FileInput file={newItemThumbFile} onChange={f => { setNewItemThumbFile(f); if (f) { discardAutoThumb(newItemAutoThumb); setNewItemAutoThumb(null); } }} label="직접 업로드" accept="image/*" />
                </div>
                {autoFetchError && <p className="text-xs text-red-500 mt-1.5 break-keep">{autoFetchError}</p>}
                <img src={newItemAutoThumb ? newItemAutoThumb.url : (newItemThumbPreview || LINK_DEFAULT_THUMB)} alt="썸네일 미리보기" className="mt-2 w-full rounded-md border border-slate-200 dark:border-neutral-700 aspect-video object-cover" />
              </div>
            )}

            {addItemError && <p className="text-xs text-red-500 break-keep">{addItemError}</p>}
            <div className="flex justify-end gap-2 pt-1 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={closeAddItemModal} className="px-4 py-2.5 text-sm font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition">취소</button>
              <button onClick={handleAddItem} disabled={addingItem} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97] disabled:opacity-50">{addingItem ? '업로드 중...' : '추가'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 작품 관리 모달 */}
      {manageItemTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-2xl p-6 max-h-[90vh] overflow-y-auto`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold flex items-center gap-2"><Settings2 className="text-indigo-500 dark:text-indigo-400 w-4 h-4" /> 작품 관리</h3>
            {/* 미리보기는 여기 한 곳에서만 보여주고, 아래에서 파일/썸네일을 새로 고르면 바로 이 미리보기가 갱신됩니다. */}
            {manageItemMode === 'upload' ? (
              manageItemFile ? (
                manageItemFile.type.startsWith('video') ? (
                  <video src={manageItemFilePreview ?? undefined} muted controls className="w-full rounded-md border border-slate-200 dark:border-neutral-700 max-h-48" />
                ) : (
                  <img src={manageItemFilePreview ?? undefined} alt={manageItemTarget.title} className="w-full rounded-md border border-slate-200 dark:border-neutral-700 max-h-48 object-cover" />
                )
              ) : manageItemThumbFile && manageItemThumbPreview ? (
                <img src={manageItemThumbPreview} alt={manageItemTarget.title} className="w-full rounded-md border border-slate-200 dark:border-neutral-700 aspect-video object-cover" />
              ) : manageItemTarget.media_type === 'video' ? (
                <video src={manageItemTarget.media_url} muted controls className="w-full rounded-md border border-slate-200 dark:border-neutral-700 max-h-48" />
              ) : manageItemTarget.media_type === 'image' ? (
                <img src={manageItemTarget.media_url} alt={manageItemTarget.title} className="w-full rounded-md border border-slate-200 dark:border-neutral-700 max-h-48 object-cover" />
              ) : (
                <img src={manageItemTarget.thumbnail_url} alt={manageItemTarget.title} className="w-full aspect-video rounded-md border border-slate-200 dark:border-neutral-700 object-cover" />
              )
            ) : manageItemMode === 'youtube' ? (
              <img
                src={manageItemThumbPreview || (extractYoutubeId(manageItemForm.link_url) ? youtubeThumbnailUrl(extractYoutubeId(manageItemForm.link_url) as string) : (manageItemTarget.thumbnail_url || LINK_DEFAULT_THUMB))}
                alt={manageItemTarget.title}
                className="w-full aspect-video rounded-md border border-slate-200 dark:border-neutral-700 object-cover"
              />
            ) : (
              <img
                src={manageItemAutoThumb ? manageItemAutoThumb.url : (manageItemThumbPreview || manageItemTarget.thumbnail_url || LINK_DEFAULT_THUMB)}
                alt={manageItemTarget.title}
                className="w-full aspect-video rounded-md border border-slate-200 dark:border-neutral-700 object-cover"
              />
            )}
            <ModeToggle value={manageItemMode} onChange={changeManageItemMode} />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">연도</label>
                <YearSelect value={manageItemForm.year_id} onChange={v => setManageItemForm({ ...manageItemForm, year_id: v, category_id: '' })} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">카테고리 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택)</span></label>
                <CategorySelect yearId={manageItemForm.year_id} value={manageItemForm.category_id} onChange={v => setManageItemForm({ ...manageItemForm, category_id: v })} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">제목</label>
                <input type="text" value={manageItemForm.title} onChange={e => setManageItemForm({ ...manageItemForm, title: e.target.value })} className={inputClass} />
              </div>
            </div>
            {(manageItemMode === 'youtube' || manageItemMode === 'link') && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">{manageItemMode === 'youtube' ? '유튜브 영상 주소' : '포트폴리오 사이트 주소'}</label>
                <input type="url" value={manageItemForm.link_url} onChange={e => setManageItemForm({ ...manageItemForm, link_url: e.target.value })} onBlur={e => setManageItemForm(prev => ({ ...prev, link_url: normalizeUrl(e.target.value) }))} placeholder={manageItemMode === 'youtube' ? 'https://www.youtube.com/watch?v=...' : 'https://...'} className={inputClass} />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">작가 / 참여자</label>
              <input type="text" value={manageItemForm.author_name} onChange={e => setManageItemForm({ ...manageItemForm, author_name: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">설명</label>
              <textarea value={manageItemForm.description} onChange={e => setManageItemForm({ ...manageItemForm, description: e.target.value })} className={`${inputClass} h-36 resize-none`} />
            </div>

            {manageItemMode === 'upload' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">파일 교체 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택, 최대 {MAX_FILE_SIZE_MB}MB)</span></label>
                <FileInput file={manageItemFile} onChange={setManageItemFile} label="기존 파일 유지" accept="image/*,video/*" />
              </div>
            )}

            {manageItemMode === 'upload' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">썸네일 교체 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택, 최대 {MAX_FILE_SIZE_MB}MB)</span></label>
                <FileInput file={manageItemThumbFile} onChange={setManageItemThumbFile} label={manageItemTarget.thumbnail_url ? '기존 썸네일 유지' : '썸네일 선택'} accept="image/*" />
              </div>
            )}

            {manageItemTarget.media_type === 'image' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">
                  추가 이미지 <span className="text-slate-400 dark:text-neutral-500 font-normal">(여러 장 선택 가능 — 공개 페이지에서 슬라이드로 넘겨볼 수 있습니다)</span>
                </label>
                {manageItemImages.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 mb-2">
                    {manageItemImages.map((img, idx) => (
                      <div key={img.id} className="group relative aspect-video rounded-md overflow-hidden border border-slate-200 dark:border-neutral-700">
                        <img src={img.media_url} alt="" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition" />
                        <div className="absolute top-1 left-1 flex gap-0.5 opacity-0 group-hover:opacity-100 transition">
                          <button type="button" onClick={() => moveSortOrder('portfolio_item_images', manageItemImages, idx, -1)} disabled={idx === 0} aria-label="앞으로" title="앞으로" className="w-5 h-5 rounded-full bg-black/60 flex items-center justify-center text-white disabled:opacity-30"><ChevronUp size={10} /></button>
                          <button type="button" onClick={() => moveSortOrder('portfolio_item_images', manageItemImages, idx, 1)} disabled={idx === manageItemImages.length - 1} aria-label="뒤로" title="뒤로" className="w-5 h-5 rounded-full bg-black/60 flex items-center justify-center text-white disabled:opacity-30"><ChevronDown size={10} /></button>
                        </div>
                        <button type="button" onClick={() => handleDeleteExtraImage(img)} aria-label="삭제" title="삭제" className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition"><X size={10} /></button>
                      </div>
                    ))}
                  </div>
                )}
                <label className="flex items-center gap-2 w-full bg-slate-50 dark:bg-neutral-900 border border-dashed border-slate-300 dark:border-neutral-700 rounded-md p-3 text-sm text-slate-500 dark:text-neutral-400 cursor-pointer hover:border-indigo-400 transition">
                  <Upload size={15} className="shrink-0" />
                  <span className="truncate">{uploadingExtraImages ? '업로드 중...' : '이미지 추가 (여러 장 선택 가능)'}</span>
                  <input type="file" accept="image/*" multiple disabled={uploadingExtraImages} className="hidden" onChange={e => { if (e.target.files?.length) handleAddExtraImages(e.target.files); e.target.value = ''; }} />
                </label>
                {extraImagesError && <p className="text-xs text-red-500 mt-1.5 break-keep">{extraImagesError}</p>}
              </div>
            )}

            {manageItemMode === 'youtube' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">썸네일 교체 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택, 미지정시 유튜브 기본 썸네일 사용)</span></label>
                <FileInput file={manageItemThumbFile} onChange={setManageItemThumbFile} label="썸네일 선택" accept="image/*" />
              </div>
            )}

            {manageItemMode === 'link' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">썸네일 교체 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택, 미지정시 기본 이미지 사용)</span></label>
                <div className="flex gap-2">
                  <button type="button" onClick={handleAutoFetchManage} disabled={manageAutoFetching} className="flex items-center gap-1.5 px-3 py-2.5 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold rounded-md hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition disabled:opacity-50 shrink-0">
                    {manageAutoFetching ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} 자동 가져오기
                  </button>
                  <FileInput file={manageItemThumbFile} onChange={f => { setManageItemThumbFile(f); if (f) { discardAutoThumb(manageItemAutoThumb); setManageItemAutoThumb(null); } }} label="직접 업로드" accept="image/*" />
                </div>
                {manageAutoFetchError && <p className="text-xs text-red-500 mt-1.5 break-keep">{manageAutoFetchError}</p>}
              </div>
            )}

            {manageItemError && <p className="text-xs text-red-500 break-keep">{manageItemError}</p>}
            <div className="flex justify-between items-center gap-2 pt-3 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={() => { const t = manageItemTarget; setManageItemTarget(null); setDeleteItemTarget(t); }} className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-red-500 hover:bg-red-500/10 rounded-md transition"><Trash2 size={13} /> 삭제</button>
              <div className="flex gap-2">
                <button onClick={closeManageModal} className="px-4 py-2 text-sm font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition">취소</button>
                <button onClick={handleSaveItem} disabled={savingItem} className="px-4 py-2 bg-indigo-500 text-white text-sm font-bold rounded-md hover:bg-indigo-400 transition disabled:opacity-50 active:scale-[0.97]">{savingItem ? '저장 중...' : '저장'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 작품 삭제 확인 모달 */}
      {deleteItemTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`${modalShellClass} max-w-sm p-6`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold">작품 삭제</h3>
            <p className="text-sm text-slate-600 dark:text-neutral-300 break-keep"><span className="font-bold text-slate-900 dark:text-white">{deleteItemTarget.title}</span>을(를) 삭제하시겠습니까? 되돌릴 수 없습니다.</p>
            <div className="flex gap-3 pt-1 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={() => setDeleteItemTarget(null)} className="flex-1 py-2.5 rounded-lg bg-slate-100 dark:bg-neutral-700 text-slate-600 dark:text-neutral-300 text-sm font-bold hover:bg-slate-200 dark:hover:bg-neutral-600 transition">취소</button>
              <button onClick={handleDeleteItem} disabled={deletingItem} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2 active:scale-[0.97] disabled:opacity-50"><Trash2 size={15} /> {deletingItem ? '삭제 중...' : '삭제'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 헤더 + 연도 메뉴바 (함께 스크롤 고정) */}
      <div className="sticky top-0 z-20 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md">
        <header className="border-b border-slate-200 dark:border-neutral-800">
          <div className="max-w-7xl mx-auto px-5 md:px-8 py-3.5 flex items-center justify-between">
            <Link href="/portfolio">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-9 w-auto invert dark:invert-0 transition-[filter]" />
            </Link>
            <div className="flex items-center gap-2">
              <button onClick={toggleTheme} aria-label="테마 전환" title="테마 전환" className={iconButtonClass}>{theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}</button>
              <button onClick={onLock} aria-label="잠금" title="잠금" className={iconButtonClass}><Lock size={16} /></button>
              <Link href="/portfolio" aria-label="사이트로 돌아가기" title="사이트로 돌아가기" className={iconButtonClass}><ArrowLeft size={16} /></Link>
            </div>
          </div>
        </header>

        {/* 연도 메뉴바 — "전체" 대신 연도 관리 버튼을 둠(관리자 페이지는 항상 특정 연도 하나를 봄). 화면이 충분히
            넓어 사이드바가 본문 바깥 여백에 들어갈 수 있을 때만 사이드바가 대신함. */}
        <nav className="min-[1728px]:hidden border-b border-slate-200 dark:border-neutral-800">
          <div className="max-w-7xl mx-auto px-5 md:px-8 flex items-center gap-1 overflow-x-auto scrollbar-hide">
            <button onClick={() => setYearsManageModal(true)} aria-label="연도 관리" title="연도 관리" className={`${navItemClass(false)} flex items-center gap-1.5`}>
              <CalendarDays size={14} /> 연도 관리
            </button>
            {years.map(y => (
              <button key={y.id} onClick={() => { setActiveYear(y.id); setActiveCategory('all'); }} className={navItemClass(activeYear === y.id)}>{y.label}</button>
            ))}
            <button onClick={() => setAddYearModal(true)} aria-label="연도 추가" title="연도 추가" className="shrink-0 px-3 py-3.5 text-indigo-500 dark:text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition"><Plus size={16} /></button>
          </div>
        </nav>

        {/* 카테고리 메뉴바 (사이드바가 보이지 않을 때만) */}
        {activeYear !== 'all' && (
          <nav className="min-[1728px]:hidden border-b border-slate-200 dark:border-neutral-800">
            <div className="max-w-7xl mx-auto px-5 md:px-8 flex items-center gap-1 overflow-x-auto scrollbar-hide">
              <button onClick={() => setActiveCategory('all')} className={navItemClass(activeCategory === 'all')}>전체</button>
              {activeYearCategories.map(c => (
                <button key={c.id} onClick={() => setActiveCategory(c.id)} className={navItemClass(activeCategory === c.id)}>{c.label}</button>
              ))}
              <button onClick={() => setAddCategoryModal(true)} aria-label="카테고리 추가" title="카테고리 추가" className="shrink-0 px-3 py-3.5 text-indigo-500 dark:text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition"><Plus size={16} /></button>
            </div>
          </nav>
        )}
      </div>

      {/* 옆에 따라다니는 사이드바 — 본문(max-w-7xl) 바깥 여백에 고정 배치해서, 본문 폭(썸네일 크기)에는
          전혀 영향을 주지 않도록 함. 본문 바깥쪽에 사이드바+여백이 들어갈 만큼 화면이 넓을 때만 표시. */}
      <aside
        className="hidden min-[1728px]:block fixed top-20 w-48 z-10"
        style={{ left: 'max(1rem, calc(50% - 54rem))' }}
      >
        <div className="flex flex-col gap-7">
          <nav className="flex flex-col gap-0.5">
            <p className="text-xs font-bold text-slate-400 dark:text-neutral-500 uppercase tracking-wider mb-1.5 px-3">연도</p>
            <button onClick={() => setYearsManageModal(true)} className={`${sideNavItemClass(false)} flex items-center gap-1.5`}>
              <CalendarDays size={13} /> 연도 관리
            </button>
            {years.map(y => (
              <button key={y.id} onClick={() => { setActiveYear(y.id); setActiveCategory('all'); }} className={sideNavItemClass(activeYear === y.id)}>{y.label}</button>
            ))}
            <button onClick={() => setAddYearModal(true)} className={`${sideNavItemClass(false)} flex items-center gap-1.5 text-indigo-500 dark:text-indigo-400`}>
              <Plus size={13} /> 연도 추가
            </button>
          </nav>
          {activeYear !== 'all' && (
            <nav className="flex flex-col gap-0.5">
              <p className="text-xs font-bold text-slate-400 dark:text-neutral-500 uppercase tracking-wider mb-1.5 px-3">카테고리</p>
              <button onClick={() => setActiveCategory('all')} className={sideNavItemClass(activeCategory === 'all')}>전체</button>
              {activeYearCategories.map(c => (
                <button key={c.id} onClick={() => setActiveCategory(c.id)} className={sideNavItemClass(activeCategory === c.id)}>{c.label}</button>
              ))}
              <button onClick={() => setAddCategoryModal(true)} className={`${sideNavItemClass(false)} flex items-center gap-1.5 text-indigo-500 dark:text-indigo-400`}>
                <Plus size={13} /> 카테고리 추가
              </button>
            </nav>
          )}
        </div>
      </aside>

      <div className="max-w-7xl mx-auto px-5 md:px-8 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div className="flex flex-wrap items-center gap-2">
            {activeYear !== 'all' && (
              <button onClick={() => setCategoriesManageModal(true)} className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 text-xs font-bold rounded-md hover:border-slate-400 dark:hover:border-neutral-600 transition">
                <Tag size={14} className="text-indigo-500 dark:text-indigo-400" /> 카테고리 관리 <span className="text-slate-400 dark:text-neutral-500 font-normal">({activeYearCategories.length}개)</span>
              </button>
            )}
            <button onClick={() => setDragEnabled(v => !v)} className={`flex items-center gap-1.5 px-3 py-2 border text-xs font-bold rounded-md transition ${dragEnabled ? 'bg-indigo-500 border-indigo-400 text-white' : 'bg-slate-100 dark:bg-neutral-800 border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 hover:border-slate-400 dark:hover:border-neutral-600'}`}>
              <GripVertical size={14} className={dragEnabled ? '' : 'text-indigo-500 dark:text-indigo-400'} /> 드래그로 순서 변경 {dragEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <button onClick={() => openAddItem()} disabled={years.length === 0} className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white text-sm font-bold rounded-md hover:bg-indigo-400 transition shrink-0 disabled:opacity-40">
            <Plus size={16} /> 작품 추가
          </button>
        </div>

        {loading ? (
          <div className="py-20 text-center text-slate-400 dark:text-neutral-600 text-sm">불러오는 중입니다...</div>
        ) : years.length === 0 ? (
          <div className="py-20 text-center text-slate-400 dark:text-neutral-600 text-sm bg-slate-50 dark:bg-neutral-800/50 border border-slate-200 dark:border-neutral-800 rounded-xl">
            등록된 연도가 없습니다. 먼저 &quot;연도 관리&quot;에서 연도를 추가해주세요.
          </div>
        ) : activeYearItems.length === 0 ? (
          <div className="py-20 text-center text-slate-400 dark:text-neutral-600 text-sm bg-slate-50 dark:bg-neutral-800/50 border border-slate-200 dark:border-neutral-800 rounded-xl">
            등록된 작품이 없습니다.
          </div>
        ) : adminCategoryGroups ? (
          <div className="flex flex-col gap-8">
            {adminCategoryGroups.map(group => (
              <div key={group.id}>
                <h3 className="text-sm font-bold flex items-center gap-2 mb-3">{group.label} <span className="text-xs font-normal text-slate-400 dark:text-neutral-500">({group.items.length}개)</span></h3>
                {renderAdminItemGrid(group.items)}
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="py-20 text-center text-slate-400 dark:text-neutral-600 text-sm bg-slate-50 dark:bg-neutral-800/50 border border-slate-200 dark:border-neutral-800 rounded-xl">
            등록된 작품이 없습니다.
          </div>
        ) : renderAdminItemGrid(visibleItems)}
      </div>
    </div>
  );
}
