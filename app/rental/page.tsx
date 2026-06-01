"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function RentalReservation() {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  
  const [customAlert, setCustomAlert] = useState<{
    show: boolean;
    message: string;
    type?: 'alert' | 'confirm';
    onConfirm?: () => void;
  }>({ show: false, message: '', type: 'alert' });

  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000); 
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (showPenaltyModal || customAlert.show) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [showPenaltyModal, customAlert.show]);

  const fetchMyPenalties = async (studentId: string) => {
    try {
      const { data } = await supabase.from('penalties').select('*').eq('student_id', studentId).order('created_at', { ascending: false });
      setPenaltiesList(data || []);
    } catch (err) {
      setPenaltiesList([]);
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
        if (userData.student_id) {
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

      {/* 패널티 모달 */}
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

      {/* 왼쪽 사이드바 (기존 유지, 메뉴 하이라이트 위치 변경) */}
      <aside className="w-full md:w-72 bg-[#1E1F22] border-b md:border-b-0 md:border-r border-[#333538] p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
          </div>
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📊 대시보드</Link>
            <Link href="/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📢 공지사항</Link>
            <Link href="/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">📦 기자재 목록</Link>
            <Link href="/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">🏢 스튜디오 예약</Link>
            {/* 🔥 현재 메뉴 하이라이트 처리 */}
            <Link href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] whitespace-nowrap shrink-0">📝 외부 반출 예약</Link>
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

      {/* 메인 콘텐츠 영역 */}
      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        
        {/* 상단 헤더 (기존 동일) */}
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">외부 반출 예약</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과 기자재를 외부로 반출할 때 사용하는 예약 시스템입니다.</p>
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

        {/* 🔥 공사 중 안내 메시지 */}
        <div className="w-full max-w-7xl flex flex-col items-center justify-center p-12 bg-[#1E1F22] border border-[#333538] rounded-2xl min-h-[50vh] text-center shadow-lg">
          <span className="text-6xl mb-6 opacity-90 drop-shadow-md">🚧</span>
          <h3 className="text-xl md:text-2xl font-bold text-gray-100 mb-4">현재 준비 중인 서비스입니다</h3>
          <p className="text-sm md:text-base text-gray-400 leading-relaxed break-keep">
            기자재 외부 반출 예약 시스템은 현재 개발 진행 중에 있습니다.<br/>
            조금만 기다려 주시면 더 편리하고 안정적인 서비스로 찾아오겠습니다!
          </p>
          <Link 
            href="/" 
            className="mt-8 px-6 py-3.5 bg-[#282A2C] hover:bg-[#333538] text-gray-200 font-bold rounded-xl transition border border-[#333538] shadow-md flex items-center gap-2"
          >
            <span>⬅️</span> 대시보드로 돌아가기
          </Link>
        </div>

      </main>
    </div>
  );
}