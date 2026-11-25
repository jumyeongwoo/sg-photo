"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import { downloadSvgPng } from '@/lib/floorPlanExport';
import WorkScheduleImage, { WORK_COLORS, WorkContact, WorkMember, dateKey, monthWeeks } from '@/components/admin/WorkScheduleImage';
import {
  GraduationCap, CalendarDays, ChevronLeft, ChevronRight, Download, Save, Eraser, Wand2, RotateCcw, X, Phone,
} from 'lucide-react';

type Contact = { id: number; role_name: string | null; name: string; phone_number: string };
type Draft = { title: string; assignments: Record<string, string[]>; hidden_contact_ids: number[] };

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
const defaultTitle = (month: number) => `${month}월 근무 일정표`;
const shortName = (name: string) => (name.length === 3 && /^[가-힣]+$/.test(name) ? name.slice(1) : name);
const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

export default function WorkSchedulePage() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [brush, setBrush] = useState<string>(''); // 근무자 이름, 'erase'는 지우개
  const [fillDays, setFillDays] = useState<number[]>([1, 3, 5]);
  const [infoAlert, setInfoAlert] = useState<string>('');
  const svgRef = useRef<SVGSVGElement | null>(null);

  // 연락처(사이드바 "학과 연락처"와 같은 데이터)
  useEffect(() => {
    supabase.from('department_contacts').select('id, role_name, name, phone_number').order('id', { ascending: true })
      .then(({ data }) => setContacts((data || []) as Contact[]));
  }, []);

  // 월이 바뀌면 그 달의 저장된 일정표를 불러옴
  useEffect(() => {
    let alive = true;
    supabase.from('work_schedules').select('*').eq('year', year).eq('month', month).maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        const d: Draft = {
          title: data?.title || defaultTitle(month),
          assignments: (data?.assignments || {}) as Record<string, string[]>,
          hidden_contact_ids: (data?.hidden_contact_ids || []) as number[],
        };
        setSaved(d);
        setDraft(d);
        setLoading(false);
      });
    return () => { alive = false; };
  }, [year, month]);

  // 근무자 = 연락처 중 직책이 "근로"인 사람 (연락처 순서대로 색 지정)
  const members = useMemo<WorkMember[]>(() => contacts
    .filter(c => (c.role_name || '').includes('근로'))
    .map((c, i) => ({ name: c.name, short: shortName(c.name), color: WORK_COLORS[i % WORK_COLORS.length] })), [contacts]);
  const memberColor = useMemo(() => new Map(members.map(m => [m.name, m.color])), [members]);
  const activeBrush = brush || members[0]?.name || '';

  const imageContacts = useMemo<WorkContact[]>(() => contacts
    .filter(c => !(draft?.hidden_contact_ids || []).includes(c.id))
    .map(c => {
      const color = memberColor.get(c.name);
      return color
        ? { id: c.id, label: c.name, phone: c.phone_number, color, emphasize: true }
        : { id: c.id, label: [c.role_name, c.name].filter(Boolean).join(' '), phone: c.phone_number };
    }), [contacts, draft?.hidden_contact_ids, memberColor]);

  const weeks = useMemo(() => monthWeeks(year, month), [year, month]);
  const dirty = !!draft && !!saved && !sameDraft(draft, saved);

  const moveMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setLoading(true);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };

  const updateDraft = (fn: (d: Draft) => Draft) => setDraft(prev => (prev ? fn(prev) : prev));

  const handleDayClick = (day: number) => {
    const key = dateKey(year, month, day);
    updateDraft(d => {
      const next = { ...d.assignments };
      if (activeBrush === 'erase') delete next[key];
      else {
        const cur = next[key] || [];
        const updated = cur.includes(activeBrush) ? cur.filter(n => n !== activeBrush) : [...cur, activeBrush];
        if (updated.length) next[key] = updated; else delete next[key];
      }
      return { ...d, assignments: next };
    });
  };

  // 선택한 요일에 근무자를 순서대로 돌아가며 배정 (다른 요일은 그대로)
  const autoFill = () => {
    if (members.length === 0) { setInfoAlert('연락처에 직책이 "근로"인 사람이 없어 배정할 근무자가 없습니다.'); return; }
    if (fillDays.length === 0) { setInfoAlert('채울 요일을 하나 이상 골라주세요.'); return; }
    updateDraft(d => {
      const next = { ...d.assignments };
      const days = new Date(year, month, 0).getDate();
      let idx = 0;
      for (let day = 1; day <= days; day++) {
        if (!fillDays.includes(new Date(year, month - 1, day).getDay())) continue;
        next[dateKey(year, month, day)] = [members[idx % members.length].name];
        idx++;
      }
      return { ...d, assignments: next };
    });
  };

  const clearAll = () => updateDraft(d => ({ ...d, assignments: {} }));

  const save = async () => {
    if (!draft) return;
    setIsSaving(true);
    const { error } = await supabase.from('work_schedules').upsert({
      year, month,
      title: draft.title.trim() || defaultTitle(month),
      assignments: draft.assignments,
      hidden_contact_ids: draft.hidden_contact_ids,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'year,month' });
    setIsSaving(false);
    if (error) { setInfoAlert(`저장에 실패했습니다.\n${error.message}`); return; }
    setSaved(draft);
  };

  const download = async () => {
    if (!svgRef.current) return;
    setIsDownloading(true);
    try {
      await downloadSvgPng(svgRef.current, { filename: `${year}년_${month}월_근무일정표.png`, background: '#F4F6FB' });
    } catch (err) {
      setInfoAlert(err instanceof Error ? err.message : '이미지를 저장하지 못했습니다.');
    } finally {
      setIsDownloading(false);
    }
  };

  if (isAuthLoading) return null;

  return (
    <div className="w-full">
      {infoAlert && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setInfoAlert('')}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 w-full max-w-sm text-center" onClick={e => e.stopPropagation()}>
            <p className="text-sm text-neutral-200 whitespace-pre-line break-keep mb-5">{infoAlert}</p>
            <button onClick={() => setInfoAlert('')} className="w-full py-2.5 bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-bold rounded-lg transition">확인</button>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2"><CalendarDays className="w-6 h-6 text-indigo-400" /> 근무 일정표</h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">날짜에 근무자를 지정하면 월별 근무 일정표 이미지를 만들어 내려받을 수 있습니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem('viewAsStudent', 'true')} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-6 items-start">
        {/* 편집 */}
        <div className="space-y-4">
          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <button onClick={() => moveMonth(-1)} className="p-2 rounded-lg border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-600 transition" aria-label="이전 달"><ChevronLeft className="w-4 h-4" /></button>
              <span className="text-lg font-extrabold text-neutral-100 tabular-nums">{year}년 {month}월</span>
              <button onClick={() => moveMonth(1)} className="p-2 rounded-lg border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-600 transition" aria-label="다음 달"><ChevronRight className="w-4 h-4" /></button>
            </div>
            <label className="text-xs font-bold text-neutral-400 mb-1.5 block">제목</label>
            <input value={draft?.title || ''} onChange={e => updateDraft(d => ({ ...d, title: e.target.value }))} placeholder={defaultTitle(month)} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-indigo-500" />
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <h3 className="text-sm font-bold text-neutral-200 mb-1">근무자 지정</h3>
            <p className="text-[11px] text-neutral-500 mb-3 break-keep">근무자를 고른 뒤 날짜를 누르면 지정되고, 한 번 더 누르면 빠집니다. 한 날짜에 여러 명도 지정할 수 있어요.</p>
            <div className="flex flex-wrap gap-2 mb-4">
              {members.map(m => (
                <button key={m.name} onClick={() => setBrush(m.name)} className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition ${activeBrush === m.name ? 'text-white' : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-600'}`} style={activeBrush === m.name ? { backgroundColor: m.color, borderColor: m.color } : undefined}>
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: activeBrush === m.name ? '#fff' : m.color }} /> {m.name}
                </button>
              ))}
              <button onClick={() => setBrush('erase')} className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition ${activeBrush === 'erase' ? 'bg-neutral-200 border-neutral-200 text-neutral-900' : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600'}`}><Eraser className="w-3.5 h-3.5" /> 지우개</button>
            </div>
            {members.length === 0 && <p className="text-xs text-amber-300 mb-3 break-keep">연락처에 직책이 &quot;근로&quot;인 사람이 없습니다. 공지사항 관리의 학과 연락처에서 근로학생을 추가해주세요.</p>}

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_LABELS.map((w, i) => <div key={w} className={`text-[11px] font-bold py-1 ${i === 0 ? 'text-red-400' : i === 6 ? 'text-blue-400' : 'text-neutral-500'}`}>{w}</div>)}
              {weeks.flat().map((day, i) => {
                if (!day) return <div key={i} />;
                const people = draft?.assignments[dateKey(year, month, day)] || [];
                const lead = memberColor.get(people[0] || '');
                return (
                  <button key={i} onClick={() => handleDayClick(day)} disabled={loading} className="aspect-square rounded-lg border flex flex-col items-center justify-center gap-0.5 transition hover:border-neutral-500 disabled:opacity-40" style={lead ? { borderColor: `${lead}99`, backgroundColor: `${lead}26` } : { borderColor: '#262626', backgroundColor: '#0a0a0a' }}>
                    <span className={`text-xs font-bold ${lead ? '' : i % 7 === 0 ? 'text-red-400' : i % 7 === 6 ? 'text-blue-400' : 'text-neutral-300'}`} style={lead ? { color: lead } : undefined}>{day}</span>
                    <span className="flex gap-0.5">{people.map(n => <span key={n} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: memberColor.get(n) || '#737373' }} />)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <h3 className="text-sm font-bold text-neutral-200 mb-1 flex items-center gap-1.5"><Wand2 className="w-4 h-4 text-indigo-400" /> 요일별 자동 채우기</h3>
            <p className="text-[11px] text-neutral-500 mb-3 break-keep">고른 요일에 근무자를 연락처 순서대로 돌아가며 배정합니다. 다른 요일은 그대로 둡니다.</p>
            <div className="flex gap-1 mb-3">
              {WEEKDAY_LABELS.map((w, i) => (
                <button key={w} onClick={() => setFillDays(prev => prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i])} className={`flex-1 py-2 rounded-md text-xs font-bold border transition ${fillDays.includes(i) ? 'bg-indigo-500 border-indigo-500 text-white' : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600'}`}>{w}</button>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={autoFill} disabled={loading} className="flex-1 py-2.5 rounded-lg bg-indigo-500/15 border border-indigo-500/40 text-indigo-300 text-sm font-bold hover:bg-indigo-500/25 disabled:opacity-40 transition">순서대로 채우기</button>
              <button onClick={clearAll} disabled={loading} className="px-4 py-2.5 rounded-lg border border-neutral-800 text-neutral-400 text-sm font-bold hover:text-red-400 hover:border-red-500/40 disabled:opacity-40 transition">전체 비우기</button>
            </div>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <h3 className="text-sm font-bold text-neutral-200 mb-1 flex items-center gap-1.5"><Phone className="w-4 h-4 text-indigo-400" /> 이미지에 넣을 연락처</h3>
            <p className="text-[11px] text-neutral-500 mb-3 break-keep">학과 연락처(공지사항 관리에서 수정)를 그대로 가져옵니다. 최대 6개까지 표시돼요.</p>
            <div className="space-y-1.5">
              {contacts.map(c => {
                const hidden = (draft?.hidden_contact_ids || []).includes(c.id);
                return (
                  <label key={c.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 cursor-pointer">
                    <span className="flex items-center gap-2 min-w-0 text-sm">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: memberColor.get(c.name) || '#6B7280' }} />
                      <span className="text-neutral-200 truncate">{[c.role_name, c.name].filter(Boolean).join(' ')}</span>
                      <span className="text-xs text-neutral-500 tabular-nums">{c.phone_number}</span>
                    </span>
                    <input type="checkbox" checked={!hidden} onChange={() => updateDraft(d => ({ ...d, hidden_contact_ids: hidden ? d.hidden_contact_ids.filter(x => x !== c.id) : [...d.hidden_contact_ids, c.id] }))} className="w-4 h-4 accent-indigo-500" />
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        {/* 미리보기 */}
        <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 md:p-5 xl:sticky xl:top-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-neutral-200">미리보기</h3>
            <div className="flex items-center gap-2">
              {dirty && <span className="text-[11px] text-amber-400 mr-1">저장하지 않은 변경이 있습니다</span>}
              {dirty && <button onClick={() => saved && setDraft(saved)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-800 text-neutral-400 text-xs font-bold hover:text-neutral-200 transition"><RotateCcw className="w-3.5 h-3.5" /> 되돌리기</button>}
              <button onClick={save} disabled={!dirty || isSaving} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white text-xs font-bold transition"><Save className="w-3.5 h-3.5" /> {isSaving ? '저장 중...' : '저장'}</button>
              <button onClick={download} disabled={isDownloading || loading} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold hover:bg-emerald-500/25 disabled:opacity-40 transition"><Download className={`w-3.5 h-3.5 ${isDownloading ? 'animate-pulse' : ''}`} /> {isDownloading ? '만드는 중...' : '이미지 다운로드'}</button>
            </div>
          </div>
          <div className="rounded-lg overflow-hidden border border-neutral-800 overflow-x-auto">
            {draft && (
              <WorkScheduleImage
                year={year}
                month={month}
                title={draft.title.trim() || defaultTitle(month)}
                members={members}
                assignments={draft.assignments}
                contacts={imageContacts}
                svgRef={svgRef}
                className="w-full h-auto min-w-[640px] block"
              />
            )}
          </div>
          <p className="text-[11px] text-neutral-500 mt-3 flex items-center gap-1.5"><X className="w-3 h-3 rotate-45" /> 이미지는 2666×1500 PNG로 저장됩니다. 근무자는 연락처에서 직책이 &quot;근로&quot;인 사람입니다.</p>
        </section>
      </div>
    </div>
  );
}
