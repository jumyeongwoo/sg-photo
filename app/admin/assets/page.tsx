"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { 
  Package, CheckCircle, AlertTriangle, XCircle, MinusCircle,
  Search, Filter, ChevronLeft, ChevronRight, CheckSquare, Hash,
  GraduationCap, ScanBarcode
} from 'lucide-react';

export default function AssetManager() {
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedLocation, setSelectedLocation] = useState<string>('전체');
  const [selectedStatus, setSelectedStatus] = useState<string>('전체');
  const [selectedMatch, setSelectedMatch] = useState<string>('전체'); 
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  // 사용자 인증 및 프로필 로드
  useEffect(() => {
    const validateSessionAndFetchData = async (currentSession: any) => {
      if (!currentSession) return window.location.href = '/';
      const userEmail = currentSession.user.email;
      const { data: userData, error } = await supabase.from('users').select('*').eq('email', userEmail).single();

      if (error || !userData) { await supabase.auth.signOut(); window.location.href = '/'; return; }
      if (userData.role !== '조교' && userData.role !== '근로' && userData.role !== '근로학생') { window.location.href = '/'; return; }
      
      setUserInfo({ prefix: userData.class_name ? `[${userData.grade}학년/${userData.class_name}반] ` : `[${userData.grade}] `, name: userData.name || '사용자', studentId: ` (${userData.student_id || ''})`, role: userData.role || '조교' });
      setIsAuthLoading(false);
    };
    supabase.auth.getSession().then(({ data: { session } }) => { validateSessionAndFetchData(session); });
  }, []);

  const handleLogout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };
  const getRoleBadge = (role: string) => { switch (role) { case '조교': return "bg-red-500/10 text-red-400 border-red-500/20"; case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20"; default: return "bg-green-500/10 text-green-400 border-green-500/20"; } };

  useEffect(() => {
    fetchAssets();
    const channel = supabase.channel('realtime_assets').on('postgres_changes', { event: '*', schema: 'public', table: 'assets' }, (payload) => {
        if (payload.eventType === 'UPDATE') { setAssets(prev => prev.map(a => a.id === payload.new.id ? payload.new : a)); } 
        else { fetchAssets(); }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const fetchAssets = async () => {
    setLoading(true);
    const { data } = await supabase.from('assets').select('*').limit(5000).order('location');
    setAssets(data || []);
    setLoading(false);
  };

  const locations = useMemo(() => {
    const locs = assets.map(a => a.location).filter(Boolean);
    return ['전체', ...Array.from(new Set(locs))];
  }, [assets]);

  const filteredAssets = useMemo(() => {
    return assets.filter(a => {
      const matchLocation = selectedLocation === '전체' || a.location === selectedLocation;
      let matchStatus = true;
      if (selectedStatus === '미확인') { matchStatus = !a.status; } 
      else if (selectedStatus !== '전체') { matchStatus = a.status === selectedStatus; }

      const currentActual = a.actual_quantity ?? a.quantity;
      let matchQuantity = true;
      if (selectedMatch === '불일치') { matchQuantity = currentActual !== a.quantity; } 
      else if (selectedMatch === '일치') { matchQuantity = currentActual === a.quantity; }

      const query = searchQuery.toLowerCase();
      const matchSearch = query === '' || 
        (a.managed_id?.toLowerCase().includes(query)) ||
        (a.name?.toLowerCase().includes(query)) ||
        (a.model_name?.toLowerCase().includes(query)) ||
        (a.specification?.toLowerCase().includes(query)); 

      return matchLocation && matchStatus && matchQuantity && matchSearch;
    });
  }, [assets, selectedLocation, selectedStatus, selectedMatch, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / ITEMS_PER_PAGE));
  const paginatedAssets = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAssets.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAssets, currentPage]);

  useEffect(() => { setCurrentPage(1); }, [selectedLocation, selectedStatus, selectedMatch, searchQuery]);

  const handleStatusClick = async (asset: any, clickedStatus: string) => {
    const newStatus = asset.status === clickedStatus ? null : clickedStatus;
    setAssets(prev => prev.map(a => a.id === asset.id ? { ...a, status: newStatus, is_checked: newStatus !== null } : a));
    await supabase.from('assets').update({ status: newStatus, is_checked: newStatus !== null, checked_at: newStatus !== null ? new Date() : null }).eq('id', asset.id);
  };

  const updateQuantity = async (id: number, value: any) => {
    const numValue = parseInt(value);
    if (isNaN(numValue)) return;
    setAssets(prev => prev.map(a => a.id === id ? { ...a, actual_quantity: numValue } : a));
    await supabase.from('assets').update({ actual_quantity: numValue }).eq('id', id);
  };

  if (isAuthLoading) return null;

  const totalCount = assets.length;
  const checkedCount = assets.filter(a => a.status).length;
  const progressPercent = totalCount === 0 ? 0 : Math.round((checkedCount / totalCount) * 100);

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans selection:bg-amber-500/30">
      
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <ScanBarcode className="w-6 h-6 text-amber-500" /> 재물조사 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학과 자산 및 재물조사 대장을 관리하고 실사 현황을 파악합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">로그아웃</button>
        </div>
      </header>

      <div className="flex flex-wrap lg:flex-nowrap gap-3 w-full mb-6">
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto shrink-0">
          <Filter className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedLocation} onChange={(e) => setSelectedLocation(e.target.value)} className="w-full lg:w-36 bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500 appearance-none cursor-pointer">
            {locations.map(loc => <option key={loc} value={loc}>{loc === '전체' ? '장소 전체' : loc}</option>)}
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto shrink-0">
          <CheckSquare className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="w-full lg:w-36 bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500 appearance-none cursor-pointer">
            <option value="전체">상태 전체</option>
            <option value="미확인">미확인 (체크전)</option>
            <option value="정상">정상</option>
            <option value="수량부족">수량부족</option>
            <option value="스티커 필요">스티커 필요</option>
            <option value="없음">없음</option>
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto shrink-0">
          <Hash className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedMatch} onChange={(e) => setSelectedMatch(e.target.value)} className="w-full lg:w-36 bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500 appearance-none cursor-pointer">
            <option value="전체">수량 전체</option>
            <option value="불일치">수량 불일치</option>
            <option value="일치">수량 일치</option>
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto flex-1">
          <Search className="absolute left-3 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="관리번호, 품명, 규격 검색..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full lg:w-56 bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500" />
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 mb-6 shadow-sm">
        <div className="flex justify-between items-end mb-2.5">
          <span className="text-sm font-bold text-neutral-300">재물조사 진행 상태</span>
          <span className="text-sm font-bold text-amber-500">
            {checkedCount} <span className="text-neutral-500 font-medium">/ {totalCount}건</span> <span className="text-neutral-400 font-normal ml-1">({progressPercent}%)</span>
          </span>
        </div>
        <div className="w-full bg-neutral-950 border border-neutral-800 rounded-full h-3 overflow-hidden">
          <div className="bg-gradient-to-r from-amber-600 to-amber-400 h-3 rounded-full transition-all duration-500 ease-out" style={{ width: `${progressPercent}%` }}></div>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl flex flex-col">
        <div className="overflow-x-auto custom-scrollbar flex-1">
          <table className="w-full text-xs md:text-sm whitespace-nowrap">
            <thead className="bg-neutral-800 text-neutral-300 border-b border-neutral-700">
              <tr>
                <th className="p-3 text-left">위치</th>
                <th className="p-3 text-left">관리번호</th>
                <th className="p-3 text-left min-w-[200px]">품명 / 모델명 / 규격</th>
                <th className="p-3 text-center">장부수량</th>
                <th className="p-3 text-center">있는수량</th>
                <th className="p-3 text-center">상태체크</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {loading ? (
                <tr><td colSpan={6} className="p-8 text-center text-neutral-500">데이터를 불러오는 중입니다...</td></tr>
              ) : paginatedAssets.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-neutral-500">검색 결과가 없습니다.</td></tr>
              ) : (
                paginatedAssets.map((asset) => {
                  const currentActual = asset.actual_quantity ?? asset.quantity;
                  const isMismatch = currentActual !== asset.quantity;
                  const isStatusChecked = asset.status !== null;

                  return (
                    <tr key={asset.id} className="hover:bg-neutral-800/50 transition">
                      <td className="p-3 text-neutral-400">{asset.location}</td>
                      <td className="p-3 text-neutral-300">{asset.managed_id}</td>
                      <td className="p-3 break-keep whitespace-normal">
                        <div className="font-bold text-neutral-100">{asset.name}</div>
                        <div className="text-neutral-400 text-[11px] mt-0.5">{asset.model_name || '모델명 없음'}</div>
                        <div className="text-neutral-500 text-[10px] mt-0.5">{asset.specification || '규격 없음'}</div>
                      </td>
                      <td className="p-3 text-center font-bold text-neutral-300">{asset.quantity}</td>
                      <td className="p-3 text-center">
                        <input 
                          type="number" 
                          defaultValue={currentActual}
                          disabled={isStatusChecked}
                          className={`w-16 rounded-md p-1.5 text-center font-bold focus:outline-none transition-colors 
                            ${isStatusChecked ? 'opacity-50 cursor-not-allowed bg-neutral-900 border-neutral-800 text-neutral-500' : 
                              isMismatch 
                                ? 'bg-red-500/10 border border-red-500/50 text-red-400 focus:border-red-400' 
                                : 'bg-neutral-950 border border-neutral-700 text-amber-500 focus:border-amber-500'
                            }`}
                          onBlur={(e) => updateQuantity(asset.id, e.target.value)}
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex justify-center gap-1.5">
                          {['정상', '수량부족', '스티커 필요', '없음'].map(status => {
                            const isActive = asset.status === status;
                            let activeClass = 'bg-neutral-700 text-neutral-500 hover:bg-neutral-600';
                            if (isActive) {
                              if (status === '정상') activeClass = 'bg-green-500/20 text-green-400 border border-green-500/50 shadow-[0_0_10px_rgba(34,197,94,0.2)]';
                              if (status === '수량부족') activeClass = 'bg-blue-500/20 text-blue-400 border border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.2)]';
                              if (status === '스티커 필요') activeClass = 'bg-amber-500/20 text-amber-400 border border-amber-500/50 shadow-[0_0_10px_rgba(245,158,11,0.2)]';
                              if (status === '없음') activeClass = 'bg-red-500/20 text-red-400 border border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.2)]';
                            }
                            return (
                              <button 
                                key={status}
                                onClick={() => handleStatusClick(asset, status)} 
                                className={`p-2.5 rounded-lg transition-all ${activeClass} ${!isActive && 'border border-transparent'}`}
                                title={status}
                              >
                                {status === '정상' && <CheckCircle size={16}/>}
                                {status === '수량부족' && <MinusCircle size={16}/>}
                                {status === '스티커 필요' && <AlertTriangle size={16}/>}
                                {status === '없음' && <XCircle size={16}/>}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 🔥 하단 페이징 컨트롤: 조건문을 제거하여 무조건 렌더링되게 수정! */}
        <div className="flex justify-between items-center p-4 bg-neutral-800/50 border-t border-neutral-700 shrink-0">
          <span className="text-xs text-neutral-400 font-medium">총 {filteredAssets.length}건</span>
          <div className="flex items-center gap-4">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition">
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-bold text-neutral-200">{currentPage} <span className="text-neutral-500 font-normal">/ {totalPages}</span></span>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}