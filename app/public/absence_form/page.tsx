"use client";
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { parseStudentRosterFile, parseTimetableFile, ParsedStudentRow, ParsedSubjectRow } from '@/lib/publicAbsenceParsers';
import {
  FileText, Download, Info, Search, RotateCcw, X, Building2, Upload,
  Users, Clock, Plus, Trash2, UserPlus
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

const defaultSubjectRows = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: '', professor: '', date: '', time: '' }));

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

interface Department { id: number; name: string; }
interface PublicStudent { id: number; department_id: number; student_id: string; name: string; grade: string; class_name: string; gender: string; admission_type: string; note: string; }
interface PublicSubject { id: number; department_id: number; grade: string; day_of_week: string; class_section: string; name: string; professor: string; location: string; class_time: string; sort_order: number; }

export default function PublicAbsenceForm() {
  const [department, setDepartment] = useState<Department | null>(null);
  const [deptLoading, setDeptLoading] = useState(true);
  const [allDepartments, setAllDepartments] = useState<Department[]>([]);
  const [deptSearch, setDeptSearch] = useState('');
  const [newDeptName, setNewDeptName] = useState('');

  const [activeTab, setActiveTab] = useState<'issue' | 'students' | 'subjects'>('issue');
  const [students, setStudents] = useState<PublicStudent[]>([]);
  const [subjects, setSubjects] = useState<PublicSubject[]>([]);

  // ── 발급 탭 상태 ──
  const [studentInfo, setStudentInfo] = useState({ grade: '', className: '', studentId: '', name: '' });
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [issueSearchOpen, setIssueSearchOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [subjectRows, setSubjectRows] = useState(defaultSubjectRows);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState<Record<number, string>>({});
  const [activeSubjectDropdown, setActiveSubjectDropdown] = useState<number | null>(null);
  const [studentHistory, setStudentHistory] = useState<any[]>([]);

  // ── 학생명단 탭 상태 ──
  const studentFileRef = useRef<HTMLInputElement>(null);
  const [newStudentForm, setNewStudentForm] = useState({ student_id: '', name: '', grade: '', class_name: '' });
  const [studentListSearch, setStudentListSearch] = useState('');

  // ── 시간표 탭 상태 ──
  const subjectFileRef = useRef<HTMLInputElement>(null);
  const [newSubjectForm, setNewSubjectForm] = useState({ grade: '', day_of_week: '', class_section: '', name: '', professor: '', class_time: '' });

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
        const targetId = params.get('dept') || getCookie(COOKIE_KEY);
        if (targetId) {
          const found = (data || []).find(d => String(d.id) === String(targetId));
          if (found) { setDepartment(found); setCookie(COOKIE_KEY, String(found.id)); }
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
    setCookie(COOKIE_KEY, String(d.id));
    const url = new URL(window.location.href);
    url.searchParams.set('dept', String(d.id));
    window.history.replaceState({}, '', url.toString());
  };

  const changeDepartment = () => {
    setDepartment(null);
    setActiveTab('issue');
    clearCookie(COOKIE_KEY);
    const url = new URL(window.location.href);
    url.searchParams.delete('dept');
    window.history.replaceState({}, '', url.toString());
  };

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

  // ── 데이터 로드 ──
  const fetchStudents = useCallback(async (deptId: number) => {
    const { data } = await supabase.from('public_students').select('*').eq('department_id', deptId).order('grade').order('class_name').order('name');
    setStudents(data || []);
  }, []);
  const fetchSubjects = useCallback(async (deptId: number) => {
    const { data } = await supabase.from('public_subjects').select('*').eq('department_id', deptId).order('sort_order');
    setSubjects(data || []);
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
    setSubjectRows(prev => prev.map(s => s.id === id ? { ...s, name: '', professor: '', date: '', time: '' } : s));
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
      const subs = Array.isArray(rec.subjects) ? rec.subjects : [];
      return acc + subs.filter((s: any) => s.name === subjectName).length;
    }, 0);
  };

  const selectedReasonText = REASONS.find(r => r.id === reason)?.text || '';

  const handleDownloadHWP = async () => {
    if (!department) return;
    if (!studentInfo.name || !studentInfo.studentId || !studentInfo.grade || !studentInfo.className)
      return showAlert('학생명단에서 본인 정보를 먼저 검색해 선택해주세요.');
    if (!reason) return showAlert('결석 사유를 선택해주세요.');
    if (!startDate || !endDate) return showAlert('결석 기간을 입력해주세요.');
    if (activeSubjectRows.length === 0) return showAlert('최소 1개의 결석 과목 정보를 입력해주세요.');

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/generate-hwpx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentInfo: { department: department.name, ...studentInfo }, reason, startDate, endDate, subjects: subjectRows })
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
      const today = new Date();
      const dp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
      a.download = `${dp}_출석인정허가원_${studentInfo.name}(${studentInfo.studentId}).hwpx`;
      document.body.appendChild(a); a.click();
      window.URL.revokeObjectURL(url); document.body.removeChild(a);

      await supabase.from('public_absence_records').insert({
        department_id: department.id,
        student_id: studentInfo.studentId,
        student_name: studentInfo.name,
        grade: studentInfo.grade,
        class_name: studentInfo.className,
        reason_id: reason,
        reason_text: selectedReasonText,
        start_date: startDate,
        end_date: endDate,
        subjects: activeSubjectRows.map(s => ({ name: s.name, professor: s.professor, date: s.date, time: s.time })),
      });
      await fetchStudentHistory(studentInfo.studentId);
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
    const matched = parsed.filter(p => p.department_name === department.name);
    const otherDepts = [...new Set(parsed.filter(p => p.department_name !== department.name).map(p => p.department_name))];
    e.target.value = '';
    if (matched.length === 0) {
      showAlert(otherDepts.length > 0
        ? `이 파일에는 "${department.name}" 학과 데이터가 없습니다.\n(파일에 포함된 학과: ${otherDepts.join(', ')})`
        : '엑셀에서 학생 데이터를 찾지 못했습니다. 양식을 확인해주세요.');
      return;
    }
    const rows = matched.map(p => ({
      department_id: department.id, student_id: p.student_id, name: p.name, grade: p.grade,
      class_name: p.class_name, gender: p.gender, admission_type: p.admission_type, note: p.note,
    }));
    const { error } = await supabase.from('public_students').upsert(rows, { onConflict: 'department_id,student_id' });
    if (error) { showAlert('업로드 중 오류가 발생했습니다: ' + error.message); return; }
    await fetchStudents(department.id);
    showAlert(`✅ ${matched.length}명 추가/갱신됨${otherDepts.length ? `\n(다른 학과 ${parsed.length - matched.length}명은 제외됨: ${otherDepts.join(', ')})` : ''}`);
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
      return [...others, data].sort((a, b) => a.grade.localeCompare(b.grade) || a.class_name.localeCompare(b.class_name) || a.name.localeCompare(b.name));
    });
    setNewStudentForm({ student_id: '', name: '', grade: '', class_name: '' });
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

  // ── 시간표 관리 ──
  const handleSubjectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !department) return;
    let parsed: ParsedSubjectRow[] = [];
    try { parsed = parseTimetableFile(await file.arrayBuffer()); } catch { showAlert('엑셀 파일을 읽는 중 오류가 발생했습니다.'); e.target.value = ''; return; }
    const matched = parsed.filter(p => p.department_name === department.name);
    const otherDepts = [...new Set(parsed.filter(p => p.department_name !== department.name).map(p => p.department_name))];
    e.target.value = '';
    if (matched.length === 0) {
      showAlert(otherDepts.length > 0
        ? `이 파일에는 "${department.name}" 학과 데이터가 없습니다.\n(파일에 포함된 학과: ${otherDepts.join(', ')})`
        : '엑셀에서 시간표 데이터를 찾지 못했습니다. 양식을 확인해주세요.');
      return;
    }
    const maxOrder = subjects.length > 0 ? Math.max(...subjects.map(s => s.sort_order)) + 1 : 0;
    const rows = matched.map((p, i) => ({
      department_id: department.id, grade: p.grade, day_of_week: p.day_of_week, class_section: p.class_section,
      name: p.name, professor: p.professor, location: p.location, class_time: p.class_time, sort_order: maxOrder + i,
    }));
    const { error } = await supabase.from('public_subjects').insert(rows);
    if (error) { showAlert('업로드 중 오류가 발생했습니다: ' + error.message); return; }
    await fetchSubjects(department.id);
    showAlert(`✅ ${matched.length}개 수업 추가됨${otherDepts.length ? `\n(다른 학과 ${parsed.length - matched.length}개는 제외됨: ${otherDepts.join(', ')})` : ''}`);
  };

  const handleAddSubjectRow = async () => {
    if (!department) return;
    const f = newSubjectForm;
    if (!f.name.trim()) return;
    const maxOrder = subjects.length > 0 ? Math.max(...subjects.map(s => s.sort_order)) + 1 : 0;
    const { data, error } = await supabase.from('public_subjects')
      .insert({ department_id: department.id, grade: f.grade.trim(), day_of_week: f.day_of_week.trim(), class_section: f.class_section.trim(), name: f.name.trim(), professor: f.professor.trim(), class_time: f.class_time.trim(), sort_order: maxOrder })
      .select().single();
    if (error || !data) { showAlert('시간표 추가 중 오류가 발생했습니다.'); return; }
    setSubjects(prev => [...prev, data]);
    setNewSubjectForm({ grade: '', day_of_week: '', class_section: '', name: '', professor: '', class_time: '' });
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

  if (deptLoading) return null;

  if (deptLoadError) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white font-sans flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center">
          <Info className="w-8 h-8 text-red-400 mx-auto mb-3" />
          <p className="text-sm text-neutral-300 mb-4">데이터를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 새로고침해주세요.</p>
          <button onClick={() => window.location.reload()} className="w-full py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm transition">
            새로고침
          </button>
        </div>
      </div>
    );
  }

  const AlertModal = customAlert.show && (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-neutral-900 border border-neutral-700 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
        <div className="w-12 h-12 bg-amber-500/20 border border-amber-500/50 rounded-full flex items-center justify-center mb-4 text-amber-500">
          <Info className="w-6 h-6" />
        </div>
        <div className="text-base text-neutral-200 mb-6 leading-relaxed break-keep font-medium whitespace-pre-line">
          {customAlert.message}
        </div>
        <button onClick={() => setCustomAlert({ show: false, message: '' })}
          className="w-full py-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition">
          확인
        </button>
      </div>
    </div>
  );

  // ── 학과 선택 화면 ──
  if (!department) {
    const filteredDepts = allDepartments.filter(d => d.name.toLowerCase().includes(deptSearch.trim().toLowerCase()));
    return (
      <div className="min-h-screen bg-neutral-950 text-white font-sans flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8">
          <div className="flex items-center gap-2 mb-1">
            <Building2 className="w-6 h-6 text-amber-500" />
            <h1 className="text-lg font-bold">출석인정허가원 (공개)</h1>
          </div>
          <p className="text-sm text-neutral-400 mb-6">소속 학과를 선택해주세요.</p>

          <div className="relative mb-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input value={deptSearch} onChange={e => setDeptSearch(e.target.value)} placeholder="학과명 검색"
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pl-9 pr-3 py-2.5 text-sm outline-none focus:border-amber-500 transition" />
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1.5 mb-5">
            {filteredDepts.map(d => (
              <button key={d.id} onClick={() => selectDepartment(d)}
                className="w-full text-left px-3.5 py-2.5 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-amber-500/40 rounded-lg text-sm font-medium transition">
                {d.name}
              </button>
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
                className="flex-1 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-amber-500 transition" />
              <button onClick={handleAddDepartment} disabled={!newDeptName.trim()}
                className="px-4 py-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold rounded-lg text-sm transition shrink-0">추가</button>
            </div>
          </div>
        </div>
        {AlertModal}
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans selection:bg-amber-500/30">
      {AlertModal}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-500" /> 출석인정허가원 (공개)
          </h2>
          <p className="text-sm text-neutral-400 mt-1.5">로그인 없이 학과별로 발급 · 학생명단 · 시간표를 관리합니다.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="bg-neutral-900 border border-neutral-800 px-3.5 py-2 rounded-xl flex items-center gap-2">
            <Building2 className="w-4 h-4 text-amber-500" />
            <span className="text-sm font-bold text-neutral-100">{department.name}</span>
          </div>
          <button onClick={changeDepartment}
            className="px-3.5 py-2 text-xs font-bold text-neutral-400 hover:text-white bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-xl transition">
            학과 변경
          </button>
        </div>
      </header>

      <div className="flex gap-1 mb-6 bg-neutral-900 border border-neutral-800 p-1 rounded-xl w-fit">
        <button onClick={() => setActiveTab('issue')}
          className={`px-5 py-2 rounded-lg text-sm font-bold transition flex items-center gap-2 ${activeTab === 'issue' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <Download size={15} /> 발급
        </button>
        <button onClick={() => setActiveTab('students')}
          className={`px-5 py-2 rounded-lg text-sm font-bold transition flex items-center gap-2 ${activeTab === 'students' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <Users size={15} /> 학생명단 ({students.length})
        </button>
        <button onClick={() => setActiveTab('subjects')}
          className={`px-5 py-2 rounded-lg text-sm font-bold transition flex items-center gap-2 ${activeTab === 'subjects' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <Clock size={15} /> 시간표 ({subjects.length})
        </button>
      </div>

      {/* ══ 발급 탭 ══════════════════════════════════════ */}
      {activeTab === 'issue' && (
        <div className="flex flex-col xl:flex-row gap-5 max-w-5xl">
          <div className="flex-1 space-y-5">
            <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-neutral-300 mb-3">발급 대상</h3>
              {studentInfo.name ? (
                <div className="flex items-center justify-between bg-neutral-950 border border-amber-500/30 rounded-xl px-4 py-3">
                  <div className="text-sm">
                    <span className="font-bold text-amber-400">{studentInfo.grade}학년 {studentInfo.className}반</span>
                    <span className="mx-2 text-neutral-600">|</span>
                    <span className="font-bold text-neutral-100">{studentInfo.name}</span>
                    <span className="text-neutral-500 ml-1.5">({studentInfo.studentId})</span>
                  </div>
                  <button onClick={handleClearStudentInfo} className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-red-500/10 transition"><X size={16} /></button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                  <input value={searchUserQuery}
                    onChange={e => { setSearchUserQuery(e.target.value); setIssueSearchOpen(true); }}
                    onFocus={() => setIssueSearchOpen(true)}
                    onBlur={() => setTimeout(() => setIssueSearchOpen(false), 150)}
                    placeholder="이름 또는 학번으로 검색"
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pl-9 pr-3 py-2.5 text-sm outline-none focus:border-amber-500 transition" />
                  {issueSearchOpen && studentSuggestions.length > 0 && (
                    <ul className="absolute z-30 left-0 top-full mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg max-h-48 overflow-y-auto shadow-2xl">
                      {studentSuggestions.map(s => (
                        <li key={s.id} onMouseDown={() => handleSelectStudentRow(s)}
                          className="px-3 py-2 text-sm hover:bg-neutral-700 cursor-pointer border-b border-neutral-700/50 last:border-0 flex justify-between items-center gap-2">
                          <span className="font-medium">{s.name} <span className="text-xs text-neutral-500">({s.student_id})</span></span>
                          <span className="text-xs text-neutral-400 shrink-0">{s.grade}학년 {s.class_name}반</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {students.length === 0 && (
                    <p className="text-[11px] text-neutral-600 mt-2">이 학과에 등록된 학생명단이 없습니다. [학생명단] 탭에서 먼저 등록해주세요.</p>
                  )}
                </div>
              )}
            </section>

            <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-neutral-300 mb-3">결석 사유</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {REASONS.map(r => (
                  <button key={r.id} onClick={() => setReason(r.id)}
                    className={`text-left px-3.5 py-2.5 rounded-lg text-xs font-medium border transition ${reason === r.id ? 'bg-amber-500/10 border-amber-500 text-amber-300' : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700'}`}>
                    {r.text}
                  </button>
                ))}
              </div>
            </section>

            <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-neutral-300 mb-3">결석 기간</h3>
              <div className="flex items-center gap-2">
                <input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); if (!endDate || endDate < e.target.value) setEndDate(e.target.value); }}
                  style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
                <span className="text-neutral-500 font-bold">~</span>
                <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                  style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-950 border border-neutral-700 rounded-lg p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
              </div>
            </section>

            <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
              <div className="flex justify-between items-end mb-3">
                <h3 className="text-sm font-bold text-neutral-300">결석 과목 정보 (최대 7개)</h3>
                <button onClick={() => setSubjectRows(defaultSubjectRows)} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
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
                  return (
                    <div key={sub.id} className={`hover:bg-neutral-950 border rounded-lg py-2 px-3 flex items-center gap-2 group transition ${isOverLimit ? 'bg-red-500/5 border-red-500/30' : 'bg-neutral-950/50 border-neutral-800/80'}`}>
                      <div className="flex-1 grid grid-cols-12 gap-2.5 items-center">
                        <div className="col-span-12 md:col-span-4 flex items-center gap-2 relative">
                          <span className="w-3 text-xs font-bold text-neutral-600 text-right shrink-0">{index + 1}.</span>
                          <div className="relative w-full">
                            <input type="text" placeholder="과목명 입력 또는 검색" value={searchVal}
                              onChange={e => { const v = e.target.value; setSubjectSearch(prev => ({ ...prev, [sub.id]: v })); setActiveSubjectDropdown(sub.id); handleSubjectRowChange(sub.id, 'name', v); }}
                              onFocus={() => { if (getSubjectRowSuggestions(searchVal).length > 0) setActiveSubjectDropdown(sub.id); }}
                              onBlur={() => setTimeout(() => setActiveSubjectDropdown(null), 150)}
                              className={`w-full rounded-md py-2 px-2 text-sm font-medium outline-none transition text-center ${isOverLimit ? 'bg-red-900/20 border border-red-500/50 text-red-300' : 'bg-neutral-900 border border-neutral-700 text-white focus:border-amber-500'}`} />
                            {isDropdownOpen && (
                              <ul className="absolute z-40 left-0 top-full mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg max-h-44 overflow-y-auto shadow-2xl">
                                {suggestions.map(entry => (
                                  <li key={entry.id} onMouseDown={() => handleSelectSubjectRow(sub.id, entry)}
                                    className="px-3 py-2 text-sm text-neutral-100 hover:bg-neutral-700 cursor-pointer border-b border-neutral-700/50 last:border-0 flex justify-between items-center gap-2">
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
                        <div className="col-span-5 md:col-span-4">
                          <input type="date" value={sub.date} onChange={e => handleSubjectRowChange(sub.id, 'date', e.target.value)}
                            style={{ colorScheme: 'dark' }} min={startDate || undefined} max={endDate || undefined}
                            className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
                        </div>
                        <div className="col-span-3 md:col-span-2">
                          <input type="text" placeholder="교시" value={sub.time} onChange={e => handleSubjectRowChange(sub.id, 'time', e.target.value)}
                            className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center" />
                        </div>
                      </div>
                      <button onClick={() => handleClearSubjectRow(sub.id)}
                        className="w-8 h-8 flex items-center justify-center shrink-0 bg-neutral-900 hover:bg-red-500/10 text-neutral-500 hover:text-red-400 border border-neutral-700 hover:border-red-500/30 rounded-md transition"><X size={16} /></button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="w-full xl:w-[300px] shrink-0">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 sticky top-4 space-y-4">
              <h3 className="text-sm font-bold text-neutral-300">발급 요약</h3>
              <div className="text-xs text-neutral-400 space-y-1.5">
                <p>대상: <span className="text-neutral-200 font-medium">{studentInfo.name || '미선택'}</span></p>
                <p>사유: <span className="text-neutral-200 font-medium">{selectedReasonText || '미선택'}</span></p>
                <p>기간: <span className="text-neutral-200 font-medium">{startDate && endDate ? `${startDate} ~ ${endDate}` : '미입력'}</span></p>
                <p>과목: <span className="text-neutral-200 font-medium">{activeSubjectRows.length}개</span></p>
              </div>
              <button onClick={handleDownloadHWP} disabled={isSubmitting}
                className="w-full py-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold transition flex items-center justify-center gap-2">
                <Download size={18} /> {isSubmitting ? '생성 중...' : 'HWPX 생성 및 다운로드'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ 학생명단 탭 ══════════════════════════════════════ */}
      {activeTab === 'students' && (
        <div className="w-full max-w-3xl space-y-4">
          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <h3 className="text-sm font-bold text-neutral-300 flex items-center gap-2"><UserPlus size={15} className="text-amber-500" /> 학생명단 관리</h3>
              <div className="flex items-center gap-2">
                <input ref={studentFileRef} type="file" accept=".xls,.xlsx" className="hidden" onChange={handleStudentFileUpload} />
                <button onClick={() => studentFileRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 px-3 py-2 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 transition">
                  <Upload size={13} /> 엑셀 업로드
                </button>
                <button onClick={handleResetStudents}
                  className="flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition">
                  <RotateCcw size={13} /> 전체 초기화
                </button>
              </div>
            </div>
            <p className="text-[11px] text-neutral-600 mt-2">재학생명단 엑셀(학과/학년/반 헤더 + 순번·학번·이름·성별·전형구분 열)을 그대로 업로드하면 자동으로 읽어 등록합니다.</p>

            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 mt-4">
              <input value={newStudentForm.name} onChange={e => setNewStudentForm(p => ({ ...p, name: e.target.value }))} placeholder="이름 *"
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition" />
              <input value={newStudentForm.student_id} onChange={e => setNewStudentForm(p => ({ ...p, student_id: e.target.value }))} placeholder="학번 *"
                className="w-32 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newStudentForm.grade} onChange={e => setNewStudentForm(p => ({ ...p, grade: e.target.value }))} placeholder="학년"
                className="w-16 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newStudentForm.class_name} onChange={e => setNewStudentForm(p => ({ ...p, class_name: e.target.value }))} placeholder="반"
                className="w-16 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
            </div>
            <button onClick={handleAddStudent} disabled={!newStudentForm.name.trim() || !newStudentForm.student_id.trim()}
              className="mt-2 flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 px-3 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 disabled:opacity-40 transition">
              <Plus size={13} /> 학생 추가
            </button>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
            <div className="p-3 border-b border-neutral-800">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input value={studentListSearch} onChange={e => setStudentListSearch(e.target.value)} placeholder="이름 또는 학번 검색"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pl-9 pr-3 py-2 text-sm outline-none focus:border-amber-500 transition" />
              </div>
            </div>
            {filteredStudents.length === 0 ? (
              <div className="text-center py-14 text-neutral-500 text-sm">등록된 학생이 없습니다.</div>
            ) : (
              <div className="max-h-[520px] overflow-y-auto divide-y divide-neutral-800/60">
                <div className="px-4 py-1.5 grid grid-cols-[60px_60px_1fr_100px_44px] gap-2 text-[10px] font-bold text-neutral-600 uppercase tracking-wide sticky top-0 bg-neutral-900">
                  <span>학년</span><span>반</span><span>이름</span><span>학번</span><span></span>
                </div>
                {filteredStudents.map(s => (
                  <div key={s.id} className="px-4 py-2 grid grid-cols-[60px_60px_1fr_100px_44px] gap-2 items-center hover:bg-neutral-800/20 transition group">
                    <span className="text-xs text-neutral-400">{s.grade || '—'}</span>
                    <span className="text-xs font-bold text-amber-400">{s.class_name || '—'}</span>
                    <span className="text-sm text-neutral-200">{s.name}</span>
                    <span className="text-xs text-neutral-500">{s.student_id}</span>
                    <button onClick={() => handleDeleteStudent(s.id)}
                      className="p-1.5 rounded text-neutral-600 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition justify-self-end"><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ══ 시간표 탭 ══════════════════════════════════════ */}
      {activeTab === 'subjects' && (
        <div className="w-full max-w-4xl space-y-4">
          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <h3 className="text-sm font-bold text-neutral-300 flex items-center gap-2"><Clock size={15} className="text-amber-500" /> 시간표 관리</h3>
              <div className="flex items-center gap-2">
                <input ref={subjectFileRef} type="file" accept=".xls,.xlsx" className="hidden" onChange={handleSubjectFileUpload} />
                <button onClick={() => subjectFileRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 px-3 py-2 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 transition">
                  <Upload size={13} /> 엑셀 업로드
                </button>
                <button onClick={handleResetSubjects}
                  className="flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition">
                  <RotateCcw size={13} /> 전체 초기화
                </button>
              </div>
            </div>
            <p className="text-[11px] text-neutral-600 mt-2">&quot;학과별 전체시간표&quot; 엑셀(학과/학년 헤더 + 요일별 교시표)을 그대로 업로드하면 과목·교수·분반·교시를 자동으로 읽어 등록합니다. 같은 수업의 연속 교시는 자동으로 합쳐집니다(예: 1-4교시).</p>

            <div className="grid grid-cols-[1fr_70px_70px_60px_90px_100px] gap-2 mt-4">
              <input value={newSubjectForm.name} onChange={e => setNewSubjectForm(p => ({ ...p, name: e.target.value }))} placeholder="과목명 *"
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition" />
              <input value={newSubjectForm.grade} onChange={e => setNewSubjectForm(p => ({ ...p, grade: e.target.value }))} placeholder="학년"
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newSubjectForm.day_of_week} onChange={e => setNewSubjectForm(p => ({ ...p, day_of_week: e.target.value }))} placeholder="요일"
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newSubjectForm.class_section} onChange={e => setNewSubjectForm(p => ({ ...p, class_section: e.target.value }))} placeholder="분반"
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newSubjectForm.professor} onChange={e => setNewSubjectForm(p => ({ ...p, professor: e.target.value }))} placeholder="교수명"
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
              <input value={newSubjectForm.class_time} onChange={e => setNewSubjectForm(p => ({ ...p, class_time: e.target.value }))} placeholder="교시"
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-2.5 text-sm text-white outline-none focus:border-amber-500 transition text-center" />
            </div>
            <button onClick={handleAddSubjectRow} disabled={!newSubjectForm.name.trim()}
              className="mt-2 flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 px-3 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 disabled:opacity-40 transition">
              <Plus size={13} /> 수업 추가
            </button>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
            {subjects.length === 0 ? (
              <div className="text-center py-14 text-neutral-500 text-sm">등록된 시간표가 없습니다.</div>
            ) : (
              <div className="max-h-[560px] overflow-y-auto divide-y divide-neutral-800/60">
                <div className="px-4 py-1.5 grid grid-cols-[50px_1fr_80px_90px_120px_44px] gap-2 text-[10px] font-bold text-neutral-600 uppercase tracking-wide sticky top-0 bg-neutral-900">
                  <span>학년</span><span>과목명</span><span>분반</span><span>교수명</span><span>교시</span><span></span>
                </div>
                {subjects.map(s => (
                  <div key={s.id} className="px-4 py-2 grid grid-cols-[50px_1fr_80px_90px_120px_44px] gap-2 items-center hover:bg-neutral-800/20 transition group">
                    <span className="text-xs text-neutral-400">{s.grade || '—'}</span>
                    <span className="text-sm text-neutral-200 truncate">{s.name}</span>
                    <span className="text-xs font-bold text-amber-400">{s.class_section || '—'}</span>
                    <span className="text-xs text-neutral-400">{s.professor || '—'}</span>
                    <span className="text-xs text-neutral-400">{s.class_time || '—'}</span>
                    <button onClick={() => handleDeleteSubjectRow(s.id)}
                      className="p-1.5 rounded text-neutral-600 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition justify-self-end"><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
