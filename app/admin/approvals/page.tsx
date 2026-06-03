"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function PendingApprovalsPage() {
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    const fetchUserInfo = async (currentSession: any) => {
      if (!currentSession) return;
      const { data: userData } = await supabase.from('users').select('*').eq('email', currentSession.user.email).single();
      if (userData) {
        setUserInfo({
          prefix: userData.class_name ? `[${userData.grade}학년/${userData.class_name}반] ` : `[${userData.grade}] `,
          name: userData.name || '사용자',
          studentId: ` (${userData.student_id || ''})`,
          role: userData.role || '조교',
        });
      }
      setIsAuthLoading(false);
    };
    supabase.auth.getSession().then(({ data: { session } }) => fetchUserInfo(session));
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

  if (isAuthLoading) return null;

  return (
    <div className="w-full p-4 md:p-8 font-sans">
      {/* 통일된 공통 헤더 */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100">승인 대기 목록</h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">스튜디오 및 기자재 반출 예약 승인 대기 건을 처리합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <span>🎓</span><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">
            로그아웃
          </button>
        </div>
      </header>

      {/* 대기 목록 본문 (화면 꽉 차게) */}
      <div className="max-w-7xl">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 flex flex-col shadow-sm h-64 items-center justify-center text-neutral-500">
          <p>승인 대기 목록 관리 컴포넌트가 들어갈 자리입니다.</p>
        </div>
      </div>
    </div>
  );
}