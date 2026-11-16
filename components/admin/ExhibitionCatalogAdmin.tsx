"use client";
import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  type CatalogItemView, fetchCatalog, formatBytes, formatMtime, isCatalogUrlStale, nowMs, refetchAndDownload,
} from '@/components/ExhibitionCatalogTab';
import {
  BookOpen, Plus, Save, Trash2, Eye, EyeOff, RefreshCw, FolderOpen, AlertTriangle, CheckCircle, Download, ChevronDown, ChevronUp, ArrowUp, ArrowDown,
} from 'lucide-react';

type Student = { student_id: string; name: string };
type Participant = { student_id: string; category: string | null; team_id: string | null };
type Draft = { title: string; description: string; folder_path: string };

type Props = {
  students: Student[];
  participants: Participant[];
  notify: (message: string) => void;
  confirm: (message: string, onConfirm: () => void | Promise<void>) => void;
};

// "photography > 2026 졸업 전시 > 폴더"처럼 File Station에 보이는 대로 적어도 /a/b/c 경로로 맞춘다.
const normalizeFolderPath = (input: string) => {
  const parts = input.split(/[>/\\]/).map(p => p.trim()).filter(Boolean);
  return parts.length ? `/${parts.join('/')}` : '';
};
const EMPTY_DRAFT: Draft = { title: '', description: '', folder_path: '' };
const PATH_PLACEHOLDER = 'photography > 2026 졸업 전시 > 개인 도록 레이아웃 (가제본)';

