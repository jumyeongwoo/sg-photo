"use client";
import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import {
  CheckCircle, AlertTriangle, XCircle, MinusCircle,
  Search, Filter, ChevronLeft, ChevronRight, CheckSquare,
  GraduationCap, ScanBarcode, MapPin, Trash2, RefreshCw, Download,
  ChevronUp, ChevronDown, ChevronsUpDown, History, Lightbulb
} from 'lucide-react';

const STATUS_CONFIG = [
  { label: '정상', icon: CheckCircle, activeClass: 'text-green-400 bg-green-500/20 border-green-500/50 shadow-[0_0_10px_rgba(34,197,94,0.2)]' },
  { label: '수량부족', icon: MinusCircle, activeClass: 'text-blue-400 bg-blue-500/20 border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.2)]' },
  { label: '이관필요', icon: MapPin, activeClass: 'text-purple-400 bg-purple-500/20 border-purple-500/50 shadow-[0_0_10px_rgba(168,85,247,0.2)]' },
  { label: '스티커 필요', icon: AlertTriangle, activeClass: 'text-indigo-300 bg-indigo-400/20 border-indigo-400/50 shadow-[0_0_10px_rgba(245,158,11,0.2)]' },
  { label: '없음', icon: XCircle, activeClass: 'text-red-400 bg-red-500/20 border-red-500/50 shadow-[0_0_10px_rgba(239,68,68,0.2)]' },
  { label: '불용예정', icon: Trash2, activeClass: 'text-rose-400 bg-rose-500/20 border-rose-500/50 shadow-[0_0_10px_rgba(244,63,94,0.2)]' }
];

const STATUS_BAR_COLORS: Record<string, string> = {
  '정상': 'bg-green-500',
  '수량부족': 'bg-blue-500',
  '이관필요': 'bg-purple-500',
  '스티커 필요': 'bg-indigo-400',
  '없음': 'bg-red-500',
  '불용예정': 'bg-rose-500',
};
const STATUS_ORDER = ['정상', '수량부족', '이관필요', '스티커 필요', '없음', '불용예정'];

const STATUS_TEXT_COLORS: Record<string, string> = {
  '정상': 'text-green-400',
  '수량부족': 'text-blue-400',
  '이관필요': 'text-purple-400',
  '위치 다름': 'text-purple-400',
  '스티커 필요': 'text-indigo-300',
  '없음': 'text-red-400',
  '불용예정': 'text-rose-400',
};

