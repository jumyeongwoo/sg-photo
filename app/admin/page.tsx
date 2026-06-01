"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

// 날짜 포맷팅 헬퍼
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

export default function AdminDashboard() {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  // 통계 상태
  const [stats, setStats] = useState({
    schedules: 0,
    pendingStudio: 0,
    pendingRental: 0,
    suspendedUsers: 0
  });

  // 오늘 데이터 상태
  const [todaySchedules, setTodaySchedules] = useState<any[]>([]);
  const [todayRentalsOut, setTodayRentalsOut] = useState<any[]>([]);
  const [todayRentalsIn, setTodayRentalsIn] = useState<any[]>([]);

  // 모달 팝업 상태
  const [selectedSchedule, setSelectedSchedule] = useState<any>(null);
  const [scheduleReservations, setScheduleReservations] = useState<any[]>([]);
  const [isResLoading, setIsResLoading] = useState(false);
  
  const [selectedRental, setSelectedRental] = useState<any>(null);

  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: string, onConfirm?: () => void }>({ show: false, message: '' });

  // 모달 스크롤 락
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
      setUserInfo({
        prefix: userData.class_name ? `[${gradeNum}학년/${userData.class_name}반] ` : `[${gradeNum}] `,
        name: userData.name || '사용자',
        studentId: ` (${userData.student_id || ''})`,
        role: userData.role || '조교',
      });

      setSession(currentSession);
      fetchDashboardData();
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => { validateSessionAndFetchData(session); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { validateSessionAndFetchData(session); });
    return () => subscription.unsubscribe();
  }, []);

  const fetchDashboardData = async () => {
    try {
      // 1. 등록된 스튜디오 스케줄 전체 개수
      const { count: sCount } = await supabase.from('studio_schedules').select('*', { count: 'exact', head: true });
      
      // 2. 스튜디오 예약 승인 대기
      const { count: srCount } = await supabase.from('studio_reservations').select('*', { count: 'exact', head: true }).eq('status', '대기중');
      
      // 3. 반출 예약 승인 대기 (equipment_rentals 테이블 가정)
      let erCount = 0;
      const resRental = await supabase.from('equipment_rentals').select('*', { count: 'exact', head: true }).eq('status', '대기중');
      if (!resRental.error) erCount = resRental.count || 0;

      // 4. 대여 정지 중인 학생
      const nowISO = new Date().toISOString();
      const { count: uCount } = await supabase.from('users').select('*', { count: 'exact', head: true }).gt('penalty_end_date', nowISO);

      setStats({
        schedules: sCount || 0,
        pendingStudio: srCount || 0,
        pendingRental: erCount,
        suspendedUsers: uCount || 0
      });

      // 오늘의 기준 시간 계산
      const today = new Date();
      const startOfDay = new Date(today.setHours(0, 0, 0, 0)).toISOString();
      const endOfDay = new Date(today.setHours(23, 59, 59, 999)).toISOString();

      // 오늘의 스튜디오 스케줄 (사용 기간이 오늘과 겹침)
      const { data: todaySched } = await supabase.from('studio_schedules')
        .select('*')
        .lte('usage_start_time', endOfDay)
        .gte('usage_end_time', startOfDay)
        .order('usage_start_time', { ascending: true });
      setTodaySchedules(todaySched || []);

      // 오늘의 기자재 반출 예정 (가상의 equipment_rentals 테이블 쿼리 방어 로직 포함)
      const { data: rentOut } = await supabase.from('equipment_rentals').select('*').gte('start_date', startOfDay).lte('start_date', endOfDay);
      setTodayRentalsOut(rentOut || []);

      // 오늘의 기자재 반납 예정
      const { data: rentIn } = await supabase.from('equipment_rentals').select('*').gte('end_date', startOfDay).lte('end_date', endOfDay);
      setTodayRentalsIn(rentIn || []);

    } catch (error) {
      console.error('대시보드 데이터 로드 실패:', error);
    }
  };

  const openScheduleDetail = async (schedule: any) => {
    setSelectedSchedule(schedule);
    setIsResLoading(true);
    
    // 승인된 예약만 선착순(created_at)으로 가져옴
    const { data } = await supabase.from('studio_reservations')
      .select('*')
      .eq('schedule_id', schedule.id)
      .eq('status', '승인됨')
      .order('created_at', { ascending: true });
      
    setScheduleReservations(data || []);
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
      default: return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    }
  };

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  if (!session || !userInfo) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #1E1F22; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #4A4D51; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #5A5D62; }
      `}}/>

      {/* 커스텀 팝업 */}
      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-[#282A2C] border border-[#333538] rounded-full flex items-center justify-center mb-4 text-xl">💡</div>
            <p className="text-base text-gray-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <button 
              onClick={() => {
                setCustomAlert({ ...customAlert, show: false });
                if (customAlert.onConfirm) customAlert.onConfirm();
              }}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
            >
              확인
            </button>
          </div>
        </div>
      )}

      {/* 스튜디오 스케줄 클릭 시 나타나는 선착순 승인 명단 모달 */}
      {selectedSchedule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedSchedule(null)}>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[85vh] flex flex-col text-left" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedSchedule(null)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-[#131314] rounded-full border border-[#333538]">✕</button>
            
            <h3 className="text-lg md:text-xl font-bold text-gray-100 flex flex-col gap-1 border-b border-[#333538] pb-4 mb-4 pr-8">
              <span className="flex items-center gap-2"><span className="text-2xl">📋</span> 승인된 예약 명단</span>
              <span className="text-sm text-blue-400 font-medium mt-1">{selectedSchedule.schedule_name}</span>
            </h3>

            <div className="overflow-y-auto custom-scrollbar pr-2 flex-1 space-y-3">
              {isResLoading ? (
                <div className="py-12 text-center text-gray-500 text-sm animate-pulse">명단을 불러오는 중입니다...</div>
              ) : scheduleReservations.length === 0 ? (
                <div className="py-12 text-center text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl">현재 승인된 예약 건이 없습니다.</div>
              ) : (
                scheduleReservations.map((res, idx) => (
                  <div key={res.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-2">
                    <div className="flex justify-between items-center border-b border-[#333538]/50 pb-2 mb-1">
                      <span className="text-xs font-bold px-2 py-1 bg-blue-500/10 text-blue-400 rounded-md border border-blue-500/20">
                        선착순 {idx + 1}위
                      </span>
                      <span className="text-xs text-gray-500">예약일시: {formatDateTimeClean(res.created_at)}</span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 mt-1">
                      <span className="text-sm font-extrabold text-gray-200 min-w-[60px]">{res.studio_room}</span>
                      <span className="text-sm text-gray-300 flex-1 break-keep">{res.team_members}</span>
                    </div>
                    <p className="text-xs text-gray-500 line-clamp-1 mt-1 font-mono">{res.camera} / {res.extra_equipment_codes}</p>
                  </div>
                ))
              )}
            </div>
            <button onClick={() => setSelectedSchedule(null)} className="w-full py-4 mt-6 bg-[#282A2C] hover:bg-[#333538] text-gray-200 font-bold rounded-xl transition border border-[#333538]">닫기</button>
          </div>
        </div>
      )}

      {/* 외부 반출/반납 클릭 상세 모달 (데이터 구조 임시) */}
      {selectedRental && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedRental(null)}>
           <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedRental(null)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h3 className="text-lg font-bold text-gray-100 mb-4">예약 상세 정보</h3>
            <div className="p-4 bg-[#131314] rounded-xl text-sm text-gray-400 border border-[#333538]">개발 진행 중인 테이블 구조입니다.</div>
           </div>
        </div>
      )}

      {/* 🔥 관리자 전용 연한 빨간색(Rose-200) 사이드바 */}
      <aside className="w-full md:w-72 bg-rose-200 border-b md:border-b-0 md:border-r border-rose-300 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <Link href="/admin">
              {/* 로고가 잘 보이도록 반전(검은색 렌더링) */}
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer brightness-0" />
            </Link>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/admin" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg bg-rose-300 text-rose-950 border border-rose-400 whitespace-nowrap shrink-0 shadow-sm">📊 관리자 대시보드</Link>
            <Link href="/admin/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-rose-900 hover:bg-rose-300 transition whitespace-nowrap shrink-0">📢 공지사항 관리</Link>
            <Link href="/admin/approvals" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-rose-900 hover:bg-rose-300 transition whitespace-nowrap shrink-0 flex justify-between">
              <span>승인 대기 목록</span>
              {stats.pendingStudio + stats.pendingRental > 0 && (
                <span className="bg-red-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">{stats.pendingStudio + stats.pendingRental}</span>
              )}
            </Link>
            <Link href="/admin/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-rose-900 hover:bg-rose-300 transition whitespace-nowrap shrink-0">📦 기자재 관리</Link>
            <Link href="/admin/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-rose-900 hover:bg-rose-300 transition whitespace-nowrap shrink-0">🏢 스튜디오 예약 관리</Link>
            <Link href="/admin/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-rose-900 hover:bg-rose-300 transition whitespace-nowrap shrink-0">📝 외부 반출 예약 관리</Link>
            <Link href="/admin/users" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-rose-900 hover:bg-rose-300 transition whitespace-nowrap shrink-0">👥 사용자 및 패널티 관리</Link>
          </nav>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        
        {/* 헤더 */}
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">관리자 대시보드</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과 시스템의 전반적인 현황을 관리하고 모니터링합니다.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
            
            {/* 🔥 버튼명 변경 */}
            <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 border border-blue-500/20 rounded-xl hover:bg-blue-500/20 hover:text-blue-300 transition shrink-0 flex items-center gap-1.5">
              <span>🎓</span><span>학생</span>
            </Link>

            <div className="bg-[#1E1F22] border border-[#333538] px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
              <span className="text-xs md:text-sm font-medium text-gray-300 truncate">
                {userInfo ? <>{userInfo.prefix}<span className="font-bold text-gray-100">{userInfo.name}</span>{userInfo.studentId}</> : '관리자'}
              </span>
            </div>
            <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0">
              로그아웃
            </button>
          </div>
        </header>

        <div className="w-full max-w-7xl flex flex-col gap-6 md:gap-8 min-w-0">
          
          {/* 🔥 상단 4개 통계 요약 (다크 테마 폼) */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            <div className="bg-[#1E1F22] border border-[#333538] p-5 rounded-2xl flex flex-col">
              <span className="text-xs font-bold text-gray-400 mb-2">등록된 스튜디오 스케줄</span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-extrabold text-blue-400">{stats.schedules}</span>
                <span className="text-sm font-medium text-gray-500 mb-1">개</span>
              </div>
            </div>
            <div className="bg-[#1E1F22] border border-[#333538] p-5 rounded-2xl flex flex-col">
              <span className="text-xs font-bold text-gray-400 mb-2">스튜디오 예약 승인 대기</span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-extrabold text-amber-400">{stats.pendingStudio}</span>
                <span className="text-sm font-medium text-gray-500 mb-1">건</span>
              </div>
            </div>
            <div className="bg-[#1E1F22] border border-[#333538] p-5 rounded-2xl flex flex-col">
              <span className="text-xs font-bold text-gray-400 mb-2">반출 예약 승인 대기</span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-extrabold text-emerald-400">{stats.pendingRental}</span>
                <span className="text-sm font-medium text-gray-500 mb-1">건</span>
              </div>
            </div>
            <div className="bg-[#1E1F22] border border-[#333538] p-5 rounded-2xl flex flex-col">
              <span className="text-xs font-bold text-gray-400 mb-2">대여 정지 중인 학생</span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-extrabold text-red-400">{stats.suspendedUsers}</span>
                <span className="text-sm font-medium text-gray-500 mb-1">명</span>
              </div>
            </div>
          </section>

          {/* 🔥 1열: 오늘의 스튜디오 예약 */}
          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                <span className="text-lg">🎬</span> 오늘의 스튜디오 예약 현황
                <span className="text-xs font-bold bg-[#282A2C] px-2 py-0.5 rounded-md text-gray-400 border border-[#44474A] ml-2">
                  오늘 진행: {todaySchedules.length}건
                </span>
              </h3>
              <Link href="/admin/studio" className="text-xs font-medium text-blue-400 hover:text-blue-300 transition underline underline-offset-4">
                스튜디오 관리
              </Link>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {todaySchedules.length === 0 ? (
                <div className="col-span-full flex justify-center py-10 text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl">
                  오늘 이용 가능한 스튜디오 스케줄이 없습니다.
                </div>
              ) : (
                todaySchedules.map(sched => (
                  <button 
                    key={sched.id}
                    onClick={() => openScheduleDetail(sched)}
                    className="p-4 bg-[#131314] hover:bg-[#282A2C] border border-[#333538] hover:border-[#55585B] rounded-xl text-left transition flex flex-col group outline-none"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-extrabold text-gray-200 group-hover:text-blue-400 transition truncate pr-2">{sched.schedule_name}</span>
                      <span className="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20 shrink-0">진행중</span>
                    </div>
                    <div className="flex flex-col gap-1 mt-1 text-[11px] text-gray-500">
                      <span>예약: ~ {formatDateTimeClean(sched.apply_end_time)}</span>
                      <span>사용: {formatDateTimeClean(sched.usage_start_time)} ~</span>
                    </div>
                    <div className="mt-3 pt-3 border-t border-[#333538]/50 flex justify-between items-center">
                      <span className="text-[10px] text-gray-400 font-bold bg-[#1E1F22] px-2 py-1 rounded">클릭하여 승인 명단 보기</span>
                      <span className="text-xs">➡️</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          {/* 🔥 2열: 오늘의 기자재 반출 / 반납 예정 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            
            {/* 기자재 반출 예정 (오늘 대여 시작) */}
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
                <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                  <span className="text-lg">📤</span> 오늘의 기자재 반출 예정
                  <span className="text-xs font-bold bg-[#282A2C] px-2 py-0.5 rounded-md text-emerald-400 border border-[#44474A] ml-2">
                    {todayRentalsOut.length}건
                  </span>
                </h3>
              </div>
              <div className="space-y-3 flex-1 overflow-y-auto custom-scrollbar pr-1 max-h-[350px]">
                {todayRentalsOut.length === 0 ? (
                  <div className="flex justify-center items-center py-10 text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl h-full">
                    오늘 반출 예정인 기자재 내역이 없습니다.
                  </div>
                ) : (
                  todayRentalsOut.map(rental => (
                    <button key={rental.id} onClick={() => setSelectedRental(rental)} className="w-full text-left p-4 bg-[#131314] hover:bg-[#282A2C] border border-[#333538] rounded-xl transition flex flex-col gap-1.5 outline-none">
                       <div className="flex justify-between items-center">
                         <span className="font-bold text-gray-200 truncate pr-2">{rental.equipment_name || `예약번호 #${rental.id}`}</span>
                         <span className="text-[10px] text-gray-500 shrink-0">{rental.status}</span>
                       </div>
                       <span className="text-xs text-gray-400">대여자: {rental.student_id}</span>
                    </button>
                  ))
                )}
              </div>
            </section>

            {/* 기자재 반납 예정 (오늘 대여 종료) */}
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
                <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                  <span className="text-lg">📥</span> 오늘의 기자재 반납 예정
                  <span className="text-xs font-bold bg-[#282A2C] px-2 py-0.5 rounded-md text-amber-400 border border-[#44474A] ml-2">
                    {todayRentalsIn.length}건
                  </span>
                </h3>
              </div>
              <div className="space-y-3 flex-1 overflow-y-auto custom-scrollbar pr-1 max-h-[350px]">
                {todayRentalsIn.length === 0 ? (
                  <div className="flex justify-center items-center py-10 text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl h-full">
                    오늘 반납 예정인 기자재 내역이 없습니다.
                  </div>
                ) : (
                  todayRentalsIn.map(rental => (
                    <button key={rental.id} onClick={() => setSelectedRental(rental)} className="w-full text-left p-4 bg-[#131314] hover:bg-[#282A2C] border border-[#333538] rounded-xl transition flex flex-col gap-1.5 outline-none">
                       <div className="flex justify-between items-center">
                         <span className="font-bold text-gray-200 truncate pr-2">{rental.equipment_name || `예약번호 #${rental.id}`}</span>
                         <span className="text-[10px] text-gray-500 shrink-0">{rental.status}</span>
                       </div>
                       <span className="text-xs text-gray-400">대여자: {rental.student_id}</span>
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