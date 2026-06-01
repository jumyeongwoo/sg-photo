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

// 🔥 날짜 포맷팅 헬퍼 (초 단위까지 상세 표시 - 선착순 판별용)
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

export default function AdminApprovals() {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [pendingStudioGroups, setPendingStudioGroups] = useState<any[]>([]);
  const [pendingRentalList, setPendingRentalList] = useState<any[]>([]);

  // 아코디언(폴딩) 상태 관리를 위한 배열 (열려있는 스케줄 ID 저장)
  const [expandedStudioGroups, setExpandedStudioGroups] = useState<number[]>([]);

  const [customAlert, setCustomAlert] = useState<{ 
    show: boolean, 
    message: string, 
    type?: 'alert' | 'confirm',
    onConfirm?: () => void 
  }>({ show: false, message: '', type: 'alert' });

  // 모달 스크롤 락
  useEffect(() => {
    if (customAlert.show) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show]);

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
        role: userData.role || '조교'
      });

      setSession(currentSession);
      fetchPendingLists();
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => { validateSessionAndFetchData(session); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { validateSessionAndFetchData(session); });
    return () => subscription.unsubscribe();
  }, []);

  // 실시간 동기화
  useEffect(() => {
    if (!userInfo) return;

    const adminChannel = supabase.channel('admin_approvals_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_reservations' }, () => { fetchPendingLists(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'equipment_rentals' }, () => { fetchPendingLists(); })
      .subscribe();

    return () => { 
      supabase.removeChannel(adminChannel); 
    };
  }, [userInfo]);

  const fetchPendingLists = async () => {
    try {
      // 1. 전체 스케줄을 먼저 안전하게 가져옴
      const { data: allSchedules } = await supabase.from('studio_schedules').select('*');

      // 🔥 2. 스튜디오 예약 승인 대기 리스트 가져오기 및 이름/학번 조인, 그룹핑 처리
      const { data: srData } = await supabase
        .from('studio_reservations')
        .select('*')
        .eq('status', '대기중')
        .order('created_at', { ascending: true }); // 생성일 기준 오름차순 (선착순 유지)
      
      let groupedStudio: any[] = [];
      
      if (srData && srData.length > 0 && allSchedules) {
        // 예약자들의 이름 정보 가져오기
        const studentIds = [...new Set(srData.map(r => r.student_id))];
        const { data: usersData } = await supabase.from('users').select('name, student_id').in('student_id', studentIds);

        const groupMap = srData.reduce((acc: any, cur: any) => {
          if (!acc[cur.schedule_id]) {
            const matchSched = allSchedules.find(s => s.id === cur.schedule_id);
            if (!matchSched) return acc; // 스케줄 없으면 무시 (고아 데이터 방지)
            
            acc[cur.schedule_id] = {
              schedule_id: cur.schedule_id,
              schedule_name: matchSched.schedule_name,
              usage_start_time: matchSched.usage_start_time,
              usage_end_time: matchSched.usage_end_time,
              studio_room: matchSched.studio_room || '스튜디오',
              reservations: []
            };
          }

          const matchUser = usersData?.find(u => u.student_id === cur.student_id);
          acc[cur.schedule_id].reservations.push({
            ...cur,
            user_name: matchUser?.name || '알 수 없음'
          });

          return acc;
        }, {});

        groupedStudio = Object.values(groupMap);
        // 🔥 스케줄 정렬: 사용 시작 시간이 가장 빠른 순서대로(오름차순) 정렬
        groupedStudio.sort((a, b) => new Date(a.usage_start_time).getTime() - new Date(b.usage_start_time).getTime());
      }
      
      setPendingStudioGroups(groupedStudio);

      // 첫 렌더링 시 첫 번째 스케줄 박스는 자동으로 열려있게 설정 (선택사항)
      if (groupedStudio.length > 0 && expandedStudioGroups.length === 0) {
        setExpandedStudioGroups([groupedStudio[0].schedule_id]);
      }
      
      // 3. 외부 반출 승인 대기 리스트
      let erData: any[] = [];
      try {
        const { data: resRental } = await supabase
          .from('equipment_rentals')
          .select('*')
          .eq('status', '대기중')
          .order('created_at', { ascending: true });
        
        if (resRental && resRental.length > 0) {
          const rentalStudentIds = [...new Set(resRental.map(r => r.student_id))];
          const { data: rentalUsersData } = await supabase.from('users').select('name, student_id').in('student_id', rentalStudentIds);
          
          erData = resRental.map(rental => {
            const matchUser = rentalUsersData?.find(u => u.student_id === rental.student_id);
            return {
              ...rental,
              user_name: matchUser?.name || '알 수 없음'
            };
          });
        }
      } catch (e) {}
      setPendingRentalList(erData);

    } catch (error) {
      console.error('대기 목록 데이터 로드 오류:', error);
    }
  };

  // 아코디언 토글 핸들러
  const toggleStudioGroup = (id: number) => {
    setExpandedStudioGroups(prev => 
      prev.includes(id) ? prev.filter(groupId => groupId !== id) : [...prev, id]
    );
  };

  // 승인/거절 처리 핸들러
  const handleUpdateStatus = (type: 'studio' | 'rental', id: number, newStatus: '승인됨' | '거절됨') => {
    const targetName = type === 'studio' ? '스튜디오 예약' : '기자재 반출 예약';
    
    setCustomAlert({
      show: true,
      type: 'confirm',
      message: `해당 ${targetName} 건을 [${newStatus}] 처리하시겠습니까?`,
      onConfirm: async () => {
        const tableName = type === 'studio' ? 'studio_reservations' : 'equipment_rentals';
        const { error } = await supabase.from(tableName).update({ status: newStatus }).eq('id', id);
        
        if (error) {
          setCustomAlert({ show: true, message: '상태 업데이트 중 오류가 발생했습니다.', type: 'alert' });
        } else {
          setCustomAlert({ show: true, message: `성공적으로 ${newStatus} 처리되었습니다.`, type: 'alert' });
          fetchPendingLists(); // 성공 시 새로고침
        }
      }
    });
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

  if (isAuthLoading) return <div className="min-h-screen bg-neutral-950"></div>;
  if (!session || !userInfo) return <div className="min-h-screen bg-neutral-950"></div>;

  // 전체 스튜디오 대기 건수 계산 (모든 그룹의 예약 수 합산)
  const totalStudioPendingCount = pendingStudioGroups.reduce((acc, group) => acc + group.reservations.length, 0);
  const totalPendingCount = totalStudioPendingCount + pendingRentalList.length;

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200 flex flex-col md:flex-row font-sans">
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #171717; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #404040; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525B; }
      `}}/>

      {/* 커스텀 팝업 */}
      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4 text-xl">
              {customAlert.type === 'confirm' ? '❓' : '💡'}
            </div>
            <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <div className="flex gap-3 w-full">
              {customAlert.type === 'confirm' && (
                <button 
                  onClick={() => setCustomAlert({ ...customAlert, show: false })}
                  className="flex-1 py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 font-bold transition"
                >
                  취소
                </button>
              )}
              <button 
                onClick={() => {
                  if (customAlert.onConfirm) customAlert.onConfirm();
                  if (customAlert.type === 'alert') setCustomAlert({ ...customAlert, show: false });
                }}
                className="flex-1 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition shadow-lg shadow-amber-900/20"
              >
                확인
              </button>
            </div>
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
            <Link href="/admin" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 transition whitespace-nowrap shrink-0">📊 관리자 대시보드</Link>
            <Link href="/admin/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 transition whitespace-nowrap shrink-0">📢 공지사항 관리</Link>
            <Link href="/admin/approvals" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-semibold rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 whitespace-nowrap shrink-0 shadow-sm transition flex justify-between group">
              <span>승인 대기 목록</span>
              {totalPendingCount > 0 && (
                <span className="bg-amber-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{totalPendingCount}</span>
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
        
        {/* 헤더 */}
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-neutral-100">승인 대기 목록</h2>
            <p className="text-xs md:text-sm text-neutral-400 mt-1">학생들이 신청한 스튜디오 및 기자재 반출 예약을 검토하고 승인합니다.</p>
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
          
          {/* 2열 그리드 레이아웃 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 items-start">
            
            {/* 좌측: 스튜디오 예약 승인 대기 (그룹핑 적용) */}
            <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
              <div className="flex items-center justify-between mb-5 border-b border-neutral-800 pb-4">
                <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                  <span className="text-lg">🎬</span> 스튜디오 예약 대기
                  <span className="text-xs font-bold bg-indigo-500/10 px-2 py-0.5 rounded-md text-indigo-400 border border-indigo-500/20 ml-2">
                    총 {totalStudioPendingCount}건
                  </span>
                </h3>
              </div>

              <div className="space-y-4">
                {pendingStudioGroups.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl">
                    <span className="text-4xl mb-3 opacity-30">✨</span>
                    <p>현재 스튜디오 승인 대기 건이 없습니다.</p>
                  </div>
                ) : (
                  pendingStudioGroups.map((group) => {
                    const isExpanded = expandedStudioGroups.includes(group.schedule_id);

                    return (
                      <div key={group.schedule_id} className="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden shadow-sm transition hover:border-neutral-700">
                        {/* 스케줄 그룹 헤더 (클릭 시 펼치기/접기) */}
                        <button 
                          onClick={() => toggleStudioGroup(group.schedule_id)}
                          className="w-full p-4 flex items-center justify-between bg-neutral-900/40 hover:bg-neutral-900 border-b border-transparent transition text-left outline-none"
                          style={{ borderBottomColor: isExpanded ? '#262626' : 'transparent' }}
                        >
                          <div className="flex flex-col gap-1.5 pr-4">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-neutral-200 text-sm">{group.schedule_name}</span>
                              <span className="text-[10px] font-bold bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded border border-amber-500/20 whitespace-nowrap">
                                {group.reservations.length}건 대기
                              </span>
                            </div>
                            <span className="text-[11px] text-neutral-500 font-mono">
                              사용: {formatDateTimeClean(group.usage_start_time)} ~ {formatDateTimeClean(group.usage_end_time)}
                            </span>
                          </div>
                          <div className="text-neutral-500 bg-neutral-950 p-2 rounded-full border border-neutral-800">
                            {isExpanded ? (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3 h-3">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
                              </svg>
                            ) : (
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3 h-3">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                              </svg>
                            )}
                          </div>
                        </button>

                        {/* 스케줄별 내부 예약 신청 리스트 */}
                        {isExpanded && (
                          <div className="p-4 space-y-3 bg-neutral-950">
                            {group.reservations.map((item: any, idx: number) => (
                              <div key={item.id} className="p-4 bg-neutral-900/30 border border-neutral-800 rounded-lg flex flex-col gap-3 relative">
                                {/* 선착순 순위 뱃지 (절대 위치) */}
                                <div className="absolute top-4 right-4">
                                  <span className="px-2.5 py-1 text-[10px] font-bold rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shadow-sm">
                                    선착순 {idx + 1}위
                                  </span>
                                </div>

                                <div>
                                  <span className="font-bold text-neutral-200 text-[15px] block mb-1 tracking-tight">
                                    {item.user_name} ({item.student_id})
                                  </span>
                                  {/* 🔥 초 단위까지 표시되는 신청 일시 */}
                                  <span className="text-[11px] text-neutral-500 font-mono">
                                    신청: {formatDateTimeWithSeconds(item.created_at)}
                                  </span>
                                </div>

                                <div className="flex flex-col gap-1.5 text-[11px] text-neutral-400 mt-1">
                                  <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-8">조원:</span> <span className="text-neutral-300 break-keep leading-relaxed">{item.team_members || '없음'}</span></span>
                                  <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-8">장비:</span> <span className="text-neutral-400 break-keep">{item.camera} / {item.extra_equipment_codes || '추가없음'}</span></span>
                                </div>

                                <div className="flex gap-2 mt-2 pt-3 border-t border-neutral-800/50">
                                  <button 
                                    onClick={() => handleUpdateStatus('studio', item.id, '승인됨')}
                                    className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 py-2.5 rounded-lg text-xs font-bold transition"
                                  >
                                    승인
                                  </button>
                                  <button 
                                    onClick={() => handleUpdateStatus('studio', item.id, '거절됨')}
                                    className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 py-2.5 rounded-lg text-xs font-bold transition"
                                  >
                                    거절
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* 우측: 기자재 반출 예약 승인 대기 */}
            <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 md:p-6 flex flex-col shadow-sm">
              <div className="flex items-center justify-between mb-5 border-b border-neutral-800 pb-4">
                <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2">
                  <span className="text-lg">📦</span> 외부 반출 예약 대기
                  <span className="text-xs font-bold bg-emerald-500/10 px-2 py-0.5 rounded-md text-emerald-400 border border-emerald-500/20 ml-2">
                    총 {pendingRentalList.length}건
                  </span>
                </h3>
              </div>

              <div className="space-y-4">
                {pendingRentalList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-xl">
                    <span className="text-4xl mb-3 opacity-30">✨</span>
                    <p>현재 기자재 반출 승인 대기 건이 없습니다.</p>
                  </div>
                ) : (
                  pendingRentalList.map((item) => (
                    <div key={item.id} className="p-5 bg-neutral-950 border border-neutral-800 rounded-xl flex flex-col gap-3 shadow-sm hover:border-neutral-700 transition">
                      <div className="flex justify-between items-start w-full gap-2">
                        <div>
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 shrink-0">반출</span>
                            <span className="font-extrabold text-neutral-200 text-sm break-keep leading-tight">{item.equipment_name || '기자재 이름 없음'}</span>
                          </div>
                          {/* 기자재 신청일시도 초 단위 헬퍼로 통일 적용 */}
                          <span className="text-xs text-neutral-500 block mb-1 font-mono">신청일시: {formatDateTimeWithSeconds(item.created_at)}</span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 text-[11px] text-neutral-400 bg-neutral-900/50 p-3 rounded-lg border border-neutral-800/50">
                        <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-12">신청자:</span> <span className="text-neutral-300 font-medium break-all">{item.user_name} ({item.student_id})</span></span>
                        <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-12">대여기간:</span> <span className="text-neutral-400 break-keep">{item.start_date ? formatDateTimeClean(item.start_date) : '-'} ~ {item.end_date ? formatDateTimeClean(item.end_date) : '-'}</span></span>
                        <span className="flex items-start gap-2"><span className="font-semibold text-neutral-500 shrink-0 w-12">사유:</span> <span className="text-neutral-400 break-keep leading-relaxed">{item.purpose || '미기재'}</span></span>
                      </div>

                      <div className="flex gap-2 mt-2">
                        <button 
                          onClick={() => handleUpdateStatus('rental', item.id, '승인됨')}
                          className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 py-2.5 rounded-lg text-xs font-bold transition"
                        >
                          승인
                        </button>
                        <button 
                          onClick={() => handleUpdateStatus('rental', item.id, '거절됨')}
                          className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 py-2.5 rounded-lg text-xs font-bold transition"
                        >
                          거절
                        </button>
                      </div>
                    </div>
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