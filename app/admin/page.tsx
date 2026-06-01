"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

// 날짜 포맷팅 헬퍼 (분까지만)
const formatDateTimeClean = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const Y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, '0');
  const D = String(d.getDate()).padStart(2, '0');
  const H = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${Y}/${M}/${D} ${H}:${m}`;
};

// 🔥 날짜 포맷팅 헬퍼 (초 단위까지 상세 표시)
const formatDateTimeWithSeconds = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const Y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, '0');
  const D = String(d.getDate()).padStart(2, '0');
  const H = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${Y}/${M}/${D} ${H}:${m}:${s}`;
};

export default function AdminDashboard() {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [stats, setStats] = useState({
    schedules: 0,
    pendingStudio: 0,
    pendingRental: 0,
    suspendedUsers: 0
  });

  const [scheduleBreakdown, setScheduleBreakdown] = useState({
    waiting: 0,  
    booking: 0,  
    upcoming: 0, 
    using: 0     
  });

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

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000); 
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (customAlert.show || selectedSchedule || selectedRental) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show, selectedSchedule, selectedRental]);

  useEffect(() => {
    const validateSessionAndFetchData = async (currentSession: any) => {
      if (!currentSession) {
        window.location.href = '/';
        return;
      }

      const userEmail = currentSession.user.email;
      const { data: userData, error } = await supabase.from('users').select('*').eq('email', userEmail).single();

      if (error || !userData) {
        await supabase.auth.signOut();
        setSession(null);
        setCustomAlert({ show: true, message: '시스템에 등록되지 않은 이메일입니다.', onConfirm: () => { window.location.href = '/'; } });
        setIsAuthLoading(false);
        return;
      }

      if (userData.role !== '조교' && userData.role !== '근로' && userData.role !== '근로학생') {
        setCustomAlert({ show: true, message: '관리자 페이지에 접근할 권한이 없습니다.', onConfirm: () => { window.location.href = '/'; } });
        setIsAuthLoading(false);
        return;
      }
      
      const gradeNum = String(userData.grade || '');
      const classStr = userData.class_name || '';
      
      setUserInfo({
        prefix: userData.class_name ? `[${gradeNum}학년/${userData.class_name}반] ` : `[${gradeNum}] `,
        name: userData.name || '사용자',
        studentId: ` (${userData.student_id || ''})`,
        role: userData.role || '조교',
        className: classStr,
        grade: gradeNum
      });

      setSession(currentSession);
      fetchDashboardData();
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => { validateSessionAndFetchData(session); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { validateSessionAndFetchData(session); });
    return () => subscription.unsubscribe();
  }, [now]);

  useEffect(() => {
    if (!userInfo) return;

    const adminChannel = supabase.channel('admin_dashboard_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () => { fetchDashboardData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, () => { fetchDashboardData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, () => { fetchDashboardData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'equipment_rentals' }, () => { fetchDashboardData(); })
      .subscribe();

    return () => { 
      supabase.removeChannel(adminChannel); 
    };
  }, [userInfo]);

  const fetchDashboardData = async () => {
    try {
      const currentTime = now.getTime();

      const { data: allSchedules } = await supabase
        .from('studio_schedules')
        .select('*')
        .order('usage_start_time', { ascending: true });

      let activeSchedulesCount = 0;
      let waiting = 0;
      let booking = 0;
      let upcoming = 0;
      let using = 0;

      if (allSchedules) {
        allSchedules.forEach(s => {
          const applyStart = new Date(s.apply_start_time).getTime();
          const applyEnd = new Date(s.apply_end_time).getTime();
          const usageStart = new Date(s.usage_start_time).getTime();
          const usageEnd = new Date(s.usage_end_time).getTime();

          if (usageEnd >= currentTime) {
            activeSchedulesCount++;

            if (currentTime < applyStart) {
              waiting++; 
            }
            if (currentTime >= applyStart && currentTime <= applyEnd) {
              booking++; 
            }
            if (currentTime > applyEnd && currentTime < usageStart) {
              upcoming++; 
            }
            if (currentTime >= usageStart && currentTime <= usageEnd) {
              using++; 
            }
          }
        });
      }

      setScheduleBreakdown({ waiting, booking, upcoming, using });
      
      const { data: srData } = await supabase
        .from('studio_reservations')
        .select('id, student_id, created_at, schedule_id')
        .eq('status', '대기중');
      
      let groupedStudioPending: any[] = [];
      if (srData && allSchedules) {
        const groupMap = srData.reduce((acc: any, cur: any) => {
          if (!acc[cur.schedule_id]) {
            acc[cur.schedule_id] = { count: 0, schedule_id: cur.schedule_id };
          }
          acc[cur.schedule_id].count += 1;
          return acc;
        }, {});

        groupedStudioPending = Object.values(groupMap).map((item: any) => {
          const matchSched = allSchedules.find(s => s.id === item.schedule_id);
          return {
            ...item,
            schedule_name: matchSched?.schedule_name || '알 수 없는 스케줄',
            usage_start_time: matchSched?.usage_start_time || '9999-12-31'
          };
        });

        groupedStudioPending.sort((a, b) => new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime());
      }
      setPendingStudioList(groupedStudioPending);
      
      let erData: any[] = [];
      try {
        const { data: resRental } = await supabase
          .from('equipment_rentals')
          .select('id, student_id, equipment_name, created_at')
          .eq('status', '대기중')
          .order('created_at', { ascending: true });
        
        if (resRental && resRental.length > 0) {
          const studentIds = [...new Set(resRental.map(r => r.student_id))];
          const { data: usersData } = await supabase.from('users').select('name, student_id').in('student_id', studentIds);
          
          erData = resRental.map(rental => {
            const matchUser = usersData?.find(u => u.student_id === rental.student_id);
            return {
              ...rental,
              user_name: matchUser?.name || '알 수 없음'
            };
          });
        }
      } catch (e) {}
      setPendingRentalList(erData);

      const nowISO = new Date().toISOString();
      const { data: uData } = await supabase
        .from('users')
        .select('name, student_id, penalty_end_date')
        .gt('penalty_end_date', nowISO)
        .order('penalty_end_date', { ascending: false });
      setSuspendedUserList(uData || []);

      setStats({
        schedules: activeSchedulesCount,
        pendingStudio: srData?.length || 0,
        pendingRental: erData.length,
        suspendedUsers: (uData || []).length
      });

      const today = new Date();
      const startOfDay = new Date(today.setHours(0, 0, 0, 0)).toISOString();
      const endOfDay = new Date(today.setHours(23, 59, 59, 999)).toISOString();

      let todaySchedList = (allSchedules || []).filter(s => {
        return s.usage_start_time <= endOfDay && s.usage_end_time >= startOfDay;
      });

      todaySchedList.sort((a, b) => new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime());

      const schedIds = todaySchedList.map(s => s.id);
      if (schedIds.length > 0) {
        const { data: resCounts } = await supabase
          .from('studio_reservations')
          .select('schedule_id')
          .eq('status', '승인됨')
          .in('schedule_id', schedIds);

        const countMap = (resCounts || []).reduce((acc: any, cur: any) => {
          acc[cur.schedule_id] = (acc[cur.schedule_id] || 0) + 1;
          return acc;
        }, {});

        todaySchedList = todaySchedList.map(s => ({
          ...s,
          approved_count: countMap[s.id] || 0
        }));
      }

      setTodaySchedules(todaySchedList);

      try {
        const { data: rentOut } = await supabase.from('equipment_rentals').select('*').gte('start_date', startOfDay).lte('start_date', endOfDay);
        setTodayRentalsOut(rentOut || []);
      } catch (e) { setTodayRentalsOut([]); }

      try {
        const { data: rentIn } = await supabase.from('equipment_rentals').select('*').gte('end_date', startOfDay).lte('end_date', endOfDay);
        setTodayRentalsIn(rentIn || []);
      } catch (e) { setTodayRentalsIn([]); }

    } catch (error) {
      console.error('대시보드 데이터 로드 오류:', error);
    }
  };

  // 🔥 승인된 스케줄 명단 조회 로직 (패널티 검출 및 조원 파싱 추가)
  const openScheduleDetail = async (schedule: any) => {
    setSelectedSchedule(schedule);
    setIsResLoading(true);
    
    try {
      const { data } = await supabase.from('studio_reservations')
        .select('*')
        .eq('schedule_id', schedule.id)
        .eq('status', '승인됨')
        .order('created_at', { ascending: true }); // 기본적으로 신청순 정렬

      if (!data || data.length === 0) {
        setScheduleReservations([]);
        setIsResLoading(false);
        return;
      }

      // 예약에 포함된 모든 학번 추출 (대표자 + 내부 조원)
      const allStudentIds = new Set<string>();
      data.forEach(res => {
        if (res.student_id) allStudentIds.add(res.student_id);
        if (res.team_members) {
          const members = res.team_members.split(/[,/]/);
          members.forEach((m: string) => {
            const match = m.match(/(.+?)\s*\((.+?)\)/);
            if (match) {
              const id = match[2].trim();
              if (!id.includes('외부')) allStudentIds.add(id); // 외부인원 제외
            }
          });
        }
      });

      // 추출한 학번들의 패널티 상태 및 이름 조회
      const { data: usersData } = await supabase.from('users')
        .select('student_id, name, penalty_end_date')
        .in('student_id', Array.from(allStudentIds));

      const nowISO = new Date().toISOString();

      const processedReservations = data.map(res => {
        let hasPenalty = false;

        // 대표자 확인
        const repUser = usersData?.find(u => u.student_id === res.student_id);
        if (repUser && repUser.penalty_end_date && repUser.penalty_end_date > nowISO) {
          hasPenalty = true;
        }
        const repName = repUser ? repUser.name : '알 수 없음';
        const repString = `${repName}(${res.student_id})`;

        // 조원 확인 및 파싱
        let teamString = '';
        if (res.team_members) {
          const members = res.team_members.split(/[,/]/);
          const parsedMembers = members.map((m: string) => {
            const match = m.match(/(.+?)\s*\((.+?)\)/);
            if (match) {
              const name = match[1].trim();
              const id = match[2].trim();
              if (id.includes('외부')) {
                return m.trim(); // 외부 인원은 원래 문자열 유지
              } else {
                const tUser = usersData?.find(u => u.student_id === id);
                if (tUser && tUser.penalty_end_date && tUser.penalty_end_date > nowISO) {
                  hasPenalty = true;
                }
                const tName = tUser ? tUser.name : name;
                return `${tName}(${id})`;
              }
            }
            return m.trim();
          });
          teamString = parsedMembers.join(', ');
        }

        const allMembersString = teamString ? `${repString}, ${teamString}` : repString;

        return {
          ...res,
          hasPenalty,
          allMembersString,
          roomName: res.studio_room || schedule.studio_room || '스튜디오'
        };
      });

      // 🔥 정렬: 일반 신청자 먼저 -> 패널티 인원은 밑으로 강등
      processedReservations.sort((a, b) => {
        if (a.hasPenalty === b.hasPenalty) {
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }
        return a.hasPenalty ? 1 : -1;
      });

      setScheduleReservations(processedReservations);
    } catch (err) {
      console.error(err);
      setScheduleReservations([]);
    }
    
    setIsResLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case '조교': return "bg-red-500/10 text-red-400 border-red-500/20";
      case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      default: return "bg-green-500/10 text-green-400 border-green-500/20";
    }
  };

  const getDaysLeft = (endDateStr: string) => {
    if (!endDateStr) return 0;
    const end = new Date(endDateStr).getTime();
    const current = now.getTime();
    const diff = end - current;
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  };

  if (isAuthLoading) return <div className="min-h-screen bg-neutral-950"></div>;

  if (!session || !userInfo) return <div className="min-h-screen bg-neutral-950"></div>;

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200 flex flex-col md:flex-row font-sans">
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #171717; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #404040; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525B; }
      `}}/>

      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4 text-xl">💡</div>
            <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <button 
              onClick={() => {
                setCustomAlert({ ...customAlert, show: false });
                if (customAlert.onConfirm) customAlert.onConfirm();
              }}
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition shadow-lg shadow-amber-900/20"
            >
              확인
            </button>
          </div>
        </div>
      )}

      {selectedSchedule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedSchedule(null)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col text-left" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedSchedule(null)} className="absolute top-4 right-4 text-neutral-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-neutral-950 rounded-full border border-neutral-800">✕</button>
            
            {/* 🔥 제목부: 주황색 박스 + 스케줄명 */}
            <h3 className="text-lg md:text-xl font-bold text-neutral-100 flex items-center gap-3 border-b border-neutral-800 pb-4 mb-4 pr-8">
              <span className="bg-amber-500 text-white px-2.5 py-1 rounded-md text-sm font-extrabold shadow-sm">예약 명단</span>
              <span className="text-neutral-200">{selectedSchedule.schedule_name}</span>
            </h3>

            <div className="overflow-y-auto custom-scrollbar pr-2 flex-1 space-y-3">
              {isResLoading ? (
                <div className="py-12 text-center text-neutral-500 text-sm animate-pulse">명단을 로드 중입니다...</div>
              ) : scheduleReservations.length === 0 ? (
                <div className="py-12 text-center text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl">현재 승인 완료된 배정 내역이 없습니다.</div>
              ) : (
                scheduleReservations.map((res) => (
                  <div key={res.id} className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl flex flex-col gap-3">
                    
                    {/* 상단: 호실명, 패널티 경고, 신청시각 */}
                    <div className="flex justify-between items-center border-b border-neutral-800/50 pb-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2.5 py-1 bg-amber-500/10 text-amber-500 rounded-md border border-amber-500/20 shadow-sm">
                          {res.roomName}
                        </span>
                        {/* 패널티 인원이 포함된 경우 뱃지 노출 */}
                        {res.hasPenalty && (
                          <span className="text-[11px] font-bold px-2 py-0.5 bg-red-500/10 text-red-500 rounded border border-red-500/20">
                            패널티 후순위
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-neutral-500 font-mono">
                        신청: {formatDateTimeWithSeconds(res.created_at)}
                      </span>
                    </div>

                    {/* 하단: 신청 상세 정보 포맷팅 */}
                    <div className="flex flex-col gap-1.5 text-xs text-neutral-300">
                      <div className="flex items-start gap-2">
                        <span className="font-semibold text-neutral-500 shrink-0 w-24">신청 인원:</span>
                        <span className="break-keep leading-relaxed font-medium">{res.allMembersString}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="font-semibold text-neutral-500 shrink-0 w-24">카메라 기종:</span>
                        <span className="break-keep">{res.camera || '없음'}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="font-semibold text-neutral-500 shrink-0 w-24">추가 대여 기자재:</span>
                        <span className="break-keep">{res.extra_equipment_codes || '없음'}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="font-semibold text-neutral-500 shrink-0 w-24">메모:</span>
                        <span className="break-keep">{res.memo || res.purpose || '없음'}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <button onClick={() => setSelectedSchedule(null)} className="w-full py-4 mt-6 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold rounded-xl transition border border-neutral-700">닫기</button>
          </div>
        </div>
      )}

      {selectedRental && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedRental(null)}>
           <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedRental(null)} className="absolute top-4 right-4 text-neutral-400 hover:text-white transition">✕</button>
            <h3 className="text-lg font-bold text-neutral-100 mb-4">예약 상세 정보</h3>
            <div className="p-4 bg-neutral-950 rounded-xl text-sm text-neutral-400 border border-neutral-800">상세 정보가 곧 연동될 예정입니다.</div>
           </div>
        </div>
      )}

      {/* 왼쪽 사이드바 */}
      <aside className="w-full md:w-72 bg-neutral-950 border-b md:border-b-0 md:border-r border-neutral-800 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <Link href="/admin">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/admin" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-semibold rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 whitespace-nowrap shrink-0 shadow-sm transition">📊 관리자 대시보드</Link>
            <Link href="/admin/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 transition whitespace-nowrap shrink-0">📢 공지사항 관리</Link>
            <Link href="/admin/approvals" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 transition whitespace-nowrap shrink-0 flex justify-between group">
              <span>승인 대기 목록</span>
              {stats.pendingStudio + stats.pendingRental > 0 && (
                <span className="bg-amber-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full group-hover:bg-amber-500 transition">{stats.pendingStudio + stats.pendingRental}</span>
              )}
            </Link>
            <Link href="/admin/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 transition whitespace-nowrap shrink-0">📦 기자재 관리</Link>
            <Link href="/admin/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 transition whitespace-nowrap shrink-0">🏢 스튜디오 예약 관리</Link>
            <Link href="/admin/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 transition whitespace-nowrap shrink-0">📝 외부 반출 예약 관리</Link>
            <Link href="/admin/users" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 transition whitespace-nowrap shrink-0">👥 사용자 및 패널티 관리</Link>
          </nav>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-amber-500/30">
        
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-neutral-100">관리자 대시보드</h2>
            <p className="text-xs md:text-sm text-neutral-400 mt-1">학과 시스템의 전반적인 현황을 관리하고 모니터링합니다.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
            
            <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
              <span>🎓</span><span>학생</span>
            </Link>

            <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
              <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">
                {userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
              </span>
            </div>
            <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">
              로그아웃
            </button>
          </div>
        </header>

        <div className="w-full max-w-7xl flex flex-col gap-6 md:gap-8 min-w-0">
          
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            
            <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col shadow-sm hover:border-neutral-700 transition h-full">
              <div className="mb-1">
                <span className="text-xs font-semibold text-neutral-400">진행 중인 스튜디오 스케줄</span>
                <div className="flex items-end gap-2 mt-1.5">
                  <span className="text-3xl font-extrabold text-neutral-100">{stats.schedules}</span>
                  <span className="text-sm font-medium text-neutral-500 mb-1">개</span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-neutral-800 space-y-1.5 text-[11px] text-neutral-400 font-medium flex-1 flex flex-col justify-start">
                <div className="flex justify-between items-center">
                  <span className="text-neutral-500">⏳ 예약 대기</span>
                  <span className="text-neutral-300 font-semibold bg-neutral-800/60 px-1.5 py-0.5 rounded border border-neutral-800/30">{scheduleBreakdown.waiting}건</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-amber-500/90">🔥 예약 진행 중</span>
                  <span className="text-amber-500 font-semibold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">{scheduleBreakdown.booking}건</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-neutral-400">📅 사용 예정</span>
                  <span className="text-neutral-200 font-semibold bg-neutral-800/60 px-1.5 py-0.5 rounded border border-neutral-800/30">{scheduleBreakdown.upcoming}건</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-emerald-400/90">🎬 현재 사용 중</span>
                  <span className="text-emerald-400 font-semibold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">{scheduleBreakdown.using}건</span>
                </div>
              </div>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col shadow-sm hover:border-neutral-700 transition h-full">
              <div className="mb-1">
                <span className="text-xs font-semibold text-neutral-400">스튜디오 예약 승인 대기</span>
                <div className="flex items-end gap-2 mt-1.5">
                  <span className="text-3xl font-extrabold text-amber-500">{stats.pendingStudio}</span>
                  <span className="text-sm font-medium text-neutral-500 mb-1">건</span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-neutral-800 space-y-1.5 text-[11px] flex-1 flex flex-col justify-start">
                {pendingStudioList.length === 0 ? (
                  <div className="text-neutral-500 text-left font-medium">대기 중인 건이 없습니다.</div>
                ) : (
                  <>
                    {pendingStudioList.slice(0, 3).map((item, i) => (
                      <div key={item.schedule_id || i} className="flex justify-between items-center text-neutral-300">
                        <span className="truncate pr-2 font-medium">{item.schedule_name}</span>
                        <span className="text-[10px] text-amber-500 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 shrink-0">{item.count}건</span>
                      </div>
                    ))}
                    {pendingStudioList.length > 3 && (
                      <div className="text-center text-neutral-500 pt-1.5 text-[10px] font-medium">그 외 {pendingStudioList.length - 3}개 스케줄 대기 중</div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col shadow-sm hover:border-neutral-700 transition h-full">
              <div className="mb-1">
                <span className="text-xs font-semibold text-neutral-400">반출 예약 승인 대기</span>
                <div className="flex items-end gap-2 mt-1.5">
                  <span className="text-3xl font-extrabold text-emerald-500">{stats.pendingRental}</span>
                  <span className="text-sm font-medium text-neutral-500 mb-1">건</span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-neutral-800 space-y-1.5 text-[11px] flex-1 flex flex-col justify-start">
                {pendingRentalList.length === 0 ? (
                  <div className="text-neutral-500 text-left font-medium">대기 중인 건이 없습니다.</div>
                ) : (
                  <>
                    {pendingRentalList.slice(0, 3).map((item, i) => (
                      <div key={item.id || i} className="flex justify-between items-center text-neutral-300">
                        <span className="truncate pr-2 font-medium">{item.user_name}({item.student_id})</span>
                      </div>
                    ))}
                    {pendingRentalList.length > 3 && (
                      <div className="text-center text-neutral-500 pt-1.5 text-[10px] font-medium">그 외 {pendingRentalList.length - 3}건 대기 중</div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col shadow-sm hover:border-neutral-700 transition h-full">
              <div className="mb-1">
                <span className="text-xs font-semibold text-neutral-400">대여 정지 중인 학생</span>
                <div className="flex items-end gap-2 mt-1.5">
                  <span className="text-3xl font-extrabold text-red-500">{stats.suspendedUsers}</span>
                  <span className="text-sm font-medium text-neutral-500 mb-1">명</span>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-neutral-800 space-y-1.5 text-[11px] flex-1 flex flex-col justify-start">
                {suspendedUserList.length === 0 ? (
                  <div className="text-neutral-500 text-left font-medium">정지된 학생이 없습니다.</div>
                ) : (
                  <>
                    {suspendedUserList.slice(0, 3).map((user, i) => {
                      const daysLeft = getDaysLeft(user.penalty_end_date);
                      return (
                        <div key={user.student_id || i} className="flex justify-between items-center text-neutral-300">
                          <span className="truncate pr-2 font-medium">{user.name}({user.student_id})</span>
                          <span className="text-[10px] text-red-400 font-bold bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20 shrink-0">{daysLeft}일 남음</span>
                        </div>
                      )
                    })}
                    {suspendedUserList.length > 3 && (
                      <div className="text-center text-neutral-500 pt-1.5 text-[10px] font-medium">그 외 {suspendedUserList.length - 3}명 제재 중</div>
                    )}
                  </>
                )}
              </div>
            </div>

          </section>

          {/* 1열: 오늘의 스튜디오 예약 현황판 */}
          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
            <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
              <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                <span className="text-lg">🎬</span> 오늘의 스튜디오 예약 현황
                <span className="text-xs font-bold bg-neutral-800 px-2 py-0.5 rounded-md text-neutral-300 border border-neutral-700 ml-2">
                  {todaySchedules.length}건
                </span>
              </h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {todaySchedules.length === 0 ? (
                <div className="col-span-full flex justify-center py-10 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl">
                  오늘 이용 가능한 스튜디오 스케줄이 없습니다.
                </div>
              ) : (
                todaySchedules.map(sched => {
                  const currentTime = now.getTime();
                  const usageStart = new Date(sched.usage_start_time).getTime();
                  const usageEnd = new Date(sched.usage_end_time).getTime();

                  let statusText = "사용 예정";
                  let badgeColorClass = "bg-blue-500/10 text-blue-400 border-blue-500/20"; 

                  if (currentTime >= usageStart && currentTime <= usageEnd) {
                    statusText = "사용 중";
                    badgeColorClass = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"; 
                  } else if (currentTime > usageEnd) {
                    statusText = "사용 완료";
                    badgeColorClass = "bg-neutral-800 text-neutral-500 border-neutral-700";
                  }

                  return (
                    <button 
                      key={sched.id}
                      onClick={() => openScheduleDetail(sched)}
                      className="p-4 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-amber-500/50 rounded-xl text-left transition flex flex-col group outline-none shadow-sm"
                    >
                      <div className="flex justify-between items-start mb-2 w-full">
                        <span className="font-extrabold text-neutral-200 group-hover:text-amber-500 transition truncate pr-2">{sched.schedule_name}</span>
                        <span className={`text-xs px-2.5 py-1 rounded-md border shrink-0 font-bold ${badgeColorClass}`}>{statusText}</span>
                      </div>
                      
                      <div className="flex flex-col gap-1 mt-1 w-full text-[11px] text-neutral-500 bg-neutral-900/60 p-2.5 rounded-lg border border-neutral-800/50 font-sans">
                        <span className="flex items-start gap-1.5">
                          <span className="text-amber-500/80 font-bold shrink-0">🎬 사용일시 :</span> 
                          <span className="text-amber-300 font-semibold break-all">{formatDateTimeClean(sched.usage_start_time)} ~ {formatDateTimeClean(sched.usage_end_time)}</span>
                        </span>
                      </div>
                      <div className="mt-3 pt-3 border-t border-neutral-800/50 flex justify-between items-center w-full">
                        <span className="text-[10px] text-neutral-400 font-bold bg-neutral-800 px-2 py-1 rounded">클릭하여 승인 명단 보기</span>
                        <span className="text-xs font-bold text-amber-500 bg-amber-500/5 px-2.5 py-1 rounded-md border border-amber-500/10 shadow-sm">{sched.approved_count || 0}건</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* 2열: 오늘의 기자재 반출 / 반납 예정 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            
            <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
              <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
                <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                  <span className="text-lg">📤</span> 오늘의 기자재 반출 예정
                  <span className="text-xs font-bold bg-neutral-800 px-2 py-0.5 rounded-md text-emerald-400 border border-neutral-700 ml-2">
                    {todayRentalsOut.length}건
                  </span>
                </h3>
              </div>
              <div className="space-y-3 flex-1 overflow-y-auto custom-scrollbar pr-1 max-h-[350px]">
                {todayRentalsOut.length === 0 ? (
                  <div className="flex justify-center items-center py-10 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl h-full">
                    오늘 반출 예정인 기자재 내역이 없습니다.
                  </div>
                ) : (
                  todayRentalsOut.map(rental => (
                    <button key={rental.id} onClick={() => setSelectedRental(rental)} className="w-full text-left p-4 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-xl transition flex flex-col gap-1.5 outline-none shadow-sm">
                       <div className="flex justify-between items-center">
                         <span className="font-bold text-neutral-200 truncate pr-2">{rental.equipment_name || `예약번호 #${rental.id}`}</span>
                         <span className="text-[10px] text-neutral-500 shrink-0">{rental.status}</span>
                       </div>
                       <span className="text-xs text-neutral-400">대여자: {rental.student_id}</span>
                    </button>
                  ))
                )}
              </div>
            </section>

            <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
              <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
                <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                  <span className="text-lg">📥</span> 오늘의 기자재 반납 예정
                  <span className="text-xs font-bold bg-neutral-800 px-2 py-0.5 rounded-md text-orange-400 border border-neutral-700 ml-2">
                    {todayRentalsIn.length}건
                  </span>
                </h3>
              </div>
              <div className="space-y-3 flex-1 overflow-y-auto custom-scrollbar pr-1 max-h-[350px]">
                {todayRentalsIn.length === 0 ? (
                  <div className="flex justify-center items-center py-10 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl h-full">
                    오늘 반납 예정인 기자재 내역이 없습니다.
                  </div>
                ) : (
                  todayRentalsIn.map(rental => (
                    <button key={rental.id} onClick={() => setSelectedRental(rental)} className="w-full text-left p-4 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-xl transition flex flex-col gap-1.5 outline-none shadow-sm">
                       <div className="flex justify-between items-center">
                         <span className="font-bold text-neutral-200 truncate pr-2">{rental.equipment_name || `예약번호 #${rental.id}`}</span>
                         <span className="text-[10px] text-neutral-500 shrink-0">{rental.status}</span>
                       </div>
                       <span className="text-xs text-neutral-400">대여자: {rental.student_id}</span>
                    </button>
                  ))
                )}
              </div>
            </section>

          </div>
        </div>
      </main>
    </div>
  );
}