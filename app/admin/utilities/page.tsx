"use client";
import React, { useState, useRef, useMemo } from 'react';
import Link from 'next/link';
import ResetPushNotificationButton from '@/components/ResetPushNotificationButton';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import {
  GraduationCap, Wrench, FolderOpen, Upload, X,
  Download, RefreshCw, Scissors, Trash2, List,
  ToggleLeft, ToggleRight, ChevronDown, ChevronUp
} from 'lucide-react';

type SemType = '1' | '2';
type DocType = 'range' | 'per-semester' | 'per-semester-combined' | 'per-year' | 'year-range';

interface DocTemplate {
  name: string; code: string; type: DocType; category: string; defaultBox: number;
}
interface DocItem {
  id: string; name: string; period: string; code: string;
  category: string; enabled: boolean; boxId: number;
}

const TEMPLATES: DocTemplate[] = [
  { name: '장학생 추천서류',               code: '1',           type: 'range',                category: '장학',   defaultBox: 1 },
  { name: '위원회',                         code: '2',           type: 'range',                category: '위원회', defaultBox: 1 },
  { name: '근무상황카드',                   code: '3',           type: 'per-semester',          category: '근무',   defaultBox: 1 },
  { name: '실험실습일지',                   code: '4A-1',        type: 'per-semester',          category: '실습',   defaultBox: 2 },
  { name: '실습재료비대장',                 code: '4A-2',        type: 'per-semester',          category: '실습',   defaultBox: 2 },
  { name: '준소모품대장',                   code: '4A-3',        type: 'range',                category: '비품',   defaultBox: 2 },
  { name: '기자재 및 비품대장',             code: '4B-1',        type: 'per-year',              category: '비품',   defaultBox: 2 },
  { name: '교과분담명세표\n성적일람표',     code: '6-1A & 6-6A', type: 'range',                category: '교과',   defaultBox: 3 },
  { name: '학과별시간표\n교수별시간표',     code: '6-1B & 6-1C', type: 'range',                category: '교과',   defaultBox: 3 },
  { name: '보강계획서\n보강결과보고서',     code: '6',           type: 'range',                category: '교과',   defaultBox: 3 },
  { name: '학생수강신청확인서',             code: '6-3A',        type: 'per-semester-combined', category: '수강',   defaultBox: 3 },
  { name: '수강신청일람표\n학점취득집계표', code: '6-3B & 6-6B', type: 'range',                category: '수강',   defaultBox: 3 },
  { name: '강의 및 실험실습계획서',         code: '6-4',         type: 'per-semester',          category: '교과',   defaultBox: 3 },
  { name: '출석부',                         code: '6-5A',        type: 'per-semester',          category: '출석',   defaultBox: 3 },
  { name: '성적평가표',                     code: '6-5B',        type: 'per-semester',          category: '성적',   defaultBox: 3 },
  { name: '출석인정허가원',                 code: '6-7',         type: 'range',                category: '출석',   defaultBox: 3 },
  { name: '사회봉사',                       code: '7',           type: 'range',                category: '봉사',   defaultBox: 4 },
  { name: '연구실 안전관리',                code: '9-1',         type: 'range',                category: '안전',   defaultBox: 4 },
  { name: '안전교육 결과표',                code: '9-2',         type: 'year-range',            category: '안전',   defaultBox: 4 },
  { name: '휴학계획서',                     code: '학과보관',    type: 'range',                category: '학생',   defaultBox: 4 },
  { name: '조기취업',                       code: '학과보관',    type: 'year-range',            category: '학생',   defaultBox: 4 },
];

function computeAllSems(sy: number, ss: SemType, ey: number, es: SemType): string[] {
  const result: string[] = [];
  for (let y = sy; y <= ey; y++) {
    const addFirst = !(y === sy && ss === '2');
    const addSecond = y < ey || es === '2';
    if (addFirst) { result.push(`${y}-1`); result.push(`${y}-S`); }
    if (addSecond) { result.push(`${y}-2`); result.push(`${y}-W`); }
  }
  return result;
}

