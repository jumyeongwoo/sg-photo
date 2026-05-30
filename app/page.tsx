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
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>

        <div className="relative z-10 bg-[#111827]/80 border border-slate-800 p-6 md:p-8 rounded-2xl text-center w-full max-w-md shadow-2xl backdrop-blur-md">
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
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm py-3 px-4 rounded-xl transition shadow-lg shadow-blue-600/20">
            Google 계정으로 로그인
          </button>
        </div>
      </div>
    );
  }

  return (
    // 모바일에서는 위아래(flex-col), PC에서는 양옆(md:flex-row)으로 배치합니다.
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col md:flex-row">
      
      {/* 사이드바: 모바일에서는 전체 너비(w-full), PC에서는 64(md:w-64) */}
      <aside className="w-full md:w-64 bg-[#111827] border-b md:border-b-0 md:border-r border-slate-800 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과 로고" className="h-8 md:h-10 w-auto opacity-90" />
          </div>
          
          {/* 모바일에서는 가로 스크롤(overflow-x-auto), PC에서는 세로 정렬(md:flex-col) */}
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <a href="#" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-blue-600/10 text-blue-500 border border-blue-500/20 whitespace-nowrap shrink-0">
              📊 대시보드
            </a>
            <a href="#" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              📦 기자재 조회 및 예약
            </a>
            <a href="#" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              🏢 스튜디오 예약
            </a>
            <a href="#" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              📢 학과 공지사항
            </a>
          </nav>
        </div>

        {/* 내 상태 요약은 모바일 화면에서는 공간 확보를 위해 숨깁니다. */}
        <div className="hidden md:block bg-slate-900/50 border border-slate-800 rounded-xl p-4 mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text