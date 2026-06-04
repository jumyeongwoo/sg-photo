"use client";
import React, { useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Package, CheckCircle, AlertTriangle, XCircle, 
  Search, Filter, ChevronLeft, ChevronRight 
} from 'lucide-react';

export default function AssetManager() {
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // 필터 및 검색 상태
  const [selectedLocation, setSelectedLocation] = useState<string>('전체');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // 페이징 상태
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  // 1. 초기 데이터 로드 및 리얼타임 구독
  useEffect(() => {
    fetchAssets();

    const channel = supabase
      .channel('realtime_assets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assets' }, (payload) => {
        if (payload.eventType === 'UPDATE') {
          setAssets(prev => prev.map(a => a.id === payload.new.id ? payload.new : a));
        } else {
          fetchAssets();
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const fetchAssets = async () => {
    setLoading(true);
    const { data } = await supabase.from('assets').select('*').order('location');
    setAssets(data || []);
    setLoading(false);
  };

  // 2. 장소 목록 추출 (중복 제거)
  const locations = useMemo(() => {
    const locs = assets.map(a => a.location).filter(Boolean);
    return ['전체', ...Array.from(new Set(locs))];
  }, [assets]);

  // 3. 검색 및 필터링 적용
  const filteredAssets = useMemo(() => {
    return assets.filter(a => {
      const matchLocation = selectedLocation === '전체' || a.location === selectedLocation;
      
      const query = searchQuery.toLowerCase();
      const matchSearch = query === '' || 
        (a.managed_id?.toLowerCase().includes(query)) ||
        (a.name?.toLowerCase().includes(query)) ||
        (a.model_name?.toLowerCase().includes(query)) ||
        (a.specification?.toLowerCase().includes(query)); // 규격 검색 추가

      return matchLocation && matchSearch;
    });
  }, [assets, selectedLocation, searchQuery]);

  // 4. 페이징 적용
  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / ITEMS_PER_PAGE));
  const paginatedAssets = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAssets.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAssets, currentPage]);

  // 필터나 검색어가 바뀌면 1페이지로 리셋
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedLocation, searchQuery]);

  // 5. 데이터 업데이트 (토글 취소 로직 포함)
  const handleStatusClick = async (asset: any, clickedStatus: string) => {
    // 이미 눌려있는 상태를 다시 누르면 null로 해제
    const newStatus = asset.status === clickedStatus ? null : clickedStatus;
    
    // DB 업데이트
    await supabase.from('assets').update({ 
      status: newStatus,
      is_checked: newStatus !== null, // null이면 체크 해제, 아니면 체크됨
      checked_at: newStatus !== null ? new Date() : null
    }).eq('id', asset.id);
    
    // 로컬 상태는 리얼타임 구독으로 인해 자동 업데이트 됩니다.
  };

  const updateQuantity = async (id: number, value: any) => {
    await supabase.from('assets').update({ actual_quantity: value }).eq('id', id);
  };

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Package className="text-amber-500" /> 재물조사 대장 관리
        </h1>
        
        {/* 상단 컨트롤 패널 (필터 & 검색) */}
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          {/* 장소 필터 */}
          <div className="relative flex items-center w-full sm:w-auto">
            <Filter className="absolute left-3 w-4 h-4 text-neutral-400" />
            <select 
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="w-full sm:w-40 bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500 appearance-none"
            >
              {locations.map(loc => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
          </div>

          {/* 검색 창 */}
          <div className="relative flex items-center w-full sm:w-auto">
            <Search className="absolute left-3 w-4 h-4 text-neutral-400" />
            <input 
              type="text" 
              placeholder="관리번호, 품명, 규격 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:w-64 bg-neutral-900 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto custom-scrollbar">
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
                paginatedAssets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-neutral-800/50 transition">
                    <td className="p-3 text-neutral-400">{asset.location}</td>
                    <td className="p-3 font-mono text-neutral-300">{asset.managed_id}</td>
                    <td className="p-3 break-keep whitespace-normal">
                      <div className="font-bold text-neutral-100">{asset.name}</div>
                      <div className="text-neutral-400 text-[11px] mt-0.5">{asset.model_name || '모델명 없음'}</div>
                      <div className="text-neutral-500 text-[10px] mt-0.5">{asset.specification || '규격 없음'}</div>
                    </td>
                    <td className="p-3 text-center font-bold text-neutral-300">{asset.quantity}</td>
                    <td className="p-3 text-center">
                      <input 
                        type="number" 
                        defaultValue={asset.actual_quantity ?? asset.quantity}
                        className="w-16 bg-neutral-950 border border-neutral-700 rounded-md p-1.5 text-center font-bold text-amber-500 focus:outline-none focus:border-amber-500"
                        onBlur={(e) => updateQuantity(asset.id, parseInt(e.target.value))}
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex justify-center gap-1.5">
                        {['정상', '스티커 필요', '없음'].map(status => {
                          const isActive = asset.status === status;
                          let activeClass = 'bg-neutral-700 text-neutral-500 hover:bg-neutral-600';
                          if (isActive) {
                            if (status === '정상') activeClass = 'bg-green-500/20 text-green-400 border border-green-500/50 shadow-[0_0_10px_rgba(34,197,94,0.2)]';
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
                              {status === '스티커 필요' && <AlertTriangle size={16}/>}
                              {status === '없음' && <XCircle size={16}/>}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 6. 하단 페이징 컨트롤 */}
        {totalPages > 1 && (
          <div className="flex justify-between items-center p-4 bg-neutral-800/50 border-t border-neutral-700">
            <span className="text-xs text-neutral-400 font-medium">
              총 {filteredAssets.length}건
            </span>
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))} 
                disabled={currentPage === 1}
                className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm font-bold text-neutral-200">
                {currentPage} <span className="text-neutral-500 font-normal">/ {totalPages}</span>
              </span>
              <button 
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} 
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}