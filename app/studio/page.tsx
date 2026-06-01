"use client";

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
// 🔥 빌드 에러 원인 1순위: 경로 문제 완벽 해결을 위해 절대경로(@)로 고정
import { supabase } from '@/lib/supabase';

// 날짜 표시 형식을 YYYY/MM/DD (요일) HH:mm 으로 변환
const formatDateTimeClean = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const Y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, '0');
  const D = String(d.getDate()).padStart(2, '0');
  const H = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const weekDays = ['일', '월', '화', '수', '목', '금', '토'];
  const dayName = weekDays[d.getDay()];
  return `${Y}/${M}/${D} (${dayName}) ${H}:${m}`;
};

export default function StudioReservation() {
  const [session, setSession] = useState<any>(null);
  const [myReservations, setMyReservations] = useState<any[]>([]);
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [bookedReservations, setBookedReservations] = useState<any[]>([]);
  const [availableRooms, setAvailableRooms] = useState<string[]>([]);
  
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [loginError, setLoginError] = useState<string>('');
  
  const [showAllResModal, setShowAllResModal] = useState(false);
  const [resPage, setResPage] = useState(1);

  const [selectedSchedule, setSelectedSchedule] = useState<any>(null);
  const [selectedRoom, setSelectedRoom] = useState('');
  
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedAttendees, setSelectedAttendees] = useState<{name: string, student_id: string}[]>([]);
  
  const [extModel, setExtModel] = useState(0);
  const [extHair, setExtHair] = useState(0);
  const [extAssistant, setExtAssistant] = useState(0);

  const [cameraModel, setCameraModel] = useState('');
  const [extraEquip, setExtraEquip] = useState('');
  const [memo, setMemo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [now, setNow] = useState(new Date());
  const [userInfo, setUserInfo] = useState<any>(null);

  // 1초 단위 타이머
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (showPenaltyModal || showAllResModal) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [showPenaltyModal, showAllResModal]);

  // 🔥 기존 예약 여부 확인 (스케줄 당 1회 예약 제한 판별)
  const existingReservation = useMemo(() => {
    if (!selectedSchedule || !myReservations.length) return null;
    return myReservations.find(r => r.schedule_id === selectedSchedule.id && r.status !== '거절됨') || null;
  }, [selectedSchedule, myReservations]);

  useEffect(() => {
    if (selectedSchedule && selectedSchedule.studio_room) {
      const rooms = String(selectedSchedule.studio_room).split(',').map(r => r.trim()).filter(r => r.length > 0);
      setAvailableRooms(rooms);
      // 기존 예약이 없으면 첫 번째 방을 기본 선택
      if (!existingReservation) {
        setSelectedRoom(prev => rooms.includes(prev) ? prev : (rooms[0] || ''));
      }
    } else {
      setAvailableRooms([]);
      setSelectedRoom('');
    }
  }, [selectedSchedule, existingReservation]);

  // 🔥 기존 예약이 있으면 폼 데이터 불러오기
  useEffect(() => {
    if (existingReservation) {
      setSelectedRoom(existingReservation.studio_room || ''); // 호실 강제 고정
      setCameraModel(existingReservation.camera || '');
      setExtraEquip(existingReservation.extra_equipment_codes || '');
      setMemo(existingReservation.memo || '');
      
      const attendees: {name: string, student_id: string}[] = [];
      let model = 0, hair = 0, assistant = 0;
      
      if (existingReservation.team_members) {
        const parts = existingReservation.team_members.split(',').map((p: string) => p.trim());
        parts.forEach((p: string) => {
          if (p.includes('외부 모델')) model = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else if (p.includes('외부 헤어메이크업')) hair = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else if (p.includes('외부 어시스턴트')) assistant = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else {
            const match = p.match(/(.+)\((.+)\)/);
            if (match) attendees.push({ name: match[1].trim(), student_id: match[2].trim() });
          }
        });
      }
      setSelectedAttendees(attendees);
      setExtModel(model);
      setExtHair(hair);
      setExtAssistant(assistant);
    } else {
      setCameraModel('');
      setExtraEquip('');
      setMemo('');
      setSelectedAttendees([]);
      setExtModel(0);
      setExtHair(0);
      setExtAssistant(0);
    }
  }, [existingReservation]);

  const fetchSchedules = async (userGrade: string, userClass: string) => {
    try {
      const { data, error } = await supabase.from('studio_schedules').select('*').order('usage_start_time', { ascending: true });
      if (!error && data && data.length > 0) {
        const activeSchedules = data.filter(s => {
          const isValidTime = new Date(s.usage_end_time || Date.now()) > new Date();
          const safeAllowedGrade = String(s.allowed_grade || '');
          const safeAllowedClass = String(s.allowed_class || '');
          const isGradeAllowed = !s.allowed_grade || safeAllowedGrade === '전체' || safeAllowedGrade.includes(userGrade);
          const isClassAllowed = !s.allowed_class || safeAllowedClass === '전체' || safeAllowedClass.includes(userClass);
          return isValidTime && isGradeAllowed && isClassAllowed;
        });
        setSchedules(activeSchedules);
      } else {
        setSchedules([]);
        setSelectedSchedule(null);
      }
    } catch (err) {
      console.error(err);
      setSchedules([]);
    }
  };

  const fetchBookedSlots = async (scheduleId: number) => {
    if (!scheduleId) return;
    try {
      const { data } = await supabase.from('studio_reservations').select('id, studio_room, status').eq('schedule_id', scheduleId).neq('status', '거절됨');
      setBookedReservations(data || []);
    } catch (err) {
      console.error(err);
      setBookedReservations([]);
    }
  };

  useEffect(() => {
    if (selectedSchedule?.id) fetchBookedSlots(selectedSchedule.id);
    else setBookedReservations([]);
  }, [selectedSchedule]);

  const fetchMyReservations = async (studentId: string) => {
    try {
      const { data, error } = await supabase
        .from('studio_reservations')
        .select(`
          *,
          studio_schedules (
            schedule_name,
            usage_start_time,
            usage_end_time
          )
        `)
        .eq('student_id', studentId)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setMyReservations(data || []);
    } catch (err) {
      console.error('예약 내역 조회 실패:', err);
      setMyReservations([]);
    }
  };

  const fetchMyPenalties = async (studentId: string) => {
    try {
      const { data } = await supabase.from('penalties').select('*').eq('student_id', studentId).order('created_at', { ascending: false });
      setPenaltiesList(data || []);
    } catch (err) {
      setPenaltiesList([]);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      const query = searchUserQuery.trim();
      if (query.length < 2) {
        setSearchResults([]);
        return;
      }
      const { data, error } = await supabase.from('users').select('name, student_id, grade, class_name').or(`name.ilike.%${query}%,student_id.ilike.%${query}%`);
      if (!error && data) {
        const filteredResults = data.filter(u => u.class_name && u.class_name.trim() !== '' && u.student_id !== userInfo?.rawStudentId && !selectedAttendees.some(a => a.student_id === u.student_id));
        setSearchResults(filteredResults);
      }
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchUserQuery, userInfo, selectedAttendees]);

  const handleAddAttendee = (user: any) => {
    setSelectedAttendees(prev => [...prev, { name: user.name, student_id: user.student_id }]);
    setSearchUserQuery('');
    setSearchResults([]);
  };

  const removeAttendee = (studentId: string) => {
    setSelectedAttendees(prev => prev.filter(a => a.student_id !== studentId));
  };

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
        
        const gradeNum = String(userData.grade || '');
        const classStr = userData.class_name || '';

        setUserInfo({
          prefix: userData.class_name ? `[${gradeNum}학년/${userData.class_name}반] ` : `[${gradeNum}] `,
          name: userData.name || '사용자',
          studentId: ` (${userData.student_id || ''})`,
          rawStudentId: userData.student_id || '',
          role: userData.role || '학생',
          grade: gradeNum,
          className: classStr,
          penaltyEndDate: userData.penalty_end_date
        });

        setSession(currentSession);
        fetchSchedules(gradeNum, classStr);
        if (userData.student_id) {
          fetchMyReservations(userData.student_id);
          fetchMyPenalties(userData.student_id);
        }
      } else {
        setSession(null);
        setUserInfo(null);
      }
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => { validateSession(session); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { validateSession(session); });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!selectedSchedule?.id || !userInfo?.rawStudentId) return;
    const channel = supabase.channel('realtime_studio_reservations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, () => {
        fetchBookedSlots(selectedSchedule.id);
        fetchMyReservations(userInfo.rawStudentId);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedSchedule, userInfo]);

  const handleReservationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule || !selectedRoom) return;

    if (!cameraModel.trim()) {
      alert('카메라 기종은 필수 입력 사항입니다.');
      return;
    }

    if (existingReservation && existingReservation.modified) {
      alert('이미 1회 수정을 완료하여 더 이상 수정할 수 없습니다.');
      return;
    }

    const isSlotBooked = bookedReservations.some(b => b.studio_room === selectedRoom && (!existingReservation || b.id !== existingReservation.id));
    if (isSlotBooked && !existingReservation) {
      alert('예약 불가능한 호실입니다.');
      return;
    }

    setIsSubmitting(true);

    const membersArray = selectedAttendees.map(a => `${a.name}(${a.student_id})`);
    if (extModel > 0) membersArray.push(`외부 모델 ${extModel}명`);
    if (extHair > 0) membersArray.push(`외부 헤어메이크업 ${extHair}명`);
    if (extAssistant > 0) membersArray.push(`외부 어시스턴트 ${extAssistant}명`);
    
    const finalTeamMembersString = membersArray.join(', ');

    const payload = {
      schedule_id: selectedSchedule.id,
      student_id: userInfo?.rawStudentId,
      team_members: finalTeamMembersString,
      studio_room: selectedRoom,
      camera: cameraModel.trim(),
      extra_equipment_codes: extraEquip.trim(),
      memo: memo.trim(),
      status: '대기중'
    };

    let error;
    if (existingReservation) {
      const { error: updateError } = await supabase
        .from('studio_reservations')
        .update({ ...payload, modified: true, created_at: new Date().toISOString() })
        .eq('id', existingReservation.id);
      error = updateError;
    } else {
      const { error: insertError } = await supabase
        .from('studio_reservations')
        .insert([payload]);
      error = insertError;
    }

    setIsSubmitting(false);

    if (error) {
      alert('요청 처리 중 오류가 발생했습니다. 다시 시도해주세요.');
      console.error(error);
    } else {
      alert(existingReservation ? '예약이 성공적으로 수정되었습니다.' : '예약이 성공적으로 신청되었습니다.');
      setSearchUserQuery('');
      setSearchResults([]);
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

  const sortedSchedules = useMemo(() => {
    return [...schedules].sort((a, b) => {
      const currentTime = now.getTime();
      const aApplyStart = new Date(a.apply_start_time).getTime();
      const aApplyEnd = new Date(a.apply_end_time).getTime();
      const aUsageStart = new Date(a.usage_start_time).getTime();
      const bApplyStart = new Date(b.apply_start_time).getTime();
      const bApplyEnd = new Date(b.apply_end_time).getTime();
      const bUsageStart = new Date(b.usage_start_time).getTime();
      
      const getStatusRank = (start: number, end: number) => {
        if (currentTime > end) return 3;
        if (currentTime >= start && currentTime <= end) return 1;
        return 2;
      };
      
      const aRank = getStatusRank(aApplyStart, aApplyEnd);
      const bRank = getStatusRank(bApplyStart, bApplyEnd);
      if (aRank !== bRank) return aRank - bRank;
      if (aRank === 3) return aUsageStart - bUsageStart;
      return aApplyStart - bApplyStart;
    });
  }, [schedules, now]);

  let isBookingOpen = false;
  let buttonText = "예약 대기중";
  let restrictionReason = "";
  let restrictionIcon = "🚫";

  if (selectedSchedule && userInfo) {
    const applyStart = new Date(selectedSchedule.apply_start_time || Date.now()).getTime();
    const applyEnd = new Date(selectedSchedule.apply_end_time || Date.now()).getTime();
    const currentTime = now.getTime();

    let hasPenalty = false;
    if (userInfo.penaltyEndDate && !selectedSchedule.ignore_penalty) {
      if (new Date(userInfo.penaltyEndDate) > now) hasPenalty = true;
    }

    if (currentTime > applyEnd) {
      restrictionReason = "예약 기간이 마감된 스케줄입니다.";
      restrictionIcon = "🔒";
    } else if (hasPenalty) {
      restrictionReason = `패널티로 인해 ${new Date(userInfo.penaltyEndDate!).toLocaleDateString()}까지 예약이 제한됩니다.`;
    } else if (currentTime < applyStart) {
      const diff = Math.floor((applyStart - currentTime) / 1000);
      const h = String(Math.floor(diff / 3600)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const s = String(diff % 60).padStart(2, '0');
      buttonText = `오픈까지 ${h}시간 ${m}분 ${s}초 남았습니다`;
      isBookingOpen = false;
    } else {
      isBookingOpen = true;
      buttonText = "예약 신청하기";
    }
  }

  if (isBookingOpen && existingReservation) {
    if (existingReservation.modified) {
      buttonText = "수정 완료됨 (더 이상 수정 불가)";
      isBookingOpen = false;
    } else {
      buttonText = "예약 수정하기 (1회 한정)";
    }
  }

  const hasRecentPenalty = penaltiesList.some(p => {
    const penaltyDate = new Date(p.created_at).getTime();
    return (now.getTime() - penaltyDate) <= 7 * 24 * 60 * 60 * 1000;
  });

  const getReservationStatus = (rental: any, scheduleObj: any) => {
    const usageEnd = scheduleObj?.usage_end_time ? new Date(scheduleObj.usage_end_time).getTime() : 0;
    const isPast = usageEnd > 0 && now.getTime() > usageEnd;
    
    let statusText = rental.status || '대기중';
    if (statusText === '대기중') statusText = '예약 신청';
    if (statusText === '승인됨') statusText = '예약 승인';
    
    if (isPast && (statusText === '예약 승인')) {
      return { text: '사용 완료', colorClass: 'bg-purple-500/10 text-purple-400 border-purple-500/20' };
    }
    if (statusText === '예약 신청') return { text: statusText, colorClass: 'bg-blue-500/10 text-blue-400 border-blue-500/20' };
    if (statusText === '예약 승인') return { text: statusText, colorClass: 'bg-green-500/10 text-green-400 border-green-500/20' };
    if (statusText === '거절됨') return { text: statusText, colorClass: 'bg-red-500/10 text-red-400 border-red-500/20' };
    
    return { text: statusText, colorClass: 'bg-zinc-800 text-gray-400 border-gray-700' };
  };

  const renderReservationCard = (rental: any) => {
    const safeRoom = rental.studio_room || '호실 없음';
    const scheduleObj = rental.studio_schedules ? (Array.isArray(rental.studio_schedules) ? rental.studio_schedules[0] : rental.studio_schedules) : null;
    const scheduleName = scheduleObj?.schedule_name || '알 수 없는 스케줄';
    
    const usageStart = scheduleObj?.usage_start_time ? formatDateTimeClean(scheduleObj.usage_start_time) : '';
    const usageEnd = scheduleObj?.usage_end_time ? formatDateTimeClean(scheduleObj.usage_end_time) : '';
    const statusInfo = getReservationStatus(rental, scheduleObj);

    return (
      <div key={rental.id} className="p-4 md:p-5 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-3 hover:border-[#44474A] transition shadow-md">
        <div className="flex justify-between items-start border-b border-[#333538]/50 pb-3">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 text-[10px] bg-[#282A2C] border border-[#333538] rounded-md text-blue-400 font-bold shrink-0">{safeRoom}</span>
              <h4 className="text-sm md:text-base font-bold text-gray-100 truncate pr-2 leading-tight">{scheduleName}</h4>
            </div>
            <p className="text-xs text-gray-400 font-sans tracking-tight bg-[#1E1F22] w-fit px-2 py-1 rounded border border-[#333538]">
              {usageStart && usageEnd ? `${usageStart} ~ ${usageEnd}` : '시간 정보 없음'}
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className={`px-2.5 py-1 text-[11px] font-bold rounded-md border ${statusInfo.colorClass}`}>
              {statusInfo.text}
            </span>
          </div>
        </div>
        
        <div className="flex flex-col gap-2 text-[12px] text-gray-300 bg-[#1E1F22]/50 p-3 rounded-lg border border-[#333538]/30">
          <p className="flex items-start break-keep"><span className="text-gray-500 w-[85px] shrink-0 font-medium">👑 예약 대표자</span> <span className="font-bold text-gray-200">{userInfo?.name}({rental.student_id})</span></p>
          <p className="flex items-start break-keep"><span className="text-gray-500 w-[85px] shrink-0 font-medium">👥 추가인원</span> <span className="leading-snug text-gray-200">{rental.team_members || '없음'}</span></p>
          <p className="flex items-start break-keep"><span className="text-gray-500 w-[85px] shrink-0 font-medium">📷 카메라 기종</span> <span className="text-gray-200 font-semibold">{rental.camera || '미기입'}</span></p>
          <p className="flex items-start break-keep"><span className="text-gray-500 w-[85px] shrink-0 font-medium">📦 추가기자재</span> <span className="leading-snug text-gray-200">{rental.extra_equipment_codes || '없음'}</span></p>
          <p className="flex items-start break-keep"><span className="text-gray-500 w-[85px] shrink-0 font-medium">📝 추가사항</span> <span className="leading-snug text-gray-200">{rental.memo || '없음'}</span></p>
        </div>
      </div>
    );
  };

  const totalPages = Math.max(1, Math.ceil(myReservations.length / 10));
  const paginatedRes = myReservations.slice((resPage - 1) * 10, resPage * 10);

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
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-horizontal-scroll::-webkit-scrollbar { height: 8px; }
        .custom-horizontal-scroll::-webkit-scrollbar-track { background: #1E1F22; border-radius: 9999px; }
        .custom-horizontal-scroll::-webkit-scrollbar-thumb { background: #4A4D51; border-radius: 9999px; }
        .custom-horizontal-scroll::-webkit-scrollbar-thumb:hover { background: #5A5D62; }
      `}} />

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

      {showAllResModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 w-full max-w-2xl shadow-2xl relative max-h-[90vh] flex flex-col">
            <button onClick={() => setShowAllResModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-[#131314] rounded-full border border-[#333538]">✕</button>
            <h3 className="text-lg md:text-xl font-bold text-gray-100 mb-2 flex items-center gap-2">📁 전체 스튜디오 예약 내역</h3>
            <p className="text-xs text-gray-400 mb-4">지금까지 신청한 모든 스튜디오 예약 및 사용 내역입니다.</p>
            
            <div className="overflow-y-auto pr-2 space-y-4 flex-1 custom-scrollbar">
              {myReservations.length === 0 ? (
                <div className="py-12 text-center text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl"><p>신청 내역이 없습니다.</p></div>
              ) : (
                paginatedRes.map(renderReservationCard)
              )}
            </div>

            {myReservations.length > 0 && (
              <div className="flex justify-between items-center mt-5 pt-4 border-t border-[#333538]">
                <button 
                  onClick={() => setResPage(p => Math.max(1, p - 1))} 
                  disabled={resPage === 1}
                  className="px-4 py-2 bg-[#282A2C] border border-[#333538] text-gray-300 rounded-lg text-sm font-medium hover:bg-[#333538] disabled:opacity-50 disabled:cursor-not-allowed transition"
                >이전</button>
                <span className="text-sm font-bold text-gray-400 bg-[#131314] px-4 py-1.5 rounded-