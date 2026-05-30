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

  if (!session) return <div className="min-h-screen bg-black"></div>;

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col md:flex-row font-sans">
      
      {/* 🔹 사이드바 */}
      <aside className="w-full md:w-64 bg-[#0a0a0a] border-b md:border-b-0 md:border-r border-zinc-800 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 transition whitespace-nowrap shrink-0">
              📊 대시보드
            </Link>
            <a href="#" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 transition whitespace-nowrap shrink-0">
              📢 학과 공지사항
            </a>
            {/* 📦 기자재 목록: 활성화 탭을 묵직한 Zinc 반전 스타일로 수정 */}
            <Link href="/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-zinc-800/50 text-white border border-zinc-700/50 whitespace-nowrap shrink-0">
              📦 기자재 목록
            </Link>
            <Link href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 transition whitespace-nowrap shrink-0">
              📝 외부 반출 예약
            </Link>
            <Link href="/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 transition whitespace-nowrap shrink-0">
              🏢 스튜디오 예약
            </Link>
          </nav>
        </div>

        <div className="hidden md:block bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-zinc-500">내 이용 권한</span>
            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-green-500/10 text-green-400 border border-green-500/20">
              {userInfo?.role || '학생'}
            </span>
          </div>
          <p className="text-sm font-medium text-zinc-300">이용 제한 없음</p>
        </div>
      </aside>

      {/* 🔹 메인 영역 */}
      <main className="flex-1 p-4 md:p-8 overflow-y-auto selection:bg-zinc-800">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-zinc-800 gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white">기자재 목록</h2>
            <p className="text-xs md:text-sm text-zinc-400 mt-1">학과에 보유 중인 장비의 수량과 대여 상태를 확인하세요.</p>
          </div>
          
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로') && (
              <Link 
                href="/admin" 
                className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-zinc-300 bg-zinc-900 border border-zinc-700 rounded-xl hover:bg-zinc-800 hover:text-white transition shrink-0 flex items-center gap-1"
              >
                <span>⚙️</span><span>관리자</span>
              </Link>
            )}

            <div className="bg-[#0a0a0a] border border-zinc-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-2 truncate">
              <div className="w-2 h-2 rounded-full bg-green-500 shrink-0"></div>
              <span className="text-xs md:text-sm font-medium text-zinc-300 truncate">
                {userInfo ? (
                  <>{userInfo.prefix}<span className="font-bold text-white">{userInfo.name}</span>{userInfo.studentId}</>
                ) : '사용자'}
              </span>
            </div>
            
            <button 
              onClick={handleLogout}
              className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0">
              로그아웃
            </button>
          </div>
        </header>

        {/* 🔹 카테고리 탭 & 검색창 */}
        <div className="mb-6 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
          <div className="flex overflow-x-auto gap-2 pb-2 sm:pb-0 scrollbar-hide w-full sm:w-auto">
            {categories.map(category => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                  activeCategory === category 
                    ? 'bg-zinc-100 text-black font-bold shadow-lg shadow-white/5' 
                    : 'bg-[#0a0a0a] text-zinc-400 border border-zinc-800 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
          <div className="w-full sm:w-64 shrink-0 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">🔍</span>
            <input 
              type="text" 
              placeholder="기자재명 검색..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#0a0a0a] border border-zinc-800 text-sm text-white rounded-xl pl-9 pr-4 py-2.5 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500 transition"
            />
          </div>
        </div>

        {/* 🔹 표 형태의 장비 리스트 */}
        {loading ? (
          <div className="flex justify-center items-center py-20 text-zinc-500">장비 목록을 불러오는 중입니다...</div>
        ) : filteredEquipment.length === 0 ? (
          <div className="bg-[#0a0a0a] border border-zinc-800 rounded-2xl p-12 text-center text-zinc-500 flex flex-col items-center">
            <span className="text-4xl mb-3 opacity-50">📭</span>
            <p>등록되거나 일치하는 기자재 데이터가 없습니다.</p>
          </div>
        ) : (
          <div className="bg-[#0a0a0a] border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-900/40 text-xs md:text-sm font-semibold text-zinc-400">
                    <th className="p-4 w-32 text-center">이미지</th>
                    <th className="p-4 w-36 text-center">카테고리</th>
                    <th className="p-4">기자재명</th>
                    <th className="p-4 w-28 text-center">보유 개수</th>
                    <th className="p-4 w-32 text-center">상태</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 text-xs md:text-sm">
                  {filteredEquipment.map((item) => (
                    <tr key={item.id} className="hover:bg-zinc-900/20 transition-colors group">
                      <td className="p-4 text-center relative">
                        <div className="w-24 h-24 bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center mx-auto group-hover:border-zinc-600 transition p-1">
                          {item.image_url ? (
                            <img src={item.image_url} alt={item.name} className="w-full h-full object-contain" />
                          ) : (
                            <span className="text-3xl opacity-30">📷</span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        <span className="px-2.5 py-1 rounded-lg bg-zinc-900 text-zinc-300 font-medium text-xs border border-zinc-800 inline-block">
                          {item.category}
                        </span>
                      </td>
                      <td className="p-4 font-semibold text-white tracking-wide">{item.name}</td>
                      <td className="p-4 text-center text-zinc-300 font-medium font-mono">
                        {item.total_count !== undefined && item.total_count !== null ? `${item.total_count}대` : '-'}
                      </td>
                      <td className="p-4 text-center">
                        <span className={`px-2.5 py-1 text-xs font-bold rounded-full border ${
                          item.status === '대여가능' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                          item.status === '수리중' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                          'bg-amber-500/10 text-amber-400 border-amber-500/20'
                        }`}>
                          {item.status || '상태 미상'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}