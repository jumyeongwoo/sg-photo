"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { 
  LayoutDashboard, Camera, Truck, Package, 
  Phone, AlertTriangle, Info, X 
} from 'lucide-react';

export default function StudentSidebar({ userInfo }: { userInfo: any }) {
  const pathname = usePathname();
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [now, setNow] = useState(new Date());
  const [contacts, setContacts] = useState<any[]>([]);

  useEffect(() => {
    const fetchContacts = async () => {
      const { data } = await supabase.from('department_contacts').select('*');
      if (data) setContacts(data);
    };
    fetchContacts();
    const timer = setInterval(() => setNow(new Date()), 60000); 
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (showPenaltyModal) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [showPenaltyModal]);

  useEffect(() => {
    if (userInfo?.rawStudentId) {
      const fetchMyPenalties = async () => {
        const { data } = await supabase.from('penalties').select('*').eq('student_id', userInfo.rawStudentId).order('created_at', { ascending: false });
        setPenaltiesList(data || []);
      };
      fetchMyPenalties();
    }
  }, [userInfo]);

  const navLinks = [
    { href: '/', label: '대시보드', icon: LayoutDashboard },
    { href: '/studio', label: '스튜디오', icon: Camera },
    { href: '/rental', label: '외부 반출', icon: Truck },
    { href: '/equipments', label: '기자재', icon: Package }
  ];

  const hasRecentPenalty = penaltiesList.some(p => (now.getTime() - new Date(p.created_at).getTime()) <= 7 * 24 * 60 * 60 * 1000);
  const isUserSuspended = userInfo?.penaltyEndDate && new Date(userInfo.penaltyEndDate) > now;

  return (
    <>
      {/* (패널티 모달 코드는 동일하게 유지) */}
      
      <aside className="w-full md:w-72 bg-[#1E1F22] border-r border-[#333538] p-6 flex flex-col shrink-0 h-screen sticky top-0">
        
        {/* 1. 상단 영역: 로고 및 메뉴 */}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          <div className="mb-8 flex justify-center md:justify-start">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-10 w-auto" />
            </Link>
          </div>
          
          <nav className="grid grid-cols-2 gap-2 md:flex md:flex-col md:space-y-1 mb-8">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href;
              return (
                <Link key={link.href} href={link.href} className={`flex items-center justify-center md:justify-start gap-2.5 px-3 py-3 rounded-lg text-[13px] md:text-sm font-medium transition ${isActive ? 'bg-[#282A2C] text-white font-bold' : 'text-gray-400 hover:bg-[#131314] hover:text-gray-200'}`}>
                  <Icon className="w-4 h-4" /> {link.label}
                </Link>
              )
            })}
          </nav>

          {/* 🔥 수정된 연락처 박스: 메뉴들 아래에 위치 */}
          <div className="bg-[#131314] border border-[#333538] rounded-xl p-4">
            <h4 className="text-[10px] font-bold text-gray-500 mb-3 flex items-center gap-1.5">
              <Phone className="w-3 h-3" /> 학과 연락처
            </h4>
            <div className="space-y-4">
              {contacts.map((c) => (
                <div key={c.id} className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    {c.role_name && <span className="text-[10px] font-bold bg-gray-700/50 text-gray-300 px-1.5 py-0.5 rounded">{c.role_name}</span>}
                    <span className="text-xs font-bold text-gray-200">{c.name}</span>
                  </div>
                  <a href={`tel:${c.phone_number}`} className="text-xs text-blue-400 font-mono hover:text-blue-300 transition">{c.phone_number}</a>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2. 하단 영역: 패널티 박스 (항상 맨 아래에 위치) */}
        <div className="bg-[#131314] border border-[#333538] rounded-xl p-4 mt-4 shrink-0">
          <h4 className="text-[10px] font-bold text-gray-500 mb-2 flex items-center gap-1.5">
            <AlertTriangle className="w-3 h-3" /> 패널티 현황
          </h4>
          <div className="flex justify-between items-center mb-3">
            <span className="text-xs text-gray-400">누적 점수</span>
            <span className="text-sm font-bold text-gray-200">{penaltiesList.length}회</span>
          </div>
          {isUserSuspended && (
            <p className="text-xs font-bold text-red-400 leading-relaxed mt-2 mb-4 break-keep text-center bg-red-500/10 py-2 rounded">
              {new Date(userInfo.penaltyEndDate).toLocaleDateString('ko-KR')}까지 대여 제한
            </p>
          )}
          <button onClick={() => setShowPenaltyModal(true)} className="text-xs font-medium text-gray-400 w-full text-left py-1 flex items-center justify-between group">
            <span className="flex items-center gap-1.5 underline underline-offset-4 group-hover:text-gray-200">
              <Info className="w-3 h-3" /> 패널티 내역 확인
              {hasRecentPenalty && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white leading-none">N</span>}
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}