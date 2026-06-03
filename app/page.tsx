"use client";

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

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
        notice.is_urgent 
          ? 'bg-red-500/5 hover:bg-red-500/10 border-red-500/20 hover:border-red-500/30' 
          : 'bg-[#131314] hover:bg-[#282A2C] border-[#333538] hover:border-[#44474A]'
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
      <div className="flex items-center gap-3 shrink-0">
         <div className="text-right hidden sm:block">
           <span className="text-[10px] text-gray-500 block">{new Date(notice.created_at).toLocaleDateString('ko-KR')}</span>
           <span className="text-[10px] text-gray-400 block mt-1 font-medium">{notice.author || '관리자'}</span>
         </div>
         <span className="text-[10px] font-bold text-gray-400 bg-[#1E1F22] px-2.5 py-1.5 rounded-lg border border-[#333538] group-hover:text-white transition">이동</span>
      </div>
    </button>
  );
};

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

export default function Dashboard() {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  
  const [notices, setNotices] = useState<any[]>([]);
  const [selectedNotice, setSelectedNotice] = useState<any>(null);
  const [noticeHistory, setNoticeHistory] = useState<any[]>([]);
  
  const [upcomingReservations, setUpcomingReservations] = useState<any[]>([]);
  const [equipmentRentals, setEquipmentRentals] = useState<any[]>([]);

  const [selectedReservationDetail, setSelectedReservationDetail] = useState<any>(null);
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: string, type?: 'alert' | 'confirm', onConfirm?: () => void }>({ show: false, message: '' });

  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000); 
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (showPenaltyModal || customAlert.show || selectedNotice || selectedReservationDetail) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [showPenaltyModal, customAlert.show, selectedNotice, selectedReservationDetail]);

  const isRecent = (dateString: string) => {
    const noticeDate = new Date(dateString).getTime();
    return (now.getTime() - noticeDate) <= 3 * 24 * 60 * 60 * 1000;
  };

  const fetchMyPenalties = async (studentId: string) => {
    try {
      const { data } = await supabase.from('penalties').select('*').eq('student_id', studentId).order('created_at', { ascending: false });
      setPenaltiesList(data || []);
    } catch (err) {
      setPenaltiesList([]);
    }
  };

  const fetchNotices = async () => {
    try {
      const { data } = await supabase
        .from('notices')
        .select('*')
        .eq('is_hidden', false)
        .order('created_at', { ascending: false })
        .limit(5);
      
      if (data) {
        const sortedData = [...data].sort((a, b) => {
          if (a.is_urgent && !b.is_urgent) return -1;
          if (!a.is_urgent && b.is_urgent) return 1;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });
        setNotices(sortedData);
      } else {
        setNotices([]);
      }
    } catch (err) {
      setNotices([]);
    }
  };

  const handleOpenNotice = (notice: any) => {
    setSelectedNotice(notice);
    setNoticeHistory([notice]);
  };

  const fetchNoticeById = async (id: number) => {
    let notice = notices.find(n => n.id === id);
    if (!notice) {
      const { data, error } = await supabase.from('notices').select('*').eq('id', id).single();
      if (!error && data) notice = data;
      else { setCustomAlert({ show: true, message: '존재하지 않거나 삭제된 게시글입니다.', type: 'alert' }); return; }
    }
    setSelectedNotice(notice);
    setNoticeHistory(prev => [...prev, notice]);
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

  const fetchEquipmentRentals = async (studentId: string) => {
    try {
      setEquipmentRentals([]);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchUpcomingReservations = async (studentId: string) => {
    try {
      const { data: resData, error: resError } = await supabase
        .from('studio_reservations')
        .select('*')
        .or(`student_id.eq.${studentId},team_members.ilike.%${studentId}%`);
      
      if (resError) throw resError;
      
      if (!resData || resData.length === 0) {
        setUpcomingReservations([]);
        return;
      }

      const scheduleIds = [...new Set(resData.map(r => r.schedule_id))];
      const { data: schedData, error: schedError } = await supabase
        .from('studio_schedules')
        .select('*')
        .in('id', scheduleIds);
        
      if (schedError) throw schedError;

      const currentTime = new Date().getTime();

      const mergedData = resData.map(r => {
        const scheduleObj = schedData?.find(s => s.id === r.schedule_id);
        return { ...r, studio_schedules: scheduleObj || null };
      }).filter(r => {
        if (!r.studio_schedules) return false;
        const usageEnd = new Date(r.studio_schedules.usage_end_time).getTime();
        return r.status !== '거절됨' && usageEnd > currentTime;
      }).sort((a, b) => {
        const timeA = new Date(a.studio_schedules.usage_start_time).getTime();
        const timeB = new Date(b.studio_schedules.usage_start_time).getTime();
        return timeA - timeB;
      });

      setUpcomingReservations(mergedData);
    } catch (err) {
      console.error('예약 내역 로드 실패:', err);
      setUpcomingReservations([]);
    }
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
        fetchNotices();
        fetchMyPenalties(userData.student_id);
        fetchUpcomingReservations(userData.student_id);
        fetchEquipmentRentals(userData.student_id);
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

  const handleLogin = async () => {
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

  const hasRecentPenalty = penaltiesList.some(p => {
    const penaltyDate = new Date(p.created_at).getTime();
    return (now.getTime() - penaltyDate) <= 7 * 24 * 60 * 60 * 1000;
  });

  const isUserSuspended = userInfo?.penaltyEndDate && new Date(userInfo.penaltyEndDate) > now;
  let restrictedDateString = '';
  if (isUserSuspended) {
    restrictedDateString = new Date(userInfo.penaltyEndDate).toLocaleDateString('ko-KR', {
      year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
    });
  }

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
    const regex = /(\{[^}]+\}|\[게시글:\d+\])/g;
    const parts = content.split(regex);
    
    return parts.map((part, index) => {
      if (!part) return null;
      if (part.startsWith('{') && part.endsWith('}')) {
        const url = part.slice(1, -1);
        return <img key={index} src={url} alt="공지 이미지" className="my-3 rounded-xl border border-[#333538] max-w-full block mx-auto" />;
      } else if (part.startsWith('[게시글:') && part.endsWith(']')) {
        const id = parseInt(part.replace(/[^0-9]/g, ''), 10);
        return <LinkedNoticeCard key={index} id={id} onLinkClick={fetchNoticeById} isRecent={isRecent} />;
      }
      
      let text = part;
      if (index > 0 && (parts[index - 1].startsWith('{') || parts[index - 1].startsWith('[게시글:'))) {
        text = text.replace(/^[ \t]*\r?\n/, '');
      }
      if (index < parts.length - 1 && (parts[index + 1].startsWith('{') || parts[index + 1].startsWith('[게시글:'))) {
        text = text.replace(/\r?\n[ \t]*$/, '');
      }
      
      if (!text) return null;
      return <span key={index}>{text}</span>;
    });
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
                  onClick={() => setCustomAlert({ ...customAlert, show: false })}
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

      {selectedNotice && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => { setSelectedNotice(null); setNoticeHistory([]); }}>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-xl shadow-2xl relative max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <button onClick={() => { setSelectedNotice(null); setNoticeHistory([]); }} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100 mb-2 pr-6 break-keep flex items-start sm:items-center gap-3 flex-col sm:flex-row">
              {selectedNotice.is_urgent ? (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 shrink-0 mt-1 sm:mt-0">중요</span>
              ) : (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400 shrink-0 mt-1 sm:mt-0">일반</span>
              )}
              <span className="flex items-center gap-2 leading-tight">
                {selectedNotice.title}
                {isRecent(selectedNotice.created_at) && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
              </span>
            </h2>
            <div className="flex items-center gap-3 text-xs text-gray-500 pb-4 mb-4 border-b border-[#333538]">
              <span>작성일시: {new Date(selectedNotice.created_at).toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
              <span>작성자: {selectedNotice.author || '관리자'}</span>
            </div>
            
            <div className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap overflow-y-auto flex-1 pr-2 custom-scrollbar">
              {renderParsedContent(selectedNotice.content)}
            </div>
            
            <button onClick={handleBackNotice} className="mt-6 w-full py-3 bg-[#282A2C] hover:bg-[#333538] border border-[#333538] rounded-xl text-sm font-medium text-gray-200 transition">
              {noticeHistory.length > 1 ? '이전 게시글로 돌아가기' : '닫기'}
            </button>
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

      <aside className="w-full md:w-72 bg-[#1E1F22] border-b md:border-b-0 md:border-r border-[#333538] p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          {/* 🔥 로고 아래에 확실한 구분선과 여백을 주어 시각적으로 분리 */}
          <div className="mb-4 md:mb-6 pb-4 md:pb-6 border-b border-[#333538] flex justify-center md:justify-start">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
          </div>
          
          <nav className="grid grid-cols-2 md:flex md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0">
            <Link href="/" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] transition shadow-sm break-keep">
              📊 대시보드
            </Link>
            <Link href="/studio" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition border border-transparent hover:border-[#333538] break-keep">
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
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">대시보드</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">예약된 일정 및 현황을 한눈에 확인하세요.</p>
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
          
          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                <span className="text-lg">📢</span> 공지사항
              </h3>
              <Link href="/notices" className="text-xs font-medium text-blue-400 hover:text-blue-300 transition underline underline-offset-4 shrink-0">
                전체 보기
              </Link>
            </div>
            <div className="space-y-2">
               {notices.length === 0 ? (
                 <div className="py-6 text-center text-gray-500 text-sm border border-dashed border-[#333538] rounded-xl">
                   <p>등록된 공지사항이 없습니다.</p>
                 </div>
               ) : (
                 notices.map(notice => (
                   <button key={notice.id} onClick={() => handleOpenNotice(notice)} className="w-full text-left p-3.5 bg-[#131314] hover:bg-[#282A2C] border border-[#333538] rounded-xl flex justify-between items-center transition group">
                     <div className="flex items-center gap-3 overflow-hidden">
                        {notice.is_urgent ? (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 shrink-0">중요</span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400 shrink-0">일반</span>
                        )}
                        <span className="text-sm font-medium text-gray-200 truncate flex items-center gap-2">
                          <span className="truncate">{notice.title}</span>
                          {isRecent(notice.created_at) && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
                        </span>
                     </div>
                     <span className="text-xs text-gray-500 shrink-0 hidden sm:block">
                       {new Date(notice.created_at).toLocaleDateString('ko-KR')}
                     </span>
                   </button>
                 ))
               )}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
                <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                  <span className="text-lg">🎬</span> 스튜디오 대여
                </h3>
              </div>
              
              <div className="space-y-4 flex-1 overflow-y-auto pr-1 custom-scrollbar max-h-[500px]">
                {upcomingReservations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-gray-500 text-sm py-12 border border-dashed border-[#333538] rounded-xl h-full">
                    <span className="text-4xl mb-3 opacity-50">🏢</span>
                    <p>예정된 스튜디오 대여 일정이 없습니다.</p>
                  </div>
                ) : (
                  upcomingReservations.map(renderReservationCard)
                )}
              </div>
            </section>

            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
                <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                  <span className="text-lg">📦</span> 기자재 대여
                </h3>
              </div>
              
              <div className="space-y-4 flex-1 overflow-y-auto pr-1 custom-scrollbar max-h-[500px]">
                {equipmentRentals.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-gray-500 text-sm py-12 border border-dashed border-[#333538] rounded-xl h-full">
                    <span className="text-4xl mb-3 opacity-50">📦</span>
                    <p>예정된 기자재 대여 일정이 없습니다.</p>
                  </div>
                ) : (
                  equipmentRentals.map(rental => (
                     <div key={rental.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex justify-between items-center shadow-md">
                       <span className="text-sm font-bold text-gray-200">기자재 예약 내역 (개발 연동 필요)</span>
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