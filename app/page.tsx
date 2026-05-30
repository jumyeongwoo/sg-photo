"use client";

import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Dashboard() {
  const [session, setSession] = useState<any>(null);
  const [rentalsList, setRentalsList] = useState<any[]>([]);
  const [loginError, setLoginError] = useState<string>('');
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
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
          return;
        }
        
        const gradeNum = String(userData.grade).replace(/[^0-9]/g, '');
        
        setUserInfo({
          prefix: userData.class_name 
            ? `[${gradeNum}학년/${userData.class_name}반] ` 
            : `[${gradeNum}] `,
          name: userData.name,
          studentId: ` (${userData.student_id})`
        });

        setLoginError('');
        setSession(currentSession);
        fetchMyRentals(userData.student_id);
      } else {
        setSession(null);
        setUserInfo(null);
      }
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
      },
    });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  // 🎨 로그인 화면 부분: 배경 이미지와 오버레이(필름 효과) 추가
  if (!session) {
    return (
      <div 
        className="min-h-screen flex items-center justify-center p-4 relative"
        style={{ 
          backgroundImage: "url('/background_login.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat'
        }}
      >
        {/* 배경을 살짝 어둡게 누르고 블러 처리해주는 오버레이 (가독성 향상) */}
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>

        {/* 로그인 박스 (오버레이 위로 올라오도록 relative와 z-10 적용, 배경을 살짝 투명하게 처리) */}
        <div className="relative z-10 bg-[#111827]/80 border border-slate-800 p-8 rounded-2xl text-center w-full max-w-md shadow-2xl backdrop-blur-md">
          <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과 로고" className="h-12 w-auto mx-auto mb-8 opacity-90" />
          
          {loginError && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex justify-center">
              <p className="text-sm text-red-400 font-medium leading-relaxed whitespace-pre-wrap break-keep text-center">
                {loginError}
              </p>
            </div>
          )}

          <button 
            onClick={handleLogin} 
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm py-3 px-4 rounded-xl transition shadow-lg shadow-blue-600/20">
            Google 계정으로 로그인
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex">
      <aside className="w-64 bg-[#111827] border-r border-slate-800 p-6 flex flex-col justify-between">
        <div>
          <div className="mb-8 flex justify-center">
            <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과 로고" className="h-10 w-auto opacity-90" />
          </div>
          
          <nav className="space-y-1">
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg bg-blue-600/10 text-blue-500 border border-blue-500/20">
              📊 대시보드
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              📦 기자재 조회 및 예약
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              🏢 스튜디오 예약
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              📢 학과 공지사항
            </a>
          </nav>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-500">내 이용 권한</span>
            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-green-500/10 text-green-400 border border-green-500/20">정상</span>
          </div>
          <p className="text-sm font-medium text-slate-300">이용 제한 없음</p>
        </div>
      </aside>

      <main className="flex-1 p-8 overflow-y-auto">
        <header className="flex justify-between items-center mb-8 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-2xl font-bold text-white">학생 대시보드</h2>
            <p className="text-sm text-slate-400 mt-1">오늘의 학과 공지 및 대여 현황을 확인하세요.</p>
          </div>
          <div className="flex items-center space-x-3">
            <div className="bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl flex items-center space-x-2">
              <div className="w-2 h-2 rounded-full bg-green-500"></div>
              <span className="text-sm font-medium text-slate-300">
                {userInfo ? (
                  <>
                    {userInfo.prefix}
                    <span className="font-bold text-white">{userInfo.name}</span>
                    {userInfo.studentId}
                  </>
                ) : '사용자'}
              </span>
            </div>
            <button 
              onClick={handleLogout}
              className="px-4 py-2 text-sm font-medium text-slate-400 bg-slate-900 border border-slate-800 rounded-xl hover:text-white hover:bg-slate-800 transition">
              로그아웃
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          <div className="xl:col-span-2 space-y-8">
            <section className="bg-[#111827] border border-slate-800 rounded-2xl p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">📢 학과 주요 공지사항</h3>
              </div>
              <div className="space-y-3">
                <div className="p-3.5 bg-red-500/5 border border-red-500/10 rounded-xl flex items-start gap-3">
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 mt-0.5">긴급</span>
                  <div>
                    <p className="text-sm font-medium text-slate-200">이번 주 금요일 전체 스튜디오 실습실 바닥 왁스 작업으로 사용 제한</p>
                    <span className="text-xs text-slate-500 block mt-1">관리자 • 2시간 전</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-[#111827] border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">📦 나의 예약 및 대여 내역</h3>
              <div className="space-y-3">
                {rentalsList.length === 0 ? (
                  <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-xl text-center">
                    <p className="text-sm text-slate-500">현재 신청하거나 대여 중인 기자재 내역이 없습니다.</p>
                  </div>
                ) : (
                  rentalsList.map((rental) => (
                    <div key={rental.id} className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl flex justify-between items-center">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-slate-800 rounded-lg flex items-center justify-center text-lg">📷</div>
                        <div>
                          <h4 className="text-sm font-semibold text-slate-200">신청 장비: {rental.equipment_codes}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">조원: {rental.team_members}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          {rental.status}
                        </span>
                        <p className="text-xs text-slate-400 mt-1.5 font-medium">시작일: {rental.start_date}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <div className="space-y-8">
            <section className="bg-gradient-to-br from-blue-600/20 to-indigo-600/5 border border-blue-500/20 rounded-2xl p-6">
              <h3 className="text-base font-semibold text-white mb-2">⚡ 빠른 예약하기</h3>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">원하는 기자재나 촬영용 스튜디오 슬롯을 신속하게 신청할 수 있습니다.</p>
              <div className="space-y-2">
                <button className="w-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm py-3 px-4 rounded-xl transition shadow-lg shadow-blue-600/10">
                  📦 기자재 반출 신청
                </button>
                <button className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm py-3 px-4 rounded-xl transition border border-slate-700">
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