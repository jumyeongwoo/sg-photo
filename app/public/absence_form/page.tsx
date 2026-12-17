"use client";
import React, { useState, useEffect, useCallback, useRef } from 'react';
import JSZip from 'jszip';
import { supabase } from '@/lib/supabase';
import { parseStudentRosterFile, parseTimetableFile, ParsedStudentRow, ParsedSubjectRow } from '@/lib/publicAbsenceParsers';
import {
  FileText, Download, Info, Search, RotateCcw, X, Building2, Upload,
  Users, Clock, Plus, Trash2, UserPlus, Pencil, History, CheckCircle2, ChevronDown, ChevronUp, AlertTriangle, Archive, ArrowUpDown
} from 'lucide-react';

const COOKIE_KEY = 'pubdept_id';

function getCookie(key: string): string | null {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(new RegExp('(?:^|; )' + key + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function setCookie(key: string, value: string) {
  document.cookie = `${key}=${encodeURIComponent(value)}; path=/; max-age=31536000`;
}
function clearCookie(key: string) {
  document.cookie = `${key}=; path=/; max-age=0`;
}

const defaultSubjectRows = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: '', professor: '', date: '', time: '', lectureTitle: '' }));
// 과목명에 이 키워드 중 하나가 포함되면 특강명/강좌명을 추가로 입력받는다 (매주 다른 특강으로 구성되는 과목)
const LECTURE_TITLE_KEYWORDS = ['비전디자인', '셀프디자인', '커리어디자인'];
const needsLectureTitle = (name: string) => LECTURE_TITLE_KEYWORDS.some(k => name.includes(k));
// 과목명에 붙어있는 괄호 내용(있다면)을 특강명으로 대체한다 — 예: "셀프디자인(0000)" + "OOO특강" → "셀프디자인(OOO특강)"
const composeSubjectName = (name: string, lectureTitle?: string) => {
  const trimmed = lectureTitle?.trim();
  if (!trimmed) return name;
  const base = name.replace(/\([^)]*\)\s*$/, '').trim();
  return `${base}(${trimmed})`;
};

const REASONS = [
  { id: '1', text: '국가에서 부과된 의무 이행' },
  { id: '2', text: '총장 승인 행사 참여' },
  { id: '3', text: '배우자, 본인 및 배우자의 부모 사망' },
  { id: '4', text: '본인 및 배우자의 (외)조부모, 자녀, 형제자매 사망' },
  { id: '5', text: '본인의 결혼' },
  { id: '6', text: '본인의 질병 및 사고' },
  { id: '7', text: '본인 및 배우자 출산' },
  { id: '8', text: '졸업예정자가 조기 취업이 된 경우' },
  { id: '9', text: '기타 총장이 부득이하다고 인정한 경우' }
];

const REASON_LABELS: Record<string, string> = {
  '1': '국가 의무', '2': '총장 승인', '3': '사망①', '4': '사망②',
  '5': '결혼', '6': '질병', '7': '출산', '8': '조기취업', '9': '기타'
};

const studentSortCompare = (a: { grade: string; class_name: string; student_id: string; name: string }, b: { grade: string; class_name: string; student_id: string; name: string }) =>
  a.grade.localeCompare(b.grade) || a.class_name.localeCompare(b.class_name) || a.student_id.localeCompare(b.student_id) || a.name.localeCompare(b.name);

const subjectSortCompare = (a: { grade: string; class_section: string; name: string; professor: string; class_time: string }, b: { grade: string; class_section: string; name: string; professor: string; class_time: string }) =>
  a.grade.localeCompare(b.grade) || a.class_section.localeCompare(b.class_section) || a.name.localeCompare(b.name) || a.professor.localeCompare(b.professor) || a.class_time.localeCompare(b.class_time);

