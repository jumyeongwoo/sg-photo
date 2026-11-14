"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean } from '@/lib/utils';
import { useStudentAuth, useLogout } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import StudentPageHeader from '@/components/StudentPageHeader';
import ExhibitionFloorPlan, { FloorPlanSlot } from '@/components/ExhibitionFloorPlan';
import { FLOORS, slotTypeForCategory } from '@/lib/exhibitionLayout';
import { GraduationCap, Ticket, Clock, UsersRound, CheckCircle, AlertTriangle, Lock } from 'lucide-react';

type Tier = { min_penalty: number; start_time: string };

export default function ExhibitionPage() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);
  const handleLogout = useLogout();

  const [loading, setLoading] = useState(true);
  const [participant, setParticipant] = useState<any | null>(null);
  const [teammates, setTeammates] = useState<any[]>([]);
  const [penaltyCount, setPenaltyCount] = useState(0);
  const [settings, setSettings] = useState<{ ticketing_end_time: string | null; tiers: Tier[] } | null>(null);
  const [slots, setSlots] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [isSubmitting, setIsSubmitting] = useState(false);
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
      supabase.from('exhibition_penalties').select('id', { count: 'exact', head: true }).eq('student_id', studentId),
      supabase.from('exhibition_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('exhibition_slots').select('*').eq('is_active', true),
      supabase.from('exhibition_reservations').select('slot_id, student_id'),
    ]);
    setParticipant(p.data);
    setPenaltyCount(isStaff ? 0 : (pen.count || 0)); // 조교는 페널티와 무관하게 0회로 취급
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

  const countdown = (target: Date) => {
    const diff = Math.max(0, target.getTime() - now.getTime());
    const d = Math.floor(diff / 86400000), h = Math.floor((diff % 86400000) / 3600000), m = Math.floor((diff % 3600000) / 60000), s = Math.floor((diff % 60000) / 1000);
    return `${d > 0 ? `${d}일 ` : ''}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleSlotClick = (slot: FloorPlanSlot) => {
    if (!studentId || isSubmitting) return;
    if (myReservation) { setCustomAlert({ show: true, message: `이미 ${mySlot?.label || ''} 자리를 선점하셨습니다.`, type: 'alert' }); return; }
    if (slot.reservations.length > 0) { setCustomAlert({ show: true, message: '이미 선점된 자리입니다.', type: 'alert' }); return; }
    if (phase !== 'open') { setCustomAlert({ show: true, message: phase === 'before' ? '아직 자리 선점 시작 전입니다.' : '지금은 선점할 수 없습니다.', type: 'alert' }); return; }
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
    setCustomAlert({ show: true, message: `🎉 ${data.slot_label} 자리 선점이 완료되었습니다!`, type: 'alert' });
    fetchAll();
  };

  if (isAuthLoading || !session) return <div className="min-h-dvh bg-neutral-950"></div>;

  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-md focus:bg-amber-600 focus:text-white focus:font-bold">본문으로 바로가기</a>
      <StudentSidebar userInfo={userInfo} />

      <main id="main-content" className="flex-1 p-4 md:p-8 overflow-y-auto overflow-x-hidden custom-scrollbar">
        <StudentPageHeader
          title={<><GraduationCap className="w-6 h-6 text-neutral-400" />졸업전시</>}
          subtitle="졸업전시 자리 선점 — 시작 시각이 되면 본인 분야의 자리를 먼저 고를 수 있습니다."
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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
                <h3 className="text-xs font-bold text-neutral-500 mb-3 flex items-center gap-1.5"><UsersRound className="w-3.5 h-3.5" /> 내 분야</h3>
                {participant?.category ? (
                  <>
                    <p className="text-lg font-extrabold text-neutral-100">{participant.category}</p>
                    <p className={`text-xs mt-1 font-bold ${myType === 'video' ? 'text-[#8fb0ff]' : 'text-[#ff8a98]'}`}>{myType === 'video' ? '파란색(영상) 자리' : '빨간색(사진) 자리'}만 선택할 수 있어요</p>
                    {participant.category === '영상(팀)' && (
                      <p className="text-xs text-neutral-400 mt-2 break-keep">팀원: {teammates.length === 0 ? '지정 전' : teammates.map(t => names.get(t.student_id) || t.student_id).join(', ')}</p>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-neutral-400 break-keep">{isStaff ? '조교 계정은 분야가 없어도 배치 현황을 볼 수 있습니다.' : '분야가 아직 설정되지 않았습니다. 조교에게 문의해주세요.'}</p>
                )}
              </section>

              <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
                <h3 className="text-xs font-bold text-neutral-500 mb-3 flex items-center gap-1.5"><Ticket className="w-3.5 h-3.5" /> 내 선점 시작 시각</h3>
                {phase === 'unset' ? <p className="text-sm text-neutral-400">아직 선점 일정이 정해지지 않았습니다.</p> : (
                  <>
                    <p className="text-sm text-neutral-200 font-bold">{formatDateTimeClean(myStart!.toISOString())}</p>
                    <p className="text-[11px] text-neutral-500 mt-1">종료 {endAt ? formatDateTimeClean(endAt.toISOString()) : '-'}</p>
                    <p className="text-[11px] text-neutral-500 mt-2 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {isStaff ? "조교는 페널티와 무관하게 0회 기준이 적용됩니다." : `졸업전시 페널티 ${penaltyCount}회 기준`}</p>
                  </>
                )}
              </section>

              <section className={`rounded-xl p-5 border ${myReservation ? 'bg-emerald-500/10 border-emerald-500/30' : phase === 'open' ? 'bg-amber-500/10 border-amber-500/30' : 'bg-neutral-900 border-neutral-800'}`}>
                <h3 className="text-xs font-bold text-neutral-500 mb-3 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> 상태</h3>
                {myReservation ? (
                  <><p className="text-lg font-extrabold text-emerald-400 flex items-center gap-2"><CheckCircle className="w-5 h-5" /> 선점 완료</p><p className="text-sm text-neutral-200 mt-1">내 자리: <span className="font-bold">{mySlot?.label || '-'}</span> ({mySlot ? `${mySlot.floor}층` : ''})</p></>
                ) : phase === 'before' ? (
                  <><p className="text-xs text-neutral-400">시작까지</p><p className="text-2xl font-mono font-extrabold text-neutral-100 tabular-nums">{countdown(myStart!)}</p></>
                ) : phase === 'open' ? (
                  <><p className="text-lg font-extrabold text-amber-400">자리 선점 진행 중</p><p className="text-xs text-neutral-400 mt-1">종료까지 {endAt ? countdown(endAt) : '-'}</p></>
                ) : phase === 'closed' ? (
                  <p className="text-lg font-extrabold text-neutral-400">자리 선점 마감</p>
                ) : <p className="text-sm text-neutral-500">대기 중</p>}
              </section>
            </div>

            <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <h3 className="text-sm md:text-base font-semibold text-neutral-100">전시 배치도</h3>
                <div className="flex items-center gap-4 text-[11px] text-neutral-400">
                  <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm border-2 border-rose-500" /> 사진 (빈 자리)</span>
                  <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm border-2 border-blue-500" /> 영상 (빈 자리)</span>
                  <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm bg-rose-500" /> 선점됨</span>
                  <span className="flex items-center gap-1.5"><span className="w-6 h-3 rounded-sm bg-green-500" /> 내 자리</span>
                </div>
              </div>
              <p className="text-[11px] text-neutral-500 mb-5">{phase === 'open' && !myReservation && myType ? '비어 있는 자리를 눌러 선점하세요. 선점 후에는 변경할 수 없습니다.' : '자리를 누르면 선점 상태를 볼 수 있어요.'}</p>
              <div className="space-y-8">
                {FLOORS.map(f => (
                  <div key={f.floor}>
                    <div className="flex items-baseline gap-2 mb-2"><h4 className="text-sm font-bold text-neutral-200">{f.title}</h4><span className="text-[11px] text-neutral-500">{f.meta}</span></div>
                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 md:p-5">
                      <ExhibitionFloorPlan
                        floorDef={f}
                        slots={floorPlanSlots.filter(s => s.floor === f.floor)}
                        onSlotClick={myType ? handleSlotClick : undefined}
                        selectableType={isStaff && !myType ? null : myType}
                        highlightStudentId={studentId}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
