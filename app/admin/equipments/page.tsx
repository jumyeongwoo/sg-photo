"use client";
import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { getRoleBadge } from '@/lib/utils';
import { Package, Plus, Pencil, Trash2, X, Search, Image as ImageIcon, Save, GraduationCap, RefreshCw } from 'lucide-react';

const STATUS_OPTIONS = [
  { label: '추가 기자재 대여 가능', color: 'bg-green-500/10 text-green-400 border-green-500/20' },
  { label: '외부 반출 대여 가능',   color: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  { label: '제한적 대여 가능',      color: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  { label: '대여 불가능',           color: 'bg-red-500/10 text-red-400 border-red-500/20' },
];

const sortByOptionOrder = (arr: string[]) =>
  [...arr].sort((a, b) => {
    const ai = STATUS_OPTIONS.findIndex(o => o.label === a);
    const bi = STATUS_OPTIONS.findIndex(o => o.label === b);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  });

const parseStatuses = (s: string | null) =>
  s ? sortByOptionOrder(s.split(',').map(x => x.trim()).filter(Boolean)) : [];
const joinStatuses = (arr: string[]) => sortByOptionOrder(arr).join(',');

const StatusBadges = ({ status }: { status: string | null }) => {
  const list = parseStatuses(status);
  if (!list.length) return <span className="text-xs text-neutral-500">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {list.map(s => {
        const opt = STATUS_OPTIONS.find(o => o.label === s);
        return <span key={s} className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${opt?.color ?? 'bg-zinc-800 text-gray-400 border-zinc-700'}`}>{s}</span>;
      })}
    </div>
  );
};

const EMPTY_FORM = { name: '', category: '', image_url: '', total_count: '', statuses: [] as string[] };

export default function AdminEquipments() {
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [equipments, setEquipments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [modal, setModal] = useState<{ open: boolean; mode: 'add' | 'edit'; item?: any }>({ open: false, mode: 'add' });
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { window.location.href = '/'; return; }
      supabase.from('users').select('*').eq('email', session.user.email).single().then(({ data }) => {
        if (!data || (data.role !== '조교' && data.role !== '근로학생')) { window.location.href = '/'; return; }
        setUserInfo({
          prefix: data.class_name ? `[${data.grade}학년/${data.class_name}반] ` : `[${data.grade}] `,
          name: data.name || '사용자',
          studentId: ` (${data.student_id || ''})`,
          role: data.role || '조교',
        });
        setIsAuthLoading(false);
      });
    });
  }, []);

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

  const fetchEquipments = async () => {
    setLoading(true);
    const { data } = await supabase.from('equipments').select('*').order('id', { ascending: true });
    setEquipments(data || []);
    setLoading(false);
  };

  useEffect(() => { if (!isAuthLoading) fetchEquipments(); }, [isAuthLoading]);
  useEffect(() => { setCurrentPage(1); }, [searchQuery]);

  useEffect(() => {
    if (modal.open) setTimeout(() => nameRef.current?.focus(), 80);
  }, [modal.open]);

  const openAdd = () => { setForm(EMPTY_FORM); setError(''); setModal({ open: true, mode: 'add' }); };
  const openEdit = (item: any) => {
    setForm({
      name: item.name || '',
      category: item.category || '',
      image_url: item.image_url || '',
      total_count: item.total_count != null ? String(item.total_count) : '',
      statuses: parseStatuses(item.status),
    });
    setError('');
    setModal({ open: true, mode: 'edit', item });
  };
  const closeModal = () => setModal({ open: false, mode: 'add' });

  const toggleStatus = (label: string) => {
    setForm(f => ({
      ...f,
      statuses: f.statuses.includes(label) ? f.statuses.filter(s => s !== label) : [...f.statuses, label],
    }));
  };

  const handleSave = async () => {
    if (!form.name.trim()) { setError('기자재명은 필수입니다.'); return; }
    setSaving(true);
    setError('');
    const payload: any = {
      name: form.name.trim(),
      category: form.category.trim() || null,
      image_url: form.image_url.trim() || null,
      total_count: form.total_count !== '' ? parseInt(form.total_count) : null,
      status: form.statuses.length ? joinStatuses(form.statuses) : null,
    };
    let err;
    if (modal.mode === 'add') {
      ({ error: err } = await supabase.from('equipments').insert([payload]));
    } else {
      ({ error: err } = await supabase.from('equipments').update(payload).eq('id', modal.item.id));
    }
    if (err) { setError(err.message); setSaving(false); return; }
    await fetchEquipments();
    setSaving(false);
    closeModal();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await supabase.from('equipments').delete().eq('id', deleteTarget.id);
    setDeleteTarget(null);
    await fetchEquipments();
  };

  const handleResetAllStatuses = async () => {
    if (!window.confirm('모든 기자재의 대여 상태를 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.')) return;
    await supabase.from('equipments').update({ status: null }).gt('id', 0);
    await fetchEquipments();
  };

  const filtered = equipments.filter(e =>
    e.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.category?.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginated = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 min-h-screen font-sans">

      {/* 추가/수정 모달 */}
      {modal.open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={closeModal}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-md p-6 shadow-2xl flex flex-col gap-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-neutral-100">{modal.mode === 'add' ? '기자재 추가' : '기자재 수정'}</h3>
              <button onClick={closeModal} className="w-8 h-8 flex items-center justify-center rounded-full bg-neutral-800 text-neutral-400 hover:text-white transition"><X size={16} /></button>
            </div>
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">기자재명 <span className="text-red-400">*</span></label>
                <input ref={nameRef} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="예: 소니 A7C II"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-sm text-neutral-100 outline-none focus:border-amber-500 transition placeholder:text-neutral-600" />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">카테고리</label>
                <input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  placeholder="예: 카메라, 조명, 렌즈"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-sm text-neutral-100 outline-none focus:border-amber-500 transition placeholder:text-neutral-600" />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">보유 수량</label>
                <input type="number" min={0} value={form.total_count} onChange={e => setForm(f => ({ ...f, total_count: e.target.value }))}
                  placeholder="0"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-sm text-neutral-100 outline-none focus:border-amber-500 transition placeholder:text-neutral-600" />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">이미지 URL</label>
                <input value={form.image_url} onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))}
                  placeholder="https://..."
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-sm text-neutral-100 outline-none focus:border-amber-500 transition placeholder:text-neutral-600" />
                {form.image_url && (
                  <div className="mt-2 w-16 h-16 bg-neutral-950 border border-neutral-700 rounded-lg flex items-center justify-center overflow-hidden">
                    <img src={form.image_url} alt="" className="w-full h-full object-contain p-1" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2">대여 상태 <span className="text-neutral-500 font-normal">(중복 선택 가능)</span></label>
                <div className="flex flex-col gap-2">
                  {STATUS_OPTIONS.map(opt => (
                    <button key={opt.label} type="button" onClick={() => toggleStatus(opt.label)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition text-sm font-medium
                        ${form.statuses.includes(opt.label) ? `${opt.color} border-current` : 'bg-neutral-800/50 border-neutral-700 text-neutral-400 hover:border-neutral-600'}`}>
                      <span className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 ${form.statuses.includes(opt.label) ? 'border-current bg-current/20' : 'border-neutral-600'}`}>
                        {form.statuses.includes(opt.label) && <span className="w-2 h-2 rounded-sm bg-current" />}
                      </span>
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
            <div className="flex gap-3 pt-1 border-t border-neutral-800">
              <button onClick={closeModal} className="flex-1 py-2.5 rounded-xl bg-neutral-800 text-neutral-300 text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={handleSave} disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 text-neutral-950 text-sm font-bold hover:bg-amber-400 transition disabled:opacity-60 flex items-center justify-center gap-2">
                <Save size={15} />{saving ? '저장 중...' : '저장'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 삭제 확인 모달 */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setDeleteTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100">기자재 삭제</h3>
            <p className="text-sm text-neutral-300"><span className="font-bold text-white">{deleteTarget.name}</span>을(를) 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.</p>
            <div className="flex gap-3 pt-1 border-t border-neutral-800">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 py-2.5 rounded-xl bg-neutral-800 text-neutral-300 text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={handleDelete} className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2">
                <Trash2 size={15} /> 삭제
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 헤더 */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Package className="w-5 h-5 text-amber-500" /> 기자재 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">기자재 목록과 대여 상태를 관리하세요.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">
              {userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
            </span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">로그아웃</button>
        </div>
      </header>

      {/* 검색 + 버튼 */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="text" placeholder="기자재명 또는 카테고리 검색..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-neutral-900 border border-neutral-800 text-sm text-neutral-100 rounded-xl pl-9 pr-4 py-2.5 outline-none focus:border-amber-500 transition placeholder:text-neutral-600" />
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <button onClick={handleResetAllStatuses}
            className="flex items-center gap-2 px-4 py-2.5 bg-neutral-800 border border-neutral-700 text-neutral-300 text-sm font-bold rounded-xl hover:bg-neutral-700 transition shrink-0 justify-center">
            <RefreshCw size={14} /> 상태 초기화
          </button>
          <button onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 text-neutral-950 text-sm font-bold rounded-xl hover:bg-amber-400 transition shrink-0 flex-1 sm:flex-none justify-center">
            <Plus size={16} /> 기자재 추가
          </button>
        </div>
      </div>

      {/* 목록 */}
      {loading ? (
        <div className="py-20 text-center text-neutral-500 text-sm">불러오는 중입니다...</div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center text-neutral-500 text-sm bg-neutral-900 border border-neutral-800 rounded-2xl">기자재가 없습니다.</div>
      ) : (
        <>
          {/* 모바일 카드 */}
          <div className="md:hidden flex flex-col gap-3">
            {paginated.map(item => (
              <div key={item.id} className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 flex gap-3">
                <div className="w-16 h-16 bg-neutral-950 border border-neutral-800 rounded-xl flex items-center justify-center shrink-0">
                  {item.image_url ? <img src={item.image_url} alt={item.name} className="w-full h-full object-contain p-1" /> : <ImageIcon className="w-6 h-6 text-neutral-600 opacity-50" />}
                </div>
                <div className="flex flex-col flex-1 min-w-0 gap-1.5">
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-neutral-100 text-sm truncate">{item.name}</p>
                      <p className="text-xs text-neutral-500 mt-0.5">{item.category || '—'} · 보유 {item.total_count ?? '—'}</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => openEdit(item)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-neutral-800 text-neutral-400 hover:text-amber-400 hover:bg-amber-500/10 transition"><Pencil size={13} /></button>
                      <button onClick={() => setDeleteTarget(item)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-neutral-800 text-neutral-400 hover:text-red-400 hover:bg-red-500/10 transition"><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <StatusBadges status={item.status} />
                </div>
              </div>
            ))}
          </div>

          {/* 데스크탑 테이블 */}
          <div className="hidden md:block bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-800 bg-neutral-800/50 text-xs text-neutral-400">
                  <th className="p-4 w-24 text-center">이미지</th>
                  <th className="p-4">기자재명</th>
                  <th className="p-4 w-28 text-center">카테고리</th>
                  <th className="p-4 w-20 text-center">보유</th>
                  <th className="p-4 w-80">대여 상태</th>
                  <th className="p-4 w-24 text-center">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {paginated.map(item => (
                  <tr key={item.id} className="hover:bg-neutral-800/30 transition">
                    <td className="p-4 text-center">
                      <div className="w-16 h-16 bg-neutral-950 border border-neutral-800 rounded-xl flex items-center justify-center mx-auto p-1">
                        {item.image_url ? <img src={item.image_url} alt={item.name} className="w-full h-full object-contain" /> : <ImageIcon className="w-6 h-6 text-neutral-600 opacity-50" />}
                      </div>
                    </td>
                    <td className="p-4">
                      <p className="font-semibold text-neutral-100">{item.name}</p>
                    </td>
                    <td className="p-4 text-center text-neutral-400">{item.category || '—'}</td>
                    <td className="p-4 text-center font-bold text-neutral-300">{item.total_count ?? '—'}</td>
                    <td className="p-4"><StatusBadges status={item.status} /></td>
                    <td className="p-4">
                      <div className="flex justify-center gap-1.5">
                        <button onClick={() => openEdit(item)} className="w-8 h-8 flex items-center justify-center rounded-lg bg-neutral-800 text-neutral-400 hover:text-amber-400 hover:bg-amber-500/10 transition" title="수정"><Pencil size={14} /></button>
                        <button onClick={() => setDeleteTarget(item)} className="w-8 h-8 flex items-center justify-center rounded-lg bg-neutral-800 text-neutral-400 hover:text-red-400 hover:bg-red-500/10 transition" title="삭제"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="p-3 border-t border-neutral-800 flex justify-between items-center text-xs text-neutral-500">
              <span>총 {filtered.length}개</span>
              {totalPages > 1 && (
                <div className="flex items-center gap-3">
                  <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                    className="px-3 py-1.5 rounded-lg bg-neutral-800 border border-neutral-700 text-xs disabled:opacity-40 hover:bg-neutral-700 transition">이전</button>
                  <span className="font-bold text-neutral-300">{currentPage} / {totalPages}</span>
                  <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                    className="px-3 py-1.5 rounded-lg bg-neutral-800 border border-neutral-700 text-xs disabled:opacity-40 hover:bg-neutral-700 transition">다음</button>
                </div>
              )}
            </div>
          </div>

          {/* 모바일 페이지네이션 */}
          {totalPages > 1 && (
            <div className="md:hidden flex justify-center items-center gap-3 mt-4">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-sm disabled:opacity-40 hover:bg-neutral-800 transition">이전</button>
              <span className="text-sm font-bold text-neutral-300">{currentPage} / {totalPages}</span>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-sm disabled:opacity-40 hover:bg-neutral-800 transition">다음</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