export default function ExhibitionCatalogAdmin({ students, participants, notify, confirm }: Props) {
  const [items, setItems] = useState<CatalogItemView[] | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [newItem, setNewItem] = useState<Draft>(EMPTY_DRAFT);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openDetail, setOpenDetail] = useState<Record<number, boolean>>({});

  useEffect(() => {
    let alive = true;
    fetchCatalog(true)
      .then(list => { if (alive) { setItems(list); setError(''); setFetchedAt(nowMs()); } })
      .catch(err => { if (alive) setError(err instanceof Error ? err.message : '도록 정보를 불러오지 못했습니다.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [reloadKey]);

  const reload = () => { setLoading(true); setReloadKey(k => k + 1); };

  const draftOf = (item: CatalogItemView): Draft => drafts[item.id] || { title: item.title, description: item.description || '', folder_path: item.folder_path || '' };
  const setDraft = (item: CatalogItemView, patch: Partial<Draft>) => setDrafts(prev => ({ ...prev, [item.id]: { ...draftOf(item), ...patch } }));
  const isDirty = (item: CatalogItemView) => {
    const d = drafts[item.id];
    return !!d && (d.title !== item.title || d.description !== (item.description || '') || d.folder_path !== (item.folder_path || ''));
  };

  const saveItem = async (item: CatalogItemView) => {
    const d = draftOf(item);
    const folder = normalizeFolderPath(d.folder_path);
    if (!d.title.trim() || !folder) { notify('제목과 NAS 폴더 경로를 모두 입력해주세요.'); return; }
    setBusy(true);
    const { error: e } = await supabase.from('exhibition_catalog_items').update({ title: d.title.trim(), description: d.description.trim() || null, folder_path: folder, updated_at: new Date().toISOString() }).eq('id', item.id);
    setBusy(false);
    if (e) { notify(`저장에 실패했습니다.\n${e.message}`); return; }
    setDrafts(prev => { const next = { ...prev }; delete next[item.id]; return next; });
    reload();
  };

  const addItem = async () => {
    const folder = normalizeFolderPath(newItem.folder_path);
    if (!newItem.title.trim() || !folder) { notify('제목과 NAS 폴더 경로를 모두 입력해주세요.'); return; }
    setBusy(true);
    const nextOrder = Math.max(0, ...(items || []).map(i => i.sort_order)) + 1;
    const { error: e } = await supabase.from('exhibition_catalog_items').insert({ title: newItem.title.trim(), description: newItem.description.trim() || null, folder_path: folder, sort_order: nextOrder, is_visible: false });
    setBusy(false);
    if (e) { notify(`추가에 실패했습니다.\n${e.message}`); return; }
    setNewItem(EMPTY_DRAFT);
    setShowAdd(false);
    notify('항목을 추가했습니다. 파일 매칭을 확인한 뒤 공개로 바꿔주세요.');
    reload();
  };

  const toggleVisible = async (item: CatalogItemView) => {
    const { error: e } = await supabase.from('exhibition_catalog_items').update({ is_visible: !item.is_visible, updated_at: new Date().toISOString() }).eq('id', item.id);
    if (e) { notify(`변경에 실패했습니다.\n${e.message}`); return; }
    reload();
  };

  const deleteItem = (item: CatalogItemView) => confirm(`"${item.title}" 항목을 삭제할까요?\nNAS의 파일은 지워지지 않고, 학생 화면에서만 사라집니다.`, async () => {
    const { error: e } = await supabase.from('exhibition_catalog_items').delete().eq('id', item.id);
    if (e) { notify(`삭제에 실패했습니다.\n${e.message}`); return; }
    reload();
  });

  const move = async (index: number, dir: -1 | 1) => {
    if (!items) return;
    const a = items[index]; const b = items[index + dir];
    if (!a || !b) return;
    // sort_order가 같을 수 있으니 순서대로 다시 매긴 뒤 두 항목만 바꿈
    const order = items.map(i => i.id);
    [order[index], order[index + dir]] = [order[index + dir], order[index]];
    setBusy(true);
    const results = await Promise.all(order.map((id, i) => supabase.from('exhibition_catalog_items').update({ sort_order: i + 1 }).eq('id', id)));
    setBusy(false);
    const failed = results.find(r => r.error);
    if (failed?.error) notify(`순서 변경에 실패했습니다.\n${failed.error.message}`);
    reload();
  };

  const handleDownload = (e: React.MouseEvent, itemId: number, fileName: string) => {
    if (!isCatalogUrlStale(fetchedAt)) return;
    e.preventDefault();
    refetchAndDownload(itemId, fileName, true)
      .then(({ list }) => { setItems(list); setFetchedAt(nowMs()); })
      .catch(err => notify(err instanceof Error ? err.message : '다운로드 주소를 갱신하지 못했습니다.'));
  };

  // 파일이 있어야 하는 학생: 분야가 설정된 참여 학생이 있으면 그 학생들, 없으면 3학년 전체
  const expected = useMemo(() => {
    const withCategory = new Set(participants.filter(p => p.category).map(p => p.student_id));
    return withCategory.size > 0 ? students.filter(s => withCategory.has(s.student_id)) : students;
  }, [students, participants]);
  const nameOf = useMemo(() => new Map(students.map(s => [s.student_id, s.name])), [students]);

  const analyze = (item: CatalogItemView) => {
    const filesOf = new Map<string, string[]>();
    item.files.forEach(f => (f.owners || []).forEach(o => filesOf.set(o.student_id, [...(filesOf.get(o.student_id) || []), f.name])));
    const unmatched = item.files.filter(f => !(f.owners || []).length);
    const missing = expected.filter(s => !filesOf.has(s.student_id));
    const nameOnly = item.files.filter(f => (f.byNameOnly || []).length > 0);
    // 영상 팀: 팀원 모두가 같은 파일을 받게 되는지 확인
    const teams = new Map<string, string[]>();
    participants.forEach(p => { if (p.team_id) teams.set(p.team_id, [...(teams.get(p.team_id) || []), p.student_id]); });
    const teamIssues: string[] = [];
    teams.forEach(members => {
      if (members.length < 2) return;
      const lists = members.map(m => filesOf.get(m) || []);
      const common = lists[0].filter(f => lists.every(l => l.includes(f)));
      if (common.length === 0) teamIssues.push(members.map(m => `${nameOf.get(m) || m}${(filesOf.get(m) || []).length ? '' : '(파일 없음)'}`).join(', '));
    });
    return { unmatched, missing, nameOnly, teamIssues, matchedStudents: filesOf.size };
  };

  const inputClass = 'w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2.5 text-sm text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-indigo-500';

  return (
    <div className="max-w-5xl space-y-4">
      <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-1">
          <h3 className="text-base font-bold text-neutral-200 flex items-center gap-2"><BookOpen className="w-5 h-5 text-indigo-400" /> 도록 작업 관리</h3>
          <div className="flex items-center gap-2">
            <button onClick={reload} disabled={loading} className="text-xs font-bold text-neutral-400 hover:text-neutral-200 disabled:opacity-50 flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-800 hover:border-neutral-700 transition"><RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> NAS 다시 읽기</button>
            <button onClick={() => setShowAdd(v => !v)} className="text-xs font-bold text-white bg-indigo-500 hover:bg-indigo-400 flex items-center gap-1.5 px-3 py-2 rounded-lg transition"><Plus className="w-3.5 h-3.5" /> 항목 추가</button>
          </div>
        </div>
        <p className="text-[11px] text-neutral-500 break-keep">NAS 폴더 안의 파일 중 파일명에 본인 학번 또는 이름이 들어간 것만 그 학생에게 보입니다. 경로는 File Station에 보이는 대로 <span className="text-neutral-300">photography &gt; 폴더 &gt; 폴더</span> 또는 <span className="text-neutral-300">/photography/폴더/폴더</span> 형태로 적으면 됩니다.</p>

        {showAdd && (
          <div className="mt-4 p-4 bg-neutral-950 border border-indigo-500/40 rounded-xl space-y-3">
            <div>
              <label className="text-xs font-bold text-neutral-400 mb-1.5 block">제목</label>
              <input value={newItem.title} onChange={e => setNewItem(p => ({ ...p, title: e.target.value }))} placeholder="예: 최종 도록 레이아웃" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-bold text-neutral-400 mb-1.5 block">NAS 폴더 경로</label>
              <input value={newItem.folder_path} onChange={e => setNewItem(p => ({ ...p, folder_path: e.target.value }))} placeholder={PATH_PLACEHOLDER} className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-bold text-neutral-400 mb-1.5 block">안내 문구 (선택)</label>
              <textarea value={newItem.description} onChange={e => setNewItem(p => ({ ...p, description: e.target.value }))} rows={2} placeholder="학생 화면의 제목 아래에 보이는 설명" className={`${inputClass} resize-y`} />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => { setShowAdd(false); setNewItem(EMPTY_DRAFT); }} className="px-4 py-2 text-sm font-bold text-neutral-400 hover:text-neutral-200 transition">취소</button>
              <button onClick={addItem} disabled={busy} className="px-4 py-2 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white text-sm font-bold rounded-lg transition">추가 (비공개로 생성)</button>
            </div>
          </div>
        )}
      </section>

      {error && <div className="flex items-start gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300 break-keep"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {error}</div>}

      {items === null ? (
        !error && <div className="p-12 text-center text-sm text-neutral-500">NAS에서 파일 목록을 읽는 중입니다...</div>
      ) : items.length === 0 ? (
        <div className="p-12 text-center text-sm text-neutral-500 bg-neutral-900 border border-dashed border-neutral-800 rounded-xl">등록된 도록 항목이 없습니다. &quot;항목 추가&quot;로 만들어주세요.</div>
      ) : items.map((item, index) => {
        const d = draftOf(item);
        const a = analyze(item);
        const hasIssue = !!item.error || a.unmatched.length > 0 || a.missing.length > 0 || a.teamIssues.length > 0;
        const open = openDetail[item.id] ?? false;
        return (
          <section key={item.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`shrink-0 text-[11px] font-bold px-2 py-1 rounded border ${item.is_visible ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-neutral-800 text-neutral-400 border-neutral-700'}`}>{item.is_visible ? '학생에게 공개 중' : '비공개'}</span>
                <span className="text-sm font-bold text-neutral-200 truncate">{item.title}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label="위로" className="p-1.5 text-neutral-500 hover:text-neutral-200 disabled:opacity-30 rounded transition"><ArrowUp className="w-4 h-4" /></button>
                <button onClick={() => move(index, 1)} disabled={busy || index === items.length - 1} aria-label="아래로" className="p-1.5 text-neutral-500 hover:text-neutral-200 disabled:opacity-30 rounded transition"><ArrowDown className="w-4 h-4" /></button>
                <button onClick={() => toggleVisible(item)} className={`ml-1 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${item.is_visible ? 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700' : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'}`}>{item.is_visible ? <><EyeOff className="w-3.5 h-3.5" /> 비공개로</> : <><Eye className="w-3.5 h-3.5" /> 공개하기</>}</button>
                <button onClick={() => deleteItem(item)} aria-label="삭제" className="p-1.5 text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded transition"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-neutral-400 mb-1.5 block">제목</label>
                <input value={d.title} onChange={e => setDraft(item, { title: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="text-xs font-bold text-neutral-400 mb-1.5 flex items-center gap-1"><FolderOpen className="w-3.5 h-3.5" /> NAS 폴더 경로</label>
                <input value={d.folder_path} onChange={e => setDraft(item, { folder_path: e.target.value })} placeholder={PATH_PLACEHOLDER} className={inputClass} />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs font-bold text-neutral-400 mb-1.5 block">안내 문구 (선택)</label>
                <textarea value={d.description} onChange={e => setDraft(item, { description: e.target.value })} rows={2} className={`${inputClass} resize-y`} />
              </div>
            </div>
            {isDirty(item) && (
              <div className="flex items-center justify-end gap-2 mt-3">
                <span className="text-[11px] text-amber-400 mr-auto">저장하지 않은 변경이 있습니다.</span>
                <button onClick={() => setDrafts(prev => { const next = { ...prev }; delete next[item.id]; return next; })} className="px-3 py-2 text-sm font-bold text-neutral-400 hover:text-neutral-200 transition">되돌리기</button>
                <button onClick={() => saveItem(item)} disabled={busy} className="px-4 py-2 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white text-sm font-bold rounded-lg transition flex items-center gap-2"><Save className="w-4 h-4" /> 저장</button>
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-neutral-800">
              {item.error ? (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300 break-all"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {item.error}</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`flex items-center gap-1.5 font-bold ${hasIssue ? 'text-amber-400' : 'text-emerald-400'}`}>{hasIssue ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}{hasIssue ? '확인이 필요한 항목이 있습니다' : '모든 파일과 학생이 매칭되었습니다'}</span>
                    <span className="px-2 py-1 rounded bg-neutral-950 border border-neutral-800 text-neutral-300">파일 {item.files.length}개</span>
                    <span className="px-2 py-1 rounded bg-neutral-950 border border-neutral-800 text-neutral-300">매칭된 학생 {a.matchedStudents}명</span>
                    {a.unmatched.length > 0 && <span className="px-2 py-1 rounded bg-red-500/10 border border-red-500/30 text-red-300">주인 없는 파일 {a.unmatched.length}개</span>}
                    {a.missing.length > 0 && <span className="px-2 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">파일 없는 학생 {a.missing.length}명</span>}
                    {a.teamIssues.length > 0 && <span className="px-2 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">팀 확인 {a.teamIssues.length}건</span>}
                    {a.nameOnly.length > 0 && <span className="px-2 py-1 rounded bg-neutral-950 border border-neutral-800 text-neutral-400">이름으로만 매칭 {a.nameOnly.length}개</span>}
                    <button onClick={() => setOpenDetail(prev => ({ ...prev, [item.id]: !open }))} className="ml-auto flex items-center gap-1 font-bold text-neutral-400 hover:text-neutral-200 transition">{open ? <>접기 <ChevronUp className="w-4 h-4" /></> : <>파일 목록 보기 <ChevronDown className="w-4 h-4" /></>}</button>
                  </div>

                  {a.missing.length > 0 && <p className="text-xs text-amber-300/90 mt-3 break-keep"><span className="font-bold">파일 없는 학생:</span> {a.missing.map(s => s.name).join(', ')}</p>}
                  {a.teamIssues.length > 0 && <p className="text-xs text-amber-300/90 mt-2 break-keep"><span className="font-bold">같은 파일을 받지 못하는 팀:</span> {a.teamIssues.join(' / ')}</p>}
                  {a.unmatched.length > 0 && <p className="text-xs text-red-300/90 mt-2 break-all"><span className="font-bold">주인 없는 파일:</span> {a.unmatched.map(f => f.name.normalize('NFC')).join(', ')}</p>}

                  {open && (
                    <div className="mt-4 border border-neutral-800 rounded-lg divide-y divide-neutral-800 max-h-[28rem] overflow-y-auto custom-scrollbar">
                      {item.files.length === 0 ? <div className="p-6 text-center text-sm text-neutral-500">폴더에 파일이 없습니다.</div> : item.files.map(f => (
                        <div key={f.name} className="flex flex-col sm:flex-row sm:items-center gap-2 px-3 py-2.5 bg-neutral-950">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-neutral-200 break-all">{f.name.normalize('NFC')}</p>
                            <p className="text-[11px] text-neutral-600">{[formatBytes(f.size), formatMtime(f.mtime)].filter(Boolean).join(' · ')}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                            {(f.owners || []).length === 0 ? <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-red-500/10 text-red-300 border border-red-500/30">주인 없음</span> : (f.owners || []).map(o => (
                              <span key={o.student_id} title={(f.byNameOnly || []).includes(o.student_id) ? '파일명에 학번이 없어 이름으로 매칭됨' : '학번으로 매칭됨'} className={`text-[11px] font-bold px-2 py-0.5 rounded border ${(f.byNameOnly || []).includes(o.student_id) ? 'bg-amber-500/10 text-amber-300 border-amber-500/30' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'}`}>{o.name} {o.student_id}{(f.byNameOnly || []).includes(o.student_id) ? ' · 이름' : ''}</span>
                            ))}
                            <a href={f.url} onClick={e => handleDownload(e, item.id, f.name)} aria-label="다운로드" className="p-1.5 text-neutral-500 hover:text-neutral-200 rounded transition"><Download className="w-4 h-4" /></a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
