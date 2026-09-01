// 공개 출석인정허가원 페이지용 엑셀 파서 (학생명단 / 학과별 전체시간표)
import * as XLSX from 'xlsx';

export interface ParsedStudentRow {
  student_id: string;
  name: string;
  grade: string;
  class_name: string;
  gender: string;
  admission_type: string;
  note: string;
  department_name: string;
}

export interface ParsedSubjectRow {
  department_name: string;
  grade: string;
  class_section: string;
  name: string;
  professor: string;
  location: string;
  class_time: string;
  sort_order: number;
}

const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

function sheetToRows(sheet: XLSX.WorkSheet): any[][] {
  return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: false }) as any[][];
}

// ── 재학생명단 엑셀 파싱 ──────────────────────────────
// 형식: 시트마다 "학과 : X   학년 : Y   반 : Z" 헤더 한 줄 + "순번/학번/이름/성별/주민등록번호/전형구분/비고" 컬럼
export function parseStudentRosterFile(buf: ArrayBuffer): ParsedStudentRow[] {
  const wb = XLSX.read(buf, { type: 'array' });
  const results: ParsedStudentRow[] = [];

  for (const sheetName of wb.SheetNames) {
    const rows = sheetToRows(wb.Sheets[sheetName]);
    let ctxDept = '', ctxGrade = '', ctxClass = '';
    let colId = -1, colName = -1, colGender = -1, colType = -1, colNote = -1;

    for (const row of rows) {
      if (!row || row.length === 0) continue;

      for (const cell of row) {
        if (typeof cell !== 'string') continue;
        const m = cell.match(/학과\s*:\s*(.+?)\s+학년\s*:\s*(\S+)\s+반\s*:\s*(\S+)/);
        if (m) { ctxDept = m[1].trim(); ctxGrade = m[2].trim(); ctxClass = m[3].trim(); }
      }

      const idIdx = row.findIndex(c => typeof c === 'string' && c.trim() === '학번');
      if (idIdx !== -1) {
        colId = idIdx;
        colName = row.findIndex(c => typeof c === 'string' && c.trim() === '이름');
        colGender = row.findIndex(c => typeof c === 'string' && c.trim() === '성별');
        colType = row.findIndex(c => typeof c === 'string' && c.trim() === '전형구분');
        colNote = row.findIndex(c => typeof c === 'string' && c.trim() === '비고');
        continue;
      }

      if (colId === -1 || colName === -1) continue;
      const idVal = row[colId];
      const nameVal = row[colName];
      if (typeof idVal !== 'string' || !/^\d{6,12}$/.test(idVal.trim())) continue;
      if (typeof nameVal !== 'string' || !nameVal.trim()) continue;

      results.push({
        student_id: idVal.trim(),
        name: nameVal.trim(),
        grade: ctxGrade,
        class_name: ctxClass,
        gender: colGender !== -1 ? String(row[colGender] ?? '').trim() : '',
        admission_type: colType !== -1 ? String(row[colType] ?? '').trim() : '',
        note: colNote !== -1 ? String(row[colNote] ?? '').trim() : '',
        department_name: ctxDept,
      });
    }
  }

  return results;
}

// ── 학과별 전체시간표 엑셀 파싱 ────────────────────────
// 형식: "YYYY학년도 N학기  학과명  N학년" 헤더 + "교시/월/화/수/목/금/토" 열 + (교시행 → 시간행) 반복
interface RawEntry {
  department_name: string; grade: string; day_of_week: string; class_section: string;
  name: string; professor: string; location: string; period: number;
}