function computeItems(sy: number, ss: SemType, ey: number, es: SemType): DocItem[] {
  const rangeStr = `${sy}-${ss} ~ ${ey}-${es}`;
  const yearRangeStr = `${sy} ~ ${ey}`;
  const regSems: string[] = [];
  for (let y = sy; y <= ey; y++) {
    if (!(y === sy && ss === '2')) regSems.push(`${y}-1`);
    if (y < ey || es === '2') regSems.push(`${y}-2`);
  }
  const items: DocItem[] = [];
  let c = 0;
  for (const t of TEMPLATES) {
    switch (t.type) {
      case 'range':
        items.push({ id: `g${c++}`, name: t.name, period: rangeStr, code: t.code, category: t.category, enabled: true, boxId: t.defaultBox });
        break;
      case 'year-range':
        items.push({ id: `g${c++}`, name: t.name, period: yearRangeStr, code: t.code, category: t.category, enabled: true, boxId: t.defaultBox });
        break;
      case 'per-semester':
        for (const sem of regSems) items.push({ id: `g${c++}`, name: t.name, period: sem, code: t.code, category: t.category, enabled: true, boxId: t.defaultBox });
        break;
      case 'per-year':
        for (let y = sy; y <= ey; y++) items.push({ id: `g${c++}`, name: t.name, period: `${y}`, code: t.code, category: t.category, enabled: true, boxId: t.defaultBox });
        break;
      case 'per-semester-combined':
        for (const sem of regSems) {
          const [y, s] = sem.split('-');
          items.push({ id: `g${c++}`, name: t.name, period: `${y}-${s}, ${y}-${s === '1' ? 'S' : 'W'}`, code: t.code, category: t.category, enabled: true, boxId: t.defaultBox });
        }
        break;
    }
  }
  return items;
}

const isRangeValid = (sy: number, ss: SemType, ey: number, es: SemType) =>
  sy < ey || (sy === ey && (ss === '1' || es === '2'));

const thin = { style: 'thin' as const };
const hair = { style: 'hair' as const };

const TABS = [{ id: 'audit', label: '감사 파일철 양식 생성', icon: FolderOpen }];

