"use client";
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import { ChevronLeft, ChevronRight, Plus, X, Calendar, Camera, Truck, GraduationCap, Edit2, Trash2, Tag } from 'lucide-react';

/* ── constants ── */
const ROW_H = 26;
const MONTH_KO = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];
const DOW = ['일','월','화','수','목','금','토'];
const DAY_H = 32;
const MIN_ROWS = 3;

/* ── color maps ── */
const PILL: Record<string, string> = {
  blue:    'bg-blue-500/25 text-blue-200 border-blue-500/40',
  green:   'bg-green-500/25 text-green-200 border-green-500/40',
  red:     'bg-red-500/25 text-red-200 border-red-500/40',
  yellow:  'bg-yellow-500/25 text-yellow-200 border-yellow-500/40',
  purple:  'bg-purple-500/25 text-purple-200 border-purple-500/40',
  pink:    'bg-pink-500/25 text-pink-200 border-pink-500/40',
  orange:  'bg-orange-500/25 text-orange-200 border-orange-500/40',
  cyan:    'bg-cyan-500/25 text-cyan-200 border-cyan-500/40',
  indigo:  'bg-indigo-500/25 text-indigo-200 border-indigo-500/40',
  emerald: 'bg-emerald-500/25 text-emerald-200 border-emerald-500/40',
  apply:   'bg-indigo-500/10 text-indigo-300 border-indigo-400/40',
};
const DOT: Record<string, string> = {
  blue: 'bg-blue-400', green: 'bg-green-400', red: 'bg-red-400',
  yellow: 'bg-yellow-400', purple: 'bg-purple-400', pink: 'bg-pink-400',
  orange: 'bg-orange-400', cyan: 'bg-cyan-400', indigo: 'bg-indigo-400',
  emerald: 'bg-emerald-400', apply: 'bg-indigo-300',
};
const COLOR_OPTIONS = [
  { value: 'blue', label: '파랑', bg: 'bg-blue-500' },
  { value: 'green', label: '초록', bg: 'bg-green-500' },
  { value: 'red', label: '빨강', bg: 'bg-red-500' },
  { value: 'yellow', label: '노랑', bg: 'bg-yellow-500' },
  { value: 'purple', label: '보라', bg: 'bg-purple-500' },
  { value: 'pink', label: '분홍', bg: 'bg-pink-500' },
  { value: 'orange', label: '주황', bg: 'bg-orange-500' },
  { value: 'cyan', label: '하늘', bg: 'bg-cyan-500' },
];

