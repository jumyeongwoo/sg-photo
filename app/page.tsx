"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean } from '@/lib/utils';
import { useStudentAuth, useLogout } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import StudentPageHeader from '@/components/StudentPageHeader';
import NoticeModal from '@/components/NoticeModal';
import ReservationDetailModal from '@/components/ReservationDetailModal';
import { Megaphone, Camera, Package, LayoutDashboard, Truck } from 'lucide-react';
import Image from 'next/image';

export default function Dashboard() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);
  
  const [notices, setNotices] = useState<any[]>([]);
  const [selectedNotice, setSelectedNotice] = useState<any>(null);
  const [noticeHistory, setNoticeHistory] = useState<any[]>([]);
  
  const [upcomingReservations, setUpcomingReservations] = useState<any[]>([]);
  const [equipmentRentals, setEquipmentRentals] = useState<any[]>([]);
  const [selectedReservationDetail, setSelectedReservationDetail] = useState<any>(null);

  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (userInfo && (userInfo.role === '조교' || userInfo.role === '근로학생')) {
      if (sessionStorage.getItem('viewAsStudent') !== 'true') {
        window.location.href = '/admin';
      }
    }
  }, [userInfo]);

  const isRecent = (dateString: string) => (now.getTime() - new Date(dateString).getTime()) <= 3 * 24 * 60 * 60 * 1000;

  useEffect(() => {
    const fetchNotices = async () => {
      const { data } = await supabase.from('notices').select('*').eq('is_hidden', false).order('created_at', { ascending: false }).limit(5);
      if (data) {
        setNotices([...data].sort((a, b) => {
          if (a.is_urgent !== b.is_urgent) return a.is_urgent ? -1 : 1;
          return b.id - a.id;
        }));
      }
    };
    fetchNotices();
  }, []);

  useEffect(() => {
    if (userInfo?.rawStudentId) {
      const fetchEquipmentRentals = async () => {
        const { data } = await supabase
          .from('equipment_rentals')
          .select('*')
          .or(`student_id.eq.${userInfo.rawStudentId},team_members.ilike.%${userInfo.rawStudentId}%`)
          .in('status', ['대기중', '승인완료'])
          .order('start_date', { ascending: true });
        setEquipmentRentals(data || []);
      };
      fetchEquipmentRentals();
    }
  }, [userInfo]);

  useEffect(() => {
    if (userInfo?.rawStudentId) {
      const fetchUpcomingReservations = async () => {
        const { data: resData } = await supabase
          .from('studio_reservations')
          .select('*')
          .or(`student_id.eq.${userInfo.rawStudentId},team_members.ilike.%${userInfo.rawStudentId}%`);
        if (!resData || resData.length === 0) { setUpcomingReservations([]); return; }

        const { data: schedData } = await supabase
          .from('studio_schedules')
          .select('*')
          .in('id', [...new Set(resData.map(r => r.schedule_id))]);

        const currentTime = new Date().getTime();
        const mergedData = resData
          .map(r => ({ ...r, studio_schedules: schedData?.find(s => s.id === r.schedule_id) || null }))
          .filter(r => r.studio_schedules && r.status !== '거절됨' && new Date(r.studio_schedules.usage_end_time).getTime() > currentTime)
          .sort((a, b) => new Date(a.studio_schedules.usage_start_time).getTime() - new Date(b.studio_schedules.usage_start_time).getTime());

        setUpcomingReservations(mergedData);
      };
      fetchUpcomingReservations();
    }
  }, [userInfo]);

  const handleOpenNotice = (notice: any) => { setSelectedNotice(notice); setNoticeHistory([notice]); };
  
  const fetchNoticeById = async (id: number) => {
    let notice = notices.find(n => n.id === id);
    if (!notice) {
      const { data } = await supabase.from('notices').select('*').eq('id', id).single();
      if (data) notice = data;
    }
    if (notice) { setSelectedNotice(notice); setNoticeHistory(prev => [...prev, notice]); }
  };

  const handleBackNotice = () => {
    if (noticeHistory.length > 1) {
      const newHistory = noticeHistory.slice(0, -1);
      setNoticeHistory(newHistory);
      setSelectedNotice(newHistory[newHistory.length - 1]);
    } else {
      setSelectedNotice(null);
      setNoticeHistory([]);
    }
  };

  const handleLogin = async () => { await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } }}); };
  const handleLogout = useLogout();

  const getReservationStatus = (rental: any, scheduleObj: any) => {
    const usageEnd = scheduleObj?.usage_end_time ? new Date(scheduleObj.usage_end_time).getTime() : 0;
    const isPast = usageEnd > 0 && now.getTime() > usageEnd;
    let statusText = rental.status || '대기중';
    if (statusText === '대기중') statusText = '예약 승인 대기';
    if (statusText === '승인완료') statusText = '예약 승인';
    if (statusText === '거절됨') statusText = '예약 거절';
    if (isPast && (statusText === '예약 승인')) return { text: '사용 완료', colorClass: 'bg-purple-500/10 text-purple-400 border-purple-500/20' };
    if (statusText === '예약 승인 대기') return { text: statusText, colorClass: 'bg-blue-500/10 text-blue-400 border-blue-500/20' };
    if (statusText === '예약 승인') return { text: statusText, colorClass: 'bg-green-500/10 text-green-400 border-green-500/20' };
    if (statusText === '예약 거절') return { text: statusText, colorClass: 'bg-red-500/10 text-red-400 border-red-500/20' };
    return { text: statusText, colorClass: 'bg-neutral-800 text-neutral-400 border-neutral-700' };
  };

  if (isAuthLoading) return (
    <div className="min-h-dvh bg-neutral-950 relative">
      <Image src="/background_login.png" alt="" fill priority quality={55} sizes="100vw" style={{ objectFit: 'cover', objectPosition: 'center' }} />
      <div className="absolute inset-0 bg-neutral-950/80 backdrop-blur-sm" />
    </div>
  );
  if (!session) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-4 relative bg-neutral-950">
        <Image src="/background_login.png" alt="" fill priority quality={55} sizes="100vw" style={{ objectFit: 'cover', objectPosition: 'center' }} />
        <div className="absolute inset-0 bg-neutral-950/80 backdrop-blur-sm z-[1]"></div>
        <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
        <div className="relative z-10 bg-neutral-900 border border-neutral-800 p-6 md:p-8 rounded-xl text-center w-full max-w-lg shadow-2xl">
          <img src="/logo_photo.png" alt="로고" className="h-10 md:h-12 w-auto mx-auto mb-8 opacity-90" />
          <h1 className="text-xl md:text-2xl font-bold text-neutral-100 mb-8 text-balance">신구대학교 사진영상콘텐츠과</h1>
          <button onClick={handleLogin} className="w-full bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white border border-neutral-800 font-medium text-sm md:text-base py-3.5 px-4 rounded-lg transition duration-200 mb-6">
            신구대학교 G-Workspace 계정으로 로그인
          </button>
          <div className="mt-6 flex justify-center gap-4 text-[11px] md:text-xs text-neutral-500">
            <Link href="/privacy" className="hover:text-neutral-300 underline underline-offset-2">개인정보 처리방침</Link>
            <Link href="/terms" className="hover:text-neutral-300 underline underline-offset-2">서비스 이용약관</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-md focus:bg-amber-600 focus:text-white focus:font-bold">본문으로 바로가기</a>
      <StudentSidebar userInfo={userInfo} />

      {selectedNotice && (
        <NoticeModal
          notice={selectedNotice}
          onClose={() => { setSelectedNotice(null); setNoticeHistory([]); }}
          onBack={handleBackNotice}
          onLinkClick={fetchNoticeById}
          isRecent={isRecent}
        />
      )}

      {selectedReservationDetail && (
        <ReservationDetailModal
          rental={selectedReservationDetail}
          userInfo={userInfo}
          onClose={() => setSelectedReservationDetail(null)}
          getReservationStatus={getReservationStatus}
        />
      )}

      <main id="main-content" className="flex-1 p-4 md:p-8 overflow-y-auto custom-scrollbar selection:bg-neutral-800">
        <StudentPageHeader
          title={<><LayoutDashboard className="w-6 h-6 text-neutral-400" />대시보드</>}
          subtitle="예약된 일정 및 현황을 한눈에 확인하세요."
          userInfo={userInfo}
          onLogout={handleLogout}
        />

        <div className="w-full max-w-7xl flex flex-col gap-6 md:gap-8 min-w-0">
          <section className="bg-neutral-900 border-t-2 border-t-amber-500/60 rounded-xl p-5 md:p-6 flex flex-col shadow-lg shadow-black/20">
            <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
              <h3 className="text-base font-semibold text-neutral-100 flex items-center gap-2"><Megaphone className="w-4 h-4 text-amber-400" /> 공지사항</h3>
              <Link href="/notices" className="text-xs text-blue-400 underline">전체 보기</Link>
            </div>
            <div className="space-y-2">
               {notices.length === 0 ? <div className="py-6 text-center text-neutral-500 text-sm border border-dashed border-neutral-800 rounded-lg">등록된 공지사항이 없습니다.</div> : notices.map(notice => (
                 <button key={notice.id} onClick={() => handleOpenNotice(notice)} className="w-full text-left p-3.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-lg flex justify-between items-center transition group">
                   <div className="flex items-center gap-3 min-w-0">
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded shrink-0 ${notice.is_urgent ? 'bg-red-500/20 text-red-400' : 'bg-neutral-800 text-neutral-400'}`}>{notice.is_urgent ? '중요' : '일반'}</span>
                      <span className="text-sm font-medium text-neutral-200 truncate">{notice.title}</span>
                   </div>
                 </button>
               ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
                <h3 className="text-base font-semibold text-neutral-100 flex items-center gap-2"><Camera className="w-4 h-4 text-indigo-400" /> 예약한 스튜디오 대여</h3>
                <Link href="/studio" className="text-xs text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition">예약하기</Link>
              </div>
              <div className="space-y-4 flex-1 overflow-y-auto pr-1 custom-scrollbar max-h-[500px]">
                {upcomingReservations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-neutral-500 text-sm py-12 border border-dashed border-neutral-800 rounded-lg h-full gap-3">
                    <p>진행 예정인 스튜디오 대여 일정이 없습니다.</p>
                    <Link href="/studio" className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition">지금 예약하기</Link>
                  </div>
                ) : upcomingReservations.map(rental => {
                  const scheduleObj = rental.studio_schedules || {};
                  const statusInfo = getReservationStatus(rental, scheduleObj);
                  return (
                    <button key={rental.id} onClick={() => setSelectedReservationDetail(rental)} className="w-full text-left p-4 bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col gap-3">
                      <div className="flex justify-between items-start border-b border-neutral-800/50 pb-3">
                        <h4 className="font-extrabold text-neutral-100 text-balance">{scheduleObj.schedule_name}</h4>
                        <span className={`px-3 py-1.5 text-xs font-bold rounded-md border ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                      </div>
                      <p className="text-xs text-neutral-400 bg-neutral-900 w-fit px-2 py-1 rounded">{formatDateTimeClean(scheduleObj.usage_start_time)} ~ {formatDateTimeClean(scheduleObj.usage_end_time)}</p>
                    </button>
                  )
                })}
              </div>
              <p className="text-[11px] text-neutral-600 mt-3 pt-3 border-t border-neutral-800/50">진행 완료된 예약은 표시되지 않습니다.</p>
            </section>

            <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-4">
                <h3 className="text-base font-semibold text-neutral-100 flex items-center gap-2"><Truck className="w-4 h-4 text-emerald-400" /> 예약한 기자재 대여</h3>
                <Link href="/rental" className="text-xs text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition">예약하기</Link>
              </div>
              <div className="space-y-4 flex-1 overflow-y-auto pr-1 custom-scrollbar max-h-[500px]">
                {equipmentRentals.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-neutral-500 text-sm py-12 border border-dashed border-neutral-800 rounded-lg h-full gap-3">
                    <p>진행 예정인 기자재 대여 일정이 없습니다.</p>
                    <Link href="/rental" className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition">지금 예약하기</Link>
                  </div>
                ) : equipmentRentals.map(rental => {
                  const isApproved = rental.status === '승인완료';
                  return (
                    <div key={rental.id} className="p-4 bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col gap-2 hover:border-neutral-700 transition">
                      <div className="flex justify-between items-start border-b border-neutral-800/50 pb-2.5 gap-2">
                        <h4 className="font-bold text-neutral-100 text-sm break-keep line-clamp-2">{rental.equipment_codes || '기자재 미지정'}</h4>
                        <span className={`text-xs font-bold shrink-0 ${isApproved ? 'text-green-400' : 'text-blue-400'}`}>
                          {isApproved ? '예약 승인' : '승인 대기'}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-400 bg-neutral-900 w-fit px-2 py-1 rounded">
                        {rental.start_date ? formatDateTimeClean(rental.start_date) : '-'} ~ {rental.end_date ? formatDateTimeClean(rental.end_date) : '-'}
                      </p>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-neutral-600 mt-3 pt-3 border-t border-neutral-800/50">진행 완료된 대여는 표시되지 않습니다.</p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}