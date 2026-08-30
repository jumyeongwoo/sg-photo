"use client";

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean, formatDateTimeWithSeconds, getRoleBadge } from '@/lib/utils';
import {
  GraduationCap, Hourglass, Flame, Calendar, Camera,
  Upload, Download, X, AlertTriangle, CheckCircle, LayoutDashboard
} from 'lucide-react';

export default function AdminDashboard() {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [stats, setStats] = useState({ schedules: 0, pendingStudio: 0, pendingRental: 0, suspendedUsers: 0 });
  const [scheduleBreakdown, setScheduleBreakdown] = useState({ waiting: 0, booking: 0, upcoming: 0, using: 0 });
  const [pendingStudioList, setPendingStudioList] = useState<any[]>([]);
  const [pendingRentalList, setPendingRentalList] = useState<any[]>([]);
  const [suspendedUserList, setSuspendedUserList] = useState<any[]>([]);
  const [todaySchedules, setTodaySchedules] = useState<any[]>([]);
  const [todayRentalsOut, setTodayRentalsOut] = useState<any[]>([]);
  const [todayRentalsIn, setTodayRentalsIn] = useState<any[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<any>(null);
  const [scheduleReservations, setScheduleReservations] = useState<any[]>([]);
  const [isResLoading, setIsResLoading] = useState(false);
  const [selectedRental, setSelectedRental] = useState<any>(null);
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: string, onConfirm?: () => void }>({ show: false, message: '' });
  const [now, setNow] = useState(new Date());
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);

  const debouncedFetchDashboardData = () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => fetchDashboardData(), 1000);
  };

  useEffect(() => {
    if (customAlert.show || selectedSchedule || selectedRental) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show, selectedSchedule, selectedRental]);

  useEffect(() => {
    const fetchUserInfo = async (currentSession: any) => {
      if (!currentSession) return;
      const { data: userData } = await supabase.from('users').select('*').eq('email', currentSession.user.email).single();
      if (userData) {
        setUserInfo({
          prefix: userData.class_name ? `[${userData.grade}학년/${userData.class_name}반] ` : `[${userData.grade}] `,
          name: userData.name || '사용자',
          studentId: ` (${userData.student_id || ''})`,
          role: userData.role || '조교',
        });
      }
      setSession(currentSession);
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => fetchUserInfo(session));
  }, []);

  useEffect(() => {
    if (userInfo) fetchDashboardData();
  }, [userInfo]);

  useEffect(() => {
    if (!userInfo) return;
    const adminChannel = supabase.channel('admin_dashboard_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, debouncedFetchDashboardData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, debouncedFetchDashboardData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, debouncedFetchDashboardData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'equipment_rentals' }, debouncedFetchDashboardData)
      .subscribe();
    return () => { supabase.removeChannel(adminChannel); };
  }, [userInfo]);

  const fetchDashboardData = async () => {
    try {
      const currentTime = new Date().getTime();
      const nowISO = new Date().toISOString();
      const todayBase = new Date();
      const startOfDay = new Date(todayBase.getFullYear(), todayBase.getMonth(), todayBase.getDate(), 0, 0, 0).toISOString();
      const endOfDay = new Date(todayBase.getFullYear(), todayBase.getMonth(), todayBase.getDate(), 23, 59, 59, 999).toISOString();

      // 독립 쿼리 병렬 실행
      const [
        { data: allSchedules },
        { data: srData },
        { data: resRental },
        { data: uData },
        { data: rentOut },
        { data: rentIn },
      ] = await Promise.all([
        supabase.from('studio_schedules').select('*').order('usage_start_time', { ascending: true }),
        supabase.from('studio_reservations').select('id, student_id, created_at, schedule_id').eq('status', '대기중'),
        supabase.from('equipment_rentals').select('id, student_id, equipment_codes, created_at').eq('status', '대기중').order('created_at', { ascending: true }),
        supabase.from('users').select('name, student_id, penalty_end_date').gt('penalty_end_date', nowISO).order('penalty_end_date', { ascending: false }),
        supabase.from('equipment_rentals').select('*').gte('start_date', startOfDay).lte('start_date', endOfDay),
        supabase.from('equipment_rentals').select('*').gte('end_date', startOfDay).lte('end_date', endOfDay),
      ]);

      // 스케줄 통계
      let activeSchedulesCount = 0, waiting = 0, booking = 0, upcoming = 0, using = 0;
      (allSchedules || []).forEach(s => {
        const applyStart = new Date(s.apply_start_time).getTime();
        const applyEnd = new Date(s.apply_end_time).getTime();
        const usageStart = new Date(s.usage_start_time).getTime();
        const usageEnd = new Date(s.usage_end_time).getTime();
        if (usageEnd >= currentTime) {
          activeSchedulesCount++;
          if (currentTime < applyStart) waiting++;
          if (currentTime >= applyStart && currentTime <= applyEnd) booking++;
          if (currentTime > applyEnd && currentTime < usageStart) upcoming++;
          if (currentTime >= usageStart && currentTime <= usageEnd) using++;
        }
      });
      setScheduleBreakdown({ waiting, booking, upcoming, using });

      // 스튜디오 대기 목록
      let groupedStudioPending: any[] = [];
      if (srData && allSchedules) {
        const groupMap = srData.reduce((acc: any, cur: any) => {
          if (!acc[cur.schedule_id]) acc[cur.schedule_id] = { count: 0, schedule_id: cur.schedule_id };
          acc[cur.schedule_id].count += 1;
          return acc;
        }, {});
        groupedStudioPending = Object.values(groupMap).map((item: any) => {
          const matchSched = allSchedules.find(s => s.id === item.schedule_id);
          return { ...item, schedule_name: matchSched?.schedule_name || '알 수 없는 스케줄', usage_start_time: matchSched?.usage_start_time || '9999-12-31' };
        }).sort((a, b) => new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime());
      }
      setPendingStudioList(groupedStudioPending);

      // 반출 대기 목록 (users 조인)
      let erData: any[] = [];
      if (resRental && resRental.length > 0) {
        const studentIds = [...new Set(resRental.map((r: any) => r.student_id))];
        const { data: usersData } = await supabase.from('users').select('name, student_id').in('student_id', studentIds);
        erData = resRental.map((rental: any) => ({ ...rental, user_name: usersData?.find(u => u.student_id === rental.student_id)?.name || '알 수 없음' }));
      }
      setPendingRentalList(erData);
      setSuspendedUserList(uData || []);
      setStats({ schedules: activeSchedulesCount, pendingStudio: srData?.length || 0, pendingRental: erData.length, suspendedUsers: (uData || []).length });

      // 오늘 스케줄 + 승인 건수 (병렬)
      let todaySchedList = (allSchedules || []).filter(s => s.usage_start_time <= endOfDay && s.usage_end_time >= startOfDay).sort((a, b) => new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime());
      const todaySchedIds = todaySchedList.map(s => s.id);

      // 오늘 반출/반납 users 조인과 resCounts를 병렬 실행
      const allRentalIds = [...new Set([...(rentOut || []), ...(rentIn || [])].map((r: any) => r.student_id).filter(Boolean))];
      const [resCountsResult, usersForRentalsResult] = await Promise.all([
        todaySchedIds.length > 0
          ? supabase.from('studio_reservations').select('schedule_id').eq('status', '승인완료').in('schedule_id', todaySchedIds)
          : Promise.resolve({ data: [] as any[] }),
        allRentalIds.length > 0
          ? supabase.from('users').select('student_id, name').in('student_id', allRentalIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      const countMap = ((resCountsResult as any).data || []).reduce((acc: any, cur: any) => { acc[cur.schedule_id] = (acc[cur.schedule_id] || 0) + 1; return acc; }, {});
      setTodaySchedules(todaySchedList.map(s => ({ ...s, approved_count: countMap[s.id] || 0 })));

      const usersForRentals: any[] = (usersForRentalsResult as any).data || [];
      const enrichRental = (r: any) => ({ ...r, user_name: usersForRentals.find(u => u.student_id === r.student_id)?.name || '정보없음' });
      setTodayRentalsOut((rentOut || []).map(enrichRental));
      setTodayRentalsIn((rentIn || []).map(enrichRental));
    } catch (error) { console.error(error); }
  };

  const openScheduleDetail = async (schedule: any) => {
    setSelectedSchedule(schedule);
    setIsResLoading(true);
    try {
      const { data } = await supabase.from('studio_reservations').select('*').eq('schedule_id', schedule.id).eq('status', '승인완료').order('created_at', { ascending: true }); 
      if (!data) return setScheduleReservations([]);

      const allStudentIds = new Set<string>();
      data.forEach(res => {
        if (res.student_id) allStudentIds.add(res.student_id);
        if (res.team_members) res.team_members.split(/[,/]/).forEach((m: string) => { const match = m.match(/(.+?)\s*\((.+?)\)/); if (match && !match[2].includes('외부')) allStudentIds.add(match[2].trim()); });
      });

      const { data: usersData } = await supabase.from('users').select('student_id, name, penalty_end_date').in('student_id', Array.from(allStudentIds));
      const nowISO = new Date().toISOString();

      const processed = data.map(res => {
        let hasPenalty = false;
        const repUser = usersData?.find(u => u.student_id === res.student_id);
        if (repUser?.penalty_end_date && repUser.penalty_end_date > nowISO) hasPenalty = true;
        let teamString = '';
        if (res.team_members) {
          teamString = res.team_members.split(/[,/]/).map((m: string) => {
            const match = m.match(/(.+?)\s*\((.+?)\)/);
            if (match) {
              const id = match[2].trim();
              if (!id.includes('외부')) {
                const tUser = usersData?.find(u => u.student_id === id);
                if (tUser?.penalty_end_date && tUser.penalty_end_date > nowISO) hasPenalty = true;
                return `${tUser?.name || match[1].trim()}(${id})`;
              }
            }
            return m.trim();
          }).join(', ');
        }
        return { ...res, hasPenalty, allMembersString: teamString ? `${repUser?.name || '알 수 없음'}(${res.student_id}), ${teamString}` : `${repUser?.name || '알 수 없음'}(${res.student_id})`, roomName: res.studio_room || schedule.studio_room || '스튜디오' };
      }).sort((a, b) => a.hasPenalty === b.hasPenalty ? new Date(a.created_at).getTime() - new Date(b.created_at).getTime() : (a.hasPenalty ? 1 : -1));
      setScheduleReservations(processed);
    } catch (err) { setScheduleReservations([]); }
    setIsResLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const getDaysLeft = (endDateStr: string) => Math.max(0, Math.ceil((new Date(endDateStr).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

  if (isAuthLoading) return null;

  return (
    <div className="w-full p-4 md:p-8 font-sans">

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
            <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
                      <LayoutDashboard className="w-6 h-6 text-amber-500" /> 관리자 대시보드
                    </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학과 시스템의 전반적인 현황을 관리하고 모니터링합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">
            로그아웃
          </button>
        </div>
      </header>

      {selectedSchedule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedSchedule(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col text-left" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedSchedule(null)} className="absolute top-4 right-4 text-neutral-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-neutral-950 rounded-full border border-neutral-800">
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-lg md:text-xl font-bold text-neutral-100 flex items-center gap-3 border-b border-neutral-800 pb-4 mb-4 pr-8">
              <span className="bg-amber-500 text-white px-2.5 py-1 rounded-md text-sm font-extrabold shadow-sm flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4" /> 예약 명단
              </span>
              <span className="text-neutral-200">{selectedSchedule.schedule_name}</span>
            </h3>
            <div className="overflow-y-auto custom-scrollbar pr-2 flex-1 space-y-3">
              {isResLoading ? <div className="py-12 text-center text-neutral-500 text-sm animate-pulse">명단을 로드 중입니다...</div> : scheduleReservations.length === 0 ? <div className="py-12 text-center text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl">현재 승인 완료된 배정 내역이 없습니다.</div> : scheduleReservations.map((res) => (
                  <div key={res.id} className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl flex flex-col gap-3">
                    <div className="flex justify-between items-center border-b border-neutral-800/50 pb-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2.5 py-1 bg-amber-500/10 text-amber-500 rounded-md border border-amber-500/20 shadow-sm">{res.roomName}</span>
                        {res.hasPenalty && <span className="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 bg-red-500/10 text-red-500 rounded border border-red-500/20"><AlertTriangle className="w-3 h-3" /></span>}
                      </div>
                      <span className="text-[11px] text-neutral-500 font-medium">{formatDateTimeWithSeconds(res.created_at)}</span>
                    </div>
                    <div className="flex flex-col gap-1.5 text-xs text-neutral-300">
                      <div className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-24">신청 인원:</span><span className="break-keep leading-relaxed font-medium">{res.allMembersString}</span></div>
                      <div className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-24">카메라 기종:</span><span className="break-keep">{res.camera || '없음'}</span></div>
                      <div className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-24">추가 대여:</span><span className="break-keep">{res.extra_equipment_codes || '없음'}</span></div>
                      <div className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-24">메모:</span><span className="break-keep">{res.memo || res.purpose || '없음'}</span></div>
                    </div>
                  </div>
              ))}
            </div>
            <button onClick={() => setSelectedSchedule(null)} className="w-full py-4 mt-6 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold rounded-xl transition border border-neutral-700">닫기</button>
          </div>
        </div>
      )}

      {selectedRental && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedRental(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedRental(null)} className="absolute top-4 right-4 text-neutral-400 hover:text-white transition"><X className="w-5 h-5" /></button>
            <h3 className="text-lg font-bold text-neutral-100 mb-4">기자재 반출 예약 상세</h3>
            <div className="space-y-3 text-sm">
              <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-amber-500/10 flex items-center justify-center shrink-0 text-amber-500 font-bold text-sm">{(selectedRental.user_name || '?')[0]}</div>
                <div><div className="font-bold text-neutral-200">{selectedRental.user_name || '정보없음'}</div><div className="text-xs text-neutral-500">{selectedRental.student_id}</div></div>
              </div>
              <div className="border border-neutral-800 rounded-xl p-3 space-y-2.5">
                <div><span className="text-[10px] text-neutral-500 uppercase tracking-wide">반출 기자재</span><p className="font-medium text-neutral-200 mt-0.5 break-keep text-xs">{selectedRental.equipment_codes || '없음'}</p></div>
                <div className="grid grid-cols-2 gap-2">
                  <div><span className="text-[10px] text-neutral-500">반출일시</span><p className="text-neutral-300 mt-0.5 text-xs">{selectedRental.start_date ? formatDateTimeClean(selectedRental.start_date) : '-'}</p></div>
                  <div><span className="text-[10px] text-neutral-500">반납일시</span><p className="text-neutral-300 mt-0.5 text-xs">{selectedRental.end_date ? formatDateTimeClean(selectedRental.end_date) : '-'}</p></div>
                </div>
                {selectedRental.team_members && <div><span className="text-[10px] text-neutral-500">추가 인원</span><p className="text-neutral-300 mt-0.5 text-xs break-keep">{selectedRental.team_members}</p></div>}
                {selectedRental.memo && <div><span className="text-[10px] text-neutral-500">메모</span><p className="text-neutral-300 mt-0.5 text-xs break-keep">{selectedRental.memo}</p></div>}
                <div className="flex justify-between items-center pt-1 border-t border-neutral-800">
                  <span className="text-[10px] text-neutral-500">상태</span>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${selectedRental.status === '승인완료' ? 'bg-green-500/10 text-green-400 border-green-500/30' : selectedRental.status === '거절됨' ? 'bg-red-500/10 text-red-400 border-red-500/30' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'}`}>{selectedRental.status || '대기중'}</span>
                </div>
              </div>
            </div>
            <button onClick={() => setSelectedRental(null)} className="w-full py-3 mt-4 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold rounded-xl transition border border-neutral-700 text-sm">닫기</button>
          </div>
        </div>
      )}

      <div className="w-full flex flex-col gap-6 md:gap-8 min-w-0 max-w-7xl">
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col shadow-sm hover:border-neutral-700 transition h-full">
            <div className="mb-1">
              <span className="text-xs font-semibold text-neutral-400">진행 중인 스튜디오 스케줄</span>
              <div className="flex items-end gap-2 mt-1.5"><span className="text-3xl font-extrabold text-neutral-100">{stats.schedules}</span><span className="text-sm font-medium text-neutral-500 mb-1">개</span></div>
            </div>
            <div className="mt-3 pt-3 border-t border-neutral-800 space-y-2 text-[11px] text-neutral-400 font-medium flex-1 flex flex-col justify-start">
              <div className="flex justify-between items-center"><span className="text-neutral-500 flex items-center gap-1.5"><Hourglass className="w-3.5 h-3.5" /> 예약 대기</span><span className="text-neutral-300 font-semibold bg-neutral-800/60 px-1.5 py-0.5 rounded border border-neutral-800/30">{scheduleBreakdown.waiting}건</span></div>
              <div className="flex justify-between items-center"><span className="text-amber-500/90 flex items-center gap-1.5"><Flame className="w-3.5 h-3.5" /> 예약 진행 중</span><span className="text-amber-500 font-semibold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">{scheduleBreakdown.booking}건</span></div>
              <div className="flex justify-between items-center"><span className="text-neutral-400 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> 사용 예정</span><span className="text-neutral-200 font-semibold bg-neutral-800/60 px-1.5 py-0.5 rounded border border-neutral-800/30">{scheduleBreakdown.upcoming}건</span></div>
              <div className="flex justify-between items-center"><span className="text-emerald-400/90 flex items-center gap-1.5"><Camera className="w-3.5 h-3.5" /> 현재 사용 중</span><span className="text-emerald-400 font-semibold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">{scheduleBreakdown.using}건</span></div>
            </div>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col shadow-sm hover:border-neutral-700 transition h-full">
            <div className="mb-1">
              <span className="text-xs font-semibold text-neutral-400">스튜디오 예약 승인 대기</span>
              <div className="flex items-end gap-2 mt-1.5"><span className="text-3xl font-extrabold text-amber-500">{stats.pendingStudio}</span><span className="text-sm font-medium text-neutral-500 mb-1">건</span></div>
            </div>
            <div className="mt-3 pt-3 border-t border-neutral-800 space-y-1.5 text-[11px] flex-1 flex flex-col justify-start">
              {pendingStudioList.length === 0 ? <div className="text-neutral-500 text-left font-medium">대기 중인 건이 없습니다.</div> : pendingStudioList.slice(0, 3).map((item, i) => <div key={item.schedule_id || i} className="flex justify-between items-center text-neutral-300"><span className="truncate pr-2 font-medium">{item.schedule_name}</span><span className="text-[10px] text-amber-500 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 shrink-0">{item.count}건</span></div>)}
            </div>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col shadow-sm hover:border-neutral-700 transition h-full">
            <div className="mb-1">
              <span className="text-xs font-semibold text-neutral-400">반출 예약 승인 대기</span>
              <div className="flex items-end gap-2 mt-1.5"><span className="text-3xl font-extrabold text-emerald-500">{stats.pendingRental}</span><span className="text-sm font-medium text-neutral-500 mb-1">건</span></div>
            </div>
            <div className="mt-3 pt-3 border-t border-neutral-800 space-y-1.5 text-[11px] flex-1 flex flex-col justify-start">
              {pendingRentalList.length === 0 ? <div className="text-neutral-500 text-left font-medium">대기 중인 건이 없습니다.</div> : pendingRentalList.slice(0, 3).map((item, i) => <div key={item.id || i} className="flex justify-between items-center text-neutral-300"><span className="truncate pr-2 font-medium">{item.user_name}({item.student_id})</span></div>)}
            </div>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col shadow-sm hover:border-neutral-700 transition h-full">
            <div className="mb-1">
              <span className="text-xs font-semibold text-neutral-400">대여 정지 중인 학생</span>
              <div className="flex items-end gap-2 mt-1.5"><span className="text-3xl font-extrabold text-red-500">{stats.suspendedUsers}</span><span className="text-sm font-medium text-neutral-500 mb-1">명</span></div>
            </div>
            <div className="mt-3 pt-3 border-t border-neutral-800 space-y-1.5 text-[11px] flex-1 flex flex-col justify-start">
              {suspendedUserList.length === 0 ? <div className="text-neutral-500 text-left font-medium">정지된 학생이 없습니다.</div> : suspendedUserList.slice(0, 3).map((user, i) => <div key={user.student_id || i} className="flex justify-between items-center text-neutral-300"><span className="truncate pr-2 font-medium">{user.name}({user.student_id})</span><span className="text-[10px] text-red-400 font-bold bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20 shrink-0">{getDaysLeft(user.penalty_end_date)}일 남음</span></div>)}
            </div>
          </div>
        </section>

        <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
            <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
              <Camera className="w-5 h-5 text-neutral-400" /> 오늘의 스튜디오 예약 현황
              <span className="text-xs font-bold bg-neutral-800 px-2 py-0.5 rounded-md text-neutral-300 border border-neutral-700 ml-2">{todaySchedules.length}건</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {todaySchedules.length === 0 ? <div className="col-span-full flex justify-center py-10 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl">오늘 이용 가능한 스튜디오 스케줄이 없습니다.</div> : todaySchedules.map(sched => {
                const currentTime = now.getTime();
                const usageStart = new Date(sched.usage_start_time).getTime();
                const usageEnd = new Date(sched.usage_end_time).getTime();
                let statusText = "사용 예정", badgeColorClass = "bg-blue-500/10 text-blue-400 border-blue-500/20"; 
                if (currentTime >= usageStart && currentTime <= usageEnd) { statusText = "사용 중"; badgeColorClass = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"; } 
                else if (currentTime > usageEnd) { statusText = "사용 완료"; badgeColorClass = "bg-neutral-800 text-neutral-500 border-neutral-700"; }
                return (
                  <button key={sched.id} onClick={() => openScheduleDetail(sched)} className="p-4 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-amber-500/50 rounded-xl text-left transition flex flex-col group outline-none shadow-sm">
                    <div className="flex justify-between items-start mb-2 w-full"><span className="font-extrabold text-neutral-200 group-hover:text-amber-500 transition truncate pr-2">{sched.schedule_name}</span><span className={`text-xs px-2.5 py-1 rounded-md border shrink-0 font-bold ${badgeColorClass}`}>{statusText}</span></div>
                    <div className="flex flex-col gap-1 mt-1 w-full text-[11px] text-neutral-500 bg-neutral-900/60 p-2.5 rounded-lg border border-neutral-800/50 font-sans"><span className="flex items-start gap-1.5"><span className="text-amber-500/80 font-bold shrink-0 flex items-center gap-1"><Calendar className="w-3 h-3" /> 사용일시 :</span> <span className="text-amber-300 font-semibold break-all">{formatDateTimeClean(sched.usage_start_time)} ~ {formatDateTimeClean(sched.usage_end_time)}</span></span></div>
                    <div className="mt-3 pt-3 border-t border-neutral-800/50 flex justify-between items-center w-full"><span className="text-[10px] text-neutral-400 font-bold bg-neutral-800 px-2 py-1 rounded">클릭하여 승인 명단 보기</span><span className="text-xs font-bold text-amber-500 bg-amber-500/5 px-2.5 py-1 rounded-md border border-amber-500/10 shadow-sm">{sched.approved_count || 0}건</span></div>
                  </button>
                );
              })}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
            <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
              <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                <Upload className="w-5 h-5 text-emerald-400" /> 오늘의 기자재 반출 예정
                <span className="text-xs font-bold bg-neutral-800 px-2 py-0.5 rounded-md text-emerald-400 border border-neutral-700 ml-2">{todayRentalsOut.length}건</span>
              </h3>
            </div>
            <div className="space-y-3 flex-1 overflow-y-auto custom-scrollbar pr-1 max-h-[350px]">
              {todayRentalsOut.length === 0 ? <div className="flex justify-center items-center py-10 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl h-full">오늘 반출 예정인 기자재 내역이 없습니다.</div> : todayRentalsOut.map(rental => (
                  <button key={rental.id} onClick={() => setSelectedRental(rental)} className="w-full text-left p-4 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-xl transition flex flex-col gap-1.5 outline-none shadow-sm">
                     <div className="flex justify-between items-center"><span className="font-bold text-neutral-200 truncate pr-2">{rental.user_name} <span className="text-neutral-500 font-normal text-[11px]">({rental.student_id})</span></span><span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${rental.status === '승인완료' ? 'text-green-400 bg-green-500/10 border-green-500/30' : rental.status === '거절됨' ? 'text-red-400 bg-red-500/10 border-red-500/30' : 'text-amber-400 bg-amber-500/10 border-amber-500/30'}`}>{rental.status || '대기중'}</span></div>
                     <span className="text-xs text-neutral-400 truncate">{rental.equipment_codes || '기자재 미지정'}</span>
                  </button>
              ))}
            </div>
          </section>
          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
            <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
              <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                <Download className="w-5 h-5 text-orange-400" /> 오늘의 기자재 반납 예정
                <span className="text-xs font-bold bg-neutral-800 px-2 py-0.5 rounded-md text-orange-400 border border-neutral-700 ml-2">{todayRentalsIn.length}건</span>
              </h3>
            </div>
            <div className="space-y-3 flex-1 overflow-y-auto custom-scrollbar pr-1 max-h-[350px]">
              {todayRentalsIn.length === 0 ? <div className="flex justify-center items-center py-10 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl h-full">오늘 반납 예정인 기자재 내역이 없습니다.</div> : todayRentalsIn.map(rental => (
                  <button key={rental.id} onClick={() => setSelectedRental(rental)} className="w-full text-left p-4 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-xl transition flex flex-col gap-1.5 outline-none shadow-sm">
                     <div className="flex justify-between items-center"><span className="font-bold text-neutral-200 truncate pr-2">{rental.user_name} <span className="text-neutral-500 font-normal text-[11px]">({rental.student_id})</span></span><span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${rental.status === '승인완료' ? 'text-green-400 bg-green-500/10 border-green-500/30' : rental.status === '거절됨' ? 'text-red-400 bg-red-500/10 border-red-500/30' : 'text-amber-400 bg-amber-500/10 border-amber-500/30'}`}>{rental.status || '대기중'}</span></div>
                     <span className="text-xs text-neutral-400 truncate">{rental.equipment_codes || '기자재 미지정'}</span>
                  </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}