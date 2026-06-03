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
  
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  
  // 🔥 커스텀 팝업 상태로 변경
  const [customAlert, setCustomAlert] = useState<{
    show: boolean;
    message: string;
    type?: 'alert' | 'confirm';
    onConfirm?: () => void;
  }>({ show: false, message: '', type: 'alert' });
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
    penaltyEndDate?: string | null;
  } | null>(null);

  useEffect(() => {
    // 🔥 커스텀 팝업이 뜰 때도 배경 스크롤을 막아줍니다
    if (showPenaltyModal || customAlert.show) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showPenaltyModal, customAlert.show]);

  const hasRecentPenalty = penaltiesList.some(p => {
    const penaltyDate = new Date(p.created_at).getTime();
    const now = new Date().getTime();
    return (now - penaltyDate) <= 7 * 24 * 60 * 60 * 1000;
  });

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
          await supabase.auth.signOut();
          setSession(null);
          // 🔥 로그인 에러 시 커스텀 팝업 호출
          setCustomAlert({ show: true, message: '시스템에 등록되지 않은 이메일입니다.\n관리자에게 문의해주세요.', type: 'alert' });
          setIsAuthLoading(false);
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
        setSession(null);
        setUserInfo(null);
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

  const handleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account' }
      },
    });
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

  const getCategoryStats = () => {
    const stats: Record<string, number> = {};
    let totalCount = 0;

    equipmentList.forEach(item => {
      const cat = item.category || '기타';
      stats[cat] = (stats[cat] || 0) + 1;
      totalCount++;
    });

    const sortedCategories = Object.entries(stats)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => ({ name: cat, count, label: `${cat}(${count})` }));

    return [
      { name: '전체', count: totalCount, label: `전체(${totalCount})` },
      ...sortedCategories
    ];
  };

  const categoryStats = getCategoryStats();

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCategory]);

  const filteredEquipment = equipmentList.filter(item => {
    const matchesCategory = activeCategory === '전체' || item.category === activeCategory;
    const matchesSearch = item.name?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const totalPages = Math.ceil(filteredEquipment.length / itemsPerPage);
  const paginatedEquipment = filteredEquipment.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  if (isAuthLoading) return <div className="min-h-screen bg-[#131314]"></div>;

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative bg-[#131314]" style={{ backgroundImage: "url('/background_login.png')", backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
        <div className="absolute inset-0 bg-[#131314]/80 backdrop-blur-sm"></div>
        
        {/* 🔥 로그인 실패 커스텀 팝업 적용 */}
        {customAlert.show && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center animate-in fade-in zoom-in-95 duration-200">
              <div className="w-12 h-12 bg-[#282A2C] border border-[#333538] rounded-full flex items-center justify-center mb-4 text-xl">💡</div>
              <p className="text-base text-gray-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
              <div className="flex gap-3 w-full">
                <button 
                  onClick={() => {
                    if (customAlert.onConfirm) customAlert.onConfirm();
                    setCustomAlert({ ...customAlert, show: false });
                  }}
                  className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
                >
                  확인
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="relative z-10 bg-[#1E1F22] border border-[#333538] p-6 md:p-8 rounded-2xl text-center w-full max-w-lg shadow-2xl">
          <img src="/logo_photo.png" alt="로고" className="h-10 md:h-12 w-auto mx-auto mb-4 opacity-90" />
          
          <h1 className="text-xl md:text-2xl font-bold text-gray-100 mb-8">신구대학교 사진영상콘텐츠과</h1>
          
          <button onClick={handleLogin} className="w-full bg-[#282A2C] hover:bg-[#333538] text-gray-200 hover:text-white border border-[#333538] font-medium text-sm md:text-base py-3.5 px-4 rounded-xl transition duration-200 mb-6">
            신구대학교 G-Workspace 계정으로 로그인
          </button>

          <p className="text-xs md:text-[13px] text-gray-400 leading-relaxed break-keep">
            본 사이트는 신구대학교 사진영상콘텐츠과 재학생의<br />
            원활한 기자재 대여 및 스튜디오 예약을 목적으로 운영되는 공식 시스템입니다.
          </p>

          <div className="mt-6 flex justify-center gap-4 text-[11px] md:text-xs text-gray-500">
            <Link href="/privacy" className="hover:text-gray-300 underline underline-offset-2">개인정보 처리방침</Link>
            <Link href="/terms" className="hover:text-gray-300 underline underline-offset-2">서비스 이용약관</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col md:flex-row font-sans">
      
      {/* 🔥 커스텀 모달 (로그인 후 화면용) */}
      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 bg-[#282A2C] border border-[#333538] rounded-full flex items-center justify-center mb-4 text-xl">
              {customAlert.type === 'confirm' ? '❓' : '💡'}
            </div>
            <p className="text-base text-gray-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <div className="flex gap-3 w-full">
              {customAlert.type === 'confirm' && (
                <button 
                  onClick={() => setCustomAlert({ ...customAlert, show: false })}
                  className="flex-1 py-3 rounded-xl bg-[#131314] hover:bg-[#282A2C] border border-[#333538] text-gray-400 font-bold transition"
                >
                  아니요
                </button>
              )}
              <button 
                onClick={() => {
                  if (customAlert.onConfirm) {
                    customAlert.onConfirm();
                  }
                  setCustomAlert({ ...customAlert, show: false });
                }}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
              >
                {customAlert.type === 'confirm' ? '예' : '확인'}
              </button>
            </div>
          </div>
        </div>
      )}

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

      <aside className="w-full md:w-72 bg-[#1E1F22] border-b md:border-b-0 md:border-r border-[#333538] p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <a href="/" onClick={handleLogoClick}>
              <img src="/logo_photo.png" alt="로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </a>
          </div>
          
<nav className="grid grid-cols-2 md:flex md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0">
  <Link href="/" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition border border-transparent hover:border-[#333538] break-keep">
    📊 대시보드
  </Link>
  <Link href="/studio" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition border border-transparent hover:border-[#333538] break-keep">
    🏢 스튜디오 예약
  </Link>
  <Link href="/rental" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg text-gray-400 hover:bg-[#282A2C] hover:text-gray-200 transition border border-transparent hover:border-[#333538] break-keep">
    📝 외부 반출 예약
  </Link>
  <Link href="/equipments" className="flex justify-center md:justify-start items-center px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg bg-[#282A2C] text-gray-100 border border-[#333538] transition shadow-sm break-keep">
    📦 기자재 목록
  </Link>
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
            className="text-sm font-medium text-gray-400 transition w-full text-left mt-1 py-1 flex items-center justify-between group"
          >
            <span className="flex items-center gap-1.5">
              <span className="underline underline-offset-4 group-hover:text-gray-200 transition">패널티 내역 확인</span>
              {hasRecentPenalty && <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>}
            </span>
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
              <Link href="/admin" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-xl hover:bg-yellow-500/20 hover:text-yellow-300 transition shrink-0 flex items-center gap-1">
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
                      <th className="p-4">기자재명</th>
                      <th className="p-4 w-28 text-center">보유 개수</th>
                      <th className="p-4 w-52 text-center">상태</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#333538] text-xs md:text-sm">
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
                        <td className="p-4 font-semibold text-gray-100 tracking-wide">{item.name}</td>
                        <td className="p-4 text-center text-gray-300 font-medium font-mono">
                          {item.total_count !== undefined && item.total_count !== null ? `${item.total_count}` : '-'}
                        </td>
                        <td className="p-4 text-center">
                          <span className={`px-2.5 py-1 text-xs font-bold rounded-full border inline-block max-w-full break-keep whitespace-pre-wrap ${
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