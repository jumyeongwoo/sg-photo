"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function NoticeList() {
  const [session, setSession] = useState<any>(null);
  const [notices, setNotices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [expandedNoticeId, setExpandedNoticeId] = useState<number | null>(null);
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
  } | null>(null);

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
          window.location.href = '/';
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

        setSession(currentSession);
        fetchNotices();
      } else {
        window.location.href = '/';
      }
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      validateSession(session);
    });

    return () => {};
  }, []);

  const fetchNotices = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('notices')
      .select('*')
      .order('created_at', { ascending: false });
    
    setNotices(data || []);
    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case '조교':
        return "bg-red-500/10 text-red-400 border-red-500/20";
      case '근로':
      case '근로학생':
        return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      default:
        return "bg-green-500/10 text-green-400 border-green-500/20";
    }
  };

  const toggleNotice = (id: number) => {
    setExpandedNoticeId(expandedNoticeId === id ? null : id);
  };

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      
      <aside className="w-full md:w-72 bg-[#1E1F22] border-b md:border-b-0 md:border-r border-[#333538] p-4 md:p-6 flex flex-col justify-between shrink-0 z-10">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📊 대시보드
            </Link>
            <Link href="/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] whitespace-nowrap shrink-0">
              📢 공지사항
            </Link>
            <Link href="/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📦 기자재 목록
            </Link>
            <Link href="/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              🏢 스튜디오 예약
            </Link>
            <Link href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📝 외부 반출 예약
            </Link>
          </nav>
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
              <Link href="/admin" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-gray-300 bg-[#282A2C] border border-[#333538] rounded-xl hover:bg-[#333538] hover:text-white transition shrink-0 flex items-center gap-1">
                <span>⚙️</span><span>관리자</span>
              </Link>
            )}

            <div className="bg-[#1E1F22] border border-[#333538] px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '학생')}`}>
                {userInfo?.role || '학생'}
              </span>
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
            <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl overflow-hidden shadow-xl divide-y divide-[#333538]">
              {notices.map((notice) => (
                <div key={notice.id} className="flex flex-col">
                  <button 
                    onClick={() => toggleNotice(notice.id)}
                    className="w-full text-left px-5 py-4 hover:bg-[#282A2C]/50 transition flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      {notice.is_urgent && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 shrink-0">긴급</span>
                      )}
                      <h3 className={`text-sm md:text-base font-semibold truncate ${notice.is_urgent ? 'text-gray-100' : 'text-gray-300'}`}>
                        {notice.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-xs text-gray-500 hidden sm:inline-block">
                        {new Date(notice.created_at).toLocaleDateString('ko-KR')}
                      </span>
                      <span className="text-gray-500 text-xs">
                        {expandedNoticeId === notice.id ? '▲' : '▼'}
                      </span>
                    </div>
                  </button>
                  
                  {expandedNoticeId === notice.id && (
                    <div className="px-5 py-6 bg-[#131314] border-t border-[#333538] text-sm text-gray-300 leading-relaxed whitespace-pre-wrap">
                      <div className="flex justify-between items-center mb-4 pb-2 border-b border-[#333538]/50 sm:hidden">
                        <span className="text-xs text-gray-500">작성일: {new Date(notice.created_at).toLocaleDateString('ko-KR')}</span>
                        <span className="text-xs text-gray-500">작성자: {notice.author || '관리자'}</span>
                      </div>
                      <div className="hidden sm:block mb-4">
                        <span className="text-xs text-gray-500 bg-[#1E1F22] px-2.5 py-1 rounded-md border border-[#333538]">작성자: {notice.author || '관리자'}</span>
                      </div>
                      {notice.content}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}