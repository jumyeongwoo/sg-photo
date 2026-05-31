"use client";

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
// 🔥 오류 완벽 해결: 어떤 폴더에서든 무조건 찾을 수 있는 절대경로(@) 적용
import { supabase } from '@/lib/supabase';

const STUDIO_ROOMS = [
  "A 스튜디오 (대형 호리존)",
  "B 스튜디오 (중형 호리존)",
  "C 스튜디오 (자연광)",
  "D 스튜디오 (크로마키)",
  "E 스튜디오 (제품 촬영)",
  "F 스튜디오 (방음/녹음)",
  "G 스튜디오 (다목적)"
];

export default function StudioReservation() {
  const [session, setSession] = useState<any>(null);
  const [myReservations, setMyReservations] = useState<any[]>([]);
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [bookedReservations, setBookedReservations] = useState<any[]>([]);
  
  const [availableRooms, setAvailableRooms] = useState<string[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [loginError, setLoginError] = useState<string>('');
  
  const [selectedSchedule, setSelectedSchedule] = useState<any>(null);
  const [selectedRoom, setSelectedRoom] = useState('');
  const [teamMembers, setTeamMembers] = useState('');
  const [extraEquip, setExtraEquip] = useState('');
  const [memo, setMemo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [now, setNow] = useState(new Date());

  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    rawStudentId: string;
    role: string;
    grade: string;
    className: string;
    penaltyEndDate?: string | null;
  } | null>(null);

  useEffect(() => {
    const fallbackTimer = setTimeout(() => setIsAuthLoading(false), 5000);
    return () => clearTimeout(fallbackTimer);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (showPenaltyModal) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [showPenaltyModal]);

  useEffect(() => {
    if (selectedSchedule && selectedSchedule.studio_room) {
      const rooms = String(selectedSchedule.studio_room)
        .split(',')
        .map(r => r.trim())
        .filter(r => r.length > 0);
      
      setAvailableRooms(rooms);
      setSelectedRoom(prev => rooms.includes(prev) ? prev : (rooms[0] || ''));
    } else {
      setAvailableRooms([]);
      setSelectedRoom('');
    }
  }, [selectedSchedule]);

  const fetchSchedules = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('studio_schedules')
        .select('*')
        .order('usage_start_time', { ascending: true });
      
      if (!error && data && data.length > 0) {
        const activeSchedules = data.filter(s => new Date(s.usage_end_time || Date.now()) > new Date());
        setSchedules(activeSchedules);
        if (activeSchedules.length > 0) {
          setSelectedSchedule((prev: any) => prev?.id === activeSchedules[0].id ? prev : activeSchedules[0]);
        }
      } else {
        setSchedules([]);
        setSelectedSchedule(null);
      }
    } catch (err) {
      console.error("스케줄 불러오기 오류:", err);
      setSchedules([]);
    }
  }, []);

  const fetchBookedSlots = useCallback(async (scheduleId: number) => {
    if (!scheduleId) return;
    try {
      const { data } = await supabase
        .from('studio_reservations')
        .select('studio_room, status')
        .eq('schedule_id', scheduleId)
        .neq('status', '거절됨');
      setBookedReservations(data || []);
    } catch (err) {
      setBookedReservations([]);
    }
  }, []);

  useEffect(() => {
    if (selectedSchedule?.id) fetchBookedSlots(selectedSchedule.id);
    else setBookedReservations([]);
  }, [selectedSchedule, fetchBookedSlots]);

  useEffect(() => {
    let isMounted = true;

    const validateSession = async (currentSession: any) => {
      try {
        if (currentSession) {
          const userEmail = currentSession.user.email;
          const { data: userData, error } = await supabase.from('users').select('*').eq('email', userEmail).single();

          if (error || !userData) {
            await supabase.auth.signOut();
            if (isMounted) {
              setSession(null);
              setLoginError('시스템에 등록되지 않은 이메일입니다.\n관리자에게 문의해주세요.');
              setIsAuthLoading(false);
            }
            return;
          }
          
          if (isMounted) {
            const gradeNum = String(userData.grade || '');
            setUserInfo({
              prefix: userData.class_name ? `[${gradeNum}학년/${userData.class_name}반] ` : `[${gradeNum}] `,
              name: userData.name || '사용자',
              studentId: ` (${userData.student_id || ''})`,
              rawStudentId: userData.student_id || '',
              role: userData.role || '학생',
              grade: gradeNum,
              className: userData.class_name || '',
              penaltyEndDate: userData.penalty_end_date
            });
            setSession(currentSession);
          }

          await Promise.all([
            fetchSchedules(),
            fetchMyReservations(userData.student_id),
            fetchMyPenalties(userData.student_id)
          ]);

        } else {
          if (isMounted) {
            setSession(null);
            setUserInfo(null);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (isMounted) setIsAuthLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => validateSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => validateSession(session));

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [fetchSchedules]);

  useEffect(() => {
    if (!selectedSchedule?.id || !userInfo?.rawStudentId) return;

    const channel = supabase.channel('realtime_studio_reservations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, () => {
        fetchBookedSlots(selectedSchedule.id);
        fetchMyReservations(userInfo.rawStudentId);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [selectedSchedule, userInfo, fetchBookedSlots]);

  const fetchMyReservations = async (studentId: string) => {
    try {
      const { data } = await supabase
        .from('studio_reservations')
        .select('*, studio_schedules(schedule_name, usage_start_time, usage_end_time)')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false });
      setMyReservations(data || []);
    } catch (err) {
      setMyReservations([]);
    }
  };

  const fetchMyPenalties = async (studentId: string) => {
    try {
      const { data } = await supabase
        .from('penalties')
        .select('*')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false });
      setPenaltiesList(data || []);
    } catch (err) {
      setPenaltiesList([]);
    }
  };

  const handleReservationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule || !selectedRoom) return;

    const isSlotBooked = bookedReservations.some(b => b.studio_room === selectedRoom);
    if (isSlotBooked) {
      alert('이미 다른 학생이 예약한 호실입니다. 현황판을 확인해주세요.');
      return;
    }

    setIsSubmitting(true);
    const { error } = await supabase.from('studio_reservations').insert([{
      schedule_id: selectedSchedule.id,
      student_id: userInfo?.rawStudentId,
      team_members: teamMembers.trim(),
      studio_room: selectedRoom,
      extra_equipment_codes: extraEquip.trim(),
      memo: memo.trim(),
      status: '대기중'
    }]);

    setIsSubmitting(false);

    if (error) {
      alert('예약 신청 중 오류가 발생했습니다. 다시 시도해주세요.');
      console.error(error);
    } else {
      alert('예약이 성공적으로 신청되었습니다.');
      setTeamMembers('');
      setExtraEquip('');
      setMemo('');
      fetchBookedSlots(selectedSchedule.id);
      if (userInfo?.rawStudentId) fetchMyReservations(userInfo.rawStudentId);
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

  const getRoleBadge = (role: string) => {
    switch (role) {
      case '조교': return "bg-red-500/10 text-red-400 border-red-500/20";
      case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      default: return "bg-green-500/10 text-green-400 border-green-500/20";
    }
  };

  let isBookingOpen = false;
  let buttonText = "예약 대기중";
  let restrictionReason = "";

  if (selectedSchedule && userInfo) {
    const applyStart = new Date(selectedSchedule.apply_start_time || Date.now()).getTime();
    const applyEnd = new Date(selectedSchedule.apply_end_time || Date.now()).getTime();
    const currentTime = now.getTime();

    const safeAllowedGrade = String(selectedSchedule.allowed_grade || '');
    const safeAllowedClass = String(selectedSchedule.allowed_class || '');
    const safeUserGrade = String(userInfo.grade || '');
    const safeUserClass = String(userInfo.className || '');

    const isGradeAllowed = !selectedSchedule.allowed_grade || safeAllowedGrade === '전체' || safeAllowedGrade.includes(safeUserGrade);
    const isClassAllowed = !selectedSchedule.allowed_class || safeAllowedClass === '전체' || safeAllowedClass.includes(safeUserClass);

    let hasPenalty = false;
    if (userInfo.penaltyEndDate && !selectedSchedule.ignore_penalty) {
      if (new Date(userInfo.penaltyEndDate) > now) hasPenalty = true;
    }

    if (!isGradeAllowed || !isClassAllowed) {
      restrictionReason = "해당 스케줄의 예약 대상(학년/반)이 아닙니다.";
    } else if (hasPenalty) {
      restrictionReason = `패널티로 인해 ${new Date(userInfo.penaltyEndDate!).toLocaleDateString()}까지 예약이 제한됩니다.`;
    } else if (currentTime < applyStart) {
      const diff = Math.floor((applyStart - currentTime) / 1000);
      const h = String(Math.floor(diff / 3600)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const s = String(diff % 60).padStart(2, '0');
      buttonText = `오픈까지 ${h}:${m}:${s}`;
    } else if (currentTime > applyEnd) {
      buttonText = "예약 마감됨";
    } else {
      isBookingOpen = true;
      buttonText = "예약 신청하기";
    }
  }

  const hasRecentPenalty = penaltiesList.some(p => {
    const penaltyDate = new Date(p.created_at).getTime();
    return (now.getTime() - penaltyDate) <= 7 * 24 * 60 * 60 * 1000;
  });

  if (isAuthLoading) return (
    <div className="min-h-screen bg-[#131314] flex items-center justify-center flex-col gap-4">
      <div className="w-8 h-8 border-4 border-[#333538] border-t-blue-500 rounded-full animate-spin"></div>
      <p className="text-gray-500 text-sm font-medium">데이터를 불러오는 중입니다...</p>
    </div>
  );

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
          <button onClick={() => setShowPenaltyModal(true)} className="text-sm font-medium text-gray-400 transition w-full text-left mt-1 py-1 flex items-center justify-between group">
            <span className="flex items-center gap-1.5">
              <span className="underline underline-offset-4 group-hover:text-gray-200 transition">패널티 내역 확인</span>
              {hasRecentPenalty && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
            </span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-x-hidden selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">스튜디오 예약</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과에서 등록한 스케줄에 맞추어 스튜디오를 예약하세요.</p>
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
          
          <section>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                <span className="text-lg">📢</span> 다가오는 예약 스케줄
              </h3>
            </div>
            <div className="flex overflow-x-auto gap-4 pb-2 scrollbar-hide">
              {schedules.length === 0 ? (
                <div className="p-6 bg-[#1E1F22] border border-[#333538] rounded-2xl text-sm text-gray-500 w-full text-center">진행 중이거나 예정된 예약 스케줄이 없습니다.</div>
              ) : (
                schedules.map(schedule => {
                  const isActive = selectedSchedule?.id === schedule.id;
                  const st = new Date(schedule.usage_start_time || Date.now()).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                  const ed = new Date(schedule.usage_end_time || Date.now()).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                  return (
                    <button 
                      key={schedule.id}
                      onClick={() => setSelectedSchedule(schedule)}
                      className={`min-w-[280px] p-5 rounded-2xl border flex flex-col text-left transition ${
                        isActive 
                          ? 'bg-[#282A2C] border-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.15)]' 
                          : 'bg-[#1E1F22] border-[#333538] hover:border-[#44474A] opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="flex justify-between w-full mb-3">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isActive ? 'bg-blue-500/20 text-blue-400' : 'bg-zinc-800 text-gray-400'}`}>
                          {isActive ? '선택됨' : '선택 가능'}
                        </span>
                        {schedule.ignore_penalty && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400">패널티 무시</span>}
                      </div>
                      <h4 className="text-sm font-bold text-gray-100 mb-2 truncate break-keep pr-2">{schedule.schedule_name || '이름 없음'}</h4>
                      <p className="text-xs text-gray-400 font-mono tracking-tight bg-[#131314] px-2 py-1 rounded-md border border-[#333538] w-fit">
                        사용: {st} ~ {ed}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col relative">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-6 flex items-center gap-2">
                <span className="text-lg">📝</span> 스튜디오 예약 신청
              </h3>
              
              {restrictionReason && (
                <div className="absolute inset-0 z-10 bg-[#1E1F22]/90 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center p-6 text-center">
                  <span className="text-4xl mb-3">🚫</span>
                  <p className="text-sm font-bold text-red-400 mb-2">예약 불가</p>
                  <p className="text-xs text-red-400/80 break-keep">{restrictionReason}</p>
                </div>
              )}

              {!selectedSchedule && !restrictionReason && (
                <div className="absolute inset-0 z-10 bg-[#1E1F22]/80 backdrop-blur-sm rounded-2xl flex items-center justify-center p-6 text-center">
                  <p className="text-sm text-gray-400">위에서 스케줄을 선택해주세요.</p>
                </div>
              )}

              <form onSubmit={handleReservationSubmit} className="space-y-4 flex-1 relative z-0">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">호실 선택</label>
                  <select 
                    value={selectedRoom}
                    onChange={(e) => setSelectedRoom(e.target.value)}
                    className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:border-[#55585B] transition appearance-none"
                  >
                    {availableRooms.length === 0 ? (
                      <option value="">스케줄에 등록된 호실이 없습니다</option>
                    ) : (
                      availableRooms.map(room => <option key={room} value={room}>{room}</option>)
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">참여 조원 (본인 포함 학번/이름)</label>
                  <textarea 
                    value={teamMembers}
                    onChange={(e) => setTeamMembers(e.target.value)}
                    required
                    placeholder="예: 202611111 김신구, 202622222 이대학"
                    rows={2}
                    className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:border-[#55585B] transition resize-none placeholder:text-gray-600"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">추가 기자재 번호 (없으면 비워두세요)</label>
                  <input 
                    type="text"
                    value={extraEquip}
                    onChange={(e) => setExtraEquip(e.target.value)}
                    placeholder="예: C-12, L-05"
                    className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:border-[#55585B] transition placeholder:text-gray-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">사용 목적 및 메모 (필수)</label>
                  <input 
                    type="text"
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    required
                    placeholder="예: 단편영화 기말 세트 촬영"
                    className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:border-[#55585B] transition placeholder:text-gray-600"
                  />
                </div>

                <button 
                  type="submit" 
                  disabled={!isBookingOpen || isSubmitting || availableRooms.length === 0}
                  className={`w-full font-bold text-sm py-3.5 rounded-xl transition mt-4 ${
                    isBookingOpen && availableRooms.length > 0
                      ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-900/20' 
                      : 'bg-[#282A2C] text-gray-500 cursor-not-allowed border border-[#333538]'
                  }`}
                >
                  {isSubmitting ? '신청 중...' : buttonText}
                </button>
              </form>
            </section>

            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2"><span className="text-lg">📊</span> 선택된 스케줄 예약 현황</div>
              </h3>
              
              {!selectedSchedule ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[#333538] rounded-xl mt-4">
                  <span className="text-3xl mb-2 opacity-50">👈</span>
                  <p className="text-sm text-gray-500 break-keep">위에서 <strong>스케줄</strong>을 선택하시면<br/>해당 시간대의 호실별 예약 현황이 나타납니다.</p>
                </div>
              ) : availableRooms.length === 0 ? (
                 <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[#333538] rounded-xl mt-4">
                  <span className="text-3xl mb-2 opacity-50">⚠️</span>
                  <p className="text-sm text-gray-500 break-keep">스케줄에 등록된 호실 정보가 없습니다.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 mt-4 flex-1 overflow-y-auto pr-1 custom-scrollbar">
                  {availableRooms.map(room => {
                    const isBooked = bookedReservations.some(b => (b.studio_room || '') === room);
                    
                    return (
                      <div key={room} className={`rounded-xl p-3.5 border flex flex-col justify-center items-center text-center transition ${
                        isBooked ? 'bg-red-500/5 border-red-500/20' : 'bg-green-500/5 border-green-500/20'
                      }`}>
                        <h4 className={`text-[11px] font-bold mb-1.5 ${isBooked ? 'text-gray-400' : 'text-gray-200'}`}>
                          {room}
                        </h4>
                        <span className={`px-2.5 py-1 text-[10px] font-bold rounded-md ${
                          isBooked ? 'bg-red-500/10 text-red-400' : 'bg-green-500/10 text-green-400'
                        }`}>
                          {isBooked ? '마감됨' : '예약가능'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
            <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-6 flex items-center gap-2">
              <span className="text-lg">📁</span> 나의 예약 내역 (최근 순)
            </h3>
            
            <div className="space-y-3 flex-1 overflow-y-auto pr-1 custom-scrollbar max-h-[400px]">
              {myReservations.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-500 text-sm py-12 border border-dashed border-[#333538] rounded-xl">
                  <span className="text-4xl mb-3 opacity-50">🏢</span>
                  <p>신청한 스튜디오 예약 내역이 없습니다.</p>
                </div>
              ) : (
                myReservations.map((rental) => {
                  const safeRoom = rental.studio_room || '';
                  const scheduleObj = Array.isArray(rental.studio_schedules) ? rental.studio_schedules[0] : rental.studio_schedules;
                  const scheduleName = scheduleObj?.schedule_name || '알 수 없는 스케줄';
                  const usageStart = scheduleObj?.usage_start_time ? new Date(scheduleObj.usage_start_time).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'}) : '';
                  const usageEnd = scheduleObj?.usage_end_time ? new Date(scheduleObj.usage_end_time).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit'}) : '';

                  return (
                    <div key={rental.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-[#44474A] transition">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-[#1E1F22] border border-[#333538] rounded-lg flex items-center justify-center text-xl shrink-0">
                          {safeRoom.includes('호리존') ? '⚪' : 
                           safeRoom.includes('자연광') ? '☀️' : 
                           safeRoom.includes('크로마키') ? '🟩' : '📸'}
                        </div>
                        <div className="overflow-hidden">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="text-sm font-bold text-gray-100 truncate">{scheduleName}</h4>
                            <span className="px-2 py-0.5 text-[9px] bg-[#282A2C] border border-[#333538] rounded-md text-gray-300 shrink-0">{safeRoom || '호실 없음'}</span>
                          </div>
                          <p className="text-xs text-gray-400 font-mono">
                            {usageStart && usageEnd ? `${usageStart} ~ ${usageEnd}` : '시간 정보 없음'}
                          </p>
                          <p className="text-[11px] text-gray-500 mt-1 max-w-[200px] sm:max-w-[400px] truncate">📝 {rental.memo || '메모 없음'}</p>
                        </div>
                      </div>
                      <div className="text-left sm:text-right w-full sm:w-auto mt-2 sm:mt-0 pt-3 sm:pt-0 border-t sm:border-0 border-[#333538]/50 flex justify-between sm:block shrink-0">
                        <span className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${
                          rental.status === '승인됨' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                          rental.status === '대기중' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
                          rental.status === '거절됨' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                          'bg-zinc-800 text-gray-400 border-gray-700'
                        }`}>
                          {rental.status || '상태 없음'}
                        </span>
                        <p className="text-[10px] text-gray-500 mt-0 sm:mt-2 self-center">신청일: {rental.created_at ? new Date(rental.created_at).toLocaleDateString('ko-KR') : '-'}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

        </div>
      </main>
    </div>
  );
}