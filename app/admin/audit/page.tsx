"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import { ShieldCheck, Plus, Trash2, X, GraduationCap, Check } from 'lucide-react';

export default function AdminAudit() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [semesters, setSemesters] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [checklist, setChecklist] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [addSemesterModal, setAddSemesterModal] = useState(false);
  const [newSemesterLabel, setNewSemesterLabel] = useState('');
  const [addDocModal, setAddDocModal] = useState(false);
  const [newDocCategory, setNewDocCategory] = useState('');
  const [newDocName, setNewDocName] = useState('');

  const [deleteSemesterTarget, setDeleteSemesterTarget] = useState<any>(null);
  const [deleteDocTarget, setDeleteDocTarget] = useState<any>(null);

  const fetchAll = async () => {
    const [semRes, docRes, checkRes] = await Promise.all([
      supabase.from('audit_semesters').select('*').order('sort_order', { ascending: true }),
      supabase.from('audit_documents').select('*').order('sort_order', { ascending: true }),
      supabase.from('audit_checklist').select('*'),
    ]);
    setSemesters(semRes.data || []);
    setDocuments(docRes.data || []);
    setChecklist(checkRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    const channel = supabase.channel('admin_audit_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_checklist' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_semesters' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_documents' }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const checkedMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const c of checklist) m.set(`${c.semester_id}_${c.document_id}`, c.checked);
    return m;
  }, [checklist]);

  const isChecked = (semId: number, docId: number) => checkedMap.get(`${semId}_${docId}`) || false;

  const toggleCheck = async (semId: number, docId: number) => {
    const next = !isChecked(semId, docId);
    setChecklist(prev => {
      const idx = prev.findIndex(c => c.semester_id === semId && c.document_id === docId);
      if (idx >= 0) { const copy = [...prev]; copy[idx] = { ...copy[idx], checked: next }; return copy; }
      return [...prev, { semester_id: semId, document_id: docId, checked: next }];
    });
    await supabase.from('audit_checklist').upsert(
      { semester_id: semId, document_id: docId, checked: next, checked_at: next ? new Date().toISOString() : null, updated_by: userInfo?.name || null },
      { onConflict: 'semester_id,document_id' }
    );
  };

  const stats = useMemo(() => {
    const totalCount = semesters.length * documents.length;
    const checkedCount = checklist.filter(c => c.checked).length;
    const progressPercent = totalCount === 0 ? 0 : Math.round((checkedCount / totalCount) * 100);
    const perSemester = semesters.map(s => {
      const total = documents.length;
      const checked = checklist.filter(c => c.semester_id === s.id && c.checked).length;
      return { ...s, total, checked, percent: total === 0 ? 0 : Math.round((checked / total) * 100) };
    });
    return { totalCount, checkedCount, progressPercent, perSemester };
  }, [semesters, documents, checklist]);

  const groupedDocuments = useMemo(() => {
    const groups: { category: string; items: any[] }[] = [];
    for (const d of documents) {
      let g = groups.find(g => g.category === d.category);
      if (!g) { g = { category: d.category, items: [] }; groups.push(g); }
      g.items.push(d);
    }
    return groups;
  }, [documents]);

  const existingCategories = useMemo(() => [...new Set(documents.map(d => d.category))], [documents]);

  const handleAddSemester = async () => {
    if (!newSemesterLabel.trim()) return;
    const maxOrder = semesters.length ? Math.max(...semesters.map(s => s.sort_order)) : 0;
    await supabase.from('audit_semesters').insert([{ label: newSemesterLabel.trim(), sort_order: maxOrder + 10 }]);
    setNewSemesterLabel('');
    setAddSemesterModal(false);
  };

  const handleDeleteSemester = async () => {
    if (!deleteSemesterTarget) return;
    await supabase.from('audit_semesters').delete().eq('id', deleteSemesterTarget.id);
    setDeleteSemesterTarget(null);
  };

  const handleAddDocument = async () => {
    if (!newDocCategory.trim() || !newDocName.trim()) return;
    const maxOrder = documents.length ? Math.max(...documents.map(d => d.sort_order)) : 0;
    await supabase.from('audit_documents').insert([{ category: newDocCategory.trim(), name: newDocName.trim(), sort_order: maxOrder + 10 }]);
    setNewDocCategory(''); setNewDocName('');
    setAddDocModal(false);
  };

  const handleDeleteDocument = async () => {
    if (!deleteDocTarget) return;
    await supabase.from('audit_documents').delete().eq('id', deleteDocTarget.id);
    setDeleteDocTarget(null);
  };

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans selection:bg-indigo-400/30">

      {/* 학기 추가 모달 */}
      {addSemesterModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setAddSemesterModal(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 학기 추가</h3>
            <input autoFocus type="text" value={newSemesterLabel} onChange={e => setNewSemesterLabel(e.target.value)} placeholder="예: 2027-1학기" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-emerald-500 transition" onKeyDown={e => { if (e.key === 'Enter') handleAddSemester(); }} />
            <div className="flex justify-end gap-2 pt-1 border-t border-neutral-800">
              <button onClick={() => setAddSemesterModal(false)} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleAddSemester} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97]">추가</button>
            </div>
          </div>
        </div>
      )}

      {/* 서류 추가 모달 */}
      {addDocModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setAddDocModal(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 서류 추가</h3>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">분류</label>
              <input list="audit-categories" type="text" value={newDocCategory} onChange={e => setNewDocCategory(e.target.value)} placeholder="예: 수업, 성적" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-emerald-500 transition" />
              <datalist id="audit-categories">
                {existingCategories.map(c => <option key={c} value={c} />)}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">서류명</label>
              <input autoFocus type="text" value={newDocName} onChange={e => setNewDocName(e.target.value)} placeholder="예: 6-16. 재수강신청서" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-emerald-500 transition" onKeyDown={e => { if (e.key === 'Enter') handleAddDocument(); }} />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-neutral-800">
              <button onClick={() => setAddDocModal(false)} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleAddDocument} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97]">추가</button>
            </div>
          </div>
        </div>
      )}

      {/* 학기 삭제 확인 모달 */}
      {deleteSemesterTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setDeleteSemesterTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100">학기 삭제</h3>
            <p className="text-sm text-neutral-300 break-keep"><span className="font-bold text-white">{deleteSemesterTarget.label}</span>을(를) 삭제하시겠습니까? 해당 학기의 모든 체크 기록이 함께 삭제되며 되돌릴 수 없습니다.</p>
            <div className="flex gap-3 pt-1 border-t border-neutral-800">
              <button onClick={() => setDeleteSemesterTarget(null)} className="flex-1 py-2.5 rounded-lg bg-neutral-800 text-neutral-300 text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={handleDeleteSemester} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2 active:scale-[0.97]"><Trash2 size={15} /> 삭제</button>
            </div>
          </div>
        </div>
      )}

      {/* 서류 삭제 확인 모달 */}
      {deleteDocTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setDeleteDocTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100">서류 삭제</h3>
            <p className="text-sm text-neutral-300 break-keep"><span className="font-bold text-white">{deleteDocTarget.name}</span>을(를) 삭제하시겠습니까? 모든 학기의 체크 기록이 함께 삭제되며 되돌릴 수 없습니다.</p>
            <div className="flex gap-3 pt-1 border-t border-neutral-800">
              <button onClick={() => setDeleteDocTarget(null)} className="flex-1 py-2.5 rounded-lg bg-neutral-800 text-neutral-300 text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={handleDeleteDocument} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2 active:scale-[0.97]"><Trash2 size={15} /> 삭제</button>
            </div>
          </div>
        </div>
      )}

      {/* 헤더 */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-400" /> 감사 준비 현황
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학기별 감사 필요 서류 준비 현황을 체크리스트로 관리합니다.</p>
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

      {/* 진행 상태 */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 mb-6 shadow-sm">
        <div className="flex justify-between items-end mb-2.5">
          <span className="text-sm font-bold text-neutral-300">전체 준비 진행 상태</span>
          <span className="text-sm font-bold text-indigo-400">
            {stats.checkedCount} <span className="text-neutral-500 font-medium">/ {stats.totalCount}건</span> <span className="text-neutral-400 font-normal ml-1">({stats.progressPercent}%)</span>
          </span>
        </div>
        <div className="w-full bg-neutral-950 border border-neutral-800 rounded-full h-3 overflow-hidden">
          <div className="bg-indigo-500 h-3 transition-all duration-500 ease-out" style={{ width: `${stats.progressPercent}%` }} />
        </div>
        {stats.perSemester.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
            {stats.perSemester.map(s => (
              <div key={s.id} className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                <span className="font-bold text-neutral-300">{s.label}</span>
                <span className="text-neutral-500">{s.checked}/{s.total}건 ({s.percent}%)</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 학기/서류 추가 버튼 */}
      <div className="flex flex-wrap gap-2 mb-5">
        <button onClick={() => setAddSemesterModal(true)} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shrink-0">
          <Plus size={16} /> 학기 추가
        </button>
        <button onClick={() => setAddDocModal(true)} className="flex items-center gap-2 px-4 py-2 bg-indigo-400 text-neutral-950 text-sm font-bold rounded-md hover:bg-indigo-300 transition shrink-0">
          <Plus size={16} /> 서류 추가
        </button>
      </div>

      {/* 체크리스트 표 */}
      {loading ? (
        <div className="py-20 text-center text-neutral-500 text-sm">불러오는 중입니다...</div>
      ) : documents.length === 0 || semesters.length === 0 ? (
        <div className="py-20 text-center text-neutral-500 text-sm bg-neutral-900 border border-neutral-800 rounded-xl">
          {documents.length === 0 ? '등록된 서류가 없습니다.' : '등록된 학기가 없습니다.'} 위 버튼으로 추가해주세요.
        </div>
      ) : (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-sm min-w-max">
              <thead>
                <tr className="border-b border-neutral-800 bg-neutral-800/50 text-xs text-neutral-400">
                  <th className="p-3 pl-4 sticky left-0 bg-neutral-800/95 backdrop-blur-sm z-10 min-w-[260px]">서류명</th>
                  {semesters.map(s => (
                    <th key={s.id} className="p-3 text-center min-w-[110px]">
                      <div className="flex items-center justify-center gap-1.5">
                        <span>{s.label}</span>
                        <button onClick={() => setDeleteSemesterTarget(s)} aria-label={`${s.label} 삭제`} title="학기 삭제" className="text-neutral-600 hover:text-red-400 transition"><X size={13} /></button>
                      </div>
                    </th>
                  ))}
                  <th className="p-3 w-16 text-center">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {groupedDocuments.map(group => (
                  <React.Fragment key={group.category}>
                    <tr className="bg-neutral-950/60">
                      <td colSpan={semesters.length + 2} className="p-2.5 pl-4 sticky left-0 bg-neutral-950/95 backdrop-blur-sm text-[11px] font-bold text-indigo-300 z-10">
                        {group.category}
                      </td>
                    </tr>
                    {group.items.map((doc, idx) => (
                      <tr key={doc.id} className={`hover:bg-neutral-800/30 transition ${idx % 2 === 1 ? 'bg-neutral-950/20' : ''}`}>
                        <td className="p-3 pl-4 sticky left-0 bg-neutral-900/95 backdrop-blur-sm text-neutral-200 font-medium">{doc.name}</td>
                        {semesters.map(s => {
                          const checked = isChecked(s.id, doc.id);
                          return (
                            <td key={s.id} className="p-3 text-center">
                              <button onClick={() => toggleCheck(s.id, doc.id)} aria-label={`${doc.name} - ${s.label} 체크`} className={`w-6 h-6 rounded-md border flex items-center justify-center mx-auto transition active:scale-[0.9] ${checked ? 'bg-emerald-500 border-emerald-400 text-white' : 'bg-neutral-950 border-neutral-700 text-transparent hover:border-neutral-500'}`}>
                                <Check size={14} strokeWidth={3} />
                              </button>
                            </td>
                          );
                        })}
                        <td className="p-3 text-center">
                          <button onClick={() => setDeleteDocTarget(doc)} aria-label={`${doc.name} 삭제`} title="서류 삭제" className="w-7 h-7 flex items-center justify-center rounded-md bg-neutral-800 text-neutral-400 hover:text-red-400 hover:bg-red-500/10 transition mx-auto"><Trash2 size={13} /></button>
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
