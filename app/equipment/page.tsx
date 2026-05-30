"use client";

import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export default function EquipmentList() {
  const [session, setSession] = useState<any>(null);
  const [equipmentList, setEquipmentList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('전체');
  
  const [userInfo, setUserInfo] = useState<{
    prefix: string;
    name: string;
    studentId: string;
    role: string;
  } | null>(null);

  // 카테고리 목록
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
    const { data, error } = await supabase
      .from('equipment')
      .select('*')
      .order('name', { ascending: true });
    
    setEquipmentList(data || []);
    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const filteredEquipment = activeCategory === '전체' 
    ? equipmentList 
    : equipmentList.filter(item => item.category === activeCategory);

  if (!session) return <div className="min-h-screen bg-[#0B0F19]"></div>;

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col md:flex-row">
      
      {/* 🔹 사이드바 */}
      <aside className="w-full md:w-64 bg-[#111827] border-b md:border-b-0 md:border-r border-slate-800 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10">
        <div>
          <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
            <a href="/">
              <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과 로고" className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition" />
            </a>
          </div>
          
          <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
            <a href="/" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              📊 대시보드
            </a>
            <a href="#" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              📢 학과 공지사항
            </a>
            {/* 현재 페이지 활성화 */}
            <a href="/equipment" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg bg-blue-600/10 text-blue-500 border border-blue-500/20 whitespace-nowrap shrink-0">
              📦 기자재 목록
            </a>
            <a href="/rental" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              📝 외부 반출 예약
            </a>
            <a href="/studio" className="flex items-center px-4 py-2.5 md:py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition whitespace-nowrap shrink-0">
              🏢 스튜디오 예약
            </a>
          </nav>
        </div>

        <div className="hidden md:block bg-slate-900/50 border border-slate-800 rounded-xl p-4 mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-500">내 이용 권한</span>
            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-green-500/10 text-green-400 border border-green-500/20">
              {userInfo?.role || '학생'}
            </span>
          </div>
          <p className="text-sm font-medium text-slate-300">이용 제한 없음</p>
        </div>
      </aside>

      {/* 🔹 메인 영역 */}
      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-slate-800 gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white">기자재 목록</h2>
            <p className="text-xs md:text-sm text-slate-400 mt-1">학과에 보유 중인 장비의 상태를 확인하세요.</p>
          </div>
          
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
            {(userInfo?.role === '조교' || userInfo?.role === '근로') && (
              <a 
                href="/admin" 
                className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-indigo-300 bg-indigo-600/20 border border-indigo-500/30 rounded-xl hover:bg-indigo-600/40 hover:text-white transition shrink-0 flex items-center gap-1"
              >
                <span>⚙️</span>
                <span>관리자</span>
              </a>
            )}

            <div className="bg-slate-900 border border-slate-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-2 truncate">
              <div className="w-2 h-2 rounded-full bg-green-500 shrink-0"></div>
              <span className="text-xs md:text-sm font-medium text-slate-300 truncate">
                {userInfo ? (
                  <>
                    {userInfo.prefix}
                    <span className="font-bold text-white">{userInfo.name}</span>
                    {userInfo.studentId}
                  </>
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

        {/* 🔹 카테고리 필터 & 검색 */}
        <div className="mb-6 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
          <div className="flex overflow-x-auto gap-2 pb-2 sm:pb-0 scrollbar-hide w-full sm:w-auto">
            {categories.map(category => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                  activeCategory === category 
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' 
                    : 'bg-[#111827] text-slate-400 border border-slate-800 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
          <div className="w-full sm:w-64 shrink-0 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">🔍</span>
            <input 
              type="text" 
              placeholder="장비명 또는 모델명 검색..." 
              className="w-full bg-[#111827] border border-slate-800 text-sm text-white rounded-xl pl-9 pr-4 py-2.5 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
            />
          </div>
        </div>

        {/* 🔹 장비 리스트 */}
        {loading ? (
          <div className="flex justify-center items-center py-20 text-slate-500">장비 목록을 불러오는 중입니다...</div>
        ) : filteredEquipment.length === 0 ? (
          <div className="bg-[#111827] border border-slate-800 rounded-2xl p-12 text-center text-slate-500 flex flex-col items-center">
            <span className="text-4xl mb-3 opacity-50">📭</span>
            <p>등록된 기자재 데이터가 없습니다.</p>
            <p className="text-xs mt-1">Supabase 'equipment' 테이블에 데이터를 추가해 주세요.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-6">
            {filteredEquipment.map((item, index) => (
              <div key={item.id || index} className="bg-[#111827] border border-slate-800 rounded-2xl overflow-hidden hover:border-slate-600 transition-colors group cursor-pointer">
                <div className="h-40 bg-slate-800/50 flex items-center justify-center relative">
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-4xl opacity-30">📷</span>
                  )}
                  <span className={`absolute top-3 right-3 px-2 py-1 text-[10px] font-bold rounded-lg border backdrop-blur-md ${
                    item.status === '대여가능' ? 'bg-green-500/20 text-green-400 border-green-500/30' :
                    item.status === '수리중' ? 'bg-red-500/20 text-red-400 border-red-500/30' :
                    'bg-amber-500/20 text-amber-400 border-amber-500/30'
                  }`}>
                    {item.status || '상태 미상'}
                  </span>
                </div>
                
                <div className="p-4">
                  <span className="text-[10px] font-semibold text-blue-400 uppercase tracking-wider">{item.category}</span>
                  <h4 className="text-base font-bold text-white mt-1 mb-1 truncate group-hover:text-blue-400 transition-colors">{item.name}</h4>
                  <p className="text-xs text-slate-500 truncate">{item.model_number || '모델명 없음'}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}