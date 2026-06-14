"use client";
import React, { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { getRoleBadge } from '@/lib/utils';
import { useStudentAuth } from '@/lib/hooks';
import CustomAlert from '@/components/CustomAlert';
import StudentSidebar from '@/components/StudentSidebar';
import { Settings, HardHat, Truck } from 'lucide-react';

export default function RentalReservation() {
  const [customAlert, setCustomAlert] = useState<any>({ show: false, message: '' });
  const { session, userInfo, isAuthLoading } = useStudentAuth(setCustomAlert);

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

  if (isAuthLoading || !session) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      <CustomAlert alertData={customAlert} setAlertData={setCustomAlert} />
      <StudentSidebar userInfo={userInfo} />

      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100 flex items-center gap-2"><Truck className="w-5 h-5 text-gray-400" />외부 반출 예약</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과 외부로 반출할 기자재를 예약하고 관리하세요.</p>
          </div>
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로학생') && (
              <Link href="/admin" className="px-3 py-2 text-xs font-bold text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-xl flex items-center gap-1.5">
                <Settings className="w-3.5 h-3.5" /> 관리자
              </Link>
            )}
            <div className="bg-[#1E1F22] border border-[#333538] px-3 py-2 rounded-xl flex items-center space-x-3 truncate">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '학생')}`}>{userInfo?.role || '학생'}</span>
              <span className="text-xs md:text-sm font-medium text-gray-300 truncate">
                {userInfo ? <>{userInfo.prefix}<span className="font-bold text-gray-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
              </span>
            </div>
            <button onClick={handleLogout} className="px-3 py-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl">로그아웃</button>
          </div>
        </header>

        <div className="w-full max-w-7xl flex flex-col items-center justify-center p-12 bg-[#1E1F22] border border-[#333538] rounded-2xl min-h-[50vh] text-center shadow-lg">
          <HardHat className="w-16 h-16 mb-6 text-yellow-500 opacity-90 drop-shadow-md" />
          <h3 className="text-xl md:text-2xl font-bold text-gray-100 mb-4">현재 준비 중인 서비스입니다</h3>
          <p className="text-sm md:text-base text-gray-400 leading-relaxed break-keep">기자재 외부 반출 예약 시스템은 현재 개발 진행 중에 있습니다.</p>
        </div>
      </main>
    </div>
  );
}