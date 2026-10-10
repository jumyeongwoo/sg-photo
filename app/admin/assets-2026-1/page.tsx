"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import ResetPushNotificationButton from '@/components/ResetPushNotificationButton';
import * as XLSX from 'xlsx';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import {
  CheckCircle, AlertTriangle, XCircle, MinusCircle,
  Search, Filter, ChevronLeft, ChevronRight, CheckSquare, Hash,
  GraduationCap, ScanBarcode, MapPin, Trash2, Download,
  ChevronUp, ChevronDown, ChevronsUpDown
} from 'lucide-react';

const STATUS_BAR_COLORS: Record<string, string> = {
  '정상': 'bg-green-500',
  '수량부족': 'bg-blue-500',
  '위치 다름': 'bg-purple-500',
  '스티커 필요': 'bg-indigo-400',
  '없음': 'bg-red-500',
  '불용예정': 'bg-rose-500',
};
const STATUS_ORDER = ['정상', '수량부족', '위치 다름', '스티커 필요', '없음', '불용예정'];

export default function AssetManager2026_1() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedLocation, setSelectedLocation] = useState<string>('전체');
  const [selectedStatus, setSelectedStatus] = useState<string>('전체');
  const [selectedMatch, setSelectedMatch] = useState<string>('전체');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortKeys, setSortKeys] = useState<{ field: 'location' | 'managed_id' | 'name'; dir: 'asc' | 'desc' }[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  useEffect(() => {
    fetchAssets();

    const makeChannel = () => supabase
      .channel('realtime_assets_2026_1')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assets_2026_1' }, (payload) => {
        if (payload.eventType === 'UPDATE') { setAssets(prev => prev.map(a => a.id === (payload.new as any).id ? payload.new : a)); }
        else { fetchAssets(); }
      })
      .subscribe();

    let channel = makeChannel();

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchAssets();
        supabase.removeChannel(channel);
        channel = makeChannel();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const fetchAssets = async () => {
    setLoading(true);
    const { data } = await supabase.from('assets_2026_1').select('*').limit(5000);
    setAssets(data || []);
    setLoading(false);
  };

  const locations = useMemo(() => {
    const locs = assets.map(a => a.location).filter(Boolean);
    return ['전체', ...Array.from(new Set(locs))];
  }, [assets]);

  const handleSort = (field: 'location' | 'managed_id' | 'name') => {
    setSortKeys(prev => {
      const idx = prev.findIndex(k => k.field === field);
      if (idx === -1) return [...prev, { field, dir: 'asc' as const }];
      if (prev[idx].dir === 'asc') return prev.map((k, i) => i === idx ? { ...k, dir: 'desc' as const } : k);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const filteredAssets = useMemo(() => {
    let result = assets.filter(a => {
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
        (a.specification?.toLowerCase().includes(query)) ||
        (a.memo?.toLowerCase().includes(query));

      return matchLocation && matchStatus && matchQuantity && matchSearch;
    });
    if (sortKeys.length > 0) {
      result = [...result].sort((a, b) => {
        for (const { field, dir } of sortKeys) {
          const aVal = (a[field] || '').toLowerCase();
          const bVal = (b[field] || '').toLowerCase();
          const cmp = aVal.localeCompare(bVal, 'ko');
          if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
        }
        return 0;
      });
    } else {
      result = [...result].sort((a, b) => {
        const locCmp = (a.location || '').localeCompare(b.location || '', 'ko');
        if (locCmp !== 0) return locCmp;
        return (a.name || '').localeCompare(b.name || '', 'ko');
      });
    }
    return result;
  }, [assets, selectedLocation, selectedStatus, selectedMatch, searchQuery, sortKeys]);

  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / ITEMS_PER_PAGE));
  const paginatedAssets = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAssets.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAssets, currentPage]);

  useEffect(() => { setCurrentPage(1); }, [selectedLocation, selectedStatus, selectedMatch, searchQuery]);

  const handleDownloadExcel = () => {
    const rows = filteredAssets.map(a => ({ '관리번호': a.managed_id || '', '물품명': a.name || '' }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '재물조사');
    XLSX.writeFile(wb, `재물조사_2026_1차_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  if (isAuthLoading) return null;

  const totalCount = assets.length;
  const checkedCount = assets.filter(a => a.status).length;
  const progressPercent = totalCount === 0 ? 0 : Math.round((checkedCount / totalCount) * 100);
  const uncheckedCount = totalCount - checkedCount;
  const statusCounts = STATUS_ORDER.reduce((acc, s) => { acc[s] = assets.filter(a => a.status === s).length; return acc; }, {} as Record<string, number>);

  const SortIcon = ({ field }: { field: 'location' | 'managed_id' | 'name' }) => {
    const idx = sortKeys.findIndex(k => k.field === field);
    if (idx === -1) return <ChevronsUpDown size={13} className="text-neutral-600 group-hover:text-neutral-400 shrink-0" />;
    const key = sortKeys[idx];
    return (
      <span className="flex items-center gap-0.5">
        {sortKeys.length > 1 && <span className="text-[9px] text-indigo-400 font-bold leading-none">{idx + 1}</span>}
        {key.dir === 'asc' ? <ChevronUp size={13} className="text-indigo-400 shrink-0" /> : <ChevronDown size={13} className="text-indigo-400 shrink-0" />}
      </span>
    );
  };

  const STATUS_CONFIG = [
    { label: '정상', icon: CheckCircle, activeClass: 'text-green-400 bg-green-500/20 border-green-500/50 shadow-[0_0_10px_rgba(34,197,94,0.2)]' },
    { label: '수량부족', icon: MinusCircle, activeClass: 'text-blue-400 bg-blue-500/20 border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.2)]' },
    { label: '위치 다름', icon: MapPin, activeClass: 'text-purple-400 bg-purple-500/20 border-purple-500/50 shadow-[0_0_10px_rgba(168,85,247,0.2)]' },
    { label: '스티커 필요', icon: AlertTriangle, activeClass: 'text-indigo-300 bg-indigo-400/20 border-indigo-400/50 shadow-[0_0_10px_rgba(245,158,11,0.2)]' },
    { label: '없음', icon: XCircle, activeClass: 'text-red-400 bg-red-500/20 border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.2)]' },
    { label: '불용예정', icon: Trash2, activeClass: 'text-rose-400 bg-rose-500/20 border-rose-500/50 shadow-[0_0_10px_rgba(244,63,94,0.2)]' }
  ];

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans selection:bg-indigo-400/30">

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <ScanBarcode className="w-6 h-6 text-indigo-400" /> 재물조사 관리 — 2026-1차
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">2026년 1차 재물조사 결과를 확인합니다. (읽기 전용)</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <ResetPushNotificationButton />
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>

      <div className="flex flex-wrap lg:flex-nowrap gap-3 w-full mb-6">
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto shrink-0">
          <Filter className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedLocation} onChange={(e) => setSelectedLocation(e.target.value)} className="w-full lg:w-36 bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer">
            {locations.map(loc => <option key={loc} value={loc}>{loc === '전체' ? '장소 전체' : loc}</option>)}
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto shrink-0">
          <CheckSquare className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="w-full lg:w-36 bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer">
            <option value="전체">상태 전체</option>
            <option value="미확인">미확인 (체크전)</option>
            <option value="정상">정상</option>
            <option value="수량부족">수량부족</option>
            <option value="위치 다름">위치 다름</option>
            <option value="스티커 필요">스티커 필요</option>
            <option value="없음">없음</option>
            <option value="불용예정">불용예정</option>
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto shrink-0">
          <Hash className="absolute left-3 w-4 h-4 text-neutral-400" />
          <select value={selectedMatch} onChange={(e) => setSelectedMatch(e.target.value)} className="w-full lg:w-36 bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 appearance-none cursor-pointer">
            <option value="전체">수량 전체</option>
            <option value="불일치">수량 불일치</option>
            <option value="일치">수량 일치</option>
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto flex-1">
          <Search className="absolute left-3 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="관리번호, 품명, 규격 검색..." aria-label="관리번호, 품명, 규격 검색" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full lg:w-56 bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400" />
        </div>
        <button onClick={handleDownloadExcel} className="w-full lg:w-auto flex items-center justify-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-md transition shrink-0 border border-emerald-500 shadow-sm active:scale-[0.97]">
          <Download size={16} /> 엑셀 다운로드 ({filteredAssets.length}건)
        </button>
        <Link href="/admin/assets" className="w-full lg:w-auto flex items-center justify-center gap-2 px-5 py-2 bg-indigo-400/20 hover:bg-indigo-400/30 text-indigo-300 font-bold rounded-md transition shrink-0 border border-indigo-400/40 shadow-sm shadow-indigo-400/10">
          <ScanBarcode size={16} /> 현재 재물조사
        </Link>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 mb-6 shadow-sm">
        <div className="flex justify-between items-end mb-2.5">
          <span className="text-sm font-bold text-neutral-300">재물조사 진행 상태</span>
          <span className="text-sm font-bold text-indigo-400">
            {checkedCount} <span className="text-neutral-500 font-medium">/ {totalCount}건</span> <span className="text-neutral-400 font-normal ml-1">({progressPercent}%)</span>
          </span>
        </div>
        <div className="w-full bg-neutral-950 border border-neutral-800 rounded-full h-3 overflow-hidden flex">
          {STATUS_ORDER.map(s => {
            const count = statusCounts[s] || 0;
            const pct = totalCount === 0 ? 0 : (count / totalCount) * 100;
            if (pct === 0) return null;
            return <div key={s} className={`${STATUS_BAR_COLORS[s]} h-3 transition-all duration-500 ease-out`} style={{ width: `${pct}%` }} title={`${s}: ${count}건`} />;
          })}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2.5">
          {STATUS_ORDER.map(s => {
            const count = statusCounts[s] || 0;
            if (count === 0) return null;
            return (
              <div key={s} className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                <span className={`w-2 h-2 rounded-full ${STATUS_BAR_COLORS[s]}`} />
                {s}: <span className="text-neutral-300 font-medium">{count}</span>
              </div>
            );
          })}
          {uncheckedCount > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
              <span className="w-2 h-2 rounded-full bg-neutral-600" />
              미확인: <span className="text-neutral-300 font-medium">{uncheckedCount}</span>
            </div>
          )}
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden shadow-xl flex flex-col">
        <div className="hidden md:block overflow-x-auto custom-scrollbar flex-1">
          <table className="w-full text-sm whitespace-nowrap table-fixed min-w-[1000px]">
            <thead className="bg-neutral-800 text-neutral-300 border-b border-neutral-700">
              <tr>
                <th className="p-3 text-left w-[12%]">
                  <button onClick={() => handleSort('location')} className="flex items-center gap-1 hover:text-indigo-300 transition group font-semibold">위치 <SortIcon field="location" /></button>
                </th>
                <th className="p-3 text-left w-[15%]">
                  <button onClick={() => handleSort('managed_id')} className="flex items-center gap-1 hover:text-indigo-300 transition group font-semibold">관리번호 <SortIcon field="managed_id" /></button>
                </th>
                <th className="p-3 text-left w-[20%]">
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => handleSort('name')} className="flex items-center gap-1 hover:text-indigo-300 transition group font-semibold">품명 <SortIcon field="name" /></button>
                    <span className="text-xs text-neutral-500 font-normal">/ 모델명 / 규격 / 메모</span>
                  </div>
                </th>
                <th className="p-3 text-center w-[8%]">수량</th>
                <th className="p-3 text-center w-[8%]">있는수량</th>
                <th className="p-3 text-center w-[37%]">상태</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {loading ? (
                <tr><td colSpan={6} className="p-8 text-center text-neutral-500">데이터를 불러오는 중입니다...</td></tr>
              ) : paginatedAssets.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-neutral-500">검색 결과가 없습니다.</td></tr>
              ) : (
                paginatedAssets.map((asset, idx) => {
                  const currentActual = asset.actual_quantity ?? asset.quantity;
                  const isMismatch = currentActual !== asset.quantity;
                  return (
                    <tr key={asset.id} className={`hover:bg-neutral-800/50 transition ${idx % 2 === 1 ? 'bg-neutral-950/40' : ''}`}>
                      <td className="p-3 text-neutral-400 truncate align-top pt-4" title={asset.location}>{asset.location}</td>
                      <td className="p-3 text-neutral-300 truncate align-top pt-4">{asset.managed_id}</td>
                      <td className="p-3 whitespace-normal align-top pt-4 pb-4">
                        <div className="font-bold text-neutral-100">{asset.name}</div>
                        <div className="text-neutral-400 text-[11px] mt-1.5 flex flex-col gap-1">
                          <div className="flex items-start gap-1">
                            <span className="text-neutral-500 font-medium shrink-0 w-9">모델명</span>
                            <span className="break-words leading-tight">{asset.model_name || '-'}</span>
                          </div>
                          <div className="flex items-start gap-1">
                            <span className="text-neutral-500 font-medium shrink-0 w-9">규격</span>
                            <span className="break-words leading-tight">{asset.specification || '-'}</span>
                          </div>
                        </div>
                        {asset.memo && (
                          <div className="mt-3 bg-neutral-950 border border-neutral-700/50 rounded p-2 text-xs text-neutral-400 leading-relaxed">
                            {asset.memo}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-center font-bold text-neutral-300 align-top pt-4">{asset.quantity}</td>
                      <td className="p-3 text-center align-top pt-4">
                        <span className={`text-sm font-bold ${isMismatch ? 'text-red-400' : 'text-neutral-300'}`}>
                          {currentActual}
                        </span>
                      </td>
                      <td className="p-3 align-top pt-3">
                        <div className="flex justify-center gap-1.5 flex-wrap">
                          {STATUS_CONFIG.map(({ label, icon: Icon, activeClass }) => {
                            const isActive = asset.status === label;
                            return (
                              <div key={label} className={`flex flex-col items-center justify-center p-2 w-[56px] rounded-md border cursor-default ${isActive ? activeClass : 'border-transparent text-neutral-600'}`}>
                                <Icon size={16} className="mb-1 shrink-0" />
                                <span className="text-[10px] font-medium leading-none w-full truncate text-center">{label}</span>
                              </div>
                            );
                          })}
                        </div>
                        {asset.status === '위치 다름' && asset.real_location && (
                          <p className="text-[10px] text-purple-400 text-center mt-1.5 break-all leading-snug">→ {asset.real_location}</p>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="md:hidden flex flex-col p-3 gap-3 bg-neutral-950">
          {loading ? (
            <div className="p-8 text-center text-neutral-500">데이터를 불러오는 중입니다...</div>
          ) : paginatedAssets.length === 0 ? (
            <div className="p-8 text-center text-neutral-500">검색 결과가 없습니다.</div>
          ) : (
            paginatedAssets.map((asset) => {
              const currentActual = asset.actual_quantity ?? asset.quantity;
              const isMismatch = currentActual !== asset.quantity;
              return (
                <div key={asset.id} className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 shadow-sm flex flex-col gap-4">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-bold text-indigo-400 bg-indigo-400/10 px-2.5 py-1 rounded w-fit border border-indigo-400/20">{asset.location}</span>
                      <span className="text-sm font-bold text-neutral-200 tracking-tight">{asset.managed_id}</span>
                    </div>
                    <div className="flex items-stretch gap-2 bg-neutral-950 px-3 py-2 rounded-lg border border-neutral-800 shrink-0">
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-[10px] text-neutral-500 mb-0.5">수량</span>
                        <span className="text-sm font-bold text-neutral-300">{asset.quantity}</span>
                      </div>
                      <span className="text-neutral-700 font-light mx-1 self-center">/</span>
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-[10px] text-neutral-500 mb-0.5">실사</span>
                        <span className={`text-sm font-bold ${isMismatch ? 'text-red-400' : 'text-indigo-400'}`}>
                          {currentActual}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="bg-neutral-950/50 p-3 rounded-md border border-neutral-800/50">
                    <div className="text-sm font-extrabold text-neutral-100 leading-snug">{asset.name}</div>
                    <div className="text-[11px] text-neutral-400 mt-2 flex flex-col gap-1.5">
                      <div className="flex items-start gap-1.5">
                        <span className="text-neutral-600 font-medium shrink-0 w-10">모델명</span>
                        <span className="break-all leading-snug">{asset.model_name || '-'}</span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <span className="text-neutral-600 font-medium shrink-0 w-10">규격</span>
                        <span className="break-all leading-snug">{asset.specification || '-'}</span>
                      </div>
                    </div>
                  </div>
                  {asset.memo && (
                    <div className="bg-neutral-950 border border-neutral-800 rounded-md p-2.5 text-xs text-neutral-400 leading-relaxed">
                      {asset.memo}
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    {STATUS_CONFIG.map(({ label, icon: Icon, activeClass }) => {
                      const isActive = asset.status === label;
                      return (
                        <div key={label} className={`flex flex-col items-center justify-center p-2.5 rounded-md border cursor-default overflow-hidden ${isActive ? activeClass : 'border-neutral-800 bg-neutral-950/50 text-neutral-600'}`}>
                          <Icon size={16} className="mb-1.5 shrink-0" />
                          <span className="text-[10px] font-bold leading-none truncate w-full text-center">{label}</span>
                        </div>
                      );
                    })}
                  </div>
                  {asset.status === '위치 다름' && asset.real_location && (
                    <p className="text-[10px] text-purple-400 break-all leading-snug px-1">→ {asset.real_location}</p>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex justify-between items-center p-4 bg-neutral-800/50 border-t border-neutral-700 shrink-0">
          <span className="text-xs text-neutral-400 font-medium">총 {filteredAssets.length}건</span>
          <div className="flex items-center gap-4">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="이전 페이지" className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition"><ChevronLeft size={16} /></button>
            <span className="text-sm font-bold text-neutral-200">{currentPage} <span className="text-neutral-500 font-normal">/ {totalPages}</span></span>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="다음 페이지" className="p-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition"><ChevronRight size={16} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
