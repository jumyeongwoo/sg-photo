"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  LayoutDashboard, Camera, Truck, Package,
  Phone, AlertTriangle, Info, X, BookOpen, Menu, GraduationCap
} from 'lucide-react';

export default function StudentSidebar({ userInfo }: { userInfo: any }) {
  const pathname = usePathname();
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [now, setNow] = useState(new Date());
  const [contacts, setContacts] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [showExhibition, setShowExhibition] = useState(false);

  useEffect(() => {
    const fetchContacts = async () => {
      const { data } = await supabase.from('department_contacts').select('*').order('id', { ascending: true });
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

  // 졸업전시 메뉴: 조교는 항상, 그 외에는 관리자가 공개로 설정한 학생만 보임
  useEffect(() => {
    if (!userInfo?.rawStudentId || userInfo.role === '조교') return;
    const check = async () => {
      const { data } = await supabase.from('exhibition_participants').select('is_visible').eq('student_id', userInfo.rawStudentId).maybeSingle();
      setShowExhibition(!!data?.is_visible);
    };
    check();
  }, [userInfo]);
  const exhibitionVisible = userInfo?.role === '조교' || showExhibition;

  const navLinks = [
    { href: '/', label: '대시보드', icon: LayoutDashboard },
    { href: '/studio', label: '스튜디오 예약', icon: Camera },
    { href: '/rental', label: '외부 반출 예약', icon: Truck },
    { href: '/equipments', label: '기자재 목록', icon: Package },
    ...(exhibitionVisible ? [{ href: '/exhibition', label: '졸업전시', icon: GraduationCap }] : []),
    { href: '/guide', label: '이용 가이드', icon: BookOpen }
  ];

  const hasRecentPenalty = penaltiesList.some(p => (now.getTime() - new Date(p.created_at).getTime()) <= 7 * 24 * 60 * 60 * 1000);
  const isUserSuspended = userInfo?.penaltyEndDate && new Date(userInfo.penaltyEndDate) > now;
  const totalPenaltyPoints = Math.max(0, penaltiesList.reduce((acc, curr) => acc + (Number(curr.points) || 0), 0));

  return (
    <>
      {showPenaltyModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-md shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setShowPenaltyModal(false)} aria-label="닫기" className="absolute top-4 right-4 text-neutral-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-neutral-950 rounded-full border border-neutral-800"><X className="w-5 h-5" /></button>
            <h3 className="text-xl font-bold text-neutral-100 mb-2 flex items-center gap-2">
              <AlertTriangle className="w-6 h-6 text-red-400" /> 패널티 상세 내역
            </h3>
            <p className="text-sm text-neutral-400 mb-6">패널티는 매 학기 초기화됩니다.</p>
            <div className="space-y-4 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
              {penaltiesList.length === 0 ? (
                <div className="p-6 bg-neutral-950 border border-neutral-800 rounded-lg text-center"><p className="text-sm text-neutral-500">부여된 패널티 내역이 없습니다.</p></div>
              ) : (
                penaltiesList.map((penalty) => {
                  const pts = Number(penalty.points) || 0;
                  const isAdd = pts > 0;
                  return (
                    <div key={penalty.id} className="p-5 bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col gap-3">
                      <div className="flex justify-between items-start gap-3">
                        <span className="text-base font-semibold text-neutral-200 leading-snug break-keep">{penalty.reason}</span>
                        <span className={`shrink-0 text-xs font-bold px-2.5 py-1 rounded border ${isAdd ? 'bg-red-500/10 text-red-400 border-red-500/20' : 'bg-green-500/10 text-green-400 border-green-500/20'}`}>
                          {isAdd ? `+${pts}점` : `${pts}점`}
                        </span>
                      </div>
                      <span className="text-xs text-neutral-500">처리일: {new Date(penalty.created_at).toLocaleDateString('ko-KR')}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <aside className="w-full md:w-72 bg-neutral-900 border-b md:border-b-0 md:border-r border-neutral-800 flex flex-col shrink-0 z-40 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div className="p-4 md:p-6 flex flex-col h-full">

          {/* 로고 + 햄버거 */}
          <div className="relative flex items-center justify-center md:justify-start min-h-[40px] md:mb-6 md:pb-6 border-b border-transparent md:border-neutral-800 transition-all">
            <Link href="/" onClick={() => setIsOpen(false)}>
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="md:hidden absolute right-0 p-2 -mr-2 text-neutral-400 hover:text-white transition"
              aria-label="메뉴 토글"
            >
              {isOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>

          {/* 메뉴 + 하단 (모바일: 햄버거로 토글, PC: 항상 표시) */}
          <div className={`${isOpen ? 'block mt-4' : 'hidden'} md:flex md:flex-col md:flex-1 transition-all duration-300`}>

            <nav className="grid grid-cols-2 md:flex md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 mb-4 md:mb-6">
              {navLinks.map((link) => {
                const Icon = link.icon;
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setIsOpen(false)}
                    className={`flex items-center justify-center md:justify-start gap-2.5 px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-md transition break-keep shrink-0 ${
                      isActive
                        ? 'font-bold bg-amber-600 text-white shadow-sm'
                        : 'text-neutral-400 hover:bg-neutral-950 hover:text-neutral-200 border border-transparent hover:border-neutral-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
                    {link.label}
                  </Link>
                );
              })}
            </nav>

            {/* 하단 컨테이너: 연락처 + 패널티 */}
            <div className="flex flex-col gap-4 md:mt-auto shrink-0">

              {/* 연락처 박스 */}
              <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-4">
                <h4 className="text-[10px] font-bold text-neutral-500 mb-3 flex items-center gap-1.5">
                  <Phone className="w-3 h-3" /> 학과 연락처
                </h4>
                <div className="space-y-2">
                  {contacts.map((c) => (
                    <div key={c.id} className="flex justify-between items-center text-[11px]">
                      <div className="flex items-center gap-2">
                        {c.role_name && <span className="font-bold text-neutral-400">{c.role_name}</span>}
                        <span className="text-neutral-200">{c.name}</span>
                      </div>
                      <a href={`tel:${c.phone_number}`} className="text-blue-400 font-mono">{c.phone_number}</a>
                    </div>
                  ))}
                </div>
              </div>

              {/* 패널티 현황 박스 */}
              <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-4">
                <h4 className="text-[10px] font-bold text-neutral-500 mb-2 flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3" /> 패널티 현황
                </h4>
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs text-neutral-400">누적 점수</span>
                  <span className="text-sm font-bold text-neutral-200">{totalPenaltyPoints}점</span>
                </div>
                {isUserSuspended && (
                  <p className="text-xs font-bold text-red-400 leading-relaxed mt-2 mb-4 break-keep text-center bg-red-500/10 py-2 rounded">
                    {new Date(userInfo.penaltyEndDate).toLocaleDateString('ko-KR')}까지 대여 제한
                  </p>
                )}
                <button onClick={() => setShowPenaltyModal(true)} className="text-xs font-medium text-neutral-400 w-full text-left py-1 flex items-center justify-between group outline-none">
                  <span className="flex items-center gap-1.5 group-hover:text-neutral-200">
                    <Info className="w-3 h-3" />
                    <span className="underline underline-offset-4">패널티 내역 확인</span>
                    {hasRecentPenalty && (
                      <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white leading-none">N</span>
                    )}
                  </span>
                </button>
              </div>

            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
