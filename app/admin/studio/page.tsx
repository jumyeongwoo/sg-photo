"use client";
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { supabase } from '@/lib/supabase';
import ModifiedBadge from '@/components/admin/ModifiedBadge';
import { formatDateTimeClean, formatDateTimeWithSeconds, getRoleBadge } from '@/lib/utils';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import {
  CalendarDays, Search, ChevronDown, Share2,
  Clock, User, FileText, Plus, X, Edit, Trash2, Camera, CalendarPlus, FolderOpen, Users,
  GraduationCap, AlertTriangle, CheckCircle, Copy, Lightbulb, CalendarX // 🔥 아이콘 추가
} from 'lucide-react';

declare global {
  interface Window {
    Kakao?: {
      init: (key: string) => void;
      isInitialized: () => boolean;
      Share: { sendDefault: (settings: Record<string, unknown>) => void };
    };
  }
}

const KAKAO_JS_KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;

const toDatetimeLocal = (isoStr: string) => {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

// 예약 명단 정렬: 페널티 후순위는 무조건 맨 뒤, 그 안에서는 신청 시각 순
const compareByPriority = (a: any, b: any) => {
  if (!!a.isPenaltyDeprioritized !== !!b.isPenaltyDeprioritized) return a.isPenaltyDeprioritized ? 1 : -1;
  const timeA = a.created_at ? new Date(a.created_at).getTime() : a.id;
  const timeB = b.created_at ? new Date(b.created_at).getTime() : b.id;
  return timeA - timeB;
};

export default function StudioAdmin() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [reservations, setReservations] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [usersCache, setUsersCache] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [searchQuery, setSearchQuery] = useState('');

  const [schApplicantsModal, setSchApplicantsModal] = useState<any | null>(null);
  const [selectedRes, setSelectedRes] = useState<any | null>(null);
  const [isResFormOpen, setIsResFormOpen] = useState(false);
  const [isSchFormOpen, setIsSchFormOpen] = useState(false);

  // 야간 스케줄 자동 생성 — 월/화/수/목/금/토/일 중 고른 요일로 "다음주" 분을 한 번에 만듦. 기존 [야간] 스케줄들을
  // 보면 보통 월/수/금만 열어서 기본값을 그렇게 맞춤.
  const [isNightModalOpen, setIsNightModalOpen] = useState(false);
  const [nightDays, setNightDays] = useState<Record<string, boolean>>({ 월: true, 화: false, 수: true, 목: false, 금: true, 토: false, 일: false });
  const [isNightSubmitting, setIsNightSubmitting] = useState(false);
  const NIGHT_DAY_OPTIONS = [
    { key: '월', offset: 0 }, { key: '화', offset: 1 }, { key: '수', offset: 2 }, { key: '목', offset: 3 },
    { key: '금', offset: 4 }, { key: '토', offset: 5 }, { key: '일', offset: 6 },
  ] as const;
  const toggleNightDay = (key: string) => setNightDays(prev => ({ ...prev, [key]: !prev[key] }));
  const [nightAllowedGrade, setNightAllowedGrade] = useState<string[]>(['2', '3']);
  const [nightAllowedClass, setNightAllowedClass] = useState<string[]>(['전체']);
  const [nightIgnorePenalty, setNightIgnorePenalty] = useState(false);
  const toggleNightGrade = (g: string) => setNightAllowedGrade(prev => {
    if (g === '전체') return ['전체'];
    let next = prev.filter(x => x !== '전체');
    next = next.includes(g) ? next.filter(x => x !== g) : [...next, g];
    return next.length === 0 ? ['전체'] : next;
  });
  const toggleNightClass = (c: string) => setNightAllowedClass(prev => {
    if (c === '전체') return ['전체'];
    let next = prev.filter(x => x !== '전체');
    next = next.includes(c) ? next.filter(x => x !== c) : [...next, c];
    return next.length === 0 ? ['전체'] : next;
  });

  // 🔥 페널티 모달 상태 추가
  const [penaltyModal, setPenaltyModal] = useState({
    show: false, targets: [] as { name: string, studentId: string, role: string, deptInfo: string, currentPoints: number }[], reason: '', points: 1, isLoading: false
  });
  const [penaltyResultModal, setPenaltyResultModal] = useState({
    show: false, results: [] as { name: string, studentId: string, added: number, total: number }[]
  });
  const [suspendDates, setSuspendDates] = useState<Record<string, string>>({});
  const [suspending, setSuspending] = useState<Record<string, boolean>>({});
  const [suspendedUntil, setSuspendedUntil] = useState<Record<string, string>>({});
  // 페널티를 어느 예약에서 줬는지 (정지 시 그 예약의 스케줄부터 후순위 반영)
  const [penaltySourceResId, setPenaltySourceResId] = useState<number | null>(null);

  const applySuspend = async (studentId: string) => {
    const date = suspendDates[studentId];
    if (!date) return;
    setSuspending(prev => ({ ...prev, [studentId]: true }));
    const { data, error } = await supabase.from('users').update({ penalty_end_date: new Date(`${date}T23:59:59`).toISOString() }).eq('student_id', studentId).select('student_id');
    setSuspending(prev => ({ ...prev, [studentId]: false }));
    if (error || !data || data.length === 0) {
      setInfoAlert({ show: true, message: error ? `정지 적용에 실패했습니다.\n${error.message}` : `정지 적용에 실패했습니다.\n학번 ${studentId}에 해당하는 가입된 사용자를 찾을 수 없습니다.` });
      return;
    }
    // 정지 기간 안의 예약은 DB에서 자동으로 후순위가 되고(아직 끝나지 않은 스케줄),
    // 이미 끝난 스케줄에서 준 경우에도 그 스케줄부터 반영되도록 한 번 더 요청
    if (penaltySourceResId) {
      const { error: flagError } = await supabase.rpc('flag_studio_suspension_from_reservation', { p_student_id: studentId, p_reservation_id: penaltySourceResId });
      if (flagError) console.error('후순위 반영 실패:', flagError.message);
    }
    setSuspendedUntil(prev => ({ ...prev, [studentId]: date }));
    fetchData();
  };

  const [resFormData, setResFormData] = useState<any>({ id: null, schedule_id: '', studio_room: '', student_id: '', extra_equipment_codes: '', memo: '', status: '승인완료', created_at: '' });
  const [schFormData, setSchFormData] = useState<any>({ id: null, schedule_name: '', apply_start_time: '', apply_end_time: '', usage_start_time: '', usage_end_time: '', studio_room: '', allowed_grade: ['전체'], allowed_class: ['전체'], ignore_penalty: false });

  const [availableRooms, setAvailableRooms] = useState<string[]>([]);
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [repUser, setRepUser] = useState<any>(null);
  const [selectedAttendees, setSelectedAttendees] = useState<any[]>([]);
  const [isManualRep, setIsManualRep] = useState(false);
  const [manualRepInput, setManualRepInput] = useState('');
  const [extModel, setExtModel] = useState(0);
  const [extHair, setExtHair] = useState(0);
  const [extAssistant, setExtAssistant] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [infoAlert, setInfoAlert] = useState<{ show: boolean, message: string }>({ show: false, message: '' });

  const [now, setNow] = useState(new Date());

  // 시간 갱신
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);

  // 모달 스크롤 방지
  useEffect(() => {
    if (penaltyModal.show || penaltyResultModal.show) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [penaltyModal.show, penaltyResultModal.show]);

  // 2. 데이터 로드 및 리얼타임 동기화
  useEffect(() => {
    fetchData();
    const resChannel = supabase.channel('admin_realtime_studio_res').on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, fetchData).subscribe();
    const schChannel = supabase.channel('admin_realtime_studio_sch').on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, fetchData).subscribe();
    return () => { supabase.removeChannel(resChannel); supabase.removeChannel(schChannel); };
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const [resReq, schReq, usrReq] = await Promise.all([
      supabase.from('studio_reservations').select('*').order('id', { ascending: true }),
      supabase.from('studio_schedules').select('*').order('usage_start_time', { ascending: false }),
      supabase.from('users').select('name, student_id, grade, class_name, penalty_end_date')
    ]);
    setSchedules(schReq.data || []);
    setUsersCache(usrReq.data || []);
    const merged = (resReq.data || []).map(r => {
      const user = usrReq.data?.find(u => u.student_id === r.student_id) || null;
      // 예약을 넣을 때 정지 중이었는지 DB에 기록된 값 (정지가 풀려도 유지됨)
      const isPenaltyDeprioritized = !!r.penalty_deprioritized;
      return { ...r, schedule: schReq.data?.find(s => s.id === r.schedule_id) || null, user, isPenaltyDeprioritized };
    });
    setReservations(merged);
    setLoading(false);
  };

  const getScheduleStatus = (sch: any) => {
    const tNow = now.getTime();
    const aStart = new Date(sch.apply_start_time).getTime();
    const aEnd = new Date(sch.apply_end_time).getTime();
    const uStart = new Date(sch.usage_start_time).getTime();
    const uEnd = new Date(sch.usage_end_time).getTime(); 
    
    if (tNow < aStart) return { text: '예약 대기중', color: 'bg-neutral-500/20 text-neutral-400 border-neutral-500/40', solid: 'bg-neutral-500', bar: 'bg-neutral-500' };
    if (tNow >= aStart && tNow <= aEnd) return { text: '예약 진행중', color: 'bg-green-500/20 text-green-400 border-green-500/50 shadow-[0_0_10px_rgba(34,197,94,0.2)]', solid: 'bg-green-600 text-white', bar: 'bg-green-500' };
    if (tNow > aEnd && tNow < uStart) return { text: '예약 마감', color: 'bg-amber-500/20 text-amber-400 border-amber-500/40', solid: 'bg-amber-600 text-white', bar: 'bg-amber-500' };
    if (tNow > uEnd) return { text: '사용 종료', color: 'bg-red-500/10 text-red-400 border-red-500/30', solid: 'bg-red-600 text-white', bar: 'bg-red-500' };
    return { text: '사용 진행중', color: 'bg-blue-500/20 text-blue-400 border-blue-500/40 shadow-[0_0_10px_rgba(59,130,246,0.2)]', solid: 'bg-blue-600 text-white', bar: 'bg-blue-500' };
  };

  const getResStatusBadge = (status: string) => {
    if (status === '승인완료') return 'text-green-400';
    if (status === '거절됨') return 'text-red-400';
    if (status === '대기중') return 'text-amber-400';
    return 'text-blue-400';
  };

  // 신청자 칩 배경 — 상태별 색상을 칩 테두리/배경에도 입혀서 표 없이도 한눈에 구분되게 함.
  const getResChipClass = (status: string) => {
    if (status === '승인완료') return 'bg-green-500/10 border-green-500/30 hover:bg-green-500/20';
    if (status === '거절됨') return 'bg-red-500/10 border-red-500/30 hover:bg-red-500/20';
    if (status === '대기중') return 'bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/20';
    return 'bg-blue-500/10 border-blue-500/30 hover:bg-blue-500/20';
  };

  // 검색 및 필터링
  const ongoingSchedules = useMemo(() => schedules.filter(s => new Date(s.usage_end_time).getTime() > now.getTime()).sort((a, b) => new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime()), [schedules, now]);
  const filteredSchedules = useMemo(() => {
    return schedules.filter(sch => {
      const q = searchQuery.toLowerCase();
      const matchSchName = sch.schedule_name.toLowerCase().includes(q);
      const hasMatchingRes = reservations.some(r => r.schedule_id === sch.id && (r.user?.name?.toLowerCase().includes(q) || r.student_id.includes(q) || r.team_members?.toLowerCase().includes(q)));
      return matchSchName || hasMatchingRes;
    });
  }, [schedules, reservations, searchQuery]);

  // 예약 대장 목록은 페이지를 넘기는 대신, 한 주(월~일)에 사용하는 스케줄만 개수 상관없이 한 번에 보여줌.
  const getMonday = (d: Date) => {
    const day = d.getDay(); // 0=일 ~ 6=토
    const monday = new Date(d);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
    return monday;
  };
  // 월의 1일이 속한 주의 월요일을 1주차 기준으로 삼아 주차를 셈 (그 월요일이 전월이어도 1주차로 계산).
  const getWeekOfMonth = (monday: Date) => {
    const firstMonday = getMonday(new Date(monday.getFullYear(), monday.getMonth(), 1));
    return Math.round((monday.getTime() - firstMonday.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
  };

  const thisMonday = useMemo(() => getMonday(now), [now]);
  const schedulesInRange = useCallback((start: Date, end: Date) => schedules.filter(sch => {
    const t = new Date(sch.usage_start_time).getTime();
    return t >= start.getTime() && t <= end.getTime();
  }), [schedules]);
  // 이번 주 스케줄이 전부 "사용 종료"됐고 다음 주에 스케줄이 있으면, 기본값을 다음 주로 당겨서 보여줌.
  const autoWeekMonday = useMemo(() => {
    const thisEnd = new Date(thisMonday);
    thisEnd.setDate(thisMonday.getDate() + 6);
    thisEnd.setHours(23, 59, 59, 999);
    const thisWeekSchedules = schedulesInRange(thisMonday, thisEnd);
    const allEnded = thisWeekSchedules.length > 0 && thisWeekSchedules.every(sch => new Date(sch.usage_end_time).getTime() < now.getTime());
    if (!allEnded) return thisMonday;
    const nextMonday = new Date(thisMonday);
    nextMonday.setDate(thisMonday.getDate() + 7);
    const nextEnd = new Date(nextMonday);
    nextEnd.setDate(nextMonday.getDate() + 6);
    nextEnd.setHours(23, 59, 59, 999);
    return schedulesInRange(nextMonday, nextEnd).length > 0 ? nextMonday : thisMonday;
  }, [schedulesInRange, thisMonday, now]);

  const [selectedWeekMonday, setSelectedWeekMonday] = useState<Date | null>(null);
  const effectiveWeekMonday = selectedWeekMonday || autoWeekMonday;

  const weekRange = useMemo(() => {
    const start = new Date(effectiveWeekMonday);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }, [effectiveWeekMonday]);
  const weekLabel = `${effectiveWeekMonday.getMonth() + 1}월 ${getWeekOfMonth(effectiveWeekMonday)}주차 (${weekRange.start.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })} ~ ${weekRange.end.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })})`;
  const weekSchedules = useMemo(() => schedulesInRange(weekRange.start, weekRange.end), [schedulesInRange, weekRange]);

  // 검색 중에는 주 필터와 무관하게 전체 스케줄을 대상으로 보여줌.
  const isSearching = searchQuery.trim().length > 0;
  const displaySchedules = isSearching ? filteredSchedules : weekSchedules;

  // 사용일이 가까운 스케줄이 위로, 사용이 끝난 스케줄은 아래로 가라앉도록 정렬.
  const sortedDisplaySchedules = useMemo(() => {
    return [...displaySchedules].sort((a, b) => {
      const aEnded = new Date(a.usage_end_time).getTime() < now.getTime();
      const bEnded = new Date(b.usage_end_time).getTime() < now.getTime();
      if (aEnded !== bEnded) return aEnded ? 1 : -1;
      return new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime();
    });
  }, [displaySchedules, now]);

  // 스케줄 이름 맨 앞 "[야간]", "[실습]" 같은 괄호 구분을 그대로 그룹 제목으로 씀 — 구분이 없으면 "기타"로 묶음.
  const scheduleCategoryOf = (name: string) => name.match(/^\[([^\]]+)\]/)?.[1] || '기타';
  const groupedWeekSchedules = useMemo(() => {
    const groups = new Map<string, any[]>();
    sortedDisplaySchedules.forEach(sch => {
      const cat = scheduleCategoryOf(sch.schedule_name);
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push(sch);
    });
    return Array.from(groups.entries());
  }, [sortedDisplaySchedules]);

  // 예약이 있는 월/주만 골라서 주차 선택 모달에 보여줌.
  const availableWeeks = useMemo(() => {
    const map = new Map<string, Date>();
    schedules.forEach(sch => {
      const monday = getMonday(new Date(sch.usage_start_time));
      map.set(monday.toISOString(), monday);
    });
    return Array.from(map.values()).sort((a, b) => a.getTime() - b.getTime());
  }, [schedules]);
  const availableMonths = useMemo(() => {
    const map = new Map<string, Date[]>();
    availableWeeks.forEach(monday => {
      const key = `${monday.getFullYear()}-${monday.getMonth()}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(monday);
    });
    return Array.from(map.entries())
      .map(([key, weeks]) => ({ key, year: weeks[0].getFullYear(), month: weeks[0].getMonth(), weeks }))
      .sort((a, b) => a.year - b.year || a.month - b.month);
  }, [availableWeeks]);

  const [isWeekPickerOpen, setIsWeekPickerOpen] = useState(false);
  const [pickerMonthKey, setPickerMonthKey] = useState<string | null>(null);
  const openWeekPicker = () => {
    const currentKey = `${effectiveWeekMonday.getFullYear()}-${effectiveWeekMonday.getMonth()}`;
    const hasCurrentMonth = availableMonths.some(m => m.key === currentKey);
    setPickerMonthKey(hasCurrentMonth ? currentKey : (availableMonths[availableMonths.length - 1]?.key ?? null));
    setIsWeekPickerOpen(true);
  };

  const parseMulti = (val: string) => val ? val.split(',').map(s => s.trim()).filter(Boolean) : ['전체'];

  // 🔥 페널티 제어 로직 추가
  const openPenaltyModal = async (item: any) => {
    setPenaltySourceResId(item?.id ?? null);
    const rawTargets: { name: string, studentId: string, role: string }[] = [{ name: item.user?.name || item.student_id, studentId: item.student_id, role: '신청자' }];
    if (item.team_members) {
      item.team_members.split(/[,/]/).forEach((m: string) => {
        const match = m.match(/(.+?)\s*\((.+?)\)/);
        if (match && !match[2].trim().includes('외부') && !rawTargets.some(t => t.studentId === match[2].trim())) {
          rawTargets.push({ name: match[1].trim(), studentId: match[2].trim(), role: '인원' });
        }
      });
    }
    const studentIds = rawTargets.map(t => t.studentId);
    const [{ data: usersData }, { data: penaltiesData }] = await Promise.all([
      supabase.from('users').select('student_id, grade, class_name').in('student_id', studentIds),
      supabase.from('penalties').select('student_id, points').in('student_id', studentIds),
    ]);
    const pointsMap = new Map<string, number>();
    (penaltiesData || []).forEach(p => pointsMap.set(p.student_id, (pointsMap.get(p.student_id) || 0) + (Number(p.points) || 0)));
    setPenaltyModal({
      show: true, reason: '', points: 1, isLoading: false,
      targets: rawTargets.map(t => {
        const matchUser = usersData?.find(u => u.student_id === t.studentId);
        return {
          ...t,
          deptInfo: matchUser ? (matchUser.grade && matchUser.class_name ? `${matchUser.grade}학년 ${matchUser.class_name}반` : (matchUser.grade ? `${matchUser.grade}학년` : (matchUser.class_name ? `${matchUser.class_name}반` : '정보 없음'))) : '미가입/정보없음',
          currentPoints: Math.max(0, pointsMap.get(t.studentId) || 0),
        };
      })
    });
  };

  const executePenalty = async () => {
    if (!penaltyModal.reason.trim()) { setInfoAlert({ show: true, message: "페널티 사유를 입력해주세요." }); return; }
    setPenaltyModal(prev => ({ ...prev, isLoading: true }));
    
    const results = [];
    const pointsToApply = Number(penaltyModal.points);
    const reasonText = penaltyModal.reason.trim();
    
    for (const target of penaltyModal.targets) {
      try {
        const response = await fetch('/api/penalties', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_id: target.studentId,
            points: pointsToApply,
            reason: reasonText
          })
        });

        if (response.ok) {
          const resData = await response.json();
          results.push({ 
            name: target.name, 
            studentId: target.studentId, 
            added: pointsToApply, 
            total: resData.finalPoints 
          });

        } else {
          console.error(`학번 ${target.studentId} 페널티 부과 실패`);
        }
      } catch (err) {
        console.error(err);
      }
    }
    
    setPenaltyModal({ show: false, targets: [], reason: '', points: 1, isLoading: false });
    setPenaltyResultModal({ show: true, results });
  };

  // 3. 스케줄 제어
  const handleOpenSchForm = (sch: any = null) => {
    if (sch) {
      setSchFormData({ id: sch.id, schedule_name: sch.schedule_name, apply_start_time: toDatetimeLocal(sch.apply_start_time), apply_end_time: toDatetimeLocal(sch.apply_end_time), usage_start_time: toDatetimeLocal(sch.usage_start_time), usage_end_time: toDatetimeLocal(sch.usage_end_time), studio_room: sch.studio_room || '', allowed_grade: parseMulti(sch.allowed_grade), allowed_class: parseMulti(sch.allowed_class), ignore_penalty: sch.ignore_penalty || false });
    } else {
      setSchFormData({ id: null, schedule_name: '', apply_start_time: '', apply_end_time: '', usage_start_time: '', usage_end_time: '', studio_room: '4호실, 5호실, 6호실, 7호실, 8호실, 9호실, 0호실', allowed_grade: ['전체'], allowed_class: ['전체'], ignore_penalty: false });
    }
    setIsSchFormOpen(true);
  };

  const handleDuplicateSch = (sch: any) => {
    setSchFormData({ id: null, schedule_name: `${sch.schedule_name} (사본)`, apply_start_time: toDatetimeLocal(sch.apply_start_time), apply_end_time: toDatetimeLocal(sch.apply_end_time), usage_start_time: toDatetimeLocal(sch.usage_start_time), usage_end_time: toDatetimeLocal(sch.usage_end_time), studio_room: sch.studio_room || '', allowed_grade: parseMulti(sch.allowed_grade), allowed_class: parseMulti(sch.allowed_class), ignore_penalty: sch.ignore_penalty || false });
    setIsSchFormOpen(true);
  };

  const toggleGrade = (g: string) => { setSchFormData((prev: any) => { let next = [...prev.allowed_grade]; if (g === '전체') return { ...prev, allowed_grade: ['전체'] }; next = next.filter(x => x !== '전체'); if (next.includes(g)) next = next.filter(x => x !== g); else next.push(g); if (next.length === 0) next = ['전체']; return { ...prev, allowed_grade: next }; }); };
  const toggleClass = (c: string) => { setSchFormData((prev: any) => { let next = [...prev.allowed_class]; if (c === '전체') return { ...prev, allowed_class: ['전체'] }; next = next.filter(x => x !== '전체'); if (next.includes(c)) next = next.filter(x => x !== c); else next.push(c); if (next.length === 0) next = ['전체']; return { ...prev, allowed_class: next }; }); };

  const handleSaveSch = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const payload = { 
      schedule_name: schFormData.schedule_name, 
      apply_start_time: new Date(schFormData.apply_start_time).toISOString(), 
      apply_end_time: new Date(schFormData.apply_end_time).toISOString(), 
      usage_start_time: new Date(schFormData.usage_start_time).toISOString(), 
      usage_end_time: new Date(schFormData.usage_end_time).toISOString(), 
      studio_room: schFormData.studio_room, 
      allowed_grade: schFormData.allowed_grade.join(', '), 
      allowed_class: schFormData.allowed_class.join(', '), 
      ignore_penalty: schFormData.ignore_penalty 
    };

    if (schFormData.id) {
      await supabase.from('studio_schedules').update(payload).eq('id', schFormData.id);
    } else {
      await supabase.from('studio_schedules').insert([payload]);

      try {
        let targetUsers = usersCache;
        if (!schFormData.allowed_grade.includes('전체')) {
          targetUsers = targetUsers.filter(u => schFormData.allowed_grade.includes(String(u.grade)));
        }
        if (!schFormData.allowed_class.includes('전체')) {
          targetUsers = targetUsers.filter(u => schFormData.allowed_class.includes(String(u.class_name)));
        }
        
        const targetIds = targetUsers.map(u => u.student_id);

        if (targetIds.length > 0) {
          await fetch('/api/send-notification', { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ 
              title: "📅 스튜디오 예약 신청 오픈",
              body: `[${schFormData.schedule_name}] 예약 신청이 시작되었습니다.\n앱에서 신청 기간을 확인하고 예약해주세요.`,
              targetStudentIds: targetIds 
            }) 
          });
        }
      } catch (err) {
        console.error("푸시 알림 발송 중 오류 발생:", err);
      }
    }

    setIsSubmitting(false); setIsSchFormOpen(false); fetchData();
  };

  const handleDeleteSch = async (id: number) => {
    if (!window.confirm('이 스케줄을 삭제하시겠습니까?\n스케줄에 포함된 모든 예약 내역도 함께 삭제될 수 있습니다.')) return;
    await supabase.from('studio_schedules').delete().eq('id', id); fetchData();
  };

  // 지금까지의 [야간] 스케줄 패턴 — 신청은 전주 토요일 오후 2시부터 이용일 전날 오후 2시까지,
  // 사용시간은 오후 6시~9시, 2·3학년 대상. 이 패턴 그대로 "다음주" 선택한 요일들을 한 번에 만듦.
  const setClockTime = (base: Date, hour: number) => { const d = new Date(base); d.setHours(hour, 0, 0, 0); return d; };

  const handleGenerateNightSchedules = async () => {
    const selectedDays = NIGHT_DAY_OPTIONS.filter(d => nightDays[d.key]);
    if (selectedDays.length === 0) { setInfoAlert({ show: true, message: '요일을 하나 이상 선택해주세요.' }); return; }
    setIsNightSubmitting(true);

    const today = new Date();
    const dow = today.getDay(); // 0=일 ~ 6=토
    const thisMonday = new Date(today);
    thisMonday.setHours(0, 0, 0, 0);
    thisMonday.setDate(today.getDate() + (dow === 0 ? -6 : 1 - dow));
    const nextMonday = new Date(thisMonday);
    nextMonday.setDate(thisMonday.getDate() + 7);

    // 신청 시작 시각(다음주 월요일 기준 전주 토요일 오후 2시)은 요일과 무관하게 전부 동일함.
    const applyStartDate = new Date(nextMonday);
    applyStartDate.setDate(nextMonday.getDate() - 2);
    const applyStartIso = setClockTime(applyStartDate, 14).toISOString();

    const payloads = selectedDays.map(d => {
      const usageDate = new Date(nextMonday);
      usageDate.setDate(nextMonday.getDate() + d.offset);
      const applyEndDate = new Date(usageDate);
      applyEndDate.setDate(usageDate.getDate() - 1);
      return {
        schedule_name: `[야간] ${d.key}요일 (${usageDate.getMonth() + 1}/${usageDate.getDate()})`,
        apply_start_time: applyStartIso,
        apply_end_time: setClockTime(applyEndDate, 14).toISOString(),
        usage_start_time: setClockTime(usageDate, 18).toISOString(),
        usage_end_time: setClockTime(usageDate, 21).toISOString(),
        studio_room: '4호실, 5호실, 6호실, 7호실, 8호실, 9호실, 0호실',
        allowed_grade: nightAllowedGrade.join(', '),
        allowed_class: nightAllowedClass.join(', '),
        ignore_penalty: nightIgnorePenalty,
      };
    });

    const { error } = await supabase.from('studio_schedules').insert(payloads);
    if (error) {
      setInfoAlert({ show: true, message: `야간 스케줄 생성에 실패했습니다.\n${error.message}` });
      setIsNightSubmitting(false);
      return;
    }

    try {
      let targetUsers = usersCache;
      if (!nightAllowedGrade.includes('전체')) targetUsers = targetUsers.filter(u => nightAllowedGrade.includes(String(u.grade)));
      if (!nightAllowedClass.includes('전체')) targetUsers = targetUsers.filter(u => nightAllowedClass.includes(String(u.class_name)));
      const targetIds = targetUsers.map(u => u.student_id);
      if (targetIds.length > 0) {
        await fetch('/api/send-notification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: '📅 야간 스튜디오 예약 신청 오픈',
            body: `다음주 야간 스케줄(${payloads.map(p => p.schedule_name.replace('[야간] ', '')).join(', ')}) 신청이 시작되었습니다.\n앱에서 신청 기간을 확인하고 예약해주세요.`,
            targetStudentIds: targetIds
          })
        });
      }
    } catch (err) {
      console.error('푸시 알림 발송 중 오류 발생:', err);
    }

    setIsNightSubmitting(false);
    setIsNightModalOpen(false);
    fetchData();
  };

  // 해당 주차 스케줄을 학년별로 묶어서 카카오톡으로 공유 — 공유 전에 어느 학년(구분) 스케줄만
  // 보낼지 고를 수 있게 하고, 신청/사용 시간을 보기 쉽게 구성함.
  const [isKakaoSdkReady, setIsKakaoSdkReady] = useState(false);
  const handleKakaoSdkLoad = () => {
    if (!window.Kakao || !KAKAO_JS_KEY) return;
    if (!window.Kakao.isInitialized()) window.Kakao.init(KAKAO_JS_KEY);
    setIsKakaoSdkReady(true);
  };

  // allowed_grade는 "2, 3"처럼 여러 학년이 콤마로 묶여 저장됨 — "전체"는 모든 학년에 해당.
  const parseGrades = (raw: string) => {
    const trimmed = (raw || '').trim();
    if (!trimmed || trimmed === '전체') return ['전체'];
    return trimmed.split(',').map(s => s.trim()).filter(Boolean);
  };
  // 학년 선택지에서 특정 학년(key)을 골랐을 때, 그 학년이 포함된 스케줄(예: "2, 3" 선택지의 2)과
  // "전체" 스케줄을 모두 포함시킴.
  const matchesShareGrade = (sch: any, key: string) => {
    const grades = parseGrades(sch.allowed_grade);
    return grades.includes('전체') || grades.includes(key);
  };

  const SHARE_GRADE_OPTIONS = [
    { key: '1', label: '1학년' }, { key: '2', label: '2학년' }, { key: '3', label: '3학년' }, { key: '4', label: '4학년' },
    { key: '전체', label: '전체 학년' },
  ];

  const [isKakaoShareModalOpen, setIsKakaoShareModalOpen] = useState(false);
  const [shareGradeGroups, setShareGradeGroups] = useState<{ key: string, label: string, count: number }[]>([]);
  const [selectedShareGrades, setSelectedShareGrades] = useState<string[]>([]);

  const openKakaoShareModal = () => {
    if (weekSchedules.length === 0) {
      setInfoAlert({ show: true, message: '공유할 스케줄이 없습니다.' });
      return;
    }
    const groups = SHARE_GRADE_OPTIONS.map(opt => ({
      key: opt.key, label: opt.label,
      count: weekSchedules.filter(sch => matchesShareGrade(sch, opt.key)).length,
    }));
    setShareGradeGroups(groups);
    setSelectedShareGrades(groups.filter(g => g.count > 0).map(g => g.key)); // 기본값: 대상이 있는 학년 전부 선택
    setIsKakaoShareModalOpen(true);
  };

  const toggleShareGrade = (key: string) => setSelectedShareGrades(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);

  const executeKakaoShare = () => {
    if (!window.Kakao || !isKakaoSdkReady) {
      setInfoAlert({ show: true, message: '카카오 SDK가 아직 준비되지 않았습니다.\n잠시 후 다시 시도해주세요.' });
      return;
    }
    if (selectedShareGrades.length === 0) {
      setInfoAlert({ show: true, message: '공유할 학년을 하나 이상 선택해주세요.' });
      return;
    }

    const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
    const pad = (n: number) => String(n).padStart(2, '0');
    const compactDateTime = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAY_KO[d.getDay()]}) ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const compactRange = (startIso: string, endIso: string) => {
      const s = new Date(startIso), e = new Date(endIso);
      const sameDay = s.toDateString() === e.toDateString();
      const endStr = sameDay ? `${pad(e.getHours())}:${pad(e.getMinutes())}` : compactDateTime(e);
      return `${compactDateTime(s)} ~ ${endStr}`;
    };

    const targetSchedules = weekSchedules.filter(sch => selectedShareGrades.some(key => matchesShareGrade(sch, key)));
    const sorted = [...targetSchedules].sort((a, b) => new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime());

    // 스케줄 이름 앞의 [야간]/[실습] 같은 말머리로 묶고, 각 줄에서는 말머리를 뺀 이름만 보여줌
    const splitTag = (name: string) => {
      const m = /^\s*\[([^\]]+)\]\s*/.exec(name || '');
      return m ? { tag: m[1].trim(), title: name.slice(m[0].length).trim() || name } : { tag: '기타', title: (name || '').trim() };
    };
    const TAG_ORDER = ['야간', '실습'];
    const groups = new Map<string, { title: string, sch: (typeof sorted)[number] }[]>();
    sorted.forEach(sch => {
      const { tag, title } = splitTag(sch.schedule_name);
      if (!groups.has(tag)) groups.set(tag, []);
      groups.get(tag)!.push({ title, sch });
    });
    const orderedTags = Array.from(groups.keys()).sort((a, b) => {
      const ia = TAG_ORDER.indexOf(a), ib = TAG_ORDER.indexOf(b);
      return (ia < 0 ? TAG_ORDER.length : ia) - (ib < 0 ? TAG_ORDER.length : ib);
    });

    // 이름에 날짜(예: "(11/23)")가 들어 있으면 사용 시간은 시각만, 없으면 날짜까지 붙임
    const usageText = (title: string, sch: any) => {
      const s = new Date(sch.usage_start_time), e = new Date(sch.usage_end_time);
      const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      if (s.toDateString() !== e.toDateString()) return compactRange(sch.usage_start_time, sch.usage_end_time);
      return /\(\d{1,2}\/\d{1,2}\)/.test(title) ? `${hm(s)}~${hm(e)}` : `${compactDateTime(s)}~${hm(e)}`;
    };

    const sections = orderedTags.map(tag => {
      const lines = groups.get(tag)!.map(({ title, sch }) =>
        `• ${title} ${usageText(title, sch)}\n  신청 ${compactRange(sch.apply_start_time, sch.apply_end_time)}`
      );
      return `[${tag}]\n${lines.join('\n')}`;
    });

    const text = `${weekLabel} 스튜디오 스케줄\n\n${sections.join('\n\n')}`;
    const mainUrl = `${window.location.origin}/`;

    try {
      window.Kakao.Share.sendDefault({
        objectType: 'text',
        text,
        link: { webUrl: mainUrl, mobileWebUrl: mainUrl },
      });
      setIsKakaoShareModalOpen(false);
    } catch (err) {
      console.error('카카오톡 공유 실패:', err);
      const detail = err instanceof Error ? err.message : String(err);
      setInfoAlert({ show: true, message: `카카오톡 공유 창을 여는 중 오류가 발생했습니다.\n${detail}` });
    }
  };

  // 4. 예약 폼 및 제어
  const handleOpenResForm = (res: any = null, defaultSchId: string | number = '') => {
    setSearchUserQuery(''); setSearchResults([]);
    setIsManualRep(false); setManualRepInput('');
    if (res) {
      setResFormData({ id: res.id, schedule_id: res.schedule_id, studio_room: res.studio_room, student_id: res.student_id, extra_equipment_codes: res.extra_equipment_codes || '', memo: res.memo || '', status: res.status, created_at: toDatetimeLocal(res.created_at) });
      setRepUser(res.user);
      const attendees: any[] = [];
      let m = 0, h = 0, a = 0;
      if (res.team_members) { res.team_members.split(',').map((p:string) => p.trim()).forEach((p:string) => { if (p.includes('외부 모델')) m = parseInt(p.replace(/[^0-9]/g, '')) || 0; else if (p.includes('외부 헤어메이크업')) h = parseInt(p.replace(/[^0-9]/g, '')) || 0; else if (p.includes('외부 어시스턴트')) a = parseInt(p.replace(/[^0-9]/g, '')) || 0; else { const match = p.match(/(.+)\((.+)\)/); if (match) attendees.push({ name: match[1].trim(), student_id: match[2].trim() }); } }); }
      setSelectedAttendees(attendees); setExtModel(m); setExtHair(h); setExtAssistant(a);
    } else {
      setResFormData({ id: null, schedule_id: defaultSchId ? String(defaultSchId) : '', studio_room: '', student_id: '', extra_equipment_codes: '', memo: '', status: '승인완료', created_at: '' });
      setRepUser(null); setSelectedAttendees([]); setExtModel(0); setExtHair(0); setExtAssistant(0);
    }
    setIsResFormOpen(true); setSelectedRes(null);
  };

  useEffect(() => {
    if (resFormData.schedule_id) {
      const sched = schedules.find(s => s.id === Number(resFormData.schedule_id));
      if (sched?.studio_room) setAvailableRooms(String(sched.studio_room).split(',').map(r => r.trim()).filter(r => r.length > 0));
      else setAvailableRooms([]);
    } else { setAvailableRooms([]); }
  }, [resFormData.schedule_id, schedules]);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      const q = searchUserQuery.trim();
      if (q.length < 2) { setSearchResults([]); return; }
      const results = usersCache.filter(u => u.name.includes(q) || u.student_id.includes(q));
      setSearchResults(results.slice(0, 5));
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchUserQuery, usersCache]);

  const handleAddUserToForm = (u: any) => {
    if (!repUser) { setRepUser(u); setResFormData({...resFormData, student_id: u.student_id}); }
    else if (!selectedAttendees.some(a => a.student_id === u.student_id) && u.student_id !== repUser.student_id) { setSelectedAttendees([...selectedAttendees, u]); }
    setSearchUserQuery(''); setSearchResults([]);
  };

  const handleSaveRes = async (e: React.FormEvent) => {
    e.preventDefault();
    const repMissing = isManualRep ? !manualRepInput.trim() : !resFormData.student_id;
    if (!resFormData.schedule_id || !resFormData.studio_room || repMissing) { setInfoAlert({ show: true, message: '스케줄, 호실, 대표자는 필수입니다.' }); return; }
    setIsSubmitting(true);
    const membersArray = selectedAttendees.map(a => `${a.name}(${a.student_id})`);
    if (extModel > 0) membersArray.push(`외부 모델 ${extModel}명`);
    if (extHair > 0) membersArray.push(`외부 헤어메이크업 ${extHair}명`);
    if (extAssistant > 0) membersArray.push(`외부 어시스턴트 ${extAssistant}명`);
    const finalStudentId = isManualRep ? manualRepInput.trim() : resFormData.student_id;
    const payload: any = { schedule_id: resFormData.schedule_id, studio_room: resFormData.studio_room, student_id: finalStudentId, team_members: membersArray.join(', '), extra_equipment_codes: resFormData.extra_equipment_codes, memo: resFormData.memo, status: resFormData.status };
    if (resFormData.created_at) payload.created_at = new Date(resFormData.created_at).toISOString();
    if (resFormData.id) await supabase.from('studio_reservations').update(payload).eq('id', resFormData.id);
    else await supabase.from('studio_reservations').insert([payload]);
    setIsSubmitting(false); setIsResFormOpen(false); fetchData();
  };

  const handleDeleteRes = async (id: number) => {
    if (!window.confirm('예약을 완전히 삭제하시겠습니까?')) return;
    await supabase.from('studio_reservations').delete().eq('id', id); setSelectedRes(null); fetchData();
  };

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans">
      <Script src="https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js" onLoad={handleKakaoSdkLoad} />

      {/* 🔥 페널티 모달 (AdminApprovals와 동일) */}
      {penaltyModal.show && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-red-500/30 rounded-xl p-6 md:p-8 w-full max-w-md shadow-2xl relative flex flex-col text-left">
            <button onClick={() => setPenaltyModal({ ...penaltyModal, show: false })} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white transition"><X className="w-5 h-5"/></button>
            <h3 className="text-xl font-extrabold text-neutral-100 flex items-center gap-2 mb-6 border-b border-neutral-800 pb-4">
              <AlertTriangle className="w-6 h-6 text-red-500" /> 페널티 부여
            </h3>
            <div className="space-y-5">
              <div>
                <label className="text-xs font-bold text-neutral-400 mb-2 block">부여 대상 (총 {penaltyModal.targets.length}명)</label>
                <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-3 flex flex-col gap-2 max-h-40 overflow-y-auto custom-scrollbar">
                  {penaltyModal.targets.map((t, i) => (
                    <div key={i} className="flex justify-between items-center bg-neutral-900 p-2.5 rounded-md border border-neutral-800/50">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold ${t.role === '신청자' ? 'text-indigo-400' : 'text-neutral-400'}`}>{t.role}</span>
                        <span className="text-sm text-neutral-200 font-bold">{t.name} <span className="text-xs text-neutral-500 font-medium ml-1">[{t.deptInfo}]</span></span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-bold bg-neutral-800 px-2 py-0.5 rounded text-amber-400 border border-neutral-700">현재 {t.currentPoints}점</span>
                        <span className="text-xs text-neutral-500">{t.studentId}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-xs font-bold text-neutral-400 mb-2 block">부여 점수</label>
                  <div className="relative">
                    <input type="number" min="1" max="10" value={penaltyModal.points} onChange={e => setPenaltyModal({...penaltyModal, points: Number(e.target.value)})} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 text-neutral-200 font-bold focus:outline-none focus:border-red-500/50 transition pr-8 no-spinner" />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-500 text-sm font-medium pointer-events-none">점</span>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2 block">페널티 부여 사유</label>
                <textarea value={penaltyModal.reason} onChange={e => setPenaltyModal({...penaltyModal, reason: e.target.value})} placeholder="페널티 부여 사유를 구체적으로 작성해주세요." className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-4 text-sm text-neutral-200 focus:outline-none focus:border-red-500/50 transition h-28 resize-none custom-scrollbar" />
              </div>
            </div>
            <div className="flex gap-3 w-full mt-8">
              <button onClick={() => setPenaltyModal({ ...penaltyModal, show: false })} className="flex-1 py-3.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition">취소</button>
              <button onClick={executePenalty} disabled={penaltyModal.isLoading} className="flex-1 py-3.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold transition shadow-lg shadow-red-900/20 disabled:opacity-50 active:scale-[0.97]">{penaltyModal.isLoading ? '부여 중...' : '페널티 부여하기'}</button>
            </div>
          </div>
        </div>
      )}

      {/* 🔥 페널티 결과 모달 */}
      {penaltyResultModal.show && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-emerald-500/30 rounded-xl p-6 md:p-8 w-full max-w-md shadow-2xl relative flex flex-col text-center">
            <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
            <h3 className="text-xl font-extrabold text-neutral-100 mb-2">페널티 부여 완료</h3>
            <p className="text-xs text-neutral-400 mb-6 break-keep">대상 학생들에게 성공적으로 페널티가 누적되었습니다. 필요 시 아래에서 바로 대여/예약 정지를 설정할 수 있습니다.</p>
            <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-3 flex flex-col gap-2 max-h-72 overflow-y-auto custom-scrollbar mb-8 text-left">
              {penaltyResultModal.results.map((res, i) => (
                <div key={i} className="bg-neutral-900 p-2.5 rounded-md border border-neutral-800/50 flex flex-col gap-2">
                  <div className="flex justify-between items-center">
                    <div className="flex flex-col gap-0.5"><span className="text-sm text-neutral-200 font-bold">{res.name} <span className="text-xs text-neutral-500 font-medium">({res.studentId})</span></span></div>
                    <div className="flex flex-col items-end gap-1"><span className="text-[10px] text-red-400 font-bold">+{res.added}점</span><span className="text-xs font-extrabold bg-neutral-800 px-2 py-0.5 rounded text-neutral-300 border border-neutral-700">총 {res.total}점</span></div>
                  </div>
                  {suspendedUntil[res.studentId] ? (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-md px-2.5 py-1.5">
                      <CalendarX size={13} /> {suspendedUntil[res.studentId]}까지 대여/예약 정지됨
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input type="date" value={suspendDates[res.studentId] || ''} min={new Date().toISOString().split('T')[0]} onChange={e => setSuspendDates(prev => ({ ...prev, [res.studentId]: e.target.value }))} className="flex-1 min-w-0 bg-neutral-950 border border-neutral-700 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-rose-500 transition" />
                      <button onClick={() => applySuspend(res.studentId)} disabled={!suspendDates[res.studentId] || suspending[res.studentId]} className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-md hover:bg-rose-500/20 transition disabled:opacity-40">
                        <CalendarX size={13} /> {suspending[res.studentId] ? '적용 중...' : '정지'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button onClick={() => { setPenaltyResultModal({ show: false, results: [] }); setSuspendDates({}); setSuspending({}); setSuspendedUntil({}); }} className="w-full py-3.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-bold transition border border-neutral-700">닫기</button>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Camera className="w-6 h-6 text-indigo-400" /> 스튜디오 예약 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">스튜디오 스케줄을 열고 학생들의 예약 현황을 관리합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>
        
      <div className="flex flex-col sm:flex-row w-full mb-8 gap-3">
        <div className="relative flex-1 sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="스케줄, 이름, 학번 검색..." aria-label="스케줄, 이름, 학번 검색" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400" />
        </div>
        <div className="flex gap-2">
          <button onClick={() => handleOpenSchForm()} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white font-bold rounded-md hover:bg-blue-500 transition shrink-0">
            <CalendarPlus size={16} /> 스케줄 생성
          </button>
          <button onClick={() => setIsNightModalOpen(true)} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-violet-600 text-white font-bold rounded-md hover:bg-violet-500 transition shrink-0">
            <Clock size={16} /> 야간 스케줄 자동 생성
          </button>
          <button onClick={() => handleOpenResForm()} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-md hover:bg-emerald-500 transition shrink-0">
            <Plus size={16} /> 예약 추가
          </button>
        </div>
      </div>

      <div className="mb-10">
        <h2 className="text-sm font-bold text-neutral-400 mb-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> 진행 종료 전 스케줄 현황 <span className="text-xs font-normal text-neutral-500 ml-2">(클릭하여 신청내역 확인)</span>
        </h2>
        <div className="flex overflow-x-auto gap-4 pb-2 custom-scrollbar">
          {ongoingSchedules.length === 0 ? (
            <div className="w-full p-6 bg-neutral-900/50 border border-neutral-800 rounded-lg text-center text-neutral-500 text-sm">진행 중인 스케줄이 없습니다.</div>
          ) : (
            ongoingSchedules.map(sch => {
              const rCount = reservations.filter(r => r.schedule_id === sch.id).length;
              const schStatus = getScheduleStatus(sch);
              return (
                <div key={sch.id} onClick={() => setSchApplicantsModal(sch)} className="shrink-0 w-80 bg-neutral-900 border border-neutral-700 rounded-lg p-5 shadow-lg relative overflow-hidden flex flex-col group cursor-pointer hover:border-indigo-400/50 transition">
                  <div className={`absolute top-0 left-0 w-1 h-full ${schStatus.bar}`}></div>
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${schStatus.solid}`}>{schStatus.text}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-neutral-800 text-neutral-300 border border-neutral-700">대상: {sch.allowed_grade} / {sch.allowed_class}</span>
                    {sch.ignore_penalty && <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20">페널티무시</span>}
                  </div>
                  <h3 className="text-lg font-bold text-neutral-100 mb-2 truncate" title={sch.schedule_name}>{sch.schedule_name}</h3>
                  <div className="space-y-0.5 text-xs text-neutral-400 mb-3 mt-auto">
                    <p className="truncate">시작: {formatDateTimeClean(sch.usage_start_time)}</p>
                    <p className="truncate">종료: {formatDateTimeClean(sch.usage_end_time)}</p>
                    <p className="truncate">호실: {sch.studio_room}</p>
                  </div>
                  <div className="bg-neutral-950 rounded-md p-2.5 text-center border border-neutral-800 text-sm font-bold text-indigo-400 group-hover:bg-indigo-400/10 transition">
                    현재 {rCount}팀 신청/예약됨
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-sm font-bold text-neutral-400 flex items-center gap-2">
            <FolderOpen className="w-4 h-4" /> 예약 대장 목록 (스케줄 단위)
          </h2>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button onClick={openWeekPicker} className="flex items-center gap-1.5 text-sm font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-3.5 py-2 rounded-lg hover:bg-indigo-500/20 transition">
              <CalendarDays className="w-4 h-4 shrink-0" />
              {weekLabel}
              <ChevronDown className="w-4 h-4 shrink-0" />
            </button>
            <button onClick={openKakaoShareModal} disabled={!KAKAO_JS_KEY} title={!KAKAO_JS_KEY ? '카카오 공유 설정이 필요합니다 (관리자 > 알림 전송 참고)' : undefined} className="flex items-center gap-1.5 text-sm font-bold bg-[#FEE500] hover:bg-[#FDD835] disabled:opacity-40 disabled:cursor-not-allowed text-[#191919] px-3.5 py-2 rounded-lg transition shadow-sm shrink-0">
              <Share2 className="w-4 h-4 shrink-0" /> 카톡 공유
            </button>
          </div>
        </div>
        {loading ? <div className="p-12 text-center text-neutral-500">데이터를 불러오는 중입니다...</div> : displaySchedules.length === 0 ? <div className="p-12 border border-dashed border-neutral-800 rounded-xl text-center text-neutral-500">{isSearching ? '검색 결과가 없습니다.' : '이 주에 사용하는 스케줄이 없습니다.'}</div> : (
          groupedWeekSchedules.map(([category, group]) => (
          <div key={category} className="space-y-4">
            <h3 className="text-xs font-bold text-neutral-500 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0"></span> {category} <span className="text-neutral-600 font-normal">({group.length})</span>
            </h3>
            {group.map(sch => {
            const schReservations = reservations
              .filter(r => r.schedule_id === sch.id)
              .sort(compareByPriority);
            const INLINE_LIMIT = 8;
            const visibleReservations = schReservations.slice(0, INLINE_LIMIT);
            const hiddenCount = schReservations.length - visibleReservations.length;
            const schStatus = getScheduleStatus(sch);
            return (
              <div key={sch.id} className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden shadow-xl">
                <div className="bg-neutral-800 p-5 border-b border-neutral-700 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 cursor-pointer hover:bg-neutral-700/50 transition" onClick={() => setSchApplicantsModal(sch)}>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <h3 className="font-bold text-lg text-white mr-2">{sch.schedule_name}</h3>
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${schStatus.solid}`}>{schStatus.text}</span>
                      <span className="text-[10px] bg-neutral-700 text-neutral-300 px-2 py-1 rounded font-medium border border-neutral-600">대상: {sch.allowed_grade} / {sch.allowed_class}</span>
                      {sch.ignore_penalty && <span className="text-[10px] bg-purple-500/10 text-purple-400 px-2 py-1 rounded font-bold border border-purple-500/20">페널티무시</span>}
                    </div>
                    <div className="text-xs text-neutral-400 flex flex-col sm:flex-row gap-1 sm:gap-4 mt-1">
                      <span><span className="text-neutral-500">신청기간:</span> {formatDateTimeClean(sch.apply_start_time)} ~ {formatDateTimeClean(sch.apply_end_time)}</span>
                      <span className="text-blue-400/80"><span className="text-neutral-500">사용기간:</span> {formatDateTimeClean(sch.usage_start_time)} ~ {formatDateTimeClean(sch.usage_end_time)}</span>
                    </div>
                  </div>
                  <div className="flex gap-2 w-full xl:w-auto shrink-0 mt-2 xl:mt-0">
                    <button onClick={(e) => { e.stopPropagation(); handleOpenResForm(null, sch.id); }} className="flex-1 xl:flex-none px-3 py-2 text-xs font-bold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-md transition border border-emerald-500/20 flex items-center justify-center gap-1.5"><Plus size={14}/> 예약 추가</button>
                    <button onClick={(e) => { e.stopPropagation(); handleOpenSchForm(sch); }} className="flex-1 xl:flex-none px-3 py-2 text-xs font-bold bg-neutral-700 hover:bg-neutral-600 text-white rounded-md transition border border-neutral-600 flex items-center justify-center gap-1.5"><Edit size={14}/> 스케줄 수정</button>
                    <button onClick={(e) => { e.stopPropagation(); handleDuplicateSch(sch); }} className="flex-1 xl:flex-none px-3 py-2 text-xs font-bold bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-md transition border border-blue-500/20 flex items-center justify-center gap-1.5" title="이 스케줄 정보를 복사하여 새 스케줄 만들기"><Copy size={14}/> 복사</button>
                    <button onClick={(e) => { e.stopPropagation(); handleDeleteSch(sch.id); }} aria-label="스케줄 삭제" className="shrink-0 w-10 flex items-center justify-center py-2 text-xs font-bold bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-md transition border border-red-500/20"><Trash2 size={14}/></button>
                  </div>
                </div>
                <div>
                  {schReservations.length === 0 ? (
                    <div className="p-6 text-center text-neutral-600 text-xs">등록된 예약이 없습니다.</div>
                  ) : (
                    <div className="p-3 flex flex-wrap gap-2">
                      {visibleReservations.map(res => (
                        <button
                          key={res.id}
                          onClick={(e) => { e.stopPropagation(); setSelectedRes(res); }}
                          className={`flex items-center gap-2 pl-2.5 pr-3 py-2 rounded-lg border text-left transition max-w-full ${getResChipClass(res.status)}`}
                        >
                          <span className="text-[11px] font-bold text-blue-300 bg-black/20 px-1.5 py-0.5 rounded shrink-0">{res.studio_room}</span>
                          <span className="text-xs font-medium text-neutral-100 truncate max-w-[40vw] sm:max-w-[160px]">
                            {res.user?.name || res.student_id}
                            {res.user && <span className="text-neutral-400"> ({res.student_id})</span>}
                          </span>
                          <span className={`text-[10px] font-bold shrink-0 ${getResStatusBadge(res.status)}`}>{res.status}</span>
                          {res.isPenaltyDeprioritized && <span className="text-[9px] font-bold text-red-400 shrink-0">후순위</span>}
                          {res.modified && <span title="학생이 수정한 예약" className="text-[9px] font-bold text-amber-300 shrink-0">수정됨</span>}
                        </button>
                      ))}
                    </div>
                  )}
                  {hiddenCount > 0 && (
                    <button onClick={(e) => { e.stopPropagation(); setSchApplicantsModal(sch); }} className="w-full py-2.5 text-xs font-bold text-indigo-300 hover:text-indigo-200 bg-neutral-900 hover:bg-neutral-800 border-t border-neutral-800 transition">
                      +{hiddenCount}건 더보기 (전체 {schReservations.length}건)
                    </button>
                  )}
                </div>
              </div>
            );
            })}
          </div>
          ))
        )}
      </div>

      {schApplicantsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col text-left" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSchApplicantsModal(null)} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-neutral-950 rounded-full border border-neutral-800"><X className="w-4 h-4" /></button>
            <div className="border-b border-neutral-800 pb-4 mb-4 pr-8 flex flex-col gap-3">
              <h3 className="text-lg md:text-xl font-bold text-neutral-100 flex items-center gap-3">
                <span className="bg-indigo-400 text-white px-2.5 py-1 rounded-md text-sm font-extrabold shadow-sm flex items-center gap-1.5 shrink-0">
                  <CheckCircle className="w-4 h-4" /> 예약 명단
                </span>
                <span className="text-neutral-200 truncate">{schApplicantsModal.schedule_name}</span>
              </h3>
              <div className="flex items-center gap-2">
                <button onClick={() => handleOpenResForm(null, schApplicantsModal.id)} className="px-3 py-1.5 text-xs font-bold bg-emerald-600 text-white rounded hover:bg-emerald-500 transition flex items-center gap-1"><Plus size={14}/> 예약 추가</button>
                <button onClick={() => handleOpenSchForm(schApplicantsModal)} className="px-3 py-1.5 text-xs font-bold bg-neutral-800 hover:bg-neutral-700 text-white rounded transition border border-neutral-700 flex items-center gap-1"><Edit size={14}/> 스케줄 수정</button>
                <button onClick={() => { setSchApplicantsModal(null); handleDuplicateSch(schApplicantsModal); }} className="px-3 py-1.5 text-xs font-bold bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded transition border border-blue-500/20 flex items-center gap-1"><Copy size={14}/> 복사</button>
              </div>
            </div>
            <div className="overflow-y-auto custom-scrollbar pr-2 flex-1 space-y-3">
              {(() => {
                const applicants = reservations.filter(r => r.schedule_id === schApplicantsModal.id).sort(compareByPriority);
                if (applicants.length === 0) return <div className="py-12 text-center text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-lg">신청한 인원이 없습니다.</div>;
                return applicants.map((res) => {
                  const repName = res.user?.name || res.student_id;
                  const repId = res.user ? `(${res.student_id})` : '';
                  const memberParts: string[] = [`${repName}${repId}`];
                  if (res.team_members) res.team_members.split(',').map((p: string) => p.trim()).forEach((p: string) => { if (p) memberParts.push(p); });
                  const allMembersString = memberParts.join(', ');
                  return (
                    <div key={res.id} className="p-4 bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col gap-3 cursor-pointer hover:border-neutral-700 transition" onClick={() => setSelectedRes(res)}>
                      <div className="flex justify-between items-center border-b border-neutral-800/50 pb-2 mb-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold px-2.5 py-1 bg-indigo-400/10 text-indigo-400 rounded-md border border-indigo-400/20 shadow-sm">{res.studio_room}</span>
                          {res.isPenaltyDeprioritized && <span className="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 bg-red-500/10 text-red-500 rounded border border-red-500/20"><AlertTriangle className="w-3 h-3" /></span>}
                          <span className={`text-[11px] font-bold ${getResStatusBadge(res.status)}`}>{res.status}</span>
                          <ModifiedBadge modified={res.modified} modifiedAt={res.modified_at} />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-neutral-500 font-medium">{formatDateTimeWithSeconds(res.created_at)}</span>
                          <button onClick={(e) => { e.stopPropagation(); openPenaltyModal(res); }} className="p-1 text-red-500 hover:bg-red-500/10 rounded transition" title="페널티 부여" aria-label="페널티 부여"><AlertTriangle size={13}/></button>
                          <button onClick={(e) => { e.stopPropagation(); handleDeleteRes(res.id); }} className="p-1 text-neutral-500 hover:text-red-400 hover:bg-red-500/10 rounded transition" title="예약 삭제" aria-label="예약 삭제"><Trash2 size={13}/></button>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5 text-xs text-neutral-300">
                        <div className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-24">신청 인원:</span><span className="break-keep leading-relaxed font-medium">{allMembersString}</span></div>
                        <div className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-24">추가 대여:</span><span className="break-keep">{res.extra_equipment_codes || '없음'}</span></div>
                        <div className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-24">메모:</span><span className="break-keep">{res.memo || '없음'}</span></div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
            <button onClick={() => setSchApplicantsModal(null)} className="w-full py-4 mt-6 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold rounded-lg transition border border-neutral-700">닫기</button>
          </div>
        </div>
      )}

      {selectedRes && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-md overflow-hidden shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><FileText className="text-indigo-400 w-5 h-5" /> 예약 상세 정보</h3>
              <button onClick={() => setSelectedRes(null)} aria-label="닫기" className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="flex items-center gap-4 bg-neutral-950 p-4 rounded-lg border border-neutral-800">
                <div className="w-12 h-12 bg-indigo-400/10 rounded-full flex items-center justify-center text-indigo-400 shrink-0"><User size={24} /></div>
                <div><div className="text-lg font-bold text-white">{selectedRes.user?.name || selectedRes.student_id}</div>{selectedRes.user && <div className="text-sm text-neutral-400">{selectedRes.student_id}</div>}</div>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex flex-col py-2 border-b border-neutral-800"><span className="text-neutral-500 mb-1">스케줄 및 호실</span><span className="font-bold text-neutral-200">[{selectedRes.studio_room}] {selectedRes.schedule?.schedule_name}</span></div>
                <div className="flex flex-col py-2 border-b border-neutral-800"><span className="text-neutral-500 mb-1">사용 일시</span><span className="font-medium text-neutral-300">{formatDateTimeClean(selectedRes.schedule?.usage_start_time)} ~ {formatDateTimeClean(selectedRes.schedule?.usage_end_time)}</span></div>
                <div className="flex flex-col py-2 border-b border-neutral-800 gap-1"><span className="text-neutral-500">추가 인원</span><span className="font-medium text-neutral-300 leading-relaxed break-keep">{selectedRes.team_members || '없음'}</span></div>
                <div className="flex flex-col py-2 border-b border-neutral-800 gap-1 bg-neutral-950/50 p-3 rounded-md"><span className="text-xs font-bold text-indigo-400">추가 대여 기자재</span><span className="font-medium text-neutral-200">{selectedRes.extra_equipment_codes || '없음'}</span></div>
                <div className="flex flex-col py-2 border-b border-neutral-800 gap-1 bg-neutral-950/50 p-3 rounded-md"><span className="text-xs font-bold text-blue-400">전달 메모</span><span className="font-medium text-neutral-200">{selectedRes.memo || '없음'}</span></div>
                {selectedRes.modified && <div className="flex justify-between items-center py-2 border-b border-neutral-800"><span className="text-neutral-500">학생 수정</span><span className="font-bold text-amber-300 text-sm">1회 수정함{selectedRes.modified_at ? ` · ${formatDateTimeWithSeconds(selectedRes.modified_at)}` : ''}</span></div>}
                <div className="flex justify-between items-center py-2"><span className="text-neutral-500">현재 상태</span><span className={`font-bold ${getResStatusBadge(selectedRes.status)}`}>{selectedRes.status}</span></div>
              </div>
            </div>
            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex gap-3">
              <button onClick={() => handleDeleteRes(selectedRes.id)} className="flex-1 py-2.5 bg-red-500/10 text-red-500 font-bold rounded-md hover:bg-red-500/20 transition flex items-center justify-center gap-2"><Trash2 size={16} /> 삭제</button>
              {/* 🔥 페널티 부여 버튼 추가 */}
              <button onClick={() => { setSelectedRes(null); openPenaltyModal(selectedRes); }} className="flex-1 py-2.5 bg-red-500/10 text-red-500 font-bold rounded-md hover:bg-red-500/20 transition flex items-center justify-center gap-2"><AlertTriangle size={16} /> 페널티</button>
              <button onClick={() => handleOpenResForm(selectedRes)} className="flex-1 py-2.5 bg-neutral-800 text-white font-bold rounded-md hover:bg-neutral-700 transition flex items-center justify-center gap-2 border border-neutral-700"><Edit size={16} /> 수정</button>
            </div>
          </div>
        </div>
      )}

      {isResFormOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form onSubmit={handleSaveRes} className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 shrink-0 rounded-t-xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">{resFormData.id ? <Edit className="text-indigo-400 w-5 h-5"/> : <Plus className="text-indigo-400 w-5 h-5"/>} 예약 {resFormData.id ? '수정' : '추가'}</h3>
              <button type="button" onClick={() => setIsResFormOpen(false)} aria-label="닫기" className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            <div className="p-5 md:p-6 space-y-5 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">스케줄 선택</label>
                  <select required value={resFormData.schedule_id} onChange={e => setResFormData({...resFormData, schedule_id: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400">
                    <option value="">스케줄을 선택하세요</option>
                    {schedules.map(s => <option key={s.id} value={s.id}>{s.schedule_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5">호실 선택</label>
                  <select required value={resFormData.studio_room} onChange={e => setResFormData({...resFormData, studio_room: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400">
                    <option value="">호실 선택</option>
                    {availableRooms.map(r => {
                      const isBooked = reservations.some(res => res.schedule_id === Number(resFormData.schedule_id) && res.studio_room === r && res.status !== '거절됨' && res.id !== resFormData.id);
                      return <option key={r} value={r} disabled={isBooked}>{r} {isBooked ? '(마감)' : ''}</option>;
                    })}
                  </select>
                </div>
              </div>

              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-lg space-y-4">
                <div className="relative z-20">
                  <label className="block text-xs font-bold text-neutral-400 mb-1.5 flex items-center justify-between">
                    <span>{isManualRep ? '직접 입력 (기타)' : '이름/학번 검색 추가'}</span>
                    <button
                      type="button"
                      onClick={() => { setIsManualRep(!isManualRep); setRepUser(null); setManualRepInput(''); setResFormData({...resFormData, student_id: ''}); }}
                      className="text-xs text-blue-400 hover:text-blue-300 underline transition"
                    >{isManualRep ? '목록에서 검색' : '직접 입력 (기타)'}</button>
                  </label>
                  {isManualRep ? (
                    <input
                      type="text"
                      value={manualRepInput}
                      onChange={e => setManualRepInput(e.target.value)}
                      placeholder="이름 또는 식별자 입력 (예: 홍길동, 기타)"
                      className="w-full bg-neutral-900 border border-indigo-400/30 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400"
                    />
                  ) : (
                    <>
                      <input type="text" value={searchUserQuery} onChange={e => setSearchUserQuery(e.target.value)} placeholder="검색어 입력 후 아래에서 선택" className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" />
                      {searchResults.length > 0 && (
                        <ul className="absolute w-full mt-1 bg-neutral-900 border border-neutral-800 rounded-lg shadow-xl overflow-hidden">
                          {searchResults.map(u => (
                            <li key={u.student_id} onClick={() => handleAddUserToForm(u)} className="px-4 py-2.5 hover:bg-neutral-800 border-b border-neutral-800/50 cursor-pointer flex justify-between items-center text-sm transition">
                              <span>{u.name} <span className="text-neutral-500">({u.student_id})</span></span><Plus size={14} className="text-blue-400" />
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center bg-neutral-900 border border-neutral-800 p-2.5 rounded-md">
                    <span className="text-xs font-bold text-indigo-400 w-12 shrink-0">대표자</span>
                    <span className="text-sm font-medium text-neutral-200 flex-1">{isManualRep ? (manualRepInput || '입력 중...') : (repUser ? `${repUser.name} (${repUser.student_id})` : '지정안됨')}</span>
                    {(repUser || (isManualRep && manualRepInput)) && <button type="button" onClick={() => { setRepUser(null); setManualRepInput(''); setResFormData({...resFormData, student_id: ''}); }} className="text-red-400 hover:text-red-300 text-xs px-2 py-1 bg-red-500/10 rounded">삭제</button>}
                  </div>
                  {selectedAttendees.map(a => (
                    <div key={a.student_id} className="flex justify-between items-center bg-neutral-900 border border-neutral-800 p-2.5 rounded-md">
                      <span className="text-xs font-bold text-neutral-500 w-12 shrink-0">조원</span>
                      <span className="text-sm text-neutral-300 flex-1">{a.name} ({a.student_id})</span>
                      <button type="button" onClick={() => setSelectedAttendees(prev => prev.filter(x => x.student_id !== a.student_id))} className="text-red-400 hover:text-red-300 text-xs px-2 py-1 bg-red-500/10 rounded">삭제</button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[ { label: '외부 모델', val: extModel, set: setExtModel }, { label: '외부 헤어', val: extHair, set: setExtHair }, { label: '외부 어시', val: extAssistant, set: setExtAssistant } ].map(item => (
                  <div key={item.label} className="bg-neutral-950 border border-neutral-800 rounded-lg p-3 flex flex-col items-center gap-2">
                    <span className="text-[10px] text-neutral-400 text-center">{item.label}</span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => item.set(p => Math.max(0, p - 1))} className="w-6 h-6 bg-neutral-800 rounded flex items-center justify-center text-sm">-</button>
                      <span className="text-sm w-4 text-center font-bold text-neutral-200">{item.val}</span>
                      <button type="button" onClick={() => item.set(p => p + 1)} className="w-6 h-6 bg-neutral-800 rounded flex items-center justify-center text-sm">+</button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-neutral-800 pt-4">
                <div><label className="block text-xs font-bold text-indigo-400 mb-1.5">추가 대여 기자재</label><input value={resFormData.extra_equipment_codes} onChange={e=>setResFormData({...resFormData, extra_equipment_codes: e.target.value})} placeholder="예: 삼각대 1개" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" /></div>
                <div><label className="block text-xs font-bold text-blue-400 mb-1.5">전달 메모</label><input value={resFormData.memo} onChange={e=>setResFormData({...resFormData, memo: e.target.value})} placeholder="특이사항 메모" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" /></div>
              </div>
              <div className="pt-2 border-t border-neutral-800">
                <label className="block text-xs font-bold text-neutral-400 mb-1.5">예약 일시 <span className="text-neutral-500 font-normal">(학생이 예약한 시간 — 목록 정렬 순서에 사용됩니다)</span></label>
                <input type="datetime-local" value={resFormData.created_at} onChange={e=>setResFormData({...resFormData, created_at: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" />
              </div>
              <div className="pt-2 border-t border-neutral-800">
                <label className="block text-xs font-bold text-neutral-400 mb-2">예약 상태 설정</label>
                <select value={resFormData.status} onChange={e=>setResFormData({...resFormData, status: e.target.value})} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400">
                  <option value="대기중">대기중</option><option value="승인완료">승인완료</option><option value="거절됨">거절됨</option>
                </select>
              </div>
            </div>
            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-xl shrink-0">
              <button type="button" onClick={() => setIsResFormOpen(false)} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" disabled={isSubmitting} className={`px-6 py-2.5 text-sm font-bold rounded-md transition disabled:opacity-50 active:scale-[0.97] shadow-lg ${resFormData.id ? 'bg-indigo-400 text-neutral-950 hover:bg-indigo-300 shadow-indigo-400/20' : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-600/20'}`}>{isSubmitting ? '처리 중...' : resFormData.id ? '예약 수정' : '예약 추가'}</button>
            </div>
          </form>
        </div>
      )}

      {isSchFormOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form onSubmit={handleSaveSch} className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 shrink-0 rounded-t-xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><CalendarPlus className={`w-5 h-5 ${schFormData.id ? 'text-indigo-400' : 'text-blue-500'}`}/> 스케줄 {schFormData.id ? '수정' : '생성'}</h3>
              <button type="button" onClick={() => setIsSchFormOpen(false)} aria-label="닫기" className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            <div className="p-5 md:p-6 space-y-5 overflow-y-auto custom-scrollbar">
              <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">스케줄 이름 <span className="text-indigo-400">*</span></label><input required value={schFormData.schedule_name} onChange={e=>setSchFormData({...schFormData, schedule_name: e.target.value})} placeholder="예: [1학년] 조명실습 기말과제" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" /></div>
              <div className="grid grid-cols-2 gap-4 p-4 bg-neutral-950 border border-neutral-800 rounded-lg">
                <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">예약 신청 시작 <span className="text-indigo-400">*</span></label><input type="datetime-local" required value={schFormData.apply_start_time} onChange={e=>setSchFormData({...schFormData, apply_start_time: e.target.value})} className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-xs text-white outline-none focus:border-indigo-400" /></div>
                <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">예약 신청 마감 <span className="text-indigo-400">*</span></label><input type="datetime-local" required value={schFormData.apply_end_time} onChange={e=>setSchFormData({...schFormData, apply_end_time: e.target.value})} className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-xs text-white outline-none focus:border-indigo-400" /></div>
                <div className="col-span-2 border-t border-neutral-800 my-1"></div>
                <div><label className="block text-xs font-bold text-blue-400 mb-1.5">스튜디오 사용 시작 <span className="text-indigo-400">*</span></label><input type="datetime-local" required value={schFormData.usage_start_time} onChange={e=>setSchFormData({...schFormData, usage_start_time: e.target.value})} className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-xs text-white outline-none focus:border-indigo-400" /></div>
                <div><label className="block text-xs font-bold text-blue-400 mb-1.5">스튜디오 사용 종료 <span className="text-indigo-400">*</span></label><input type="datetime-local" required value={schFormData.usage_end_time} onChange={e=>setSchFormData({...schFormData, usage_end_time: e.target.value})} className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2 text-xs text-white outline-none focus:border-indigo-400" /></div>
              </div>
              <div><label className="block text-xs font-bold text-neutral-400 mb-1.5">이용 가능 호실 <span className="text-indigo-400">*</span></label><input required value={schFormData.studio_room} onChange={e=>setSchFormData({...schFormData, studio_room: e.target.value})} placeholder="쉼표로 구분" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-2.5 text-sm text-white outline-none focus:border-indigo-400" /><p className="text-[10px] text-neutral-500 mt-1">이곳에 적힌 호실 수만큼 학생들이 예약을 선점할 수 있습니다.</p></div>
              <div className="space-y-4 pt-2 border-t border-neutral-800">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">허용 학년 (중복 선택 가능)</label>
                  <div className="flex flex-wrap gap-2">
                    {['전체', '1', '2', '3', '4'].map(g => { const isActive = schFormData.allowed_grade.includes(g); return <button key={g} type="button" onClick={() => toggleGrade(g)} className={`px-3 py-1.5 text-xs font-bold rounded-md border transition ${isActive ? 'bg-indigo-400/20 text-indigo-300 border-indigo-400/50 shadow-[0_0_10px_rgba(129,140,248,0.1)]' : 'bg-neutral-900 text-neutral-500 border-neutral-700 hover:border-neutral-500'}`}>{g === '전체' ? '전체' : `${g}학년`}</button>; })}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">허용 반 (중복 선택 가능)</label>
                  <div className="flex flex-wrap gap-2">
                    {['전체', 'A', 'B', 'C', 'Y'].map(c => { const isActive = schFormData.allowed_class.includes(c); return <button key={c} type="button" onClick={() => toggleClass(c)} className={`px-3 py-1.5 text-xs font-bold rounded-md border transition ${isActive ? 'bg-indigo-400/20 text-indigo-300 border-indigo-400/50 shadow-[0_0_10px_rgba(129,140,248,0.1)]' : 'bg-neutral-900 text-neutral-500 border-neutral-700 hover:border-neutral-500'}`}>{c === '전체' ? '전체' : `${c}반`}</button>; })}
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-3 p-3 bg-neutral-950 border border-neutral-800 rounded-lg cursor-pointer"><input type="checkbox" checked={schFormData.ignore_penalty} onChange={e=>setSchFormData({...schFormData, ignore_penalty: e.target.checked})} className="w-4 h-4 accent-indigo-400 bg-neutral-900 border-neutral-700 rounded" /><span className="text-sm font-bold text-neutral-300">페널티 무시 여부 (체크 시 페널티 학생도 예약 가능)</span></label>
            </div>
            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-xl shrink-0">
              <button type="button" onClick={() => setIsSchFormOpen(false)} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="submit" disabled={isSubmitting} className={`px-6 py-2.5 text-sm font-bold rounded-md transition disabled:opacity-50 active:scale-[0.97] shadow-lg ${schFormData.id ? 'bg-indigo-400 text-neutral-950 hover:bg-indigo-300 shadow-indigo-400/20' : 'bg-blue-600 text-white hover:bg-blue-500 shadow-blue-600/20'}`}>{isSubmitting ? '처리 중...' : schFormData.id ? '스케줄 수정' : '스케줄 생성'}</button>
            </div>
          </form>
        </div>
      )}

      {isNightModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
            <div className="bg-neutral-800 p-5 flex justify-between items-center border-b border-neutral-700 shrink-0 rounded-t-xl">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><Clock className="w-5 h-5 text-violet-400" /> 야간 스케줄 자동 생성</h3>
              <button type="button" onClick={() => setIsNightModalOpen(false)} aria-label="닫기" className="text-neutral-400 hover:text-white transition bg-neutral-950 p-1.5 rounded-full"><X size={16} /></button>
            </div>
            <div className="p-5 md:p-6 space-y-5 overflow-y-auto custom-scrollbar">
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2">야간 스케줄을 생성할 요일을 선택해주세요.</label>
                <div className="flex flex-wrap gap-2">
                  {NIGHT_DAY_OPTIONS.map(d => {
                    const isActive = nightDays[d.key];
                    return (
                      <button key={d.key} type="button" onClick={() => toggleNightDay(d.key)} className={`px-3.5 py-1.5 text-xs font-bold rounded-md border transition ${isActive ? 'bg-violet-400/20 text-violet-300 border-violet-400/50 shadow-[0_0_10px_rgba(167,139,250,0.1)]' : 'bg-neutral-900 text-neutral-500 border-neutral-700 hover:border-neutral-500'}`}>
                        {d.key}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-neutral-500 mt-2">다음 주(이번 주 아님) 중 선택한 요일마다 하나씩 생성됩니다. 신청은 돌아오는 토요일 오후 2시부터 이용일 전날 오후 2시까지, 사용시간은 오후 6시~9시로 자동 설정돼요.</p>
              </div>
              <div className="space-y-4 pt-2 border-t border-neutral-800">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">허용 학년 (중복 선택 가능)</label>
                  <div className="flex flex-wrap gap-2">
                    {['전체', '1', '2', '3', '4'].map(g => { const isActive = nightAllowedGrade.includes(g); return <button key={g} type="button" onClick={() => toggleNightGrade(g)} className={`px-3 py-1.5 text-xs font-bold rounded-md border transition ${isActive ? 'bg-indigo-400/20 text-indigo-300 border-indigo-400/50 shadow-[0_0_10px_rgba(129,140,248,0.1)]' : 'bg-neutral-900 text-neutral-500 border-neutral-700 hover:border-neutral-500'}`}>{g === '전체' ? '전체' : `${g}학년`}</button>; })}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-400 mb-2">허용 반 (중복 선택 가능)</label>
                  <div className="flex flex-wrap gap-2">
                    {['전체', 'A', 'B', 'C', 'Y'].map(c => { const isActive = nightAllowedClass.includes(c); return <button key={c} type="button" onClick={() => toggleNightClass(c)} className={`px-3 py-1.5 text-xs font-bold rounded-md border transition ${isActive ? 'bg-indigo-400/20 text-indigo-300 border-indigo-400/50 shadow-[0_0_10px_rgba(129,140,248,0.1)]' : 'bg-neutral-900 text-neutral-500 border-neutral-700 hover:border-neutral-500'}`}>{c === '전체' ? '전체' : `${c}반`}</button>; })}
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-3 p-3 bg-neutral-950 border border-neutral-800 rounded-lg cursor-pointer"><input type="checkbox" checked={nightIgnorePenalty} onChange={e => setNightIgnorePenalty(e.target.checked)} className="w-4 h-4 accent-violet-400 bg-neutral-900 border-neutral-700 rounded" /><span className="text-sm font-bold text-neutral-300">페널티 무시 여부 (체크 시 페널티 학생도 예약 가능)</span></label>
            </div>
            <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-end gap-3 rounded-b-xl shrink-0">
              <button type="button" onClick={() => setIsNightModalOpen(false)} className="px-5 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button type="button" onClick={handleGenerateNightSchedules} disabled={isNightSubmitting} className="px-6 py-2.5 text-sm font-bold rounded-md transition disabled:opacity-50 active:scale-[0.97] shadow-lg bg-violet-600 text-white hover:bg-violet-500 shadow-violet-600/20">{isNightSubmitting ? '생성 중...' : '생성하기'}</button>
            </div>
          </div>
        </div>
      )}

      {isWeekPickerOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setIsWeekPickerOpen(false)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-neutral-200">주차 선택</h3>
              {selectedWeekMonday && (
                <button onClick={() => { setSelectedWeekMonday(null); setIsWeekPickerOpen(false); }} className="text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">기본 주로</button>
              )}
            </div>
            <div className="flex flex-wrap gap-2 mb-4">
              {availableMonths.map(m => (
                <button key={m.key} onClick={() => setPickerMonthKey(m.key)} className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${pickerMonthKey === m.key ? 'bg-indigo-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:bg-neutral-700'}`}>
                  {m.month + 1}월
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
              {availableMonths.find(m => m.key === pickerMonthKey)?.weeks.map(monday => {
                const end = new Date(monday);
                end.setDate(monday.getDate() + 6);
                const isSelected = monday.getTime() === effectiveWeekMonday.getTime();
                return (
                  <button key={monday.toISOString()} onClick={() => { setSelectedWeekMonday(monday); setIsWeekPickerOpen(false); }} className={`text-left px-3 py-2 rounded-md text-xs font-bold transition ${isSelected ? 'bg-indigo-500/20 border border-indigo-500/40 text-indigo-300' : 'bg-neutral-800/60 border border-neutral-700 text-neutral-300 hover:bg-neutral-800'}`}>
                    {monday.getMonth() + 1}월 {getWeekOfMonth(monday)}주차 ({monday.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })} ~ {end.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })})
                  </button>
                );
              })}
            </div>
            <button onClick={() => setIsWeekPickerOpen(false)} className="mt-4 w-full px-3 py-2 bg-neutral-800 text-neutral-300 rounded-md text-xs font-bold hover:bg-neutral-700 transition">닫기</button>
          </div>
        </div>
      )}

      {isKakaoShareModalOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setIsKakaoShareModalOpen(false)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-neutral-200 mb-1">카톡으로 공유할 학년 선택</h3>
            <p className="text-xs text-neutral-500 mb-4">{weekLabel} 스케줄 중 선택한 학년의 스케줄만 메시지에 포함됩니다.</p>
            <div className="flex flex-col gap-2 mb-4">
              {shareGradeGroups.map(g => {
                const isActive = selectedShareGrades.includes(g.key);
                return (
                  <button key={g.key} type="button" onClick={() => toggleShareGrade(g.key)} disabled={g.count === 0} className={`flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-bold border transition disabled:opacity-40 disabled:cursor-not-allowed ${isActive ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300' : 'bg-neutral-800/60 border-neutral-700 text-neutral-400 hover:bg-neutral-800'}`}>
                    {g.label}
                    <span className="text-xs font-normal text-neutral-500">{g.count}건</span>
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setIsKakaoShareModalOpen(false)} className="flex-1 px-3 py-2.5 bg-neutral-800 text-neutral-300 rounded-md text-sm font-bold hover:bg-neutral-700 transition">취소</button>
              <button onClick={executeKakaoShare} className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#FEE500] hover:bg-[#FDD835] text-[#191919] rounded-md text-sm font-bold transition">
                <Share2 className="w-4 h-4" /> 공유하기
              </button>
            </div>
          </div>
        </div>
      )}

      {infoAlert.show && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-indigo-400/20 border border-indigo-400/50 rounded-full flex items-center justify-center mb-4 text-indigo-400">
              <Lightbulb className="w-6 h-6" />
            </div>
            <p className="text-base text-neutral-200 font-medium mb-6 break-keep whitespace-pre-line">{infoAlert.message}</p>
            <button onClick={() => setInfoAlert({ show: false, message: '' })}
              className="w-full py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition">확인</button>
          </div>
        </div>
      )}

    </div>
  );
}