"use client";

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import ModifiedBadge from '@/components/admin/ModifiedBadge';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { formatDateTimeClean, formatDateTimeWithSeconds, getRoleBadge } from '@/lib/utils';
import {
  GraduationCap, Package, Sparkles, Crown, Camera,
  AlertTriangle, CheckCircle, HelpCircle, Lightbulb, X, Hourglass, ClipboardCheck,
  ChevronUp, ChevronDown, CalendarX
} from 'lucide-react';

export default function AdminApprovals() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [pendingStudioGroups, setPendingStudioGroups] = useState<any[]>([]);
  const [pendingRentalList, setPendingRentalList] = useState<any[]>([]);
  const [expandedStudioGroups, setExpandedStudioGroups] = useState<number[]>([]);

  const [customAlert, setCustomAlert] = useState<{
    show: boolean, message: React.ReactNode | string, type?: 'alert' | 'confirm', onConfirm?: () => void
  }>({ show: false, message: '', type: 'alert' });

  const [penaltyModal, setPenaltyModal] = useState({
    show: false, targets: [] as { name: string, studentId: string, role: string, deptInfo: string, currentPoints: number }[], reason: '', points: 1, isLoading: false
  });

  const [penaltyResultModal, setPenaltyResultModal] = useState({
    show: false, results: [] as { name: string, studentId: string, added: number, total: number }[]
  });
  const [suspendDates, setSuspendDates] = useState<Record<string, string>>({});
  const [suspending, setSuspending] = useState<Record<string, boolean>>({});
  const [suspendedUntil, setSuspendedUntil] = useState<Record<string, string>>({});

  const applySuspend = async (studentId: string) => {
    const date = suspendDates[studentId];
    if (!date) return;
    setSuspending(prev => ({ ...prev, [studentId]: true }));
    await supabase.from('users').update({ penalty_end_date: `${date}T23:59:59` }).eq('student_id', studentId);
    setSuspending(prev => ({ ...prev, [studentId]: false }));
    setSuspendedUntil(prev => ({ ...prev, [studentId]: date }));
  };

  const [now, setNow] = useState(new Date());

  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 10000); return () => clearInterval(timer); }, []);

  useEffect(() => {
    if (customAlert.show || penaltyModal.show || penaltyResultModal.show) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show, penaltyModal.show, penaltyResultModal.show]);

  const fetchPendingLists = useCallback(async () => {
    try {
      const { data: allSchedules } = await supabase.from('studio_schedules').select('*');
      // 선착순 순위는 거절되지 않은 전체 신청(대기중+승인완료) 기준의 신청 순서로 고정 부여 — 승인/거절로 목록에서 빠져도 남은 건들의 순위가 당겨지지 않도록 함
      const { data: allSrData } = await supabase.from('studio_reservations').select('*').neq('status', '거절됨').order('created_at', { ascending: true });
      let groupedStudio: any[] = [];

      if (allSrData && allSrData.length > 0 && allSchedules) {
        const scheduleRankCounters: Record<number, number> = {};
        // 페널티 후순위(예약 시점 정지 상태)는 같은 스케줄 안에서 무조건 뒤 순위
        const orderedAll = [...allSrData].sort((a, b) => (a.penalty_deprioritized === b.penalty_deprioritized ? 0 : a.penalty_deprioritized ? 1 : -1));
        const rankedAll = orderedAll.map(r => {
          scheduleRankCounters[r.schedule_id] = (scheduleRankCounters[r.schedule_id] || 0) + 1;
          return { ...r, rank: scheduleRankCounters[r.schedule_id] };
        });
        const srData = rankedAll.filter(r => r.status === '대기중');
        const studentIds = [...new Set(srData.map(r => r.student_id))];
        const { data: usersData } = await supabase.from('users').select('name, student_id, penalty_end_date').in('student_id', studentIds);
        const groupMap = srData.reduce((acc: any, cur: any) => {
          if (!acc[cur.schedule_id]) {
            const matchSched = allSchedules.find(s => s.id === cur.schedule_id);
            if (!matchSched) return acc;
            acc[cur.schedule_id] = { schedule_id: cur.schedule_id, schedule_name: matchSched.schedule_name, usage_start_time: matchSched.usage_start_time, usage_end_time: matchSched.usage_end_time, apply_start_time: matchSched.apply_start_time, apply_end_time: matchSched.apply_end_time, reservations: [] };
          }
          const matchedUser = usersData?.find(u => u.student_id === cur.student_id);
          acc[cur.schedule_id].reservations.push({
            ...cur,
            user_name: matchedUser?.name || cur.student_id,
            is_manual: !matchedUser,
            studio_room: cur.studio_room || '스튜디오',
            schedule_name: allSchedules.find(s => s.id === cur.schedule_id)?.schedule_name || '스케줄',
            isPenaltyDeprioritized: !!cur.penalty_deprioritized
          });
          return acc;
        }, {});

        groupedStudio = (Object.values(groupMap) as any[]).sort((a, b) =>
          new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime()
        );
      }
      setPendingStudioGroups(groupedStudio);

      const { data: resRental } = await supabase.from('equipment_rentals').select('*').eq('status', '대기중').order('created_at', { ascending: true });
      let erData: any[] = [];
      if (resRental && resRental.length > 0) {
        const rentalStudentIds = [...new Set(resRental.map(r => r.student_id))];
        const { data: rentalUsersData } = await supabase.from('users').select('name, student_id').in('student_id', rentalStudentIds);
        erData = resRental.map(rental => {
          const foundUser = rentalUsersData?.find(u => u.student_id === rental.student_id);
          return { ...rental, user_name: foundUser?.name || rental.student_id || '알 수 없음', is_manual: !foundUser };
        });
      }
      setPendingRentalList(erData);
    } catch (error) { console.error(error); }
  }, []);

  useEffect(() => {
    if (!userInfo) return;
    fetchPendingLists();
    const adminChannel = supabase.channel('admin_approvals_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, fetchPendingLists)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, fetchPendingLists)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, fetchPendingLists)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'equipment_rentals' }, fetchPendingLists)
      .subscribe();
    return () => { supabase.removeChannel(adminChannel); };
  }, [userInfo, fetchPendingLists]);

  const toggleStudioGroup = (id: number) => { setExpandedStudioGroups(prev => prev.includes(id) ? prev.filter(groupId => groupId !== id) : [...prev, id]); };

  const handleUpdateStatus = (type: 'studio' | 'rental', item: any, newStatus: '승인완료' | '거절됨') => {
    const isApprove = newStatus === '승인완료';
    const actionNode = isApprove ? <span className="text-emerald-400 font-extrabold text-lg">승인</span> : <span className="text-red-400 font-extrabold text-lg">거절</span>;
    const targetName = type === 'studio' ? '스튜디오 예약' : '기자재 반출 예약';

    const detailBox = (
      <div className="mt-4 p-3 bg-neutral-950 border border-neutral-800 rounded-lg text-[13px] text-neutral-300 flex items-center justify-center gap-2 shadow-inner">
        <span className="font-extrabold text-neutral-200">[{type === 'studio' ? item.studio_room : (item.equipment_codes || '기자재')}]</span>
        <Crown className="w-3.5 h-3.5 text-indigo-400" />
        <span className="font-medium">{item.user_name}{item.is_manual ? ' (기타)' : `(${item.student_id})`}</span>
      </div>
    );

    setCustomAlert({
      show: true, type: 'confirm',
      message: ( <div className="flex flex-col text-center"><p className="text-base font-medium text-neutral-200 break-keep">해당 {targetName} 건을 <br/>{actionNode} 처리하시겠습니까?</p>{detailBox}</div> ),
      onConfirm: async () => {
        const tableName = type === 'studio' ? 'studio_reservations' : 'equipment_rentals';
        const { error } = await supabase.from(tableName).update({ status: newStatus }).eq('id', item.id);

        if (error) { setCustomAlert({ show: true, message: '상태 업데이트 중 오류가 발생했습니다.', type: 'alert' }); }
        else {
          setCustomAlert({ show: true, message: <p className="font-medium">성공적으로 {actionNode} 처리되었습니다.</p>, type: 'alert' });
          fetchPendingLists();
          try {
            const itemName = type === 'studio' ? `${item.schedule_name} / ${item.studio_room}` : (item.equipment_codes || '기자재');
            const isApproved = newStatus === '승인완료';
            const targetIds = [item.student_id];
            if (item.team_members) {
              item.team_members.split(/[,/]/).forEach((m: string) => {
                const match = m.match(/(.+?)\s*\((.+?)\)/);
                if (match && !match[2].trim().includes('외부') && !targetIds.includes(match[2].trim())) targetIds.push(match[2].trim());
              });
            }
            await fetch('/api/send-notification', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: `${isApproved ? '✅' : '❌'} ${type === 'studio' ? '스튜디오 예약' : '기자재 반출'} ${isApproved ? '승인' : '거절'}`,
                body: `[${itemName}] 예약이 ${isApproved ? '승인' : '거절'}되었습니다.`,
                targetStudentIds: targetIds
              })
            });
          } catch (err) {}
        }
      }
    });
  };

  const openPenaltyModal = async (item: any) => {
    const rawTargets: { name: string, studentId: string, role: string }[] = [{ name: item.user_name, studentId: item.student_id, role: '신청자' }];
    if (item.team_members) {
      item.team_members.split(/[,/]/).forEach((m: string) => {
        const match = m.match(/(.+?)\s*\((.+?)\)/);
        if (match && !match[2].trim().includes('외부') && !rawTargets.some(t => t.studentId === match[2].trim())) rawTargets.push({ name: match[1].trim(), studentId: match[2].trim(), role: '인원' });
      });
    }
    const { data: usersData } = await supabase.from('users').select('student_id, grade, class_name').in('student_id', rawTargets.map(t => t.studentId));
    const { data: penaltiesData } = await supabase.from('penalties').select('student_id, points').in('student_id', rawTargets.map(t => t.studentId));
    setPenaltyModal({ show: true, reason: '', points: 1, isLoading: false, targets: rawTargets.map(t => {
      const matchUser = usersData?.find(u => u.student_id === t.studentId);
      const currentTotal = (penaltiesData || []).filter(p => p.student_id === t.studentId).reduce((acc, p) => acc + (Number(p.points) || 0), 0);
      return { ...t, deptInfo: matchUser ? (matchUser.grade && matchUser.class_name ? `${matchUser.grade}학년 ${matchUser.class_name}반` : (matchUser.grade ? `${matchUser.grade}학년` : (matchUser.class_name ? `${matchUser.class_name}반` : '정보 없음'))) : '미가입/정보없음', currentPoints: Math.max(0, currentTotal) };
    }) });
  };

  const executePenalty = async () => {
    if (!penaltyModal.reason.trim()) { setCustomAlert({ show: true, message: "페널티 사유를 입력해주세요.", type: 'alert' }); return; }
    setPenaltyModal(prev => ({ ...prev, isLoading: true }));

    const results = [];
    const pointsToApply = Number(penaltyModal.points);
    const reasonText = penaltyModal.reason.trim();

    for (const target of penaltyModal.targets) {
      try {
        const response = await fetch('/api/penalties', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ student_id: target.studentId, points: pointsToApply, reason: reasonText })
        });
        if (response.ok) {
          const resData = await response.json();
          results.push({ name: target.name, studentId: target.studentId, added: pointsToApply, total: resData.finalPoints });
        }
      } catch (err) { console.error(err); }
    }

    setPenaltyModal({ show: false, targets: [], reason: '', points: 1, isLoading: false });
    setPenaltyResultModal({ show: true, results });
  };

  if (isAuthLoading) return null;
  const totalStudioPendingCount = pendingStudioGroups.reduce((acc, group) => acc + group.reservations.length, 0);

  return (
    <div className="w-full p-4 md:p-8 font-sans selection:bg-indigo-400/30">

      {customAlert.show && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-5">
              {customAlert.type === 'confirm' ? <HelpCircle className="w-6 h-6 text-indigo-400" /> : <Lightbulb className="w-6 h-6 text-indigo-400" />}
            </div>
            <div className="w-full mb-8">{customAlert.message}</div>
            <div className="flex gap-3 w-full">
              {customAlert.type === 'confirm' && <button onClick={() => setCustomAlert({ ...customAlert, show: false })} className="flex-1 py-3 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 font-bold transition">취소</button>}
              <button onClick={() => { if (customAlert.onConfirm) customAlert.onConfirm(); if (customAlert.type === 'alert') setCustomAlert({ ...customAlert, show: false }); }} className="flex-1 py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition shadow-lg shadow-indigo-900/20">확인</button>
            </div>
          </div>
        </div>
      )}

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
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20 whitespace-nowrap">현재 {t.currentPoints}점</span>
                        <span className="text-xs text-neutral-500 font-mono">{t.studentId}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-neutral-400 mb-2 block">부여 점수</label>
                <div className="relative w-32">
                  <input type="number" min="1" max="10" value={penaltyModal.points} onChange={e => setPenaltyModal({...penaltyModal, points: Number(e.target.value)})} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 text-neutral-200 font-bold focus:outline-none focus:border-red-500/50 transition pr-8 no-spinner" />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-500 text-sm font-medium pointer-events-none">점</span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2">페널티 부여 사유</label>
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
                    <div className="flex flex-col gap-0.5"><span className="text-sm text-neutral-200 font-bold">{res.name} <span className="text-xs text-neutral-500 font-mono font-medium">({res.studentId})</span></span></div>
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
            <ClipboardCheck className="w-6 h-6 text-indigo-400" /> 승인 대기 목록
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학생들이 신청한 스튜디오 및 기자재 반출 예약을 검토하고 승인합니다.</p>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 items-start">

        {/* ── 스튜디오 예약 ── */}
        <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6 flex flex-col shadow-sm">
          <div className="flex items-center justify-between mb-5 border-b border-neutral-800 pb-4">
            <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
              <Camera className="w-5 h-5 text-indigo-300" /> 스튜디오 예약 대기
              <span className="text-xs font-bold text-indigo-300 ml-1">총 {totalStudioPendingCount}건</span>
            </h3>
          </div>
          <div className="space-y-3">
            {pendingStudioGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-lg">
                <Sparkles className="w-8 h-8 mb-3 text-neutral-700" />
                <p>현재 스튜디오 승인 대기 건이 없습니다.</p>
              </div>
            ) : (
              pendingStudioGroups.map((group) => {
                const isExpanded = expandedStudioGroups.includes(group.schedule_id);
                const isBookingActive = now.getTime() <= new Date(group.apply_end_time).getTime();
                return (
                  <div key={group.schedule_id} className="bg-neutral-950 border border-neutral-800 rounded-lg overflow-hidden transition hover:border-neutral-700">
                    <button
                      onClick={() => toggleStudioGroup(group.schedule_id)}
                      className="w-full p-4 flex items-center justify-between hover:bg-neutral-900/60 transition text-left outline-none"
                    >
                      <div className="flex flex-col gap-1.5 pr-4 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-neutral-200 text-sm">{group.schedule_name}</span>
                          <span className={`text-[10px] font-bold whitespace-nowrap flex items-center gap-1 ${isBookingActive ? 'text-blue-400' : 'text-neutral-400'}`}>
                            {!isBookingActive && <Hourglass className="w-3 h-3" />}
                            {isBookingActive ? '예약 진행 중' : '예약 마감'}
                          </span>
                        </div>
                        <span className="text-[11px] text-neutral-400">사용 {formatDateTimeClean(group.usage_start_time)} ~ {formatDateTimeClean(group.usage_end_time)}</span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[11px] font-bold text-indigo-400 whitespace-nowrap">{group.reservations.length}건 대기</span>
                        <div className="text-neutral-500 bg-neutral-900 p-1.5 rounded-md border border-neutral-800 flex items-center justify-center">
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </div>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="p-3 space-y-3 border-t border-neutral-800/80">
                        {group.reservations.map((item: any) => (
                          <div key={item.id} className="bg-neutral-900/50 border border-neutral-800 rounded-lg p-4 flex flex-col gap-3">
                            {/* Card header */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-bold text-neutral-100 text-sm truncate">{item.studio_room}</span>
                                {item.isPenaltyDeprioritized && <span className="text-[10px] font-bold text-red-400 shrink-0">페널티 후순위</span>}
                                <ModifiedBadge modified={item.modified} modifiedAt={item.modified_at} />
                              </div>
                              <button
                                onClick={(e) => { e.stopPropagation(); openPenaltyModal(item); }}
                                className="flex items-center gap-1 px-2 py-1 bg-red-500/10 text-red-400 border border-red-500/20 rounded-md hover:bg-red-500/20 transition text-[10px] font-bold shrink-0"
                                title="페널티 부여"
                              >
                                <AlertTriangle className="w-3 h-3" /> 페널티
                              </button>
                            </div>

                            <span className="text-[11px] text-neutral-500">{item.modified ? '수정일시' : '신청일시'}: {formatDateTimeWithSeconds(item.created_at)}</span>

                            {/* Detail grid */}
                            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px] bg-neutral-950/80 p-3 rounded-md border border-neutral-800/50">
                              <span className="text-neutral-500 font-semibold whitespace-nowrap">신청인</span>
                              <span className="text-indigo-300 font-bold break-all">{item.user_name}{item.is_manual ? '' : `(${item.student_id})`}</span>
                              {item.team_members && <>
                                <span className="text-neutral-500 font-semibold whitespace-nowrap">추가인원</span>
                                <span className="text-neutral-300 break-keep leading-relaxed">{item.team_members}</span>
                              </>}
                              <span className="text-neutral-500 font-semibold whitespace-nowrap">추가기자재</span>
                              <span className="text-neutral-400 break-keep">{item.extra_equipment_codes || '없음'}</span>
                              {item.memo && <>
                                <span className="text-neutral-500 font-semibold whitespace-nowrap">메모</span>
                                <span className="text-neutral-400 break-keep whitespace-pre-wrap">{item.memo}</span>
                              </>}
                            </div>

                            {/* Action buttons */}
                            <div className="flex gap-2 pt-2 border-t border-neutral-800/50">
                              <button onClick={() => handleUpdateStatus('studio', item, '승인완료')} className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 py-2.5 rounded-md text-xs font-bold transition">승인</button>
                              <button onClick={() => handleUpdateStatus('studio', item, '거절됨')} className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 py-2.5 rounded-md text-xs font-bold transition">거절</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* ── 외부 반출 예약 ── */}
        <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6 flex flex-col shadow-sm">
          <div className="flex items-center justify-between mb-5 border-b border-neutral-800 pb-4">
            <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
              <Package className="w-5 h-5 text-emerald-400" /> 외부 반출 예약 대기
              <span className="text-xs font-bold text-emerald-400 ml-1">총 {pendingRentalList.length}건</span>
            </h3>
          </div>
          <div className="space-y-3">
            {pendingRentalList.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-lg">
                <Sparkles className="w-8 h-8 mb-3 text-neutral-700" />
                <p>현재 기자재 반출 승인 대기 건이 없습니다.</p>
              </div>
            ) : (
              pendingRentalList.map((item) => (
                <div key={item.id} className="bg-neutral-950 border border-neutral-800 rounded-lg p-4 flex flex-col gap-3 hover:border-neutral-700 transition">
                  {/* Card header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-bold text-blue-400 shrink-0">반출</span>
                      <span className="font-extrabold text-neutral-100 text-sm truncate">{item.user_name || '이름 없음'}</span>
                    </div>
                    <button
                      onClick={() => openPenaltyModal(item)}
                      className="flex items-center gap-1 px-2 py-1 bg-red-500/10 text-red-400 border border-red-500/20 rounded-md hover:bg-red-500/20 transition text-[10px] font-bold shrink-0"
                      title="페널티 부여"
                    >
                      <AlertTriangle className="w-3 h-3" /> 페널티
                    </button>
                  </div>

                  <span className="text-[11px] text-neutral-500">신청일시: {formatDateTimeWithSeconds(item.created_at)}</span>

                  {/* Detail grid */}
                  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px] bg-neutral-900/50 p-3 rounded-md border border-neutral-800/50">
                    <span className="text-neutral-500 font-semibold whitespace-nowrap">신청자</span>
                    <span className="text-indigo-300 font-bold break-all">{item.user_name}{item.is_manual ? ' (기타)' : `(${item.student_id})`}</span>
                    <span className="text-neutral-500 font-semibold whitespace-nowrap">대여기간</span>
                    <span className="text-neutral-400 break-keep">{item.start_date ? formatDateTimeClean(item.start_date) : '-'} ~ {item.end_date ? formatDateTimeClean(item.end_date) : '-'}</span>
                    <span className="text-neutral-500 font-semibold whitespace-nowrap">사유</span>
                    <span className="text-neutral-400 break-keep leading-relaxed">{item.memo || '미기재'}</span>
                  </div>

                  {/* Action buttons */}
                  <div className="flex gap-2 pt-2 border-t border-neutral-800/50">
                    <button onClick={() => handleUpdateStatus('rental', item, '승인완료')} className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 py-2.5 rounded-md text-xs font-bold transition">승인</button>
                    <button onClick={() => handleUpdateStatus('rental', item, '거절됨')} className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 py-2.5 rounded-md text-xs font-bold transition">거절</button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

      </div>
    </div>
  );
}
