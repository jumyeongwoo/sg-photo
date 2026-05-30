"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function EquipmentList() {
  const [session, setSession] = useState<any>(null);
  const [equipmentList, setEquipmentList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('전체');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
  } | null>(null);

  const categories = ['전체', '카메라', '렌즈', '조명', '액세서리'];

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
        fetchEquipment();
      } else {
        window.location.href = '/';
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      validateSession(session);
    });

    return () => {};
  }, []);

  const fetchEquipment = async () => {
    setLoading(true);
    // 💡 equipments 테이블에서 필요한 데이터 구조 전체 조회
    const { data } = await supabase
      .from('equipments')
      .select('id, name, category, status, total_count, image_url')
      .order('id', { ascending: true });
    
    setEquipmentList(data || []);
    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const filteredEquipment = equipmentList.filter(item => {
    const matchesCategory = activeCategory === '전체' || item.category === activeCategory;
    const matchesSearch = item.name?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  if (!session) return <div className="min-h-screen bg-[#0B0F19]"></div>;

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col md:flex-row">
      
      {/* 🔹 사이드바 */}
      <aside className="w-full md:w-64 bg-[#111827] border-b md:border-b-0 md:border-r border-slate-800 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10">
        <div>
          {/* 상단 로고: 클릭 시 대시보드 홈(/)으로 이동 */}
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              📊 대시보드
            </Link>
            <a href="#" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              📢 학과 공지사항
            </a>
            <Link href="/equipment" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-blue-600/10 text-blue-500 border border-blue-500/20 whitespace-nowrap shrink-0">
              📦 기자재 목록
            </Link>
            <Link href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-