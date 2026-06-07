"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean, getRoleBadge } from '@/lib/utils';
import { useStudentAuth } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import { Settings, Megaphone, Camera, Hourglass, BarChart2, PenSquare, FileText, FolderOpen } from 'lucide-react';

export default function StudioReservation() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);
  
  const [myReservations, setMyReservations] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [bookedReservations, setBookedReservations] = useState<any[]>([]);
  const [availableRooms, setAvailableRooms] = useState<string[]>([]);
  
  const [showAllResModal, setShowAllResModal] = useState(false);
  const [resPage, setResPage] = useState(1);
  const [selectedReservationDetail, setSelectedReservationDetail] = useState<any>(null);

  const [selectedSchedule, setSelectedSchedule] = useState<any>(null);
  const [selectedRoom, setSelectedRoom] = useState('');
  
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedAttendees, setSelectedAttendees] = useState<any[]>([]);
  
  const [extModel, setExtModel] = useState(0);
  const [extHair, setExtHair] = useState(0);
  const [extAssistant, setExtAssistant] = useState(0);

  const [cameraModel, setCameraModel] = useState('');
  const [extraEquip, setExtraEquip] = useState('');
  const [memo, setMemo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (showAllResModal || customAlert.show || selectedReservationDetail) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [showAllResModal, customAlert.show, selectedReservationDetail]);

  const existingReservation = useMemo(() => {
    if (!selectedSchedule || !myReservations.length) return null;
    return myReservations.find(r => r.schedule_id === selectedSchedule.id && r.status !== '거절됨') || null;
  }, [selectedSchedule, myReservations]);

  const isOwnerOfExisting = existingReservation?.student_id === userInfo?.rawStudentId;

  const isAllBooked = useMemo(() => {
    if (availableRooms.length === 0) return false;
    return availableRooms.every(room => bookedReservations.some(b => b.studio_room === room));
  }, [availableRooms, bookedReservations]);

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

  useEffect(() => {
    if (selectedSchedule?.studio_room) {
      setAvailableRooms(String(selectedSchedule.studio_room).split(',').map(r => r.trim()).filter(r => r.length > 0));
    } else {
      setAvailableRooms([]);
    }
  }, [selectedSchedule]);

  useEffect(() => {
    if (!selectedSchedule || availableRooms.length === 0) return;
    if (existingReservation) { setSelectedRoom(existingReservation.studio_room || ''); return; }
    if (isAllBooked) return;
    if (isSubmitting) return;

    const isMyNewlyBookedRoom = bookedReservations.some(b => 
      b.studio_room === selectedRoom && 
      (b.student_id === userInfo?.rawStudentId || (b.team_members && b.team_members.includes(userInfo?.rawStudentId)))
    );
    
    if (isMyNewlyBookedRoom) return; 

    if (!selectedRoom || bookedReservations.some(b => b.studio_room === selectedRoom)) {
      const available = availableRooms.find(r => !bookedReservations.some(br => br.studio_room === r));
      if (available) {
        const previousRoom = selectedRoom;
        setSelectedRoom(available);
        if (previousRoom !== '') {
          setCustomAlert({ show: true, message: '다른 사용자에 의해 예약되어 남은 호실로 자동 변경됩니다.', type: 'alert' });
        }
      }
    }
  }, [bookedReservations, availableRooms, selectedSchedule, existingReservation, isAllBooked, selectedRoom, isSubmitting, userInfo]);

  useEffect(() => {
    if (existingReservation) {
      setSelectedRoom(existingReservation.studio_room || '');
      setCameraModel(existingReservation.camera || '');
      setExtraEquip(existingReservation.extra_equipment_codes || '');
      setMemo(existingReservation.memo || '');
      
      const attendees: any[] = [];
      let model = 0, hair = 0, assistant = 0;
      
      if (existingReservation.team_members) {
        existingReservation.team_members.split(',').map((p:string) => p.trim()).forEach((p:string) => {
          if (p.includes('외부 모델')) model = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else if (p.includes('외부 헤어메이크업')) hair = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else if (p.includes('외부 어시스턴트')) assistant = parseInt(p.replace(/[^0-9]/g, '')) || 0;
          else {
            const match = p.match(/(.+)\((.+)\)/);
            if (match) attendees.push({ name: match[1].trim(), student_id: match[2].trim() });
          }
        });
      }

      supabase.from('users').select('name, student_id, grade, class_name, penalty_end_date').in('student_id', attendees.map(a => a.student_id)).then(({data}) => {
        if(data) setSelectedAttendees(attendees.map(a => { const u = data.find(user => user.student_id === a.student_id); return u ? { ...a, grade: String(u.grade), class_name: u.class_name, penalty_end_date: u.penalty_end_date } : a; }));
        else setSelectedAttendees(attendees);
      });
      setExtModel(model); setExtHair(hair); setExtAssistant(assistant);
    } else {
      setCameraModel(''); setExtraEquip(''); setMemo(''); setSelectedAttendees([]); setExtModel(0); setExtHair(0); setExtAssistant(0);
    }
  }, [existingReservation]);

  const fetchSchedules = async (userGrade: string, userClass: string) => {
    const { data } = await supabase.from('studio_schedules').select('*').order('usage_start_time', { ascending: true });
    if (data) {
      setSchedules(data.filter(s => {
        const isValidTime = new Date(s.usage_end_time || Date.now()) > new Date();
        const safeAllowedGrade = String(s.allowed_grade || '');
        const safeAllowedClass = String(s.allowed_class || '');
        return isValidTime && (!s.allowed_grade || safeAllowedGrade === '전체' || safeAllowedGrade.includes(userGrade)) && (!s.allowed_class || safeAllowedClass === '전체' || safeAllowedClass.includes(userClass));
      }));
    }
  };

  const fetchBookedSlots = async (scheduleId: number) => {
    if (!scheduleId) return;
    const { data } = await supabase.from('studio_reservations').select('id, studio_room, status, student_id, team_members').eq('schedule_id', scheduleId).neq('status', '거절됨');
    setBookedReservations(data || []);
  };

  const fetchMyReservations = async (studentId: string) => {
    const { data: resData } = await supabase.from('studio_reservations').select('*').or(`student_id.eq.${studentId},team_members.ilike.%${studentId}%`).order('created_at', { ascending: false });
    if (!resData || resData.length === 0) { setMyReservations([]); return; }
    const { data: schedData } = await supabase.from('studio_schedules').select('*').in('id', [...new Set(resData.map(r => r.schedule_id))]);
    setMyReservations(resData.map(r => ({ ...r, studio_schedules: schedData?.find(s => s.id === r.schedule_id) || null })));
  };

  const handleAddAttendee = (user: any) => {
    setSelectedAttendees(prev => [...prev, user]);
    setSearchUserQuery('');
    setSearchResults([]);
  };

  const removeAttendee = (studentId: string) => {
    setSelectedAttendees(prev => prev.filter(a => a.student_id !== studentId));
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      const query = searchUserQuery.trim();
      if (query.length < 2) { setSearchResults([]); return; }
      const { data } = await supabase.from('users').select('name, student_id, grade, class_name, penalty_end_date').or(`name.ilike.%${query}%,student_id.ilike.%${query}%`);
      if (data) setSearchResults(data.filter(u => u.class_name && u.student_id !== userInfo?.rawStudentId && !selectedAttendees.some(a => a.student_id === u.student_id)));
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchUserQuery, userInfo, selectedAttendees]);

  useEffect(() => {
    if(userInfo) {
      fetchSchedules(userInfo.grade, userInfo.className);
      fetchMyReservations(userInfo.rawStudentId);
      
      const schedulesChannel = supabase.channel('realtime_studio_schedules').on('postgres_changes', { event: '*', schema: 'public', table: 'studio_schedules' }, () => fetchSchedules(userInfo.grade, userInfo.className)).subscribe();
      const resChannel = supabase.channel('realtime_studio_reservations').on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, () => {
        if(selectedSchedule?.id) fetchBookedSlots(selectedSchedule.id);
        fetchMyReservations(userInfo.rawStudentId);
      }).subscribe();

      return () => { supabase.removeChannel(schedulesChannel); supabase.removeChannel(resChannel); };
    }
  }, [userInfo, selectedSchedule]);

  useEffect(() => {
    setSelectedSchedule((prev: any) => {
      if (!prev) return prev;
      const updated = schedules.find(s => s.id === prev.id);
      return JSON.stringify(updated) !== JSON.stringify(prev) ? updated : prev;
    });
  }, [schedules]);

  const handleReservationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule || !selectedRoom) return;
    if (!cameraModel.trim()) { setCustomAlert({ show: true, message: '카메라 기종은 필수입니다.', type: 'alert' }); return; }
    if (existingReservation?.modified) { setCustomAlert({ show: true, message: '이미 수정이 완료되어 더 이상 수정할 수 없습니다.', type: 'alert' }); return; }

    const { data: currentScheduleReservations } = await supabase.from('studio_reservations').select('id, student_id, team_members').eq('schedule_id', selectedSchedule.id).neq('status', '거절됨');
    if (currentScheduleReservations) {
      const otherReservations = currentScheduleReservations.filter(r => r.id !== existingReservation?.id);
      if (otherReservations.some(r => r.student_id === userInfo?.rawStudentId || (r.team_members && r.team_members.includes(userInfo?.rawStudentId)))) {
        setCustomAlert({ show: true, message: '본인이 이미 이 스케줄에 포함되어 있습니다. 새로고침합니다.', type: 'alert', onConfirm: () => window.location.reload() });
        return;
      }
      const overlapping = selectedAttendees.filter(a => otherReservations.some(r => r.student_id === a.student_id || (r.team_members && r.team_members.includes(a.student_id))));
      if (overlapping.length > 0) {
        setCustomAlert({ show: true, message: `이미 이 스케줄에 예약된 조원이 있습니다:\n${overlapping.map(a=>a.name).join(', ')}`, type: 'alert', onConfirm: () => setSelectedAttendees(prev => prev.filter(a => !overlapping.some(o => o.student_id === a.student_id))) });
        return;
      }
    }

    if (bookedReservations.some(b => b.studio_room === selectedRoom && (!existingReservation || b.id !== existingReservation.id))) {
      setCustomAlert({ show: true, message: '이미 예약된 호실입니다. 남은 호실로 변경됩니다.', type: 'alert', onConfirm: () => fetchBookedSlots(selectedSchedule.id) });
      return;
    }
    setCustomAlert({ show: true, message: existingReservation ? '예약을 수정하시겠습니까?' : '예약을 신청하시겠습니까?', type: 'confirm', onConfirm: executeReservationSubmit });
  };

