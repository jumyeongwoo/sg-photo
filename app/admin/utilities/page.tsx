"use client";
import React, { useState, useRef } from 'react';
import Link from 'next/link';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import {
  GraduationCap, Wrench, FolderOpen, Upload, X,
  Download, ChevronDown, ChevronUp, RefreshCw
} from 'lucide-react';

type SemType = '1' | '2';
type DocType = 'range' | 'per-semester' | 'per-semester-combined' | 'per-year' | 'year-range';

interface DocTemplate { name: string; code: string; type: DocType; }
interface LabelItem { period: string; name: string; }

const DOCUMENTS: DocTemplate[] = [
  { name: '장학생 추천서류',             code: '1',           type: 'range' },
  { name: '위원회',                       code: '2',           type: 'range' },
  { name: '근무상황카드',                 code: '3',           type: 'per-semester' },
  { name: '실험실습일지',                 code: '4A-1',        type: 'per-semester' },
  { name: '실습재료비대장',               code: '4A-2',        type: 'per-semester' },
  { name: '준소모품대장',                 code: '4A-3',        type: 'range' },
  { name: '기자재 및 비품대장',           code: '4B-1',        type: 'per-year' },
  { name: '교과분담명세표\n성적일람표',   code: '6-1A & 6-6A', type: 'range' },
  { name: '학과별시간표\n교수별시간표',   code: '6-1B & 6-1C', type: 'range' },
  { name: '보강계획서\n보강결과보고서',   code: '6',           type: 'range' },
  { name: '학생수강신청확인서',           code: '6-3A',        type: 'per-semester-combined' },
  { name: '수강신청일람표\n학점취득집계표', code: '6-3B & 6-6B', type: 'range' },
  { name: '강의 및 실험실습계획서',       code: '6-4',         type: 'per-semester' },
  { name: '출석부',                       code: '6-5A',        type: 'per-semester' },
  { name: '성적평가표',                   code: '6-5B',        type: 'per-semester' },
  { name: '출석인정허가원',               code: '6-7',         type: 'range' },
  { name: '사회봉사',                     code: '7',           type: 'range' },
  { name: '연구실 안전관리',              code: '9-1',         type: 'range' },
  { name: '안전교육 결과표',              code: '9-2',         type: 'year-range' },
  { name: '휴학계획서',                   code: '학과보관',    type: 'range' },
  { name: '조기취업',                     code: '학과보관',    type: 'year-range' },
];

function getRegularSems(sy: number, ss: SemType, ey: number, es: SemType): string[] {
  const r: string[] = [];
  for (let y = sy; y <= ey; y++) {
    if (!(y === sy && ss === '2')) r.push(`${y}-1`);
    if (y < ey || es === '2') r.push(`${y}-2`);
  }
  return r;
}

function getAllSems(sy: number, ss: SemType, ey: number, es: SemType): string[] {
  const reg = getRegularSems(sy, ss, ey, es);
  const result: string[] = [];
  for (const sem of reg) {
    result.push(sem);
    const [y, s] = sem.split('-');
    result.push(`${y}-${s === '1' ? 'S' : 'W'}`);
  }
  return result;
}

function generateLabels(sy: number, ss: SemType, ey: number, es: SemType): LabelItem[] {
  const rangeStr = `${sy}-${ss} ~ ${ey}-${es}`;
  const yearRangeStr = `${sy} ~ ${ey}`;
  const regSems = getRegularSems(sy, ss, ey, es);
  const labels: LabelItem[] = [];

  for (const doc of DOCUMENTS) {
    switch (doc.type) {
      case 'range':
        labels.push({ period: rangeStr, name: doc.name });
        break;
      case 'year-range':
        labels.push({ period: yearRangeStr, name: doc.name });
        break;
      case 'per-semester':
        for (const sem of regSems) labels.push({ period: sem, name: doc.name });
        break;
      case 'per-year':
        for (let y = sy; y <= ey; y++) labels.push({ period: `${y}`, name: doc.name });
        break;
      case 'per-semester-combined':
        for (const sem of regSems) {
          const [y, s] = sem.split('-');
          labels.push({ period: `${y}-${s}, ${y}-${s === '1' ? 'S' : 'W'}`, name: doc.name });
        }
        break;
    }
  }
  return labels;
}

