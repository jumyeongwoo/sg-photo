"use client";
import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { getRoleBadge } from '@/lib/utils';
import { useStudentAuth } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';

export default function NoticeBoard() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);
  const [notices, setNotices] = useState<any[]>([]);

  useEffect(() => {
    supabase.from('notices').select('*').eq('is_hidden', false).order('created_at', { ascending: false }).then(({data}) => setNotices(data || []));
  }, []);

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

  if (isAuthLoading || !session) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <StudentSidebar userInfo={userInfo} />

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div><h2 className="text-xl md:text-2xl font-bold text-gray-100">공지사항</h2></div>
          <div className="flex items-center space-x-3">
            <div className="bg-[#1E1F22] border border-[#333538] px-3 py-2 rounded-xl flex items-center space-x-3"><span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '학생')}`}>{userInfo?.role || '학생'}</span><span className="text-sm font-medium text-gray-300">{userInfo?.name}</span></div>
            <button onClick={handleLogout} className="px-3 py-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl">로그아웃</button>
          </div>
        </header>

        <div className="w-full max-w-7xl flex flex-col gap-4">
          {notices.map(notice => (
            <div key={notice.id} className="p-4 bg-[#1E1F22] border border-[#333538] rounded-xl flex justify-between items-center">
               <span className="text-gray-200 font-bold">{notice.title}</span>
               <span className="text-xs text-gray-500">{new Date(notice.created_at).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}