"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { formatDateTimeClean, getRoleBadge } from '@/lib/utils';
import { useStudentAuth } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';

// 연관 공지사항 렌더링용 전용 컴포넌트
const LinkedNoticeCard = ({ id, onLinkClick, isRecent }: { id: number, onLinkClick: (id: number) => void, isRecent: (date: string) => boolean }) => {
  const [notice, setNotice] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchNotice = async () => {
      const { data } = await supabase.from('notices').select('*').eq('id', id).single();
      if (data) setNotice(data);
      setLoading(false);
    };
    fetchNotice();
  }, [id]);

  if (loading) return <div className="w-full p-4 my-2 bg-[#131314] border border-[#333538] rounded-xl text-center text-xs text-gray-500 animate-pulse">게시글을 불러오는 중...</div>;
  if (!notice) return null;

  return (
    <button
      onClick={() => onLinkClick(id)}
      className={`w-full text-left p-3.5 my-2 border rounded-xl flex items-start justify-between gap-4 transition group ${
        notice.is_urgent ? 'bg-red-500/5 hover:bg-red-500/10 border-red-500/20 hover:border-red-500/30' : 'bg-[#131314] hover:bg-[#282A2C] border-[#333538] hover:border-[#44474A]'
      }`}
    >
      <div className="flex items-start gap-3 overflow-hidden">
        {notice.is_urgent ? (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 mt-0.5 shrink-0">중요</span>
        ) : (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400 mt-0.5 shrink-0">일반</span>
        )}
        <div className="overflow-hidden">
          <div className="flex items-center gap-2">
            <span className="text-xs md:text-sm font-medium text-gray-200 block truncate">{notice.title}</span>
            {isRecent(notice.created_at) && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
          </div>
          <p className="text-[11px] text-gray-400 mt-1 line-clamp-1 break-keep">
            {(notice.content || '').replace(/\{([^}]+)\}/g, '').replace(/\[게시글:\d+\]/g, '[연관 공지사항]').trim().split('\n')[0]}
          </p>
        </div>
      </div>
    </button>
  );
};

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

  const isRecent = (dateString: string) => (now.getTime() - new Date(dateString).getTime()) <= 3 * 24 * 60 * 60 * 1000;

  useEffect(() => {
    const fetchNotices = async () => {
      const { data } = await supabase.from('notices').select('*').eq('is_hidden', false).order('created_at', { ascending: false }).limit(5);
      if (data) {
        setNotices([...data].sort((a, b) => {
          if (a.is_urgent && !b.is_urgent) return -1;
          if (!a.is_urgent && b.is_urgent) return 1;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }));
      }
    };
    fetchNotices();
  }, []);

  useEffect(() => {
    if (userInfo?.rawStudentId) {
      const fetchUpcomingReservations = async () => {
        const { data: resData } = await supabase.from('studio_reservations').select('*').or(`student_id.eq.${userInfo.rawStudentId},team_members.ilike.%${userInfo.rawStudentId}%`);
        if (!resData || resData.length === 0) return;

        const { data: schedData } = await supabase.from('studio_schedules').select('*').in('id', [...new Set(resData.map(r => r.schedule_id))]);
        const currentTime = new Date().getTime();

        const mergedData = resData.map(r => ({ ...r, studio_schedules: schedData?.find(s => s.id === r.schedule_id) || null }))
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
  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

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

  const renderParsedContent = (content: string) => {
    if (!content) return null;
    return content.split(/(\{[^}]+\}|\[게시글:\d+\])/g).map((part, index) => {
      if (part.startsWith('{') && part.endsWith('}')) return <img key={index} src={part.slice(1, -1)} alt="이미지" className="my-3 rounded-xl border border-[#333538] max-w-full block mx-auto" />;
      if (part.startsWith('[게시글:') && part.endsWith(']')) return <LinkedNoticeCard key={index} id={parseInt(part.replace(/[^0-9]/g, ''), 10)} onLinkClick={fetchNoticeById} isRecent={isRecent} />;
      return <span key={index}>{part}</span>;
    });
  };

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;
  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative bg-[#131314]" style={{ backgroundImage: "url('/background_login.png')", backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
        <div className="absolute inset-0 bg-[#131314]/80 backdrop-blur-sm"></div>
        <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
        <div className="relative z-10 bg-[#1E1F22] border border-[#333538] p-6 md:p-8 rounded-2xl text-center w-full max-w-lg shadow-2xl">
          <img src="/logo_photo.png" alt="로고" className="h-10 md:h-12 w-auto mx-auto mb-8 opacity-90" />
          <h1 className="text-xl md:text-2xl font-bold text-gray-100 mb-8">신구대학교 사진영상콘텐츠과</h1>
          <button onClick={handleLogin} className="w-full bg-[#282A2C] hover:bg-[#333538] text-gray-200 hover:text-white border border-[#333538] font-medium text-sm md:text-base py-3.5 px-4 rounded-xl transition duration-200 mb-6">
            신구대학교 G-Workspace 계정으로 로그인
          </button>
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
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <StudentSidebar userInfo={userInfo} />

      {selectedNotice && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => { setSelectedNotice(null); setNoticeHistory([]); }}>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-xl shadow-2xl relative max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <button onClick={() => { setSelectedNotice(null); setNoticeHistory([]); }} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100 mb-2 pr-6 break-keep flex items-center gap-3">
              {selectedNotice.is_urgent ? <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400">중요</span> : <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400">일반</span>}
              {selectedNotice.title}
            </h2>
            <div className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap overflow-y-auto flex-1 pr-2 custom-scrollbar mt-4">
              {renderParsedContent(selectedNotice.content)}
            </div>
            <button onClick={handleBackNotice} className="mt-6 w-full py-3 bg-[#282A2C] border border-[#333538] rounded-xl text-sm font-medium text-gray-200 transition">닫기</button>
          </div>
        </div>
      )}

      {selectedReservationDetail && (() => {
        const rental = selectedReservationDetail;
        const scheduleObj = rental.studio_schedules ? (Array.isArray(rental.studio_schedules) ? rental.studio_schedules[0] : rental.studio_schedules) : null;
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
                    <span className="px-3 py-1.5 text-xs bg-[#282A2C] border border-[#333538] rounded-md text-blue-400 font-extrabold shrink-0">{rental.studio_room || '호실 없음'}</span>
                    <h4 className="text-xl md:text-2xl font-extrabold text-gray-100">{scheduleObj?.schedule_name || '알 수 없는 스케줄'}</h4>
                  </div>
                  <p className="text-xs md:text-sm text-gray-400 bg-[#131314] w-fit px-3 py-1.5 rounded border border-[#333538]">
                    {formatDateTimeClean(scheduleObj?.usage_start_time)} ~ {formatDateTimeClean(scheduleObj?.usage_end_time)}
                  </p>
                </div>
                <div className="flex items-center justify-between bg-[#131314] p-4 md:p-5 rounded-xl border border-[#333538]">
                  <span className="text-sm text-gray-400 font-medium">예약 상태</span>
                  <span className={`px-4 py-2 text-sm font-bold rounded-lg border ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                </div>
                <div className="flex flex-col gap-5 text-sm md:text-base text-gray-300 bg-[#131314] p-5 md:p-6 rounded-xl border border-[#333538]">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 border-b border-[#333538]/50 pb-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">👑 예약 대표자</span>
                    <span className="font-bold text-gray-200">{isOwner ? `${userInfo?.name}(${rental.student_id})` : `학번: ${rental.student_id}`}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 border-b border-[#333538]/50 pb-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">👥 추가 인원</span>
                    <span className="text-gray-200">{rental.team_members || '없음'}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 border-b border-[#333538]/50 pb-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">📷 카메라 기종</span>
                    <span className="text-gray-200 font-semibold">{rental.camera || '미기입'}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 border-b border-[#333538]/50 pb-4">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">📦 추가 기자재</span>
                    <span className="text-gray-200">{rental.extra_equipment_codes || '없음'}</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2">
                    <span className="text-gray-500 w-[100px] shrink-0 font-medium">📝 추가사항</span>
                    <span className="text-gray-200">{rental.memo || '없음'}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedReservationDetail(null)} className="w-full py-4 mt-6 bg-[#282A2C] hover:bg-[#333538] text-gray-200 font-bold rounded-xl transition border border-[#333538]">닫기</button>
            </div>
          </div>
        );
      })()}

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div><h2 className="text-xl md:text-2xl font-bold text-gray-100">대시보드</h2><p className="text-xs md:text-sm text-gray-400 mt-1">예약된 일정 및 현황을 한눈에 확인하세요.</p></div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로' || userInfo?.role === '근로학생') && (<Link href="/admin" className="px-3 py-2 text-xs font-bold text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-xl">⚙️ 관리자</Link>)}
            <div className="bg-[#1E1F22] border border-[#333538] px-3 py-2 rounded-xl flex items-center space-x-3"><span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '학생')}`}>{userInfo?.role || '학생'}</span><span className="text-xs md:text-sm font-medium text-gray-300">{userInfo?.prefix}<span className="font-bold text-gray-100">{userInfo?.name}</span>{userInfo?.studentId}</span></div>
            <button onClick={handleLogout} className="px-3 py-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl">로그아웃</button>
          </div>
        </header>

        <div className="w-full max-w-7xl flex flex-col gap-6 md:gap-8 min-w-0">
          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4"><h3 className="text-base font-semibold text-gray-100">📢 공지사항</h3><Link href="/notices" className="text-xs text-blue-400 underline">전체 보기</Link></div>
            <div className="space-y-2">
               {notices.length === 0 ? <div className="py-6 text-center text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl">등록된 공지사항이 없습니다.</div> : notices.map(notice => (
                 <button key={notice.id} onClick={() => handleOpenNotice(notice)} className="w-full text-left p-3.5 bg-[#131314] hover:bg-[#282A2C] border border-[#333538] rounded-xl flex justify-between items-center transition">
                   <div className="flex items-center gap-3">
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded ${notice.is_urgent ? 'bg-red-500/20 text-red-400' : 'bg-zinc-800 text-gray-400'}`}>{notice.is_urgent ? '중요' : '일반'}</span>
                      <span className="text-sm font-medium text-gray-200">{notice.title}</span>
                   </div>
                 </button>
               ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <h3 className="text-base font-semibold text-gray-100 mb-4 border-b border-[#333538] pb-4">🎬 스튜디오 대여</h3>
              <div className="space-y-4 flex-1 overflow-y-auto pr-1 custom-scrollbar max-h-[500px]">
                {upcomingReservations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-gray-500 text-sm py-12 border border-dashed border-[#333538] rounded-xl h-full"><p>예정된 스튜디오 대여 일정이 없습니다.</p></div>
                ) : upcomingReservations.map(rental => {
                  const scheduleObj = rental.studio_schedules || {};
                  const statusInfo = getReservationStatus(rental, scheduleObj);
                  return (
                    <button key={rental.id} onClick={() => setSelectedReservationDetail(rental)} className="w-full text-left p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-3">
                      <div className="flex justify-between items-start border-b border-[#333538]/50 pb-3">
                        <h4 className="font-extrabold text-gray-100">{scheduleObj.schedule_name}</h4>
                        <span className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${statusInfo.colorClass}`}>{statusInfo.text}</span>
                      </div>
                      <p className="text-xs text-gray-400 bg-[#1E1F22] w-fit px-2 py-1 rounded">{formatDateTimeClean(scheduleObj.usage_start_time)} ~ {formatDateTimeClean(scheduleObj.usage_end_time)}</p>
                    </button>
                  )
                })}
              </div>
            </section>
            
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <h3 className="text-base font-semibold text-gray-100 mb-4 border-b border-[#333538] pb-4">📦 기자재 대여</h3>
              <div className="flex flex-col items-center justify-center text-gray-500 text-sm py-12 border border-dashed border-[#333538] rounded-xl h-full"><p>예정된 기자재 대여 일정이 없습니다.</p></div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}