"use client";
import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  ClipboardList, Camera, WandSparkles, Printer, PackageCheck,
  Plus, X, Pencil, Trash2, LogIn, Sun, Moon, Phone, Clock, Users,
  Link2, Download, Check,
} from 'lucide-react';

const STAFF_NAME_KEY = 'studio_shingu_staff_name';
const THEME_KEY = 'portfolio_theme';

type Reservation = {
  id: number;
  created_at: string;
  department: string | null;
  representative_name: string;
  headcount: string | null;
  phone: string | null;
  reservation_time: string | null;
  notes: string | null;
  checked_in_at: string | null;
  checked_in_by: string | null;
  photo_done_at: string | null;
  photo_done_by: string | null;
  raw_photo_path: string | null;
  raw_photo_url: string | null;
  retouch_done_at: string | null;
  retouch_done_by: string | null;
  final_photo_path: string | null;
  final_photo_url: string | null;
  print_done_at: string | null;
  print_done_by: string | null;
  pickup_done_at: string | null;
  pickup_done_by: string | null;
  pickup_note: string | null;
};

type StageKey = 'photo' | 'retouch' | 'print' | 'pickup';

const STAGES: { key: StageKey; label: string; icon: typeof Camera }[] = [
  { key: 'photo', label: '촬영', icon: Camera },
  { key: 'retouch', label: '보정', icon: WandSparkles },
  { key: 'print', label: '인화', icon: Printer },
  { key: 'pickup', label: '사진 인수', icon: PackageCheck },
];

const formatTime = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const inputClass = "w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md p-2.5 text-sm text-slate-900 dark:text-neutral-100 outline-none focus:border-indigo-400 transition";
const iconButtonClass = "w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 transition shrink-0";

type ReservationForm = {
  department: string;
  representative_name: string;
  headcount: string;
  phone: string;
  reservation_time: string;
  notes: string;
};
const emptyForm: ReservationForm = { department: '', representative_name: '', headcount: '', phone: '', reservation_time: '', notes: '' };