export default function AssetManager() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLocation, setSelectedLocation] = useState<string>('전체');
  const [selectedStatus, setSelectedStatus] = useState<string>('전체');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortKeys, setSortKeys] = useState<{ field: 'location' | 'managed_id' | 'name'; dir: 'asc' | 'desc' }[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  const [locationModal, setLocationModal] = useState({ show: false, assetId: null as number | null, location: '' });
  const [quantityModal, setQuantityModal] = useState({ show: false, assetId: null as number | null, assetName: '', bookQty: 1, actualQty: '' });
  const [confirmModal, setConfirmModal] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const [historyModal, setHistoryModal] = useState<{ show: boolean; data: any | null; managedId: string }>({ show: false, data: null, managedId: '' });
  const [archiveModal, setArchiveModal] = useState(false);
  const [infoAlert, setInfoAlert] = useState<{ show: boolean, message: string }>({ show: false, message: '' });

  useEffect(() => {
    fetchAssets();

    let channel = supabase
      .channel('realtime_assets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assets' }, (payload) => {
        if (payload.eventType === 'UPDATE') {
          setAssets(prev => prev.map(a => a.id === payload.new.id ? payload.new as any : a));
        } else {
          fetchAssets();
        }
      })
      .subscribe();

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchAssets();
        supabase.removeChannel(channel);
        channel = supabase
          .channel('realtime_assets')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'assets' }, (payload) => {
            if (payload.eventType === 'UPDATE') {
              setAssets(prev => prev.map(a => a.id === payload.new.id ? payload.new as any : a));
            } else {
              fetchAssets();
            }
          })
          .subscribe();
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
    const { data } = await supabase.from('assets').select('*').limit(5000);
    setAssets(data || []);
    setLoading(false);
  };

  const locations = useMemo(() => {
    const locs = assets.map(a => a.location).filter(Boolean);
    return ['전체', ...Array.from(new Set(locs)).sort()];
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
      const query = searchQuery.toLowerCase();
      const matchSearch = query === '' ||
        (a.managed_id?.toLowerCase().includes(query)) ||
        (a.name?.toLowerCase().includes(query)) ||
        (a.model_name?.toLowerCase().includes(query)) ||
        (a.specification?.toLowerCase().includes(query)) ||
        (a.memo?.toLowerCase().includes(query));
      return matchLocation && matchStatus && matchSearch;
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
  }, [assets, selectedLocation, selectedStatus, searchQuery, sortKeys]);

  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / ITEMS_PER_PAGE));
  const paginatedAssets = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAssets.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAssets, currentPage]);

  useEffect(() => { setCurrentPage(1); }, [selectedLocation, selectedStatus, searchQuery]);

  const handleResetData = async () => {
    if (!window.confirm('정말 모든 재물조사 데이터(상태, 수량, 위치 등)를 모두 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.')) return;
    setLoading(true);
    const { error } = await supabase.from('assets').update({ status: null, is_checked: null, checked_at: null, actual_quantity: null, real_location: null }).gt('id', 0);
    if (error) { setInfoAlert({ show: true, message: '초기화 중 오류가 발생했습니다.' }); }
    else { setInfoAlert({ show: true, message: '모든 데이터가 성공적으로 초기화되었습니다.' }); fetchAssets(); }
    setLoading(false);
  };

  const applyStatusChange = async (asset: any, clickedStatus: string) => {
    if (clickedStatus === '이관필요' && asset.status !== '이관필요') {
      setLocationModal({ show: true, assetId: asset.id, location: asset.real_location || '' });
      return;
    }
    if (clickedStatus === '수량부족' && asset.status !== '수량부족') {
      setQuantityModal({ show: true, assetId: asset.id, assetName: asset.name, bookQty: asset.quantity, actualQty: String(asset.actual_quantity ?? '') });
      return;
    }
    const newStatus = asset.status === clickedStatus ? null : clickedStatus;
    const payload: any = { status: newStatus, is_checked: newStatus !== null, checked_at: newStatus !== null ? new Date() : null };
    if (clickedStatus === '이관필요' && newStatus === null) payload.real_location = null;
    if (clickedStatus === '수량부족' && newStatus === null) payload.actual_quantity = null;
    setAssets(prev => prev.map(a => a.id === asset.id ? { ...a, ...payload } : a));
    await supabase.from('assets').update(payload).eq('id', asset.id);
  };

  const handleStatusClick = (asset: any, clickedStatus: string) => {
    if (asset.status === null) { applyStatusChange(asset, clickedStatus); return; }
    const isDeselect = asset.status === clickedStatus;
    const msg = isDeselect
      ? `"${asset.name}"의 "${clickedStatus}" 체크를 해제하시겠습니까?`
      : `"${asset.name}"의 상태를\n"${asset.status}" → "${clickedStatus}"(으)로 변경하시겠습니까?`;
    setConfirmModal({ message: msg, onConfirm: () => { setConfirmModal(null); applyStatusChange(asset, clickedStatus); } });
  };

  const handleLocationSubmit = async () => {
    if (!locationModal.location.trim()) { setInfoAlert({ show: true, message: '이관할 위치를 입력해주세요.' }); return; }
    const payload = { status: '이관필요', is_checked: true, checked_at: new Date(), real_location: locationModal.location.trim() };
    setAssets(prev => prev.map(a => a.id === locationModal.assetId ? { ...a, ...payload } : a));
    await supabase.from('assets').update(payload).eq('id', locationModal.assetId);
    setLocationModal({ show: false, assetId: null, location: '' });
  };

  const handleQuantitySubmit = async () => {
    const numValue = parseInt(quantityModal.actualQty);
    if (isNaN(numValue) || numValue < 0) { setInfoAlert({ show: true, message: '올바른 수량을 입력해주세요.' }); return; }
    const payload = { status: '수량부족', is_checked: true, checked_at: new Date(), actual_quantity: numValue };
    setAssets(prev => prev.map(a => a.id === quantityModal.assetId ? { ...a, ...payload } : a));
    await supabase.from('assets').update(payload).eq('id', quantityModal.assetId);
    setQuantityModal({ show: false, assetId: null, assetName: '', bookQty: 1, actualQty: '' });
  };

  const handleShowHistory = async (asset: any) => {
    const { data } = await supabase.from('assets_2026_1').select('*').eq('managed_id', asset.managed_id).maybeSingle();
    setHistoryModal({ show: true, data, managedId: asset.managed_id });
  };

  const handleDownloadExcel = () => {
    const rows: Record<string, string | number>[] = [];
    for (const a of filteredAssets) {
      const qty = a.quantity && a.quantity > 1 ? a.quantity : 1;
      for (let i = 0; i < qty; i++) {
        rows.push({ '관리번호': a.managed_id || '', '물품명': a.name || '' });
      }
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '재물조사');
    XLSX.writeFile(wb, `재물조사_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleDownloadLocationExcel = async () => {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    wb.creator = '신구대학교 사진영상콘텐츠과';
    wb.created = new Date();

    const STATUS_ROW_BG: Record<string, string> = {
      '수량부족':   'FFE0F2FE',
      '이관필요':   'FFF3E8FF',
      '스티커 필요': 'FFFEF9C3',
      '없음':       'FFFEE2E2',
      '불용예정':   'FFFFF1F2',
      '미확인':     'FFF3F4F6',
    };
    const STATUS_TEXT_COLOR: Record<string, string> = {
      '수량부족':   'FF1D6FA4',
      '이관필요':   'FF7C3AED',
      '스티커 필요': 'FFB45309',
      '없음':       'FFB91C1C',
      '불용예정':   'FF9F1239',
      '정상':       'FF16A34A',
      '미확인':     'FF9CA3AF',
    };

    // 재물조사대장 PDF 기준 장소 순서
    const LOCATION_ORDER = [
      '남관 100', '남관 102', '남관 103', '남관 105',
      '남관 112', '남관 112-1', '남관 113', '남관 113-1',
      '남관 200', '남관 201', '남관 203', '남관 203-1',
      '남관 213', '남관 305-1',
      '남관 B100', '남관 B101', '남관 B102', '남관 B102-1',
      '남관 B103', '남관 B103-1', '남관 B106',
      '남관 B112', '남관 B112-1', '남관 B113', '남관 B113-1',
      '우촌관 203', '미래창의관 211', '국제관 307', '국제관 606',
    ];

    // 장소별 분류
    const locationMap = new Map<string, typeof filteredAssets>();
    for (const a of filteredAssets) {
      const loc = a.location || '위치 미지정';
      if (!locationMap.has(loc)) locationMap.set(loc, []);
      locationMap.get(loc)!.push(a);
    }
    const sortedLocations = [...locationMap.keys()].sort((a, b) => {
      const ai = LOCATION_ORDER.indexOf(a);
      const bi = LOCATION_ORDER.indexOf(b);
      if (ai === -1 && bi === -1) return a.localeCompare(b, 'ko');
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });

    for (const loc of sortedLocations) {
      const items = locationMap.get(loc)!;
      const sheetName = loc.length > 31 ? loc.slice(0, 31) : loc;
      const ws = wb.addWorksheet(sheetName);

      // 인쇄 설정 (A4 가로, 1페이지 너비, 헤더 3행 반복)
      ws.pageSetup = {
        paperSize: 9,
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        printTitlesRow: '1:3',
        horizontalCentered: true,
        showGridLines: false,
      };
      ws.pageSetup.margins = { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } as any;

      // 컬럼 (A-G, 7열) — A4 가로 맞춤 확대
      ws.columns = [
        { key: 'no',         width: 7 },
        { key: 'managed_id', width: 20 },
        { key: 'name',       width: 40 },
        { key: 'model',      width: 24 },
        { key: 'spec',       width: 24 },
        { key: 'status',     width: 14 },
        { key: 'memo',       width: 50 },
      ];

      // Row 1: 타이틀 (A1:G1 병합)
      ws.mergeCells('A1:G1');
      const titleCell = ws.getCell('A1');
      titleCell.value = '재물조사 대장';
      titleCell.font = { name: 'Pretendard ExtraBold', size: 22, color: { argb: 'FF111111' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(1).height = 42;

      // Row 2: 부서명(좌, A2:F2 병합) + 장소:[장소명](우, G2)
      ws.mergeCells('A2:F2');
      const deptCell = ws.getCell('A2');
      deptCell.value = '사진영상콘텐츠과';
      deptCell.font = { name: 'Pretendard SemiBold', size: 13, color: { argb: 'FF333333' } };
      deptCell.alignment = { horizontal: 'left', vertical: 'middle' };
      deptCell.border = { bottom: { style: 'double', color: { argb: 'FF333333' } } };

      const locCell = ws.getCell('G2');
      locCell.value = `장소: ${loc}`;
      locCell.font = { name: 'Pretendard SemiBold', size: 13, color: { argb: 'FF333333' } };
      locCell.alignment = { horizontal: 'right', vertical: 'middle' };
      locCell.border = { bottom: { style: 'double', color: { argb: 'FF333333' } } };
      ws.getRow(2).height = 20;

      // Row 3: 헤더 — 진한 배경으로 강조
      const headerRow = ws.addRow(['연번', '관리번호', '품명', '모델명', '규격', '상태', '메모']);
      headerRow.height = 22;
      headerRow.eachCell(cell => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
        cell.font = { name: 'Pretendard SemiBold', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = {
          top:    { style: 'medium', color: { argb: 'FF111827' } },
          bottom: { style: 'medium', color: { argb: 'FF111827' } },
          left:   { style: 'thin',   color: { argb: 'FF374151' } },
          right:  { style: 'thin',   color: { argb: 'FF374151' } },
        };
      });

      // 데이터 행 — 지브라 스트라이프 + 명확한 구분선
      items.forEach((a, idx) => {
        const status = a.status || '미확인';
        // 상태색 있는 행은 상태색 유지, 정상/미확인은 홀짝 줄무늬
        let bgColor: string;
        if (STATUS_ROW_BG[status]) {
          bgColor = STATUS_ROW_BG[status];
        } else {
          // 정상: 흰색/연한회색 교대
          bgColor = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF3F4F6';
        }
        const isOdd = idx % 2 !== 0;
        const row = ws.addRow([
          idx + 1,
          a.managed_id || '',
          a.name || '',
          a.model_name || '',
          a.specification || '',
          status,
          a.memo || '',
        ]);
        row.height = 40;
        row.eachCell({ includeEmpty: true }, (cell, colNum) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
          // 행 구분선: thin + 뚜렷한 회색
          cell.border = {
            top:    { style: 'thin', color: { argb: isOdd ? 'FFAAAAAA' : 'FFBBBBBB' } },
            bottom: { style: 'thin', color: { argb: isOdd ? 'FFAAAAAA' : 'FFBBBBBB' } },
            left:   { style: 'thin', color: { argb: 'FF888888' } },
            right:  { style: 'thin', color: { argb: 'FF888888' } },
          };
          cell.font = { name: 'Pretendard', size: 12 };
          cell.alignment = { vertical: 'middle', wrapText: true };
          if (colNum === 1) cell.alignment = { ...cell.alignment, horizontal: 'center' };
          if (colNum === 6) {
            cell.font = { name: 'Pretendard SemiBold', size: 12, bold: true, color: { argb: STATUS_TEXT_COLOR[status] || 'FF555555' } };
            cell.alignment = { ...cell.alignment, horizontal: 'center' };
          }
        });
      });

      // 합계 행
      const countRow = ws.addRow(['', '', `총 ${items.length}건`, '', '', '', '']);
      countRow.height = 16;
      countRow.getCell(3).font = { name: 'Pretendard', size: 10, color: { argb: 'FF888888' } };
      countRow.getCell(3).alignment = { horizontal: 'right' };
      countRow.getCell(3).border = { top: { style: 'thin', color: { argb: 'FFCCCCCC' } } };

      // 인쇄 영역 및 푸터
      ws.pageSetup.printArea = `A1:G${items.length + 4}`;
      ws.headerFooter = {
        oddFooter:  `&L&9${loc}&R&9&P / &N 페이지`,
        evenFooter: `&L&9${loc}&R&9&P / &N 페이지`,
      };
    }

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `재물조사_장소별_${new Date().toISOString().slice(0, 10)}.xlsx`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const updateMemo = async (id: number, memoText: string) => {
    setAssets(prev => prev.map(a => a.id === id ? { ...a, memo: memoText } : a));
    await supabase.from('assets').update({ memo: memoText }).eq('id', id);
  };

  const assetStats = useMemo(() => {
    const totalCount = assets.length;
    let checkedCount = 0;
    const statusCounts: Record<string, number> = {};
    for (const a of assets) {
      if (a.status) { checkedCount++; statusCounts[a.status] = (statusCounts[a.status] || 0) + 1; }
    }
    const uncheckedCount = totalCount - checkedCount;
    const progressPercent = totalCount === 0 ? 0 : Math.round((checkedCount / totalCount) * 100);
    return { totalCount, checkedCount, uncheckedCount, progressPercent, statusCounts };
  }, [assets]);

  if (isAuthLoading) return null;

  const { totalCount, checkedCount, uncheckedCount, progressPercent, statusCounts } = assetStats;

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

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans selection:bg-indigo-400/30">

      {locationModal.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setLocationModal({ show: false, assetId: null, location: '' })}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white flex items-center gap-2"><MapPin className="text-purple-500 w-5 h-5" /> 이관 위치 입력</h3>
            <p className="text-xs text-neutral-400 leading-relaxed">이관이 필요한 경우, 이관할 위치를 입력해주세요.</p>
            <input type="text" autoFocus value={locationModal.location} onChange={e => setLocationModal({...locationModal, location: e.target.value})} placeholder="예: 남관 103" className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-purple-500 transition" onKeyDown={(e) => { if (e.key === 'Enter') handleLocationSubmit(); }} />
            <div className="flex justify-end gap-2 mt-2 border-t border-neutral-800 pt-4">
              <button onClick={() => setLocationModal({ show: false, assetId: null, location: '' })} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleLocationSubmit} className="px-5 py-2.5 bg-purple-600 text-white text-sm font-bold rounded-md hover:bg-purple-500 transition shadow-lg shadow-purple-500/20 active:scale-[0.97]">확인</button>
            </div>
          </div>
        </div>
      )}

      {quantityModal.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setQuantityModal({ show: false, assetId: null, assetName: '', bookQty: 1, actualQty: '' })}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white flex items-center gap-2"><MinusCircle className="text-blue-500 w-5 h-5" /> 실제 수량 입력</h3>
            <p className="text-xs text-neutral-400 leading-relaxed">실제 확인된 수량을 입력해주세요.<br /><span className="text-neutral-500">수량: {quantityModal.bookQty}개</span></p>
            <input type="number" autoFocus min={0} value={quantityModal.actualQty} onChange={e => setQuantityModal({...quantityModal, actualQty: e.target.value})} placeholder={`예: ${Math.max(0, quantityModal.bookQty - 1)}`} className="w-full bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-blue-500 transition" onKeyDown={(e) => { if (e.key === 'Enter') handleQuantitySubmit(); }} />
            <div className="flex justify-end gap-2 mt-2 border-t border-neutral-800 pt-4">
              <button onClick={() => setQuantityModal({ show: false, assetId: null, assetName: '', bookQty: 1, actualQty: '' })} className="px-4 py-2.5 text-sm font-bold text-neutral-400 hover:text-white transition">취소</button>
              <button onClick={handleQuantitySubmit} className="px-5 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-md hover:bg-blue-500 transition shadow-lg shadow-blue-500/20 active:scale-[0.97]">확인</button>
            </div>
          </div>
        </div>
      )}

      {historyModal.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setHistoryModal({ show: false, data: null, managedId: '' })}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-md p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white flex items-center gap-2"><History className="text-indigo-400 w-5 h-5" /> 이전 재물조사 이력</h3>
            <p className="text-xs text-neutral-500">관리번호: {historyModal.managedId} · 2026-1차</p>
            {historyModal.data ? (
              <div className="bg-neutral-950 rounded-lg p-4 border border-neutral-800 flex flex-col gap-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-500">상태</span>
                  <span className={`font-bold ${historyModal.data.status ? (STATUS_TEXT_COLORS[historyModal.data.status] || 'text-indigo-300') : 'text-neutral-500'}`}>
                    {historyModal.data.status || '미확인'}
                  </span>
                </div>
                {historyModal.data.actual_quantity != null && (
                  <div className="flex justify-between">
                    <span className="text-neutral-500">실사 수량</span>
                    <span className="font-bold text-neutral-200">{historyModal.data.actual_quantity} / {historyModal.data.quantity}</span>
                  </div>
                )}
                {historyModal.data.real_location && (
                  <div className="flex justify-between">
                    <span className="text-neutral-500">실제 위치</span>
                    <span className="font-bold text-purple-400">{historyModal.data.real_location}</span>
                  </div>
                )}
                {historyModal.data.memo && (
                  <div className="flex flex-col gap-1">
                    <span className="text-neutral-500">메모</span>
                    <span className="text-neutral-300 text-xs leading-relaxed">{historyModal.data.memo}</span>
                  </div>
                )}
                {historyModal.data.checked_at && (
                  <div className="flex justify-between">
                    <span className="text-neutral-500">확인 일시</span>
                    <span className="text-neutral-400 text-xs">{new Date(historyModal.data.checked_at).toLocaleString('ko-KR')}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-6 text-neutral-500">이전 재물조사 이력이 없습니다.</div>
            )}
            <div className="flex justify-end border-t border-neutral-800 pt-4">
              <button onClick={() => setHistoryModal({ show: false, data: null, managedId: '' })} className="px-5 py-2.5 bg-neutral-800 text-neutral-300 text-sm font-bold rounded-md hover:bg-neutral-700 transition">닫기</button>
            </div>
          </div>
        </div>
      )}

      {archiveModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setArchiveModal(false)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-xs p-6 shadow-2xl flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white flex items-center gap-2"><History className="text-indigo-400 w-5 h-5" /> 이전 재물조사 이력</h3>
            <p className="text-xs text-neutral-500">선택하면 해당 차수 재물조사 결과를 볼 수 있습니다.</p>
            <div className="flex flex-col gap-2">
              <Link href="/admin/assets-2026-1" onClick={() => setArchiveModal(false)} className="flex items-center justify-between px-4 py-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg transition group">
                <span className="text-sm font-bold text-neutral-200 group-hover:text-indigo-300 transition">2026-1차</span>
                <ChevronRight size={16} className="text-neutral-500 group-hover:text-indigo-300 transition" />
              </Link>
            </div>
            <div className="flex justify-end border-t border-neutral-800 pt-4">
              <button onClick={() => setArchiveModal(false)} className="px-5 py-2.5 bg-neutral-800 text-neutral-300 text-sm font-bold rounded-md hover:bg-neutral-700 transition">닫기</button>
            </div>
          </div>
        </div>
      )}

      {confirmModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setConfirmModal(null)}>
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-sm p-6 shadow-2xl flex flex-col gap-5" onClick={e => e.stopPropagation()}>
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 bg-indigo-400/10 border border-indigo-400/20 rounded-full flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-indigo-300" />
              </div>
              <h3 className="text-base font-bold text-white">상태 변경 확인</h3>
              <p className="text-sm text-neutral-400 leading-relaxed whitespace-pre-wrap">{confirmModal.message}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setConfirmModal(null)} className="flex-1 py-2.5 text-sm font-bold text-neutral-400 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-lg transition">취소</button>
              <button onClick={confirmModal.onConfirm} className="flex-1 py-2.5 text-sm font-bold text-white bg-indigo-500 hover:bg-indigo-400 rounded-lg transition shadow-lg shadow-indigo-400/20 active:scale-[0.97]">변경</button>
            </div>
          </div>
        </div>
      )}

      {infoAlert.show && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-indigo-400/20 border border-indigo-400/50 rounded-full flex items-center justify-center mb-4 text-indigo-400">
              <Lightbulb className="w-6 h-6" />
            </div>
            <p className="text-base text-neutral-200 font-medium mb-6 break-keep whitespace-pre-line">{infoAlert.message}</p>
            <button onClick={() => setInfoAlert({ show: false, message: '' })}
              className="w-full py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition">확인</button>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <ScanBarcode className="w-6 h-6 text-indigo-400" /> 재물조사 관리
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학과 자산 및 재물조사 대장을 관리하고 실사 현황을 파악합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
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
            <option value="이관필요">이관필요</option>
            <option value="스티커 필요">스티커 필요</option>
            <option value="없음">없음</option>
            <option value="불용예정">불용예정</option>
          </select>
        </div>
        <div className="relative flex items-center w-full sm:w-[calc(50%-6px)] lg:w-auto flex-1">
          <Search className="absolute left-3 w-4 h-4 text-neutral-400" />
          <input type="text" placeholder="관리번호, 품명, 규격 검색..." aria-label="관리번호, 품명, 규격 검색" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full lg:w-56 bg-neutral-900 border border-neutral-700 rounded-md pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-indigo-400" />
        </div>
        <button onClick={handleDownloadExcel} className="w-full lg:w-auto flex items-center justify-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-md transition shrink-0 border border-emerald-500 shadow-sm active:scale-[0.97]">
          <Download size={16} /> 분류 엑셀 ({filteredAssets.length}건)
        </button>
        <button onClick={handleDownloadLocationExcel} className="w-full lg:w-auto flex items-center justify-center gap-2 px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-md transition shrink-0 border border-sky-500 shadow-sm active:scale-[0.97]" title="장소별 시트 인쇄용 엑셀">
          <Download size={16} /> 장소별 엑셀 (인쇄용)
        </button>
        <button onClick={() => setArchiveModal(true)} className="w-full lg:w-auto flex items-center justify-center gap-2 px-4 py-2 bg-indigo-400/20 hover:bg-indigo-400/30 text-indigo-300 font-bold rounded-md transition shrink-0 border border-indigo-400/40 shadow-sm shadow-indigo-400/10" title="이전 재물조사 이력 보기">
          <History size={16} /><span className="lg:hidden">이전 재물조사</span>
        </button>
        {userInfo?.role === '조교' && (
          <button onClick={handleResetData} className="w-full lg:w-auto flex items-center justify-center gap-2 px-5 py-2 bg-neutral-800 text-neutral-300 font-bold rounded-md hover:bg-neutral-700 transition shrink-0 border border-neutral-700 shadow-sm">
            <RefreshCw size={16} className="text-indigo-400" /> 전체 초기화
          </button>
        )}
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
          <table className="w-full text-sm whitespace-nowrap table-fixed min-w-[900px]">
            <thead className="bg-neutral-800 text-neutral-300 border-b border-neutral-700">
              <tr>
                <th className="p-3 text-left w-[13%]">
                  <button onClick={() => handleSort('location')} className="flex items-center gap-1 hover:text-indigo-300 transition group font-semibold">위치 <SortIcon field="location" /></button>
                </th>
                <th className="p-3 text-left w-[15%]">
                  <button onClick={() => handleSort('managed_id')} className="flex items-center gap-1 hover:text-indigo-300 transition group font-semibold">관리번호 <SortIcon field="managed_id" /></button>
                </th>
                <th className="p-3 text-left w-[30%]">
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => handleSort('name')} className="flex items-center gap-1 hover:text-indigo-300 transition group font-semibold">품명 <SortIcon field="name" /></button>
                    <span className="text-xs text-neutral-500 font-normal">/ 모델명 / 규격 / 메모</span>
                  </div>
                </th>
                <th className="p-3 text-center w-[8%]">수량</th>
                <th className="p-3 text-center w-[34%]">상태체크</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {loading ? (
                <tr><td colSpan={5} className="p-8 text-center text-neutral-500">데이터를 불러오는 중입니다...</td></tr>
              ) : paginatedAssets.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-neutral-500">검색 결과가 없습니다.</td></tr>
              ) : (
                paginatedAssets.map((asset, idx) => (
                  <tr key={asset.id} className={`hover:bg-neutral-800/50 transition ${idx % 2 === 1 ? 'bg-neutral-950/40' : ''}`}>
                    <td className="p-3 truncate align-top pt-4" title={asset.location}>
                      {asset.location_changed ? (
                        <span className="inline-flex items-center gap-1 text-yellow-400 font-semibold">
                          <MapPin size={12} className="shrink-0 text-yellow-400" />
                          {asset.location}
                        </span>
                      ) : (
                        <span className="text-neutral-400">{asset.location}</span>
                      )}
                    </td>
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
                      <div className="mt-3">
                        <input type="text" defaultValue={asset.memo || ''} onBlur={(e) => updateMemo(asset.id, e.target.value)} placeholder="특이사항 메모 입력 (수정 시 바깥 클릭하여 저장)" className="w-full bg-neutral-950 border border-neutral-700/50 rounded p-2 text-xs text-neutral-300 focus:outline-none focus:border-indigo-400/50 transition-colors placeholder:text-neutral-600" />
                      </div>
                      <button onClick={() => handleShowHistory(asset)} className="mt-2 flex items-center gap-1.5 text-[11px] text-neutral-500 hover:text-indigo-300 transition">
                        <History size={12} /> 이전 재물조사 이력
                      </button>
                    </td>
                    <td className="p-3 text-center font-bold text-neutral-300 align-top pt-4">{asset.quantity}</td>
                    <td className="p-3 align-top pt-3">
                      <div className="flex justify-center gap-1.5 flex-wrap">
                        {STATUS_CONFIG.map(({ label, icon: Icon, activeClass }) => {
                          const isActive = asset.status === label;
                          return (
                            <button key={label} onClick={() => handleStatusClick(asset, label)} className={`flex flex-col items-center justify-center p-2 w-[56px] rounded-md transition-all border ${isActive ? activeClass : 'border-transparent text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800'}`}>
                              <Icon size={16} className="mb-1 shrink-0" />
                              <span className="text-[10px] font-medium leading-none w-full truncate text-center">{label}</span>
                            </button>
                          );
                        })}
                      </div>
                      {asset.status === '이관필요' && asset.real_location && (
                        <p className="text-[10px] text-purple-400 text-center mt-1.5 break-all leading-snug">→ {asset.real_location}</p>
                      )}
                      {asset.status === '수량부족' && asset.actual_quantity != null && (
                        <p className="text-[10px] text-blue-400 text-center mt-1.5 font-bold">{asset.actual_quantity}/{asset.quantity}</p>
                      )}
                    </td>
                  </tr>
                ))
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
            paginatedAssets.map((asset) => (
              <div key={asset.id} className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 shadow-sm flex flex-col gap-4">
                <div className="flex justify-between items-start gap-2">
                  <div className="flex flex-col gap-2">
                    {asset.location_changed ? (
                      <span className="text-xs font-bold text-yellow-400 bg-yellow-500/10 px-2.5 py-1 rounded w-fit border border-yellow-500/40 flex items-center gap-1">
                        <MapPin size={11} className="shrink-0" />{asset.location}
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-indigo-400 bg-indigo-400/10 px-2.5 py-1 rounded w-fit border border-indigo-400/20">{asset.location}</span>
                    )}
                    <span className="text-sm font-bold text-neutral-200 tracking-tight">{asset.managed_id}</span>
                  </div>
                  <div className="flex items-stretch gap-2">
                    <div className="bg-neutral-950 px-3 py-2 rounded-lg border border-neutral-800 text-center flex flex-col items-center justify-center">
                      <span className="text-[10px] text-neutral-500 block mb-0.5">수량</span>
                      <span className="text-sm font-bold text-neutral-300">
                        {asset.status === '수량부족' && asset.actual_quantity != null
                          ? <><span className="text-blue-400">{asset.actual_quantity}</span><span className="text-neutral-500 font-normal">/{asset.quantity}</span></>
                          : asset.quantity}
                      </span>
                    </div>
                    <button onClick={() => handleShowHistory(asset)} className="flex flex-col items-center justify-center gap-0.5 px-3 py-2 text-neutral-500 hover:text-indigo-300 transition bg-neutral-950 border border-neutral-800 rounded-lg">
                      <History size={16} />
                      <span className="text-[9px]">이전이력</span>
                    </button>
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
                <input type="text" defaultValue={asset.memo || ''} onBlur={(e) => updateMemo(asset.id, e.target.value)} placeholder="특이사항 메모 입력 (입력 후 바깥 클릭하여 저장)" className="w-full bg-neutral-950 border border-neutral-800 rounded-md p-2.5 text-xs text-neutral-300 focus:outline-none focus:border-indigo-400/50 transition-colors placeholder:text-neutral-600" />
                <div className="grid grid-cols-3 gap-2">
                  {STATUS_CONFIG.map(({ label, icon: Icon, activeClass }) => {
                    const isActive = asset.status === label;
                    return (
                      <button key={label} onClick={() => handleStatusClick(asset, label)} className={`flex flex-col items-center justify-center p-2.5 rounded-md transition-all border overflow-hidden ${isActive ? activeClass : 'border-neutral-800 bg-neutral-950/50 text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800'}`}>
                        <Icon size={16} className="mb-1.5 shrink-0" />
                        <span className="text-[10px] font-bold leading-none truncate w-full text-center">{label}</span>
                      </button>
                    );
                  })}
                </div>
                {asset.status === '이관필요' && asset.real_location && (
                  <p className="text-[10px] text-purple-400 break-all leading-snug px-1">→ {asset.real_location}</p>
                )}
                {asset.status === '수량부족' && asset.actual_quantity != null && (
                  <p className="text-[10px] text-blue-400 font-bold px-1">{asset.actual_quantity}/{asset.quantity}</p>
                )}
              </div>
            ))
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