export function parseTimetableFile(buf: ArrayBuffer): ParsedSubjectRow[] {
  const wb = XLSX.read(buf, { type: 'array' });
  const raw: RawEntry[] = [];

  for (const sheetName of wb.SheetNames) {
    const rows = sheetToRows(wb.Sheets[sheetName]);
    let ctxDept = '', ctxGrade = '';
    let dayCols: Record<number, string> = {};
    let pendingPeriod: number | null = null;
    let pendingCells: { day: string; text: string }[] = [];

    const flushPeriod = () => {
      if (pendingPeriod == null) return;
      for (const { day, text } of pendingCells) {
        for (const line of text.split(/\r?\n/)) {
          const trimmed = line.replace(/ /g, ' ').trim();
          if (!trimmed) continue;
          const tokens = trimmed.split(/\s+/);
          if (tokens.length < 4) continue;
          const section = tokens[0];
          const location = tokens.slice(-2).join(' ');
          const professor = tokens[tokens.length - 3];
          const name = tokens.slice(1, tokens.length - 3).join(' ');
          if (!name) continue;
          raw.push({ department_name: ctxDept, grade: ctxGrade, day_of_week: day, class_section: section, name, professor, location, period: pendingPeriod! });
        }
      }
      pendingPeriod = null;
      pendingCells = [];
    };

    for (const row of rows) {
      if (!row || row.length === 0) continue;

      for (const cell of row) {
        if (typeof cell !== 'string') continue;
        const m = cell.match(/(\d{4})학년도\s*(\d)학기\s+(.+?)\s+(\d)학년/);
        if (m) { ctxDept = m[3].trim(); ctxGrade = m[4].trim(); }
      }

      if (typeof row[0] === 'string' && row[0].trim() === '교시') {
        dayCols = {};
        row.forEach((cell, idx) => {
          if (typeof cell === 'string' && DAY_LABELS.includes(cell.trim())) dayCols[idx] = cell.trim();
        });
        continue;
      }

      const c0 = typeof row[0] === 'string' ? row[0].trim() : (row[0] != null ? String(row[0]).trim() : '');
      if (/^\d+$/.test(c0)) {
        flushPeriod();
        pendingPeriod = parseInt(c0, 10);
        pendingCells = [];
        for (const [idxStr, day] of Object.entries(dayCols)) {
          const val = row[Number(idxStr)];
          if (typeof val === 'string' && val.trim()) pendingCells.push({ day, text: val });
        }
        continue;
      }

      if (/^\d{1,2}:\d{2}~\d{1,2}:\d{2}$/.test(c0) && pendingPeriod != null) {
        flushPeriod();
      }
    }
    flushPeriod();
  }

  // 같은 (학과/학년/요일/분반/과목/교수/장소) 묶음의 연속 교시를 하나로 병합 (예: 1-2교시)
  const groups = new Map<string, RawEntry[]>();
  for (const r of raw) {
    const key = [r.department_name, r.grade, r.day_of_week, r.class_section, r.name, r.professor, r.location].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  // 요일별로 연속 교시를 먼저 합친 뒤(예: 1-2교시), 요일 정보는 최종 결과에서 제외하고
  // 같은 (학과/학년/분반/과목/교수/장소/교시)가 여러 요일에 겹치면 하나로 합친다.
  const merged: { department_name: string; grade: string; class_section: string; name: string; professor: string; location: string; class_time: string }[] = [];
  for (const entries of groups.values()) {
    entries.sort((a, b) => a.period - b.period);
    let i = 0;
    while (i < entries.length) {
      let j = i;
      while (j + 1 < entries.length && entries[j + 1].period === entries[j].period + 1) j++;
      const first = entries[i], last = entries[j];
      const periodLabel = first.period === last.period ? `${first.period}교시` : `${first.period}-${last.period}교시`;
      merged.push({
        department_name: first.department_name,
        grade: first.grade,
        class_section: first.class_section,
        name: first.name,
        professor: first.professor,
        location: first.location,
        class_time: periodLabel,
      });
      i = j + 1;
    }
  }

  const seen = new Set<string>();
  const result: ParsedSubjectRow[] = [];
  let sortOrder = 0;
  for (const m of merged) {
    const dedupeKey = [m.department_name, m.grade, m.class_section, m.name, m.professor, m.location, m.class_time].join('|');
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push({ ...m, sort_order: sortOrder++ });
  }
  return result;
}
