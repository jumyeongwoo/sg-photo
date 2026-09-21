"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import { ShieldCheck, Plus, Trash2, X, GraduationCap, Settings2, CalendarClock, Copy } from 'lucide-react';

const MAJOR_ADVANCED_MARKER = '(전공심화)';
const renderDocName = (name: string) => {
  if (!name.includes(MAJOR_ADVANCED_MARKER)) return name;
  const parts = name.split(MAJOR_ADVANCED_MARKER);
  const out: React.ReactNode[] = [];
  parts.forEach((part, i) => {
    if (part) out.push(part);
    if (i < parts.length - 1) out.push(<span key={i} className="text-red-500">{MAJOR_ADVANCED_MARKER}</span>);
  });
  return out;
};

const TYPE_COLORS: Record<string, string> = {
  '학기': 'bg-indigo-400/10 text-indigo-300 border-indigo-400/30',
  '학년도': 'bg-purple-500/10 text-purple-300 border-purple-500/30',
  '계절학기': 'bg-amber-500/10 text-amber-300 border-amber-500/30',
};
const typeColor = (t: string) => TYPE_COLORS[t] || 'bg-neutral-800 text-neutral-400 border-neutral-700';

const TERM_OPTIONS = [
  { code: 'year', label: '학년도' },
  { code: '1', label: '1학기' },
  { code: 'summer', label: 'S학기(여름)' },
  { code: '2', label: '2학기' },
  { code: 'winter', label: 'W학기(겨울)' },
];
const TERM_RANK: Record<string, number> = { year: 0, '1': 1, summer: 2, '2': 3, winter: 4 };
const TERM_TYPE: Record<string, string> = { year: '학년도', '1': '학기', summer: '계절학기', '2': '학기', winter: '계절학기' };
const termLabel = (year: string | number, term: string) => {
  switch (term) {
    case 'year': return `${year}학년도`;
    case '1': return `${year}-1학기`;
    case '2': return `${year}-2학기`;
    case 'summer': return `${year}-S학기`;
    case 'winter': return `${year}-W학기`;
    default: return `${year}`;
  }
};