export default function UtilitiesPage() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState('audit');
  const [deptName, setDeptName] = useState('사진영상콘텐츠과');
  const [logoBase64, setLogoBase64] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoExt, setLogoExt] = useState<'png' | 'jpeg'>('png');
  const [startYear, setStartYear] = useState(new Date().getFullYear());
  const [startSem, setStartSem] = useState<SemType>('1');
  const [endYear, setEndYear] = useState(new Date().getFullYear());
  const [endSem, setEndSem] = useState<SemType>('2');
  const [allSems, setAllSems] = useState<string[]>([]);
  const [activeSems, setActiveSems] = useState<Set<string>>(new Set());
  const [items, setItems] = useState<DocItem[]>([]);
  const [applied, setApplied] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [collapsedBoxes, setCollapsedBoxes] = useState<Set<number>>(new Set());

  const { valid, enabledItems, allBoxIds, maxBox } = useMemo(() => {
    const valid = isRangeValid(startYear, startSem, endYear, endSem);
    const enabledItems = items.filter(i => i.enabled);
    const allBoxIds = items.length > 0
      ? Array.from(new Set([1, 2, 3, 4, ...items.map(i => i.boxId)])).sort((a, b) => a - b)
      : [1, 2, 3, 4];
    const maxBox = Math.max(...allBoxIds);
    return { valid, enabledItems, allBoxIds, maxBox };
  }, [startYear, startSem, endYear, endSem, items]);

  if (isAuthLoading) return null;

  const handleApply = () => {
    if (!valid) return;
    const sems = computeAllSems(startYear, startSem, endYear, endSem);
    setAllSems(sems);
    setActiveSems(new Set(sems));
    setItems(computeItems(startYear, startSem, endYear, endSem));
    setApplied(true);
    setCollapsedBoxes(new Set());
  };

  const handleToggleSem = (sem: string) => {
    const wasActive = activeSems.has(sem);
    const next = new Set(activeSems);
    if (wasActive) next.delete(sem); else next.add(sem);
    setActiveSems(next);
    const isSpecial = sem.endsWith('-S') || sem.endsWith('-W');
    setItems(prev => prev.map(item => {
      const matches = isSpecial
        ? item.period.includes(`, ${sem}`) || item.period === sem
        : item.period === sem || item.period.startsWith(`${sem},`);
      return matches ? { ...item, enabled: !wasActive } : item;
    }));
  };

  const handleSplit = (id: string) => {
    setItems(prev => {
      const idx = prev.findIndex(i => i.id === id);
      if (idx < 0) return prev;
      const item = prev[idx];
      return [
        ...prev.slice(0, idx),
        { ...item, id: `${id}-a`, name: `${item.name} (1/2)` },
        { ...item, id: `${id}-b`, name: `${item.name} (2/2)` },
        ...prev.slice(idx + 1),
      ];
    });
  };

  const handleDelete = (id: string) => setItems(prev => prev.filter(i => i.id !== id));

  const handleUpdateItem = (id: string, patch: Partial<DocItem>) =>
    setItems(prev => prev.map(i => i.id === id ? { ...i, ...patch } : i));

  const toggleBox = (boxId: number) => {
    setCollapsedBoxes(prev => {
      const next = new Set(prev);
      if (next.has(boxId)) next.delete(boxId); else next.add(boxId);
      return next;
    });
  };

  const handleLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      setLogoPreview(result);
      setLogoBase64(result.split(',')[1]);
      setLogoExt(file.type.includes('jpeg') || file.type.includes('jpg') ? 'jpeg' : 'png');
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = async () => {
    if (!applied || enabledItems.length === 0) return;
    setGenerating(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = deptName;
      wb.created = new Date();
      const rangeStr = `${startYear}-${startSem} ~ ${endYear}-${endSem}`;

      // ── 1. 파일철 현황 ──────────────────────────────────────
      const wsList = wb.addWorksheet('파일철 현황');
      wsList.columns = [
        { width: 5 }, { width: 8 }, { width: 12 }, { width: 38 },
        { width: 14 }, { width: 24 }, { width: 22 }, { width: 10 },
      ];
      wsList.mergeCells('A1:H1');
      const titleCell = wsList.getCell('A1');
      titleCell.value = '파  일  철  현  황';
      titleCell.font = { name: 'Pretendard ExtraBold', size: 18, bold: true };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      titleCell.border = { bottom: { style: 'medium' } };
      wsList.getRow(1).height = 36;

      wsList.mergeCells('A2:E2');
      const d2 = wsList.getCell('A2');
      d2.value = `부  서: ${deptName}`;
      d2.font = { name: 'Pretendard SemiBold', size: 11 };
      d2.alignment = { horizontal: 'left', vertical: 'middle' };
      wsList.mergeCells('F2:H2');
      const e2 = wsList.getCell('F2');
      e2.value = `기  간: ${rangeStr}`;
      e2.font = { name: 'Pretendard SemiBold', size: 11 };
      e2.alignment = { horizontal: 'right', vertical: 'middle' };
      wsList.getRow(2).height = 18;

      const hdr = wsList.addRow(['#', '박스', '분류', '서류명', '분류기호', '파일명', '대상시기', '비고']);
      hdr.height = 16;
      hdr.eachCell(cell => {
        cell.font = { name: 'Pretendard SemiBold', size: 10, bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
        cell.border = { top: thin, bottom: { style: 'medium' }, left: thin, right: thin };
      });

      let seq = 1;
      for (const item of enabledItems) {
        const row = wsList.addRow([
          seq++, `박스${item.boxId}`, item.category,
          item.name.replace('\n', '\n'), item.code,
          item.name.replace('\n', ' / '), item.period, '',
        ]);
        row.height = 14;
        row.eachCell({ includeEmpty: true }, cell => {
          cell.font = { name: 'Pretendard', size: 10 };
          cell.alignment = { vertical: 'middle', wrapText: true };
          cell.border = { top: hair, bottom: hair, left: thin, right: thin };
        });
        row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(7).font = { name: 'Pretendard SemiBold', size: 10 };
      }
      const totRow = wsList.addRow(['', '', '', `총 ${enabledItems.length}건`, '', '', '', '']);
      totRow.getCell(4).font = { name: 'Pretendard', size: 9, color: { argb: 'FF888888' } };
      totRow.getCell(4).alignment = { horizontal: 'right' };

      // ── 2. 박스부착(3입) ────────────────────────────────────
      const wsBox = wb.addWorksheet('박스부착(3입)');
      wsBox.columns = [
        { width: 11.5 }, { width: 31.0 },
        { width: 11.5 }, { width: 31.0 },
        { width: 11.5 }, { width: 31.0 },
      ];
      wsBox.pageSetup = {
        paperSize: 9, orientation: 'portrait',
        fitToPage: true, fitToWidth: 1, fitToHeight: 0,
        margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.1, footer: 0.1 } as any,
      };
      for (let i = 0; i < enabledItems.length; i++) {
        const rowIdx = Math.floor(i / 3) + 1;
        const colOff = (i % 3) * 2 + 1;
        const item = enabledItems[i];
        const bRow = wsBox.getRow(rowIdx);
        if (!bRow.height || bRow.height < 45.2) bRow.height = 45.2;
        const pC = bRow.getCell(colOff);
        pC.value = item.period;
        pC.font = { name: 'Pretendard', size: 10 };
        pC.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        pC.border = { top: thin, bottom: thin, left: thin, right: thin };
        const nC = bRow.getCell(colOff + 1);
        nC.value = item.name.replace('\n', ' / ');
        nC.font = { name: 'Pretendard SemiBold', size: 10 };
        nC.alignment = { vertical: 'middle', wrapText: true };
        nC.border = { top: thin, bottom: thin, left: thin, right: thin };
      }
      const deptRowNum = Math.ceil(enabledItems.length / 3) + 1;
      wsBox.mergeCells(deptRowNum, 1, deptRowNum, 6);
      const deptBoxCell = wsBox.getCell(deptRowNum, 1);
      deptBoxCell.value = deptName;
      deptBoxCell.font = { name: 'Pretendard SemiBold', size: 12, bold: true };
      deptBoxCell.alignment = { horizontal: 'center', vertical: 'middle' };
      deptBoxCell.border = { top: thin, bottom: thin, left: thin, right: thin };
      deptBoxCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
      wsBox.getRow(deptRowNum).height = 24;

      // ── 3. 파일부착(전면) ───────────────────────────────────
      const wsFront = wb.addWorksheet('파일부착(전면)');
      wsFront.columns = [{ width: 87.875 }];
      wsFront.pageSetup = {
        paperSize: 9, orientation: 'portrait',
        fitToPage: true, fitToWidth: 1, fitToHeight: 0,
        margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.1, footer: 0.1 } as any,
      };
      let logoImageId: number | null = null;
      if (logoBase64) logoImageId = wb.addImage({ base64: logoBase64, extension: logoExt });

      let fr = 1;
      for (const item of enabledItems) {
        wsFront.getRow(fr).height = 14.1; fr++;
        const pRow = wsFront.getRow(fr); pRow.height = 56.85;
        const pCell = pRow.getCell(1);
        pCell.value = item.period;
        pCell.font = { name: 'Pretendard SemiBold', size: 22, bold: true, color: { argb: 'FF222222' } };
        pCell.alignment = { horizontal: 'center', vertical: 'middle' };
        pCell.border = { top: thin, left: thin, right: thin };
        fr++;
        const nRow = wsFront.getRow(fr); nRow.height = 141.6;
        const nCell = nRow.getCell(1);
        nCell.value = item.name;
        nCell.font = { name: 'Pretendard ExtraBold', size: 36, bold: true, color: { argb: 'FF111111' } };
        nCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        nCell.border = { left: thin, right: thin };
        fr++;
        for (let s = 0; s < 3; s++) {
          const sp = wsFront.getRow(fr); sp.height = 14.1;
          sp.getCell(1).border = { left: thin, right: thin };
          fr++;
        }
        const logoRowNum = fr;
        const lRow = wsFront.getRow(fr); lRow.height = 56.85;
        lRow.getCell(1).border = { left: thin, right: thin };
        if (logoImageId !== null) {
          wsFront.addImage(logoImageId, {
            tl: { col: 0, row: logoRowNum - 1 } as any,
            ext: { width: 130, height: 50 },
          });
        }
        fr++;
        const dRow = wsFront.getRow(fr); dRow.height = 56.85;
        const dCell = dRow.getCell(1);
        dCell.value = deptName;
        dCell.font = { name: 'Pretendard SemiBold', size: 20, bold: true, color: { argb: 'FF333333' } };
        dCell.alignment = { horizontal: 'center', vertical: 'middle' };
        dCell.border = { bottom: thin, left: thin, right: thin };
        fr++;
        wsFront.getRow(fr).height = 14.1; fr++;
      }

      // ── 4. 파일부착(측면) ───────────────────────────────────
      const wsSide = wb.addWorksheet('파일부착(측면)');
      wsSide.columns = [
        { width: 11.5 }, { width: 31.0 },
        { width: 11.5 }, { width: 31.0 },
        { width: 11.5 }, { width: 31.0 },
      ];
      wsSide.pageSetup = {
        paperSize: 9, orientation: 'portrait',
        fitToPage: true, fitToWidth: 1, fitToHeight: 0,
        margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.1, footer: 0.1 } as any,
      };
      for (let i = 0; i < enabledItems.length; i++) {
        const rowIdx = Math.floor(i / 3) + 1;
        const colOff = (i % 3) * 2 + 1;
        const item = enabledItems[i];
        const sRow = wsSide.getRow(rowIdx);
        if (!sRow.height || sRow.height < 35.25) sRow.height = 35.25;
        const pC = sRow.getCell(colOff);
        pC.value = item.period;
        pC.font = { name: 'Pretendard', size: 11 };
        pC.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        pC.border = { top: thin, bottom: thin, left: thin, right: thin };
        const nC = sRow.getCell(colOff + 1);
        nC.value = item.name.replace('\n', ' / ');
        nC.font = { name: 'Pretendard SemiBold', size: 11 };
        nC.alignment = { vertical: 'middle', wrapText: true };
        nC.border = { top: thin, bottom: thin, left: thin, right: thin };
      }

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `감사파일철_양식_${startYear}-${startSem}_${endYear}-${endSem}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setGenerating(false);
    }
  };

  // TABS moved to module scope above

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans selection:bg-indigo-400/30">
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Wrench className="w-6 h-6 text-indigo-400" /> 유틸리티
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학과 업무에 필요한 다양한 기능을 제공합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <ResetPushNotificationButton />
          <Link href="/" onClick={() => sessionStorage.setItem('viewAsStudent', 'true')} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">
              {userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}
            </span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>

      {/* Tab bar */}
      <div className="flex gap-0 mb-6 border-b border-neutral-800 overflow-x-auto scrollbar-none">
        {TABS.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors -mb-px ${
                isActive
                  ? 'border-indigo-400 text-indigo-300 bg-indigo-400/5'
                  : 'border-transparent text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900/50'
              }`}
            >
              <Icon className="w-4 h-4" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* Audit tab */}
      {activeTab === 'audit' && (
        <div className="flex flex-col gap-5">

          {/* Settings */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-neutral-800">
              <span className="text-sm font-bold text-neutral-200">기본 설정</span>
            </div>
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-500 uppercase tracking-wider">학과명</label>
                <input
                  type="text" value={deptName} onChange={e => setDeptName(e.target.value)}
                  className="bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-400 transition"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
                  학과 로고 <span className="text-neutral-600 font-normal normal-case">(선택, PNG/JPG)</span>
                </label>
                <div className="flex items-center gap-3 flex-wrap">
                  <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-md text-sm text-neutral-300 hover:bg-neutral-700 transition">
                    <Upload size={13} /> 로고 업로드
                  </button>
                  {logoPreview ? (
                    <div className="flex items-center gap-2 bg-neutral-800 border border-neutral-700 rounded-md px-2 py-1">
                      <img src={logoPreview} alt="logo" className="h-7 w-auto rounded" />
                      <button onClick={() => { setLogoPreview(null); setLogoBase64(null); if (fileInputRef.current) fileInputRef.current.value = ''; }} aria-label="로고 제거" className="text-neutral-500 hover:text-red-400 transition">
                        <X size={13} />
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-neutral-600">첨부 안 하면 공백 처리</span>
                  )}
                  <input ref={fileInputRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleLogo} />
                </div>
              </div>
              <div className="flex flex-col gap-3 md:col-span-2">
                <label className="text-xs font-bold text-neutral-500 uppercase tracking-wider">감사 기간</label>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <input type="number" value={startYear} onChange={e => setStartYear(Number(e.target.value))}
                      className="w-[72px] bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 text-center" />
                    <select value={startSem} onChange={e => setStartSem(e.target.value as SemType)}
                      className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm text-white focus:outline-none focus:border-indigo-400">
                      <option value="1">1학기</option>
                      <option value="2">2학기</option>
                    </select>
                  </div>
                  <span className="text-neutral-500 font-bold">~</span>
                  <div className="flex items-center gap-2">
                    <input type="number" value={endYear} onChange={e => setEndYear(Number(e.target.value))}
                      className="w-[72px] bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm text-white focus:outline-none focus:border-indigo-400 text-center" />
                    <select value={endSem} onChange={e => setEndSem(e.target.value as SemType)}
                      className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm text-white focus:outline-none focus:border-indigo-400">
                      <option value="1">1학기</option>
                      <option value="2">2학기</option>
                    </select>
                  </div>
                  <button
                    onClick={handleApply}
                    disabled={!valid}
                    className="flex items-center gap-2 px-4 py-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 disabled:cursor-not-allowed border border-neutral-700 rounded-md text-sm text-neutral-200 font-semibold transition"
                  >
                    <List size={14} /> 목록 생성
                  </button>
                </div>
                {!valid && <p className="text-xs text-red-400">종료 학기가 시작 학기보다 앞설 수 없습니다.</p>}
              </div>
            </div>
          </div>

          {applied && (
            <>
              {/* Semester chips */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 flex flex-col gap-3">
                <div className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
                  학기 선택 <span className="text-neutral-600 font-normal normal-case ml-1">— 클릭으로 해당 학기 항목 제외/포함</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allSems.map(sem => {
                    const isSpecial = sem.endsWith('-S') || sem.endsWith('-W');
                    const isActive = activeSems.has(sem);
                    return (
                      <button
                        key={sem}
                        onClick={() => handleToggleSem(sem)}
                        className={`flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold border transition ${
                          isActive
                            ? isSpecial
                              ? 'bg-sky-500/10 text-sky-400 border-sky-500/20 hover:opacity-70'
                              : 'bg-indigo-400/10 text-indigo-300 border-indigo-400/20 hover:opacity-70'
                            : 'bg-neutral-800/50 text-neutral-600 border-neutral-700 line-through hover:bg-neutral-700/50'
                        }`}
                      >
                        {sem}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Document list */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-sm font-bold text-neutral-300">
                    파일철 목록
                    <span className="text-neutral-600 font-normal text-xs ml-2">
                      {enabledItems.length}건 포함 / {items.length}건 전체
                    </span>
                  </span>
                </div>

                {allBoxIds.map(boxId => {
                  const boxItems = items.filter(i => i.boxId === boxId);
                  if (boxItems.length === 0) return null;
                  const isCollapsed = collapsedBoxes.has(boxId);
                  const enabledCount = boxItems.filter(i => i.enabled).length;
                  return (
                    <div key={boxId} className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
                      <button
                        onClick={() => toggleBox(boxId)}
                        className="w-full flex items-center justify-between px-4 py-3 hover:bg-neutral-800/40 transition text-left"
                      >
                        <div className="flex items-center gap-3">
                          <span className="px-2.5 py-0.5 bg-indigo-400/10 text-indigo-300 border border-indigo-400/20 rounded-md text-xs font-bold shrink-0">
                            박스 {boxId}
                          </span>
                          <span className="text-sm font-semibold text-neutral-200">{enabledCount}건 포함</span>
                          {enabledCount < boxItems.length && (
                            <span className="text-xs text-neutral-600">{boxItems.length - enabledCount}건 제외</span>
                          )}
                        </div>
                        {isCollapsed
                          ? <ChevronDown size={15} className="text-neutral-500 shrink-0" />
                          : <ChevronUp size={15} className="text-neutral-500 shrink-0" />}
                      </button>

                      {!isCollapsed && (
                        <div className="border-t border-neutral-800">
                          <div className="hidden md:grid px-4 py-2 bg-neutral-950/40 text-[10px] font-bold text-neutral-600 uppercase tracking-wider"
                            style={{ gridTemplateColumns: 'minmax(110px,1.8fr) minmax(130px,2.5fr) 80px 30px 26px 26px', gap: '8px' }}>
                            <span>대상 시기</span>
                            <span>파일명</span>
                            <span>박스</span>
                            <span></span>
                            <span></span>
                            <span></span>
                          </div>
                          <div className="divide-y divide-neutral-800/50">
                            {boxItems.map(item => (
                              <div
                                key={item.id}
                                className={`px-4 py-2.5 transition ${item.enabled ? '' : 'opacity-40'}`}
                              >
                                <div className="flex flex-col md:grid items-center gap-2"
                                  style={{ gridTemplateColumns: 'minmax(110px,1.8fr) minmax(130px,2.5fr) 80px 30px 26px 26px' }}>
                                  <input
                                    value={item.period}
                                    onChange={e => handleUpdateItem(item.id, { period: e.target.value })}
                                    className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200 focus:outline-none focus:border-indigo-400 transition"
                                  />
                                  <input
                                    value={item.name}
                                    onChange={e => handleUpdateItem(item.id, { name: e.target.value })}
                                    className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200 focus:outline-none focus:border-indigo-400 transition"
                                  />
                                  <select
                                    value={item.boxId}
                                    onChange={e => handleUpdateItem(item.id, { boxId: Number(e.target.value) })}
                                    className="w-full bg-neutral-800 border border-neutral-700 rounded px-1 py-1 text-xs text-neutral-300 focus:outline-none focus:border-indigo-400 transition"
                                  >
                                    {Array.from({ length: maxBox }, (_, i) => i + 1).map(b => (
                                      <option key={b} value={b}>박스 {b}</option>
                                    ))}
                                    <option value={maxBox + 1}>박스 {maxBox + 1} (신규)</option>
                                  </select>
                                  <button
                                    onClick={() => handleUpdateItem(item.id, { enabled: !item.enabled })}
                                    title={item.enabled ? '제외' : '포함'}
                                    aria-label={item.enabled ? '제외' : '포함'}
                                    className={`p-0.5 rounded transition ${item.enabled ? 'text-green-400 hover:text-neutral-500' : 'text-neutral-600 hover:text-green-400'}`}
                                  >
                                    {item.enabled ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
                                  </button>
                                  <button
                                    onClick={() => handleSplit(item.id)}
                                    title="분철 (파일 두 개로 나누기)"
                                    aria-label="분철 (파일 두 개로 나누기)"
                                    className="p-1 rounded text-neutral-500 hover:text-sky-400 transition"
                                  >
                                    <Scissors size={14} />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(item.id)}
                                    title="삭제"
                                    aria-label="삭제"
                                    className="p-1 rounded text-neutral-500 hover:text-red-400 transition"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Download */}
              <div className="flex items-center gap-4 pt-2 border-t border-neutral-800">
                <button
                  onClick={handleDownload}
                  disabled={enabledItems.length === 0 || generating}
                  className="flex items-center gap-2 px-6 py-3 bg-indigo-500 hover:bg-indigo-400 disabled:bg-neutral-800 disabled:text-neutral-600 disabled:cursor-not-allowed text-white font-bold rounded-lg transition shadow-lg shadow-indigo-400/10 active:scale-[0.97]"
                >
                  {generating
                    ? <><RefreshCw size={15} className="animate-spin" /> 생성 중...</>
                    : <><Download size={15} /> 엑셀 다운로드</>}
                </button>
                <span className="text-xs text-neutral-600">
                  파일철 현황 · 박스부착(3입) · 파일부착(전면) · 파일부착(측면) — 4개 시트
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
