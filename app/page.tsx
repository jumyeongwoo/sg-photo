"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../lib/supabase';

// 🔥 연관 공지사항 렌더링용 전용 컴포넌트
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
            <span className="text-xs md:text-sm font-medium text-gray-200 group-hover:underline block truncate">{notice.title}</span>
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

export default function Dashboard() {
  const [session, setSession] = useState<any>(null);
  const [rentalsList, setRentalsList] = useState<any[]>([]);
  const [studioRentalsList, setStudioRentalsList] = useState<any[]>([]);
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [noticesList, setNoticesList] = useState<any[]>([]);
  const [loginError, setLoginError] = useState<string>('');
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState<any>(null);
  const [noticeHistory, setNoticeHistory] = useState<any[]>([]);
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
    penaltyEndDate?: string | null;
  } | null>(null);

  useEffect(() => {
    if (showPenaltyModal || selectedNotice) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showPenaltyModal, selectedNotice]);

  const isRecent = (dateString: string) => {
    const noticeDate = new Date(dateString).getTime();
    const now = new Date().getTime();
    return (now - noticeDate) <= 3 * 24 * 60 * 60 * 1000;
  };

  const handleOpenNotice = (notice: any) => {
    setSelectedNotice(notice);
    setNoticeHistory([notice]);
  };

  const handleNoticeLinkClick = async (id: number) => {
    let notice = noticesList.find(n => n.id === id);
    if (!notice) {
      const { data, error } = await supabase.from('notices').select('*').eq('id', id).single();
      if (!error && data) { notice = data; } 
      else { alert('삭제되었거나 존재하지 않는 게시글입니다.'); return; }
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
      handleCloseAllNotice();
    }
  };

  const handleCloseAllNotice = () => {
    setSelectedNotice(null);
    setNoticeHistory([]);
  };

  const renderParsedContent = (content: string) => {
    if (!content) return null;
    const regex = /(\{[^}]+\}|\[게시글:\d+\])/g;
    const parts = content.split(regex);
    
    return parts.map((part, index) => {
      if (!part) return null;
      if (part.startsWith('{') && part.endsWith('}')) {
        const url = part.slice(1, -1);
        return <img key={index} src={url} alt="공지 이미지" className="my-2 rounded-xl border border-[#333538] max-w-full block" />;
      } else if (part.startsWith('[게시글:') && part.endsWith(']')) {
        const id = parseInt(part.replace(/[^0-9]/g, ''), 10);
        return <LinkedNoticeCard key={index} id={id} onLinkClick={handleNoticeLinkClick} isRecent={isRecent} />;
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

  const hasRecentPenalty = penaltiesList.some(p => {
    const penaltyDate = new Date(p.created_at).getTime();
    const now = new Date().getTime();
    return (now - penaltyDate) <= 7 * 24 * 60 * 60 * 1000;
  });

  useEffect(() => {
    const validateSession = async (currentSession: any) => {
      if (currentSession) {
        const userName = currentSession.user.user_metadata.full_name || '';
        const userEmail = currentSession.user.email;
    
        const { data: userData, error } = await supabase
          .from('users')
          .select('*')
          .eq('email', userEmail)
          .single();

        if (error || !userData) {
          await supabase.auth.signOut();
          setSession(null);
          setLoginError('시스템에 등록되지 않은 이메일입니다.\n관리자에게 문의해주세요.');
          setIsAuthLoading(false);
          return;
        }
        
        const gradeNum = String(userData.grade);
        
        setUserInfo({
          prefix: userData.class_name 
            ? `[${gradeNum}학년/${userData.class_name}반] ` 
            : `[${gradeNum}] `,
          name: userData.name,
          studentId: ` (${userData.student_id})`,
          role: userData.role,
          penaltyEndDate: userData.penalty_end_date
        });

        setLoginError('');
        setSession(currentSession);
        
        fetchMyRentals(userData.student_id);
        fetchMyStudioRentals(userData.student_id);
        fetchMyPenalties(userData.student_id);
        fetchLatestNotices();
      } else {
        setSession(null);
        setUserInfo(null);
      }
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      validateSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      validateSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchMyRentals = async (studentId: string) => {
    const { data } = await supabase
      .from('equipment_rentals')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    setRentalsList(data || []);
  };

  const fetchMyStudioRentals = async (studentId: string) => {
    const { data } = await supabase
      .from('studio_reservations')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    setStudioRentalsList(data || []);
  };

  const fetchMyPenalties = async (studentId: string) => {
    const { data } = await supabase
      .from('penalties')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    setPenaltiesList(data || []);
  };

  const fetchLatestNotices = async () => {
    const { data } = await supabase
      .from('notices')
      .select('*')
      .eq('is_hidden', false)
      .order('created_at', { ascending: false });
    
    if (data) {
      const sortedData = [...data].sort((a, b) => {
        if (a.is_urgent && !b.is_urgent) return -1;
        if (!a.is_urgent && b.is_urgent) return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
      setNoticesList(sortedData.slice(0, 7));
    } else {
      setNoticesList([]);
    }
  };

  const handleLogin = async () => {
    setLoginError('');
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account' }
      },
    });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  const handleLogoClick = (e: React.MouseEvent) => {
    e.preventDefault();
    window.location.href = '/';
  };

  let isRestricted = false;
  let restrictedDateString = '';

  if (userInfo?.penaltyEndDate) {
    const endDate = new Date(userInfo.penaltyEndDate);
    const now = new Date();
    if (endDate > now) {
      isRestricted = true;
      restrictedDateString = endDate.toLocaleDateString('ko-KR', {
        year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
      });
    }
  }

  const getRoleBadge = (role: string) => {
    switch (role) {
      case '조교': return "bg-red-500/10 text-red-400 border-red-500/20";
      case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      default: return "bg-green-500/10 text-green-400 border-green-500/20";
    }
  };

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative bg-[#131314]" style={{ backgroundImage: "url('/background_login.png')", backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
        <div className="absolute inset-0 bg-[#131314]/80 backdrop-blur-sm"></div>
        <div className="relative z-10 bg-[#1E1F22] border border-[#333538] p-6 md:p-8 rounded-2xl text-center w-full max-w-md shadow-2xl">
          <img src="/logo_photo.png" alt="로고" className="h-10 md:h-12 w-auto mx-auto mb-4 opacity-90" />
          
          {/* 🔥 앱 이름 (OAuth 동의 화면 일치) */}
          <h1 className="text-xl font-bold text-gray-100 mb-2">신구대학교 사진영상콘텐츠과</h1>
          
          {/* 🔥 앱 목적 설명 (OAuth 필수 요건) */}
          <p className="text-xs text-gray-400 mb-6 md:mb-8 leading-relaxed break-keep">
            본 애플리케이션은 사진영상콘텐츠과 재학생의 원활한 <strong>기자재 대여 및 스튜디오 예약</strong>과 <strong>학과 공지사항 확인</strong>을 목적으로 운영되는 공식 대여 시스템입니다.
          </p>

          {loginError && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex justify-center">
              <p className="text-sm text-red-400 font-medium leading-relaxed whitespace-pre-wrap break-keep text-center">{loginError}</p>
            </div>
          )}
          <button onClick={handleLogin} className="w-full bg-[#282A2C] hover:bg-[#333538] text-gray-200 hover:text-white border border-[#333538] font-medium text-sm py-3 px-4 rounded-xl transition duration-200">
            신구대학교 G-Workspace 계정으로 로그인
          </button>

          {/* 🔥 약관 및 처리방침 링크 (OAuth 심사시 필요) */}
          <div className="mt-6 flex justify-center gap-4 text-[11px] text-gray-500">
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
                <div className="p-5 bg-[#131314] border border-[#333538] rounded-xl text-center">
                  <p className="text-sm text-gray-500">부여된 패널티 내역이 없습니다.</p>
                </div>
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

      {selectedNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={handleCloseAllNotice}>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <button onClick={handleCloseAllNotice} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100 mb-2 pr-6 break-keep flex items-start sm:items-center gap-3 flex-col sm:flex-row">
              {selectedNotice.is_urgent ? (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 shrink-0 mt-1 sm:mt-0">중요</span>
              ) : (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400 shrink-0 mt-1 sm:mt-0">일반</span>
              )}
              <span className="flex items-center gap-2">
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

      <aside className="w-full md:w-72 bg-[#1E1F22] border-b md:border-b-0 md:border-r border-[#333538] p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <a href="/" onClick={handleLogoClick}>
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </a>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <a href="/" onClick={handleLogoClick} className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] whitespace-nowrap shrink-0">📊 대시보드</a>
            <Link href="/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📢 공지사항</Link>
            <a href="/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📦 기자재 목록</a>
            <a href="/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">🏢 스튜디오 예약</a>
            <a href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📝 외부 반출 예약</a>
          </nav>
        </div>

        <div className="bg-[#131314] border border-[#333538] rounded-xl p-5 mt-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-gray-300 font-bold">패널티 현황</span>
            <span className="text-sm text-gray-400 font-medium">누적 {penaltiesList.length}회</span>
          </div>
          {isRestricted && (
            <p className="text-sm font-bold text-red-400 leading-relaxed mt-2 mb-4 break-keep text-center">
              {restrictedDateString}까지<br/>대여 제한
            </p>
          )}
          <button 
            onClick={() => setShowPenaltyModal(true)} 
            className="text-sm font-medium text-gray-400 transition w-full text-left mt-1 py-1 flex items-center justify-between group"
          >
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
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">학생 대시보드</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">오늘의 학과 공지 및 대여 현황을 확인하세요.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로' || userInfo?.role === '근로학생') && (
              <a href="/admin" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-xl hover:bg-yellow-500/20 hover:text-yellow-300 transition shrink-0 flex items-center gap-1">
                <span>⚙️</span><span>관리자</span>
              </a>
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
          <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col min-h-[250px]">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">📢 공지사항</h3>
              <Link href="/notices" className="text-xs text-gray-400 hover:text-gray-200 underline">전체보기</Link>
            </div>
            
            <div className="space-y-3 flex-1 overflow-y-auto pr-1">
              {noticesList.length === 0 ? (
                <div className="h-full flex items-center justify-center text-gray-500 text-sm py-8">등록된 공지사항이 없습니다.</div>
              ) : (
                noticesList.map((notice) => (
                  <button 
                    key={notice.id} 
                    onClick={() => handleOpenNotice(notice)}
                    className={`w-full text-left p-3.5 border rounded-xl flex items-start justify-between gap-4 transition ${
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
                          <span className="text-xs md:text-sm font-medium text-gray-200 hover:underline block truncate">{notice.title}</span>
                          {isRecent(notice.created_at) && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
                        </div>
                        <p className="text-[11px] text-gray-400 mt-1 line-clamp-1 break-keep">
                          {(notice.content || '').replace(/\{([^}]+)\}/g, '').replace(/\[게시글:\d+\]/g, '[연관 공지사항]').trim().split('\n')[0]}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-gray-500 block">{new Date(notice.created_at).toLocaleDateString('ko-KR')}</span>
                      <span className="text-[10px] text-gray-400 block mt-1 font-medium">{notice.author || '관리자'}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-4 flex items-center gap-2">🏢 스튜디오 예약 내역</h3>
              <div className="space-y-3">
                {studioRentalsList.length === 0 ? (
                  <div className="p-6 bg-[#131314] border border-[#333538] rounded-xl text-center"><p className="text-xs md:text-sm text-gray-500">현재 예약 중인 스튜디오 내역이 없습니다.</p></div>
                ) : (
                  studioRentalsList.map((rental) => (
                    <div key={rental.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-[#44474A] transition">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-[#1E1F22] border border-[#333538] rounded-lg flex items-center justify-center text-lg shrink-0">🏢</div>
                        <div>
                          <h4 className="text-xs md:text-sm font-semibold text-gray-200">예약 장소: {rental.studio_name}</h4>
                          <p className="text-[10px] md:text-xs text-gray-500 mt-0.5">목적: {rental.purpose}</p>
                        </div>
                      </div>
                      <div className="text-left sm:text-right w-full sm:w-auto mt-2 sm:mt-0 pt-2 sm:pt-0 border-t sm:border-0 border-[#333538]/50 flex justify-between sm:block">
                        <span className="px-2.5 py-1 text-[10px] md:text-xs font-medium rounded-full bg-[#282A2C] text-gray-300 border border-[#333538]">{rental.status}</span>
                        <p className="text-[10px] md:text-xs text-gray-400 mt-0 sm:mt-1.5 font-medium self-center">예약일: {rental.reservation_date}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-4 flex items-center gap-2">📝 외부 반출 예약 내역</h3>
              <div className="space-y-3">
                {rentalsList.length === 0 ? (
                  <div className="p-6 bg-[#131314] border border-[#333538] rounded-xl text-center"><p className="text-xs md:text-sm text-gray-500">현재 신청하거나 대여 중인 기자재 내역이 없습니다.</p></div>
                ) : (
                  rentalsList.map((rental) => (
                    <div key={rental.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-[#44474A] transition">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-[#1E1F22] border border-[#333538] rounded-lg flex items-center justify-center text-lg shrink-0">📷</div>
                        <div>
                          <h4 className="text-xs md:text-sm font-semibold text-gray-200">신청 장비: {rental.equipment_codes}</h4>
                          <p className="text-[10px] md:text-xs text-gray-500 mt-0.5">조원: {rental.team_members}</p>
                        </div>
                      </div>
                      <div className="text-left sm:text-right w-full sm:w-auto mt-2 sm:mt-0 pt-2 sm:pt-0 border-t sm:border-0 border-[#333538]/50 flex justify-between sm:block">
                        <span className="px-2.5 py-1 text-[10px] md:text-xs font-medium rounded-full bg-[#282A2C] text-gray-300 border border-[#333538]">{rental.status}</span>
                        <p className="text-[10px] md:text-xs text-gray-400 mt-0 sm:mt-1.5 font-medium self-center">시작일: {rental.start_date}</p>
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