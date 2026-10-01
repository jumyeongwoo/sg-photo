"use client";
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Plus, Trash2, X, Settings2, CalendarDays, Upload, Play, Sun, Moon, Lock, Link2, ExternalLink } from 'lucide-react';

const THEME_KEY = 'portfolio_theme';
const ADMIN_UNLOCK_KEY = 'portfolio_admin_unlocked';
const ADMIN_PASSWORD = 'sg2685';
const MAX_FILE_SIZE_MB = 100;

const iconButtonClass = "w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 transition shrink-0";
const inputClass = "w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md p-2.5 text-sm text-slate-900 dark:text-neutral-100 outline-none focus:border-indigo-400 transition";
const modalShellClass = "bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl w-full shadow-2xl flex flex-col gap-4";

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
          <h1 className="text-base font-bold mb-1">포트폴리오 관리자</h1>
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
          <button onClick={handleGateSubmit} className="w-full mt-4 py-3 bg-indigo-600 text-white text-sm font-bold rounded-md hover:bg-indigo-500 transition">입장</button>
          <Link href="/portfolio" className="block mt-4 text-xs text-slate-400 dark:text-neutral-600 hover:text-slate-600 dark:hover:text-neutral-400 transition">← 사이트로 돌아가기</Link>
        </div>
      </div>
    );
  }

  return <PortfolioAdminPanel theme={theme} toggleTheme={toggleTheme} onLock={handleLock} />;
}

