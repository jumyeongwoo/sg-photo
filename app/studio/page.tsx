"use client";

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

// 깔끔한 일시 표시 포맷팅 헬퍼 함수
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

  const [customAlert, setCustomAlert] = useState<{
    show: boolean;
    message: string;
    type: 'alert' | 'confirm';
    onConfirm?: () => void;
  }>({ show: false, message: '', type: 'alert' });

  const [selectedReservationDetail, setSelectedReservationDetail] = useState<any>(null);

  const [selectedSchedule, setSelectedSchedule] = useState<any>(null);
  const [selectedRoom, setSelectedRoom] = useState('');
  
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  
  const [selectedAttendees, setSelectedAttendees] = useState<{
    name: string, 
    student_id: string, 
    grade?: string, 
    class_name?: string, 
    penalty_end_date?: string
  }[]>([]);
  
  const [extModel, setExtModel] = useState(0);
  const [extHair, setExtHair] = useState(0);
  const [extAssistant, setExtAssistant] = useState(0);

  const [cameraModel, setCameraModel] = useState('');
  const [extraEquip, setExtraEquip] = useState('');
  const [memo, setMemo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [now, setNow] = useState(new Date());
  const [userInfo, setUserInfo] = useState<any>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (showPenaltyModal || showAllResModal || customAlert.show || selectedReservationDetail) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [showPenaltyModal, showAllResModal, customAlert.show, selectedReservationDetail]);

  const existingReservation = useMemo(() => {
    if (!selectedSchedule || !myReservations || !myReservations.length) return null;
    return myReservations.find(r => r.schedule_id === selectedSchedule.id && r.status !== '거절됨') || null;
  }, [selectedSchedule, myReservations]);

  const isOwnerOfExisting = existingReservation?.student_id === userInfo?.rawStudentId;

  const isAllBooked = useMemo(() => {
    if (availableRooms.length === 0) return false;
    return availableRooms.every(room => bookedReservations.some(b => b.studio_room === room));
  }, [availableRooms, bookedReservations]);

  // 스케줄 변경 시 초기화 및 데이터 페칭
  useEffect(() => {
    if (selectedSchedule?.id) {
      setBookedReservations([]); 
      setSelectedRoom('');
      fetchBookedSlots(selectedSchedule.id);
    } else {
      setBookedReservations([]);
      setSelectedRoom('');
    }
  }, [selectedSchedule]);

  // 가용한 방 목록 세팅
  useEffect(() => {
    if (selectedSchedule && selectedSchedule.studio_room) {
      const rooms = String(selectedSchedule.studio_room).split(',').map(r => r.trim()).filter(r => r.length > 0);
      setAvailableRooms(rooms);
    } else {
      setAvailableRooms([]);
    }
  }, [selectedSchedule]);

  // 호실 자동 배정 및 실시간 중복 알림
  useEffect(() => {
    if (!selectedSchedule || availableRooms.length === 0) return;
    
    if (existingReservation) {
      setSelectedRoom(existingReservation.studio_room || '');
      return;
    }
    
    if (isAllBooked) return;

    const isMyRoomBooked = bookedReservations.some(b => b.studio_room === selectedRoom);
    
    if (!selectedRoom || isMyRoomBooked) {
      const available = availableRooms.find(r => !bookedReservations.some(br => br.studio_room === r));
      
      if (available) {
        setSelectedRoom(available);
        if (selectedRoom !== '') {
          setCustomAlert({
            show: true,
            message: '선택하신 호실이 방금 다른 사용자에 의해 예약되었습니다.\n남은 호실로 자동 변경됩니다.',
            type: 'alert'
          });
        }
      }
    }
  }, [bookedReservations, availableRooms, selectedSchedule, existingReservation, isAllBooked, selectedRoom]);

  // 폼 입력값 불러오기 로직
  useEffect(() => {
    if (existingReservation) {
      setSelectedRoom(existingReservation.studio_room || '');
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

      const enrichAttendees = async () => {
        if (attendees.length > 0) {
          const studentIds = attendees.map(a => a.student_id);
          const { data } = await supabase.from('users').select('name, student_id, grade, class_name, penalty_end_date').in('student_id', studentIds);
          if (data) {
            const enriched = attendees.map(a => {
              const user = data.find(u => u.student_id === a.student_id);
              if (user) return { ...a, grade: String(user.grade), class_name: user.class_name, penalty_end_date: user.penalty_end_date };
              return a;
            });
            setSelectedAttendees(enriched);
            return;
          }
        }
        setSelectedAttendees(attendees);
      };
      
      enrichAttendees();
      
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
      const { data } = await supabase.from('studio_reservations').select('id, studio_room, status, student_id, team_members').eq('schedule_id', scheduleId).neq('status', '거절됨');
      setBookedReservations(data || []);
    } catch (err) {
      console.error(err);
      setBookedReservations([]);
    }
  };

  const fetchMyReservations = async (studentId: string) => {
    try {
      const { data: resData, error: resError } = await supabase
        .from('studio_reservations')
        .select('*')
        .or(`student_id.eq.${studentId},team_members.ilike.%${studentId}%`)
        .order('created_at', { ascending: false });
      
      if (resError) throw resError;
      
      if (!resData || resData.length === 0) {
        setMyReservations([]);
        return;
      }

      const scheduleIds = [...new Set(resData.map(r => r.schedule_id))];
      const { data: schedData, error: schedError } = await supabase
        .from('studio_schedules')
        .select('*')
        .in('id', scheduleIds);
        
      if (schedError) throw schedError;

      const mergedData = resData.map(r => {
        const scheduleObj = schedData?.find(s => s.id === r.schedule_id);
        return { ...r, studio_schedules: scheduleObj || null };
      });

      setMyReservations(mergedData);
    } catch (err) {
      console.error('예약 내역 로드 오류 실패:', err);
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
      const { data, error } = await supabase.from('users').select('name, student_id, grade, class_name, penalty_end_date').or(`name.ilike.%${query}%,student_id.ilike.%${query}%`);
      if (!error && data) {
        const filteredResults = data.filter(u => 
          u.class_name && 
          u.class_name.trim() !== '' && 
          u.student_id !== userInfo?.rawStudentId &&
          !selectedAttendees.some(a => a.student_id === u.student_id)
        );
        setSearchResults(filteredResults);
      }
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchUserQuery, userInfo, selectedAttendees]);

  const handleAddAttendee = (user: any) => {
    setSelectedAttendees(prev => [...prev, user]);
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
          setCustomAlert({ show: true, message: '시스템에 등록되지 않은 이메일입니다.\n관리자에게 문의해주세요.', type: 'alert' });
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

  // 🔥 [신규] 스케줄 목록 전체 실시간 감지 (Real-time)
  useEffect(() => {
    if (!userInfo) return;
    
    const schedulesChannel = supabase.channel('realtime_studio_schedules')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, () => {
        fetchSchedules(userInfo.grade, userInfo.className);
      })
      .subscribe();

    return () => { 
      supabase.removeChannel(schedulesChannel); 
    };
  }, [userInfo]);

  // 🔥 [신규] 스케줄 데이터가 변경되면, 현재 선택된 스케줄 상태와 폼을 즉시 동기화
  useEffect(() => {
    setSelectedSchedule((prev: any) => {
      if (!prev) return prev;
      const updated = schedules.find(s => s.id === prev.id);
      if (!updated) return null; // 만약 관리자가 스케줄을 삭제했다면 선택 해제
      if (JSON.stringify(updated) !== JSON.stringify(prev)) return updated;
      return prev;
    });
  }, [schedules]);

  // 예약 호실 실시간 동기화
  useEffect(() => {
    if (!selectedSchedule?.id || !userInfo?.rawStudentId) return;
    
    fetchBookedSlots(selectedSchedule.id);

    const channel = supabase.channel('realtime_studio_reservations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, () => {
        fetchBookedSlots(selectedSchedule.id);
        fetchMyReservations(userInfo.rawStudentId);
      })
      .subscribe();

    return () => { 
      supabase.removeChannel(channel); 
    };
  }, [selectedSchedule, userInfo]);

  const handleReservationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule || !selectedRoom) return;

    if (!cameraModel.trim()) {
      setCustomAlert({ show: true, message: '카메라 기종은 필수 입력 사항입니다.', type: 'alert' });
      return;
    }

    if (existingReservation && existingReservation.modified) {
      setCustomAlert({ show: true, message: '이미 1회 수정을 완료하여 더 이상 수정할 수 없습니다.', type: 'alert' });
      return;
    }

    const { data: currentScheduleReservations } = await supabase
      .from('studio_reservations')
      .select('id, student_id, team_members')
      .eq('schedule_id', selectedSchedule.id)
      .neq('status', '거절됨');

    if (currentScheduleReservations) {
      const otherReservations = currentScheduleReservations.filter(r => r.id !== existingReservation?.id);

      const isUserAlreadyBooked = otherReservations.some(r => 
        r.student_id === userInfo?.rawStudentId || 
        (r.team_members && r.team_members.includes(userInfo?.rawStudentId))
      );

      if (isUserAlreadyBooked) {
        setCustomAlert({
          show: true,
          message: '본인이 이미 이 스케줄의 다른 예약에 포함되어 있습니다.\n페이지를 새로고침합니다.',
          type: 'alert',
          onConfirm: () => window.location.reload()
        });
        return;
      }

      const overlappingAttendees = selectedAttendees.filter(attendee => 
        otherReservations.some(r => 
          r.student_id === attendee.student_id || 
          (r.team_members && r.team_members.includes(attendee.student_id))
        )
      );

      if (overlappingAttendees.length > 0) {
        const overlappingNames = overlappingAttendees.map(a => a.name).join(', ');
        setCustomAlert({
          show: true,
          message: `다음 인원은 이미 이 스케줄에 예약되어 있어 명단에서 자동으로 제외됩니다:\n${overlappingNames}`,
          type: 'alert',
          onConfirm: () => {
            setSelectedAttendees(prev => prev.filter(a => !overlappingAttendees.some(o => o.student_id === a.student_id)));
          }
        });
        return;
      }
    }

    const isSlotBooked = bookedReservations.some(b => b.studio_room === selectedRoom && (!existingReservation || b.id !== existingReservation.id));
    if (isSlotBooked && !existingReservation) {
      setCustomAlert({ 
        show: true, 
        message: '이미 예약된 호실입니다.\n남은 호실로 자동 변경됩니다.', 
        type: 'alert',
        onConfirm: () => { fetchBookedSlots(selectedSchedule.id); } 
      });
      return;
    }

    const confirmMessage = existingReservation ? '예약을 수정하시겠습니까?' : '예약을 신청하시겠습니까?';
    setCustomAlert({
      show: true,
      message: confirmMessage,
      type: 'confirm',
      onConfirm: executeReservationSubmit
    });
  };

  const executeReservationSubmit = async () => {
    setIsSubmitting(true);

    if (!existingReservation) {
      const { data: collisionCheck } = await supabase
        .from('studio_reservations')
        .select('id')
        .eq('schedule_id', selectedSchedule.id)
        .eq('studio_room', selectedRoom)
        .neq('status', '거절됨');

      if (collisionCheck && collisionCheck.length > 0) {
        setCustomAlert({
          show: true,
          message: '방금 다른 사용자가 해당 호실을 예약했습니다.\n남은 호실로 자동 변경됩니다.',
          type: 'alert',
          onConfirm: () => { fetchBookedSlots(selectedSchedule.id); }
        });
        setIsSubmitting(false);
        return;
      }
    }

    const membersArray = selectedAttendees.map(a => `${a.name}(${a.student_id})`);
    if (extModel > 0) membersArray.push(`외부 모델 ${extModel}명`);
    if (extHair > 0) membersArray.push(`외부 헤어메이크업 ${extHair}명`);
    if (extAssistant > 0) membersArray.push(`외부 어시스턴트 ${extAssistant}명`);
    const finalTeamMembersString = membersArray.join(', ');

    let error;

    if (existingReservation) {
      const { error: updateError } = await supabase
        .from('studio_reservations')
        .update({ 
          team_members: finalTeamMembersString,
          camera: cameraModel.trim(),
          extra_equipment_codes: extraEquip.trim(),
          memo: memo.trim(),
          modified: true
        })
        .eq('id', existingReservation.id);
      error = updateError;
    } else {
      const payload = {
        schedule_id: selectedSchedule.id,
        student_id: userInfo?.rawStudentId,
        team_members: finalTeamMembersString,
        studio_room: selectedRoom,
        camera: cameraModel.trim(),
        extra_equipment_codes: extraEquip.trim(),
        memo: memo.trim(),
        status: '대기중',
        modified: false
      };
      
      const { error: insertError } = await supabase.from('studio_reservations').insert([payload]);
      
      if (insertError) {
        if (insertError.code === '23505') {
          setCustomAlert({
            show: true,
            message: '방금 전 0.1초 차이로 다른 사용자가 해당 호실을 먼저 예약했습니다!\n남은 호실로 자동 변경됩니다.',
            type: 'alert',
            onConfirm: () => { fetchBookedSlots(selectedSchedule.id); }
          });
          setIsSubmitting(false);
          return;
        }
        error = insertError;
      }
    }

    setIsSubmitting(false);

    if (error) {
      setCustomAlert({ show: true, message: '요청 처리 중 오류가 발생했습니다. 다시 시도해주세요.', type: 'alert' });
      console.error(error);
    } else {
      setCustomAlert({ show: true, message: existingReservation ? '예약이 성공적으로 수정되었습니다.' : '예약이 성공적으로 신청되었습니다.', type: 'alert' });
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

  let isFormLocked = false;
  let isSubmitDisabled = false;
  let buttonText = "예약 대기중";
  let restrictionReason = "";
  let restrictionIcon = "🚫";

  const isUserSuspended = userInfo?.penaltyEndDate && new Date(userInfo.penaltyEndDate) > now;
  let restrictedDateString = '';
  if (isUserSuspended) {
    restrictedDateString = new Date(userInfo.penaltyEndDate).toLocaleDateString('ko-KR', {
      year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
    });
  }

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
      isFormLocked = true;
      isSubmitDisabled = true;
      buttonText = "예약 마감됨";
    } else if (hasPenalty) {
      restrictionReason = `패널티로 인해 ${new Date(userInfo.penaltyEndDate!).toLocaleDateString()}까지 예약이 제한됩니다.`;
      restrictionIcon = "🚨";
      isFormLocked = true;
      isSubmitDisabled = true;
      buttonText = "예약 불가 (패널티)";
    } else if (isAllBooked && !existingReservation) {
      restrictionReason = "예약 가능한 호실이 없습니다.";
      restrictionIcon = "🛑";
      isFormLocked = true;
      isSubmitDisabled = true;
      buttonText = "예약 가능한 호실 없음";
    } else {
      if (existingReservation) {
        if (!isOwnerOfExisting) {
          isFormLocked = true;
          isSubmitDisabled = true;
          buttonText = "추가 인원으로 포함된 예약입니다 (수정 불가)";
        } else if (existingReservation.modified) {
          isFormLocked = true;
          isSubmitDisabled = true;
          buttonText = "수정 완료됨 (더 이상 수정 불가)";
        } else {
          isFormLocked = false;
          isSubmitDisabled = false;
          buttonText = "예약 수정하기 (1회 한정)";
        }
      } else {
        if (currentTime < applyStart) {
          isFormLocked = false;
          isSubmitDisabled = true;
          
          const diff = Math.floor((applyStart - currentTime) / 1000);
          const days = Math.floor(diff / (3600 * 24));
          const hours = Math.floor((diff % (3600 * 24)) / 3600);
          
          const hStr = String(hours).padStart(2, '0');
          const mStr = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
          const sStr = String(diff % 60).padStart(2, '0');
          
          if (days > 0) {
            buttonText = `오픈까지 ${days}일 ${hStr}시간 ${mStr}분 ${sStr}초 남았습니다`;
          } else {
            buttonText = `오픈까지 ${hStr}시간 ${mStr}분 ${sStr}초 남았습니다`;
          }
        } else {
          isFormLocked = false;
          isSubmitDisabled = false;
          buttonText = "예약 신청하기";
        }
      }
    }
  } else {
    isFormLocked = true;
    isSubmitDisabled = true;
  }

  const hasRecentPenalty = penaltiesList.some(p => {
    const penaltyDate = new Date(p.created_at).getTime();
    return (now.getTime() - penaltyDate) <= 7 * 24 * 60 * 60 * 1000;
  });

  const getReservationStatus = (rental: any, scheduleObj: any) => {
    const usageEnd = scheduleObj?.usage_end_time ? new Date(scheduleObj.usage_end_time).getTime() : 0;
    const isPast = usageEnd > 0 && now.getTime() > usageEnd;
    let statusText = rental.status || '대기중';
    if (statusText === '대기중') statusText = '예약 승인 대기';
    if (statusText === '승인됨') statusText = '예약 승인';
    if (statusText === '거절됨') statusText = '예약 거절';
    if (isPast && (statusText === '예약 승인')) return { text: '사용 완료', colorClass: 'bg-purple-500/10 text-purple-400 border-purple-500/20' };
    if (statusText === '예약 승인 대기') return { text: statusText, colorClass: 'bg-blue-500/10 text-blue-400 border-blue-500/20' };
    if (statusText === '예약 승인') return { text: statusText, colorClass: 'bg-green-500/10 text-green-400 border-green-500/20' };
    if (statusText === '예약 거절') return { text: statusText, colorClass: 'bg-red-500/10 text-red-400 border-red-500/20' };
    return { text: statusText, colorClass: 'bg-zinc-800 text-gray-400 border-gray-700' };
  };

  const renderReservationCard = (rental: any) => {
    const safeRoom = rental.studio_room || '호실 없음';
    const scheduleObj = rental.studio_schedules ? (Array.isArray(rental.studio_schedules) ? rental.studio_schedules[0] : rental.studio_schedules) : null;
    const scheduleName = scheduleObj?.schedule_name || '알 수 없는 스케줄';
    const usageStart = scheduleObj?.usage_start_time ? formatDateTimeClean(scheduleObj.usage_start_time) : '';
    const usageEnd = scheduleObj?.usage_end_time ? formatDateTimeClean(scheduleObj.usage_end_time) : '';
    const statusInfo = getReservationStatus(rental, scheduleObj);
    const isOwner = rental.student_id === userInfo?.rawStudentId;

    return (
      <button 
        key={rental.id} 
        onClick={() => setSelectedReservationDetail(rental)}
        className="w-full text-left p-4 md:p-5 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-3 hover:border-[#44474A] transition shadow-md outline-none"
      >
        <div className="flex justify-between items-start border-b border-[#333538]/50 pb-3 w-full">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-1 text-xs bg-[#282A2C] border border-[#333538] rounded-md text-blue-400 font-extrabold shrink-0">{safeRoom}</span>
              <h4 className="text-base md:text-lg font-extrabold text-gray-100 truncate pr-2 leading-tight">{scheduleName}</h4>
            </div>
            <p className="text-xs text-gray-400 font-sans tracking-tight bg-[#1E1F22] w-fit px-2 py-1 rounded border border-[#333538]">
              {usageStart && usageEnd ? `${usageStart} ~ ${usageEnd}` : '시간 정보 없음'}
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className={`px-3 py-1.5 text-xs md:text-sm font-bold rounded-lg border ${statusInfo.colorClass}`}>
              {statusInfo.text} {isOwner ? '' : '(추가 인원)'}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-2 text-[12px] text-gray-300 bg-[#1E1F22]/50 p-3 rounded-lg border border-[#333538]/30 w-full">
          <p className="flex items-start break-keep"><span className="text-gray-500 w-[85px] shrink-0 font-medium">👑 예약 대표자</span> <span className="font-bold text-gray-200 min-w-0 break-words flex-1">{isOwner ? `${userInfo?.name}(${rental.student_id})` : `학번: ${rental.student_id}`}</span></p>
          <p className="flex items-start break-keep"><span className="text-gray-500 w-[85px] shrink-0 font-medium">👥 추가 인원</span> <span className="leading-snug text-gray-200 min-w-0 break-words flex-1">{rental.team_members || '없음'}</span></p>
        </div>
      </button>
    );
  };

  const totalPages = Math.max(1, Math.ceil(myReservations.length / 5));
  const paginatedRes = myReservations.slice((resPage - 1) * 5, resPage * 5);

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative bg-[#131314]" style={{ backgroundImage: "url('/background_login.png')", backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
        <div className="absolute inset-0 bg-[#131314]/80 backdrop-blur-sm"></div>
        
        {customAlert.show && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center animate-in fade-in zoom-in-95 duration-200">
              <div className="w-12 h-12 bg-[#282A2C] border border-[#333538] rounded-full flex items-center justify-center mb-4 text-xl">💡</div>
              <p className="text-base text-gray-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => {
                    if (customAlert.onConfirm) customAlert.onConfirm();
                    setCustomAlert({ ...customAlert, show: false });
                  }}
                  className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
                >
                  확인
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="relative z-10 bg-[#1E1F22] border border-[#333538] p-6 md:p-8 rounded-2xl text-center w-full max-w-lg shadow-2xl">
          <img src="/logo_photo.png" alt="로고" className="h-10 md:h-12 w-auto mx-auto mb-8 opacity-90" />
          <h1 className="text-xl md:text-2xl font-bold text-gray-100 mb-8">신구대학교 사진영상콘텐츠과</h1>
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

        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #1E1F22; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #4A4D51; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #5A5D62; }
      `}}/>

      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 bg-[#282A2C] border border-[#333538] rounded-full flex items-center justify-center mb-4 text-xl">
              {customAlert.type === 'confirm' ? '❓' : '💡'}
            </div>
            <p className="text-base text-gray-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <div className="flex gap-3 w-full">
              {customAlert.type === 'confirm' && (
                <button 
                  onClick={() => setCustomAlert({ ...customAlert, show: false })}
                  className="flex-1 py-3 rounded-xl bg-[#131314] hover:bg-[#282A2C] border border-[#333538] text-gray-400 font-bold transition"
                >
                  아니요
                </button>
              )}
              <button 
                onClick={() => {
                  if (customAlert.onConfirm) {
                    customAlert.onConfirm();
                  }
                  setCustomAlert({ ...customAlert, show: false });
                }}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
              >
                {customAlert.type === 'confirm' ? '예' : '확인'}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedReservationDetail && (() => {
        const rental = selectedReservationDetail;
        const safeRoom = rental.studio_room || '호실 없음';
        const scheduleObj = rental.studio_schedules ? (Array.isArray(rental.studio_schedules) ? rental.studio_schedules[0] : rental.studio_schedules) : null;
        const scheduleName = scheduleObj?.schedule_name || '알 수 없는 스케줄';
        const usageStart = scheduleObj?.usage_start_time ? formatDateTimeClean(scheduleObj.usage_start_time) : '';
        const usageEnd = scheduleObj?.usage_end_time ? formatDateTimeClean(scheduleObj.usage_end_time) : '';
        const statusInfo = getReservationStatus(rental, scheduleObj);
        const isOwner = rental.student_id === userInfo?.rawStudentId;

        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedReservationDetail(null)}>
            <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-3xl shadow-2xl relative flex flex-col text-left max-h-[90vh]" onClick={e => e.stopPropagation()}>
              <button onClick={() => setSelectedReservationDetail(null)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-[#131314] rounded-full border border-[#333538]">✕</button>
              <h3 className="text-lg md:text-xl font-bold text-gray-100 flex items-center gap-2 border-b border-[#333538] pb-4 mb-5 pr-8">
                <span className="text-2xl">📄</span> 예약 상세 정보
              </h3>
              
              <div className="overflow-y-auto custom-scrollbar pr-2 space-y-6 flex-1">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="px-3 py-1.5 text-xs bg-[#282A2C] border border-[#333538] rounded-md text-blue-400 font-extrabold shrink-0">{safeRoom}</span>
                    <h4 className="text-xl md:text-2xl font-extrabold text-gray-100 leading-tight break-keep">{scheduleName}</h4>
                  </div>
                  <p className="text-xs md:text-sm text-gray-400 font-sans tracking-tight bg-[#131314] w-fit px-3 py-1.5 rounded border border-[#333538]">
                    {usageStart && usageEnd ? `${usageStart} ~ ${usageEnd}` : '시간 정보 없음'}
                  </p>
                </div>

                <div className="flex items-center justify-between bg-[#131314] p-4 md:p-5 rounded-xl border border-[#333538]">
                  <span className="text-sm text-gray-400 font-medium">예약 상태</span>
                  <span className={`px-4 py-2 text-sm md:text-base font-bold rounded-lg border ${statusInfo.colorClass}`}>
                    {statusInfo.text} {isOwner ? '' : '(추가 인원)'}
                  </span>
                </div>

                <div className="flex flex-col gap-5 text-sm md:text-base text-gray-300 bg-[#131314] p-5 md:p-6 rounded-xl border border-[#333538]">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 border-b border-[#333538]/50 pb-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">👑 예약 대표자</span>
                    <span className="font-bold text-gray-200 break-words min-w-0 flex-1">{isOwner ? `${userInfo?.name}(${rental.student_id})` : `학번: ${rental.student_id}`}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 border-b border-[#333538]/50 pb-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">👥 추가 인원</span>
                    <span className="leading-snug text-gray-200 break-words min-w-0 flex-1">{rental.team_members || '없음'}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 border-b border-[#333538]/50 pb-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">📷 카메라 기종</span>
                    <span className="text-gray-200 font-semibold break-words min-w-0 flex-1">{rental.camera || '미기입'}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 border-b border-[#333538]/50 pb-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">📦 추가 기자재</span>
                    <span className="leading-snug text-gray-200 break-words min-w-0 flex-1">{rental.extra_equipment_codes || '없음'}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">📝 추가사항</span>
                    <span className="leading-snug text-gray-200 break-words min-w-0 flex-1">{rental.memo || '없음'}</span>
                  </div>
                </div>
              </div>

              <button onClick={() => setSelectedReservationDetail(null)} className="w-full py-4 mt-6 bg-[#282A2C] hover:bg-[#333538] text-gray-200 font-bold rounded-xl transition border border-[#333538]">
                닫기
              </button>
            </div>
          </div>
        );
      })()}

      {showPenaltyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <button onClick={() => setShowPenaltyModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h3 className="text-lg font-bold text-gray-100 mb-1 flex items-center gap-2">⚠️ 패널티 상세 내역</h3>
            <p className="text-xs text-gray-400 mb-4">패널티는 매 학기 초기화됩니다.</p>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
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
            <p className="text-xs text-gray-400 mb-4">지금까지 참여한 모든 스튜디오 예약 및 사용 내역입니다.</p>
            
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
                <span className="text-sm font-bold text-gray-400 bg-[#131314] px-4 py-1.5 rounded-lg border border-[#333538]">{resPage} / {totalPages}</span>
                <button 
                  onClick={() => setResPage(p => Math.min(totalPages, p + 1))} 
                  disabled={resPage === totalPages}
                  className="px-4 py-2 bg-[#282A2C] border border-[#333538] text-gray-300 rounded-lg text-sm font-medium hover:bg-[#333538] disabled:opacity-50 disabled:cursor-not-allowed transition"
                >다음</button>
              </div>
            )}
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
<nav className="grid grid-cols-2 md:flex md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0">
  <Link href="/" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition border border-transparent hover:border-[#333538] break-keep">
    📊 대시보드
  </Link>
  <Link href="/studio" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] transition shadow-sm break-keep">
    🏢 스튜디오 예약
  </Link>
  <Link href="/rental" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition border border-transparent hover:border-[#333538] break-keep">
    📝 외부 반출 예약
  </Link>
  <Link href="/equipments" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition border border-transparent hover:border-[#333538] break-keep">
    📦 기자재 목록
  </Link>
</nav>
        </div>
        
        <div className="bg-[#131314] border border-[#333538] rounded-xl p-5 mt-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-gray-300 font-bold">패널티 현황</span>
            <span className="text-sm text-gray-400 font-medium">누적 {penaltiesList.length}회</span>
          </div>
          {isUserSuspended && (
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

        <div className="w-full max-w-7xl flex flex-col gap-6 md:gap-8 min-w-0">
          
          <section>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm md:text-base font-bold text-gray-100 flex items-center gap-2">
                <span className="text-lg">📢</span> 오픈된 예약 스케줄 목록
              </h3>
            </div>
            <div className="flex overflow-x-auto gap-4 pb-4 w-full custom-horizontal-scroll">
              {sortedSchedules.length === 0 ? (
                <div className="p-8 bg-[#1E1F22] border border-[#333538] rounded-2xl text-sm text-gray-500 w-full text-center">진행 중이거나 예정된 예약 스케줄이 없습니다.</div>
              ) : (
                sortedSchedules.map(schedule => {
                  const isActive = selectedSchedule?.id === schedule.id;
                  
                  const applyStart = new Date(schedule.apply_start_time).getTime();
                  const applyEnd = new Date(schedule.apply_end_time).getTime();
                  const currentTime = now.getTime();
                  
                  let progressStatus = "예약 진행 예정";
                  let bgClass = "bg-[#1E1B17]";
                  let borderClass = "border-amber-500/30 hover:border-amber-500/60 opacity-90";
                  let badgeClass = "bg-amber-500/20 text-amber-400 border-amber-500/40";
                  
                  if (currentTime > applyEnd) {
                    progressStatus = "예약 마감됨";
                    bgClass = "bg-[#131314]";
                    borderClass = "border-[#333538] hover:border-[#4A4D51] opacity-60";
                    badgeClass = "bg-zinc-800 text-gray-400 border-zinc-700";
                  } else if (currentTime >= applyStart && currentTime <= applyEnd) {
                    progressStatus = "예약 진행 중";
                    bgClass = "bg-[#17201A]";
                    borderClass = "border-green-500/30 hover:border-green-500/60 opacity-95";
                    badgeClass = "bg-green-500/20 text-green-400 border-green-500/40";
                  }

                  if (isActive) {
                    borderClass = "border-blue-500 ring-2 ring-blue-500/50 shadow-[0_0_20px_rgba(59,130,246,0.2)] opacity-100";
                  }

                  const cardCombinedClass = `${bgClass} ${borderClass}`;

                  const applyStartStr = formatDateTimeClean(schedule.apply_start_time);
                  const applyEndStr = formatDateTimeClean(schedule.apply_end_time);
                  const usageStartStr = formatDateTimeClean(schedule.usage_start_time);
                  const usageEndStr = formatDateTimeClean(schedule.usage_end_time);

                  return (
                    <button 
                      key={schedule.id}
                      onClick={() => setSelectedSchedule(schedule)}
                      className={`shrink-0 w-[340px] min-w-[340px] p-6 rounded-2xl border flex flex-col text-left transition duration-200 outline-none ${cardCombinedClass}`}
                    >
                      <div className="flex gap-2 mb-4">
                        {isActive && (
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-md border bg-blue-500/20 text-blue-400 border-blue-500/40">
                            선택됨
                          </span>
                        )}
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${badgeClass}`}>
                          {progressStatus}
                        </span>
                        {schedule.ignore_penalty && <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-400 border border-purple-500/30">패널티 무시</span>}
                      </div>

                      <h4 className="text-base md:text-lg font-extrabold text-gray-100 mb-3 break-keep leading-tight">{schedule.schedule_name || '이름 없음'}</h4>
                      
                      <div className={`space-y-1.5 w-full p-3 rounded-xl border ${currentTime > applyEnd ? 'bg-[#131314] border-[#333538]/50' : 'bg-[#131314]/60 border-[#333538]/30'}`}>
                        <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2 text-xs md:text-sm text-gray-300">
                          <span className="shrink-0 text-gray-500 font-medium">⏳ 예약 :</span>
                          <span className="text-gray-200 font-sans tracking-tight break-keep leading-relaxed">{applyStartStr} ~ {applyEndStr}</span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2 text-xs md:text-sm text-gray-300">
                          <span className="shrink-0 text-blue-400/80 font-medium">📷 사용 :</span>
                          <span className="text-blue-400 font-sans tracking-tight font-semibold break-keep leading-relaxed">{usageStartStr} ~ {usageEndStr}</span>
                        </div>
                      </div>

                      <div className="flex gap-2 mt-4 pt-3 border-t border-[#333538]/40 w-full">
                        <span className="text-xs px-2.5 py-1 rounded bg-[#131314] border border-[#333538] text-gray-400 font-medium">대상 학년: {schedule.allowed_grade || '전체'}</span>
                        <span className="text-xs px-2.5 py-1 rounded bg-[#131314] border border-[#333538] text-gray-400 font-medium">대상 분반: {schedule.allowed_class || '전체'}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col relative overflow-hidden">
            {!selectedSchedule && !restrictionReason && (
              <div className="absolute inset-0 z-20 bg-[#1E1F22]/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm font-medium text-gray-300 break-keep leading-relaxed">
                  상단 오픈된 예약 스케줄 목록에서 신청할 스케줄을 선택해주세요.
                </p>
              </div>
            )}
            {restrictionReason && (
              <div className="absolute inset-0 z-20 bg-[#1E1F22]/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                <span className="text-4xl mb-3">{restrictionIcon}</span>
                <p className="text-base font-bold text-red-400 mb-2">예약 불가</p>
                <p className="text-sm text-red-400/80 break-keep">{restrictionReason}</p>
              </div>
            )}
            
            <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-4 flex items-center gap-2">
              <span className="text-lg">📊</span> 선택된 스케줄 예약 현황
            </h3>
            
            {availableRooms.length === 0 ? (
               <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[#333538] rounded-xl">
                <span className="text-4xl mb-2 opacity-50">⚠️</span>
                <p className="text-sm text-gray-500 break-keep">스케줄에 등록된 호실 정보가 없습니다.</p>
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3 flex-1">
                {availableRooms.map(room => {
                  const isMyRoom = existingReservation && existingReservation.studio_room === room;
                  const isBooked = bookedReservations.some(b => (b.studio_room || '') === room && (!existingReservation || b.id !== existingReservation.id));
                  const isSelected = selectedRoom === room;
                  
                  let boxClass = "bg-green-500/5 border-green-500/20 hover:bg-green-500/10 cursor-pointer";
                  let titleClass = "text-gray-200";
                  let badgeClass = "bg-green-500/10 text-green-400";
                  let badgeText = "예약가능";

                  if (isMyRoom) {
                    boxClass = "bg-blue-500/10 border-blue-500 ring-2 ring-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.2)] cursor-not-allowed";
                    titleClass = "text-blue-400 font-extrabold";
                    badgeClass = "bg-blue-500/20 text-blue-400";
                    badgeText = isOwnerOfExisting ? "내 예약" : "추가 인원";
                  } else if (isBooked) {
                    boxClass = "bg-red-500/5 border-red-500/20 opacity-60 hover:opacity-80 cursor-not-allowed";
                    titleClass = "text-gray-500";
                    badgeClass = "bg-red-500/10 text-red-400";
                    badgeText = "마감됨";
                  } else if (restrictionReason !== '') {
                    boxClass = "bg-[#131314] border-[#333538] cursor-not-allowed opacity-50";
                    titleClass = "text-gray-500";
                    badgeClass = "bg-zinc-800 text-gray-500";
                    badgeText = "예약불가";
                  } else if (!!existingReservation) {
                    boxClass = "bg-[#131314] border-[#333538] cursor-not-allowed opacity-50";
                    titleClass = "text-gray-500";
                    badgeClass = "bg-zinc-800 text-gray-500";
                    badgeText = "변경불가";
                  } else if (isSelected) {
                    boxClass = "bg-yellow-500/10 border-blue-500 ring-2 ring-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.15)] cursor-pointer";
                  }
                  
                  return (
                    <button
                      key={room}
                      type="button"
                      disabled={restrictionReason !== '' || !!existingReservation || isBooked}
                      onClick={() => setSelectedRoom(room)}
                      className={`py-5 px-3 rounded-xl border flex flex-col justify-center items-center text-center transition outline-none ${boxClass}`}
                    >
                      <h4 className={`text-sm font-extrabold mb-2.5 ${titleClass}`}>
                        {room}
                      </h4>
                      <span className={`px-3 py-1.5 text-xs font-bold rounded-md ${badgeClass}`}>
                        {badgeText}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col relative overflow-hidden">
              {!selectedSchedule && !restrictionReason && (
                <div className="absolute inset-0 z-20 bg-[#1E1F22]/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center"></div>
              )}
              {restrictionReason && (
                <div className="absolute inset-0 z-20 bg-[#1E1F22]/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center"></div>
              )}

              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-6 flex items-center gap-2">
                <span className="text-lg">📝</span> 스튜디오 예약 신청
              </h3>

              <form onSubmit={handleReservationSubmit} className="space-y-4 flex-1 relative z-0">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">신청 스케줄</label>
                  <input 
                    type="text"
                    readOnly
                    disabled
                    value={selectedSchedule?.schedule_name || '스케줄을 선택해주세요'}
                    className="w-full bg-[#131314]/50 border border-[#333538] text-sm text-gray-400 rounded-xl px-4 py-3 font-bold cursor-not-allowed select-none focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">
                    신청 호실 <span className="text-red-400 font-bold">(필수 선택)</span> {existingReservation ? '(변경 불가)' : ''}
                  </label>
                  <select 
                    required
                    value={selectedRoom}
                    onChange={(e) => setSelectedRoom(e.target.value)}
                    disabled={isFormLocked || !!existingReservation}
                    className={`w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none transition appearance-none ${(isFormLocked || !!existingReservation) ? 'opacity-50 cursor-not-allowed' : 'focus:border-[#55585B]'}`}
                  >
                    {availableRooms.length === 0 ? (
                      <option value="">스케줄에 등록된 호실이 없습니다</option>
                    ) : (
                      availableRooms.map(room => <option key={room} value={room}>{room}</option>)
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">대표자</label>
                  <input 
                    type="text"
                    readOnly
                    disabled
                    value={existingReservation && !isOwnerOfExisting ? `학번: ${existingReservation.student_id}` : userInfo ? `${userInfo.name}(${userInfo.rawStudentId})` : '로드 중...'}
                    className="w-full bg-[#131314]/50 border border-[#333538] text-sm text-gray-500 rounded-xl px-4 py-3 font-medium cursor-not-allowed select-none focus:outline-none"
                  />
                </div>

                <div className="relative">
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">추가 인원 (선택사항 - 이름 또는 학번 검색)</label>
                  <input 
                    type="text"
                    value={searchUserQuery}
                    onChange={(e) => setSearchUserQuery(e.target.value)}
                    disabled={isFormLocked}
                    placeholder="조원의 이름 또는 학번을 2글자 이상 입력하세요"
                    className={`w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none transition placeholder:text-gray-600 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'focus:border-[#55585B]'}`}
                  />
                  
                  {searchResults.length > 0 && !isFormLocked && (
                    <ul className="absolute z-20 w-full mt-1.5 bg-[#1E1F22] border border-[#333538] rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto custom-scrollbar">
                      {searchResults.map(user => {
                        const isSuspended = user.penalty_end_date && new Date(user.penalty_end_date) > now;
                        
                        const isAlreadyBooked = bookedReservations.some(b => {
                          if (b.student_id === user.student_id) return true;
                          if (b.team_members && b.team_members.includes(user.student_id)) return true;
                          return false;
                        });

                        const isSelectable = !(isSuspended && !selectedSchedule?.ignore_penalty) && !isAlreadyBooked;

                        return (
                          <li 
                            key={user.student_id}
                            onClick={() => { if (isSelectable) handleAddAttendee(user); }}
                            className={`px-4 py-3 border-b border-[#333538]/50 last:border-0 flex justify-between items-center transition ${isSelectable ? 'hover:bg-[#282A2C] cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-gray-100">{user.name} <span className="font-normal text-gray-400 text-xs ml-1">({user.student_id})</span></span>
                              {isSuspended && (
                                <span className="text-[10px] bg-red-500/10 text-red-400 px-2 py-0.5 rounded border border-red-500/20 font-bold whitespace-nowrap">대여 정지</span>
                              )}
                              {isAlreadyBooked && (
                                <span className="text-[10px] bg-orange-500/10 text-orange-400 px-2 py-0.5 rounded border border-orange-500/20 font-bold whitespace-nowrap">예약 중복</span>
                              )}
                            </div>
                            <span className="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20">{user.grade}학년/{user.class_name}반</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  
                  {selectedAttendees.length > 0 && (
                    <div className="mt-2.5 bg-[#131314] border border-[#333538] rounded-xl p-3 space-y-2">
                      <span className="text-[10px] text-gray-500 font-bold block mb-1">등록된 추가 인원 목록</span>
                      {selectedAttendees.map((attendee, index) => {
                        const isSuspended = attendee.penalty_end_date && new Date(attendee.penalty_end_date) > now;
                        return (
                          <div key={attendee.student_id} className="flex justify-between items-center text-xs text-gray-300 font-medium bg-[#1E1F22] p-2.5 rounded-lg border border-[#333538]">
                            <div className="flex items-center gap-2">
                              <span>{index + 1}. <span className="font-bold text-gray-100">{attendee.name}</span>({attendee.student_id})</span>
                              {isSuspended && (
                                <span className="text-[10px] bg-red-500/10 text-red-400 px-1.5 py-0.5 rounded border border-red-500/20 font-bold whitespace-nowrap">대여 정지</span>
                              )}
                              {attendee.grade && attendee.class_name && (
                                <span className="text-[10px] bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded border border-blue-500/20 whitespace-nowrap">{attendee.grade}학년/{attendee.class_name}반</span>
                              )}
                            </div>
                            <button 
                              type="button" 
                              disabled={isFormLocked}
                              onClick={() => removeAttendee(attendee.student_id)}
                              className={`text-red-400 font-bold px-1 transition shrink-0 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'hover:text-red-300'}`}
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-[#131314] border border-[#333538] rounded-xl p-3.5 space-y-3">
                  <span className="text-[11px] font-bold text-gray-400 block border-b border-[#333538] pb-1.5">외부 인원 (선택사항)</span>
                  
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-300 font-medium">외부 모델</span>
                    <div className="flex items-center gap-3">
                      <button type="button" disabled={isFormLocked} onClick={() => setExtModel(p => Math.max(0, p - 1))} className={`w-7 h-7 rounded bg-[#282A2C] border border-[#333538] font-bold flex items-center justify-center transition text-gray-300 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#333538]'}`}>-</button>
                      <span className={`font-bold w-8 text-center text-sm ${isFormLocked ? 'text-gray-500' : 'text-gray-200'}`}>{extModel}명</span>
                      <button type="button" disabled={isFormLocked} onClick={() => setExtModel(p => p + 1)} className={`w-7 h-7 rounded bg-[#282A2C] border border-[#333538] font-bold flex items-center justify-center transition text-gray-300 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#333538]'}`}>+</button>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-300 font-medium">외부 헤어/메이크업</span>
                    <div className="flex items-center gap-3">
                      <button type="button" disabled={isFormLocked} onClick={() => setExtHair(p => Math.max(0, p - 1))} className={`w-7 h-7 rounded bg-[#282A2C] border border-[#333538] font-bold flex items-center justify-center transition text-gray-300 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#333538]'}`}>-</button>
                      <span className={`font-bold w-8 text-center text-sm ${isFormLocked ? 'text-gray-500' : 'text-gray-200'}`}>{extHair}명</span>
                      <button type="button" disabled={isFormLocked} onClick={() => setExtHair(p => p + 1)} className={`w-7 h-7 rounded bg-[#282A2C] border border-[#333538] font-bold flex items-center justify-center transition text-gray-300 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#333538]'}`}>+</button>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-300 font-medium">외부 어시스턴트</span>
                    <div className="flex items-center gap-3">
                      <button type="button" disabled={isFormLocked} onClick={() => setExtAssistant(p => Math.max(0, p - 1))} className={`w-7 h-7 rounded bg-[#282A2C] border border-[#333538] font-bold flex items-center justify-center transition text-gray-300 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#333538]'}`}>-</button>
                      <span className={`font-bold w-8 text-center text-sm ${isFormLocked ? 'text-gray-500' : 'text-gray-200'}`}>{extAssistant}명</span>
                      <button type="button" disabled={isFormLocked} onClick={() => setExtAssistant(p => p + 1)} className={`w-7 h-7 rounded bg-[#282A2C] border border-[#333538] font-bold flex items-center justify-center transition text-gray-300 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#333538]'}`}>+</button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">카메라 기종 <span className="text-red-400 font-bold">(필수 작성)</span></label>
                  <input 
                    type="text"
                    required
                    disabled={isFormLocked}
                    value={cameraModel}
                    onChange={(e) => setCameraModel(e.target.value)}
                    placeholder="사용할 카메라 기종을 명확히 입력하세요"
                    className={`w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none transition placeholder:text-gray-600 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'focus:border-[#55585B]'}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">추가 대여 기자재 (선택사항)</label>
                  <input 
                    type="text"
                    disabled={isFormLocked}
                    value={extraEquip}
                    onChange={(e) => setExtraEquip(e.target.value)}
                    placeholder="예: Manfrotto 삼각대 1개, 화이트 폼보드 1개"
                    className={`w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none transition placeholder:text-gray-600 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'focus:border-[#55585B]'}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">추가 사항 (선택사항)</label>
                  <input 
                    type="text"
                    disabled={isFormLocked}
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    placeholder="특이사항이나 비고 내용을 입력하세요"
                    className={`w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 focus:outline-none transition placeholder:text-gray-600 ${isFormLocked ? 'opacity-50 cursor-not-allowed' : 'focus:border-[#55585B]'}`}
                  />
                </div>

                <button 
                  type="submit" 
                  disabled={isSubmitDisabled || isSubmitting || availableRooms.length === 0}
                  className={`w-full font-bold text-sm py-3.5 rounded-xl transition mt-4 ${
                    !isSubmitDisabled && availableRooms.length > 0
                      ? (existingReservation ? 'bg-green-600 hover:bg-green-700 text-white shadow-lg shadow-green-900/20' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-900/20')
                      : 'bg-[#282A2C] text-gray-500 cursor-not-allowed border border-[#333538]'
                  }`}
                >
                  {isSubmitting ? '처리 중...' : buttonText}
                </button>
              </form>
            </section>

            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
                <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                  <span className="text-lg">📁</span> 나의 스튜디오 예약 내역 <span className="text-xs text-gray-500 ml-1 font-normal hidden sm:inline">(최근 4건)</span>
                </h3>
                {myReservations.length > 0 && (
                  <button 
                    onClick={() => setShowAllResModal(true)} 
                    className="text-xs font-medium text-gray-400 hover:text-gray-200 transition underline underline-offset-4 shrink-0"
                  >
                    전체 예약 내역 확인
                  </button>
                )}
              </div>
              
              <div className="space-y-4 flex-1 overflow-y-auto pr-1 custom-scrollbar">
                {myReservations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-gray-500 text-sm py-12 border border-dashed border-[#333538] rounded-xl h-full">
                    <span className="text-4xl mb-3 opacity-50">🏢</span>
                    <p>신청한 스튜디오 예약 내역이 없습니다.</p>
                  </div>
                ) : (
                  myReservations.slice(0, 4).map(renderReservationCard)
                )}
              </div>
            </section>

          </div>
        </div>
      </main>
    </div>
  );
}