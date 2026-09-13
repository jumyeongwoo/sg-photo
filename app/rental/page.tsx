"use client";
import React, { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean } from '@/lib/utils';
import { useStudentAuth, useLogout } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import StudentPageHeader from '@/components/StudentPageHeader';
import { Truck, FolderOpen, PenSquare, Search, Calendar, AlertTriangle } from 'lucide-react';

export default function RentalReservation() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);

  const [myRentals, setMyRentals] = useState<any[]>([]);
  const [showAllModal, setShowAllModal] = useState(false);

  const [equipmentCodes, setEquipmentCodes] = useState('');
  const [startYear, setStartYear] = useState('');
  const [startMonth, setStartMonth] = useState('');
  const [startDay, setStartDay] = useState('');
  const [startHour, setStartHour] = useState('');
  const [startMinute, setStartMinute] = useState('');
  const [endYear, setEndYear] = useState('');
  const [endMonth, setEndMonth] = useState('');
  const [endDay, setEndDay] = useState('');
  const [endHour, setEndHour] = useState('');
  const [endMinute, setEndMinute] = useState('');
  const startDate = startYear && startMonth && startDay ? `${startYear}-${startMonth}-${startDay}` : '';
  const startTime = startHour && startMinute ? `${startHour}:${startMinute}` : '';
  const endDate = endYear && endMonth && endDay ? `${endYear}-${endMonth}-${endDay}` : '';
  const endTime = endHour && endMinute ? `${endHour}:${endMinute}` : '';
  const startDatetime = startDate && startTime ? `${startDate}T${startTime}` : '';
  const endDatetime = endDate && endTime ? `${endDate}T${endTime}` : '';
  const [memo, setMemo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedAttendees, setSelectedAttendees] = useState<any[]>([]);

  useEffect(() => {
    if (showAllModal || customAlert.show) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [showAllModal, customAlert.show]);

  const rawSearchRef = useRef<any[]>([]);

  useEffect(() => {
    const delay = setTimeout(async () => {
      const q = searchUserQuery.trim();
      if (q.length < 2) { rawSearchRef.current = []; setSearchResults([]); return; }
      const { data } = await supabase.from('users').select('name, student_id, grade, class_name').or(`name.ilike.%${q}%,student_id.ilike.%${q}%`);
      rawSearchRef.current = data || [];
      setSearchResults((data || []).filter(u => u.class_name && u.student_id !== userInfo?.rawStudentId && !selectedAttendees.some(a => a.student_id === u.student_id)));
    }, 300);
    return () => clearTimeout(delay);
  }, [searchUserQuery, userInfo]);

  useEffect(() => {
    setSearchResults(rawSearchRef.current.filter(u => u.class_name && u.student_id !== userInfo?.rawStudentId && !selectedAttendees.some(a => a.student_id === u.student_id)));
  }, [selectedAttendees]);

  const fetchMyRentals = async (studentId: string) => {
    const { data } = await supabase.from('equipment_rentals').select('*').or(`student_id.eq.${studentId},team_members.ilike.%${studentId}%`).order('created_at', { ascending: false });
    setMyRentals(data || []);
  };

  useEffect(() => {
    if (userInfo) {
      fetchMyRentals(userInfo.rawStudentId);
      const channel = supabase.channel('rental_student_realtime').on('postgres_changes', { event: '*', schema: 'public', table: 'equipment_rentals' }, () => fetchMyRentals(userInfo.rawStudentId)).subscribe();
      return () => { supabase.removeChannel(channel); };
    }
  }, [userInfo]);

  const handleAddAttendee = (user: any) => {
    setSelectedAttendees(prev => [...prev, user]);
    setSearchUserQuery('');
    setSearchResults([]);
  };

  const isSuspended = !!(userInfo?.penaltyEndDate && new Date(userInfo.penaltyEndDate) > new Date());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) {
      setCustomAlert({ show: true, message: `대여/예약 정지 상태입니다. ${new Date(userInfo.penaltyEndDate).toLocaleDateString()}까지 외부 반출 예약이 제한됩니다.`, type: 'alert' }); return;
    }
    if (!equipmentCodes.trim()) {
      setCustomAlert({ show: true, message: '반출할 기자재를 입력해주세요.', type: 'alert' }); return;
    }
    if (!startDatetime || !endDatetime) {
      setCustomAlert({ show: true, message: '반출일시와 반납일시를 입력해주세요.', type: 'alert' }); return;
    }
    if (new Date(endDatetime) <= new Date(startDatetime)) {
      setCustomAlert({ show: true, message: '반납일시는 반출일시보다 이후여야 합니다.', type: 'alert' }); return;
    }
    setCustomAlert({ show: true, message: '외부 반출 예약을 신청하시겠습니까?', type: 'confirm', onConfirm: executeSubmit });
  };

  const executeSubmit = async () => {
    setIsSubmitting(true);
    const membersArray = selectedAttendees.map(a => `${a.name}(${a.student_id})`);

    const { error } = await supabase.from('equipment_rentals').insert([{
      student_id: userInfo?.rawStudentId,
      equipment_codes: equipmentCodes.trim(),
      start_date: new Date(startDatetime).toISOString(),
      end_date: new Date(endDatetime).toISOString(),
      team_members: membersArray.length > 0 ? membersArray.join(', ') : null,
      memo: memo.trim() || null,
      status: '대기중'
    }]);

    setIsSubmitting(false);

    if (error) {
      setCustomAlert({ show: true, message: '예약 신청 중 오류가 발생했습니다.', type: 'alert' });
    } else {
      setCustomAlert({ show: true, message: '외부 반출 예약이 신청되었습니다.', type: 'alert' });
      setEquipmentCodes(''); setStartYear(''); setStartMonth(''); setStartDay(''); setStartHour(''); setStartMinute(''); setEndYear(''); setEndMonth(''); setEndDay(''); setEndHour(''); setEndMinute(''); setMemo(''); setSelectedAttendees([]);

      try {
        const targetIds = [userInfo?.rawStudentId, ...selectedAttendees.map(a => a.student_id)];
        await fetch('/api/send-notification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: "📦 외부 반출 예약 신청 완료",
            body: `[${equipmentCodes.trim()}] 반출 예약이 신청되었습니다.\n대표: ${userInfo?.name}(${userInfo?.rawStudentId})`,
            targetStudentIds: targetIds
          })
        });

        const { data: adminUsers } = await supabase.from('users').select('student_id').in('role', ['조교', '근로학생']);
        if (adminUsers && adminUsers.length > 0) {
          await fetch('/api/send-notification', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: "🔔 외부 반출 예약 승인 대기",
              body: `${userInfo?.name}(${userInfo?.rawStudentId}) 님이 [${equipmentCodes.trim()}] 반출 예약을 신청했습니다.\n관리자 페이지에서 승인해주세요.`,
              targetStudentIds: adminUsers.map((a: any) => a.student_id)
            })
          });
        }
      } catch (err) {
        console.error("푸시 알림 오류:", err);
      }

      fetchMyRentals(userInfo.rawStudentId);
    }
  };

  const getRentalStatus = (rental: any) => {
    if (rental.status === '대기중') return { text: '예약 승인 대기', colorClass: 'bg-blue-500/10 text-blue-400 border-blue-500/20' };
    if (rental.status === '승인완료') return { text: '예약 승인', colorClass: 'bg-green-500/10 text-green-400 border-green-500/20' };
    return { text: '예약 거절', colorClass: 'bg-red-500/10 text-red-400 border-red-500/20' };
  };

  const handleLogout = useLogout();

  const nowYear = new Date().getFullYear();
  const yearOptions = [nowYear, nowYear + 1].map(String);
  const monthOptions = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
  const dayOptions = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
  const hourOptions = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  const minuteOptions = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
  const selectClass = "w-full min-w-0 bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 rounded-lg px-1 py-3 outline-none focus:border-emerald-500 transition";

  if (isAuthLoading || !session) return <div className="min-h-dvh bg-neutral-950"></div>;

  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-md focus:bg-amber-600 focus:text-white focus:font-bold">본문으로 바로가기</a>
      <StudentSidebar userInfo={userInfo} />

      {showAllModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowAllModal(false)}>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6 w-full max-w-2xl shadow-2xl relative max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <button onClick={() => setShowAllModal(false)} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white w-8 h-8 flex items-center justify-center bg-neutral-950 rounded-full border border-neutral-800">✕</button>
            <h3 className="text-lg font-bold text-neutral-100 mb-4 flex items-center gap-2">
              <FolderOpen className="w-5 h-5" /> 전체 외부 반출 예약 내역
            </h3>
            <div className="overflow-y-auto space-y-3 flex-1 custom-scrollbar">
              {myRentals.length === 0 ? (
                <div className="py-12 text-center text-neutral-500 text-sm">내역이 없습니다.</div>
              ) : myRentals.map(rental => {
                const statusInfo = getRentalStatus(rental);
                return (
                  <div key={rental.id} className="p-4 bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col gap-2">
                    <div className="flex justify-between items-start gap-3">
                      <span className="font-bold text-neutral-100 text-sm break-keep line-clamp-2 min-w-0">{rental.equipment_codes || '기자재 없음'}</span>
                      <span className={`text-xs font-bold px-3 py-1 rounded-md border shrink-0 ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                    </div>
                    <p className="text-xs text-neutral-400">
                      {rental.start_date ? formatDateTimeClean(rental.start_date) : '-'} ~ {rental.end_date ? formatDateTimeClean(rental.end_date) : '-'}
                    </p>
                    {rental.team_members && <p className="text-xs text-neutral-500">추가인원: {rental.team_members}</p>}
                    {rental.memo && <p className="text-xs text-neutral-500 border-t border-neutral-800 pt-2">{rental.memo}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <main id="main-content" className="flex-1 p-4 md:p-8 overflow-y-auto overflow-x-hidden custom-scrollbar selection:bg-neutral-800">
        <StudentPageHeader
          title={<><Truck className="w-6 h-6 text-neutral-400" />외부 반출 예약</>}
          subtitle="학과 기자재를 외부로 반출하여 사용할 수 있습니다."
          userInfo={userInfo}
          onLogout={handleLogout}
        />

        <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
          <section className="min-w-0 bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6">
            <h3 className="text-sm md:text-base font-semibold text-neutral-100 mb-6 flex items-center gap-2">
              <PenSquare className="w-5 h-5 text-emerald-400" /> 외부 반출 예약 신청
            </h3>
            {isSuspended && (
              <div className="flex items-start gap-2.5 bg-red-500/10 border border-red-500/20 rounded-lg p-3.5 mb-4">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-400 font-medium leading-relaxed break-keep">대여/예약 정지 상태입니다. <span className="font-bold">{new Date(userInfo.penaltyEndDate).toLocaleDateString()}</span>까지 외부 반출 예약을 신청할 수 없습니다.</p>
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">

              {/* 반출일시 / 반납일시 - 맨 위 (모바일 네이티브 date/time 입력란의 렌더링 폭 문제를 피하기 위해 select로 구성) */}
              <div className="min-w-0">
                <label className="block text-xs font-medium text-neutral-400 mb-1.5 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> 반출일시 <span className="text-red-400">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  <select required value={startYear} onChange={e => setStartYear(e.target.value)} className={selectClass}>
                    <option value="" disabled>년</option>
                    {yearOptions.map(y => <option key={y} value={y}>{y}년</option>)}
                  </select>
                  <select required value={startMonth} onChange={e => setStartMonth(e.target.value)} className={selectClass}>
                    <option value="" disabled>월</option>
                    {monthOptions.map(m => <option key={m} value={m}>{Number(m)}월</option>)}
                  </select>
                  <select required value={startDay} onChange={e => setStartDay(e.target.value)} className={selectClass}>
                    <option value="" disabled>일</option>
                    {dayOptions.map(d => <option key={d} value={d}>{Number(d)}일</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select required value={startHour} onChange={e => setStartHour(e.target.value)} className={selectClass}>
                    <option value="" disabled>시</option>
                    {hourOptions.map(h => <option key={h} value={h}>{Number(h)}시</option>)}
                  </select>
                  <select required value={startMinute} onChange={e => setStartMinute(e.target.value)} className={selectClass}>
                    <option value="" disabled>분</option>
                    {minuteOptions.map(m => <option key={m} value={m}>{Number(m)}분</option>)}
                  </select>
                </div>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-neutral-400 mb-1.5 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> 반납일시 <span className="text-red-400">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  <select required value={endYear} onChange={e => setEndYear(e.target.value)} className={selectClass}>
                    <option value="" disabled>년</option>
                    {yearOptions.map(y => <option key={y} value={y}>{y}년</option>)}
                  </select>
                  <select required value={endMonth} onChange={e => setEndMonth(e.target.value)} className={selectClass}>
                    <option value="" disabled>월</option>
                    {monthOptions.map(m => <option key={m} value={m}>{Number(m)}월</option>)}
                  </select>
                  <select required value={endDay} onChange={e => setEndDay(e.target.value)} className={selectClass}>
                    <option value="" disabled>일</option>
                    {dayOptions.map(d => <option key={d} value={d}>{Number(d)}일</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select required value={endHour} onChange={e => setEndHour(e.target.value)} className={selectClass}>
                    <option value="" disabled>시</option>
                    {hourOptions.map(h => <option key={h} value={h}>{Number(h)}시</option>)}
                  </select>
                  <select required value={endMinute} onChange={e => setEndMinute(e.target.value)} className={selectClass}>
                    <option value="" disabled>분</option>
                    {minuteOptions.map(m => <option key={m} value={m}>{Number(m)}분</option>)}
                  </select>
                </div>
              </div>

              {/* 신청자 */}
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">신청자</label>
                <input type="text" readOnly disabled value={userInfo ? `${userInfo.name}(${userInfo.rawStudentId})` : '로드 중...'} className="w-full bg-neutral-950/50 border border-neutral-800 text-sm text-neutral-500 rounded-lg px-4 py-3 cursor-not-allowed outline-none" />
              </div>

              {/* 추가 인원 */}
              <div className="relative">
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">추가 인원 <span className="text-neutral-500">(선택)</span></label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    type="text"
                    value={searchUserQuery}
                    onChange={e => setSearchUserQuery(e.target.value)}
                    placeholder="이름 또는 학번으로 검색"
                    className="w-full bg-neutral-950 border border-neutral-800 text-sm text-neutral-200 rounded-lg pl-9 pr-4 py-3 outline-none focus:border-amber-500 transition placeholder:text-neutral-600"
                  />
                </div>
                {searchResults.length > 0 && (
                  <ul className="absolute z-20 w-full mt-1.5 bg-neutral-900 border border-neutral-800 rounded-lg max-h-48 overflow-y-auto custom-scrollbar shadow-xl">
                    {searchResults.map(user => (
                      <li key={user.student_id} onClick={() => handleAddAttendee(user)} className="px-4 py-3 border-b border-neutral-800/50 hover:bg-neutral-800 cursor-pointer flex justify-between items-center transition">
                        <span className="text-sm text-neutral-200">{user.class_name ? `[${user.grade}/${user.class_name}반] ` : ''}{user.name} <span className="text-neutral-500 text-xs">({user.student_id})</span></span>
                        <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20">+ 추가</span>
                      </li>
                    ))}
                  </ul>
                )}
                {selectedAttendees.length > 0 && (
                  <div className="mt-2 bg-neutral-950 p-3 rounded-lg border border-neutral-800 space-y-2">
                    {selectedAttendees.map(a => (
                      <div key={a.student_id} className="flex justify-between items-center text-xs text-neutral-300 bg-neutral-900 p-2.5 rounded border border-neutral-800">
                        <span>{a.name}({a.student_id})</span>
                        <button type="button" onClick={() => setSelectedAttendees(prev => prev.filter(x => x.student_id !== a.student_id))} className="text-red-400 font-bold px-2 py-1 bg-red-500/10 rounded">삭제</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 반출 기자재 */}
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">반출 기자재 <span className="text-red-400 font-bold">(필수)</span></label>
                <textarea
                  required
                  value={equipmentCodes}
                  onChange={e => setEquipmentCodes(e.target.value)}
                  placeholder="예: KENKO 노출계 1개, Manfrotto 삼각대 1개"
                  rows={4}
                  className="w-full bg-neutral-950 border border-neutral-800 text-sm text-neutral-200 rounded-lg px-4 py-3 outline-none focus:border-emerald-500 transition placeholder:text-neutral-600 resize-none custom-scrollbar"
                />
              </div>

              {/* 사용 목적 / 메모 */}
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">사용 목적 / 메모 <span className="text-neutral-500">(선택)</span></label>
                <textarea
                  value={memo}
                  onChange={e => setMemo(e.target.value)}
                  placeholder="반출 목적이나 특이사항을 입력하세요"
                  rows={3}
                  className="w-full bg-neutral-950 border border-neutral-800 text-sm text-neutral-200 rounded-lg px-4 py-3 outline-none focus:border-amber-500 transition placeholder:text-neutral-600 resize-none custom-scrollbar"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || isSuspended}
                className={`w-full py-3.5 rounded-lg font-bold transition active:scale-[0.97] ${!isSubmitting && !isSuspended ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-900/20' : 'bg-neutral-800 text-neutral-500 cursor-not-allowed border border-neutral-800'}`}
              >
                {isSuspended ? '예약 불가 (정지 중)' : isSubmitting ? '신청 중...' : '외부 반출 예약 신청하기'}
              </button>
            </form>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
              <h3 className="text-sm font-semibold text-neutral-100">나의 예약 내역 (최근 4건)</h3>
              {myRentals.length > 0 && (
                <button onClick={() => setShowAllModal(true)} className="text-xs text-neutral-400 hover:text-neutral-200 transition underline underline-offset-4">전체 보기</button>
              )}
            </div>
            <div className="space-y-3 flex-1">
              {myRentals.length === 0 ? (
                <div className="text-center py-12 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-lg">내역이 없습니다.</div>
              ) : myRentals.slice(0, 4).map(rental => {
                const statusInfo = getRentalStatus(rental);
                return (
                  <div key={rental.id} className="p-4 bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col gap-2 hover:border-neutral-700 transition">
                    <div className="flex justify-between items-start gap-3">
                      <span className="font-bold text-neutral-100 text-sm break-keep line-clamp-2">{rental.equipment_codes || '기자재 없음'}</span>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-md border shrink-0 ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                    </div>
                    <p className="text-xs text-neutral-400">
                      {rental.start_date ? formatDateTimeClean(rental.start_date) : '-'} ~ {rental.end_date ? formatDateTimeClean(rental.end_date) : '-'}
                    </p>
                    {rental.memo && <p className="text-xs text-neutral-500 truncate">{rental.memo}</p>}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