function PortfolioAdminPanel({ theme, toggleTheme, onLock }: { theme: 'light' | 'dark'; toggleTheme: () => void; onLock: () => void }) {
  const [years, setYears] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [yearsManageModal, setYearsManageModal] = useState(false);
  const [addYearModal, setAddYearModal] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState('');
  const [deleteYearTarget, setDeleteYearTarget] = useState<any>(null);
  const [deletingYear, setDeletingYear] = useState(false);

  const [addItemModal, setAddItemModal] = useState(false);
  const [newItemMode, setNewItemMode] = useState<'upload' | 'link'>('upload');
  const [newItem, setNewItem] = useState({ year_id: '', title: '', description: '', author_name: '', link_url: '' });
  const [newItemFile, setNewItemFile] = useState<File | null>(null);
  const [addingItem, setAddingItem] = useState(false);
  const [addItemError, setAddItemError] = useState('');

  const [manageItemTarget, setManageItemTarget] = useState<any>(null);
  const [manageItemMode, setManageItemMode] = useState<'upload' | 'link'>('upload');
  const [manageItemForm, setManageItemForm] = useState({ year_id: '', title: '', description: '', author_name: '', link_url: '' });
  const [manageItemFile, setManageItemFile] = useState<File | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [manageItemError, setManageItemError] = useState('');
  const [deleteItemTarget, setDeleteItemTarget] = useState<any>(null);
  const [deletingItem, setDeletingItem] = useState(false);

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
    const channel = supabase.channel('admin_portfolio_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_years' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'portfolio_items' }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const groupedItems = useMemo(() => years.map(y => ({ year: y, items: items.filter(i => i.year_id === y.id) })), [years, items]);

  const uploadFile = async (file: File, forceType?: 'link') => {
    const mediaType = forceType || (file.type.startsWith('video') ? 'video' : 'image');
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
    const { error } = await supabase.storage.from('portfolio').upload(path, file);
    if (error) throw error;
    const { data } = supabase.storage.from('portfolio').getPublicUrl(path);
    return { storage_path: path, media_url: data.publicUrl, media_type: mediaType };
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
    const paths = items.filter(i => i.year_id === deleteYearTarget.id).map(i => i.storage_path);
    if (paths.length) await supabase.storage.from('portfolio').remove(paths);
    await supabase.from('portfolio_years').delete().eq('id', deleteYearTarget.id);
    setDeletingYear(false);
    setDeleteYearTarget(null);
    fetchAll();
  };

  const openAddItem = (yearId?: number) => {
    setNewItem({ year_id: yearId ? String(yearId) : (years[0] ? String(years[0].id) : ''), title: '', description: '', author_name: '', link_url: '' });
    setNewItemMode('upload');
    setNewItemFile(null);
    setAddItemError('');
    setAddItemModal(true);
  };

  const handleAddItem = async () => {
    setAddItemError('');
    if (!newItem.year_id || !newItem.title.trim()) { setAddItemError('연도와 제목은 필수입니다.'); return; }
    if (newItemMode === 'link' && !newItem.link_url.trim()) { setAddItemError('링크 주소를 입력해주세요.'); return; }
    if (!newItemFile) { setAddItemError(newItemMode === 'link' ? '썸네일 이미지를 선택해주세요.' : '파일을 선택해주세요.'); return; }
    if (newItemFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setAddItemError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }
    setAddingItem(true);
    try {
      const uploaded = await uploadFile(newItemFile, newItemMode === 'link' ? 'link' : undefined);
      const maxOrder = items.length ? Math.max(...items.map(i => i.sort_order)) : 0;
      await supabase.from('portfolio_items').insert([{
        year_id: Number(newItem.year_id),
        title: newItem.title.trim(),
        description: newItem.description.trim() || null,
        author_name: newItem.author_name.trim() || null,
        link_url: newItemMode === 'link' ? newItem.link_url.trim() : null,
        sort_order: maxOrder + 10,
        ...uploaded,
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
    setManageItemMode(item.media_type === 'link' ? 'link' : 'upload');
    setManageItemForm({ year_id: String(item.year_id), title: item.title, description: item.description || '', author_name: item.author_name || '', link_url: item.link_url || '' });
    setManageItemFile(null);
    setManageItemError('');
  };

  const handleSaveItem = async () => {
    if (!manageItemTarget) return;
    setManageItemError('');
    if (!manageItemForm.year_id || !manageItemForm.title.trim()) { setManageItemError('연도와 제목은 필수입니다.'); return; }
    if (manageItemMode === 'link' && !manageItemForm.link_url.trim()) { setManageItemError('링크 주소를 입력해주세요.'); return; }
    if (manageItemFile && manageItemFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setManageItemError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }
    const currentMode = manageItemTarget.media_type === 'link' ? 'link' : 'upload';
    if (manageItemMode !== currentMode && !manageItemFile) { setManageItemError('업로드/링크 단위를 변경하려면 새 파일(썸네일)을 선택해주세요.'); return; }
    setSavingItem(true);
    try {
      let mediaFields: any = {};
      let oldPath: string | null = null;
      if (manageItemFile) {
        mediaFields = await uploadFile(manageItemFile, manageItemMode === 'link' ? 'link' : undefined);
        oldPath = manageItemTarget.storage_path;
      }
      await supabase.from('portfolio_items').update({
        year_id: Number(manageItemForm.year_id),
        title: manageItemForm.title.trim(),
        description: manageItemForm.description.trim() || null,
        author_name: manageItemForm.author_name.trim() || null,
        link_url: manageItemMode === 'link' ? manageItemForm.link_url.trim() : null,
        ...mediaFields,
      }).eq('id', manageItemTarget.id);
      if (oldPath) await supabase.storage.from('portfolio').remove([oldPath]);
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
    await supabase.storage.from('portfolio').remove([deleteItemTarget.storage_path]);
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

  const ModeToggle = ({ value, onChange }: { value: 'upload' | 'link'; onChange: (v: 'upload' | 'link') => void }) => (
    <div className="flex gap-2">
      <button type="button" onClick={() => onChange('upload')} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border text-xs font-bold transition ${value === 'upload' ? 'bg-indigo-500 border-indigo-400 text-white' : 'bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 text-slate-500 dark:text-neutral-400'}`}><Upload size={13} /> 이미지/영상 업로드</button>
      <button type="button" onClick={() => onChange('link')} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border text-xs font-bold transition ${value === 'link' ? 'bg-indigo-500 border-indigo-400 text-white' : 'bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 text-slate-500 dark:text-neutral-400'}`}><Link2 size={13} /> 개인 포폴 링크</button>
    </div>
  );

  const FileInput = ({ file, onChange, label }: { file: File | null; onChange: (f: File | null) => void; label: string }) => (
    <label className="flex items-center gap-2 w-full bg-slate-50 dark:bg-neutral-900 border border-dashed border-slate-300 dark:border-neutral-700 rounded-md p-3 text-sm text-slate-500 dark:text-neutral-400 cursor-pointer hover:border-indigo-400 transition">
      <Upload size={15} className="shrink-0" />
      <span className="truncate">{file ? file.name : label}</span>
      <input type="file" accept="image/*,video/*" className="hidden" onChange={e => onChange(e.target.files?.[0] || null)} />
    </label>
  );

  return (
    <div className="min-h-dvh bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 font-sans transition-colors">

      {/* 연도 관리 모달 */}
      {yearsManageModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setYearsManageModal(false)}>
          <div className={`${modalShellClass} max-w-lg p-6 max-h-[80vh]`} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold flex items-center gap-2"><CalendarDays className="text-indigo-500 dark:text-indigo-400 w-4 h-4" /> 연도 관리</h3>
              <button onClick={() => setAddYearModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-md hover:bg-emerald-500 transition shrink-0"><Plus size={13} /> 연도 추가</button>
            </div>
            <div className="overflow-y-auto flex flex-col gap-2">
              {years.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-neutral-600">등록된 연도가 없습니다.</p>
              ) : years.map(y => (
                <div key={y.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-900 text-sm font-bold">
                  <span>{y.label}</span>
                  <button onClick={() => setDeleteYearTarget(y)} aria-label={`${y.label} 삭제`} title="연도 삭제" className="text-slate-400 dark:text-neutral-500 hover:text-red-500 transition"><X size={14} /></button>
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
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setAddYearModal(false)}>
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
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setDeleteYearTarget(null)}>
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

      {/* 작품 추가 모달 */}
      {addItemModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setAddItemModal(false)}>
          <div className={`${modalShellClass} max-w-sm p-6 max-h-[90vh] overflow-y-auto`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 작품 추가</h3>
            <ModeToggle value={newItemMode} onChange={setNewItemMode} />
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">연도</label>
              <YearSelect value={newItem.year_id} onChange={v => setNewItem({ ...newItem, year_id: v })} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">제목</label>
              <input type="text" value={newItem.title} onChange={e => setNewItem({ ...newItem, title: e.target.value })} placeholder="작품 제목" className={inputClass} />
            </div>
            {newItemMode === 'link' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">포트폴리오 사이트 주소</label>
                <input type="url" value={newItem.link_url} onChange={e => setNewItem({ ...newItem, link_url: e.target.value })} placeholder="https://..." className={inputClass} />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">작가 / 참여자 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택)</span></label>
              <input type="text" value={newItem.author_name} onChange={e => setNewItem({ ...newItem, author_name: e.target.value })} placeholder="예: 홍길동" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">설명 <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택)</span></label>
              <textarea value={newItem.description} onChange={e => setNewItem({ ...newItem, description: e.target.value })} placeholder="작품 설명" className={`${inputClass} h-20 resize-none`} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">{newItemMode === 'link' ? '썸네일 이미지' : '이미지 / 영상 파일'} <span className="text-slate-400 dark:text-neutral-500 font-normal">(최대 {MAX_FILE_SIZE_MB}MB)</span></label>
              <FileInput file={newItemFile} onChange={setNewItemFile} label="파일 선택" />
            </div>
            {addItemError && <p className="text-xs text-red-500 break-keep">{addItemError}</p>}
            <div className="flex justify-end gap-2 pt-1 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={() => setAddItemModal(false)} className="px-4 py-2.5 text-sm font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition">취소</button>
              <button onClick={handleAddItem} disabled={addingItem} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97] disabled:opacity-50">{addingItem ? '업로드 중...' : '추가'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 작품 관리 모달 */}
      {manageItemTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setManageItemTarget(null)}>
          <div className={`${modalShellClass} max-w-sm p-6 max-h-[90vh] overflow-y-auto`} onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold flex items-center gap-2"><Settings2 className="text-indigo-500 dark:text-indigo-400 w-4 h-4" /> 작품 관리</h3>
            {manageItemTarget.media_type === 'video' ? (
              <video src={manageItemTarget.media_url} muted controls className="w-full rounded-md border border-slate-200 dark:border-neutral-700 max-h-48" />
            ) : (
              <img src={manageItemTarget.media_url} alt={manageItemTarget.title} className="w-full rounded-md border border-slate-200 dark:border-neutral-700 max-h-48 object-cover" />
            )}
            <ModeToggle value={manageItemMode} onChange={setManageItemMode} />
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">연도</label>
              <YearSelect value={manageItemForm.year_id} onChange={v => setManageItemForm({ ...manageItemForm, year_id: v })} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">제목</label>
              <input type="text" value={manageItemForm.title} onChange={e => setManageItemForm({ ...manageItemForm, title: e.target.value })} className={inputClass} />
            </div>
            {manageItemMode === 'link' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">포트폴리오 사이트 주소</label>
                <input type="url" value={manageItemForm.link_url} onChange={e => setManageItemForm({ ...manageItemForm, link_url: e.target.value })} placeholder="https://..." className={inputClass} />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">작가 / 참여자</label>
              <input type="text" value={manageItemForm.author_name} onChange={e => setManageItemForm({ ...manageItemForm, author_name: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">설명</label>
              <textarea value={manageItemForm.description} onChange={e => setManageItemForm({ ...manageItemForm, description: e.target.value })} className={`${inputClass} h-20 resize-none`} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 mb-1.5">{manageItemMode === 'link' ? '썸네일 교체' : '파일 교체'} <span className="text-slate-400 dark:text-neutral-500 font-normal">(선택, 최대 {MAX_FILE_SIZE_MB}MB)</span></label>
              <FileInput file={manageItemFile} onChange={setManageItemFile} label="기존 파일 유지" />
            </div>
            {manageItemError && <p className="text-xs text-red-500 break-keep">{manageItemError}</p>}
            <div className="flex justify-between items-center gap-2 pt-3 border-t border-slate-200 dark:border-neutral-700">
              <button onClick={() => { const t = manageItemTarget; setManageItemTarget(null); setDeleteItemTarget(t); }} className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-red-500 hover:bg-red-500/10 rounded-md transition"><Trash2 size={13} /> 삭제</button>
              <div className="flex gap-2">
                <button onClick={() => setManageItemTarget(null)} className="px-4 py-2 text-sm font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition">취소</button>
                <button onClick={handleSaveItem} disabled={savingItem} className="px-4 py-2 bg-indigo-500 text-white text-sm font-bold rounded-md hover:bg-indigo-400 transition disabled:opacity-50 active:scale-[0.97]">{savingItem ? '저장 중...' : '저장'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 작품 삭제 확인 모달 */}
      {deleteItemTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setDeleteItemTarget(null)}>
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

      {/* 헤더 */}
      <header className="border-b border-slate-200 dark:border-neutral-800">
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/logo_photo.png" alt="로고" className="h-8 w-auto invert dark:invert-0 transition-[filter]" />
            <span className="font-bold text-sm md:text-base">포트폴리오 관리</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/portfolio" className="px-3 py-2 text-xs font-bold text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white transition shrink-0">사이트로 돌아가기</Link>
            <button onClick={toggleTheme} aria-label="테마 전환" title="테마 전환" className={iconButtonClass}>{theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}</button>
            <button onClick={onLock} aria-label="잠금" title="잠금" className={iconButtonClass}><Lock size={16} /></button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-5 md:px-8 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <button onClick={() => setYearsManageModal(true)} className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 text-xs font-bold rounded-md hover:border-slate-400 dark:hover:border-neutral-600 transition">
            <CalendarDays size={14} className="text-indigo-500 dark:text-indigo-400" /> 연도 관리 <span className="text-slate-400 dark:text-neutral-500 font-normal">({years.length}개 등록됨)</span>
          </button>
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
        ) : (
          <div className="flex flex-col gap-8">
            {groupedItems.map(({ year, items: yearItems }) => (
              <div key={year.id}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold flex items-center gap-2">{year.label} <span className="text-xs font-normal text-slate-400 dark:text-neutral-500">({yearItems.length}개)</span></h3>
                  <button onClick={() => openAddItem(year.id)} className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-md transition"><Plus size={12} /> 이 연도에 추가</button>
                </div>
                {yearItems.length === 0 ? (
                  <div className="py-10 text-center text-slate-400 dark:text-neutral-600 text-xs bg-slate-50 dark:bg-neutral-800/50 border border-dashed border-slate-200 dark:border-neutral-800 rounded-lg">등록된 작품이 없습니다.</div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {yearItems.map(item => (
                      <button key={item.id} onClick={() => openManageItem(item)} className="group relative aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 hover:border-indigo-400/50 transition text-left">
                        {item.media_type === 'video' ? (
                          <video src={item.media_url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                        ) : (
                          <img src={item.media_url} alt={item.title} loading="lazy" className="w-full h-full object-cover" />
                        )}
                        {item.media_type === 'video' && (
                          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"><Play size={11} className="text-white fill-white ml-0.5" /></div>
                        )}
                        {item.media_type === 'link' && (
                          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"><ExternalLink size={11} className="text-white" /></div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/40 to-transparent">
                          <p className="text-[11px] font-bold text-white truncate">{item.title}</p>
                        </div>
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition flex items-center justify-center">
                          <Settings2 size={18} className="text-white opacity-0 group-hover:opacity-100 transition" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
