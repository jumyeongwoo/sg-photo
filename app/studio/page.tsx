"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

const STUDIO_OPTIONS = [
  "A 스튜디오 (호리존)",
  "B 스튜디오 (자연광)",
  "C 스튜디오 (크로마키)",
  "D 스튜디오 (소형 촬영)"
];

const TIME_SLOTS = [
  "09:00 ~ 11:00",
  "11:00 ~ 13:00",
  "13:00 ~ 15:00",
  "15:00 ~ 17:00",
  "17:00 ~ 19:00",
  "19:00 ~ 21:00"
];

export default function StudioReservation() {
  const [session, setSession] = useState<any>(null);
  const [myReservations, setMyReservations] = useState<any[]>([]);
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [bookedSlots, setBookedSlots] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [loginError, setLoginError] = useState<string>('');
  
  // 폼 및 스케줄 상태
  const [selectedSchedule, setSelectedSchedule] = useState<any>(null);
  const [selectedStudio, setSelectedStudio] = useState(STUDIO_OPTIONS[0]);
  const [reservationDate, setReservationDate] = useState('');
  const [reservationTime, setReservationTime] = useState(TIME_SLOTS[0]);
  const [purpose, setPurpose] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [now, setNow] = useState(new Date());

  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
    penaltyEndDate?: string | null;
  } | null>(null);

  // 실시간 타이머 (초 단위 버튼 활성화용)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 모바일 배경 스크롤 방지
  useEffect(() => {
    if (showPenaltyModal) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [showPenaltyModal]);

  const hasRecentPenalty = penaltiesList.some(p => {
    const penaltyDate = new Date(p.created_at).getTime();
    return (now.getTime() - penaltyDate) <= 7 * 24 * 60 * 60 * 1000;
  });

  const fetchSchedules = async () => {
    const { data, error } = await supabase
      .from('studio_schedules')
      .select('*')
      .order('open_time', { ascending: true });
    
    if (error || !data || data.length === 0) {
      // 테이블이 없거나 데이터가 없을 때의 임시 안전장치(Fallback)
      const mockSchedule = {
        id: 'mock',
        title: "상시 스튜디오 예약",
        open_time: new Date(Date.now() - 86400000).toISOString(),
        close_time: new Date(Date.now() + 86400000 * 365).toISOString(),
      };
      setSchedules([mockSchedule]);
      setSelectedSchedule(mockSchedule);
    } else {
      const activeSchedules = data.filter(s => new Date(s.close_time) > new Date());
      setSchedules(activeSchedules);
      if (activeSchedules.length > 0) setSelectedSchedule(activeSchedules[0]);
    }
  };

  const fetchBookedSlots = async (date: string) => {
    if (!date) {
      setBookedSlots([]);
      return;
    }
    const { data } = await supabase
      .from('studio_reservations')
      .select('studio_name, reservation_date, status')
      .like('reservation_date', `${date}%`)
      .neq('status', '거절됨'); // 대기중, 승인됨 모두 현황판에서는 예약됨으로 간주
    
    setBookedSlots(data || []);
  };

  useEffect(() => {
    fetchBookedSlots(reservationDate);
  }, [reservationDate]);

  useEffect(() => {
    const validateSession = async (currentSession: any) => {
      if (currentSession) {
        const userEmail = currentSession.user.email;
        const { data: userData, error } = await supabase.from('users').select('*').eq('email', userEmail).single();

        if (error || !userData) {
          await supabase.auth.signOut();
          setSession(null);
          setLoginError('시스템에 등록되지 않은 이메일입니다.\n관리자에게 문의해주세요.');
          setIsAuthLoading(false);
          return;
        }
        
        const gradeNum = String(userData.grade);
        setUserInfo({
          prefix: userData.class_name ? `[${gradeNum}학년/${userData.class_name}반] ` : `[${gradeNum}] `,
          name: userData.name,
          studentId: ` (${userData.student_id})`,
          role: userData.role,
          penaltyEndDate: userData.penalty_end_date
        });

        setSession(currentSession);
        fetchSchedules();
        fetchMyReservations(userData.student_id);
        fetchMyPenalties(userData.student_id);
      } else {
        setSession(null);
        setUserInfo(null);
      }
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => validateSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => validateSession(session));

    return () => subscription.unsubscribe();
  }, []);

  // 🔥 실시간 예약 감지 (누군가 예약하면 현황판 즉시 새로고침)
  useEffect(() => {
    const channel = supabase.channel('realtime_studio_reservations')
      .on('postgres', { event: '*', schema: 'public', table: 'studio_reservations' }, () => {
        if (reservationDate) fetchBookedSlots(reservationDate);
        if (userInfo) fetchMyReservations(userInfo.studentId.replace(/[^0-9]/g, ''));
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [reservationDate, userInfo]);

  const fetchMyReservations = async (studentId: string) => {
    const cleanId = studentId.replace(/[^0-9]/g, '');
    const { data } = await supabase
      .from('studio_reservations')
      .select('*')
      .eq('student_id', cleanId)
      .order('created_at', { ascending: false });
    setMyReservations(data || []);
  };

  const fetchMyPenalties = async (studentId: string) => {
    const cleanId = studentId.replace(/[^0-9]/g, '');
    const { data } = await supabase
      .from('penalties')
      .select('*')
      .eq('student_id', cleanId)
      .order('created_at', { ascending: false });
    setPenaltiesList(data || []);
  };

  const handleReservationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRestricted) {
      alert(`패널티로 인해 ${restrictedDateString}까지 예약이 불가능합니다.`);
      return;
    }
    if (!reservationDate || !purpose.trim()) {
      alert('모든 필수 항목을 입력해주세요.');
      return;
    }

    const isSlotBooked = bookedSlots.some(b => b.studio_name === selectedStudio && b.reservation_date.includes(reservationTime));
    if (isSlotBooked) {
      alert('이미 다른 학생이 예약한 시간대입니다. 다른 시간을 선택해주세요.');
      return;
    }

    setIsSubmitting(true);
    const dateStr = `${reservationDate} ${reservationTime}`;

    const { error } = await supabase.from('studio_reservations').insert([{
      student_id: userInfo?.studentId.replace(/[^0-9]/g, ''),
      studio_name: selectedStudio,
      reservation_date: dateStr,
      purpose: purpose.trim(),
      status: '대기중'
    }]);

    setIsSubmitting(false);

    if (error) {
      alert('예약 신청 중 오류가 발생했습니다. 다시 시도해주세요.');
      console.error(error);
    } else {
      alert('예약이 성공적으로 신청되었습니다.');
      setPurpose('');
      fetchBookedSlots(reservationDate);
      fetchMyReservations(userInfo?.studentId || '');
    }
  };

  const handleLogin = async () => {
    setLoginError('');
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } }});
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  let isRestricted = false;
  let restrictedDateString = '';
  if (userInfo?.penaltyEndDate) {
    const endDate = new Date(userInfo.penaltyEndDate);
    if (endDate > now) {
      isRestricted = true;
      restrictedDateString = endDate.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
    }
  }

  const getRoleBadge = (role: string) => {
    switch (role) {
      case '조교': return "bg-red-500/10 text-red-400 border-red-500/20";
      case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      default: return "bg-green-500/10 text-green-400 border-green-500/20";
    }
  };

  // 버튼 활성화 및 타이머 텍스트 로직
  let isBookingOpen = false;
  let isBookingClosed = false;
  let buttonText = "예약 신청하기";

  if (selectedSchedule) {
    const openTime = new Date(selectedSchedule.open_time).getTime();
    const closeTime = new Date(selectedSchedule.close_time).getTime();
    const currentTime = now.getTime();

    if (currentTime < openTime) {
      const diff = Math.floor((openTime - currentTime) / 1000);
      const h = String(Math.floor(diff / 3600)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const s = String(diff % 60).padStart(2, '0');
      buttonText = `예약 오픈 대기중 (${h}:${m}:${s})`;
    } else if (currentTime > closeTime) {
      isBookingClosed = true;
      buttonText = "예약 마감";
    } else {
      isBookingOpen = true;
    }
  }

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative bg-[#131314]" style={{ backgroundImage: "url('/background_login.png')", backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
        <div className="absolute inset-0 bg-[#131314]/80 backdrop-blur-sm"></div>
        <div className="relative z-10 bg-[#1E1F22] border border-[#333538] p-6 md:p-8 rounded-2xl text-center w-full max-w-lg shadow-2xl">
          <img src="/logo_photo.png" alt="로고" className="h-10 md:h-12 w-auto mx-auto mb-4 opacity-90" />
          <h1 className="text-xl md:text-2xl font-bold text-gray-100 mb-8">신구대학교 사진영상콘텐츠과</h1>
          {loginError && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex justify-center">
              <p className="text-sm text-red-400 font-medium leading-relaxed whitespace-pre-wrap break-keep text-center">{loginError}</p>
            </div>
          )}
          <button onClick={handleLogin} className="w-full bg-[#282A2C] hover:bg-[#333538] text-gray-200 hover:text-white border border-[#333538] font-medium text-sm md:text-base py-3.5 px-4 rounded-xl transition duration-200 mb-6">
            신구대학교 G-Workspace 계정으로 로그인
          </button>
          <p className="text-xs md:text-[13px] text-gray-400 leading-relaxed break-keep">
            본 사이트는 신구대학교 사진영상콘텐츠과 재학생의<br />
            원활한 기자재 대여 및 스튜디오 예약을 목적으로 운영되는 공식 시스템입니다.
          </p>
          <div className="mt-6 flex justify-center gap-4 text-[11px] md:text-xs text-gray-500">
            <Link href="/privacy" className="hover:text-gray-300 underline underline-offset-2">개인정보 처리방침</Link>
            <Link href="/terms" className="hover:text-gray-300 underline underline-offset-2">서비스 이용약관</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      
      {showPenaltyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <button onClick={() => setShowPenaltyModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h3 className="text-lg font-bold text-gray-100 mb-1 flex items-center gap-2">⚠️ 패널티 상세 내역</h3>
            <p className="text-xs text-gray-400 mb-4">패널티는 매 학기 초기화됩니다.</p>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {penaltiesList.length === 0 ? (
                <div className="p-5 bg-[#131314] border border-[#333538] rounded-xl text-center"><p className="text-sm text-gray-500">부여된 패널티 내역이 없습니다.</p></div>
              ) : (
                penaltiesList.map((penalty) => (
                  <div key={penalty.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-1.5">
                    <span className="text-base font-medium text-gray-200">{penalty.reason}</span>
                    <span className="text-xs text-gray-500">부여일: {new Date(penalty.created_at).toLocaleDateString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <aside className="w-full md:w-72 bg-[#1E1F22] border-b md:border-b-0 md:border-r border-[#333538] p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
          </div>
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📊 대시보드</Link>
            <Link href="/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📢 공지사항</Link>
            <Link href="/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📦 기자재 목록</Link>
            <Link href="/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] whitespace-nowrap shrink-0">🏢 스튜디오 예약</Link>
            <Link href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📝 외부 반출 예약</Link>
          </nav>
        </div>
        <div className="bg-[#131314] border border-[#333538] rounded-xl p-5 mt-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-gray-300 font-bold">패널티 현황</span>
            <span className="text-sm text-gray-400 font-medium">누적 {penaltiesList.length}회</span>
          </div>
          {isRestricted && (
            <p className="text-sm font-bold text-red-400 leading-relaxed mt-2 mb-4 break-keep text-center">
              {restrictedDateString}까지<br/>대여 제한
            </p>
          )}
          <button onClick={() => setShowPenaltyModal(true)} className="text-sm font-medium text-gray-400 transition w-full text-left mt-1 py-1 flex items-center justify-between group">
            <span className="flex items-center gap-1.5">
              <span className="underline underline-offset-4 group-hover:text-gray-200 transition">패널티 내역 확인</span>
              {hasRecentPenalty && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
            </span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">스튜디오 예약</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">다가오는 스케줄에 맞춰 호리존 및 촬영 스튜디오를 예약하세요.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로' || userInfo?.role === '근로학생') && (
              <Link href="/admin" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-xl hover:bg-yellow-500/20 hover:text-yellow-300 transition shrink-0 flex items-center gap-1">
                <span>⚙️</span><span>관리자</span>
              </Link>
            )}
            <div className="bg-[#1E1F22] border border-[#333538] px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '학생')}`}>{userInfo?.role || '학생'}</span>
              <span className="text-xs md:text-sm font-medium text-gray-300 truncate">
                {userInfo ? <>{userInfo.prefix}<span className="font-bold text-gray-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
              </span>
            </div>
            <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0">
              로그아웃
            </button>
          </div>
        </header>

        <div className="w-full max-w-7xl flex flex-col gap-6 md:gap-8">
          
          {/* 🔥 예약 스케줄 선택 (가로 스크롤) */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                <span className="text-lg">📢</span> 오픈된 예약 스케줄
              </h3>
            </div>
            <div className="flex overflow-x-auto gap-4 pb-2 scrollbar-hide">
              {schedules.length === 0 ? (
                <div className="p-4 bg-[#1E1F22] border border-[#333538] rounded-2xl text-sm text-gray-500 w-full text-center">진행 중이거나 예정된 예약 스케줄이 없습니다.</div>
              ) : (
                schedules.map(schedule => {
                  const isActive = selectedSchedule?.id === schedule.id;
                  const st = new Date(schedule.open_time).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                  const ed = new Date(schedule.close_time).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                  return (
                    <button 
                      key={schedule.id}
                      onClick={() => setSelectedSchedule(schedule)}
                      className={`min-w-[260px] p-4 rounded-2xl border flex flex-col text-left transition ${
                        isActive 
                          ? 'bg-[#282A2C] border-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.15)]' 
                          : 'bg-[#1E1F22] border-[#333538] hover:border-[#44474A] opacity-70 hover:opacity-100'
                      }`}
                    >
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full w-fit mb-2 ${isActive ? 'bg-blue-500/20 text-blue-400' : 'bg-zinc-800 text-gray-400'}`}>
                        {isActive ? '선택됨' : '선택 가능'}
                      </span>
                      <h4 className="text-sm font-bold text-gray-100 mb-1 truncate">{schedule.title}</h4>
                      <p className="text-xs text-gray-400 font-mono tracking-tight">{st} ~ {ed}</p>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* 🔥 예약 폼 및 실시간 예약 현황 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            
            {/* 좌측: 예약 신청 폼 */}
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col relative">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-6 flex items-center gap-2">
                <span className="text-lg">🗓️</span> 예약 폼 작성
              </h3>
              
              {/* 패널티 제한 오버레이 */}
              {isRestricted && (
                <div className="absolute inset-0 z-10 bg-[#1E1F22]/90 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center p-6 text-center">
                  <span className="text-4xl mb-3">🚫</span>
                  <p className="text-sm font-bold text-red-400 mb-1">패널티로 인한 예약 제한</p>
                  <p className="text-xs text-red-400/80 break-keep">{restrictedDateString}까지 예약할 수 없습니다.</p>
                </div>
              )}

              <form onSubmit={handleReservationSubmit} className="space-y-5 flex-1 relative z-0">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-2">스튜디오 선택</label>
                  <select 
                    value={selectedStudio}
                    onChange={(e) => setSelectedStudio(e.target.value)}
                    className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:border-[#55585B] transition appearance-none"
                  >
                    {STUDIO_OPTIONS.map(studio => <option key={studio} value={studio}>{studio}</option>)}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-2">사용 날짜 (선택 시 우측 현황 표출)</label>
                    <input 
                      type="date" 
                      min={new Date().toLocaleDateString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-')}
                      value={reservationDate}
                      onChange={(e) => setReservationDate(e.target.value)}
                      required
                      className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:border-[#55585B] transition custom-date-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-400 mb-2">사용 시간</label>
                    <select 
                      value={reservationTime}
                      onChange={(e) => setReservationTime(e.target.value)}
                      className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:border-[#55585B] transition appearance-none"
                    >
                      {TIME_SLOTS.map(time => <option key={time} value={time}>{time}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-2">예약 목적 (수업명/과제명 등)</label>
                  <textarea 
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    required
                    placeholder="예: 단편영화제작 기말과제 세트 촬영"
                    rows={3}
                    className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:border-[#55585B] transition resize-none placeholder:text-gray-600"
                  ></textarea>
                </div>

                {/* 🔥 실시간 타이머 및 버튼 상태 */}
                <button 
                  type="submit" 
                  disabled={!isBookingOpen || isSubmitting}
                  className={`w-full font-bold text-sm py-3.5 rounded-xl transition mt-4 ${
                    isBookingOpen 
                      ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-900/20' 
                      : 'bg-[#282A2C] text-gray-500 cursor-not-allowed border border-[#333538]'
                  }`}
                >
                  {isSubmitting ? '신청 중...' : buttonText}
                </button>
              </form>
            </section>

            {/* 우측: 실시간 예약 현황 대시보드 */}
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2"><span className="text-lg">📊</span> 실시간 예약 현황</div>
                {reservationDate && <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-lg border border-blue-500/20">{reservationDate}</span>}
              </h3>
              
              {!reservationDate ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[#333538] rounded-xl mt-4">
                  <span className="text-3xl mb-2 opacity-50">👈</span>
                  <p className="text-sm text-gray-500 break-keep">예약 폼에서 <strong>사용 날짜</strong>를 선택하시면<br/>해당 일자의 실시간 예약 현황이 나타납니다.</p>
                </div>
              ) : (
                <div className="space-y-3 mt-4 flex-1 overflow-y-auto pr-1 custom-scrollbar">
                  {STUDIO_OPTIONS.map(studio => (
                    <div key={studio} className="bg-[#131314] border border-[#333538] rounded-xl p-4">
                      <h4 className="text-xs font-bold text-gray-200 mb-3 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-500"></span>{studio}
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {TIME_SLOTS.map(time => {
                          const isBooked = bookedSlots.some(b => b.studio_name === studio && b.reservation_date.includes(time));
                          return (
                            <div key={time} className={`px-2 py-1.5 text-[10px] text-center font-bold rounded-lg border flex flex-col ${
                              isBooked ? 'bg-red-500/5 text-red-400/80 border-red-500/20' : 'bg-green-500/5 text-green-400 border-green-500/20'
                            }`}>
                              <span className="font-mono tracking-tighter">{time}</span>
                              <span className="mt-0.5 text-[9px]">{isBooked ? '마감됨' : '예약가능'}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* 하단: 나의 예약 내역 */}
          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
            <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-6 flex items-center gap-2">
              <span className="text-lg">📁</span> 나의 스튜디오 예약 내역
            </h3>
            
            <div className="space-y-3 flex-1 overflow-y-auto pr-1 custom-scrollbar max-h-[400px]">
              {myReservations.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-500 text-sm py-12 border border-dashed border-[#333538] rounded-xl">
                  <span className="text-4xl mb-3 opacity-50">🏢</span>
                  <p>예약된 스튜디오 내역이 없습니다.</p>
                </div>
              ) : (
                myReservations.map((rental) => (
                  <div key={rental.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-[#44474A] transition">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-[#1E1F22] border border-[#333538] rounded-lg flex items-center justify-center text-xl shrink-0">
                        {rental.studio_name.includes('호리존') ? '⚪' : 
                         rental.studio_name.includes('자연광') ? '☀️' : 
                         rental.studio_name.includes('크로마키') ? '🟩' : '📸'}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-gray-100">{rental.studio_name}</h4>
                        <p className="text-xs text-gray-400 mt-1 font-mono">{rental.reservation_date}</p>
                        <p className="text-[11px] text-gray-500 mt-0.5 max-w-[200px] sm:max-w-[300px] truncate">{rental.purpose}</p>
                      </div>
                    </div>
                    <div className="text-left sm:text-right w-full sm:w-auto mt-2 sm:mt-0 pt-3 sm:pt-0 border-t sm:border-0 border-[#333538]/50 flex justify-between sm:block">
                      <span className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${
                        rental.status === '승인됨' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                        rental.status === '대기중' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
                        rental.status === '거절됨' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                        'bg-zinc-800 text-gray-400 border-gray-700'
                      }`}>
                        {rental.status}
                      </span>
                      <p className="text-[10px] text-gray-500 mt-0 sm:mt-2 self-center">신청일: {new Date(rental.created_at).toLocaleDateString('ko-KR')}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

        </div>
      </main>
    </div>
  );
}