/* ── helpers ── */
function toDatetimeLocal(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
}
function toDateLocal(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`;
}
function fmtKr(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth()+1}/${d.getDate()} ${z(d.getHours())}:${z(d.getMinutes())}`;
}
function fmtTime(iso: string) {
  const d = new Date(iso);
  const z = (n: number) => String(n).padStart(2, '0');
  return `${z(d.getHours())}:${z(d.getMinutes())}`;
}
function fmtDate(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth()+1}/${d.getDate()}`;
}
function fmtEventPeriod(ev: { start: Date; end: Date; allDay: boolean }): string | null {
  if (ev.allDay) return sameDay(ev.start, ev.end) ? null : `${fmtDate(ev.start.toISOString())} ~ ${fmtDate(ev.end.toISOString())}`;
  if (ev.start.getTime() === ev.end.getTime()) return fmtKr(ev.start.toISOString());
  if (sameDay(ev.start, ev.end)) return `${fmtTime(ev.start.toISOString())} ~ ${fmtTime(ev.end.toISOString())}`;
  return `${fmtDate(ev.start.toISOString())} ~ ${fmtDate(ev.end.toISOString())}`;
}
function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function dayStart(d: Date) { const r = new Date(d); r.setHours(0,0,0,0); return r; }
function dayEnd(d: Date)   { const r = new Date(d); r.setHours(23,59,59,999); return r; }

/* ── types ── */
type CalEvent = {
  id: string; title: string; description?: string;
  start: Date; end: Date; allDay: boolean;
  color: string; type: 'custom'|'studio'|'rental'|'apply'; sourceId?: number;
};
type WeekSlot = {
  event: CalEvent; startCol: number; endCol: number; row: number;
  startsHere: boolean; endsHere: boolean;
};

const BLANK_FORM = { title: '', description: '', start_date: '', end_date: '', all_day: false, color: 'blue' };

/* ── week slot algorithm ── */
function computeWeekSlots(weekDates: Date[], events: CalEvent[]): WeekSlot[] {
  const wS = dayStart(weekDates[0]);
  const wE = dayEnd(weekDates[6]);
  const relevant = events
    .filter(e => dayStart(e.end) >= wS && dayEnd(e.start) <= wE)
    .sort((a, b) => {
      const d = dayStart(a.start).getTime() - dayStart(b.start).getTime();
      return d !== 0 ? d : (b.end.getTime() - b.start.getTime()) - (a.end.getTime() - a.start.getTime());
    });
  const occupied: boolean[][] = [];
  const slots: WeekSlot[] = [];
  for (const ev of relevant) {
    const evS = dayStart(ev.start);
    const evE = dayStart(ev.end);
    let startCol = 0;
    if (evS >= wS) { for (let i = 0; i < 7; i++) { if (sameDay(weekDates[i], ev.start)) { startCol = i; break; } } }
    let endCol = 6;
    if (evE <= dayStart(weekDates[6])) { for (let i = 6; i >= 0; i--) { if (sameDay(weekDates[i], ev.end)) { endCol = i; break; } } }
    let row = 0;
    while (true) {
      if (!occupied[row]) occupied[row] = Array(7).fill(false);
      let ok = true;
      for (let c = startCol; c <= endCol; c++) { if (occupied[row][c]) { ok = false; break; } }
      if (ok) { for (let c = startCol; c <= endCol; c++) occupied[row][c] = true; break; }
      row++;
    }
    slots.push({ event: ev, startCol, endCol, row, startsHere: evS >= wS, endsHere: evE <= dayStart(weekDates[6]) });
  }
  return slots;
}

/* ══ Component ══ */
export default function AdminCalendar() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();
  const today = useMemo(() => new Date(), []);

  const [viewYear, setViewYear]  = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [customEvents, setCustomEvents] = useState<any[]>([]);
  const [studioSchedules, setStudioSchedules] = useState<any[]>([]);
  const [equipmentRentals, setEquipmentRentals] = useState<any[]>([]);
  const [showStudio, setShowStudio] = useState(true);
  const [showRental, setShowRental] = useState(true);
  const [showCustom, setShowCustom]  = useState(true);
  const [showApply, setShowApply]   = useState(true);
  const [modal, setModal] = useState<{ mode: 'create'|'edit'|'view'; event?: CalEvent; prefillDate?: Date } | null>(null);
  const [form, setForm] = useState(BLANK_FORM);
  const [saving, setSaving] = useState(false);
  const [daySheet, setDaySheet] = useState<{ date: Date; events: CalEvent[] } | null>(null);

  const fetchAll = useCallback(async () => {
    const [{ data: ce }, { data: ss }, { data: er }, { data: usersData }] = await Promise.all([
      supabase.from('calendar_events').select('*').order('start_date'),
      supabase.from('studio_schedules').select('*').order('usage_start_time'),
      supabase.from('equipment_rentals').select('*').order('start_date'),
      supabase.from('users').select('name, student_id'),
    ]);
    setCustomEvents(ce || []);
    setStudioSchedules(ss || []);
    const usersMap = new Map((usersData || []).map(u => [u.student_id, u.name]));
    setEquipmentRentals((er || []).map(r => ({ ...r, user_name: usersMap.get(r.student_id) || null })));
  }, []);

  useEffect(() => { if (userInfo) fetchAll(); }, [userInfo, fetchAll]);

  const allEvents = useMemo<CalEvent[]>(() => {
    const evs: CalEvent[] = [];
    if (showCustom) {
      for (const e of customEvents)
        evs.push({ id:`c-${e.id}`, title:e.title, description:e.description, start:new Date(e.start_date), end:new Date(e.end_date), allDay:e.all_day, color:e.color||'blue', type:'custom', sourceId:e.id });
    }
    if (showStudio) {
      for (const s of studioSchedules) {
        evs.push({ id:`s-${s.id}`, title:`📷 ${s.schedule_name}`, description:`예약 기간: ${fmtKr(s.usage_start_time)} ~ ${fmtKr(s.usage_end_time)}\n신청 기간: ${fmtKr(s.apply_start_time)} ~ ${fmtKr(s.apply_end_time)}`, start:new Date(s.usage_start_time), end:new Date(s.usage_end_time), allDay:false, color:'indigo', type:'studio', sourceId:s.id });
        if (showApply && s.apply_start_time && s.apply_end_time)
          evs.push({ id:`a-${s.id}`, title:`신청: ${s.schedule_name}`, description:`신청 기간: ${fmtKr(s.apply_start_time)} ~ ${fmtKr(s.apply_end_time)}`, start:new Date(s.apply_start_time), end:new Date(s.apply_end_time), allDay:false, color:'apply', type:'apply', sourceId:s.id });
      }
    }
    if (showRental) {
      for (const r of equipmentRentals) {
        if (r.status !== '승인됨') continue;
        let displayName: string;
        if (r.user_name) {
          const memberCount = r.team_members
            ? r.team_members.split(',').filter((m: string) => m.trim()).length
            : 0;
          displayName = memberCount > 0 ? `${r.user_name} 외 ${memberCount}명` : r.user_name;
        } else {
          displayName = r.student_id || '알 수 없음';
        }
        evs.push({ id:`r-${r.id}`, title:`📦 ${displayName}`, description:r.equipment_codes||'기자재', start:new Date(r.start_date), end:new Date(r.end_date), allDay:false, color:'orange', type:'rental', sourceId:r.id });
      }
    }
    return evs;
  }, [customEvents, studioSchedules, equipmentRentals, showStudio, showRental, showCustom, showApply]);

  const calendarWeeks = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth+1, 0).getDate();
    const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;
    const weeks: Date[][] = [];
    for (let w = 0; w < totalCells/7; w++) {
      const week: Date[] = [];
      for (let d = 0; d < 7; d++) week.push(new Date(viewYear, viewMonth, w*7+d-firstDow+1));
      weeks.push(week);
    }
    return weeks;
  }, [viewYear, viewMonth]);

  const weekSlots = useMemo(
    () => calendarWeeks.map(w => computeWeekSlots(w, allEvents)),
    [calendarWeeks, allEvents]
  );

  function prevMonth() { if (viewMonth===0){setViewYear(y=>y-1);setViewMonth(11);}else setViewMonth(m=>m-1); }
  function nextMonth() { if (viewMonth===11){setViewYear(y=>y+1);setViewMonth(0);}else setViewMonth(m=>m+1); }
  function goToday()   { setViewYear(today.getFullYear()); setViewMonth(today.getMonth()); }

  function openCreate(prefillDate?: Date) {
    const base = prefillDate||new Date();
    const z=(n:number)=>String(n).padStart(2,'0');
    const ds=`${base.getFullYear()}-${z(base.getMonth()+1)}-${z(base.getDate())}`;
    setForm({...BLANK_FORM, start_date:`${ds}T09:00`, end_date:`${ds}T18:00`});
    setModal({mode:'create', prefillDate});
  }
  function openEdit(ev: CalEvent) {
    if (ev.type!=='custom') return;
    setForm({title:ev.title, description:ev.description||'', start_date:toDatetimeLocal(ev.start.toISOString()), end_date:toDatetimeLocal(ev.end.toISOString()), all_day:ev.allDay, color:ev.color});
    setModal({mode:'edit', event:ev});
  }
  function openView(ev: CalEvent) { setModal({mode:'view', event:ev}); }

  async function handleSave() {
    if (!form.title.trim()||!form.start_date||!form.end_date) return;
    setSaving(true);
    const payload={title:form.title.trim(), description:form.description||null, start_date:new Date(form.start_date).toISOString(), end_date:new Date(form.end_date).toISOString(), all_day:form.all_day, color:form.color};
    if (modal?.mode==='edit'&&modal.event?.sourceId) await supabase.from('calendar_events').update(payload).eq('id',modal.event.sourceId);
    else await supabase.from('calendar_events').insert([payload]);
    await fetchAll(); setSaving(false); setModal(null);
  }
  async function handleDelete(ev: CalEvent) {
    if (ev.type!=='custom'||!ev.sourceId) return;
    if (!confirm(`"${ev.title}" 일정을 삭제할까요?`)) return;
    await supabase.from('calendar_events').delete().eq('id',ev.sourceId);
    await fetchAll(); setModal(null);
  }

  const monthEvents = useMemo(() => {
    const mS=new Date(viewYear,viewMonth,1); const mE=new Date(viewYear,viewMonth+1,0,23,59,59);
    return allEvents.filter(e=>dayStart(e.end)>=dayStart(mS)&&dayEnd(e.start)<=dayEnd(mE)).sort((a,b)=>a.start.getTime()-b.start.getTime());
  }, [allEvents, viewYear, viewMonth]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    const monthStart = new Date(viewYear, viewMonth, 1);
    const daysInM = new Date(viewYear, viewMonth+1, 0).getDate();
    for (let day=1; day<=daysInM; day++) {
      const date = new Date(viewYear, viewMonth, day);
      // 각 이벤트를 시작일(또는 월 첫째날)에만 한 번 표시
      const monthEnd = new Date(viewYear, viewMonth + 1, 0, 23, 59, 59);
      const evs = allEvents.filter(e => {
        // 현재 달과 겹치지 않는 이벤트 제외
        if (dayEnd(e.end) < dayStart(monthStart) || dayStart(e.start) > dayEnd(monthEnd)) return false;
        const firstDay = dayStart(e.start) >= dayStart(monthStart) ? e.start : monthStart;
        return sameDay(firstDay, date);
      });
      if (evs.length>0) map.set(date.toDateString(), evs);
    }
    return map;
  }, [allEvents, viewYear, viewMonth]);

  // MONTH_KO and DOW moved to module scope below
  const daysInMonth = new Date(viewYear, viewMonth+1, 0).getDate();

  if (isAuthLoading) return <div className="min-h-dvh bg-neutral-950" />;

  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-200 font-sans">
      {/* Header */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center px-4 md:px-8 pt-6 pb-4 border-b border-neutral-800 gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Calendar className="w-6 h-6 text-blue-400" /> 일정 캘린더
          </h2>
          <p className="text-xs text-neutral-400 mt-1">스튜디오·기자재 예약 및 커스텀 일정을 한눈에 확인합니다.</p>
        </div>
        <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 py-2 text-xs font-bold text-blue-400 bg-blue-500/10 border border-blue-500/20 rounded-xl flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4" /> 학생
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 py-2 rounded-xl flex items-center gap-3 truncate">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role||'조교')}`}>{userInfo?.role||'조교'}</span>
            <span className="text-xs font-medium text-neutral-300 truncate">{userInfo?<>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</>:'사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 py-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl">로그아웃</button>
        </div>
      </header>

      <div className="px-4 md:px-8 py-5">
        {/* Controls */}
        <div className="flex flex-col gap-3 mb-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 md:gap-2 flex-nowrap shrink-0">
              <button onClick={prevMonth} aria-label="이전 달" className="p-2 md:p-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 transition shrink-0"><ChevronLeft className="w-4 h-4 md:w-5 md:h-5" /></button>
              <span className="text-sm md:text-xl font-bold text-neutral-100 whitespace-nowrap text-center">{viewYear}년 {MONTH_KO[viewMonth]}</span>
              <button onClick={nextMonth} aria-label="다음 달" className="p-2 md:p-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 transition shrink-0"><ChevronRight className="w-4 h-4 md:w-5 md:h-5" /></button>
              <button onClick={goToday} className="px-2.5 py-1.5 md:px-3 md:py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-500 text-white border border-blue-500 transition shrink-0 ml-1">오늘</button>
            </div>
            <button onClick={()=>openCreate()} className="flex items-center gap-1.5 px-4 py-2 text-sm font-bold rounded-xl bg-blue-600 hover:bg-blue-500 text-white border border-blue-500 transition shrink-0">
              <Plus className="w-4 h-4" /><span className="hidden sm:inline">일정 추가</span><span className="sm:hidden">추가</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={()=>setShowStudio(v=>!v)} className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition ${showStudio?'bg-indigo-500/20 text-indigo-300 border-indigo-500/40':'bg-neutral-800 text-neutral-500 border-neutral-700'}`}><Camera className="w-3.5 h-3.5"/>스튜디오</button>
            <button onClick={()=>setShowApply(v=>!v)} className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border-dashed border transition ${showApply&&showStudio?'bg-indigo-500/10 text-indigo-400 border-indigo-400/40':'bg-neutral-800 text-neutral-500 border-neutral-700'}`}><Camera className="w-3.5 h-3.5 opacity-50"/>신청기간</button>
            <button onClick={()=>setShowRental(v=>!v)} className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition ${showRental?'bg-amber-500/20 text-amber-300 border-amber-500/40':'bg-neutral-800 text-neutral-500 border-neutral-700'}`}><Truck className="w-3.5 h-3.5"/>기자재</button>
            <button onClick={()=>setShowCustom(v=>!v)} className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition ${showCustom?'bg-blue-500/20 text-blue-300 border-blue-500/40':'bg-neutral-800 text-neutral-500 border-neutral-700'}`}><Tag className="w-3.5 h-3.5"/>직접 등록</button>
          </div>
        </div>

        {/* ── Desktop Calendar (md+) ── */}
        <div className="hidden md:block bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
          {/* DOW header */}
          <div className="grid grid-cols-7 border-b border-neutral-800">
            {DOW.map((d,i)=>(
              <div key={d} className={`py-3 text-center text-sm font-bold ${i===0?'text-red-400':i===6?'text-blue-400':'text-neutral-400'}`}>{d}</div>
            ))}
          </div>
          {/* Week rows */}
          {calendarWeeks.map((weekDates,wi)=>{
            const slots=weekSlots[wi];
            const maxRow=slots.length>0?Math.max(...slots.map(s=>s.row)):-1;
            const eventAreaH=Math.max(MIN_ROWS,maxRow+1)*ROW_H+14;
            const isLast=wi===calendarWeeks.length-1;
            return (
              <div key={wi} className={`relative ${isLast?'':'border-b border-neutral-800'}`} style={{minHeight:DAY_H+eventAreaH}}>
                {/* Day numbers */}
                <div className="grid grid-cols-7" style={{height:DAY_H}}>
                  {weekDates.map((date,di)=>{
                    const inM=date.getMonth()===viewMonth;
                    const isTd=sameDay(date,today);
                    const dow=di%7;
                    return (
                      <div key={di} onClick={()=>inM&&openCreate(date)}
                        className={`flex items-center px-2 border-r border-neutral-800 last:border-r-0 transition select-none
                          ${inM?'cursor-pointer hover:bg-neutral-800/40':'opacity-25'}
                          ${isTd?'bg-blue-500/5':''}`}
                        style={{height:DAY_H}}>
                        <span className={`text-sm font-bold w-7 h-7 flex items-center justify-center rounded-full
                          ${isTd?'bg-blue-500 text-white':dow===0?'text-red-400':dow===6?'text-blue-400':'text-neutral-300'}`}>
                          {date.getDate()}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {/* Column dividers */}
                <div className="absolute pointer-events-none grid grid-cols-7" style={{top:DAY_H,left:0,right:0,bottom:0}}>
                  {weekDates.map((_,di)=><div key={di} className={`${di<6?'border-r border-neutral-800/40':''}`}/>)}
                </div>
                {/* Today column highlight */}
                {weekDates.map((date,di)=>sameDay(date,today)?(
                  <div key={di} className="absolute pointer-events-none border-x-2 border-blue-500/50 bg-blue-500/[0.03]"
                    style={{top:0,bottom:0,left:`${di/7*100}%`,width:`${1/7*100}%`}}/>
                ):null)}
                {/* Event bars */}
                {slots.map((slot,si)=>{
                  const left=`calc(${slot.startCol/7*100}% + 2px)`;
                  const width=`calc(${(slot.endCol-slot.startCol+1)/7*100}% - 4px)`;
                  const top=DAY_H+4+slot.row*ROW_H;
                  const pill=PILL[slot.event.color]??PILL.blue;
                  const isApply=slot.event.type==='apply';
                  return (
                    <button key={si} onClick={e=>{e.stopPropagation();openView(slot.event);}}
                      className={`absolute text-left text-xs font-semibold px-2 flex items-center overflow-hidden transition hover:brightness-125 border
                        ${pill}
                        ${slot.startsHere?'rounded-l':'rounded-l-none'}
                        ${slot.endsHere?'rounded-r':'rounded-r-none'}
                        ${isApply?'border-dashed opacity-80':''}`}
                      style={{left,width,top,height:ROW_H-3}}
                      title={slot.event.title}>
                      {slot.startsHere
                        ? <span className="truncate">{!slot.event.allDay&&<span className="opacity-60 mr-1 font-normal">{fmtTime(slot.event.start.toISOString())}</span>}{slot.event.title}</span>
                        : <span className="truncate opacity-40">{slot.event.title}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* ── Mobile: Compact Calendar Grid ── */}
        <div className="md:hidden bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden mb-4">
          <div className="grid grid-cols-7 border-b border-neutral-800">
            {DOW.map((d,i)=>(
              <div key={d} className={`py-2 text-center text-xs font-bold ${i===0?'text-red-400':i===6?'text-blue-400':'text-neutral-400'}`}>{d}</div>
            ))}
          </div>
          {calendarWeeks.map((weekDates,wi)=>(
            <div key={wi} className={`grid grid-cols-7 ${wi<calendarWeeks.length-1?'border-b border-neutral-800':''}`}>
              {weekDates.map((date,di)=>{
                const inM=date.getMonth()===viewMonth;
                const isTd=sameDay(date,today);
                const dow=di%7;
                const dayEvs=inM?allEvents.filter(e=>dayStart(e.start)<=dayEnd(date)&&dayEnd(e.end)>=dayStart(date)):[];
                const dotColors=[...new Set(dayEvs.map(e=>e.color))].slice(0,3);
                return (
                  <div key={di} onClick={()=>{if(!inM)return; if(dayEvs.length>0)setDaySheet({date,events:dayEvs});else openCreate(date);}}
                    className={`flex flex-col items-center justify-start pt-2 pb-2 border-r border-neutral-800/60 last:border-r-0 min-h-[54px]
                      ${inM?'cursor-pointer':'opacity-25'}
                      ${isTd?'bg-blue-500/5':''}`}>
                    <span className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full mb-1
                      ${isTd?'bg-blue-500 text-white':dow===0?'text-red-400':dow===6?'text-blue-400':'text-neutral-300'}`}>
                      {date.getDate()}
                    </span>
                    {dotColors.length>0&&(
                      <div className="flex gap-0.5 flex-wrap justify-center max-w-[28px]">
                        {dotColors.map((c,ci)=>(
                          <div key={ci} className={`w-1.5 h-1.5 rounded-full ${DOT[c]??'bg-blue-400'}`}/>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* ── Mobile: Agenda List ── */}
        <div className="md:hidden flex flex-col gap-3">
          {Array.from({length:daysInMonth},(_,i)=>{
            const date=new Date(viewYear,viewMonth,i+1);
            const dayEvs=eventsByDay.get(date.toDateString());
            const isTd=sameDay(date,today);
            if (!dayEvs||dayEvs.length===0) return null;
            const multiDayEnd = dayEvs.reduce<Date|null>((max,ev)=>{
              if (sameDay(ev.start,ev.end)) return max;
              return (!max||ev.end>max)?ev.end:max;
            },null);
            return (
              <div key={i} className={`rounded-2xl overflow-hidden border ${isTd?'border-blue-500/60 bg-blue-500/5':'border-neutral-800 bg-neutral-900'}`}>
                <div className={`flex items-center gap-3 px-4 py-2.5 ${isTd?'border-b border-blue-500/30 bg-blue-500/10':'border-b border-neutral-800 bg-neutral-800/50'}`}>
                  <span className={`w-9 h-9 flex items-center justify-center rounded-full text-sm font-extrabold shrink-0
                    ${isTd?'bg-blue-500 text-white':'bg-neutral-700 text-neutral-200'}`}>{date.getDate()}</span>
                  <div>
                    <span className={`text-sm font-bold ${isTd?'text-blue-300':'text-neutral-200'}`}>
                      {date.getMonth()+1}월 {date.getDate()}일{multiDayEnd?` ~ ${multiDayEnd.getMonth()+1}월 ${multiDayEnd.getDate()}일`:''}
                    </span>
                    <span className="text-xs text-neutral-500 ml-2">{DOW[date.getDay()]}</span>
                  </div>
                </div>
                <div className="flex flex-col divide-y divide-neutral-800/50">
                  {dayEvs.map(ev=>(
                    <button key={ev.id} onClick={()=>openView(ev)}
                      className="w-full text-left flex items-center gap-3 px-4 py-3 hover:bg-neutral-800/50 transition">
                      <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${DOT[ev.color]??'bg-blue-400'} ${ev.type==='apply'?'opacity-60':''}`}/>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold truncate ${ev.type==='apply'?'text-neutral-400':'text-neutral-100'}`}>{ev.title}</p>
                        {fmtEventPeriod(ev)&&<p className="text-xs text-neutral-500 mt-0.5">{fmtEventPeriod(ev)}</p>}
                      </div>
                      {ev.type==='custom'&&<Edit2 className="w-3.5 h-3.5 text-neutral-600 shrink-0"/>}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {monthEvents.length===0&&<div className="text-center py-12 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-2xl">이번 달 일정이 없습니다.</div>}
        </div>

        {/* ── Desktop list ── */}
        <div className="hidden md:block mt-6">
          <h3 className="text-sm font-bold text-neutral-400 mb-3">{MONTH_KO[viewMonth]} 전체 일정</h3>
          {monthEvents.length===0
            ? <div className="text-center py-8 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl">이번 달 일정이 없습니다.</div>
            : <div className="flex flex-col gap-1.5">
                {monthEvents.map(ev=>(
                  <button key={ev.id} onClick={()=>openView(ev)}
                    className="flex items-center gap-3 p-3 bg-neutral-900 border border-neutral-800 rounded-xl hover:bg-neutral-800 transition text-left w-full">
                    <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${DOT[ev.color]??'bg-blue-400'} ${ev.type==='apply'?'opacity-60':''}`}/>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold truncate ${ev.type==='apply'?'text-neutral-400':'text-neutral-100'}`}>{ev.title}</p>
                      {ev.description&&<p className="text-xs text-neutral-500 truncate mt-0.5">{ev.description.split('\n')[0]}</p>}
                    </div>
                    <div className="text-xs text-neutral-500 text-right shrink-0">
                      {ev.allDay
                        ? <p>{fmtDate(ev.start.toISOString())}{!sameDay(ev.start,ev.end)&&` ~ ${fmtDate(ev.end.toISOString())}`}</p>
                        : <p>{fmtEventPeriod(ev)}</p>}
                    </div>
                    {ev.type==='custom'&&<Edit2 className="w-3.5 h-3.5 text-neutral-600 shrink-0"/>}
                  </button>
                ))}
              </div>}
        </div>
      </div>

      {/* ── Mobile Day Sheet ── */}
      {daySheet&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm md:hidden" onClick={()=>setDaySheet(null)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-sm shadow-2xl" onClick={e=>e.stopPropagation()}>
            <div className="flex justify-between items-center px-5 pt-4 pb-3 border-b border-neutral-800">
              <div>
                <h3 className="text-base font-bold text-neutral-100">{daySheet.date.getMonth()+1}월 {daySheet.date.getDate()}일 ({DOW[daySheet.date.getDay()]})</h3>
                <p className="text-xs text-neutral-500 mt-0.5">{daySheet.events.length}개 일정</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={()=>{const d=daySheet.date;setDaySheet(null);openCreate(d);}} className="px-3 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5"/>추가
                </button>
                <button onClick={()=>setDaySheet(null)} aria-label="닫기" className="p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-400"><X className="w-4 h-4"/></button>
              </div>
            </div>
            <div className="flex flex-col divide-y divide-neutral-800/50 max-h-[60vh] overflow-y-auto custom-scrollbar">
              {daySheet.events.map(ev=>(
                <button key={ev.id} onClick={()=>{setDaySheet(null);openView(ev);}}
                  className="w-full text-left flex items-center gap-3 px-5 py-3.5 hover:bg-neutral-800/50 transition">
                  <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${DOT[ev.color]??'bg-blue-400'} ${ev.type==='apply'?'opacity-60':''}`}/>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold truncate ${ev.type==='apply'?'text-neutral-400':'text-neutral-100'}`}>{ev.title}</p>
                    {!ev.allDay&&<p className="text-xs text-neutral-500 mt-0.5">{fmtTime(ev.start.toISOString())} ~ {fmtTime(ev.end.toISOString())}</p>}
                  </div>
                  {ev.type==='custom'&&<Edit2 className="w-3.5 h-3.5 text-neutral-600 shrink-0"/>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal ── */}
      {modal&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={()=>setModal(null)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-md shadow-2xl" onClick={e=>e.stopPropagation()}>
            <div className="flex justify-between items-center px-6 pt-5 pb-4 border-b border-neutral-800">
              <h3 className="text-base font-bold text-neutral-100">
                {modal.mode==='create'?'일정 추가':modal.mode==='edit'?'일정 수정':'일정 상세'}
              </h3>
              <div className="flex gap-2 items-center">
                {modal.mode==='view'&&modal.event?.type==='custom'&&(
                  <><button onClick={()=>openEdit(modal.event!)} className="p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-blue-400 transition"><Edit2 className="w-4 h-4"/></button>
                  <button onClick={()=>handleDelete(modal.event!)} aria-label="일정 삭제" className="p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-red-400 transition"><Trash2 className="w-4 h-4"/></button></>
                )}
                <button onClick={()=>setModal(null)} aria-label="닫기" className="p-1.5 rounded-lg hover:bg-neutral-800"><X className="w-4 h-4"/></button>
              </div>
            </div>
            <div className="px-6 py-5 flex flex-col gap-4">
              {modal.mode==='view'&&modal.event?(
                <div className="flex flex-col gap-3">
                  <div className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold w-fit border ${PILL[modal.event.color]??PILL.blue}`}>
                    <div className={`w-2 h-2 rounded-full ${DOT[modal.event.color]??'bg-blue-400'}`}/>
                    {modal.event.title}
                  </div>
                  {modal.event.description&&(
                    <p className="text-sm text-neutral-400 bg-neutral-800/50 p-3 rounded-xl border border-neutral-800 whitespace-pre-wrap leading-relaxed">{modal.event.description}</p>
                  )}
                  <div className="text-xs text-neutral-500 bg-neutral-800/50 p-3 rounded-xl border border-neutral-800 flex flex-col gap-1.5">
                    {modal.event.start.getTime()===modal.event.end.getTime()
                      ? <div className="flex gap-2"><span className="text-neutral-400 font-semibold w-8">일시</span><span>{modal.event.start.toLocaleString('ko-KR')}</span></div>
                      : <><div className="flex gap-2"><span className="text-neutral-400 font-semibold w-8">시작</span><span>{modal.event.allDay?toDateLocal(modal.event.start.toISOString()):modal.event.start.toLocaleString('ko-KR')}</span></div>
                         <div className="flex gap-2"><span className="text-neutral-400 font-semibold w-8">종료</span><span>{modal.event.allDay?toDateLocal(modal.event.end.toISOString()):modal.event.end.toLocaleString('ko-KR')}</span></div></>
                    }
                    <div className="flex gap-2"><span className="text-neutral-400 font-semibold w-8">유형</span><span>{modal.event.type==='studio'?'스튜디오':modal.event.type==='rental'?'기자재 대여':modal.event.type==='apply'?'신청 기간':'직접 등록'}</span></div>
                  </div>
                  {modal.event.type!=='custom'&&<p className="text-xs text-neutral-600">※ 연동된 일정입니다. 해당 관리 페이지에서 수정하세요.</p>}
                </div>
              ):(
                <>
                  <div>
                    <label className="text-xs font-semibold text-neutral-400 mb-1.5 block">제목 *</label>
                    <input type="text" value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} autoFocus
                      className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-sm text-neutral-100 outline-none focus:border-blue-500 transition" placeholder="일정 제목"/>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-400 mb-1.5 block">설명</label>
                    <textarea value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} rows={2}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-sm text-neutral-100 outline-none focus:border-blue-500 transition resize-none" placeholder="내용 (선택)"/>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="allday" checked={form.all_day} onChange={e=>setForm(f=>({...f,all_day:e.target.checked}))} className="accent-blue-500"/>
                    <label htmlFor="allday" className="text-xs text-neutral-400 font-semibold cursor-pointer">종일</label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-neutral-400 mb-1.5 block">시작 *</label>
                      <input type={form.all_day?'date':'datetime-local'} value={form.all_day?form.start_date.slice(0,10):form.start_date}
                        onChange={e=>setForm(f=>({...f,start_date:e.target.value}))}
                        className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-xs text-neutral-100 outline-none focus:border-blue-500 transition"/>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-neutral-400 mb-1.5 block">종료 *</label>
                      <input type={form.all_day?'date':'datetime-local'} value={form.all_day?form.end_date.slice(0,10):form.end_date}
                        onChange={e=>setForm(f=>({...f,end_date:e.target.value}))}
                        className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-xs text-neutral-100 outline-none focus:border-blue-500 transition"/>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-400 mb-2 block">색상</label>
                    <div className="flex flex-wrap gap-2">
                      {COLOR_OPTIONS.map(c=>(
                        <button key={c.value} onClick={()=>setForm(f=>({...f,color:c.value}))}
                          className={`w-7 h-7 rounded-full ${c.bg} ring-2 ring-offset-2 ring-offset-neutral-900 transition ${form.color===c.value?'ring-white':'ring-transparent'}`}
                          title={c.label}/>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button onClick={()=>setModal(null)} className="flex-1 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-sm font-bold transition">취소</button>
                    <button onClick={handleSave} disabled={saving||!form.title.trim()} className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition disabled:opacity-50">
                      {saving?'저장 중…':modal.mode==='edit'?'수정':'추가'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
