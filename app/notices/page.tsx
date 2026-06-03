"use client";

import React, { useEffect, useState } from 'react';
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

export default function NoticeList() {
  const [session, setSession] = useState<any>(null);
  const [notices, setNotices] = useState<any[]>([]);
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState<any>(null);
  const [noticeHistory, setNoticeHistory] = useState<any[]>([]);
  
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: string, type?: 'alert' | 'confirm', onConfirm?: () => void }>({ show: false, message: '' });
  
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
    penaltyEndDate?: string | null;
  } | null>(null);

  const handleLogin = async () => {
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
    window.location.href = '/';
  };

  useEffect(() => {
    if (showPenaltyModal || selectedNotice || customAlert.show) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showPenaltyModal, selectedNotice, customAlert.show]);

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
    let notice = notices.find(n => n.id === id);
    if (!notice) {
      const { data, error } = await supabase.from('notices').select('*').eq('id', id).single();
      if (!error && data) { notice = data; } 
      else { setCustomAlert({ show: true, message: '삭제되었거나 존재하지 않는 게시글입니다.', type: 'alert' }); return; }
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
        return <img key={index} src={url} alt="공지 이미지" className="my-3 rounded-xl border border-[#333538] max-w-full block mx-auto" />;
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
        const userEmail = currentSession.user.email;
    
        const { data: userData, error } = await supabase
          .from('users')
          .select('*')
          .eq('email', userEmail)
          .single();

        if (error || !userData) {
          await supabase.auth.signOut();
          setSession(null);
          setCustomAlert({ show: true, message: '시스템에 등록되지 않은 이메일입니다.\n관리자에게 문의해주세요.', type: 'alert' });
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

        setSession(currentSession);
        fetchNotices();
        fetchMyPenalties(userData.student_id);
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

  const fetchNotices = async () => {
    setLoading(true);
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
      setNotices(sortedData);
    } else {
      setNotices([]);
    }
    setLoading(false);
  };

  const fetchMyPenalties = async (studentId: string) => {
    const { data } = await supabase
      .from('penalties')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    
    setPenaltiesList(data || []);
  };

  let isRestricted = false;
  let restrictedDateString = '';
  if (userInfo?.penaltyEndDate) {
    const endDate = new Date(userInfo.penaltyEndDate);
    if (endDate > new Date()) {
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

  const urgentNotices = notices.filter(n => n.is_urgent);
  const normalNotices = notices.filter(n => !n.is_urgent);
  
  const totalPages = Math.ceil(normalNotices.length / itemsPerPage);
  const paginatedNormalNotices = normalNotices.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative bg-[#131314]" style={{ backgroundImage: "url('/background_login.png')", backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
        <div className="absolute inset-0 bg-[#131314]/80 backdrop-blur-sm"></div>
        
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
                    if (customAlert.type === 'confirm' && customAlert.onConfirm) {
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

        <div className="relative z-10 bg-[#1E1F22] border border-[#333538] p-6 md:p-8 rounded-2xl text-center w-full max-w-lg shadow-2xl">
          <img src="/logo_photo.png" alt="로고" className="h-10 md:h-12 w-auto mx-auto mb-4 opacity-90" />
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
        .scrollbar-hide::-webkit-scrollbar { display: none; }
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
                  if (customAlert.type === 'confirm' && customAlert.onConfirm) {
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

      {showPenaltyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <button onClick={() => setShowPenaltyModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h3 className="text-lg font-bold text-gray-100 mb-1 flex items-center gap-2">⚠️ 패널티 상세 내역</h3>
            <p className="text-xs text-gray-400 mb-4">패널티는 매 학기 초기화됩니다.</p>
            
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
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
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={handleCloseAllNotice}>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <button onClick={handleCloseAllNotice} className="absolute top-4 right-4 text-gray-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-[#131314] rounded-full border border-[#333538]">✕</button>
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
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
          </div>
          
<nav className="grid grid-cols-2 md:flex md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0">
  <Link href="/" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition border border-transparent hover:border-[#333538] break-keep">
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
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">공지사항</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과의 주요 일정 및 안내 사항을 확인하세요.</p>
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

        <div className="w-full max-w-5xl">
          {loading ? (
            <div className="flex justify-center items-center py-20 text-gray-500 text-sm">공지사항을 불러오는 중입니다...</div>
          ) : notices.length === 0 ? (
            <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-12 text-center text-gray-500 flex flex-col items-center">
              <span className="text-4xl mb-3 opacity-50">📭</span>
              <p>등록된 공지사항이 없습니다.</p>
            </div>
          ) : (
            <>
              <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl overflow-hidden shadow-xl divide-y divide-[#333538]">
                <div className="hidden sm:grid grid-cols-5 p-4 bg-[#282A2C] text-xs font-semibold text-gray-400">
                  <div className="col-span-3 text-center">제목</div>
                  <div className="text-center">작성자</div>
                  <div className="text-center">작성일시</div>
                </div>
                
                {urgentNotices.map((notice) => (
                  <button 
                    key={notice.id} 
                    onClick={() => handleOpenNotice(notice)}
                    className="w-full text-left grid grid-cols-1 sm:grid-cols-5 p-4 items-center transition gap-4 sm:gap-0 bg-red-500/5 hover:bg-red-500/10"
                  >
                    <div className="col-span-3 flex items-center gap-3 overflow-hidden">
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 shrink-0">중요</span>
                      <h3 className="text-sm md:text-base font-semibold truncate text-gray-100 flex items-center gap-2">
                        <span className="truncate">{notice.title}</span>
                        {isRecent(notice.created_at) && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
                      </h3>
                    </div>
                    <div className="hidden sm:block text-center text-xs text-gray-400">{notice.author || '관리자'}</div>
                    <div className="hidden sm:block text-center text-xs text-gray-400">{new Date(notice.created_at).toLocaleDateString('ko-KR')}</div>
                    <div className="sm:hidden flex items-center gap-2 text-xs text-gray-500">
                      <span>{new Date(notice.created_at).toLocaleDateString('ko-KR')}</span><span>•</span><span>{notice.author || '관리자'}</span>
                    </div>
                  </button>
                ))}

                {paginatedNormalNotices.map((notice) => (
                  <button 
                    key={notice.id} 
                    onClick={() => handleOpenNotice(notice)}
                    className="w-full text-left grid grid-cols-1 sm:grid-cols-5 p-4 items-center transition gap-4 sm:gap-0 hover:bg-[#282A2C]/50"
                  >
                    <div className="col-span-3 flex items-center gap-3 overflow-hidden">
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400 shrink-0">일반</span>
                      <h3 className="text-sm md:text-base font-semibold truncate text-gray-300 flex items-center gap-2">
                        <span className="truncate">{notice.title}</span>
                        {isRecent(notice.created_at) && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
                      </h3>
                    </div>
                    <div className="hidden sm:block text-center text-xs text-gray-400">{notice.author || '관리자'}</div>
                    <div className="hidden sm:block text-center text-xs text-gray-400">{new Date(notice.created_at).toLocaleDateString('ko-KR')}</div>
                    <div className="sm:hidden flex items-center gap-2 text-xs text-gray-500">
                      <span>{new Date(notice.created_at).toLocaleDateString('ko-KR')}</span><span>•</span><span>{notice.author || '관리자'}</span>
                    </div>
                  </button>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-6">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 rounded-lg bg-[#1E1F22] border border-[#333538] text-sm text-gray-400 hover:bg-[#282A2C] disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    이전
                  </button>
                  <div className="flex gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        className={`w-8 h-8 rounded-lg text-sm font-medium flex items-center justify-center transition ${
                          currentPage === page
                            ? 'bg-[#282A2C] text-gray-100 border border-[#44474A]'
                            : 'bg-[#1E1F22] text-gray-400 border border-[#333538] hover:bg-[#282A2C] hover:text-gray-200'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1.5 rounded-lg bg-[#1E1F22] border border-[#333538] text-sm text-gray-400 hover:bg-[#282A2C] disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    다음
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}