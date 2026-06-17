"use client";
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import {
  ChevronLeft, ChevronRight, Plus, X, Calendar,
  Camera, Truck, GraduationCap, Edit2, Trash2, Tag
} from 'lucide-react';

const COLOR_OPTIONS = [
  { value: 'blue',   label: '파랑',  bg: 'bg-blue-500',   text: 'text-blue-400',   border: 'border-blue-500/40',   pill: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
  { value: 'green',  label: '초록',  bg: 'bg-green-500',  text: 'text-green-400',  border: 'border-green-500/40',  pill: 'bg-green-500/20 text-green-300 border-green-500/30' },
  { value: 'red',    label: '빨강',  bg: 'bg-red-500',    text: 'text-red-400',    border: 'border-red-500/40',    pill: 'bg-red-500/20 text-red-300 border-red-500/30' },
  { value: 'yellow', label: '노랑',  bg: 'bg-yellow-500', text: 'text-yellow-400', border: 'border-yellow-500/40', pill: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' },
  { value: 'purple', label: '보라',  bg: 'bg-purple-500', text: 'text-purple-400', border: 'border-purple-500/40', pill: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  { value: 'pink',   label: '분홍',  bg: 'bg-pink-500',   text: 'text-pink-400',   border: 'border-pink-500/40',   pill: 'bg-pink-500/20 text-pink-300 border-pink-500/30' },
  { value: 'orange', label: '주황',  bg: 'bg-orange-500', text: 'text-orange-400', border: 'border-orange-500/40', pill: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  { value: 'cyan',   label: '하늘',  bg: 'bg-cyan-500',   text: 'text-cyan-400',   border: 'border-cyan-500/40',   pill: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
];

const getColorStyle = (color: string) =>
  COLOR_OPTIONS.find(c => c.value === color) ?? COLOR_OPTIONS[0];

function toLocalDatetimeValue(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatKoreanDateTime(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth()+1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toLocalDateValue(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}

function formatEventTime(iso: string, allDay: boolean) {
  if (allDay) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number) {
  return new Date(year, month, 1).getDay();
}

type CalEvent = {
  id: string;
  title: string;
  description?: string;
  start: Date;
  end: Date;
  allDay: boolean;
  color: string;
  type: 'custom' | 'studio' | 'rental';
  sourceId?: number;
};

const BLANK_FORM = { title: '', description: '', start_date: '', end_date: '', all_day: false, color: 'blue' };

export default function AdminCalendar() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const [customEvents, setCustomEvents] = useState<any[]>([]);
  const [studioSchedules, setStudioSchedules] = useState<any[]>([]);
  const [equipmentRentals, setEquipmentRentals] = useState<any[]>([]);

  const [showStudio, setShowStudio] = useState(true);
  const [showRental, setShowRental] = useState(true);
  const [showCustom, setShowCustom] = useState(true);

  const [modal, setModal] = useState<{ mode: 'create' | 'edit' | 'view'; event?: CalEvent; prefillDate?: Date } | null>(null);
  const [form, setForm] = useState(BLANK_FORM);
  const [saving, setSaving] = useState(false);

  const [dayPopover, setDayPopover] = useState<{ date: Date; events: CalEvent[] } | null>(null);

  const fetchAll = useCallback(async () => {
    const [{ data: ce }, { data: ss }, { data: er }] = await Promise.all([
      supabase.from('calendar_events').select('*').order('start_date'),
      supabase.from('studio_schedules').select('*').order('usage_start_time'),
      supabase.from('equipment_rentals').select('*, users:student_id(name)').order('start_date'),
    ]);
    setCustomEvents(ce || []);
    setStudioSchedules(ss || []);
    setEquipmentRentals(er || []);
  }, []);

  useEffect(() => { if (userInfo) fetchAll(); }, [userInfo, fetchAll]);

  const allEvents = useMemo<CalEvent[]>(() => {
    const events: CalEvent[] = [];

    if (showCustom) {
      for (const e of customEvents) {
        events.push({ id: `c-${e.id}`, title: e.title, description: e.description, start: new Date(e.start_date), end: new Date(e.end_date), allDay: e.all_day, color: e.color || 'blue', type: 'custom', sourceId: e.id });
      }
    }

    if (showStudio) {
      for (const s of studioSchedules) {
        events.push({ id: `s-${s.id}`, title: `📷 ${s.schedule_name}`, description: `예약 기간: ${formatKoreanDateTime(s.usage_start_time)} ~ ${formatKoreanDateTime(s.usage_end_time)}\n신청 기간: ${formatKoreanDateTime(s.apply_start_time)} ~ ${formatKoreanDateTime(s.apply_end_time)}`, start: new Date(s.usage_start_time), end: new Date(s.usage_end_time), allDay: false, color: 'indigo', type: 'studio', sourceId: s.id });
      }
    }

    if (showRental) {
      for (const r of equipmentRentals) {
        if (r.status === '거절됨') continue;
        const name = r.users?.name || r.student_id;
        events.push({ id: `r-${r.id}`, title: `📦 ${r.equipment_codes || '기자재'}`, description: `${name} · ${r.status}`, start: new Date(r.start_date), end: new Date(r.end_date), allDay: false, color: r.status === '승인됨' ? 'emerald' : 'orange', type: 'rental', sourceId: r.id });
      }
    }

    return events;
  }, [customEvents, studioSchedules, equipmentRentals, showStudio, showRental, showCustom]);

  function getEventsForDay(day: Date): CalEvent[] {
    return allEvents.filter(e => {
      const s = new Date(e.start); s.setHours(0,0,0,0);
      const en = new Date(e.end); en.setHours(23,59,59,999);
      const d = new Date(day); d.setHours(12,0,0,0);
      return d >= s && d <= en;
    });
  }

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
    setDayPopover(null);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
    setDayPopover(null);
  }
  function goToday() { setViewYear(today.getFullYear()); setViewMonth(today.getMonth()); setDayPopover(null); }

  function openCreate(prefillDate?: Date) {
    const base = prefillDate || new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateStr = `${base.getFullYear()}-${pad(base.getMonth()+1)}-${pad(base.getDate())}`;
    setForm({ ...BLANK_FORM, start_date: `${dateStr}T09:00`, end_date: `${dateStr}T18:00` });
    setModal({ mode: 'create', prefillDate: prefillDate });
    setDayPopover(null);
  }

  function openEdit(ev: CalEvent) {
    if (ev.type !== 'custom') return;
    setForm({ title: ev.title, description: ev.description || '', start_date: toLocalDatetimeValue(ev.start.toISOString()), end_date: toLocalDatetimeValue(ev.end.toISOString()), all_day: ev.allDay, color: ev.color });
    setModal({ mode: 'edit', event: ev });
    setDayPopover(null);
  }

  function openView(ev: CalEvent) {
    setModal({ mode: 'view', event: ev });
    setDayPopover(null);
  }

  async function handleSave() {
    if (!form.title.trim() || !form.start_date || !form.end_date) return;
    setSaving(true);
    const payload = { title: form.title.trim(), description: form.description || null, start_date: new Date(form.start_date).toISOString(), end_date: new Date(form.end_date).toISOString(), all_day: form.all_day, color: form.color };
    if (modal?.mode === 'edit' && modal.event?.sourceId) {
      await supabase.from('calendar_events').update(payload).eq('id', modal.event.sourceId);
    } else {
      await supabase.from('calendar_events').insert([payload]);
    }
    await fetchAll();
    setSaving(false);
    setModal(null);
  }

  async function handleDelete(ev: CalEvent) {
    if (!ev.sourceId || ev.type !== 'custom') return;
    if (!confirm(`"${ev.title}" 일정을 삭제할까요?`)) return;
    await supabase.from('calendar_events').delete().eq('id', ev.sourceId);
    await fetchAll();
    setModal(null);
  }

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDow = getFirstDayOfWeek(viewYear, viewMonth);
  const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;

  const MONTH_KO = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];
  const DOW = ['일','월','화','수','목','금','토'];

  function getPillStyle(color: string) {
    const map: Record<string, string> = {
      blue: 'bg-blue-500/25 text-blue-300 border-blue-500/40',
      green: 'bg-green-500/25 text-green-300 border-green-500/40',
      red: 'bg-red-500/25 text-red-300 border-red-500/40',
      yellow: 'bg-yellow-500/25 text-yellow-200 border-yellow-500/40',
      purple: 'bg-purple-500/25 text-purple-300 border-purple-500/40',
      pink: 'bg-pink-500/25 text-pink-300 border-pink-500/40',
      orange: 'bg-orange-500/25 text-orange-300 border-orange-500/40',
      cyan: 'bg-cyan-500/25 text-cyan-300 border-cyan-500/40',
      indigo: 'bg-indigo-500/25 text-indigo-300 border-indigo-500/40',
      emerald: 'bg-emerald-500/25 text-emerald-300 border-emerald-500/40',
    };
    return map[color] ?? map['blue'];
  }

  function getDotStyle(color: string) {
    const map: Record<string, string> = {
      blue: 'bg-blue-400', green: 'bg-green-400', red: 'bg-red-400', yellow: 'bg-yellow-400',
      purple: 'bg-purple-400', pink: 'bg-pink-400', orange: 'bg-orange-400', cyan: 'bg-cyan-400',
      indigo: 'bg-indigo-400', emerald: 'bg-emerald-400',
    };
    return map[color] ?? 'bg-blue-400';
  }

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans">
      {/* 헤더 */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Calendar className="w-6 h-6 text-amber-500" /> 일정 캘린더
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">스튜디오·기자재 예약 및 직접 등록 일정을 한눈에 확인합니다.</p>
        </div>
        <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" className="px-3 py-2 text-xs font-bold text-blue-400 bg-blue-500/10 border border-blue-500/20 rounded-xl flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4" /> 학생
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 py-2 rounded-xl flex items-center gap-3 truncate">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 py-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl">로그아웃</button>
        </div>
      </header>

      <div>
        {/* 컨트롤 바 */}
        <div className="flex flex-col sm:flex-row gap-3 mb-5 items-start sm:items-center justify-between">
          {/* 월 네비게이션 */}
          <div className="flex items-center gap-2">
            <button onClick={prevMonth} className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 transition border border-neutral-700"><ChevronLeft className="w-4 h-4" /></button>
            <button onClick={goToday} className="px-3 py-1.5 text-xs font-bold rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 transition">오늘</button>
            <button onClick={nextMonth} className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 transition border border-neutral-700"><ChevronRight className="w-4 h-4" /></button>
            <span className="text-lg font-bold text-neutral-100 ml-2">{viewYear}년 {MONTH_KO[viewMonth]}</span>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            {/* 필터 토글 */}
            <button onClick={() => setShowStudio(v => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition ${showStudio ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' : 'bg-neutral-800 text-neutral-500 border-neutral-700'}`}>
              <Camera className="w-3.5 h-3.5" /> 스튜디오
            </button>
            <button onClick={() => setShowRental(v => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition ${showRental ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-neutral-800 text-neutral-500 border-neutral-700'}`}>
              <Truck className="w-3.5 h-3.5" /> 기자재
            </button>
            <button onClick={() => setShowCustom(v => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition ${showCustom ? 'bg-blue-500/20 text-blue-300 border-blue-500/40' : 'bg-neutral-800 text-neutral-500 border-neutral-700'}`}>
              <Tag className="w-3.5 h-3.5" /> 직접 등록
            </button>
            {/* 일정 추가 */}
            <button onClick={() => openCreate()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-500 text-white border border-blue-500 transition">
              <Plus className="w-3.5 h-3.5" /> 일정 추가
            </button>
          </div>
        </div>

        {/* 캘린더 그리드 */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
          {/* 요일 헤더 */}
          <div className="grid grid-cols-7 border-b border-neutral-800">
            {DOW.map((d, i) => (
              <div key={d} className={`py-2.5 text-center text-xs font-bold ${i === 0 ? 'text-red-400' : i === 6 ? 'text-blue-400' : 'text-neutral-400'}`}>{d}</div>
            ))}
          </div>

          {/* 날짜 셀 */}
          <div className="grid grid-cols-7">
            {Array.from({ length: totalCells }).map((_, idx) => {
              const dayNum = idx - firstDow + 1;
              const isCurrentMonth = dayNum >= 1 && dayNum <= daysInMonth;
              const cellDate = new Date(viewYear, viewMonth, dayNum);
              const isToday = isCurrentMonth && isSameDay(cellDate, today);
              const events = isCurrentMonth ? getEventsForDay(cellDate) : [];
              const dow = idx % 7;
              const MAX_VISIBLE = 3;

              return (
                <div
                  key={idx}
                  onClick={() => {
                    if (!isCurrentMonth) return;
                    if (events.length > 0) setDayPopover({ date: cellDate, events });
                    else openCreate(cellDate);
                  }}
                  className={`min-h-[90px] md:min-h-[110px] p-1.5 border-b border-r transition cursor-pointer relative
                    ${isToday ? 'border-blue-500/60 bg-blue-500/5 z-10 shadow-[inset_0_0_0_1.5px_rgba(99,102,241,0.5)]' : 'border-neutral-800'}
                    ${isCurrentMonth && !isToday ? 'hover:bg-neutral-800/60' : ''}
                    ${!isCurrentMonth ? 'opacity-30 cursor-default' : ''}
                    ${idx >= totalCells - 7 ? 'border-b-0' : ''}
                    ${(idx + 1) % 7 === 0 ? 'border-r-0' : ''}`}
                >
                  {/* 날짜 숫자 */}
                  <div className="flex justify-between items-start mb-1">
                    <span className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full
                      ${isToday ? 'ring-2 ring-blue-500 text-blue-400' : dow === 0 ? 'text-red-400' : dow === 6 ? 'text-blue-400' : 'text-neutral-300'}`}>
                      {isCurrentMonth ? dayNum : ''}
                    </span>
                    {isCurrentMonth && (
                      <button
                        onClick={e => { e.stopPropagation(); openCreate(cellDate); }}
                        className="opacity-0 group-hover:opacity-100 hover:!opacity-100 w-5 h-5 flex items-center justify-center rounded text-neutral-500 hover:text-blue-400 hover:bg-blue-500/10 transition"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {/* 이벤트 pills */}
                  <div className="flex flex-col gap-0.5">
                    {events.slice(0, MAX_VISIBLE).map(ev => (
                      <button
                        key={ev.id}
                        onClick={e => { e.stopPropagation(); openView(ev); }}
                        className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-semibold leading-tight truncate border ${getPillStyle(ev.color)} transition hover:brightness-125`}
                      >
                        {!ev.allDay && <span className="opacity-70 mr-1">{formatEventTime(ev.start.toISOString(), ev.allDay)}</span>}
                        {ev.title}
                      </button>
                    ))}
                    {events.length > MAX_VISIBLE && (
                      <button
                        onClick={e => { e.stopPropagation(); setDayPopover({ date: cellDate, events }); }}
                        className="text-[10px] text-neutral-400 hover:text-neutral-200 font-semibold px-1.5 py-0.5 text-left transition"
                      >
                        +{events.length - MAX_VISIBLE}개 더보기
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 이번 달 일정 리스트 */}
        <div className="mt-6">
          <h3 className="text-sm font-bold text-neutral-300 mb-3">{MONTH_KO[viewMonth]} 전체 일정</h3>
          {(() => {
            const monthEvents = allEvents
              .filter(e => {
                const s = new Date(e.start); const en = new Date(e.end);
                const mStart = new Date(viewYear, viewMonth, 1);
                const mEnd = new Date(viewYear, viewMonth + 1, 0, 23, 59, 59);
                return s <= mEnd && en >= mStart;
              })
              .sort((a, b) => a.start.getTime() - b.start.getTime());

            if (monthEvents.length === 0) return (
              <div className="text-center py-8 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl">이번 달 일정이 없습니다.</div>
            );

            return (
              <div className="flex flex-col gap-2">
                {monthEvents.map(ev => (
                  <button key={ev.id} onClick={() => openView(ev)}
                    className="flex items-center gap-3 p-3 bg-neutral-900 border border-neutral-800 rounded-xl hover:bg-neutral-800 transition text-left w-full">
                    <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${getDotStyle(ev.color)}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-neutral-100 truncate">{ev.title}</p>
                      {ev.description && <p className="text-xs text-neutral-500 truncate mt-0.5">{ev.description}</p>}
                    </div>
                    <div className="text-xs text-neutral-500 shrink-0 text-right">
                      <p>{toLocalDateValue(ev.start.toISOString())}</p>
                      {!ev.allDay && <p>{formatEventTime(ev.start.toISOString(), false)} ~ {formatEventTime(ev.end.toISOString(), false)}</p>}
                    </div>
                    {ev.type === 'custom' && <Edit2 className="w-3.5 h-3.5 text-neutral-600 shrink-0" />}
                  </button>
                ))}
              </div>
            );
          })()}
        </div>
      </div>

      {/* 날짜 팝오버 (해당 날 이벤트 목록) */}
      {dayPopover && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setDayPopover(null)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-sm shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center px-5 pt-5 pb-3 border-b border-neutral-800">
              <span className="font-bold text-neutral-100">
                {dayPopover.date.getMonth()+1}월 {dayPopover.date.getDate()}일 일정 ({dayPopover.events.length})
              </span>
              <div className="flex gap-2">
                <button onClick={() => { openCreate(dayPopover.date); }} className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition"><Plus className="w-3 h-3" />추가</button>
                <button onClick={() => setDayPopover(null)} className="p-1.5 rounded-lg hover:bg-neutral-800"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="p-4 flex flex-col gap-2 max-h-80 overflow-y-auto">
              {dayPopover.events.map(ev => (
                <button key={ev.id} onClick={() => openView(ev)}
                  className={`w-full text-left flex items-center gap-3 p-3 rounded-xl border transition hover:brightness-110 ${getPillStyle(ev.color)}`}>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">{ev.title}</p>
                    {!ev.allDay && <p className="text-[11px] opacity-70 mt-0.5">{formatEventTime(ev.start.toISOString(), false)} ~ {formatEventTime(ev.end.toISOString(), false)}</p>}
                    {ev.description && <p className="text-[11px] opacity-60 mt-0.5 truncate">{ev.description}</p>}
                  </div>
                  {ev.type === 'custom' && <Edit2 className="w-3.5 h-3.5 shrink-0 opacity-60" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 이벤트 상세 / 수정 / 생성 모달 */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setModal(null)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
            {/* 모달 헤더 */}
            <div className="flex justify-between items-center px-6 pt-5 pb-4 border-b border-neutral-800">
              <h3 className="text-base font-bold text-neutral-100">
                {modal.mode === 'create' ? '일정 추가' : modal.mode === 'edit' ? '일정 수정' : '일정 상세'}
              </h3>
              <div className="flex gap-2 items-center">
                {modal.mode === 'view' && modal.event?.type === 'custom' && (
                  <>
                    <button onClick={() => openEdit(modal.event!)} className="p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-blue-400 transition"><Edit2 className="w-4 h-4" /></button>
                    <button onClick={() => handleDelete(modal.event!)} className="p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-red-400 transition"><Trash2 className="w-4 h-4" /></button>
                  </>
                )}
                <button onClick={() => setModal(null)} className="p-1.5 rounded-lg hover:bg-neutral-800"><X className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="px-6 py-5 flex flex-col gap-4">
              {modal.mode === 'view' && modal.event ? (
                /* 상세 보기 */
                <div className="flex flex-col gap-3">
                  <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-bold w-fit border ${getPillStyle(modal.event.color)}`}>
                    <div className={`w-2 h-2 rounded-full ${getDotStyle(modal.event.color)}`} />
                    {modal.event.title}
                  </div>
                  {modal.event.description && (
                    <p className="text-sm text-neutral-400 bg-neutral-800/50 p-3 rounded-xl border border-neutral-800 whitespace-pre-wrap">{modal.event.description}</p>
                  )}
                  <div className="text-xs text-neutral-500 bg-neutral-800/50 p-3 rounded-xl border border-neutral-800 flex flex-col gap-1">
                    <p><span className="text-neutral-400 font-semibold">시작</span> {modal.event.start.toLocaleString('ko-KR')}</p>
                    <p><span className="text-neutral-400 font-semibold">종료</span> {modal.event.end.toLocaleString('ko-KR')}</p>
                    {modal.event.allDay && <p className="text-neutral-400 font-semibold">종일</p>}
                    <p><span className="text-neutral-400 font-semibold">유형</span> {modal.event.type === 'studio' ? '스튜디오' : modal.event.type === 'rental' ? '기자재 대여' : '커스텀'}</p>
                  </div>
                  {modal.event.type !== 'custom' && (
                    <p className="text-xs text-neutral-600">※ 연동된 일정입니다. 해당 관리 페이지에서 수정하세요.</p>
                  )}
                </div>
              ) : (
                /* 생성 / 수정 폼 */
                <>
                  <div>
                    <label className="text-xs font-semibold text-neutral-400 mb-1.5 block">제목 *</label>
                    <input type="text" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-sm text-neutral-100 outline-none focus:border-blue-500 transition"
                      placeholder="일정 제목" autoFocus />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-400 mb-1.5 block">설명</label>
                    <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-sm text-neutral-100 outline-none focus:border-blue-500 transition resize-none"
                      placeholder="내용 (선택)" />
                  </div>

                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="allday" checked={form.all_day} onChange={e => setForm(f => ({ ...f, all_day: e.target.checked }))} className="accent-blue-500" />
                    <label htmlFor="allday" className="text-xs text-neutral-400 font-semibold cursor-pointer">종일</label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-neutral-400 mb-1.5 block">시작 *</label>
                      <input type={form.all_day ? 'date' : 'datetime-local'} value={form.all_day ? form.start_date.slice(0,10) : form.start_date}
                        onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))}
                        className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-xs text-neutral-100 outline-none focus:border-blue-500 transition" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-neutral-400 mb-1.5 block">종료 *</label>
                      <input type={form.all_day ? 'date' : 'datetime-local'} value={form.all_day ? form.end_date.slice(0,10) : form.end_date}
                        onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}
                        className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-2.5 text-xs text-neutral-100 outline-none focus:border-blue-500 transition" />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-400 mb-2 block">색상</label>
                    <div className="flex flex-wrap gap-2">
                      {COLOR_OPTIONS.map(c => (
                        <button key={c.value} onClick={() => setForm(f => ({ ...f, color: c.value }))}
                          className={`w-7 h-7 rounded-full ${c.bg} transition ring-2 ring-offset-2 ring-offset-neutral-900 ${form.color === c.value ? 'ring-white' : 'ring-transparent'}`}
                          title={c.label} />
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button onClick={() => setModal(null)} className="flex-1 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-sm font-bold transition">취소</button>
                    <button onClick={handleSave} disabled={saving || !form.title.trim()}
                      className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition disabled:opacity-50">
                      {saving ? '저장 중…' : modal.mode === 'edit' ? '수정' : '추가'}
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
