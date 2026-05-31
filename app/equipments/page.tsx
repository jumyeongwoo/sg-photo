"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function EquipmentList() {
  const [session, setSession] = useState<any>(null);
  const [equipmentList, setEquipmentList] = useState<any[]>([]);
  const [penaltiesList, setPenaltiesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [activeCategory, setActiveCategory] = useState('전체');
  const [searchQuery, setSearchQuery] = useState('');
  
  // 🔥 페이지네이션 상태 추가
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
    penaltyEndDate?: string | null;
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
          role: userData.role,
          penaltyEndDate: userData.penalty_end_date
        });

        setSession(currentSession);
        fetchEquipment();
        fetchMyPenalties(userData.student_id);
      } else {
        window.location.href = '/';
      }
      setIsAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      validateSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      validateSession(session);
    });

    return () => subscription.unsubscribe();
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

  const fetchMyPenalties = async (studentId: string) => {
    const { data } = await supabase
      .from('penalties')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    
    setPenaltiesList(data || []);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const handleLogoClick = (e: React.MouseEvent) => {
    e.preventDefault();
    window.location.href = '/';
  };

  let isRestricted = false;
  let restrictedDateString = '';
  if (userInfo?.penaltyEndDate) {
    const endDate = new Date(userInfo.penaltyEndDate);
    const now = new Date();
    if (endDate > now) {
      isRestricted = true;
      restrictedDateString = endDate.toLocaleDateString('ko-KR', {
        year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
      });
    }
  }

  const getRoleBadge = (role: string) => {
    switch (role) {
      case '조교': return "bg-red-500/10 text-red-400 border-red-500/20";
      case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      default: return "bg-green-500/10 text-green-400 border-green-500/20";
    }
  };

  // 🔥 동적 카테고리 생성 로직 (개수 합산 및 많은 순 정렬)
  const getCategoryStats = () => {
    const stats: Record<string, number> = {};
    let totalCount = 0;

    equipmentList.forEach(item => {
      const cat = item.category || '기타';
      stats[cat] = (stats[cat] || 0) + 1;
      totalCount++;
    });

    const sortedCategories = Object.entries(stats)
      .sort((a, b) => b[1] - a[1]) // 개수가 많은 순으로 내림차순 정렬
      .map(([cat, count]) => ({ name: cat, count, label: `${cat}(${count})` }));

    return [
      { name: '전체', count: totalCount, label: `전체(${totalCount})` },
      ...sortedCategories
    ];
  };

  const categoryStats = getCategoryStats();

  // 검색 또는 카테고리 변경 시 페이지를 1로 리셋
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCategory]);

  const filteredEquipment = equipmentList.filter(item => {
    const matchesCategory = activeCategory === '전체' || item.category === activeCategory;
    const matchesSearch = item.name?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  // 🔥 페이지네이션 데이터 슬라이싱 로직
  const totalPages = Math.ceil(filteredEquipment.length / itemsPerPage);
  const paginatedEquipment = filteredEquipment.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      
      {showPenaltyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 w-full max-w-sm shadow-2xl relative">
            <button onClick={() => setShowPenaltyModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition">✕</button>
            <h3 className="text-lg font-bold text-gray-100 mb-1 flex items-center gap-2">⚠️ 패널티 상세 내역</h3>
            <p className="text-xs text-gray-400 mb-4">패널티는 매 학기 초기화됩니다.</p>
            
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {penaltiesList.length === 0 ? (
                <div className="p-5 bg-[#131314] border border-[#333538] rounded-xl text-center">
                  <p className="text-sm text-gray-500">부여된 패널티 내역이 없습니다.</p>
                </div>
              ) : (
                penaltiesList.map((penalty) => (
                  <div key={penalty.id} className="p-4 bg-[#131314] border border-[#333538] rounded-xl flex flex-col gap-1.5">
                    <span className="text-base font-medium text-gray-200">{penalty.reason}</span>
                    <span className="text-xs text-gray-500">부여일: {new Date(penalty.created_at).toLocaleDateString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 🔥 사이드바 고정(Sticky) 설정 추가: md:sticky md:top-0 md:h-screen overflow-y-auto */}
      <aside className="w-full md:w-72 bg-[#1E1F22] border-b md:border-b-0 md:border-r border-[#333538] p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <a href="/" onClick={handleLogoClick}>
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </a>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <Link href="/" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📊 대시보드
            </Link>
            <Link href="/notices" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📢 공지사항
            </Link>
            <Link href="/equipments" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] whitespace-nowrap shrink-0">
              📦 기자재 목록
            </Link>
            <a href="/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              🏢 스튜디오 예약
            </a>
            <a href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition whitespace-nowrap shrink-0">
              📝 외부 반출 예약
            </a>
          </nav>
        </div>

        <div className="bg-[#131314] border border-[#333538] rounded-xl p-5 mt-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-gray-300 font-bold">패널티 현황</span>
            <span className="text-sm text-gray-400 font-medium">누적 {penaltiesList.length}회</span>
          </div>
          {isRestricted && (
            <p className="text-sm font-bold text-red-400 leading-relaxed mt-2 mb-4 break-keep text-center">
              {restrictedDateString}까지<br/>대여 제한
            </p>
          )}
          <button 
            onClick={() => setShowPenaltyModal(true)} 
            className="text-sm font-medium text-gray-400 hover:text-gray-200 underline underline-offset-4 transition w-full text-left mt-1 py-1"
          >
            패널티 내역 확인
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-x-hidden selection:bg-[#333538]">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-[#333538] gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-100">기자재 목록</h2>
            <p className="text-xs md:text-sm text-gray-400 mt-1">학과에 보유 중인 장비의 수량과 대여 가능 여부를 확인하세요.</p>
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

        <div className="mb-6 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
          <div className="flex overflow-x-auto gap-2 pb-2 sm:pb-0 scrollbar-hide w-full sm:w-auto">
            {/* 🔥 DB에서 가져온 동적 카테고리 출력 */}
            {categoryStats.map(cat => (
              <button
                key={cat.name}
                onClick={() => setActiveCategory(cat.name)}
                className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                  activeCategory === cat.name 
                    ? 'bg-[#282A2C] text-gray-100 border border-[#44474A]' 
                    : 'bg-[#1E1F22] text-gray-400 border border-[#333538] hover:bg-[#282A2C] hover:text-gray-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <div className="w-full sm:w-64 shrink-0 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">🔍</span>
            <input 
              type="text" 
              placeholder="기자재명 검색..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#1E1F22] border border-[#333538] text-sm text-gray-100 rounded-xl pl-9 pr-4 py-2.5 focus:outline-none focus:border-[#55585B] transition"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-20 text-gray-500 text-sm">장비 목록을 불러오는 중입니다...</div>
        ) : paginatedEquipment.length === 0 ? (
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-12 text-center text-gray-500 flex flex-col items-center">
            <span className="text-4xl mb-3 opacity-50">📭</span>
            <p>등록되거나 일치하는 기자재 데이터가 없습니다.</p>
          </div>
        ) : (
          <>
            <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#333538] bg-[#282A2C] text-xs md:text-sm font-semibold text-gray-400">
                      <th className="p-4 w-32 text-center">이미지</th>
                      <th className="p-4 w-36 text-center">카테고리</th>
                      <th className="p-4">기자재명</th>
                      <th className="p-4 w-28 text-center">보유 개수</th>
                      <th className="p-4 w-32 text-center">상태</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#333538] text-xs md:text-sm">
                    {/* 🔥 paginatedEquipment 맵핑 */}
                    {paginatedEquipment.map((item) => (
                      <tr key={item.id} className="hover:bg-[#282A2C]/50 transition-colors group">
                        <td className="p-4 text-center relative">
                          <div className="w-24 h-24 bg-[#131314] border border-[#333538] rounded-lg flex items-center justify-center mx-auto group-hover:border-[#55585B] transition p-1">
                            {item.image_url ? (
                              <img src={item.image_url} alt={item.name} className="w-full h-full object-contain" />
                            ) : (
                              <span className="text-3xl opacity-30">📷</span>
                            )}
                          </div>
                        </td>
                        <td className="p-4 text-center">
                          <span className="px-2.5 py-1 rounded-lg bg-[#131314] text-gray-300 font-medium text-xs border border-[#333538] inline-block">
                            {item.category}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-gray-100 tracking-wide">{item.name}</td>
                        <td className="p-4 text-center text-gray-300 font-medium font-mono">
                          {item.total_count !== undefined && item.total_count !== null ? `${item.total_count}` : '-'}
                        </td>
                        <td className="p-4 text-center">
                          <span className={`px-2.5 py-1 text-xs font-bold rounded-full border ${
                            item.status === '대여가능' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                            item.status === '대여불가' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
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

            {/* 🔥 페이지네이션 버튼 UI 추가 */}
            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-2 mt-6">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1.5 rounded-lg bg-[#1E1F22] border border-[#333538] text-sm text-gray-400 hover:bg-[#282A2C] disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  이전
                </button>
                <div className="flex gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`w-8 h-8 rounded-lg text-sm font-medium flex items-center justify-center transition ${
                        currentPage === page
                          ? 'bg-[#282A2C] text-gray-100 border border-[#44474A]'
                          : 'bg-[#1E1F22] text-gray-400 border border-[#333538] hover:bg-[#282A2C] hover:text-gray-200'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1.5 rounded-lg bg-[#1E1F22] border border-[#333538] text-sm text-gray-400 hover:bg-[#282A2C] disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  다음
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}