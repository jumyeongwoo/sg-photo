"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean, getRoleBadge } from '@/lib/utils';
import { useStudentAuth } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import { Settings, Truck, FolderOpen, PenSquare, Search, Calendar } from 'lucide-react';

export default function RentalReservation() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);

  const [equipmentList, setEquipmentList] = useState<any[]>([]);
  const [myRentals, setMyRentals] = useState<any[]>([]);
  const [showAllModal, setShowAllModal] = useState(false);

  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);
  const [startDatetime, setStartDatetime] = useState('');
  const [endDatetime, setEndDatetime] = useState('');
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

  useEffect(() => {
    const delay = setTimeout(async () => {
      const q = searchUserQuery.trim();
      if (q.length < 2) { setSearchResults([]); return; }
      const { data } = await supabase.from('users').select('name, student_id, grade, class_name').or(`name.ilike.%${q}%,student_id.ilike.%${q}%`);
      if (data) setSearchResults(data.filter(u => u.class_name && u.student_id !== userInfo?.rawStudentId && !selectedAttendees.some(a => a.student_id === u.student_id)));
    }, 300);
    return () => clearTimeout(delay);
  }, [searchUserQuery, userInfo, selectedAttendees]);

  const fetchEquipments = async () => {
    const { data } = await supabase.from('equipments').select('*').order('id', { ascending: true });
    setEquipmentList(data || []);
  };

  const fetchMyRentals = async (studentId: string) => {
    const { data } = await supabase.from('equipment_rentals').select('*').or(`student_id.eq.${studentId},team_members.ilike.%${studentId}%`).order('created_at', { ascending: false });
    setMyRentals(data || []);
  };

  useEffect(() => {
    if (userInfo) {
      fetchEquipments();
      fetchMyRentals(userInfo.rawStudentId);
      const channel = supabase.channel('rental_student_realtime').on('postgres_changes', { event: '*', schema: 'public', table: 'equipment_rentals' }, () => fetchMyRentals(userInfo.rawStudentId)).subscribe();
      return () => { supabase.removeChannel(channel); };
    }
  }, [userInfo]);

  const toggleEquipment = (name: string) => {
    setSelectedEquipment(prev => prev.includes(name) ? prev.filter(e => e !== name) : [...prev, name]);
  };

  const handleAddAttendee = (user: any) => {
    setSelectedAttendees(prev => [...prev, user]);
    setSearchUserQuery('');
    setSearchResults([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEquipment.length === 0) {
      setCustomAlert({ show: true, message: '대여할 기자재를 선택해주세요.', type: 'alert' }); return;
    }
    if (!startDatetime || !endDatetime) {
      setCustomAlert({ show: true, message: '대여 시작일시와 반납일시를 입력해주세요.', type: 'alert' }); return;
    }
    if (new Date(endDatetime) <= new Date(startDatetime)) {
      setCustomAlert({ show: true, message: '반납일시는 대여 시작일시보다 이후여야 합니다.', type: 'alert' }); return;
    }
    setCustomAlert({ show: true, message: '외부 반출 예약을 신청하시겠습니까?', type: 'confirm', onConfirm: executeSubmit });
  };

  const executeSubmit = async () => {
    setIsSubmitting(true);
    const membersArray = selectedAttendees.map(a => `${a.name}(${a.student_id})`);
    const equipmentCodesStr = selectedEquipment.join(', ');

    const { error } = await supabase.from('equipment_rentals').insert([{
      student_id: userInfo?.rawStudentId,
      equipment_codes: equipmentCodesStr,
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
      setSelectedEquipment([]); setStartDatetime(''); setEndDatetime(''); setMemo(''); setSelectedAttendees([]);

      try {
        const targetIds = [userInfo?.rawStudentId, ...selectedAttendees.map(a => a.student_id)];
        await fetch('/api/send-notification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: "📦 외부 반출 예약 신청 완료",
            body: `[${equipmentCodesStr}] 반출 예약이 신청되었습니다.\n대표: ${userInfo?.name}(${userInfo?.rawStudentId})`,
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
              body: `${userInfo?.name}(${userInfo?.rawStudentId}) 님이 [${equipmentCodesStr}] 반출 예약을 신청했습니다.\n관리자 페이지에서 승인해주세요.`,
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
    if (rental.status === '승인됨') return { text: '예약 승인', colorClass: 'bg-green-500/10 text-green-400 border-green-500/20' };
    return { text: '예약 거절', colorClass: 'bg-red-500/10 text-red-400 border-red-500/20' };
  };

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

  if (isAuthLoading || !session) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <StudentSidebar userInfo={userInfo} />

      {showAllModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowAllModal(false)}>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 w-full max-w-2xl shadow-2xl relative max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <button onClick={() => setShowAllModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white w-8 h-8 flex items-center justify-center bg-[#131314] rounded-full border border-[#333538]">✕</button>
            <h3 className="text-lg font-bold text-gray-100 mb-4 flex items-center gap-2">
              <FolderOpen className="w-5 h-5" /> 전체 외부 반출 예약 내역
            </h3>
            <div className="overflow-y-auto space-y-3 flex-1 custom-scrollbar">
              {myRentals.length === 0 ? (
                <div className="py-12 text-center text-gray-500 text-sm">내역이 없습니다.</div>
              ) : myRentals.map(rental => {
                const statusInfo = getRentalStatus(rental);
                return (
                  <div key={rental.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-2">
                    <div className="flex justify-between items-start gap-3">
                      <span className="font-bold text-gray-100 text-sm break-keep">{rental.equipment_codes || '기자재 없음'}</span>
                      <span className={`text-xs font-bold px-3 py-1 rounded-lg border shrink-0 ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                    </div>
                    <p className="text-xs text-gray-400">
                      {rental.start_date ? formatDateTimeClean(rental.start_date) : '-'} ~ {rental.end_date ? formatDateTimeClean(rental.end_date) : '-'}
                    </p>
                    {rental.team_members && <p className="text-xs text-gray-500">추가인원: {rental.team_members}</p>}
                    {rental.memo && <p className="text-xs text-gray-500 border-t border-[#333538] pt-2">{rental.memo}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100 flex items-center gap-2"><Truck className="w-5 h-5 text-gray-400" />외부 반출 예약</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과 기자재를 외부로 반출하여 사용할 수 있습니다.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로학생') && (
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

        <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6">
            <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-6 flex items-center gap-2">
              <PenSquare className="w-5 h-5 text-emerald-400" /> 외부 반출 예약 신청
            </h3>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-2">
                  대여 기자재 선택 <span className="text-red-400 font-bold">(필수, 복수 선택 가능)</span>
                </label>
                {equipmentList.length === 0 ? (
                  <div className="text-center py-6 text-gray-500 text-xs border border-dashed border-[#333538] rounded-xl">불러오는 중...</div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto pr-1 custom-scrollbar bg-[#131314] border border-[#333538] rounded-xl p-3">
                    {equipmentList.map(eq => {
                      const isSelected = selectedEquipment.includes(eq.name);
                      return (
                        <label key={eq.id} className={`flex items-center gap-3 p-2.5 rounded-lg cursor-pointer transition border ${isSelected ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-[#1E1F22] border-[#333538] hover:border-[#44474A]'}`}>
                          <input type="checkbox" checked={isSelected} onChange={() => toggleEquipment(eq.name)} className="w-4 h-4 accent-emerald-500 shrink-0" />
                          <div className="flex flex-col flex-1 min-w-0">
                            <span className={`text-sm font-semibold truncate ${isSelected ? 'text-emerald-300' : 'text-gray-200'}`}>{eq.name}</span>
                            {eq.category && <span className="text-[10px] text-gray-500">{eq.category}</span>}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
                {selectedEquipment.length > 0 && (
                  <p className="mt-2 text-xs text-emerald-400 break-keep">선택됨: {selectedEquipment.join(', ')}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 bg-[#131314] border border-[#333538] rounded-xl p-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> 대여 시작일시 <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={startDatetime}
                    onChange={e => setStartDatetime(e.target.value)}
                    className="w-full bg-[#1E1F22] border border-[#333538] text-xs text-gray-200 rounded-lg px-3 py-2.5 outline-none focus:border-emerald-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> 반납일시 <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={endDatetime}
                    onChange={e => setEndDatetime(e.target.value)}
                    className="w-full bg-[#1E1F22] border border-[#333538] text-xs text-gray-200 rounded-lg px-3 py-2.5 outline-none focus:border-emerald-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">신청자</label>
                <input type="text" readOnly disabled value={userInfo ? `${userInfo.name}(${userInfo.rawStudentId})` : '로드 중...'} className="w-full bg-[#131314]/50 border border-[#333538] text-sm text-gray-500 rounded-xl px-4 py-3 cursor-not-allowed outline-none" />
              </div>

              <div className="relative">
                <label className="block text-xs font-medium text-gray-400 mb-1.5">추가 인원 <span className="text-gray-500">(선택)</span></label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    type="text"
                    value={searchUserQuery}
                    onChange={e => setSearchUserQuery(e.target.value)}
                    placeholder="이름 또는 학번으로 검색"
                    className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl pl-9 pr-4 py-3 outline-none focus:border-[#55585B] transition placeholder:text-gray-600"
                  />
                </div>
                {searchResults.length > 0 && (
                  <ul className="absolute z-20 w-full mt-1.5 bg-[#1E1F22] border border-[#333538] rounded-xl max-h-48 overflow-y-auto custom-scrollbar shadow-xl">
                    {searchResults.map(user => (
                      <li key={user.student_id} onClick={() => handleAddAttendee(user)} className="px-4 py-3 border-b border-[#333538]/50 hover:bg-[#282A2C] cursor-pointer flex justify-between items-center transition">
                        <span className="text-sm text-gray-200">{user.class_name ? `[${user.grade}/${user.class_name}반] ` : ''}{user.name} <span className="text-gray-500 text-xs">({user.student_id})</span></span>
                        <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20">+ 추가</span>
                      </li>
                    ))}
                  </ul>
                )}
                {selectedAttendees.length > 0 && (
                  <div className="mt-2 bg-[#131314] p-3 rounded-xl border border-[#333538] space-y-2">
                    {selectedAttendees.map(a => (
                      <div key={a.student_id} className="flex justify-between items-center text-xs text-gray-300 bg-[#1E1F22] p-2.5 rounded border border-[#333538]">
                        <span>{a.name}({a.student_id})</span>
                        <button type="button" onClick={() => setSelectedAttendees(prev => prev.filter(x => x.student_id !== a.student_id))} className="text-red-400 font-bold px-2 py-1 bg-red-500/10 rounded">삭제</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">사용 목적 / 메모 <span className="text-gray-500">(선택)</span></label>
                <textarea
                  value={memo}
                  onChange={e => setMemo(e.target.value)}
                  placeholder="반출 목적이나 특이사항을 입력하세요"
                  rows={3}
                  className="w-full bg-[#131314] border border-[#333538] text-sm text-gray-200 rounded-xl px-4 py-3 outline-none focus:border-[#55585B] transition placeholder:text-gray-600 resize-none custom-scrollbar"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || selectedEquipment.length === 0}
                className={`w-full py-3.5 rounded-xl font-bold transition ${!isSubmitting && selectedEquipment.length > 0 ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-900/20' : 'bg-[#282A2C] text-gray-500 cursor-not-allowed border border-[#333538]'}`}
              >
                {isSubmitting ? '신청 중...' : '외부 반출 예약 신청하기'}
              </button>
            </form>
          </section>

          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
              <h3 className="text-sm font-semibold text-gray-100">나의 예약 내역 (최근 4건)</h3>
              {myRentals.length > 0 && (
                <button onClick={() => setShowAllModal(true)} className="text-xs text-gray-400 hover:text-gray-200 transition underline underline-offset-4">전체 보기</button>
              )}
            </div>
            <div className="space-y-3 flex-1">
              {myRentals.length === 0 ? (
                <div className="text-center py-12 text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl">내역이 없습니다.</div>
              ) : myRentals.slice(0, 4).map(rental => {
                const statusInfo = getRentalStatus(rental);
                return (
                  <div key={rental.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-2 hover:border-[#44474A] transition">
                    <div className="flex justify-between items-start gap-3">
                      <span className="font-bold text-gray-100 text-sm break-keep line-clamp-2">{rental.equipment_codes || '기자재 없음'}</span>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                    </div>
                    <p className="text-xs text-gray-400">
                      {rental.start_date ? formatDateTimeClean(rental.start_date) : '-'} ~ {rental.end_date ? formatDateTimeClean(rental.end_date) : '-'}
                    </p>
                    {rental.memo && <p className="text-xs text-gray-500 truncate">{rental.memo}</p>}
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
