"use client";
import React from 'react';
import Link from 'next/link';
import { Settings } from 'lucide-react';
import { getRoleBadge } from '@/lib/utils';
import ResetPushNotificationButton from '@/components/ResetPushNotificationButton';

interface Props {
  title: React.ReactNode;
  subtitle: string;
  userInfo: any;
  onLogout: () => void;
}

export default function StudentPageHeader({ title, subtitle, userInfo, onLogout }: Props) {
  return (
    <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">{title}</h2>
        <p className="text-xs md:text-sm text-neutral-400 mt-1">{subtitle}</p>
      </div>
      <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
        <ResetPushNotificationButton />
        {(userInfo?.role === '조교' || userInfo?.role === '근로학생') && (
          <Link href="/admin" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 rounded-lg flex items-center gap-1.5 transition shrink-0 shadow-sm">
            <Settings className="w-4 h-4" /> 관리자
          </Link>
        )}
        <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
          <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '학생')}`}>{userInfo?.role || '학생'}</span>
          <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">
            {userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
          </span>
        </div>
        <button onClick={onLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
      </div>
    </header>
  );
}