export default function AdminAudit() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [periods, setPeriods] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [checklist, setChecklist] = useState<any[]>([]);
  const [docPeriods, setDocPeriods] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [periodsManageModal, setPeriodsManageModal] = useState(false);
  const [addPeriodModal, setAddPeriodModal] = useState(false);
  const [newPeriodYear, setNewPeriodYear] = useState('');
  const [newPeriodTerm, setNewPeriodTerm] = useState('1');

  const [addDocModal, setAddDocModal] = useState(false);
  const [newDocCategory, setNewDocCategory] = useState('');
  const [newDocName, setNewDocName] = useState('');
  const [newDocPeriodIds, setNewDocPeriodIds] = useState<Set<number>>(new Set());

  const [manageDocTarget, setManageDocTarget] = useState<any>(null);
  const [manageDocName, setManageDocName] = useState('');
  const [manageDocPeriodIds, setManageDocPeriodIds] = useState<Set<number>>(new Set());
  const [savingDocPeriods, setSavingDocPeriods] = useState(false);

  const [duplicateDocSource, setDuplicateDocSource] = useState<any>(null);
  const [duplicateDocName, setDuplicateDocName] = useState('');
  const [duplicateDocPeriodIds, setDuplicateDocPeriodIds] = useState<Set<number>>(new Set());

  const [deletePeriodTarget, setDeletePeriodTarget] = useState<any>(null);
  const [deleteDocTarget, setDeleteDocTarget] = useState<any>(null);
  const [uncheckTarget, setUncheckTarget] = useState<{ periodId: number; docId: number; periodLabel: string; docName: string } | null>(null);

  const fetchAll = async () => {
    const [perRes, docRes, checkRes, dpRes] = await Promise.all([
      supabase.from('audit_periods').select('*').order('sort_order', { ascending: true }),
      supabase.from('audit_documents').select('*').order('sort_order', { ascending: true }),
      supabase.from('audit_checklist').select('*'),
      supabase.from('audit_document_periods').select('*'),
    ]);
    setPeriods(perRes.data || []);
    setDocuments(docRes.data || []);
    setChecklist(checkRes.data || []);
    setDocPeriods(dpRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    const channel = supabase.channel('admin_audit_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_checklist' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_periods' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_documents' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_document_periods' }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const checkedMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const c of checklist) m.set(`${c.period_id}_${c.document_id}`, c.checked);
    return m;
  }, [checklist]);

  const isChecked = (periodId: number, docId: number) => checkedMap.get(`${periodId}_${docId}`) || false;

  const toggleCheck = async (periodId: number, docId: number) => {
    const next = !isChecked(periodId, docId);
    setChecklist(prev => {
      const idx = prev.findIndex(c => c.period_id === periodId && c.document_id === docId);
      if (idx >= 0) { const copy = [...prev]; copy[idx] = { ...copy[idx], checked: next }; return copy; }
      return [...prev, { period_id: periodId, document_id: docId, checked: next }];
    });
    await supabase.from('audit_checklist').upsert(
      { period_id: periodId, document_id: docId, checked: next, checked_at: next ? new Date().toISOString() : null, updated_by: userInfo?.name || null },
      { onConflict: 'period_id,document_id' }
    );
  };

  const handlePillClick = (period: any, doc: any) => {
    if (isChecked(period.id, doc.id)) {
      setUncheckTarget({ periodId: period.id, docId: doc.id, periodLabel: period.label, docName: doc.name });
    } else {
      toggleCheck(period.id, doc.id);
    }
  };

  const handleConfirmUncheck = async () => {
    if (!uncheckTarget) return;
    await toggleCheck(uncheckTarget.periodId, uncheckTarget.docId);
    setUncheckTarget(null);
  };

  const docPeriodSet = useMemo(() => new Set(docPeriods.map(dp => `${dp.document_id}_${dp.period_id}`)), [docPeriods]);
  const periodsForDoc = (docId: number) => periods.filter(p => docPeriodSet.has(`${docId}_${p.id}`));
  const docsForPeriod = (periodId: number) => documents.filter(d => docPeriodSet.has(`${d.id}_${periodId}`));

  const stats = useMemo(() => {
    let totalCount = 0, checkedCount = 0;
    const perPeriod = periods.map(p => {
      const applicable = docsForPeriod(p.id);
      const total = applicable.length;
      const checked = applicable.filter(d => isChecked(p.id, d.id)).length;
      totalCount += total; checkedCount += checked;
      return { ...p, total, checked, percent: total === 0 ? 0 : Math.round((checked / total) * 100) };
    });
    const progressPercent = totalCount === 0 ? 0 : Math.round((checkedCount / totalCount) * 100);
    return { totalCount, checkedCount, progressPercent, perPeriod };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periods, documents, checklist, docPeriods]);

  const groupedDocuments = useMemo(() => {
    const groups: { category: string; items: any[] }[] = [];
    for (const d of documents) {
      let g = groups.find(g => g.category === d.category);
      if (!g) { g = { category: d.category, items: [] }; groups.push(g); }
      g.items.push(d);
    }
    for (const g of groups) g.items.sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
    return groups;
  }, [documents]);

  const existingCategories = useMemo(() => [...new Set(documents.map(d => d.category))], [documents]);

  const previewPeriodLabel = newPeriodYear.trim() ? termLabel(newPeriodYear.trim(), newPeriodTerm) : '';

  const handleAddPeriod = async () => {
    const year = parseInt(newPeriodYear.trim(), 10);
    if (!year || newPeriodYear.trim().length !== 4) return;
    const label = termLabel(year, newPeriodTerm);
    const type = TERM_TYPE[newPeriodTerm];
    const sortOrder = year * 10 + TERM_RANK[newPeriodTerm];
    await supabase.from('audit_periods').insert([{ label, type, year, term: newPeriodTerm, sort_order: sortOrder }]);
    setNewPeriodYear(''); setNewPeriodTerm('1');
    setAddPeriodModal(false);
    fetchAll();
  };

  const handleDeletePeriod = async () => {
    if (!deletePeriodTarget) return;
    await supabase.from('audit_periods').delete().eq('id', deletePeriodTarget.id);
    setDeletePeriodTarget(null);
    fetchAll();
  };

  const toggleNewDocPeriod = (id: number) => setNewDocPeriodIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const handleAddDocument = async () => {
    if (!newDocCategory.trim() || !newDocName.trim()) return;
    const maxOrder = documents.length ? Math.max(...documents.map(d => d.sort_order)) : 0;
    const { data } = await supabase.from('audit_documents').insert([{ category: newDocCategory.trim(), name: newDocName.trim(), sort_order: maxOrder + 10 }]).select().single();
    if (data && newDocPeriodIds.size > 0) {
      await supabase.from('audit_document_periods').insert([...newDocPeriodIds].map(pid => ({ document_id: data.id, period_id: pid })));
    }
    setNewDocCategory(''); setNewDocName(''); setNewDocPeriodIds(new Set());
    setAddDocModal(false);
    fetchAll();
  };

  const openManageDoc = (doc: any) => {
    setManageDocTarget(doc);
    setManageDocName(doc.name);
    setManageDocPeriodIds(new Set(docPeriods.filter(dp => dp.document_id === doc.id).map(dp => dp.period_id)));
  };

  const toggleManageDocPeriod = (id: number) => setManageDocPeriodIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const handleSaveDoc = async () => {
    if (!manageDocTarget || !manageDocName.trim()) return;
    setSavingDocPeriods(true);
    const docId = manageDocTarget.id;
    const current = new Set(docPeriods.filter(dp => dp.document_id === docId).map(dp => dp.period_id));
    const toAdd = [...manageDocPeriodIds].filter(id => !current.has(id));
    const toRemove = [...current].filter(id => !manageDocPeriodIds.has(id));
    await Promise.all([
      manageDocName.trim() !== manageDocTarget.name ? supabase.from('audit_documents').update({ name: manageDocName.trim() }).eq('id', docId) : Promise.resolve(null),
      toAdd.length ? supabase.from('audit_document_periods').insert(toAdd.map(pid => ({ document_id: docId, period_id: pid }))) : Promise.resolve(null),
      ...toRemove.map(pid => supabase.from('audit_document_periods').delete().eq('document_id', docId).eq('period_id', pid)),
    ]);
    setSavingDocPeriods(false);
    setManageDocTarget(null);
    fetchAll();
  };

  const openDuplicateDoc = () => {
    if (!manageDocTarget) return;
    setDuplicateDocSource(manageDocTarget);
    setDuplicateDocName(`${manageDocTarget.name} 사본`);
    setDuplicateDocPeriodIds(new Set(manageDocPeriodIds));
    setManageDocTarget(null);
  };

  const handleDuplicateDocument = async () => {
    if (!duplicateDocSource || !duplicateDocName.trim()) return;
    const maxOrder = documents.length ? Math.max(...documents.map(d => d.sort_order)) : 0;
    const { data } = await supabase.from('audit_documents').insert([{ category: duplicateDocSource.category, name: duplicateDocName.trim(), sort_order: maxOrder + 10 }]).select().single();
    if (data && duplicateDocPeriodIds.size > 0) {
      await supabase.from('audit_document_periods').insert([...duplicateDocPeriodIds].map(pid => ({ document_id: data.id, period_id: pid })));
    }
    setDuplicateDocSource(null); setDuplicateDocName(''); setDuplicateDocPeriodIds(new Set());
    fetchAll();
  };

  const handleDeleteDocument = async () => {
    if (!deleteDocTarget) return;
    await supabase.from('audit_documents').delete().eq('id', deleteDocTarget.id);
    setDeleteDocTarget(null);
    fetchAll();
  };

  if (isAuthLoading) return null;

  const TermChips = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <div className="flex flex-wrap gap-2">
      {TERM_OPTIONS.map(t => (
        <button key={t.code} type="button" onClick={() => onChange(t.code)} className={`px-3 py-1.5 text-xs font-bold rounded-md border transition ${value === t.code ? typeColor(TERM_TYPE[t.code]) : 'bg-neutral-950 text-neutral-500 border-neutral-700 hover:border-neutral-500'}`}>{t.label}</button>
      ))}
    </div>
  );

  const PeriodMultiSelect = ({ selected, onToggle }: { selected: Set<number>; onToggle: (id: number) => void }) => (
    periods.length === 0 ? (
      <p className="text-xs text-neutral-600">등록된 기간이 없습니다. 먼저 기간을 추가해주세요.</p>
    ) : (
      <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-0.5">
        {periods.map(p => {
          const isSel = selected.has(p.id);
          return (
            <button key={p.id} type="button" onClick={() => onToggle(p.id)} className={`px-2.5 py-1.5 rounded-md border text-xs font-bold transition ${isSel ? typeColor(p.type) : 'bg-neutral-950 text-neutral-500 border-neutral-700 hover:border-neutral-500'}`}>
              {p.label}
            </button>
          );
        })}
      </div>
    )
  );

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans selection:bg-indigo-400/30">

      {/* 기간 관리 모달 */}
      {periodsManageModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setPeriodsManageModal(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-lg p-6 shadow-2xl flex flex-col gap-4 max-h-[80vh]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><CalendarClock className="text-indigo-400 w-4 h-4" /> 기간 관리</h3>
              <button onClick={() => setAddPeriodModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-md hover:bg-emerald-500 transition shrink-0">
                <Plus size={13} /> 기간 추가
              </button>
            </div>
            <div className="overflow-y-auto flex flex-col gap-2">
              {periods.length === 0 ? (
                <p className="text-xs text-neutral-600">등록된 기간이 없습니다.</p>
              ) : periods.map(p => (
                <div key={p.id} className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md border text-xs font-bold ${typeColor(p.type)}`}>
                  <span>{p.label}</span>
                  <button onClick={() => setDeletePeriodTarget(p)} aria-label={`${p.label} 삭제`} title="기간 삭제" className="opacity-70 hover:opacity-100 transition"><X size={13} /></button>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2 border-t border-neutral-800 shrink-0">
              <button onClick={() => setPeriodsManageModal(false)} className="px-4 py-2 text-sm font-bold text-neutral-400 hover:text-white transition">닫기</button>
            </div>
          </div>
        </div>
      )}

      {/* 기간 추가 모달 */}
      {addPeriodModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setAddPeriodModal(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><Plus className="text-emerald-500 w-4 h-4" /> 기간 추가</h3>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">연도</label>
              <input autoFocus type="text" inputMode="numeric" maxLength={4} value={newPeriodYear} onChange={e => setNewPeriodYear(e.target.value.replace(/[^0-9]/g, ''))} placeholder="예: 2027" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-emerald-500 transition" onKeyDown={e => { if (e.key === 'Enter') handleAddPeriod(); }} />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">구분</label>
              <TermChips value={newPeriodTerm} onChange={setNewPeriodTerm} />
            </div>
            {previewPeriodLabel && (
              <p className="text-xs text-neutral-500">미리보기: <span className="font-bold text-neutral-300">{previewPeriodLabel}</span></p>
            )}
            <div className="flex justify-end gap-2 pt-1 border-t border-neutral-800">
              <button onClick={() => setAddPeriodModal(false)} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleAddPeriod} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97]">추가</button>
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
              <input type="text" value={newDocName} onChange={e => setNewDocName(e.target.value)} placeholder="예: 6-16. 재수강신청서" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-emerald-500 transition" onKeyDown={e => { if (e.key === 'Enter') handleAddDocument(); }} />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">적용 기간 <span className="text-neutral-500 font-normal">(나중에 서류명을 눌러 수정 가능)</span></label>
              <PeriodMultiSelect selected={newDocPeriodIds} onToggle={toggleNewDocPeriod} />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-neutral-800">
              <button onClick={() => setAddDocModal(false)} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleAddDocument} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97]">추가</button>
            </div>
          </div>
        </div>
      )}

      {/* 서류 관리 모달 (이름/적용 기간 변경 / 복사 / 삭제) */}
      {manageDocTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setManageDocTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><Settings2 className="text-indigo-400 w-4 h-4" /> 서류 관리</h3>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">서류명</label>
              <input type="text" value={manageDocName} onChange={e => setManageDocName(e.target.value)} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-indigo-400 transition" />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">적용 기간</label>
              <PeriodMultiSelect selected={manageDocPeriodIds} onToggle={toggleManageDocPeriod} />
            </div>
            <div className="flex justify-between items-center gap-2 pt-3 border-t border-neutral-800">
              <div className="flex gap-1">
                <button onClick={() => { setManageDocTarget(null); setDeleteDocTarget(manageDocTarget); }} className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-500/10 rounded-md transition"><Trash2 size={13} /> 삭제</button>
                <button onClick={openDuplicateDoc} className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-neutral-400 hover:bg-neutral-800 rounded-md transition"><Copy size={13} /> 복사</button>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setManageDocTarget(null)} className="px-4 py-2 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
                <button onClick={handleSaveDoc} disabled={savingDocPeriods || !manageDocName.trim()} className="px-4 py-2 bg-indigo-400 text-neutral-950 text-sm font-bold rounded-md hover:bg-indigo-300 transition disabled:opacity-50 active:scale-[0.97]">저장</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 서류 복사 모달 */}
      {duplicateDocSource && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setDuplicateDocSource(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100 flex items-center gap-2"><Copy className="text-indigo-400 w-4 h-4" /> 서류 복사</h3>
            <p className="text-xs text-neutral-500 break-keep">같은 분류·적용 기간으로 새 서류를 만듭니다. 서류명은 바꿔서 저장할 수 있습니다.</p>
            <div>
              <label className="block text-xs font-bold text-neutral-400 mb-1.5">서류명</label>
              <input autoFocus type="text" value={duplicateDocName} onChange={e => setDuplicateDocName(e.target.value)} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-emerald-500 transition" onKeyDown={e => { if (e.key === 'Enter') handleDuplicateDocument(); }} />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-neutral-800">
              <button onClick={() => setDuplicateDocSource(null)} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleDuplicateDocument} disabled={!duplicateDocName.trim()} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-md hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/20 active:scale-[0.97] disabled:opacity-50">복사</button>
            </div>
          </div>
        </div>
      )}

      {/* 체크 해제 확인 모달 */}
      {uncheckTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setUncheckTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100">체크 해제</h3>
            <p className="text-sm text-neutral-300 break-keep"><span className="font-bold text-white">{uncheckTarget.docName}</span>의 <span className="font-bold text-white">{uncheckTarget.periodLabel}</span> 체크를 해제하시겠습니까?</p>
            <div className="flex gap-3 pt-1 border-t border-neutral-800">
              <button onClick={() => setUncheckTarget(null)} className="flex-1 py-2.5 rounded-lg bg-neutral-800 text-neutral-300 text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={handleConfirmUncheck} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition active:scale-[0.97]">해제</button>
            </div>
          </div>
        </div>
      )}

      {/* 기간 삭제 확인 모달 */}
      {deletePeriodTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setDeletePeriodTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100">기간 삭제</h3>
            <p className="text-sm text-neutral-300 break-keep"><span className="font-bold text-white">{deletePeriodTarget.label}</span>을(를) 삭제하시겠습니까? 해당 기간의 모든 체크 기록이 함께 삭제되며 되돌릴 수 없습니다.</p>
            <div className="flex gap-3 pt-1 border-t border-neutral-800">
              <button onClick={() => setDeletePeriodTarget(null)} className="flex-1 py-2.5 rounded-lg bg-neutral-800 text-neutral-300 text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={handleDeletePeriod} className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-500 transition flex items-center justify-center gap-2 active:scale-[0.97]"><Trash2 size={15} /> 삭제</button>
            </div>
          </div>
        </div>
      )}

      {/* 서류 삭제 확인 모달 */}
      {deleteDocTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setDeleteDocTarget(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-neutral-100">서류 삭제</h3>
            <p className="text-sm text-neutral-300 break-keep"><span className="font-bold text-white">{renderDocName(deleteDocTarget.name)}</span>을(를) 삭제하시겠습니까? 모든 기간의 체크 기록이 함께 삭제되며 되돌릴 수 없습니다.</p>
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
          <p className="text-xs md:text-sm text-neutral-400 mt-1">기간별 감사 필요 서류 준비 현황을 체크리스트로 관리합니다.</p>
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
        {stats.perPeriod.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
            {stats.perPeriod.map(p => (
              <div key={p.id} className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                <span className="font-bold text-neutral-300">{p.label}</span>
                <span className="text-neutral-500">{p.checked}/{p.total}건 ({p.percent}%)</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 기간 관리 / 서류 추가 */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <button onClick={() => setPeriodsManageModal(true)} className="flex items-center gap-1.5 px-3 py-2 bg-neutral-900 border border-neutral-800 text-neutral-300 text-xs font-bold rounded-md hover:border-neutral-600 transition">
          <CalendarClock size={14} className="text-indigo-400" /> 기간 관리 <span className="text-neutral-500 font-normal">({periods.length}개 등록됨)</span>
        </button>
        <button onClick={() => setAddDocModal(true)} className="flex items-center gap-2 px-4 py-2 bg-indigo-400 text-neutral-950 text-sm font-bold rounded-md hover:bg-indigo-300 transition shrink-0">
          <Plus size={16} /> 서류 추가
        </button>
      </div>

      {/* 서류 목록 */}
      {loading ? (
        <div className="py-20 text-center text-neutral-500 text-sm">불러오는 중입니다...</div>
      ) : documents.length === 0 ? (
        <div className="py-20 text-center text-neutral-500 text-sm bg-neutral-900 border border-neutral-800 rounded-xl">
          등록된 서류가 없습니다. 위 버튼으로 추가해주세요.
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {groupedDocuments.map(group => (
            <div key={group.category}>
              <p className="text-[11px] font-bold text-indigo-300 mb-2 pl-1">{group.category}</p>
              <div className="flex flex-col gap-2">
                {group.items.map(doc => {
                  const relevantPeriods = periodsForDoc(doc.id);
                  return (
                    <div key={doc.id} className="bg-neutral-900 border border-neutral-800 rounded-lg p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <button onClick={() => openManageDoc(doc)} className="flex-1 min-w-0 flex items-center gap-2 text-left group">
                          <span className="text-sm font-medium text-neutral-200 group-hover:text-white transition break-keep">{renderDocName(doc.name)}</span>
                          <Settings2 size={13} className="shrink-0 text-neutral-600 group-hover:text-indigo-300 transition" />
                        </button>
                      </div>
                      {relevantPeriods.length === 0 ? (
                        <p className="text-xs text-neutral-600">적용된 기간이 없습니다. 서류명을 눌러 기간을 선택해주세요.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {relevantPeriods.map(p => {
                            const checked = isChecked(p.id, doc.id);
                            return (
                              <button key={p.id} onClick={() => handlePillClick(p, doc)} className={`px-2.5 py-1.5 rounded-md border text-xs font-bold transition active:scale-[0.96] ${checked ? 'bg-emerald-500 border-emerald-400 text-white' : 'bg-neutral-950 border-neutral-700 text-neutral-400 hover:border-neutral-500'}`}>
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
