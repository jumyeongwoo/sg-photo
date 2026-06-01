"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function AdminDashboard() {
  const [session, setSession] = useState<any>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: string, onConfirm?: () => void }>({ show: false, message: '' });

  useEffect(() => {
    const validateSession = async (currentSession: any) => {
      if (!currentSession) {
        window.location.href = '/';
        return;
      }

      const userEmail = currentSession.user.email;
      const { data: userData, error } = await supabase.from('users').select('*').eq('email', userEmail).single();

      if (error || !userData) {
        await supabase.auth.signOut();
        setSession(null);
        setCustomAlert({ 
          show: true, 
          message: '시스템에 등록되지 않은 이메일입니다.',
          onConfirm: () => { window.location.href = '/'; }
        });
        setIsAuthLoading(false);
        return;
      }

      if (userData.role !== '조교' && userData.role !== '근로' && userData.role !== '근로학생') {
        setCustomAlert({ 
          show: true, 
          message: '관리자 페이지에 접근할 권한이 없습니다.',
          onConfirm: () => { window.location.href = '/'; }
        });
        setIsAuthLoading(false);
        return;
      }
      
      const gradeNum = String(userData.grade || '');
      setUserInfo({
        prefix: userData.class_name ? `[${gradeNum}학년/${userData.class_name}반] ` : `[${gradeNum}] `,
        name: userData.name || '사용자',
        studentId: ` (${userData.student_id || ''})`,
        role: userData.role || '조교',
      });

      setSession(currentSession);
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => { validateSession(session); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { validateSession(session); });
    return () => subscription.unsubscribe();
  }, []);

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

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  if (!session || !userInfo) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#131314]">
        {customAlert.show && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-[#282A2C] border border-[#333538] rounded-full flex items-center justify-center mb-4 text-xl">⚠️</div>
              <p className="text-base text-gray-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
              <button 
                onClick={() => {
                  setCustomAlert({ ...customAlert, show: false });
                  if (customAlert.onConfirm) customAlert.onConfirm();
                }}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
              >
                확인
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    // 🔥 메인 배경은 학생 화면과 동일한 검은색(#131314)
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      
      {/* 팝업 오버레이 */}
      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-[#282A2C] border border-[#333538] rounded-full flex items-center justify-center mb-4 text-xl">💡</div>
            <p className="text-base text-gray-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <button 
              onClick={() => {
                setCustomAlert({ ...customAlert, show: false });
                if (customAlert.onConfirm) customAlert.onConfirm();
              }}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
            >
              확인
            </button>
          </div>
        </div>
      )}

      {/* 🔥 관리자 전용 옐로우 사이드바 */}
      <aside className="w-full md:w-72 bg-yellow-400 border-b md:border-b-0 md:border-r border-yellow-500 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <Link href="/admin">
              {/* 밝은 노란색 배경에서 로고가 잘 보이도록 brightness-0(검은색 렌더링) 처리 */}
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer brightness-0" />
            </Link>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/admin" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg bg-yellow-500 text-black border border-yellow-600 whitespace-nowrap shrink-0 shadow-sm">📊 관리자 대시보드</Link>
            <Link href="/admin/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-yellow-900 hover:bg-yellow-500 hover:text-black transition whitespace-nowrap shrink-0">📢 공지사항 관리</Link>
            <Link href="/admin/approvals" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-yellow-900 hover:bg-yellow-500 hover:text-black transition whitespace-nowrap shrink-0 flex justify-between">
              <span>승인 대기 목록</span>
              <span className="bg-red-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">3</span>
            </Link>
            <Link href="/admin/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-yellow-900 hover:bg-yellow-500 hover:text-black transition whitespace-nowrap shrink-0">📦 기자재 관리</Link>
            <Link href="/admin/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-yellow-900 hover:bg-yellow-500 hover:text-black transition whitespace-nowrap shrink-0">🏢 스튜디오 예약 관리</Link>
            <Link href="/admin/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-yellow-900 hover:bg-yellow-500 hover:text-black transition whitespace-nowrap shrink-0">📝 외부 반출 예약 관리</Link>
            <Link href="/admin/users" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-bold rounded-lg text-yellow-900 hover:bg-yellow-500 hover:text-black transition whitespace-nowrap shrink-0">👥 사용자 및 패널티 관리</Link>
          </nav>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        
        {/* 헤더 */}
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">관리자 대시보드</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과 시스템의 전반적인 현황을 관리하고 모니터링합니다.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
            
            {/* 🔥 버튼 텍스트 변경: 학생 화면 -> 학생 */}
            <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 border border-blue-500/20 rounded-xl hover:bg-blue-500/20 hover:text-blue-300 transition shrink-0 flex items-center gap-1.5">
              <span>🎓</span><span>학생</span>
            </Link>

            <div className="bg-[#1E1F22] border border-[#333538] px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
              <span className="text-xs md:text-sm font-medium text-gray-300 truncate">
                {userInfo ? <>{userInfo.prefix}<span className="font-bold text-gray-100">{userInfo.name}</span>{userInfo.studentId}</> : '관리자'}
              </span>
            </div>
            <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0">
              로그아웃
            </button>
          </div>
        </header>

        <div className="w-full max-w-7xl flex flex-col gap-6 md:gap-8 min-w-0">
          
          {/* 요약 통계 카드 영역 (학생 폼 디자인과 일치하는 다크 테마) */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            <div className="bg-[#1E1F22] border border-[#333538] p-5 rounded-2xl flex flex-col">
              <span className="text-xs font-bold text-gray-400 mb-2">신규 가입 대기</span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-extrabold text-blue-400">1</span>
                <span className="text-sm font-medium text-gray-500 mb-1">건</span>
              </div>
            </div>
            <div className="bg-[#1E1F22] border border-[#333538] p-5 rounded-2xl flex flex-col">
              <span className="text-xs font-bold text-gray-400 mb-2">스튜디오 승인 대기</span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-extrabold text-amber-400">2</span>
                <span className="text-sm font-medium text-gray-500 mb-1">건</span>
              </div>
            </div>
            <div className="bg-[#1E1F22] border border-[#333538] p-5 rounded-2xl flex flex-col">
              <span className="text-xs font-bold text-gray-400 mb-2">기자재 반출 대기</span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-extrabold text-emerald-400">0</span>
                <span className="text-sm font-medium text-gray-500 mb-1">건</span>
              </div>
            </div>
            <div className="bg-[#1E1F22] border border-[#333538] p-5 rounded-2xl flex flex-col">
              <span className="text-xs font-bold text-gray-400 mb-2">연체/미납/패널티 발생</span>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-extrabold text-red-400">3</span>
                <span className="text-sm font-medium text-gray-500 mb-1">건</span>
              </div>
            </div>
          </section>

          {/* 메인 2열 그리드 레이아웃 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
                <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                  <span className="text-lg">⏳</span> 최근 승인 대기 목록
                </h3>
                <Link href="/admin/approvals" className="text-xs font-medium text-blue-400 hover:text-blue-300 transition underline underline-offset-4">
                  모두 보기
                </Link>
              </div>
              
              <div className="space-y-3 flex-1">
                {/* 프리뷰용 더미 데이터 */}
                <div className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-2">
                  <div className="flex justify-between items-center">
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">스튜디오 대기</span>
                    <span className="text-[10px] text-gray-500">방금 전</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gray-200">김학생(20261111) 외 2명</span>
                  </div>
                  <p className="text-xs text-gray-400">A스튜디오 (오전 10:00 ~ 12:00) 예약 신청</p>
                </div>
                
                <div className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-2">
                  <div className="flex justify-between items-center">
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">신규 가입</span>
                    <span className="text-[10px] text-gray-500">2시간 전</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gray-200">이신입(20262222)</span>
                  </div>
                  <p className="text-xs text-gray-400">신규 계정 가입 승인 요청</p>
                </div>
              </div>
            </section>

            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-[#333538] pb-4">
                <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">
                  <span className="text-lg">📢</span> 최근 등록한 공지사항
                </h3>
                <Link href="/admin/notices" className="text-xs font-medium text-blue-400 hover:text-blue-300 transition underline underline-offset-4">
                  공지 관리
                </Link>
              </div>
              
              <div className="flex flex-col items-center justify-center text-gray-500 text-sm py-12 border border-dashed border-[#333538] rounded-xl h-full bg-[#131314]">
                <span className="text-4xl mb-3 opacity-50">✍️</span>
                <p className="text-center text-gray-400">현재 등록된 공지사항 데이터를<br/>이곳에서 바로 확인하고 수정할 수 있습니다.</p>
              </div>
            </section>

          </div>
        </div>
      </main>
    </div>
  );
}