const executeReservationSubmit = async () => {
    setIsSubmitting(true);
    if (!existingReservation) {
      const { data: collisionCheck } = await supabase.from('studio_reservations').select('id').eq('schedule_id', selectedSchedule.id).eq('studio_room', selectedRoom).neq('status', '거절됨');
      if (collisionCheck && collisionCheck.length > 0) {
        setCustomAlert({ show: true, message: '방금 다른 사용자가 예약했습니다. 호실이 변경됩니다.', type: 'alert', onConfirm: () => fetchBookedSlots(selectedSchedule.id) });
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
      const { error: updateError } = await supabase.from('studio_reservations').update({ team_members: finalTeamMembersString, camera: cameraModel.trim(), extra_equipment_codes: extraEquip.trim(), memo: memo.trim(), modified: true }).eq('id', existingReservation.id);
      error = updateError;
    } else {
      const { error: insertError } = await supabase.from('studio_reservations').insert([{ schedule_id: selectedSchedule.id, student_id: userInfo?.rawStudentId, team_members: finalTeamMembersString, studio_room: selectedRoom, camera: cameraModel.trim(), extra_equipment_codes: extraEquip.trim(), memo: memo.trim(), status: '대기중', modified: false }]);
      if (insertError?.code === '23505') {
        setCustomAlert({ show: true, message: '0.1초 차이로 호실이 마감되었습니다! 호실이 자동 변경됩니다.', type: 'alert', onConfirm: () => fetchBookedSlots(selectedSchedule.id) });
        setIsSubmitting(false); return;
      }
      error = insertError;
    }

    setIsSubmitting(false);
    if (error) {
      setCustomAlert({ show: true, message: '처리 중 오류가 발생했습니다.', type: 'alert' });
    } else {
      setCustomAlert({ show: true, message: existingReservation ? '예약이 수정되었습니다.' : '신청되었습니다.', type: 'alert' });
      
      // 🔥 푸시 알림 발송 로직 (신규 예약 시에만)
      if (!existingReservation) {
        try {
          // 1. 학생 본인 및 조원들에게 발송
          const targetIds = [userInfo?.rawStudentId]; 
          selectedAttendees.forEach(a => targetIds.push(a.student_id)); 

          await fetch('/api/send-notification', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: "🏢 스튜디오 예약 신청 완료",
              body: `[${selectedSchedule.schedule_name}/${selectedRoom}]이 예약 신청되었습니다.\n신청 대표자: ${userInfo?.name}(${userInfo?.rawStudentId})`,
              targetStudentIds: targetIds
            })
          });

          // 2. 🔥 관리자(조교, 근로학생)들에게 추가 발송
          const { data: adminUsers } = await supabase
            .from('users')
            .select('student_id')
            .in('role', ['조교', '근로', '근로학생']); // 관리자 권한 필터링

          if (adminUsers && adminUsers.length > 0) {
            const adminIds = adminUsers.map(admin => admin.student_id);
            await fetch('/api/send-notification', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: "🔔 신규 스튜디오 예약 대기",
                body: `${userInfo?.name}(${userInfo?.rawStudentId}) 학생이 [${selectedSchedule.schedule_name}/${selectedRoom}] 예약을 신청했습니다. 관리자 페이지에서 승인해주세요.`,
                targetStudentIds: adminIds
              })
            });
          }
        } catch (err) {
          console.error("푸시 알림 발송 실패:", err);
        }
      }

      setSearchUserQuery(''); setSearchResults([]); fetchBookedSlots(selectedSchedule.id); fetchMyReservations(userInfo.rawStudentId);
    }
  };

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

  const sortedSchedules = useMemo(() => {
    return [...schedules].sort((a, b) => {
      const currentTime = now.getTime(), aStart = new Date(a.apply_start_time).getTime(), aEnd = new Date(a.apply_end_time).getTime(), bStart = new Date(b.apply_start_time).getTime(), bEnd = new Date(b.apply_end_time).getTime();
      const getRank = (start: number, end: number) => currentTime > end ? 3 : currentTime >= start ? 1 : 2;
      const aRank = getRank(aStart, aEnd), bRank = getRank(bStart, bEnd);
      if (aRank !== bRank) return aRank - bRank;
      if (aRank === 3) return new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime();
      return aStart - bStart;
    });
  }, [schedules, now]);

  let isFormLocked = false, isSubmitDisabled = false, buttonText = "예약 대기중", restrictionReason = "", restrictionIcon = "🚫";
  if (selectedSchedule && userInfo) {
    const applyStart = new Date(selectedSchedule.apply_start_time).getTime(), applyEnd = new Date(selectedSchedule.apply_end_time).getTime(), currentTime = now.getTime();
    if (currentTime > applyEnd) { restrictionReason = "마감된 스케줄입니다."; restrictionIcon = "🔒"; isFormLocked = true; isSubmitDisabled = true; buttonText = "마감됨"; } 
    else if (userInfo.penaltyEndDate && new Date(userInfo.penaltyEndDate) > now && !selectedSchedule.ignore_penalty) {
      restrictionReason = `패널티로 인해 ${new Date(userInfo.penaltyEndDate).toLocaleDateString()}까지 제한됩니다.`; restrictionIcon = "🚨"; isFormLocked = true; isSubmitDisabled = true; buttonText = "예약 불가";
    } 
    else if (isAllBooked && !existingReservation) { restrictionReason = "가능한 호실이 없습니다."; restrictionIcon = "🛑"; isFormLocked = true; isSubmitDisabled = true; buttonText = "호실 없음"; } 
    else {
      if (existingReservation) {
        if (!isOwnerOfExisting) { isFormLocked = true; isSubmitDisabled = true; buttonText = "추가 인원 예약 (수정 불가)"; } 
        else if (existingReservation.modified) { isFormLocked = true; isSubmitDisabled = true; buttonText = "수정 완료 (수정 불가)"; } 
        else { isFormLocked = false; isSubmitDisabled = false; buttonText = "수정하기 (1회 한정)"; }
      } else {
        if (currentTime < applyStart) {
          isFormLocked = false; isSubmitDisabled = true;
          const diff = Math.floor((applyStart - currentTime) / 1000), d = Math.floor(diff / 86400), h = String(Math.floor((diff % 86400) / 3600)).padStart(2, '0'), m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0'), s = String(diff % 60).padStart(2, '0');
          buttonText = `오픈까지 ${d > 0 ? d+'일 ' : ''}${h}:${m}:${s} 남음`;
        } else { isFormLocked = false; isSubmitDisabled = false; buttonText = "예약 신청하기"; }
      }
    }
  } else { isFormLocked = true; isSubmitDisabled = true; }

  const getReservationStatus = (rental: any, scheduleObj: any) => {
    const isPast = scheduleObj?.usage_end_time && now.getTime() > new Date(scheduleObj.usage_end_time).getTime();
    let statusText = rental.status || '대기중';
    if (statusText === '대기중') return { text: '예약 승인 대기', colorClass: 'bg-blue-500/10 text-blue-400 border-blue-500/20' };
    if (statusText === '승인됨' && isPast) return { text: '사용 완료', colorClass: 'bg-purple-500/10 text-purple-400 border-purple-500/20' };
    if (statusText === '승인됨') return { text: '예약 승인', colorClass: 'bg-green-500/10 text-green-400 border-green-500/20' };
    return { text: '예약 거절', colorClass: 'bg-red-500/10 text-red-400 border-red-500/20' };
  };

  const totalPages = Math.max(1, Math.ceil(myReservations.length / 5));
  const paginatedRes = myReservations.slice((resPage - 1) * 5, resPage * 5);

  if (isAuthLoading || !session) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <StudentSidebar userInfo={userInfo} />

      {selectedReservationDetail && (() => {
        const rental = selectedReservationDetail;
        const scheduleObj = rental.studio_schedules || {};
        const isOwner = rental.student_id === userInfo?.rawStudentId;
        const statusInfo = getReservationStatus(rental, scheduleObj);

        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedReservationDetail(null)}>
            <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-3xl shadow-2xl relative flex flex-col text-left max-h-[90vh]" onClick={e => e.stopPropagation()}>
              <button onClick={() => setSelectedReservationDetail(null)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-[#131314] rounded-full border border-[#333538]">✕</button>
              <h3 className="text-lg md:text-xl font-bold text-gray-100 flex items-center gap-2 border-b border-[#333538] pb-4 mb-5 pr-8">
                <FileText className="w-6 h-6 text-gray-100" /> 예약 상세 정보
              </h3>
              <div className="overflow-y-auto custom-scrollbar pr-2 space-y-6 flex-1">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="px-3 py-1.5 text-xs bg-[#282A2C] border border-[#333538] rounded-md text-blue-400 font-extrabold shrink-0">{rental.studio_room || '호실 없음'}</span>
                    <h4 className="text-xl md:text-2xl font-extrabold text-gray-100">{scheduleObj?.schedule_name || '스케줄'}</h4>
                  </div>
                  <p className="text-xs md:text-sm text-gray-400 bg-[#131314] w-fit px-3 py-1.5 rounded border border-[#333538]">
                    {formatDateTimeClean(scheduleObj?.usage_start_time)} ~ {formatDateTimeClean(scheduleObj?.usage_end_time)}
                  </p>
                </div>
                <div className="flex items-center justify-between bg-[#131314] p-4 rounded-xl border border-[#333538]">
                  <span className="text-sm text-gray-400">예약 상태</span>
                  <span className={`px-4 py-2 text-sm font-bold rounded-lg border ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                </div>
                <div className="flex flex-col gap-5 text-sm text-gray-300 bg-[#131314] p-5 rounded-xl border border-[#333538]">
                  <p><span className="text-gray-500 font-medium inline-block w-24">대표자</span> {isOwner ? `${userInfo?.name}(${rental.student_id})` : `학번: ${rental.student_id}`}</p>
                  <p><span className="text-gray-500 font-medium inline-block w-24">추가 인원</span> {rental.team_members || '없음'}</p>
                  <p><span className="text-gray-500 font-medium inline-block w-24">카메라 기종</span> {rental.camera}</p>
                  <p><span className="text-gray-500 font-medium inline-block w-24">추가 기자재</span> {rental.extra_equipment_codes}</p>
                  <p><span className="text-gray-500 font-medium inline-block w-24">메모</span> {rental.memo}</p>
                </div>
              </div>
              <button onClick={() => setSelectedReservationDetail(null)} className="w-full py-4 mt-6 bg-[#282A2C] hover:bg-[#333538] text-gray-200 font-bold rounded-xl border border-[#333538]">닫기</button>
            </div>
          </div>
        );
      })()}

      {showAllResModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowAllResModal(false)}>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 w-full max-w-2xl shadow-2xl relative max-h-[90vh] flex flex-col" onClick={e=>e.stopPropagation()}>
            <button onClick={() => setShowAllResModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-[#131314] rounded-full border border-[#333538]">✕</button>
            <h3 className="text-lg md:text-xl font-bold text-gray-100 mb-2 flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-gray-100" /> 전체 스튜디오 예약 내역
            </h3>
            <div className="overflow-y-auto pr-2 space-y-4 flex-1 custom-scrollbar">
              {myReservations.length === 0 ? <div className="py-12 text-center text-gray-500">내역이 없습니다.</div> : paginatedRes.map(rental => {
                const sObj = rental.studio_schedules || {};
                const statusInfo = getReservationStatus(rental, sObj);
                return (
                  <button key={rental.id} onClick={() => setSelectedReservationDetail(rental)} className="w-full text-left p-4 bg-[#131314] border border-[#333538] rounded-xl">
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex gap-2"><span className="px-2 py-1 text-xs bg-[#282A2C] border border-[#333538] rounded text-blue-400 font-bold">{rental.studio_room}</span><h4 className="font-extrabold">{sObj.schedule_name}</h4></div>
                      <span className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                    </div>
                  </button>
                )
              })}
            </div>
            {myReservations.length > 0 && (
              <div className="flex justify-between items-center mt-5 pt-4 border-t border-[#333538]">
                <button onClick={() => setResPage(p => Math.max(1, p - 1))} disabled={resPage === 1} className="px-4 py-2 bg-[#282A2C] border border-[#333538] rounded-lg text-sm disabled:opacity-50">이전</button>
                <span className="text-sm font-bold text-gray-400">{resPage} / {totalPages}</span>
                <button onClick={() => setResPage(p => Math.min(totalPages, p + 1))} disabled={resPage === totalPages} className="px-4 py-2 bg-[#282A2C] border border-[#333538] rounded-lg text-sm disabled:opacity-50">다음</button>
              </div>
            )}
          </div>
        </div>
      )}

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div><h2 className="text-xl md:text-2xl font-bold text-gray-100">스튜디오 예약</h2><p className="text-xs md:text-sm text-gray-400 mt-1">학과에서 등록한 스케줄에 맞추어 스튜디오를 예약하세요.</p></div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로' || userInfo?.role === '근로학생') && (
              <Link href="/admin" className="px-3 py-2 text-xs font-bold text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-xl flex items-center gap-1.5">
                <Settings className="w-3.5 h-3.5" /> 관리자
              </Link>
            )}
            <div className="bg-[#1E1F22] border border-[#333538] px-3 py-2 rounded-xl flex items-center space-x-3 truncate">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '학생')}`}>{userInfo?.role || '학생'}</span>
              <span className="text-xs md:text-sm font-medium text-gray-300 truncate">
                {userInfo ? <>{userInfo.prefix}<span className="font-bold text-gray-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
              </span>
            </div>
            <button onClick={handleLogout} className="px-3 py-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl">로그아웃</button>
          </div>
        </header>

        <div className="w-full max-w-7xl flex flex-col gap-6 md:gap-8">
          <section>
            <h3 className="text-sm md:text-base font-bold text-gray-100 flex items-center gap-2 mb-4">
              <Megaphone className="w-5 h-5 text-blue-400" /> 오픈된 예약 스케줄 목록
            </h3>
            <div className="flex overflow-x-auto gap-4 pb-4 w-full custom-horizontal-scroll">
              {sortedSchedules.length === 0 ? <div className="p-8 bg-[#1E1F22] border border-[#333538] rounded-2xl text-sm text-gray-500 w-full text-center">스케줄이 없습니다.</div> : sortedSchedules.map(schedule => {
                const isActive = selectedSchedule?.id === schedule.id;
                const applyStart = new Date(schedule.apply_start_time).getTime(), applyEnd = new Date(schedule.apply_end_time).getTime(), currentTime = now.getTime();
                
                let progressStatus = "예약 예정", bgClass = "bg-[#1E1B17]", borderClass = "border-amber-500/30 hover:border-amber-500/50", badgeClass = "bg-amber-500/20 text-amber-400 border-amber-500/40";
                if (currentTime > applyEnd) { progressStatus = "예약 마감"; bgClass = "bg-[#131314]"; borderClass = "border-[#333538] hover:border-[#4A4D51] opacity-60"; badgeClass = "bg-zinc-800 text-gray-400 border-zinc-700"; } 
                else if (currentTime >= applyStart) { progressStatus = "예약 진행 중"; bgClass = "bg-[#17201A]"; borderClass = "border-green-500/30 hover:border-green-500/60"; badgeClass = "bg-green-500/20 text-green-400 border-green-500/40"; }
                if (isActive) borderClass = "border-blue-500 ring-2 ring-blue-500/50 shadow-[0_0_20px_rgba(59,130,246,0.2)] opacity-100";

                return (
                  <button key={schedule.id} onClick={() => setSelectedSchedule(schedule)} className={`shrink-0 w-[340px] p-6 rounded-2xl border text-left outline-none transition ${bgClass} ${borderClass}`}>
                    <div className="flex gap-2 mb-4">
                      {isActive && <span className="text-xs font-bold px-2.5 py-0.5 rounded-md border bg-blue-500/20 text-blue-400 border-blue-500/40">선택됨</span>}
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${badgeClass}`}>{progressStatus}</span>
                      {schedule.ignore_penalty && <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-400 border border-purple-500/30">패널티 무시</span>}
                    </div>
                    <h4 className="text-lg font-extrabold text-gray-100 mb-3">{schedule.schedule_name}</h4>
                    
                    <div className="space-y-2 p-3.5 rounded-xl border bg-[#131314]/60 border-[#333538]/30">
                      <div className="flex items-start gap-2 text-sm text-gray-300">
                        <span className="text-gray-500 font-medium shrink-0 flex items-center gap-1">
                          <Hourglass className="w-4 h-4 text-gray-500" /> 예약:
                        </span>
                        <div className="leading-relaxed tracking-tight">
                          {formatDateTimeClean(schedule.apply_start_time)} ~<br />
                          {formatDateTimeClean(schedule.apply_end_time)}
                        </div>
                      </div>
                      <div className="flex items-start gap-2 text-sm text-gray-300">
                        <span className="text-blue-400/80 font-medium shrink-0 flex items-center gap-1">
                          <Camera className="w-4 h-4 text-blue-400/80" /> 사용:
                        </span>
                        <div className="leading-relaxed tracking-tight font-semibold text-blue-400">
                          {formatDateTimeClean(schedule.usage_start_time)} ~<br />
                          {formatDateTimeClean(schedule.usage_end_time)}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 relative overflow-hidden">
            {!selectedSchedule && (
              <div className="absolute inset-0 z-20 bg-[#1E1F22]/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm font-medium text-gray-300">상단에서 스케줄을 먼저 선택해주세요.</p>
              </div>
            )}
            
            <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-4 flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-indigo-400" /> 선택된 스케줄 예약 현황
            </h3>
            {availableRooms.length === 0 ? <div className="p-6 border border-dashed border-[#333538] rounded-xl text-center"><p className="text-gray-500">호실 정보가 없습니다.</p></div> : (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3">
                {availableRooms.map(room => {
                  const isMyRoom = existingReservation && existingReservation.studio_room === room;
                  const isBooked = bookedReservations.some(b => (b.studio_room || '') === room && (!existingReservation || b.id !== existingReservation.id));
                  let boxClass = "bg-green-500/5 border-green-500/20 hover:bg-green-500/10", titleClass = "text-gray-200", badgeClass = "bg-green-500/10 text-green-400", badgeText = "예약가능";
                  if (isMyRoom) { boxClass = "bg-blue-500/10 border-blue-500 ring-2 cursor-not-allowed"; titleClass = "text-blue-400 font-extrabold"; badgeClass = "bg-blue-500/20 text-blue-400"; badgeText = "내 예약"; } 
                  else if (isBooked) { boxClass = "bg-red-500/5 border-red-500/20 opacity-60 cursor-not-allowed"; titleClass = "text-gray-500"; badgeClass = "bg-red-500/10 text-red-400"; badgeText = "마감됨"; } 
                  else if (restrictionReason !== '' || !!existingReservation) { boxClass = "bg-[#131314] border-[#333538] opacity-50 cursor-not-allowed"; titleClass = "text-gray-500"; badgeClass = "bg-zinc-800 text-gray-500"; badgeText = "예약불가"; } 
                  else if (selectedRoom === room) { boxClass = "bg-yellow-500/10 border-blue-500 ring-2 shadow-[0_0_15px_rgba(59,130,246,0.15)]"; }
                  
                  return (
                    <button key={room} type="button" disabled={restrictionReason !== '' || !!existingReservation || isBooked} onClick={() => setSelectedRoom(room)} className={`py-5 px-3 rounded-xl border flex flex-col justify-center items-center outline-none transition ${boxClass}`}>
                      <h4 className={`text-sm font-extrabold mb-2.5 ${titleClass}`}>{room}</h4>
                      <span className={`px-3 py-1.5 text-xs font-bold rounded-md ${badgeClass}`}>{badgeText}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 relative overflow-hidden">
              
              {!selectedSchedule && (
                <div className="absolute inset-0 z-20 bg-[#1E1F22]/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                  <p className="text-sm font-medium text-gray-300">상단에서 스케줄을 먼저 선택해주세요.</p>
                </div>
              )}

              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-6 flex items-center gap-2">
                <PenSquare className="w-5 h-5 text-emerald-400" /> 예약 신청
              </h3>
              
              <form onSubmit={handleReservationSubmit} className="space-y-4 relative z-0">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">신청 스케줄</label>
                  <input type="text" readOnly disabled value={selectedSchedule?.schedule_name || '스케줄을 선택해주세요'} className="w-full bg-[#131314]/50 border border-[#333538] text-sm text-gray-400 rounded-xl px-4 py-3 cursor-not-allowed outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">신청 호실 <span className="text-red-400 font-bold">(필수)</span></label>
                  <select required value={selectedRoom} onChange={(e) => setSelectedRoom(e.target.value)} disabled={isFormLocked || !!existingReservation} className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 outline-none focus:border-[#55585B] transition">
                    {availableRooms.map(room => <option key={room} value={room}>{room}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">대표자</label>
                  <input type="text" readOnly disabled value={userInfo ? `${userInfo.name}(${userInfo.rawStudentId})` : '로드 중...'} className="w-full bg-[#131314]/50 border border-[#333538] text-sm text-gray-500 rounded-xl px-4 py-3 cursor-not-allowed outline-none" />
                </div>
                <div className="relative">
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">추가 인원 (검색)</label>
                  <input 
                    type="text" 
                    value={searchUserQuery} 
                    onChange={(e) => setSearchUserQuery(e.target.value)} 
                    disabled={isFormLocked} 
                    placeholder="이름 또는 학번 검색 후 클릭하여 추가" 
                    className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 outline-none focus:border-[#55585B] transition placeholder:text-gray-600" 
                  />
                  {searchResults.length > 0 && !isFormLocked && (
                    <ul className="absolute z-20 w-full mt-1.5 bg-[#1E1F22] border border-[#333538] rounded-xl max-h-48 overflow-y-auto custom-scrollbar shadow-xl">
                      {searchResults.map(user => (
                        <li 
                          key={user.student_id} 
                          onClick={() => handleAddAttendee(user)} 
                          className="px-4 py-3 border-b border-[#333538]/50 hover:bg-[#282A2C] cursor-pointer flex justify-between items-center group transition"
                        >
                          <span className="font-bold text-gray-100">
                            {user.class_name ? `[${user.grade}학년/${user.class_name}반] ` : ''}{user.name} <span className="text-gray-400 text-xs font-normal">({user.student_id})</span>
                          </span>
                          <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-md border border-blue-500/20 group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-500 transition">
                            + 추가
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {selectedAttendees.length > 0 && (
                    <div className="mt-2.5 bg-[#131314] p-3 rounded-xl border border-[#333538] space-y-2">
                      {selectedAttendees.map(a => (
                        <div key={a.student_id} className="flex justify-between items-center text-xs text-gray-300 bg-[#1E1F22] p-2.5 rounded border border-[#333538]">
                          <span>{a.class_name ? `[${a.grade}학년/${a.class_name}반] ` : ''}{a.name}({a.student_id})</span>
                          <button type="button" disabled={isFormLocked} onClick={() => removeAttendee(a.student_id)} className="text-red-400 font-bold hover:text-red-300 px-2 py-1 bg-red-500/10 rounded">삭제</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="bg-[#131314] border border-[#333538] rounded-xl p-3.5 space-y-3">
                  <span className="text-[11px] font-bold text-gray-400 block border-b border-[#333538] pb-1.5">외부 인원</span>
                  {[ { label: '외부 모델', val: extModel, set: setExtModel }, { label: '외부 헤어/메이크업', val: extHair, set: setExtHair }, { label: '외부 어시스턴트', val: extAssistant, set: setExtAssistant } ].map(item => (
                    <div key={item.label} className="flex justify-between items-center text-xs text-gray-300">
                      <span>{item.label}</span>
                      <div className="flex items-center gap-3">
                        <button type="button" disabled={isFormLocked} onClick={() => item.set(p => Math.max(0, p - 1))} className="w-7 h-7 bg-[#282A2C] hover:bg-[#333538] rounded transition">-</button>
                        <span className="w-8 text-center">{item.val}명</span>
                        <button type="button" disabled={isFormLocked} onClick={() => item.set(p => p + 1)} className="w-7 h-7 bg-[#282A2C] hover:bg-[#333538] rounded transition">+</button>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">카메라 기종 <span className="text-red-400 font-bold">(필수 작성)</span></label>
                  <input required disabled={isFormLocked} value={cameraModel} onChange={e=>setCameraModel(e.target.value)} placeholder="사용할 카메라 기종을 입력하세요" className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 outline-none focus:border-[#55585B] transition placeholder:text-gray-600" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">추가 대여 기자재 <span className="text-gray-500">(선택)</span></label>
                  <input disabled={isFormLocked} value={extraEquip} onChange={e=>setExtraEquip(e.target.value)} placeholder="예: 삼각대 1개, 조명 1개" className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 outline-none focus:border-[#55585B] transition placeholder:text-gray-600" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5">추가 사항 <span className="text-gray-500">(선택)</span></label>
                  <input disabled={isFormLocked} value={memo} onChange={e=>setMemo(e.target.value)} placeholder="특이사항이나 전달할 메모를 입력하세요" className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 outline-none focus:border-[#55585B] transition placeholder:text-gray-600" />
                </div>

                <button type="submit" disabled={isSubmitDisabled || isSubmitting || availableRooms.length === 0} className={`w-full py-3.5 mt-2 rounded-xl font-bold transition ${!isSubmitDisabled && availableRooms.length > 0 ? (existingReservation ? 'bg-green-600 hover:bg-green-700 text-white shadow-lg shadow-green-900/20' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-900/20') : 'bg-[#282A2C] text-gray-500 cursor-not-allowed border border-[#333538]'}`}>
                  {isSubmitting ? '처리 중...' : buttonText}
                </button>
              </form>
            </section>

            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
                <h3 className="text-sm font-semibold text-gray-100">나의 예약 내역 (최근 4건)</h3>
                {myReservations.length > 0 && <button onClick={() => setShowAllResModal(true)} className="text-xs text-gray-400 hover:text-gray-200 transition underline underline-offset-4">전체 보기</button>}
              </div>
              <div className="space-y-4">
                {myReservations.length === 0 ? <div className="text-center py-12 text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl h-full">내역이 없습니다.</div> : myReservations.slice(0, 4).map(rental => {
                  const scheduleObj = rental.studio_schedules || {};
                  const statusInfo = getReservationStatus(rental, scheduleObj);
                  return (
                    <button key={rental.id} onClick={() => setSelectedReservationDetail(rental)} className="w-full text-left p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-3 transition hover:border-[#44474A]">
                      <div className="flex justify-between items-start border-b border-[#333538]/50 pb-3">
                        <h4 className="font-extrabold text-gray-100">{scheduleObj.schedule_name}</h4>
                        <span className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                      </div>
                      <p className="text-xs text-gray-400 bg-[#1E1F22] w-fit px-2 py-1 rounded border border-[#333538]">{formatDateTimeClean(scheduleObj.usage_start_time)} ~ {formatDateTimeClean(scheduleObj.usage_end_time)}</p>
                    </button>
                  )
                })}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}