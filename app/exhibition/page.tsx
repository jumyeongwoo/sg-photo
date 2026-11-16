"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean } from '@/lib/utils';
import { useStudentAuth, useLogout } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import StudentPageHeader from '@/components/StudentPageHeader';
import ExhibitionFloorPlan, { FloorPlanSlot } from '@/components/ExhibitionFloorPlan';
import ExhibitionCatalogTab from '@/components/ExhibitionCatalogTab';
import { FLOORS, slotTypeForCategory } from '@/lib/exhibitionLayout';
import { GraduationCap, Ticket, Clock, UsersRound, CheckCircle, AlertTriangle, Lock, X, Timer, LayoutGrid, BookOpen } from 'lucide-react';

type Tier = { min_penalty: number; start_time: string };

export default function ExhibitionPage() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);
  const handleLogout = useLogout();

  const [loading, setLoading] = useState(true);
  const [participant, setParticipant] = useState<any | null>(null);
  const [teammates, setTeammates] = useState<any[]>([]);
  const [penaltyCount, setPenaltyCount] = useState(0);
  const [penaltyList, setPenaltyList] = useState<{ id: number; reason: string; created_at: string }[]>([]);
  const [settings, setSettings] = useState<{ ticketing_end_time: string | null; tiers: Tier[] } | null>(null);
  const [slots, setSlots] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [slotModalId, setSlotModalId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'seat' | 'catalog' | 'penalty'>('seat');
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isStaff = userInfo?.role === '조교';
  const studentId: string | undefined = userInfo?.rawStudentId;

  const fetchAll = async () => {
    if (!studentId) return;
    const [p, pen, s, sl, r] = await Promise.all([
      supabase.from('exhibition_participants').select('*').eq('student_id', studentId).maybeSingle(),
      supabase.from('exhibition_penalties').select('id, reason, created_at').eq('student_id', studentId).order('created_at', { ascending: false }),
      supabase.from('exhibition_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('exhibition_slots').select('*').eq('is_active', true),
      supabase.from('exhibition_reservations').select('slot_id, student_id'),
    ]);
    setParticipant(p.data);
    setPenaltyList(pen.data || []);
    setPenaltyCount(isStaff ? 0 : (pen.data?.length || 0)); // 조교는 자리 선점에서 페널티와 무관하게 0회로 취급
    setSettings(s.data ? { ticketing_end_time: s.data.ticketing_end_time, tiers: (s.data.tiers || []) as Tier[] } : null);
    setSlots(sl.data || []);
    setReservations(r.data || []);

    if (p.data?.team_id) {
      const { data: mates } = await supabase.from('exhibition_participants').select('student_id').eq('team_id', p.data.team_id).neq('student_id', studentId);
      setTeammates(mates || []);
    } else setTeammates([]);

    const ids = Array.from(new Set((r.data || []).map((x: any) => x.student_id)));
    if (ids.length > 0) {
      const { data: users } = await supabase.from('users').select('student_id, name').in('student_id', ids);
      setNames(new Map((users || []).map(u => [u.student_id, u.name])));
    }
    setLoading(false);
  };

  // 선점 현황만 빠르게 갱신 (실시간 이벤트·폴링에서 호출)
  const refreshReservations = async () => {
    const { data } = await supabase.from('exhibition_reservations').select('slot_id, student_id');
    if (!data) return;
    setReservations(data);
    const ids = Array.from(new Set(data.map((x: any) => x.student_id)));
    const missing = ids.filter(id => !namesRef.current.has(id));
    if (missing.length > 0) {
      const { data: users } = await supabase.from('users').select('student_id, name').in('student_id', missing);
      if (users?.length) setNames(prev => { const m = new Map(prev); users.forEach(u => m.set(u.student_id, u.name)); return m; });
    }
  };
  const namesRef = useRef(names);
  useEffect(() => { namesRef.current = names; }, [names]);

  useEffect(() => {
    if (!studentId) return;
    // 구독이 붙은 뒤 첫 로드를 해야 그 사이 생긴 변경을 놓치지 않음
    const ch = supabase.channel('student_exhibition_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_reservations' }, refreshReservations)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_settings' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_slots' }, fetchAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_participants' }, fetchAll)
      // 삭제 이벤트는 student_id 필터를 걸면 전달되지 않아서(이전 행에 PK만 실림) 필터 없이 받음
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exhibition_penalties' }, fetchAll)
      .subscribe(status => { if (status === 'SUBSCRIBED') fetchAll(); });
    const fallback = setTimeout(() => fetchAll(), 2500); // 실시간 연결이 늦어도 화면은 뜨도록
    const onVisible = () => { if (document.visibilityState === 'visible') fetchAll(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => { clearTimeout(fallback); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', onVisible); supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const canSee = isStaff || !!participant?.is_visible;
  const myType = slotTypeForCategory(participant?.category);

  // 내 페널티 횟수 이하인 구간 중 가장 큰 구간의 시작 시간이 적용됨 (RPC와 동일한 규칙)
  const myStart = useMemo(() => {
    if (!settings) return null;
    const tier = [...settings.tiers].filter(t => t.min_penalty <= penaltyCount).sort((a, b) => b.min_penalty - a.min_penalty)[0];
    return tier ? new Date(tier.start_time) : null;
  }, [settings, penaltyCount]);
  const endAt = settings?.ticketing_end_time ? new Date(settings.ticketing_end_time) : null;
  // 구간 표시용: 페널티 횟수 오름차순, 각 구간의 범위(N~M회 / N회 이상)와 내 구간 여부
  const tierRows = useMemo(() => {
    const sorted = [...(settings?.tiers || [])].sort((a, b) => a.min_penalty - b.min_penalty);
    const mine = sorted.filter(t => t.min_penalty <= penaltyCount).slice(-1)[0];
    return sorted.map((t, i) => {
      const next = sorted[i + 1];
      const range = !next ? (t.min_penalty === 0 ? '페널티 없음 · 0회 이상' : `${t.min_penalty}회 이상`)
        : next.min_penalty - t.min_penalty === 1 ? `${t.min_penalty}회`
        : `${t.min_penalty}~${next.min_penalty - 1}회`;
      return { ...t, range, isMine: mine === t };
    });
  }, [settings, penaltyCount]);

  const phase: 'unset' | 'before' | 'open' | 'closed' = !settings?.ticketing_end_time || !myStart ? 'unset' : now < myStart ? 'before' : endAt && now > endAt ? 'closed' : 'open';

  // 실시간 이벤트가 유실돼도 현황이 어긋나지 않도록 폴링 보강: 선점 진행 중엔 2초, 그 외엔 15초
  useEffect(() => {
    if (!studentId || !canSee) return;
    const ms = phase === 'open' || phase === 'before' ? 2000 : 15000;
    const t = setInterval(() => { if (document.visibilityState === 'visible') refreshReservations(); }, ms);
    return () => clearInterval(t);
  }, [studentId, canSee, phase]);

  const myReservation = useMemo(() => reservations.find(r => r.student_id === studentId) || null, [reservations, studentId]);
  const mySlot = useMemo(() => (myReservation ? slots.find(s => s.id === myReservation.slot_id) : null), [myReservation, slots]);

  const floorPlanSlots = useMemo<FloorPlanSlot[]>(() => slots.map(s => ({
    ...s,
    reservations: reservations.filter(r => r.slot_id === s.id).map(r => ({ student_id: r.student_id, name: names.get(r.student_id) })),
  })), [slots, reservations, names]);

  const countdownLong = (target: Date) => {
    const diff = Math.max(0, target.getTime() - now.getTime());
    const d = Math.floor(diff / 86400000), h = Math.floor((diff % 86400000) / 3600000), m = Math.floor((diff % 3600000) / 60000), sec = Math.floor((diff % 60000) / 1000);
    return `${String(d).padStart(2, '0')}일 ${String(h).padStart(2, '0')}시간 ${String(m).padStart(2, '0')}분 ${String(sec).padStart(2, '0')}초`;
  };

  const countdown = (target: Date) => {
    const diff = Math.max(0, target.getTime() - now.getTime());
    const d = Math.floor(diff / 86400000), h = Math.floor((diff % 86400000) / 3600000), m = Math.floor((diff % 3600000) / 60000), s = Math.floor((diff % 60000) / 1000);
    return `${d > 0 ? `${d}일 ` : ''}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleSlotClick = (slot: FloorPlanSlot) => setSlotModalId(slot.id);

  // 모달은 항상 최신 현황을 보여줘야 하므로 id로만 들고 있다가 렌더 때 찾음
  const modalSlot = useMemo(() => (slotModalId == null ? null : floorPlanSlots.find(s => s.id === slotModalId) || null), [slotModalId, floorPlanSlots]);
  useEffect(() => {
    document.body.style.overflow = modalSlot ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [modalSlot]);

  // 모달 버튼 상태: yellow(남은 시간) / green(선점 가능) / gray(불가·완료) / mine(내 자리)
  const modalAction = (slot: FloorPlanSlot): { kind: 'yellow' | 'green' | 'gray' | 'mine'; text: string } => {
    const taken = slot.reservations.length > 0;
    const takenNames = slot.reservations.map(r => r.name || r.student_id).join(', ');
    if (taken && slot.reservations.some(r => r.student_id === studentId)) return { kind: 'mine', text: `내 자리 (${takenNames})` };
    if (taken) return { kind: 'gray', text: `선점 완료 (${takenNames})` };
    if (!slot.is_active) return { kind: 'gray', text: '사용하지 않는 자리' };
    if (!myType) return { kind: 'gray', text: isStaff ? '조교 계정은 선점할 수 없어요' : '분야가 설정되지 않았어요' };
    if (slot.slot_type !== myType) return { kind: 'gray', text: `${slot.slot_type === 'video' ? '영상' : '사진'} 분야 자리예요` };
    if (myReservation) return { kind: 'gray', text: `이미 ${mySlot?.label || ''} 자리를 선점했어요` };
    if (phase === 'unset') return { kind: 'gray', text: '선점 일정이 아직 정해지지 않았어요' };
    if (phase === 'closed') return { kind: 'gray', text: '자리 선점 마감' };
    if (phase === 'before') return { kind: 'yellow', text: `자리 선점까지 ${countdownLong(myStart!)} 남았습니다` };
    return { kind: 'green', text: isSubmitting ? '선점 중...' : '선점하기' };
  };

  const requestClaim = (slot: FloorPlanSlot) => {
    if (!studentId || isSubmitting) return;
    const teamNote = participant?.category === '영상(팀)' && teammates.length > 0 ? `\n팀원 ${teammates.length}명도 같은 자리로 함께 등록됩니다.` : '';
    setCustomAlert({
      show: true, type: 'confirm',
      message: `${slot.label} 자리를 선점하시겠습니까?\n선점 후에는 변경할 수 없습니다.${teamNote}`,
      onConfirm: () => executeClaim(slot),
    });
  };

  const executeClaim = async (slot: FloorPlanSlot) => {
    setIsSubmitting(true);
    const { data, error } = await supabase.rpc('claim_exhibition_slot', { p_slot_id: slot.id, p_student_id: studentId });
    setIsSubmitting(false);
    if (error) { setCustomAlert({ show: true, message: `선점 중 오류가 발생했습니다.\n${error.message}`, type: 'alert' }); return; }
    if (!data?.ok) { setCustomAlert({ show: true, message: data?.error || '선점에 실패했습니다.', type: 'alert' }); fetchAll(); return; }
    setSlotModalId(null);
    setCustomAlert({ show: true, message: `🎉 ${data.slot_label} 자리 선점이 완료되었습니다!`, type: 'alert' });
    fetchAll();
  };

  if (isAuthLoading || !session) return <div className="min-h-dvh bg-neutral-950"></div>;

  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      {modalSlot && (() => {
        const action = modalAction(modalSlot);
        const btnClass = action.kind === 'green' ? 'bg-green-500 hover:bg-green-400 text-white shadow-lg shadow-green-500/20'
          : action.kind === 'yellow' ? 'bg-yellow-400 text-neutral-950 cursor-default'
          : action.kind === 'mine' ? 'bg-green-500/15 border border-green-500/50 text-green-300 cursor-default'
          : 'bg-neutral-700 text-neutral-300 cursor-default';
        const typeColor = modalSlot.slot_type === 'video' ? 'text-blue-400' : 'text-rose-400';
        return (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setSlotModalId(null)}>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 w-full max-w-sm shadow-2xl relative" onClick={e => e.stopPropagation()}>
              <button onClick={() => setSlotModalId(null)} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-neutral-950 rounded-full border border-neutral-800"><X className="w-5 h-5" /></button>
              <p className="text-xs font-bold text-neutral-500 mb-1">{modalSlot.floor}층 · {modalSlot.zone} 구역</p>
              <h3 className={`text-4xl font-extrabold tracking-tight ${typeColor}`}>{modalSlot.label}</h3>
              {modalSlot.zone === 'D' && modalSlot.floor === 1 && <p className="text-sm font-bold mt-1 text-amber-400">와이어 사용 전시만 가능</p>}
              {participant?.category === '영상(팀)' && teammates.length > 0 && action.kind === 'green' && (
                <p className="text-xs text-neutral-400 mt-3 break-keep">팀원 {teammates.length}명도 같은 자리로 함께 등록됩니다.</p>
              )}
              <button
                onClick={() => action.kind === 'green' && requestClaim(modalSlot)}
                disabled={action.kind !== 'green' || isSubmitting}
                className={`w-full mt-5 py-3.5 rounded-lg text-sm font-extrabold transition flex items-center justify-center gap-2 tabular-nums break-keep ${btnClass}`}
              >
                {action.kind === 'yellow' && <Timer className="w-4 h-4 shrink-0" />}
                {action.kind === 'mine' && <CheckCircle className="w-4 h-4 shrink-0" />}
                {action.text}
              </button>
              {action.kind === 'green' && <p className="text-[11px] text-neutral-500 mt-2 text-center">선점 후에는 변경할 수 없어요.</p>}
            </div>
          </div>
        );
      })()}
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-md focus:bg-amber-600 focus:text-white focus:font-bold">본문으로 바로가기</a>
      <StudentSidebar userInfo={userInfo} />

      <main id="main-content" className="flex-1 p-4 md:p-8 overflow-y-auto overflow-x-hidden custom-scrollbar">
        <StudentPageHeader
          title={<><GraduationCap className="w-6 h-6 text-neutral-400" />졸업전시</>}
          subtitle="전시 자리 선점, 도록 작업 파일, 졸업전시 페널티를 확인할 수 있습니다."
          userInfo={userInfo}
          onLogout={handleLogout}
        />

        {loading ? <div className="p-12 text-center text-neutral-500">불러오는 중입니다...</div> : !canSee ? (
          <div className="max-w-xl bg-neutral-900 border border-neutral-800 rounded-xl p-10 text-center">
            <Lock className="w-10 h-10 text-neutral-600 mx-auto mb-4" />
            <p className="text-neutral-300 font-bold mb-1">아직 공개되지 않은 메뉴입니다.</p>
            <p className="text-sm text-neutral-500">졸업전시 참여 대상이 되면 조교가 메뉴를 열어드립니다.</p>
          </div>
        ) : (
          <div className="w-full max-w-7xl space-y-6">
            <div className="flex gap-2">
              <button onClick={() => setActiveTab('seat')} className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-5 py-3 rounded-lg text-[13px] sm:text-sm font-bold border transition break-keep ${activeTab === 'seat' ? 'bg-amber-600 border-amber-500 text-white' : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:border-neutral-700'}`}><LayoutGrid className="w-4 h-4" /> 전시 자리 선점</button>
              <button onClick={() => setActiveTab('catalog')} className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-5 py-3 rounded-lg text-[13px] sm:text-sm font-bold border transition break-keep ${activeTab === 'catalog' ? 'bg-amber-600 border-amber-500 text-white' : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:border-neutral-700'}`}><BookOpen className="w-4 h-4" /> 도록 작업</button>
              <button onClick={() => setActiveTab('penalty')} className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-5 py-3 rounded-lg text-[13px] sm:text-sm font-bold border transition break-keep ${activeTab === 'penalty' ? 'bg-amber-600 border-amber-500 text-white' : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:border-neutral-700'}`}><AlertTriangle className="w-4 h-4" /> 내 페널티{penaltyList.length > 0 && <span className={`ml-0.5 min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full text-[11px] font-extrabold ${activeTab === 'penalty' ? 'bg-white text-amber-700' : 'bg-red-500 text-white'}`}>{penaltyList.length}</span>}</button>
            </div>

            {activeTab === 'catalog' ? <ExhibitionCatalogTab /> : activeTab === 'penalty' ? (
              <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3 mb-1">
                  <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-neutral-400" /> 내 졸업전시 페널티</h3>
                  <p className="text-sm text-neutral-400">누적 <span className={`text-2xl font-extrabold tabular-nums ${penaltyList.length > 0 ? 'text-red-400' : 'text-neutral-100'}`}>{penaltyList.length}</span>회</p>
                </div>
                <p className="text-[11px] text-neutral-500 mb-4 break-keep">스튜디오 페널티와는 별개로 관리되며, 횟수에 따라 자리 선점 시작 시각이 달라집니다.</p>

                {myStart && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 rounded-lg bg-green-500/10 border border-green-500/30">
                    <span className="text-xs font-bold text-green-300 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> 현재 기준 내 선점 시작 시각</span>
                    <span className="text-sm font-extrabold text-green-200 tabular-nums">{formatDateTimeClean(myStart.toISOString())}</span>
                  </div>
                )}

                {penaltyList.length === 0 ? (
                  <div className="py-10 text-center text-sm text-neutral-500 border border-dashed border-neutral-800 rounded-lg">부여된 졸업전시 페널티가 없습니다.</div>
                ) : (
                  <ul className="space-y-2">
                    {penaltyList.map((pen, i) => (
                      <li key={pen.id} className="flex items-start gap-3 p-4 bg-neutral-950 border border-neutral-800 rounded-lg">
                        <span className="shrink-0 w-7 h-7 flex items-center justify-center rounded-full bg-red-500/10 border border-red-500/30 text-xs font-extrabold text-red-400 tabular-nums">{penaltyList.length - i}</span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-neutral-200 break-keep whitespace-pre-line">{pen.reason}</p>
                          <p className="text-[11px] text-neutral-500 mt-1">{formatDateTimeClean(pen.created_at)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[11px] text-neutral-500 mt-4 break-keep">내용에 이의가 있으면 조교에게 문의해주세요.</p>
              </section>
            ) : (<>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 flex flex-col">
                <h3 className="text-xs font-bold text-neutral-500 mb-3 flex items-center gap-1.5"><UsersRound className="w-3.5 h-3.5" /> 내 분야 · 상태</h3>
                {participant?.category ? (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="text-xl font-extrabold text-neutral-100">{participant.category}</p>
                    <p className={`text-xs font-bold ${myType === 'video' ? 'text-blue-400' : 'text-rose-400'}`}>{myType === 'video' ? '파란색(영상) 자리' : '빨간색(사진) 자리'}만 선택할 수 있어요</p>
                    {participant.category === '영상(팀)' && (
                      <p className="basis-full text-xs text-neutral-400 break-keep">팀원: {teammates.length === 0 ? '지정 전' : teammates.map(t => names.get(t.student_id) || t.student_id).join(', ')}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-neutral-400 break-keep">{isStaff ? '조교 계정은 분야가 없어도 배치 현황을 볼 수 있습니다.' : '분야가 아직 설정되지 않았습니다. 조교에게 문의해주세요.'}</p>
                )}

                <div className={`mt-4 lg:mt-auto rounded-lg border px-4 py-3 ${myReservation ? 'bg-emerald-500/10 border-emerald-500/30' : phase === 'open' ? 'bg-amber-500/10 border-amber-500/30' : 'bg-neutral-950 border-neutral-800'}`}>
                  {myReservation ? (
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <p className="text-lg font-extrabold text-emerald-400 flex items-center gap-2"><CheckCircle className="w-5 h-5" /> 선점 완료</p>
                      <p className="text-sm text-neutral-200">내 자리 <span className="text-lg font-extrabold text-green-400 ml-1">{mySlot?.label || '-'}</span>{mySlot ? <span className="text-neutral-400 ml-1">({mySlot.floor}층)</span> : null}</p>
                    </div>
                  ) : phase === 'before' ? (
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <p className="text-xs font-bold text-neutral-400 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> 내 선점 시작까지</p>
                      <p className="text-2xl font-mono font-extrabold text-neutral-100 tabular-nums">{countdown(myStart!)}</p>
                    </div>
                  ) : phase === 'open' ? (
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <p className="text-lg font-extrabold text-amber-400">자리 선점 진행 중</p>
                      <p className="text-xs text-neutral-300">배치도에서 빈 자리를 눌러 선점하세요</p>
                    </div>
                  ) : phase === 'closed' ? (
                    <p className="text-lg font-extrabold text-neutral-400">자리 선점 마감</p>
                  ) : <p className="text-sm text-neutral-500">선점 일정 대기 중</p>}
                </div>
              </section>

              <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
                <h3 className="text-xs font-bold text-neutral-500 mb-3 flex items-center gap-1.5"><Ticket className="w-3.5 h-3.5" /> 선점 일정</h3>
                {phase === 'unset' ? <p className="text-sm text-neutral-400">아직 선점 일정이 정해지지 않았습니다.</p> : (
                  <>
                    <ul className="space-y-1">
                      {tierRows.map(t => (
                        <li key={t.min_penalty} className={`flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md text-xs ${t.isMine ? 'bg-green-500/15 border border-green-500/40 text-green-300 font-bold' : 'text-neutral-400'}`}>
                          <span className="flex items-center gap-1.5">{t.isMine && <CheckCircle className="w-3.5 h-3.5" />}{t.range}</span>
                          <span className="tabular-nums">{formatDateTimeClean(t.start_time)}</span>
                        </li>
                      ))}
                    </ul>
                    {!isStaff && <button onClick={() => setActiveTab('penalty')} className="text-[11px] text-neutral-500 hover:text-neutral-300 mt-2 flex items-center gap-1 text-left transition"><AlertTriangle className="w-3 h-3 shrink-0" /> 내 졸업전시 페널티 {penaltyCount}회 → 초록색 구간이 내 시작 시각 <span className="underline underline-offset-2">내역 보기</span></button>}
                    {endAt && (
                      <div className={`mt-3 rounded-lg border px-3 py-2.5 ${phase === 'closed' ? 'bg-neutral-950 border-neutral-800' : 'bg-red-500/10 border-red-500/40'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[11px] font-bold flex items-center gap-1 ${phase === 'closed' ? 'text-neutral-500' : 'text-red-400'}`}><Clock className="w-3.5 h-3.5" /> 선점 마감</span>
                          {phase !== 'closed' && <span className="text-[11px] font-bold text-red-300 tabular-nums">{countdownLong(endAt)} 남음</span>}
                        </div>
                        <p className={`text-base font-extrabold tabular-nums mt-1 ${phase === 'closed' ? 'text-neutral-400' : 'text-neutral-100'}`}>{formatDateTimeClean(endAt.toISOString())}{phase === 'closed' ? ' · 마감됨' : ' 까지'}</p>
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>

            <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 md:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <h3 className="text-sm md:text-base font-semibold text-neutral-100">전시 배치도</h3>
                <div className="flex items-center gap-4 text-[11px] text-neutral-400">
                  <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm border-2 border-rose-500" /> 사진 (빈 자리)</span>
                  <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm border-2 border-blue-500" /> 영상 (빈 자리)</span>
                  <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm bg-rose-500" /> 선점됨</span>
                  <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm bg-green-500" /> 내 자리</span>
                </div>
              </div>
              <p className="text-[11px] text-neutral-500 mb-5">{phase === 'open' && !myReservation && myType ? '비어 있는 자리를 눌러 선점하세요. 선점 후에는 변경할 수 없습니다.' : '자리를 누르면 선점 상태와 남은 시간을 볼 수 있어요.'}</p>
              <div className="space-y-8">
                {FLOORS.map(f => (
                  <div key={f.floor}>
                    <h4 className="text-sm font-bold text-neutral-200 mb-2">{f.title}</h4>
                    <div className="bg-neutral-950 md:border md:border-neutral-800 md:rounded-xl p-0 md:p-4 -mx-3 md:mx-0 overflow-x-auto custom-scrollbar">
                      <ExhibitionFloorPlan
                        floorDef={f}
                        slots={floorPlanSlots.filter(s => s.floor === f.floor)}
                        onSlotClick={handleSlotClick}
                        selectableType={isStaff && !myType ? null : myType}
                        highlightStudentId={studentId}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
            </>)}
          </div>
        )}
      </main>
    </div>
  );
}