const thin = { style: 'thin' as const };
const hair = { style: 'hair' as const };

export default function UtilitiesPage() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [deptName, setDeptName] = useState('사진영상콘텐츠과');
  const [logoBase64, setLogoBase64] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoExt, setLogoExt] = useState<'png' | 'jpeg'>('png');
  const [startYear, setStartYear] = useState(new Date().getFullYear());
  const [startSem, setStartSem] = useState<SemType>('1');
  const [endYear, setEndYear] = useState(new Date().getFullYear());
  const [endSem, setEndSem] = useState<SemType>('2');
  const [generating, setGenerating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (isAuthLoading) return null;

  const isValid = startYear < endYear || (startYear === endYear && (startSem === '1' || endSem === '2'));
  const allSems = isValid ? getAllSems(startYear, startSem, endYear, endSem) : [];
  const labels = isValid ? generateLabels(startYear, startSem, endYear, endSem) : [];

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
    if (!isValid) return;
    setGenerating(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = deptName;
      wb.created = new Date();

      const rangeStr = `${startYear}-${startSem} ~ ${endYear}-${endSem}`;

      // ── 파일철 현황 ──
      const wsList = wb.addWorksheet('파일철 현황');
      wsList.columns = [
        { width: 4 }, { width: 12 }, { width: 40 },
        { width: 14 }, { width: 22 }, { width: 22 }, { width: 10 },
      ];
      wsList.mergeCells('A1:G1');
      const t = wsList.getCell('A1');
      t.value = '파  일  철  현  황';
      t.font = { name: 'Pretendard ExtraBold', size: 18, bold: true };
      t.alignment = { horizontal: 'center', vertical: 'middle' };
      t.border = { bottom: { style: 'medium' } };
      wsList.getRow(1).height = 36;

      wsList.mergeCells('A2:D2');
      const d2 = wsList.getCell('A2');
      d2.value = `부  서: ${deptName}`;
      d2.font = { name: 'Pretendard SemiBold', size: 11 };
      d2.alignment = { horizontal: 'left', vertical: 'middle' };
      wsList.mergeCells('E2:G2');
      const e2 = wsList.getCell('E2');
      e2.value = `기  간: ${rangeStr}`;
      e2.font = { name: 'Pretendard SemiBold', size: 11 };
      e2.alignment = { horizontal: 'right', vertical: 'middle' };
      wsList.getRow(2).height = 18;

      const hdrRow = wsList.addRow(['', '분류', '서류명', '분류기호', '파일명', '대상시기', '비고']);
      hdrRow.height = 16;
      hdrRow.eachCell(cell => {
        cell.font = { name: 'Pretendard SemiBold', size: 10, bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
        cell.border = { top: thin, bottom: { style: 'medium' }, left: thin, right: thin };
      });

      for (let i = 0; i < labels.length; i++) {
        const label = labels[i];
        const docTemplate = DOCUMENTS.find(d => label.name.startsWith(d.name.split('\n')[0]));
        const row = wsList.addRow([
          i + 1, '', '', docTemplate?.code || '', label.name.replace('\n', '\n'), label.period, '',
        ]);
        row.height = 14;
        row.eachCell({ includeEmpty: true }, cell => {
          cell.font = { name: 'Pretendard', size: 10 };
          cell.alignment = { vertical: 'middle', wrapText: true };
          cell.border = { top: hair, bottom: hair, left: thin, right: thin };
        });
        row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(6).font = { name: 'Pretendard SemiBold', size: 10 };
      }
      const totRow = wsList.addRow(['', '', `총 ${labels.length}건`, '', '', '', '']);
      totRow.getCell(3).font = { name: 'Pretendard', size: 9, color: { argb: 'FF888888' } };
      totRow.getCell(3).alignment = { horizontal: 'right' };

      // ── 파일부착(전면) ──
      const wsFront = wb.addWorksheet('파일부착(전면)');
      wsFront.columns = [{ width: 87.875 }];
      wsFront.pageSetup = {
        paperSize: 9, orientation: 'portrait',
        fitToPage: true, fitToWidth: 1, fitToHeight: 0,
        margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.1, footer: 0.1 } as any,
      };

      let logoImageId: number | null = null;
      if (logoBase64) {
        logoImageId = wb.addImage({ base64: logoBase64, extension: logoExt });
      }

      let fr = 1;
      for (const label of labels) {
        // spacer
        wsFront.getRow(fr).height = 14.1; fr++;

        // period
        const pRow = wsFront.getRow(fr);
        pRow.height = 56.85;
        const pCell = pRow.getCell(1);
        pCell.value = label.period;
        pCell.font = { name: 'Pretendard SemiBold', size: 22, bold: true, color: { argb: 'FF222222' } };
        pCell.alignment = { horizontal: 'center', vertical: 'middle' };
        pCell.border = { top: thin, left: thin, right: thin };
        fr++;

        // name
        const nRow = wsFront.getRow(fr);
        nRow.height = 141.6;
        const nCell = nRow.getCell(1);
        nCell.value = label.name;
        nCell.font = { name: 'Pretendard ExtraBold', size: 36, bold: true, color: { argb: 'FF111111' } };
        nCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        nCell.border = { left: thin, right: thin };
        fr++;

        // 3 spacers
        for (let s = 0; s < 3; s++) {
          const sp = wsFront.getRow(fr);
          sp.height = 14.1;
          sp.getCell(1).border = { left: thin, right: thin };
          fr++;
        }

        // logo row
        const logoRowNum = fr;
        const lRow = wsFront.getRow(fr);
        lRow.height = 56.85;
        lRow.getCell(1).border = { left: thin, right: thin };
        if (logoImageId !== null) {
          wsFront.addImage(logoImageId, {
            tl: { col: 0, row: logoRowNum - 1 } as any,
            ext: { width: 130, height: 50 },
          });
        }
        fr++;

        // dept
        const dRow = wsFront.getRow(fr);
        dRow.height = 56.85;
        const dCell = dRow.getCell(1);
        dCell.value = deptName;
        dCell.font = { name: 'Pretendard SemiBold', size: 20, bold: true, color: { argb: 'FF333333' } };
        dCell.alignment = { horizontal: 'center', vertical: 'middle' };
        dCell.border = { bottom: thin, left: thin, right: thin };
        fr++;

        // spacer between labels
        wsFront.getRow(fr).height = 14.1; fr++;
      }

      // ── 파일부착(측면) ──
      const wsSide = wb.addWorksheet('파일부착(측면)');
      // 3 labels per row, each label = [period_col(11.5), name_col(31.0)]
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

      for (let i = 0; i < labels.length; i++) {
        const rowIdx = Math.floor(i / 3) + 1;
        const colOff = (i % 3) * 2 + 1;
        const label = labels[i];
        const sRow = wsSide.getRow(rowIdx);
        if (!sRow.height || sRow.height < 35.25) sRow.height = 35.25;

        const pC = sRow.getCell(colOff);
        pC.value = label.period;
        pC.font = { name: 'Pretendard', size: 11 };
        pC.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        pC.border = { top: thin, bottom: thin, left: thin, right: thin };

        const nC = sRow.getCell(colOff + 1);
        nC.value = label.name;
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

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans selection:bg-amber-500/30">
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Wrench className="w-6 h-6 text-amber-500" /> 유틸리티
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학과 업무에 필요한 다양한 기능을 제공합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">로그아웃</button>
        </div>
      </header>

      {/* Audit Folder Generator */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl overflow-hidden">
        <div className="p-5 border-b border-neutral-800 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
            <FolderOpen className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-100">감사 파일철 양식 생성</h3>
            <p className="text-xs text-neutral-500 mt-0.5">파일부착(전면·측면) 라벨 및 파일철 현황 엑셀을 자동 생성합니다.</p>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-6">

          {/* Dept name + Logo */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">학과명</label>
              <input
                type="text"
                value={deptName}
                onChange={e => setDeptName(e.target.value)}
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 transition"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">학과 로고 <span className="text-neutral-600 font-normal normal-case">(선택, PNG/JPG)</span></label>
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-sm text-neutral-300 hover:bg-neutral-700 transition"
                >
                  <Upload size={13} /> 로고 업로드
                </button>
                {logoPreview && (
                  <div className="flex items-center gap-2 bg-neutral-800 border border-neutral-700 rounded-lg px-2 py-1">
                    <img src={logoPreview} alt="logo preview" className="h-7 w-auto rounded" />
                    <button
                      onClick={() => { setLogoPreview(null); setLogoBase64(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                      className="text-neutral-500 hover:text-red-400 transition"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
                {!logoPreview && (
                  <span className="text-xs text-neutral-600">첨부 안 하면 공백 처리</span>
                )}
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleLogo} />
              </div>
            </div>
          </div>

          {/* Semester range */}
          <div className="flex flex-col gap-3">
            <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider">감사 기간</label>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={startYear}
                  onChange={e => setStartYear(Number(e.target.value))}
                  className="w-[72px] bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2 text-sm text-white focus:outline-none focus:border-amber-500 text-center"
                />
                <select
                  value={startSem}
                  onChange={e => setStartSem(e.target.value as SemType)}
                  className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="1">1학기</option>
                  <option value="2">2학기</option>
                </select>
              </div>
              <span className="text-neutral-500 font-bold">~</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={endYear}
                  onChange={e => setEndYear(Number(e.target.value))}
                  className="w-[72px] bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2 text-sm text-white focus:outline-none focus:border-amber-500 text-center"
                />
                <select
                  value={endSem}
                  onChange={e => setEndSem(e.target.value as SemType)}
                  className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="1">1학기</option>
                  <option value="2">2학기</option>
                </select>
              </div>
            </div>

            {isValid ? (
              <div className="flex flex-wrap gap-1.5">
                {allSems.map(s => (
                  <span key={s} className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                    s.endsWith('-S') || s.endsWith('-W')
                      ? 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                  }`}>{s}</span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-red-400">종료 학기가 시작 학기보다 앞설 수 없습니다.</p>
            )}
          </div>

          {/* Preview toggle */}
          {isValid && labels.length > 0 && (
            <button
              onClick={() => setShowPreview(v => !v)}
              className="flex items-center gap-1.5 text-sm text-neutral-400 hover:text-neutral-200 transition w-fit"
            >
              {showPreview ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              생성될 파일철 목록 미리보기
              <span className="ml-1 px-1.5 py-0.5 bg-neutral-800 rounded text-xs text-neutral-400">{labels.length}건</span>
            </button>
          )}

          {showPreview && isValid && (
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden">
              <div className="max-h-72 overflow-y-auto custom-scrollbar">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-neutral-900 border-b border-neutral-800 text-neutral-400 z-10">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold w-8">#</th>
                      <th className="px-3 py-2 text-left font-semibold w-40">대상 시기</th>
                      <th className="px-3 py-2 text-left font-semibold">파일명</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/60">
                    {labels.map((label, i) => (
                      <tr key={i} className="hover:bg-neutral-800/30 transition">
                        <td className="px-3 py-1.5 text-neutral-600">{i + 1}</td>
                        <td className="px-3 py-1.5 text-amber-400 font-medium">{label.period}</td>
                        <td className="px-3 py-1.5 text-neutral-300 whitespace-pre-line">{label.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Download */}
          <div className="flex items-center gap-3 pt-2 border-t border-neutral-800">
            <button
              onClick={handleDownload}
              disabled={!isValid || generating}
              className="flex items-center gap-2 px-6 py-3 bg-amber-600 hover:bg-amber-500 disabled:bg-neutral-800 disabled:text-neutral-600 disabled:cursor-not-allowed text-white font-bold rounded-xl transition shadow-lg shadow-amber-500/10"
            >
              {generating
                ? <><RefreshCw size={15} className="animate-spin" /> 생성 중...</>
                : <><Download size={15} /> 엑셀 다운로드</>}
            </button>
            {isValid && (
              <span className="text-xs text-neutral-600">
                파일철 현황 · 파일부착(전면) · 파일부착(측면) — 3개 시트
              </span>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