export default function StudioShinguPage() {
  const [staffName, setStaffName] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'reception' | StageKey>('reception');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ReservationForm>(emptyForm);
  const [linkEditingFor, setLinkEditingFor] = useState<{ id: number; field: 'raw_photo_url' | 'final_photo_url' } | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [pickupNoteFor, setPickupNoteFor] = useState<number | null>(null);
  const [pickupNoteInput, setPickupNoteInput] = useState('');
  const [showDoneLists, setShowDoneLists] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const storedName = localStorage.getItem(STAFF_NAME_KEY);
      if (storedName) setStaffName(storedName);
      const storedTheme = localStorage.getItem(THEME_KEY);
      const initial = storedTheme === 'dark' ? 'dark' : 'light';
      setTheme(initial);
      document.documentElement.classList.toggle('dark', initial === 'dark');
    } catch { /* 프라이빗 모드 등 접근 불가 시 무시 */ }
  }, []);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'light' ? 'dark' : 'light';
      try { localStorage.setItem(THEME_KEY, next); } catch { /* 무시 */ }
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  };

  const enterWithName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    try { localStorage.setItem(STAFF_NAME_KEY, trimmed); } catch { /* 무시 */ }
    setStaffName(trimmed);
  };

  const changeName = () => {
    try { localStorage.removeItem(STAFF_NAME_KEY); } catch { /* 무시 */ }
    setStaffName(null);
    setNameInput('');
  };

  const fetchAll = async () => {
    const { data } = await supabase.from('studio_shingu_reservations').select('*').order('created_at', { ascending: true });
    setReservations((data as Reservation[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    const channel = supabase.channel('studio_shingu_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_shingu_reservations' }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const pendingReception = useMemo(() => reservations.filter(r => !r.checked_in_at), [reservations]);
  const checkedIn = useMemo(() => reservations.filter(r => r.checked_in_at), [reservations]);

  const queues = useMemo(() => {
    const isDone = (r: Reservation, key: StageKey) => !!r[`${key}_done_at` as const];
    const prevDone = (r: Reservation, idx: number) => idx === 0 ? !!r.checked_in_at : isDone(r, STAGES[idx - 1].key);
    const result: Record<StageKey, { pending: Reservation[]; done: Reservation[] }> = {
      photo: { pending: [], done: [] },
      retouch: { pending: [], done: [] },
      print: { pending: [], done: [] },
      pickup: { pending: [], done: [] },
    };
    STAGES.forEach((stage, idx) => {
      result[stage.key].pending = reservations.filter(r => prevDone(r, idx) && !isDone(r, stage.key));
      result[stage.key].done = reservations.filter(r => isDone(r, stage.key));
    });
    return result;
  }, [reservations]);

  const openAddForm = () => { setEditingId(null); setForm(emptyForm); setFormOpen(true); };
  const openEditForm = (r: Reservation) => {
    setEditingId(r.id);
    setForm({
      department: r.department || '', representative_name: r.representative_name || '',
      headcount: r.headcount || '', phone: r.phone || '', reservation_time: r.reservation_time || '', notes: r.notes || '',
    });
    setFormOpen(true);
  };
  const closeForm = () => { setFormOpen(false); setEditingId(null); setForm(emptyForm); };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.representative_name.trim()) return;
    const payload = {
      department: form.department.trim() || null,
      representative_name: form.representative_name.trim(),
      headcount: form.headcount.trim() || null,
      phone: form.phone.trim() || null,
      reservation_time: form.reservation_time.trim() || null,
      notes: form.notes.trim() || null,
    };
    if (editingId !== null) {
      await supabase.from('studio_shingu_reservations').update(payload).eq('id', editingId);
    } else {
      await supabase.from('studio_shingu_reservations').insert(payload);
    }
    closeForm();
  };

  const deleteReservation = async (id: number) => {
    await supabase.from('studio_shingu_reservations').delete().eq('id', id);
  };

  const checkIn = async (id: number) => {
    await supabase.from('studio_shingu_reservations').update({ checked_in_at: new Date().toISOString(), checked_in_by: staffName }).eq('id', id);
  };

  const completeStage = async (id: number, stage: StageKey, extra: Record<string, string | null> = {}) => {
    await supabase.from('studio_shingu_reservations').update({
      [`${stage}_done_at`]: new Date().toISOString(),
      [`${stage}_done_by`]: staffName,
      ...extra,
    }).eq('id', id);
  };

  const openLinkEdit = (id: number, field: 'raw_photo_url' | 'final_photo_url', current: string | null) => {
    setLinkEditingFor({ id, field });
    setLinkInput(current || '');
  };
  const saveLink = async () => {
    if (!linkEditingFor) return;
    await supabase.from('studio_shingu_reservations').update({ [linkEditingFor.field]: linkInput.trim() || null }).eq('id', linkEditingFor.id);
    setLinkEditingFor(null);
    setLinkInput('');
  };

  const confirmPickup = async (id: number) => {
    await completeStage(id, 'pickup', { pickup_note: pickupNoteInput.trim() || null });
    setPickupNoteFor(null);
    setPickupNoteInput('');
  };

  // 라이트박스 이름 입력 게이트 — 로그인 없이, 처음 접속 시 이름만 입력하면 됨(기기당 1회, localStorage).
  if (!staffName) {
    return (
      <div className={`min-h-dvh flex items-center justify-center bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 font-sans px-5 transition-colors ${theme === 'dark' ? 'dark' : ''}`}>
        <form onSubmit={enterWithName} className="w-full max-w-xs bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-lg p-6 text-center">
          <h1 className="text-lg font-extrabold mb-1">스튜디오 신구</h1>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mb-5">이름을 입력하고 입장해주세요</p>
          <input autoFocus value={nameInput} onChange={e => setNameInput(e.target.value)} placeholder="이름" className={inputClass + " text-center mb-3"} />
          <button type="submit" disabled={!nameInput.trim()} className="w-full py-2.5 bg-indigo-500 text-white text-sm font-bold rounded-md hover:bg-indigo-400 transition disabled:opacity-40">입장하기</button>
        </form>
      </div>
    );
  }

  const renderRow = (r: Reservation, children: React.ReactNode) => (
    <div key={r.id} className="bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl p-3.5 flex flex-wrap items-center gap-3">
      <div className="flex-1 min-w-[160px]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-sm">{r.representative_name}</span>
          {r.department && <span className="text-xs text-slate-400 dark:text-neutral-500">{r.department}</span>}
          {r.headcount && <span className="flex items-center gap-0.5 text-xs text-slate-400 dark:text-neutral-500"><Users size={11} />{r.headcount}</span>}
        </div>
        <div className="flex items-center gap-3 mt-1 text-xs text-slate-400 dark:text-neutral-500">
          {r.reservation_time && <span className="flex items-center gap-0.5"><Clock size={11} />{r.reservation_time}</span>}
          {r.phone && <span className="flex items-center gap-0.5"><Phone size={11} />{r.phone}</span>}
        </div>
        {r.notes && <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">{r.notes}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">{children}</div>
    </div>
  );

  const linkField = (r: Reservation, field: 'raw_photo_url' | 'final_photo_url', label: string) => {
    const value = r[field];
    if (linkEditingFor?.id === r.id && linkEditingFor.field === field) {
      return (
        <div className="flex items-center gap-1">
          <input autoFocus value={linkInput} onChange={e => setLinkInput(e.target.value)} placeholder="NAS 공유 링크 붙여넣기" className={inputClass + " w-48 text-xs py-1.5"} />
          <button onClick={saveLink} className="text-emerald-500 hover:text-emerald-600 transition"><Check size={16} /></button>
          <button onClick={() => setLinkEditingFor(null)} className="text-slate-400 hover:text-slate-600 transition"><X size={16} /></button>
        </div>
      );
    }
    if (value) {
      return (
        <div className="flex items-center gap-1">
          <a href={value} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition">
            <Download size={12} />{label}
          </a>
          <button onClick={() => openLinkEdit(r.id, field, value)} aria-label="링크 수정" className="text-slate-400 hover:text-indigo-500 transition"><Pencil size={12} /></button>
        </div>
      );
    }
    return (
      <button onClick={() => openLinkEdit(r.id, field, null)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-dashed border-slate-300 dark:border-neutral-600 text-slate-400 dark:text-neutral-500 text-xs font-bold hover:border-indigo-400 hover:text-indigo-500 transition">
        <Link2 size={12} />{label} 링크 추가
      </button>
    );
  };

  const tabCounts: Record<string, number> = {
    reception: pendingReception.length,
    photo: queues.photo.pending.length,
    retouch: queues.retouch.pending.length,
    print: queues.print.pending.length,
    pickup: queues.pickup.pending.length,
  };

  return (
    <div className="min-h-dvh bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 font-sans transition-colors">
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-slate-200 dark:border-neutral-800">
        <div className="max-w-5xl mx-auto px-5 md:px-8 py-3.5 flex items-center justify-between">
          <h1 className="font-extrabold text-lg">스튜디오 신구</h1>
          <div className="flex items-center gap-2">
            <button onClick={changeName} className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-neutral-700 transition">{staffName}</button>
            <button onClick={toggleTheme} aria-label="테마 전환" title="테마 전환" className={iconButtonClass}>
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </div>
        <nav className="max-w-5xl mx-auto px-5 md:px-8 flex gap-1 overflow-x-auto scrollbar-hide">
          {[{ key: 'reception', label: '예약 및 접수', icon: ClipboardList }, ...STAGES].map(t => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key as typeof activeTab)}
                className={`shrink-0 flex items-center gap-1.5 px-3.5 py-3 text-sm font-bold transition border-b-2 ${active
                  ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400'
                  : 'text-slate-500 dark:text-neutral-400 border-transparent hover:text-slate-800 dark:hover:text-neutral-200'}`}
              >
                <Icon size={14} />{t.label}
                {tabCounts[t.key] > 0 && <span className="px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-neutral-700 text-[10px]">{tabCounts[t.key]}</span>}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="max-w-5xl mx-auto px-5 md:px-8 py-8">
        {loading ? (
          <div className="py-20 text-center text-slate-400 dark:text-neutral-600 text-sm">불러오는 중입니다...</div>
        ) : activeTab === 'reception' ? (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-500 dark:text-neutral-400">대기 중 ({pendingReception.length})</h2>
              <button onClick={openAddForm} className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-500 text-white text-sm font-bold rounded-md hover:bg-indigo-400 transition">
                <Plus size={15} /> 새 예약 추가
              </button>
            </div>
            <div className="flex flex-col gap-2.5">
              {pendingReception.length === 0 ? (
                <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-12">대기 중인 예약이 없습니다.</p>
              ) : pendingReception.map(r => renderRow(r, <>
                <button onClick={() => openEditForm(r)} aria-label="수정" className="text-slate-400 hover:text-indigo-500 transition"><Pencil size={14} /></button>
                <button onClick={() => deleteReservation(r.id)} aria-label="삭제" className="text-slate-400 hover:text-red-500 transition"><Trash2 size={14} /></button>
                <button onClick={() => checkIn(r.id)} className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500 text-white text-xs font-bold rounded-md hover:bg-indigo-400 transition">
                  <LogIn size={13} /> 입장 확인
                </button>
              </>))}
            </div>

            <button onClick={() => setShowDoneLists(s => ({ ...s, reception: !s.reception }))} className="text-xs font-bold text-slate-400 dark:text-neutral-500 hover:text-slate-600 dark:hover:text-neutral-300 transition self-start">
              입장 완료 {checkedIn.length}건 {showDoneLists.reception ? '숨기기' : '보기'}
            </button>
            {showDoneLists.reception && (
              <div className="flex flex-col gap-2.5">
                {checkedIn.map(r => renderRow(r, <>
                  <span className="text-xs text-slate-400 dark:text-neutral-500">{formatTime(r.checked_in_at)} 입장 · {r.checked_in_by}</span>
                  <button onClick={() => openEditForm(r)} aria-label="수정" className="text-slate-400 hover:text-indigo-500 transition"><Pencil size={14} /></button>
                </>))}
              </div>
            )}
          </div>
        ) : (
          (() => {
            const stage = STAGES.find(s => s.key === activeTab)!;
            const { pending, done } = queues[stage.key];
            return (
              <div className="flex flex-col gap-6">
                <h2 className="text-sm font-bold text-slate-500 dark:text-neutral-400">대기 중 ({pending.length})</h2>
                <div className="flex flex-col gap-2.5">
                  {pending.length === 0 ? (
                    <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-12">대기 중인 항목이 없습니다.</p>
                  ) : pending.map(r => renderRow(r, <>
                    {stage.key === 'retouch' && linkField(r, 'raw_photo_url', '원본')}
                    {(stage.key === 'print' || stage.key === 'pickup') && linkField(r, 'final_photo_url', '최종본')}
                    {stage.key === 'pickup' ? (
                      pickupNoteFor === r.id ? (
                        <div className="flex items-center gap-1">
                          <input autoFocus value={pickupNoteInput} onChange={e => setPickupNoteInput(e.target.value)} placeholder="비고(선택, 예: 액자만)" className={inputClass + " w-40 text-xs py-1.5"} />
                          <button onClick={() => confirmPickup(r.id)} className="flex items-center gap-1 px-2.5 py-1.5 bg-indigo-500 text-white text-xs font-bold rounded-md hover:bg-indigo-400 transition"><Check size={13} />확인</button>
                          <button onClick={() => setPickupNoteFor(null)} className="text-slate-400 hover:text-slate-600 transition"><X size={16} /></button>
                        </div>
                      ) : (
                        <button onClick={() => { setPickupNoteFor(r.id); setPickupNoteInput(''); }} className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500 text-white text-xs font-bold rounded-md hover:bg-indigo-400 transition">
                          <PackageCheck size={13} /> 인수 완료
                        </button>
                      )
                    ) : (
                      <button onClick={() => completeStage(r.id, stage.key)} className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500 text-white text-xs font-bold rounded-md hover:bg-indigo-400 transition">
                        <Check size={13} /> {stage.label} 완료
                      </button>
                    )}
                  </>))}
                </div>

                <button onClick={() => setShowDoneLists(s => ({ ...s, [stage.key]: !s[stage.key] }))} className="text-xs font-bold text-slate-400 dark:text-neutral-500 hover:text-slate-600 dark:hover:text-neutral-300 transition self-start">
                  {stage.label} 완료 {done.length}건 {showDoneLists[stage.key] ? '숨기기' : '보기'}
                </button>
                {showDoneLists[stage.key] && (
                  <div className="flex flex-col gap-2.5">
                    {done.map(r => renderRow(r, <>
                      {stage.key === 'photo' && linkField(r, 'raw_photo_url', '원본')}
                      {stage.key === 'retouch' && linkField(r, 'final_photo_url', '최종본')}
                      <span className="text-xs text-slate-400 dark:text-neutral-500">
                        {formatTime(r[`${stage.key}_done_at` as const])} · {r[`${stage.key}_done_by` as const]}
                      </span>
                      {stage.key === 'pickup' && r.pickup_note && <span className="text-xs text-amber-600 dark:text-amber-400">{r.pickup_note}</span>}
                    </>))}
                  </div>
                )}
              </div>
            );
          })()
        )}
      </main>

      {formOpen && (
        <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4" onClick={closeForm}>
          <form onSubmit={submitForm} onClick={e => e.stopPropagation()} className="w-full max-w-sm bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-bold text-sm">{editingId !== null ? '예약 수정' : '새 예약 추가'}</h3>
              <button type="button" onClick={closeForm} className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition"><X size={18} /></button>
            </div>
            <input value={form.representative_name} onChange={e => setForm(f => ({ ...f, representative_name: e.target.value }))} placeholder="대표자 이름 *" required className={inputClass} />
            <input value={form.department} onChange={e => setForm(f => ({ ...f, department: e.target.value }))} placeholder="학과" className={inputClass} />
            <div className="flex gap-2">
              <input value={form.headcount} onChange={e => setForm(f => ({ ...f, headcount: e.target.value }))} placeholder="전체 인원" className={inputClass} />
              <input value={form.reservation_time} onChange={e => setForm(f => ({ ...f, reservation_time: e.target.value }))} placeholder="예약시간(또는 현장)" className={inputClass} />
            </div>
            <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="전화번호" className={inputClass} />
            <input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="비고" className={inputClass} />
            <button type="submit" disabled={!form.representative_name.trim()} className="mt-1 py-2.5 bg-indigo-500 text-white text-sm font-bold rounded-md hover:bg-indigo-400 transition disabled:opacity-40">
              {editingId !== null ? '저장' : '추가'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