const fmtDate = (iso: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

interface Department { id: number; name: string; }
interface PublicStudent { id: number; department_id: number; student_id: string; name: string; grade: string; class_name: string; gender: string; admission_type: string; note: string; }
interface PublicSubject { id: number; department_id: number; grade: string; class_section: string; name: string; professor: string; location: string; class_time: string; sort_order: number; }
interface PublicRecord { id: number; department_id: number; department_name: string | null; student_id: string; student_name: string; grade: string; class_name: string; reason_id: string; reason_text: string; start_date: string; end_date: string; subjects: { name: string; professor: string; date: string; time: string; lectureTitle?: string }[]; issued_at: string; submitted: boolean; submitted_at: string | null; }

export default function PublicAbsenceForm() {
  const [department, setDepartment] = useState<Department | null>(null);
  const [deptLoading, setDeptLoading] = useState(true);
  const [allDepartments, setAllDepartments] = useState<Department[]>([]);
  const [deptSearch, setDeptSearch] = useState('');
  const [newDeptName, setNewDeptName] = useState('');

  const [activeTab, setActiveTab] = useState<'issue' | 'students' | 'subjects' | 'history'>('issue');
  const [students, setStudents] = useState<PublicStudent[]>([]);
  const [subjects, setSubjects] = useState<PublicSubject[]>([]);

  // ── 발급 탭 상태 ──
  const [studentInfo, setStudentInfo] = useState({ grade: '', className: '', studentId: '', name: '' });
  const [deptOverride, setDeptOverride] = useState('');
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [issueSearchOpen, setIssueSearchOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [subjectRows, setSubjectRows] = useState(defaultSubjectRows);
  const [saveToHistory, setSaveToHistory] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState<Record<number, string>>({});
  const [activeSubjectDropdown, setActiveSubjectDropdown] = useState<number | null>(null);
  const [studentHistory, setStudentHistory] = useState<PublicRecord[]>([]);

  // ── 학생명단 탭 상태 ──
  const studentFileRef = useRef<HTMLInputElement>(null);
  const [newStudentForm, setNewStudentForm] = useState({ student_id: '', name: '', grade: '', class_name: '' });
  const [studentListSearch, setStudentListSearch] = useState('');
  const [editingStudentId, setEditingStudentId] = useState<number | null>(null);
  const [editStudentForm, setEditStudentForm] = useState({ student_id: '', name: '', grade: '', class_name: '' });

  // ── 시간표 탭 상태 ──
  const subjectFileRef = useRef<HTMLInputElement>(null);
  const [newSubjectForm, setNewSubjectForm] = useState({ grade: '', class_section: '', name: '', professor: '', class_time: '' });
  const [subjectListSearch, setSubjectListSearch] = useState('');
  const [editingSubjectRowId, setEditingSubjectRowId] = useState<number | null>(null);
  const [editSubjectRowForm, setEditSubjectRowForm] = useState({ grade: '', class_section: '', name: '', professor: '', class_time: '' });

  // ── 발급이력 탭 상태 ──
  const [historyRecords, setHistoryRecords] = useState<PublicRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyGrade, setHistoryGrade] = useState('');
  const [historyClass, setHistoryClass] = useState('');
  const [historySubmitted, setHistorySubmitted] = useState('');
  const [historySubject, setHistorySubject] = useState('');
  const [historySort, setHistorySort] = useState<'issued' | 'subject' | 'class' | 'name'>('issued');
  const [historyDateField, setHistoryDateField] = useState<'issued' | 'period'>('issued');
  const [historyDateFrom, setHistoryDateFrom] = useState('');
  const [historyDateTo, setHistoryDateTo] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);
  const [redownloadingId, setRedownloadingId] = useState<number | null>(null);
  const [isBulkDownloading, setIsBulkDownloading] = useState(false);

  const [customAlert, setCustomAlert] = useState<{ show: boolean; message: React.ReactNode | string }>({ show: false, message: '' });
  const showAlert = (message: React.ReactNode | string) => setCustomAlert({ show: true, message });

  // ── 학과 결정 (쿼리스트링 → 쿠키) ──
  const [deptLoadError, setDeptLoadError] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 10000));
        const { data, error } = await Promise.race([
          supabase.from('public_departments').select('*').order('name'),
          timeout,
        ]);
        if (error) throw error;
        setAllDepartments(data || []);
        const params = new URLSearchParams(window.location.search);
        const target = params.get('dept') || getCookie(COOKIE_KEY);
        if (target) {
          // 학과명으로 우선 매칭하되, 예전 링크(?dept=<id>)와의 호환을 위해 id로도 매칭한다
          const found = (data || []).find(d => d.name === target) || (data || []).find(d => String(d.id) === String(target));
          if (found) { setDepartment(found); setCookie(COOKIE_KEY, found.name); }
        }
      } catch {
        setDeptLoadError(true);
      } finally {
        setDeptLoading(false);
      }
    })();
  }, []);

  const selectDepartment = (d: Department) => {
    setDepartment(d);
    setCookie(COOKIE_KEY, d.name);
    const url = new URL(window.location.href);
    url.searchParams.set('dept', d.name);
    window.history.replaceState({}, '', url.toString());
  };

  const changeDepartment = () => {
    setDepartment(null);
    setActiveTab('issue');
    clearCookie(COOKIE_KEY);
    const url = new URL(window.location.href);
    url.searchParams.delete('dept');
    window.history.replaceState({}, '', url.toString());

    // 이전 학과에 종속된 데이터/입력값이 새 학과 선택 후에도 남아있지 않도록 초기화한다
    setStudents([]);
    setSubjects([]);
    setHistoryRecords([]);
    setStudentInfo({ grade: '', className: '', studentId: '', name: '' });
    setDeptOverride('');
    setSearchUserQuery('');
    setIssueSearchOpen(false);
    setReason('');
    setStartDate('');
    setEndDate('');
    setSubjectRows(defaultSubjectRows);
    setSubjectSearch({});
    setActiveSubjectDropdown(null);
    setStudentHistory([]);
    setStudentListSearch('');
    setEditingStudentId(null);
    setSubjectListSearch('');
    setEditingSubjectRowId(null);
    setExpandedHistoryId(null);
    setHistorySearch('');
    setHistoryGrade('');
    setHistoryClass('');
    setHistorySubmitted('');
  };

  // 발급 문서에 표시할 소속 — 기본값은 현재 학과명이지만 학생별로 덮어쓸 수 있다
  useEffect(() => {
    if (department) setDeptOverride(department.name);
  }, [department]);

  const handleAddDepartment = async () => {
    const name = newDeptName.trim();
    if (!name) return;
    const existing = allDepartments.find(d => d.name === name);
    if (existing) { selectDepartment(existing); setNewDeptName(''); return; }
    const { data, error } = await supabase.from('public_departments').insert({ name }).select().single();
    if (error || !data) { showAlert('학과 추가 중 오류가 발생했습니다.'); return; }
    setAllDepartments(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
    selectDepartment(data);
    setNewDeptName('');
  };

  const handleDeleteDepartment = async (d: Department) => {
    if (!confirm(`"${d.name}" 학과를 삭제하시겠습니까?\n학생명단, 시간표, 발급이력 등 해당 학과의 모든 데이터가 영구적으로 삭제됩니다.\n이 작업은 되돌릴 수 없습니다.`)) return;
    const { error } = await supabase.from('public_departments').delete().eq('id', d.id);
    if (error) { showAlert('학과 삭제 중 오류가 발생했습니다.'); return; }
    setAllDepartments(prev => prev.filter(x => x.id !== d.id));
    const currentTarget = getCookie(COOKIE_KEY);
    if (currentTarget === d.name || String(currentTarget) === String(d.id)) {
      clearCookie(COOKIE_KEY);
      const url = new URL(window.location.href);
      url.searchParams.delete('dept');
      window.history.replaceState({}, '', url.toString());
    }
  };

  // ── 데이터 로드 ──
  const fetchStudents = useCallback(async (deptId: number) => {
    const { data } = await supabase.from('public_students').select('*').eq('department_id', deptId).order('grade').order('class_name').order('student_id').order('name');
    setStudents((data || []).sort(studentSortCompare));
  }, []);
  const fetchSubjects = useCallback(async (deptId: number) => {
    const { data } = await supabase.from('public_subjects').select('*').eq('department_id', deptId).order('sort_order');
    setSubjects((data || []).sort(subjectSortCompare));
  }, []);

  useEffect(() => {
    if (!department) return;
    fetchStudents(department.id);
    fetchSubjects(department.id);
  }, [department, fetchStudents, fetchSubjects]);

  // ── 발급: 학생 검색/선택 ──
  const studentSuggestions = (() => {
    const q = searchUserQuery.trim().toLowerCase();
    if (!q) return [];
    return students.filter(s => s.name.toLowerCase().includes(q) || s.student_id.includes(q)).slice(0, 8);
  })();

  const fetchStudentHistory = useCallback(async (sid: string) => {
    if (!department || !sid) { setStudentHistory([]); return; }
    const { data } = await supabase.from('public_absence_records').select('*').eq('department_id', department.id).eq('student_id', sid).order('issued_at', { ascending: false });
    setStudentHistory(data || []);
  }, [department]);

  const handleSelectStudentRow = (s: PublicStudent) => {
    setStudentInfo({ grade: s.grade, className: s.class_name, studentId: s.student_id, name: s.name });
    setSearchUserQuery('');
    setIssueSearchOpen(false);
    fetchStudentHistory(s.student_id);
  };

  const handleClearStudentInfo = () => {
    setStudentInfo({ grade: '', className: '', studentId: '', name: '' });
    setSearchUserQuery('');
    setStudentHistory([]);
    if (department) setDeptOverride(department.name);
  };

  // ── 발급: 과목 행 ──
  const activeSubjectRows = subjectRows.filter(s => s.name.trim() || s.professor.trim() || s.date || s.time);

  const getSubjectRowSuggestions = (query: string) => {
    if (!query.trim()) return [];
    const q = query.trim().toLowerCase();
    return subjects.filter(s => s.name.toLowerCase().includes(q)).slice(0, 8);
  };

  const handleSubjectRowChange = (id: number, field: string, value: string) => {
    if (field === 'name') {
      const match = subjects.find(s => s.name === value);
      if (match) {
        setSubjectRows(prev => prev.map(s => s.id === id ? { ...s, name: value, professor: match.professor, time: match.class_time } : s));
        setSubjectSearch(prev => ({ ...prev, [id]: value }));
        return;
      }
      setSubjectRows(prev => prev.map(s => s.id === id ? { ...s, name: value } : s));
      return;
    }
    setSubjectRows(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const handleClearSubjectRow = (id: number) => {
    setSubjectRows(prev => prev.map(s => s.id === id ? { ...s, name: '', professor: '', date: '', time: '', lectureTitle: '' } : s));
    setSubjectSearch(prev => ({ ...prev, [id]: '' }));
    setActiveSubjectDropdown(null);
  };

  const handleSelectSubjectRow = (id: number, entry: PublicSubject) => {
    const autoDate = startDate && endDate && startDate === endDate ? startDate : undefined;
    setSubjectRows(prev => prev.map(s => s.id === id ? { ...s, name: entry.name, professor: entry.professor, time: entry.class_time, ...(autoDate ? { date: autoDate } : {}) } : s));
    setSubjectSearch(prev => ({ ...prev, [id]: entry.name }));
    setActiveSubjectDropdown(null);
  };

  const getSubjectCount = (subjectName: string) => {
    if (!subjectName.trim() || !studentHistory.length) return 0;
    return studentHistory.reduce((acc, rec) => {
      if (rec.reason_id !== '6') return acc;
      const subs = Array.isArray(rec.subjects) ? rec.subjects : [];
      return acc + subs.filter((s) => s.name === subjectName).length;
    }, 0);
  };

  const selectedReasonText = REASONS.find(r => r.id === reason)?.text || '';

  // 질병(사유6)으로 이미 2회 이상 발급된 과목 — 과목 정보란/요약에 경고 표시용
  const overLimitSubjectNames = reason === '6'
    ? [...new Set(activeSubjectRows.map(s => s.name).filter(Boolean))].filter(name => getSubjectCount(name) >= 2)
    : [];

  const validateIssueForm = () => {
    if (!studentInfo.name || !studentInfo.studentId || !studentInfo.grade || !studentInfo.className) {
      showAlert('학생명단에서 본인 정보를 먼저 검색해 선택해주세요.');
      return false;
    }
    if (!reason) { showAlert('결석 사유를 선택해주세요.'); return false; }
    if (!startDate || !endDate) { showAlert('결석 기간을 입력해주세요.'); return false; }
    if (activeSubjectRows.length === 0) { showAlert('최소 1개의 결석 과목 정보를 입력해주세요.'); return false; }
    return true;
  };

  const saveIssuanceRecord = async (issuedAt: Date, deptNameForDoc: string) => {
    if (!department) return;
    await supabase.from('public_absence_records').insert({
      department_id: department.id,
      department_name: deptNameForDoc,
      student_id: studentInfo.studentId,
      student_name: studentInfo.name,
      grade: studentInfo.grade,
      class_name: studentInfo.className,
      reason_id: reason,
      reason_text: selectedReasonText,
      start_date: startDate,
      end_date: endDate,
      subjects: activeSubjectRows.map(s => ({ name: s.name, professor: s.professor, date: s.date, time: s.time, lectureTitle: s.lectureTitle || '' })),
      issued_at: issuedAt.toISOString(),
    });
    await fetchStudentHistory(studentInfo.studentId);
  };

  const handleDownloadHWP = async () => {
    if (!department) return;
    if (!validateIssueForm()) return;

    setIsSubmitting(true);
    try {
      // 발급일시를 한 번만 계산해서 파일명과 발급이력 저장에 동일하게 사용한다
      // (fetch 이후에 새로 계산하면 API 응답 시간만큼 초 단위가 어긋남)
      const issuedAt = new Date();
      const deptNameForDoc = deptOverride.trim() || department.name;
      // 특강명/강좌명이 입력된 과목은 문서상 과목명에 함께 표기한다 (템플릿에 별도 칸이 없음)
      const hwpxSubjects = subjectRows.map(s => ({
        ...s,
        name: composeSubjectName(s.name, s.lectureTitle),
      }));
      const response = await fetch('/api/generate-hwpx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentInfo: { department: deptNameForDoc, ...studentInfo }, reason, startDate, endDate, subjects: hwpxSubjects })
      });
      if (!response.ok) {
        const errorText = await response.text();
        let parsed; try { parsed = JSON.parse(errorText); } catch { /* ignore */ }
        throw new Error(parsed?.error || `[HTTP ${response.status} 에러] 파일 생성 실패`);
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dp = `${issuedAt.getFullYear()}${String(issuedAt.getMonth() + 1).padStart(2, '0')}${String(issuedAt.getDate()).padStart(2, '0')}`;
      const tp = `${String(issuedAt.getHours()).padStart(2, '0')}${String(issuedAt.getMinutes()).padStart(2, '0')}${String(issuedAt.getSeconds()).padStart(2, '0')}`;
      a.download = `${dp}_${tp}_출석인정허가원_${studentInfo.name}(${studentInfo.studentId}).hwpx`;
      document.body.appendChild(a); a.click();
      window.URL.revokeObjectURL(url); document.body.removeChild(a);

      if (saveToHistory) await saveIssuanceRecord(issuedAt, deptNameForDoc);
      showAlert('✅ 출석인정허가원 생성이 완료되었습니다!');
    } catch (e: any) {
      showAlert(`❌ 오류 발생: ${e.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── 학생명단 관리 ──
  const handleStudentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !department) return;
    let parsed: ParsedStudentRow[] = [];
    try { parsed = parseStudentRosterFile(await file.arrayBuffer()); } catch { showAlert('엑셀 파일을 읽는 중 오류가 발생했습니다.'); e.target.value = ''; return; }
    e.target.value = '';
    if (parsed.length === 0) {
      showAlert('엑셀에서 학생 데이터를 찾지 못했습니다. 양식을 확인해주세요.');
      return;
    }
    // 파일에 적힌 학과명은 무시하고 현재 선택된 학과로 전부 등록한다 (전공심화 등 소속 표기가 다른 경우 대비)
    // 같은 학번이 파일 안에 여러 번 나오면 마지막 값만 남긴다 (동일 학번을 한 요청에서 두 번 upsert할 수 없음)
    const dedupedMap = new Map<string, typeof parsed[number]>();
    for (const p of parsed) dedupedMap.set(p.student_id, p);
    const deduped = [...dedupedMap.values()];
    const dupCount = parsed.length - deduped.length;

    const rows = deduped.map(p => ({
      department_id: department.id, student_id: p.student_id, name: p.name, grade: p.grade,
      class_name: p.class_name, gender: p.gender, admission_type: p.admission_type, note: p.note,
    }));
    const { error } = await supabase.from('public_students').upsert(rows, { onConflict: 'department_id,student_id' });
    if (error) { showAlert('업로드 중 오류가 발생했습니다: ' + error.message); return; }
    await fetchStudents(department.id);
    showAlert(`✅ ${deduped.length}명 추가/갱신됨${dupCount ? ` (파일 내 중복 ${dupCount}명 제거)` : ''}`);
  };

  const handleAddStudent = async () => {
    if (!department) return;
    const f = newStudentForm;
    if (!f.student_id.trim() || !f.name.trim()) return;
    const { data, error } = await supabase.from('public_students')
      .upsert({ department_id: department.id, student_id: f.student_id.trim(), name: f.name.trim(), grade: f.grade.trim(), class_name: f.class_name.trim() }, { onConflict: 'department_id,student_id' })
      .select().single();
    if (error || !data) { showAlert('학생 추가 중 오류가 발생했습니다.'); return; }
    setStudents(prev => {
      const others = prev.filter(s => s.student_id !== data.student_id);
      return [...others, data].sort(studentSortCompare);
    });
    setNewStudentForm({ student_id: '', name: '', grade: '', class_name: '' });
  };

  const handleStartEditStudent = (s: PublicStudent) => {
    setEditingStudentId(s.id);
    setEditStudentForm({ student_id: s.student_id, name: s.name, grade: s.grade, class_name: s.class_name });
  };

  const handleSaveEditStudent = async (id: number) => {
    const f = editStudentForm;
    if (!f.student_id.trim() || !f.name.trim()) return;
    const { error } = await supabase.from('public_students')
      .update({ student_id: f.student_id.trim(), name: f.name.trim(), grade: f.grade.trim(), class_name: f.class_name.trim() })
      .eq('id', id);
    if (error) { showAlert('학생 정보 수정 중 오류가 발생했습니다: ' + error.message); return; }
    setStudents(prev => prev.map(s => s.id === id ? { ...s, student_id: f.student_id.trim(), name: f.name.trim(), grade: f.grade.trim(), class_name: f.class_name.trim() } : s).sort(studentSortCompare));
    setEditingStudentId(null);
  };

  const handleDeleteStudent = async (id: number) => {
    if (!confirm('이 학생을 삭제하시겠습니까?')) return;
    await supabase.from('public_students').delete().eq('id', id);
    setStudents(prev => prev.filter(s => s.id !== id));
  };

  const handleResetStudents = async () => {
    if (!department) return;
    if (!confirm(`"${department.name}" 학과의 학생명단을 전체 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`)) return;
    await supabase.from('public_students').delete().eq('department_id', department.id);
    setStudents([]);
  };

  const filteredStudents = students.filter(s => {
    const q = studentListSearch.trim().toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.student_id.includes(q);
  });

  const filteredSubjects = subjects.filter(s => {
    const q = subjectListSearch.trim().toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.professor.toLowerCase().includes(q);
  });

  // 학년+반 조합별 학생 수 (예: "1A" 5명) — 검색어와 무관하게 전체 명단 기준
  const studentGradeClassCounts = (() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const key = `${s.grade}${s.class_name}`.trim();
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  })();

  // 학년+분반 조합별 수업 수 (예: "1A" 3개) — 검색어와 무관하게 전체 시간표 기준
  const subjectGradeClassCounts = (() => {
    const map = new Map<string, number>();
    for (const s of subjects) {
      const key = `${s.grade}${s.class_section}`.trim();
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  })();

  // ── 시간표 관리 ──
  const handleSubjectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !department) return;
    let parsed: ParsedSubjectRow[] = [];
    try { parsed = parseTimetableFile(await file.arrayBuffer()); } catch { showAlert('엑셀 파일을 읽는 중 오류가 발생했습니다.'); e.target.value = ''; return; }
    e.target.value = '';
    if (parsed.length === 0) {
      showAlert('엑셀에서 시간표 데이터를 찾지 못했습니다. 양식을 확인해주세요.');
      return;
    }
    // 파일에 적힌 학과명은 무시하고 현재 선택된 학과로 전부 등록한다
    // 분반이 다르면 별개의 수업이므로 학년·분반·과목명·교수·교시를 모두 키로 사용한다
    const subjectKey = (v: { grade: string; class_section: string; name: string; professor: string; class_time: string }) =>
      [v.grade, v.class_section, v.name, v.professor, v.class_time].join('|');

    // 파일 안에서의 중복 제거
    const dedupedMap = new Map<string, typeof parsed[number]>();
    for (const p of parsed) dedupedMap.set(subjectKey(p), p);
    const deduped = [...dedupedMap.values()];
    const fileDupCount = parsed.length - deduped.length;

    // 이미 등록된 시간표와 겹치는 항목 제거
    const existingKeys = new Set(subjects.map(subjectKey));
    const newRows = deduped.filter(p => !existingKeys.has(subjectKey(p)));
    const alreadyExistCount = deduped.length - newRows.length;

    if (newRows.length === 0) {
      showAlert(`추가할 새 수업이 없습니다. (파일 내 중복 ${fileDupCount}개, 이미 등록됨 ${alreadyExistCount}개)`);
      return;
    }

    const maxOrder = subjects.length > 0 ? Math.max(...subjects.map(s => s.sort_order)) + 1 : 0;
    const rows = newRows.map((p, i) => ({
      department_id: department.id, grade: p.grade, class_section: p.class_section,
      name: p.name, professor: p.professor, location: p.location, class_time: p.class_time, sort_order: maxOrder + i,
    }));
    const { error } = await supabase.from('public_subjects').insert(rows);
    if (error) { showAlert('업로드 중 오류가 발생했습니다: ' + error.message); return; }
    await fetchSubjects(department.id);
    const dupNote = [fileDupCount && `파일 내 중복 ${fileDupCount}개`, alreadyExistCount && `이미 등록됨 ${alreadyExistCount}개`].filter(Boolean).join(', ');
    showAlert(`✅ ${newRows.length}개 수업 추가됨${dupNote ? ` (${dupNote} 제외)` : ''}`);
  };

  const handleAddSubjectRow = async () => {
    if (!department) return;
    const f = newSubjectForm;
    if (!f.name.trim()) return;
    const maxOrder = subjects.length > 0 ? Math.max(...subjects.map(s => s.sort_order)) + 1 : 0;
    const { data, error } = await supabase.from('public_subjects')
      .insert({ department_id: department.id, grade: f.grade.trim(), class_section: f.class_section.trim(), name: f.name.trim(), professor: f.professor.trim(), class_time: f.class_time.trim(), sort_order: maxOrder })
      .select().single();
    if (error || !data) { showAlert('시간표 추가 중 오류가 발생했습니다.'); return; }
    setSubjects(prev => [...prev, data].sort(subjectSortCompare));
    setNewSubjectForm({ grade: '', class_section: '', name: '', professor: '', class_time: '' });
  };

  const handleStartEditSubjectRow = (s: PublicSubject) => {
    setEditingSubjectRowId(s.id);
    setEditSubjectRowForm({ grade: s.grade, class_section: s.class_section, name: s.name, professor: s.professor, class_time: s.class_time });
  };

  const handleSaveEditSubjectRow = async (id: number) => {
    const f = editSubjectRowForm;
    if (!f.name.trim()) return;
    const { error } = await supabase.from('public_subjects')
      .update({ grade: f.grade.trim(), class_section: f.class_section.trim(), name: f.name.trim(), professor: f.professor.trim(), class_time: f.class_time.trim() })
      .eq('id', id);
    if (error) { showAlert('수업 수정 중 오류가 발생했습니다: ' + error.message); return; }
    setSubjects(prev => prev.map(s => s.id === id ? { ...s, grade: f.grade.trim(), class_section: f.class_section.trim(), name: f.name.trim(), professor: f.professor.trim(), class_time: f.class_time.trim() } : s).sort(subjectSortCompare));
    setEditingSubjectRowId(null);
  };

  const handleDeleteSubjectRow = async (id: number) => {
    if (!confirm('이 수업을 삭제하시겠습니까?')) return;
    await supabase.from('public_subjects').delete().eq('id', id);
    setSubjects(prev => prev.filter(s => s.id !== id));
  };

  const handleResetSubjects = async () => {
    if (!department) return;
    if (!confirm(`"${department.name}" 학과의 시간표를 전체 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`)) return;
    await supabase.from('public_subjects').delete().eq('department_id', department.id);
    setSubjects([]);
  };

  // ── 발급이력 관리 ──
  const fetchHistory = useCallback(async (deptId: number) => {
    setHistoryLoading(true);
    const { data } = await supabase.from('public_absence_records').select('*').eq('department_id', deptId).order('issued_at', { ascending: false });
    setHistoryRecords(data || []);
    setHistoryLoading(false);
  }, []);

  useEffect(() => {
    if (activeTab === 'history' && department) fetchHistory(department.id);
  }, [activeTab, department, fetchHistory]);

  const handleToggleSubmitted = async (rec: PublicRecord) => {
    const newVal = !rec.submitted;
    const newAt = newVal ? new Date().toISOString() : null;
    await supabase.from('public_absence_records').update({ submitted: newVal, submitted_at: newAt }).eq('id', rec.id);
    const updater = (r: PublicRecord) => r.id === rec.id ? { ...r, submitted: newVal, submitted_at: newAt } : r;
    setHistoryRecords(prev => prev.map(updater));
    setStudentHistory(prev => prev.map(updater));
  };

  const handleDeleteHistoryRecord = async (id: number) => {
    if (!confirm('이 발급 이력을 삭제하시겠습니까?')) return;
    await supabase.from('public_absence_records').delete().eq('id', id);
    setHistoryRecords(prev => prev.filter(r => r.id !== id));
    setStudentHistory(prev => prev.filter(r => r.id !== id));
  };

  const buildHwpxFileName = (r: PublicRecord) => {
    const issued = new Date(r.issued_at);
    const dp = `${issued.getFullYear()}${String(issued.getMonth() + 1).padStart(2, '0')}${String(issued.getDate()).padStart(2, '0')}`;
    const tp = `${String(issued.getHours()).padStart(2, '0')}${String(issued.getMinutes()).padStart(2, '0')}${String(issued.getSeconds()).padStart(2, '0')}`;
    return `${dp}_${tp}_출석인정허가원_${r.student_name}(${r.student_id}).hwpx`;
  };

  const fetchRecordHwpxBlob = async (r: PublicRecord, deptName: string) => {
    const hwpxSubjects = r.subjects.map(s => ({
      ...s,
      name: composeSubjectName(s.name, s.lectureTitle),
    }));
    const response = await fetch('/api/generate-hwpx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentInfo: { department: deptName, grade: r.grade, className: r.class_name, studentId: r.student_id, name: r.student_name },
        reason: r.reason_id, startDate: r.start_date, endDate: r.end_date, subjects: hwpxSubjects,
      })
    });
    if (!response.ok) {
      const errorText = await response.text();
      let parsed; try { parsed = JSON.parse(errorText); } catch { /* ignore */ }
      throw new Error(parsed?.error || `[HTTP ${response.status} 에러] 파일 생성 실패`);
    }
    return response.blob();
  };

  const handleRedownloadHistoryRecord = async (r: PublicRecord) => {
    if (!department) return;
    setRedownloadingId(r.id);
    try {
      const blob = await fetchRecordHwpxBlob(r, r.department_name || department.name);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildHwpxFileName(r);
      document.body.appendChild(a); a.click();
      window.URL.revokeObjectURL(url); document.body.removeChild(a);
    } catch (e: any) {
      showAlert(`❌ 오류 발생: ${e.message}`);
    } finally {
      setRedownloadingId(null);
    }
  };

  const handleResetHistory = async () => {
    if (!department) return;
    if (!confirm(`"${department.name}" 학과의 발급이력을 전체 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`)) return;
    await supabase.from('public_absence_records').delete().eq('department_id', department.id);
    setHistoryRecords([]);
    setStudentHistory([]);
  };

  const historyBaseFiltered = historyRecords.filter(r => {
    if (historySearch.trim()) {
      const q = historySearch.toLowerCase();
      if (!r.student_name?.toLowerCase().includes(q) && !r.student_id?.toLowerCase().includes(q)) return false;
    }
    if (historyGrade && r.grade !== historyGrade) return false;
    if (historyClass && r.class_name !== historyClass) return false;
    if (historySubject && !(Array.isArray(r.subjects) ? r.subjects : []).some(s => s.name === historySubject)) return false;
    if (historyDateFrom || historyDateTo) {
      if (historyDateField === 'issued') {
        const issuedDate = r.issued_at ? r.issued_at.slice(0, 10) : '';
        if (historyDateFrom && issuedDate < historyDateFrom) return false;
        if (historyDateTo && issuedDate > historyDateTo) return false;
      } else {
        // 결석기간(start_date~end_date)이 검색 범위와 겹치는지 확인
        if (historyDateFrom && r.end_date < historyDateFrom) return false;
        if (historyDateTo && r.start_date > historyDateTo) return false;
      }
    }
    return true;
  });
  const historySubmittedCount = historyBaseFiltered.filter(r => r.submitted).length;
  const historyNotSubmittedCount = historyBaseFiltered.length - historySubmittedCount;

  // 발급이력에 나온 교과목 목록 (교과목 필터용)
  const historySubjectOptions = Array.from(new Set(historyRecords.flatMap(r => (Array.isArray(r.subjects) ? r.subjects : []).map(s => s.name).filter(Boolean))))
    .sort((a, b) => a.localeCompare(b, 'ko'));

  // 정렬 기준: 교과목명순은 교과목 필터가 있으면 그 과목, 없으면 이력의 과목 중 가나다순 첫 과목으로 비교
  const koCompare = (a: string, b: string) => (a || '').localeCompare(b || '', 'ko', { numeric: true });
  const subjectSortKey = (r: PublicRecord) => {
    if (historySubject) return historySubject;
    const names = (Array.isArray(r.subjects) ? r.subjects : []).map(s => s.name).filter(Boolean).sort(koCompare);
    return names[0] || '';
  };
  const byClass = (a: PublicRecord, b: PublicRecord) =>
    koCompare(a.grade, b.grade) || koCompare(a.class_name, b.class_name) || koCompare(a.student_id, b.student_id);
  const byIssuedDesc = (a: PublicRecord, b: PublicRecord) => (b.issued_at || '').localeCompare(a.issued_at || '');

  const filteredHistory = historyBaseFiltered.filter(r => {
    if (historySubmitted === 'submitted' && !r.submitted) return false;
    if (historySubmitted === 'not_submitted' && r.submitted) return false;
    return true;
  }).sort((a, b) => {
    if (historySort === 'subject') return koCompare(subjectSortKey(a), subjectSortKey(b)) || byClass(a, b) || byIssuedDesc(a, b);
    if (historySort === 'class') return byClass(a, b) || byIssuedDesc(a, b);
    if (historySort === 'name') return koCompare(a.student_name, b.student_name) || byIssuedDesc(a, b);
    return byIssuedDesc(a, b);
  });

  const handleExportHistoryCSV = () => {
    if (!department) return;
    const rows = [
      ['발급일시', '이름', '학번', '학년', '반', '사유', '결석시작', '결석종료', '과목목록', '제출여부', '제출일시'],
      ...filteredHistory.map(r => {
        const subs = Array.isArray(r.subjects) ? r.subjects : [];
        return [
          fmtDate(r.issued_at), r.student_name, r.student_id, r.grade ? `${r.grade}학년` : '', r.class_name ? `${r.class_name}반` : '',
          REASON_LABELS[r.reason_id] || r.reason_text,
          r.start_date, r.end_date,
          subs.map(s => composeSubjectName(s.name, s.lectureTitle)).join(' / '),
          r.submitted ? '제출' : '미제출',
          r.submitted_at ? fmtDate(r.submitted_at) : ''
        ];
      })
    ];
    const csv = '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    a.href = url;
    a.download = `${department.name}_출석인정허가원_발급이력_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.csv`;
    document.body.appendChild(a); a.click();
    URL.revokeObjectURL(url); document.body.removeChild(a);
  };

  const handleBulkDownloadHistory = async () => {
    if (!department) return;
    if (filteredHistory.length === 0) { showAlert('다운로드할 발급 이력이 없습니다.'); return; }
    setIsBulkDownloading(true);
    try {
      const zip = new JSZip();
      const usedNames = new Set<string>();
      for (const r of filteredHistory) {
        const blob = await fetchRecordHwpxBlob(r, r.department_name || department.name);
        let filename = buildHwpxFileName(r);
        let n = 2;
        while (usedNames.has(filename)) { filename = filename.replace(/\.hwpx$/, `_${n}.hwpx`); n++; }
        usedNames.add(filename);
        zip.file(filename, blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = window.URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      const d = new Date();
      a.href = url;
      a.download = `${department.name}_출석인정허가원_전체_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.zip`;
      document.body.appendChild(a); a.click();
      window.URL.revokeObjectURL(url); document.body.removeChild(a);
    } catch (e: any) {
      showAlert(`❌ 오류 발생: ${e.message}`);
    } finally {
      setIsBulkDownloading(false);
    }
  };

  if (deptLoading) return null;

  if (deptLoadError) {
    return (
      <div className="min-h-dvh bg-neutral-950 text-white font-sans flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-xl p-6 text-center">
          <Info className="w-8 h-8 text-red-400 mx-auto mb-3" />
          <p className="text-sm text-neutral-300 mb-4">데이터를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 새로고침해주세요.</p>
          <button onClick={() => window.location.reload()} className="w-full py-2.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm transition">
            새로고침
          </button>
        </div>
      </div>
    );
  }

  const AlertModal = customAlert.show && (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
        <div className="w-12 h-12 bg-amber-500/20 border border-amber-500/50 rounded-full flex items-center justify-center mb-4 text-amber-500">
          <Info className="w-6 h-6" />
        </div>
        <div className="text-base text-neutral-200 mb-6 leading-relaxed break-keep font-medium whitespace-pre-line">
          {customAlert.message}
        </div>
        <button onClick={() => setCustomAlert({ show: false, message: '' })}
          className="w-full py-3.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold transition">
          확인
        </button>
      </div>
    </div>
  );

  // ── 학과 선택 화면 ──
  if (!department) {
    const filteredDepts = allDepartments.filter(d => d.name.toLowerCase().includes(deptSearch.trim().toLowerCase()));
    return (
      <div className="min-h-dvh bg-neutral-950 text-white font-sans flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8">
          <div className="flex items-center gap-2 mb-1">
            <Building2 className="w-6 h-6 text-amber-500" />
            <h1 className="text-xl md:text-2xl font-bold">출석인정허가원</h1>
          </div>
          <p className="text-sm text-neutral-400 mb-6">소속 학과를 선택해주세요.</p>

          <div className="relative mb-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input value={deptSearch} onChange={e => setDeptSearch(e.target.value)} placeholder="학과명 검색"
              className="w-full bg-neutral-950 border border-neutral-700 rounded-md pl-9 pr-3 py-2.5 text-sm outline-none focus:border-amber-500 transition" />
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1.5 mb-5 custom-scrollbar">
            {filteredDepts.map(d => (
              <div key={d.id} className="flex items-center gap-1.5">
                <button onClick={() => selectDepartment(d)}
                  className="flex-1 text-left px-3.5 py-2.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-amber-500/40 rounded-md text-sm font-medium transition">
                  {d.name}
                </button>
                <button onClick={() => handleDeleteDepartment(d)} title="학과 삭제" aria-label="학과 삭제"
                  className="p-2.5 rounded-md text-neutral-600 hover:text-red-400 hover:bg-red-500/10 border border-neutral-800 hover:border-red-500/30 transition shrink-0">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {filteredDepts.length === 0 && (
              <p className="text-xs text-neutral-600 text-center py-4">
                {allDepartments.length === 0 ? '등록된 학과가 없습니다. 아래에서 추가해주세요.' : '검색 결과가 없습니다.'}
              </p>
            )}
          </div>

          <div className="border-t border-neutral-800 pt-4">
            <p className="text-xs font-bold text-neutral-500 mb-2">학과가 목록에 없나요? 새로 추가하세요.</p>
            <div className="flex gap-2">
              <input value={newDeptName} onChange={e => setNewDeptName(e.target.value)} placeholder="학과명 입력"
                onKeyDown={e => { if (e.key === 'Enter') handleAddDepartment(); }}
                className="flex-1 bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm outline-none focus:border-amber-500 transition" />
              <button onClick={handleAddDepartment} disabled={!newDeptName.trim()}
                className="px-4 py-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold rounded-md text-sm transition shrink-0 active:scale-[0.97]">추가</button>
            </div>
          </div>
        </div>
        {AlertModal}
      </div>
    );
  }

  return (
    <div className="bg-neutral-950 min-h-dvh text-white font-sans selection:bg-amber-500/30">
      {AlertModal}

      <div className="max-w-6xl mx-auto px-4 md:px-8 py-4 md:py-8">
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-500" /> 출석인정허가원
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <div className="bg-neutral-900 border border-neutral-800 px-3.5 py-2 rounded-lg flex items-center gap-2">
            <Building2 className="w-4 h-4 text-amber-500" />
            <span className="text-sm font-bold text-neutral-100">{department.name}</span>
          </div>
          <button onClick={changeDepartment}
            className="px-3.5 py-2 text-xs font-bold text-neutral-400 hover:text-white bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-lg transition">
            학과 변경
          </button>
        </div>
      </header>

      <div className="flex gap-1 mb-6 bg-neutral-900 border border-neutral-800 p-1 rounded-lg w-fit flex-wrap">
        <button onClick={() => setActiveTab('issue')}
          className={`px-5 py-2 rounded-md text-sm font-bold transition flex items-center gap-2 ${activeTab === 'issue' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <Download size={15} /> 발급
        </button>
        <button onClick={() => setActiveTab('history')}
          className={`px-5 py-2 rounded-md text-sm font-bold transition flex items-center gap-2 ${activeTab === 'history' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <History size={15} /> 발급이력
        </button>
        <button onClick={() => setActiveTab('students')}
          className={`px-5 py-2 rounded-md text-sm font-bold transition flex items-center gap-2 ${activeTab === 'students' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <Users size={15} /> 학생명단 ({students.length})
        </button>
        <button onClick={() => setActiveTab('subjects')}
          className={`px-5 py-2 rounded-md text-sm font-bold transition flex items-center gap-2 ${activeTab === 'subjects' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <Clock size={15} /> 시간표 ({subjects.length})
        </button>
      </div>

      {/* ══ 발급 탭 ══════════════════════════════════════ */}
      {activeTab === 'issue' && (
        <div className="flex flex-col xl:flex-row gap-5">
          <div className="flex-1 space-y-5">
            <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
              <h3 className="text-sm font-bold text-neutral-300 mb-3">발급 대상</h3>
              {studentInfo.name ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between bg-neutral-950 border border-amber-500/30 rounded-lg px-4 py-3">
                    <div className="text-sm">
                      <span className="font-bold text-amber-400">{studentInfo.grade}학년 {studentInfo.className}반</span>
                      <span className="mx-2 text-neutral-600">|</span>
                      <span className="font-bold text-neutral-100">{studentInfo.name}</span>
                      <span className="text-neutral-500 ml-1.5">({studentInfo.studentId})</span>
                    </div>
                    <button onClick={handleClearStudentInfo} aria-label="선택 초기화" className="p-1.5 rounded-md text-neutral-500 hover:text-red-400 hover:bg-red-500/10 transition active:scale-[0.97]"><X size={16} /></button>
                  </div>
                  <div className="flex items-center gap-2 px-1">
                    <label className="text-xs font-bold text-neutral-500 shrink-0">소속</label>
                    <input value={deptOverride} onChange={e => setDeptOverride(e.target.value)} placeholder="문서에 표시할 소속"
                      className="flex-1 bg-neutral-950 border border-neutral-700 rounded-md px-3 py-1.5 text-sm text-white outline-none focus:border-amber-500 transition" />
                  </div>
                </div>
              ) : (
                <div>
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                    <input value={searchUserQuery}
                      onChange={e => { setSearchUserQuery(e.target.value); setIssueSearchOpen(true); }}
                      onFocus={() => setIssueSearchOpen(true)}
                      onBlur={() => setTimeout(() => setIssueSearchOpen(false), 150)}
                      onKeyDown={e => { if (e.key === 'Enter' && studentSuggestions.length === 1) { e.preventDefault(); handleSelectStudentRow(studentSuggestions[0]); } }}
                      placeholder="이름 또는 학번으로 검색"
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-md pl-9 pr-3 py-2.5 text-sm outline-none focus:border-amber-500 transition" />
                    {issueSearchOpen && studentSuggestions.length > 0 && (
                      <ul className="absolute z-30 left-0 top-full mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-md max-h-48 overflow-y-auto shadow-2xl custom-scrollbar">
                        {studentSuggestions.map(s => (
                          <li key={s.id} onMouseDown={() => handleSelectStudentRow(s)}
                            className="px-3 py-2 text-sm hover:bg-neutral-700 cursor-pointer border-b border-neutral-700/50 last:border-0 flex justify-between items-center gap-2">
                            <span className="font-medium">{s.name} <span className="text-xs text-neutral-500">({s.student_id})</span></span>
                            <span className="text-xs text-neutral-400 shrink-0">{s.grade}학년 {s.class_name}반</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {students.length === 0 && (
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-amber-300/90 bg-amber-500/5 border border-amber-500/20 rounded-md px-3 py-2">
                      <Info size={12} className="shrink-0" />
                      이 학과에 등록된 학생명단이 없습니다. [학생명단] 탭에서 먼저 등록해주세요.
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
              <h3 className="text-sm font-bold text-neutral-300 mb-3">결석 사유</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {REASONS.map(r => (
                  <button key={r.id} onClick={() => setReason(r.id)}
                    className={`text-left px-3.5 py-2.5 rounded-md text-xs font-medium border transition ${reason === r.id ? 'bg-amber-500/10 border-amber-500 text-amber-300' : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700'}`}>
                    {r.text}
                  </button>
                ))}
              </div>
            </section>

            <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
              <div className="flex justify-between items-end mb-3">
                <h3 className="text-sm font-bold text-neutral-300">결석 기간</h3>
                <button onClick={() => { setStartDate(''); setEndDate(''); }} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
                  <RotateCcw size={14} /> 초기화
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); if (!endDate || endDate < e.target.value) setEndDate(e.target.value); }}
                  style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
                <span className="text-neutral-500 font-bold">~</span>
                <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                  style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-950 border border-neutral-700 rounded-md p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
              </div>
            </section>

            <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
              <div className="flex justify-between items-end mb-3">
                <h3 className="text-sm font-bold text-neutral-300">결석 과목 정보 (최대 7개)</h3>
                <button onClick={() => { setSubjectRows(defaultSubjectRows); setSubjectSearch({}); setActiveSubjectDropdown(null); }} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
                  <RotateCcw size={14} /> 표 전체 초기화
                </button>
              </div>
              <div className="space-y-2">
                {subjectRows.map((sub, index) => {
                  const searchVal = subjectSearch[sub.id] ?? sub.name;
                  const suggestions = getSubjectRowSuggestions(searchVal);
                  const isDropdownOpen = activeSubjectDropdown === sub.id && suggestions.length > 0;
                  const subjectCount = getSubjectCount(sub.name);
                  const isOverLimit = reason === '6' && subjectCount >= 2;
                  const showLectureTitle = needsLectureTitle(sub.name);
                  return (
                    <div key={sub.id} className={`hover:bg-neutral-950 border rounded-md py-2 px-3 flex ${showLectureTitle ? 'items-start' : 'items-center'} gap-2 group transition ${isOverLimit ? 'bg-red-500/5 border-red-500/30' : 'bg-neutral-950/50 border-neutral-800/80'}`}>
                      <div className="flex-1 space-y-2">
                      <div className="grid grid-cols-12 gap-2.5 items-center">
                        <div className="col-span-12 md:col-span-5 flex items-center gap-2 relative">
                          <span className="w-3 text-xs font-bold text-neutral-600 text-right shrink-0">{index + 1}.</span>
                          <div className="relative w-full">
                            <input type="text" placeholder="과목명 입력 또는 검색" aria-label={`과목 ${index + 1} 이름 입력 또는 검색`} value={searchVal}
                              onChange={e => { const v = e.target.value; setSubjectSearch(prev => ({ ...prev, [sub.id]: v })); setActiveSubjectDropdown(sub.id); handleSubjectRowChange(sub.id, 'name', v); }}
                              onFocus={() => { if (getSubjectRowSuggestions(searchVal).length > 0) setActiveSubjectDropdown(sub.id); }}
                              onBlur={() => setTimeout(() => setActiveSubjectDropdown(null), 150)}
                              onKeyDown={e => { if (e.key === 'Enter' && suggestions.length === 1) { e.preventDefault(); handleSelectSubjectRow(sub.id, suggestions[0]); } }}
                              className={`w-full rounded-md py-2 px-2 text-sm font-medium outline-none transition text-center ${isOverLimit ? 'bg-red-900/20 border border-red-500/50 text-red-300' : 'bg-neutral-900 border border-neutral-700 text-white focus:border-amber-500'}`} />
                            {isOverLimit && (
                              <div className="absolute -top-6 left-0 bg-red-900/90 border border-red-500/50 text-red-300 text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap flex items-center gap-1 shadow-lg z-50">
                                <AlertTriangle size={9} /> 이미 {subjectCount}회 발급됨
                              </div>
                            )}
                            {isDropdownOpen && (
                              <ul className="absolute z-40 left-0 top-full mt-1 w-max min-w-full max-w-[420px] bg-neutral-800 border border-neutral-700 rounded-md max-h-44 overflow-y-auto shadow-2xl custom-scrollbar">
                                {suggestions.map(entry => (
                                  <li key={entry.id} onMouseDown={() => handleSelectSubjectRow(sub.id, entry)}
                                    className="px-3 py-2 text-sm text-neutral-100 hover:bg-neutral-700 cursor-pointer border-b border-neutral-700/50 last:border-0 flex justify-between items-center gap-3">
                                    <span className="font-medium truncate">{entry.name}{entry.class_section && <span className="ml-1.5 text-[10px] text-amber-400 font-bold">({entry.class_section})</span>}</span>
                                    <span className="text-xs text-neutral-500 shrink-0">{entry.professor}{entry.class_time && <span className="text-[10px] text-neutral-600"> · {entry.class_time}</span>}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                        <div className="col-span-4 md:col-span-2">
                          <input type="text" placeholder="교수명" value={sub.professor} onChange={e => handleSubjectRowChange(sub.id, 'professor', e.target.value)}
                            className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
                        </div>
                        <div className="col-span-5 md:col-span-3">
                          <input type="date" value={sub.date} onChange={e => handleSubjectRowChange(sub.id, 'date', e.target.value)}
                            style={{ colorScheme: 'dark' }} min={startDate || undefined} max={endDate || undefined}
                            className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
                        </div>
                        <div className="col-span-3 md:col-span-2">
                          <input type="text" placeholder="교시" value={sub.time} onChange={e => handleSubjectRowChange(sub.id, 'time', e.target.value)}
                            className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
                        </div>
                      </div>
                      {showLectureTitle && (
                        <div className="pl-5">
                          <input type="text" placeholder="특강명 / 강좌명 입력" value={sub.lectureTitle}
                            onChange={e => handleSubjectRowChange(sub.id, 'lectureTitle', e.target.value)}
                            className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition" />
                        </div>
                      )}
                      </div>
                      <button onClick={() => handleClearSubjectRow(sub.id)} title="이 과목 초기화" aria-label="이 과목 초기화"
                        className="w-8 h-8 flex items-center justify-center shrink-0 bg-neutral-900 hover:bg-red-500/10 text-neutral-500 hover:text-red-400 border border-neutral-700 hover:border-red-500/30 rounded-md transition"><RotateCcw size={15} /></button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="w-full xl:w-[300px] shrink-0">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 sticky top-4 space-y-4">
              <h3 className="text-sm font-bold text-neutral-300">발급 요약</h3>
              <div className="text-xs text-neutral-400 space-y-1.5">
                <p>소속: <span className="text-neutral-200 font-medium">{deptOverride || department.name}</span></p>
                <p>대상: <span className="text-neutral-200 font-medium">{studentInfo.name || '미선택'}</span></p>
                <p>사유: <span className="text-neutral-200 font-medium">{selectedReasonText || '미선택'}</span></p>
                <p>기간: <span className="text-neutral-200 font-medium">{startDate && endDate ? `${startDate} ~ ${endDate}` : '미입력'}</span></p>
                <p>과목: <span className="text-neutral-200 font-medium">{activeSubjectRows.length}개</span></p>
              </div>
              {overLimitSubjectNames.length > 0 && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-md p-3 text-xs text-red-300">
                  <div className="flex items-center gap-1.5 font-bold mb-1.5"><AlertTriangle size={13} /> 질병 사유 2회 이상 발급 과목</div>
                  <ul className="space-y-0.5">
                    {overLimitSubjectNames.map(name => (
                      <li key={name}>· {name} ({getSubjectCount(name)}회)</li>
                    ))}
                  </ul>
                </div>
              )}
              <button onClick={handleDownloadHWP} disabled={isSubmitting}
                className="w-full py-3.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold transition flex items-center justify-center gap-2 active:scale-[0.97]">
                <Download size={18} /> {isSubmitting ? '생성 중...' : 'HWPX 생성 및 다운로드'}
              </button>
              <label className="flex items-center gap-2 text-xs text-neutral-400 cursor-pointer select-none">
                <input type="checkbox" checked={saveToHistory} onChange={e => setSaveToHistory(e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-amber-500" />
                발급이력에 저장
              </label>
              {studentInfo.studentId && (
                <div>
                  <p className="text-xs font-bold text-neutral-500 mb-1.5">이 학생의 최근 발급 이력</p>
                  {studentHistory.length === 0 ? (
                    <p className="text-xs text-neutral-600">이력 없음</p>
                  ) : (
                    <div className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
                      {studentHistory.slice(0, 5).map(r => (
                        <div key={r.id} className="text-[11px] text-neutral-400 flex items-center justify-between gap-2">
                          <span className="text-neutral-600 shrink-0">{fmtDate(r.issued_at).slice(0, 10)}</span>
                          <span className="text-neutral-500 truncate">{r.start_date}{r.start_date !== r.end_date ? ` ~ ${r.end_date}` : ''}</span>
                          <span className="font-bold text-neutral-300 shrink-0">{REASON_LABELS[r.reason_id] || r.reason_text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══ 발급이력 탭 ══════════════════════════════════════ */}
      {activeTab === 'history' && (
        <div className="w-full space-y-4">
          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <h3 className="text-sm font-bold text-neutral-300 flex items-center gap-2"><History size={15} className="text-amber-500" /> 발급이력</h3>
              <div className="flex items-center gap-2">
                <button onClick={handleExportHistoryCSV}
                  className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:text-emerald-300 px-3 py-2 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 transition active:scale-[0.97]">
                  <Download size={13} /> 엑셀 다운로드
                </button>
                <button onClick={handleBulkDownloadHistory} disabled={isBulkDownloading}
                  className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 px-3 py-2 rounded-md bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 transition disabled:opacity-40 active:scale-[0.97]">
                  <Archive size={13} /> {isBulkDownloading ? '압축 중...' : '전체 다운로드'}
                </button>
                <button onClick={handleResetHistory}
                  className="flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300 px-3 py-2 rounded-md bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition active:scale-[0.97]">
                  <RotateCcw size={13} /> 전체 초기화
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input value={historySearch} onChange={e => setHistorySearch(e.target.value)} placeholder="이름 또는 학번 검색"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-md pl-9 pr-3 py-2 text-sm outline-none focus:border-amber-500 transition" />
              </div>
              <input value={historyGrade} onChange={e => setHistoryGrade(e.target.value)} placeholder="학년"
                className="w-20 bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm outline-none focus:border-amber-500 transition text-center" />
              <input value={historyClass} onChange={e => setHistoryClass(e.target.value)} placeholder="반"
                className="w-20 bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm outline-none focus:border-amber-500 transition text-center" />
              <select value={historySubmitted} onChange={e => setHistorySubmitted(e.target.value)}
                className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm outline-none focus:border-amber-500 transition">
                <option value="">전체</option>
                <option value="submitted">제출</option>
                <option value="not_submitted">미제출</option>
              </select>
              <select value={historySubject} onChange={e => setHistorySubject(e.target.value)} aria-label="교과목"
                className="max-w-[220px] bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm outline-none focus:border-amber-500 transition">
                <option value="">교과목 전체</option>
                {historySubjectOptions.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
              <label className="flex items-center gap-1.5 bg-neutral-950 border border-neutral-700 rounded-md pl-2.5 focus-within:border-amber-500 transition">
                <ArrowUpDown size={13} className="text-neutral-500 shrink-0" />
                <select value={historySort} onChange={e => setHistorySort(e.target.value as typeof historySort)} aria-label="정렬"
                  className="bg-transparent pr-2 py-2 text-sm outline-none">
                  <option value="issued">발급일 최신순</option>
                  <option value="subject">교과목명순</option>
                  <option value="class">학년·반순</option>
                  <option value="name">이름순</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <select value={historyDateField} onChange={e => setHistoryDateField(e.target.value as 'issued' | 'period')}
                className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm outline-none focus:border-amber-500 transition">
                <option value="issued">발급일 기준</option>
                <option value="period">결석기간 기준</option>
              </select>
              <input type="date" value={historyDateFrom} onChange={e => setHistoryDateFrom(e.target.value)}
                style={{ colorScheme: 'dark' }} className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm outline-none focus:border-amber-500 transition" />
              <span className="text-neutral-500 text-sm">~</span>
              <input type="date" value={historyDateTo} onChange={e => setHistoryDateTo(e.target.value)}
                style={{ colorScheme: 'dark' }} className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2 text-sm outline-none focus:border-amber-500 transition" />
              {(historyDateFrom || historyDateTo) && (
                <button onClick={() => { setHistoryDateFrom(''); setHistoryDateTo(''); }}
                  className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
                  <RotateCcw size={13} /> 기간 초기화
                </button>
              )}
            </div>
            <div className="flex items-center gap-3 mt-3 text-xs font-medium">
              <span className="text-neutral-400">전체 <span className="font-bold text-neutral-100">{historyBaseFiltered.length}</span>명</span>
              <span className="text-emerald-400">제출 <span className="font-bold">{historySubmittedCount}</span>명</span>
              <span className="text-neutral-500">미제출 <span className="font-bold text-neutral-400">{historyNotSubmittedCount}</span>명</span>
            </div>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
            {historyLoading ? (
              <div className="text-center py-14 text-neutral-500 text-sm">불러오는 중...</div>
            ) : filteredHistory.length === 0 ? (
              <div className="text-center py-14 text-neutral-500 text-sm">발급 이력이 없습니다.</div>
            ) : (
              <div className="max-h-[600px] overflow-auto custom-scrollbar">
                <div className="min-w-[980px] divide-y divide-neutral-800/60">
                {filteredHistory.map(r => {
                  const isExpanded = expandedHistoryId === r.id;
                  return (
                    <div key={r.id}>
                      <div role="button" tabIndex={0} onClick={() => setExpandedHistoryId(isExpanded ? null : r.id)}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpandedHistoryId(isExpanded ? null : r.id); } }}
                        className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-neutral-800/20 transition text-left cursor-pointer">
                        {isExpanded ? <ChevronUp size={14} className="text-neutral-600 shrink-0" /> : <ChevronDown size={14} className="text-neutral-600 shrink-0" />}
                        <span className="text-xs text-neutral-500 w-32 shrink-0">{fmtDate(r.issued_at)}</span>
                        <span className="text-sm font-bold text-neutral-100 w-24 truncate">{r.student_name}</span>
                        <span className="text-xs text-neutral-500 w-28 shrink-0">{r.student_id}</span>
                        <span className="text-xs text-neutral-400 w-16 shrink-0">{r.grade}학년 {r.class_name}반</span>
                        <span className="text-xs font-bold text-amber-400 w-16 shrink-0">{REASON_LABELS[r.reason_id] || r.reason_text}</span>
                        <span className="text-xs text-neutral-500 w-44 shrink-0 truncate">{r.start_date} ~ {r.end_date}</span>
                        <span className="text-xs text-neutral-400 flex-1 min-w-0 truncate">
                          {(() => {
                            const names = (Array.isArray(r.subjects) ? r.subjects : []).map(s => s.name).filter(Boolean);
                            if (!historySubject) return names.join(', ');
                            const rest = names.filter(n => n !== historySubject);
                            return <><span className="font-bold text-amber-300">{historySubject}</span>{rest.length > 0 && <span className="text-neutral-500"> 외 {rest.length}과목</span>}</>;
                          })()}
                        </span>
                        <button onClick={e => { e.stopPropagation(); handleToggleSubmitted(r); }}
                          className={`flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-md border shrink-0 transition ${r.submitted ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' : 'text-neutral-500 bg-neutral-800/50 border-neutral-700'}`}>
                          <CheckCircle2 size={12} /> {r.submitted ? '제출' : '미제출'}
                        </button>
                        <button onClick={e => { e.stopPropagation(); handleRedownloadHistoryRecord(r); }} disabled={redownloadingId === r.id} title="파일 다시 다운로드" aria-label="파일 다시 다운로드"
                          className="p-1.5 rounded text-neutral-600 hover:text-amber-400 hover:bg-amber-500/10 transition shrink-0 disabled:opacity-40"><Download size={13} /></button>
                        <button onClick={e => { e.stopPropagation(); handleDeleteHistoryRecord(r.id); }} title="발급 이력 삭제" aria-label="발급 이력 삭제"
                          className="p-1.5 rounded text-neutral-600 hover:text-red-400 hover:bg-red-500/10 transition shrink-0"><Trash2 size={13} /></button>
                      </div>
                      {isExpanded && (
                        <div className="px-4 pb-3 pl-11 text-xs text-neutral-400 space-y-1">
                          {r.submitted_at && <p>제출일시: {fmtDate(r.submitted_at)}</p>}
                          <p className="text-neutral-500">사유: {r.reason_text}</p>
                          <div className="mt-1 space-y-0.5">
                            {(Array.isArray(r.subjects) ? r.subjects : []).map((s, i) => (
                              <p key={i} className="text-neutral-400">· {composeSubjectName(s.name, s.lectureTitle)} {s.professor && `(${s.professor})`} {s.date} {s.time}</p>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ══ 학생명단 탭 ══════════════════════════════════════ */}
      {activeTab === 'students' && (
        <div className="w-full space-y-4">
          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <h3 className="text-sm font-bold text-neutral-300 flex items-center gap-2"><UserPlus size={15} className="text-amber-500" /> 학생명단 관리</h3>
              <div className="flex items-center gap-2">
                <input ref={studentFileRef} type="file" accept=".xls,.xlsx" className="hidden" onChange={handleStudentFileUpload} />
                <button onClick={() => studentFileRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 px-3 py-2 rounded-md bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 transition">
                  <Upload size={13} /> 엑셀 업로드
                </button>
                <button onClick={handleResetStudents}
                  className="flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300 px-3 py-2 rounded-md bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition active:scale-[0.97]">
                  <RotateCcw size={13} /> 전체 초기화
                </button>
              </div>
            </div>
            <p className="text-[11px] text-neutral-600 mt-2">재학생명단 엑셀(학과/학년/반 헤더 + 순번·학번·이름·성별·전형구분 열)을 그대로 업로드하면 자동으로 읽어 등록합니다.</p>

            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 mt-4">
              <input value={newStudentForm.name} onChange={e => setNewStudentForm(p => ({ ...p, name: e.target.value }))} placeholder="이름 *"
                className="bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition" />
              <input value={newStudentForm.student_id} onChange={e => setNewStudentForm(p => ({ ...p, student_id: e.target.value }))} placeholder="학번 *"
                className="w-32 bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newStudentForm.grade} onChange={e => setNewStudentForm(p => ({ ...p, grade: e.target.value }))} placeholder="학년"
                className="w-16 bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newStudentForm.class_name} onChange={e => setNewStudentForm(p => ({ ...p, class_name: e.target.value }))} placeholder="반"
                className="w-16 bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
            </div>
            <button onClick={handleAddStudent} disabled={!newStudentForm.name.trim() || !newStudentForm.student_id.trim()}
              className="mt-2 flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 px-3 py-2 rounded-md bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 disabled:opacity-40 transition active:scale-[0.97]">
              <Plus size={13} /> 학생 추가
            </button>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
            <div className="p-3 border-b border-neutral-800 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input value={studentListSearch} onChange={e => setStudentListSearch(e.target.value)} placeholder="이름 또는 학번 검색"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-md pl-9 pr-3 py-2 text-sm outline-none focus:border-amber-500 transition" />
              </div>
              {studentGradeClassCounts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {studentGradeClassCounts.map(([key, count]) => (
                    <span key={key} className="px-2 py-1 rounded-md bg-neutral-950 border border-neutral-800 text-neutral-400">
                      <span className="font-bold text-amber-400">{key}</span> {count}명
                    </span>
                  ))}
                </div>
              )}
            </div>
            {filteredStudents.length === 0 ? (
              <div className="text-center py-14 text-neutral-500 text-sm">등록된 학생이 없습니다.</div>
            ) : (
              <div className="max-h-[520px] overflow-auto custom-scrollbar">
                <div className="min-w-[460px] divide-y divide-neutral-800/60">
                  <div className="px-4 py-1.5 grid grid-cols-[60px_60px_100px_1fr_68px] gap-2 text-[10px] font-bold text-neutral-600 uppercase tracking-wide sticky top-0 bg-neutral-900">
                    <span>학년</span><span>반</span><span>학번</span><span>이름</span><span></span>
                  </div>
                    {filteredStudents.map(s => (
                      editingStudentId === s.id ? (
                        <div key={s.id} className="px-4 py-2 bg-amber-500/5 grid grid-cols-[60px_60px_100px_1fr] gap-2 items-center">
                          <input value={editStudentForm.grade} onChange={e => setEditStudentForm(p => ({ ...p, grade: e.target.value }))}
                            className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 text-center w-full" />
                          <input value={editStudentForm.class_name} onChange={e => setEditStudentForm(p => ({ ...p, class_name: e.target.value }))}
                            className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 text-center w-full" />
                          <div className="flex gap-1 items-center">
                            <input value={editStudentForm.student_id} onChange={e => setEditStudentForm(p => ({ ...p, student_id: e.target.value }))}
                              className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 w-full" />
                          </div>
                          <input value={editStudentForm.name} onChange={e => setEditStudentForm(p => ({ ...p, name: e.target.value }))}
                            className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 w-full" />
                          <div className="col-span-4 flex gap-1.5 justify-end">
                            <button onClick={() => handleSaveEditStudent(s.id)} className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-md text-xs transition">저장</button>
                            <button onClick={() => setEditingStudentId(null)} className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-400 font-bold rounded-md text-xs transition">취소</button>
                          </div>
                        </div>
                      ) : (
                        <div key={s.id} className="px-4 py-2 grid grid-cols-[60px_60px_100px_1fr_68px] gap-2 items-center hover:bg-neutral-800/20 transition group">
                          <span className="text-xs text-neutral-400">{s.grade || '—'}</span>
                          <span className="text-xs font-bold text-amber-400">{s.class_name || '—'}</span>
                          <span className="text-xs text-neutral-500">{s.student_id}</span>
                          <span className="text-sm text-neutral-200">{s.name}</span>
                          <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition">
                            <button onClick={() => handleStartEditStudent(s)} title="학생 정보 수정" aria-label="학생 정보 수정"
                              className="p-1.5 rounded text-neutral-500 hover:text-amber-400 hover:bg-amber-500/10 transition"><Pencil size={13} /></button>
                            <button onClick={() => handleDeleteStudent(s.id)} title="학생 삭제" aria-label="학생 삭제"
                              className="p-1.5 rounded text-neutral-600 hover:text-red-400 hover:bg-red-500/10 transition"><Trash2 size={13} /></button>
                          </div>
                        </div>
                      )
                    ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ══ 시간표 탭 ══════════════════════════════════════ */}
      {activeTab === 'subjects' && (
        <div className="w-full space-y-4">
          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <h3 className="text-sm font-bold text-neutral-300 flex items-center gap-2"><Clock size={15} className="text-amber-500" /> 시간표 관리</h3>
              <div className="flex items-center gap-2">
                <input ref={subjectFileRef} type="file" accept=".xls,.xlsx" className="hidden" onChange={handleSubjectFileUpload} />
                <button onClick={() => subjectFileRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 px-3 py-2 rounded-md bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 transition">
                  <Upload size={13} /> 엑셀 업로드
                </button>
                <button onClick={handleResetSubjects}
                  className="flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300 px-3 py-2 rounded-md bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition active:scale-[0.97]">
                  <RotateCcw size={13} /> 전체 초기화
                </button>
              </div>
            </div>
            <p className="text-[11px] text-neutral-600 mt-2">&quot;학과별 전체시간표&quot; 엑셀(학과/학년 헤더 + 요일별 교시표)을 그대로 업로드하면 과목·교수·분반·교시를 자동으로 읽어 등록합니다. 같은 수업의 연속 교시는 자동으로 합쳐집니다(예: 1-4교시).</p>

            <div className="grid grid-cols-[1fr_70px_60px_90px_100px] gap-2 mt-4">
              <input value={newSubjectForm.name} onChange={e => setNewSubjectForm(p => ({ ...p, name: e.target.value }))} placeholder="과목명 *"
                className="bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition" />
              <input value={newSubjectForm.grade} onChange={e => setNewSubjectForm(p => ({ ...p, grade: e.target.value }))} placeholder="학년"
                className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newSubjectForm.class_section} onChange={e => setNewSubjectForm(p => ({ ...p, class_section: e.target.value }))} placeholder="분반"
                className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newSubjectForm.professor} onChange={e => setNewSubjectForm(p => ({ ...p, professor: e.target.value }))} placeholder="교수명"
                className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newSubjectForm.class_time} onChange={e => setNewSubjectForm(p => ({ ...p, class_time: e.target.value }))} placeholder="교시"
                className="bg-neutral-950 border border-neutral-700 rounded-md px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
            </div>
            <button onClick={handleAddSubjectRow} disabled={!newSubjectForm.name.trim()}
              className="mt-2 flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 px-3 py-2 rounded-md bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 disabled:opacity-40 transition active:scale-[0.97]">
              <Plus size={13} /> 수업 추가
            </button>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
            <div className="p-3 border-b border-neutral-800 space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input value={subjectListSearch} onChange={e => setSubjectListSearch(e.target.value)} placeholder="과목명 또는 교수명 검색"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-md pl-9 pr-3 py-2 text-sm outline-none focus:border-amber-500 transition" />
              </div>
              {subjectGradeClassCounts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {subjectGradeClassCounts.map(([key, count]) => (
                    <span key={key} className="px-2 py-1 rounded-md bg-neutral-950 border border-neutral-800 text-neutral-400">
                      <span className="font-bold text-amber-400">{key}</span> {count}개
                    </span>
                  ))}
                </div>
              )}
            </div>
            {filteredSubjects.length === 0 ? (
              <div className="text-center py-14 text-neutral-500 text-sm">{subjects.length === 0 ? '등록된 시간표가 없습니다.' : '검색 결과가 없습니다.'}</div>
            ) : (
              <div className="max-h-[560px] overflow-auto custom-scrollbar">
                <div className="min-w-[620px] divide-y divide-neutral-800/60">
                <div className="px-4 py-1.5 grid grid-cols-[50px_80px_1fr_90px_120px_68px] gap-2 text-[10px] font-bold text-neutral-600 uppercase tracking-wide sticky top-0 bg-neutral-900">
                  <span>학년</span><span>분반</span><span>과목명</span><span>교수명</span><span>교시</span><span></span>
                </div>
                {filteredSubjects.map(s => (
                  editingSubjectRowId === s.id ? (
                    <div key={s.id} className="px-4 py-2 bg-amber-500/5 grid grid-cols-[50px_80px_1fr_90px_120px] gap-2 items-center">
                      <input value={editSubjectRowForm.grade} onChange={e => setEditSubjectRowForm(p => ({ ...p, grade: e.target.value }))}
                        className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 text-center w-full" />
                      <input value={editSubjectRowForm.class_section} onChange={e => setEditSubjectRowForm(p => ({ ...p, class_section: e.target.value }))}
                        className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 text-center w-full" />
                      <input value={editSubjectRowForm.name} onChange={e => setEditSubjectRowForm(p => ({ ...p, name: e.target.value }))}
                        className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 w-full" />
                      <input value={editSubjectRowForm.professor} onChange={e => setEditSubjectRowForm(p => ({ ...p, professor: e.target.value }))}
                        className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 text-center w-full" />
                      <input value={editSubjectRowForm.class_time} onChange={e => setEditSubjectRowForm(p => ({ ...p, class_time: e.target.value }))}
                        className="bg-neutral-950 border border-amber-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500 text-center w-full" />
                      <div className="col-span-5 flex gap-1.5 justify-end">
                        <button onClick={() => handleSaveEditSubjectRow(s.id)} className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-md text-xs transition">저장</button>
                        <button onClick={() => setEditingSubjectRowId(null)} className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-400 font-bold rounded-md text-xs transition">취소</button>
                      </div>
                    </div>
                  ) : (
                    <div key={s.id} className="px-4 py-2 grid grid-cols-[50px_80px_1fr_90px_120px_68px] gap-2 items-center hover:bg-neutral-800/20 transition group">
                      <span className="text-xs text-neutral-400">{s.grade || '—'}</span>
                      <span className="text-xs font-bold text-amber-400">{s.class_section || '—'}</span>
                      <span className="text-sm text-neutral-200 truncate">{s.name}</span>
                      <span className="text-xs text-neutral-400">{s.professor || '—'}</span>
                      <span className="text-xs text-neutral-400">{s.class_time || '—'}</span>
                      <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition">
                        <button onClick={() => handleStartEditSubjectRow(s)} title="수업 정보 수정" aria-label="수업 정보 수정"
                          className="p-1.5 rounded text-neutral-500 hover:text-amber-400 hover:bg-amber-500/10 transition"><Pencil size={13} /></button>
                        <button onClick={() => handleDeleteSubjectRow(s.id)} title="수업 삭제" aria-label="수업 삭제"
                          className="p-1.5 rounded text-neutral-600 hover:text-red-400 hover:bg-red-500/10 transition"><Trash2 size={13} /></button>
                      </div>
                    </div>
                  )
                ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
      </div>
    </div>
  );
}
