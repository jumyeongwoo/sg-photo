"use client";

import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Dashboard() {
  const [session, setSession] = useState<any>(null);
  const [rentalsList, setRentalsList] = useState<any[]>([]);
  const [loginError, setLoginError] = useState<string>('');
  
  // 🔥 추가: 로그인 정보를 확인하는 중인지 체크하는 상태 (처음엔 무조건 true)
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
  } | null>(null);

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
          setIsAuthLoading(false); // 검사 완료
          return;
        }
        
        const gradeNum = String(userData.grade);
        
        setUserInfo({
          prefix: userData.class_name 
            ? `[${gradeNum}학년/${userData.class_name}반] ` 
            : `[${gradeNum}] `,
          name: userData.name,
          studentId: ` (${userData.student_id})`,
          role: userData.role
        });

        setLoginError('');
        setSession(currentSession);
        fetchMyRentals(userData.student_id);
      } else {
        setSession(null);
        setUserInfo(null);
      }
      setIsAuthLoading(false); // 검사 완료 (로그인이 되어있든 안 되어있든 로딩을 끝냄)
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

  const handleLogin = async () => {
    setLoginError('');
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: {
          prompt: 'select_account',
        }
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

  // 🔥 추가: 로그인 정보를 확인하는 중일 때는 부드러운 배경색만 띄워서 깜빡임 방지
  if (isAuthLoading) {
    return <div className="min-h-screen bg-[#131314]"></div>;
  }

  // 로그인이 안 되어있을 때만 로그인 창 표시
  if (!session) {
    return (
      <div 
        className="min-h-screen flex items-center justify-center p-4 relative bg-[#131314]"
        style={{ 
          backgroundImage: "url('/background_login.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat'
        }}
      >
        <div className="absolute inset-0 bg-[#131314]/80 backdrop-blur-sm"></div>

        <div className="relative z-10 bg-[#1E1F22] border border-[#333538] p-6 md:p-8 rounded-2xl text-center w-full max-w-md shadow-2xl">
          <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과 로고" className="h-10 md:h-12 w-auto mx-auto mb-6 md:mb-8 opacity-90" />
          
          {loginError && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex justify-center">
              <p className="text-sm text-red-400 font-medium leading-relaxed whitespace-pre-wrap break-keep text-center">
                {loginError}
              </p>
            </div>
          )}

          <button 
            onClick={handleLogin} 
            className="w-full bg-[#282A2C] hover:bg-[#333538] text-gray-200 hover:text-white border border-[#333538] font-medium text-sm py-3 px-4 rounded-xl transition duration-200">
            신구대학교 G-Workspace 계정으로 로그인
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      
      <aside className="w-full md:w-64 bg-[#1E1F22] border-b md:border-b-0 md:border-r border-[#333538] p-4 md:p-6 flex flex-col justify-between shrink-0 z-10">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <a href="/" onClick={handleLogoClick}>
              <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과 로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </a>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <a href="/" onClick={handleLogoClick} className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] whitespace-nowrap shrink-0">
              📊 대시보드
            </a>
            <a href="#" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📢 학과 공지사항
            </a>
            <a href="/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📦 기자재 목록
            </a>
            <a href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📝 외부 반출 예약
            </a>
            <a href="/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              🏢 스튜디오 예약
            </a>
          </nav>
        </div>

        <div className="hidden md:block bg-[#131314] border border-[#333538] rounded-xl p-4 mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500">내 이용 권한</span>
            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-green-500/10 text-green-400 border border-green-500/20">
              {userInfo?.role || '학생'}
            </span>
          </div>
          <p className="text-sm font-medium text-gray-300">이용 제한 없음</p>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">학생 대시보드</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">오늘의 학과 공지 및 대여 현황을 확인하세요.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
            
            {(userInfo?.role === '조교' || userInfo?.role === '근로') && (
              <a 
                href="/admin" 
                className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-gray-300 bg-[#282A2C] border border-[#333538] rounded-xl hover:bg-[#333538] hover:text-white transition shrink-0 flex items-center gap-1"
              >
                <span>⚙️</span>
                <span>관리자</span>
              </a>
            )}

            <div className="bg-[#1E1F22] border border-[#333538] px-3 md:px-4 py-2 rounded-xl flex items-center space-x-2 truncate">
              <div className="w-2 h-2 rounded-full bg-green-500 shrink-0"></div>
              <span className="text-xs md:text-sm font-medium text-gray-300 truncate">
                {userInfo ? (
                  <>
                    {userInfo.prefix}
                    <span className="font-bold text-gray-100">{userInfo.name}</span>
                    {userInfo.studentId}
                  </>
                ) : '사용자'}
              </span>
            </div>
            
            <button 
              onClick={handleLogout}
              className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0">
              로그아웃
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 md:gap-8">
          <div className="xl:col-span-2 space-y-6 md:space-y-8">
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm md:text-base font-semibold text-gray-100 flex items-center gap-2">📢 학과 주요 공지사항</h3>
              </div>
              <div className="space-y-3">
                <div className="p-3.5 bg-red-500/5 border border-red-500/10 rounded-xl flex items-start gap-3">
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 mt-0.5 shrink-0">긴급</span>
                  <div>
                    <p className="text-xs md:text-sm font-medium text-gray-200">이번 주 금요일 전체 스튜디오 실습실 바닥 왁스 작업으로 사용 제한</p>
                    <span className="text-[10px] md:text-xs text-gray-500 block mt-1">관리자 • 2시간 전</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-4 flex items-center gap-2">📦 나의 예약 및 대여 내역</h3>
              <div className="space-y-3">
                {rentalsList.length === 0 ? (
                  <div className="p-6 bg-[#131314] border border-[#333538] rounded-xl text-center">
                    <p className="text-xs md:text-sm text-gray-500">현재 신청하거나 대여 중인 기자재 내역이 없습니다.</p>
                  </div>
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
                        <span className="px-2.5 py-1 text-[10px] md:text-xs font-medium rounded-full bg-[#282A2C] text-gray-300 border border-[#333538]">
                          {rental.status}
                        </span>
                        <p className="text-[10px] md:text-xs text-gray-400 mt-0 sm:mt-1.5 font-medium self-center">시작일: {rental.start_date}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <div className="space-y-6 md:space-y-8">
            <section className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-5 md:p-6">
              <h3 className="text-sm md:text-base font-semibold text-gray-100 mb-2">⚡ 빠른 예약하기</h3>
              <p className="text-[10px] md:text-xs text-gray-400 mb-4 leading-relaxed">원하는 기자재나 촬영용 스튜디오 슬롯을 신속하게 신청할 수 있습니다.</p>
              <div className="space-y-3">
                <button className="w-full bg-[#282A2C] hover:bg-[#333538] text-gray-200 hover:text-white border border-[#333538] font-medium text-xs md:text-sm py-3 px-4 rounded-xl transition duration-200">
                  📦 기자재 반출 신청
                </button>
                <button className="w-full bg-[#131314] hover:bg-[#282A2C] text-gray-300 hover:text-gray-100 font-medium text-xs md:text-sm py-3 px-4 rounded-xl transition border border-[#333538]">
                  🏢 스튜디오 시설 신청
                </button>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}