"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import { Images, Plus, Trash2, X, GraduationCap, Settings2, CalendarDays, Upload, Play } from 'lucide-react';

const MAX_FILE_SIZE_MB = 100;

export default function AdminPortfolio() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [years, setYears] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [yearsManageModal, setYearsManageModal] = useState(false);
  const [addYearModal, setAddYearModal] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState('');
  const [deleteYearTarget, setDeleteYearTarget] = useState<any>(null);
  const [deletingYear, setDeletingYear] = useState(false);

  const [addItemModal, setAddItemModal] = useState(false);
  const [newItem, setNewItem] = useState({ year_id: '', title: '', description: '', author_name: '' });
  const [newItemFile, setNewItemFile] = useState<File | null>(null);
  const [addingItem, setAddingItem] = useState(false);
  const [addItemError, setAddItemError] = useState('');

  const [manageItemTarget, setManageItemTarget] = useState<any>(null);
  const [manageItemForm, setManageItemForm] = useState({ year_id: '', title: '', description: '', author_name: '' });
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

  const uploadFile = async (file: File) => {
    const mediaType = file.type.startsWith('video') ? 'video' : 'image';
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
    setNewItem({ year_id: yearId ? String(yearId) : (years[0] ? String(years[0].id) : ''), title: '', description: '', author_name: '' });
    setNewItemFile(null);
    setAddItemError('');
    setAddItemModal(true);
  };

  const handleAddItem = async () => {
    setAddItemError('');
    if (!newItem.year_id || !newItem.title.trim() || !newItemFile) { setAddItemError('연도, 제목, 파일은 필수입니다.'); return; }
    if (newItemFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setAddItemError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }
    setAddingItem(true);
    try {
      const uploaded = await uploadFile(newItemFile);
      const maxOrder = items.length ? Math.max(...items.map(i => i.sort_order)) : 0;
      await supabase.from('portfolio_items').insert([{
        year_id: Number(newItem.year_id),
        title: newItem.title.trim(),
        description: newItem.description.trim() || null,
        author_name: newItem.author_name.trim() || null,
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
    setManageItemForm({ year_id: String(item.year_id), title: item.title, description: item.description || '', author_name: item.author_name || '' });
    setManageItemFile(null);
    setManageItemError('');
  };

  const handleSaveItem = async () => {
    if (!manageItemTarget) return;
    setManageItemError('');
    if (!manageItemForm.year_id || !manageItemForm.title.trim()) { setManageItemError('연도와 제목은 필수입니다.'); return; }
    if (manageItemFile && manageItemFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setManageItemError(`파일 용량은 ${MAX_FILE_SIZE_MB}MB를 넘을 수 없습니다.`); return; }
    setSavingItem(true);
    try {
      let mediaFields: any = {};
      let oldPath: string | null = null;
      if (manageItemFile) {
        mediaFields = await uploadFile(manageItemFile);
        oldPath = manageItemTarget.storage_path;
      }
      await supabase.from('portfolio_items').update({
        year_id: Number(manageItemForm.year_id),
        title: manageItemForm.title.trim(),
        description: manageItemForm.description.trim() || null,
        author_name: manageItemForm.author_name.trim() || null,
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

  if (isAuthLoading) return null;

  const YearSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <select value={value} onChange={e => onChange(e.target.value)} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400">
      <option value="">연도를 선택하세요</option>
      {years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}
    </select>
  );

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans">

      {/* 연도 관리 모달 */}
      {yearsManageModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setYearsManageModal(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-lg p-6 shadow-2xl flex flex-col gap-4 max-h-[80vh]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><CalendarDays className="text-indigo-400 w-4 h-4" /> 연도 관리</h3>
              <button onClick={() => setAddYearModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-md hover:bg-emerald-500 transition shrink-0">
                <Plus size={13} /> 연도 추가
              </button>
            </div>
            <div className="overflow-y-auto flex flex-col gap-2">
              {years.length === 0 ? (
                <p className="text-xs text-neutral-600">등록된 연도가 없습니다.</p>
              ) : years.map(y => (
                <div key={y.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-neutral-800 bg-neutral-950 text-sm font-bold text-neutral-200">
                  <span>{y.label}</span>
                  <button onClick={() => setDeleteYearTarget(y)} aria-label={`${y.label} 삭제`} title="연도 삭제" className="text-neutral-500 hover:text-red-400 transition"><X size={14} /></button>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2 border-t border-neutral-800 shrink-0">
              <button onClick={() => setYearsManageModal(false)} className="px-4 py-2 text-sm font-bold text-neutral-400 hover:text-white transition">닫기</button>
            </div>
          </div>
        </div>
      )}

      {/* 연도 추가 모달 */}
      {addYearModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setAddYearModal(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 연도 추가</h3>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">연도명</label>
              <input autoFocus type="text" value={newYearLabel} onChange={e => setNewYearLabel(e.target.value)} placeholder="예: 2026" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-emerald-500 transition" onKeyDown={e => { if (e.key === 'Enter') handleAddYear(); }} />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-neutral-800">
              <button onClick={() => setAddYearModal(false)} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleAddYear} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97]">추가</button>
            </div>
          </div>
        </div>
      )}

      {/* 연도 삭제 확인 모달 */}
      {deleteYearTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setDeleteYearTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100">연도 삭제</h3>
            <p className="text-sm text-neutral-300 break-keep"><span className="font-bold text-white">{deleteYearTarget.label}</span>을(를) 삭제하시겠습니까? 이 연도에 등록된 모든 작품이 함께 삭제되며 되돌릴 수 없습니다.</p>
            <div className="flex gap-3 pt-1 border-t border-neutral-800">
              <button onClick={() => setDeleteYearTarget(null)} className="flex-1 py-2.5 rounded-lg bg-neutral-800 text-neutral-300 text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={handleDeleteYear} disabled={deletingYear} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2 active:scale-[0.97] disabled:opacity-50"><Trash2 size={15} /> {deletingYear ? '삭제 중...' : '삭제'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 작품 추가 모달 */}
      {addItemModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setAddItemModal(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto custom-scrollbar" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 작품 추가</h3>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">연도</label>
              <YearSelect value={newItem.year_id} onChange={v => setNewItem({ ...newItem, year_id: v })} />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">제목</label>
              <input type="text" value={newItem.title} onChange={e => setNewItem({ ...newItem, title: e.target.value })} placeholder="작품 제목" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">작가 / 참여자 <span className="text-neutral-500 font-normal">(선택)</span></label>
              <input type="text" value={newItem.author_name} onChange={e => setNewItem({ ...newItem, author_name: e.target.value })} placeholder="예: 홍길동" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">설명 <span className="text-neutral-500 font-normal">(선택)</span></label>
              <textarea value={newItem.description} onChange={e => setNewItem({ ...newItem, description: e.target.value })} placeholder="작품 설명" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400 h-20 resize-none custom-scrollbar" />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">이미지 / 영상 파일 <span className="text-neutral-500 font-normal">(최대 {MAX_FILE_SIZE_MB}MB)</span></label>
              <label className="flex items-center gap-2 w-full bg-neutral-950 border border-dashed border-neutral-700 rounded-md p-3 text-sm text-neutral-400 cursor-pointer hover:border-indigo-400 transition">
                <Upload size={15} className="shrink-0" />
                <span className="truncate">{newItemFile ? newItemFile.name : '파일 선택'}</span>
                <input type="file" accept="image/*,video/*" className="hidden" onChange={e => setNewItemFile(e.target.files?.[0] || null)} />
              </label>
            </div>
            {addItemError && <p className="text-xs text-red-400 break-keep">{addItemError}</p>}
            <div className="flex justify-end gap-2 pt-1 border-t border-neutral-800">
              <button onClick={() => setAddItemModal(false)} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleAddItem} disabled={addingItem} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97] disabled:opacity-50">{addingItem ? '업로드 중...' : '추가'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 작품 관리 모달 */}
      {manageItemTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setManageItemTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto custom-scrollbar" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><Settings2 className="text-indigo-400 w-4 h-4" /> 작품 관리</h3>
            {manageItemTarget.media_type === 'video' ? (
              <video src={manageItemTarget.media_url} muted controls className="w-full rounded-md border border-neutral-800 max-h-48" />
            ) : (
              <img src={manageItemTarget.media_url} alt={manageItemTarget.title} className="w-full rounded-md border border-neutral-800 max-h-48 object-cover" />
            )}
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">연도</label>
              <YearSelect value={manageItemForm.year_id} onChange={v => setManageItemForm({ ...manageItemForm, year_id: v })} />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">제목</label>
              <input type="text" value={manageItemForm.title} onChange={e => setManageItemForm({ ...manageItemForm, title: e.target.value })} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">작가 / 참여자</label>
              <input type="text" value={manageItemForm.author_name} onChange={e => setManageItemForm({ ...manageItemForm, author_name: e.target.value })} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">설명</label>
              <textarea value={manageItemForm.description} onChange={e => setManageItemForm({ ...manageItemForm, description: e.target.value })} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400 h-20 resize-none custom-scrollbar" />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">파일 교체 <span className="text-neutral-500 font-normal">(선택, 최대 {MAX_FILE_SIZE_MB}MB)</span></label>
              <label className="flex items-center gap-2 w-full bg-neutral-950 border border-dashed border-neutral-700 rounded-md p-3 text-sm text-neutral-400 cursor-pointer hover:border-indigo-400 transition">
                <Upload size={15} className="shrink-0" />
                <span className="truncate">{manageItemFile ? manageItemFile.name : '기존 파일 유지'}</span>
                <input type="file" accept="image/*,video/*" className="hidden" onChange={e => setManageItemFile(e.target.files?.[0] || null)} />
              </label>
            </div>
            {manageItemError && <p className="text-xs text-red-400 break-keep">{manageItemError}</p>}
            <div className="flex justify-between items-center gap-2 pt-3 border-t border-neutral-800">
              <button onClick={() => { const t = manageItemTarget; setManageItemTarget(null); setDeleteItemTarget(t); }} className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-500/10 rounded-md transition"><Trash2 size={13} /> 삭제</button>
              <div className="flex gap-2">
                <button onClick={() => setManageItemTarget(null)} className="px-4 py-2 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
                <button onClick={handleSaveItem} disabled={savingItem} className="px-4 py-2 bg-indigo-400 text-neutral-950 text-sm font-bold rounded-md hover:bg-indigo-300 transition disabled:opacity-50 active:scale-[0.97]">{savingItem ? '저장 중...' : '저장'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 작품 삭제 확인 모달 */}
      {deleteItemTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setDeleteItemTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100">작품 삭제</h3>
            <p className="text-sm text-neutral-300 break-keep"><span className="font-bold text-white">{deleteItemTarget.title}</span>을(를) 삭제하시겠습니까? 되돌릴 수 없습니다.</p>
            <div className="flex gap-3 pt-1 border-t border-neutral-800">
              <button onClick={() => setDeleteItemTarget(null)} className="flex-1 py-2.5 rounded-lg bg-neutral-800 text-neutral-300 text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={handleDeleteItem} disabled={deletingItem} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2 active:scale-[0.97] disabled:opacity-50"><Trash2 size={15} /> {deletingItem ? '삭제 중...' : '삭제'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 헤더 */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Images className="w-5 h-5 text-indigo-400" /> 포트폴리오 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학과 포트폴리오 사이트(/portfolio)에 전시되는 작품을 연도별로 관리합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">
              {userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
            </span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>

      {/* 연도 관리 / 작품 추가 */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
        <button onClick={() => setYearsManageModal(true)} className="flex items-center gap-1.5 px-3 py-2 bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs font-bold rounded-md hover:border-neutral-600 transition">
          <CalendarDays size={14} className="text-indigo-400" /> 연도 관리 <span className="text-neutral-500 font-normal">({years.length}개 등록됨)</span>
        </button>
        <button onClick={() => openAddItem()} disabled={years.length === 0} className="flex items-center gap-2 px-4 py-2 bg-indigo-400 text-neutral-950 text-sm font-bold rounded-md hover:bg-indigo-300 transition shrink-0 disabled:opacity-40">
          <Plus size={16} /> 작품 추가
        </button>
      </div>

      {loading ? (
        <div className="py-20 text-center text-neutral-500 text-sm">불러오는 중입니다...</div>
      ) : years.length === 0 ? (
        <div className="py-20 text-center text-neutral-500 text-sm bg-neutral-900 border border-neutral-800 rounded-xl">
          등록된 연도가 없습니다. 먼저 &quot;연도 관리&quot;에서 연도를 추가해주세요.
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {groupedItems.map(({ year, items: yearItems }) => (
            <div key={year.id}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-neutral-200 flex items-center gap-2">{year.label} <span className="text-xs font-normal text-neutral-500">({yearItems.length}개)</span></h3>
                <button onClick={() => openAddItem(year.id)} className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-md transition"><Plus size={12} /> 이 연도에 추가</button>
              </div>
              {yearItems.length === 0 ? (
                <div className="py-10 text-center text-neutral-600 text-xs bg-neutral-900 border border-dashed border-neutral-800 rounded-lg">등록된 작품이 없습니다.</div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {yearItems.map(item => (
                    <button key={item.id} onClick={() => openManageItem(item)} className="group relative aspect-square rounded-lg overflow-hidden bg-neutral-900 border border-neutral-800 hover:border-indigo-400/50 transition text-left">
                      {item.media_type === 'video' ? (
                        <video src={item.media_url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                      ) : (
                        <img src={item.media_url} alt={item.title} loading="lazy" className="w-full h-full object-cover" />
                      )}
                      {item.media_type === 'video' && (
                        <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"><Play size={11} className="text-white fill-white ml-0.5" /></div>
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
  );
}
