"use client";
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import {
  FileText, Download, Info, Search, RotateCcw, X, User, Calendar, CheckCircle2,
  ListFilter, GraduationCap, History, CheckCheck, Clock, ChevronDown, ChevronUp, Trash2
} from 'lucide-react';

const defaultSubjects = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: '', professor: '', date: '', time: '' }));

type ProfessorByClass = Record<string, string>;
interface SubjectEntry { name: string; professor: string | ProfessorByClass; }

const SUBJECT_CATALOG: SubjectEntry[] = [
  { name: '생활영어(Ⅱ)', professor: '민리' },
  { name: '셀프디자인(자기개발성공전략)', professor: { A: '진필훈', B: '황정현' } },
  { name: '드론과영상미디어', professor: '황하민' },
  { name: '사진디자인중급', professor: '강년수' },
  { name: '사진의발상과표현', professor: '이준식' },
  { name: '영상편집기초', professor: '황정현' },
  { name: '중급사진', professor: '이호영' },
  { name: '포토샵중급', professor: '진필훈' },
  { name: '커리어디자인(취창업성공전략)', professor: { A: '이준식', B: '김효식' } },
  { name: '현대사회와 AI활용', professor: '우희정' },
  { name: '광고뮤직비디오제작', professor: '황하민' },
  { name: '복합사진수정', professor: '한상훈' },
  { name: '스튜디오사진조명', professor: '이준식' },
  { name: '야외인물사진촬영', professor: '임종국' },
  { name: 'DI색보정', professor: '윤상식' },
  { name: '고급매체사진', professor: '노연숙' },
  { name: '광고사진촬영', professor: '박성헌' },
  { name: '영상제작', professor: '이걸기' },
  { name: '특수촬영', professor: '김효식' },
  { name: '패션사진촬영', professor: '이은재' },
  { name: '광고사진제작워크숍', professor: '이호영' },
  { name: '사진과 경제', professor: '진필훈' },
  { name: '영상연출 및 제작', professor: '황정현' },
  { name: '영상콘텐츠비평', professor: '황하민' },
  { name: '인물사진제작워크숍', professor: '임종국' },
];

const resolveProfessor = (entry: SubjectEntry, className: string): string => {
  if (typeof entry.professor === 'string') return entry.professor;
  return (entry.professor as ProfessorByClass)[className] || Object.values(entry.professor as ProfessorByClass)[0] || '';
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

export default function AdminAbsenceGenerator() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [activeTab, setActiveTab] = useState<'issue' | 'history'>('issue');

  // ── 발급 탭 상태 ──────────────────────────────────
  const [studentInfo, setStudentInfo] = useState({
    department: '사진영상콘텐츠과', grade: '', className: '', studentId: '', name: ''
  });
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [reason, setReason] = useState<string>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [subjects, setSubjects] = useState(defaultSubjects);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState<Record<number, string>>({});
  const [activeSubjectDropdown, setActiveSubjectDropdown] = useState<number | null>(null);
  const [studentHistory, setStudentHistory] = useState<any[]>([]);

  // ── 이력 탭 상태 ──────────────────────────────────
  const [allRecords, setAllRecords] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [historyGrade, setHistoryGrade] = useState('');
  const [historyClass, setHistoryClass] = useState('');
  const [historySubmitted, setHistorySubmitted] = useState('');

  // ── 공통 ──────────────────────────────────────────
  const [customAlert, setCustomAlert] = useState<{ show: boolean; message: React.ReactNode | string }>({ show: false, message: '' });
  const showAlert = (message: React.ReactNode | string) => setCustomAlert({ show: true, message });

  const activeSubjects = subjects.filter(s => s.name.trim() || s.professor.trim() || s.date || s.time);
  const selectedReasonText = REASONS.find(r => r.id === reason)?.text || '';

  // ── 학생 검색 ─────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(async () => {
      const q = searchUserQuery.trim();
      if (q.length < 2) { setSearchResults([]); return; }
      const { data } = await supabase.from('users').select('name, student_id, grade, class_name')
        .or(`name.ilike.%${q}%,student_id.ilike.%${q}%`);
      if (data) setSearchResults(data);
    }, 300);
    return () => clearTimeout(t);
  }, [searchUserQuery]);

  // ── 학생 선택 시 이력 로드 ────────────────────────
  const fetchStudentHistory = useCallback(async (sid: string) => {
    if (!sid) { setStudentHistory([]); return; }
    const { data } = await supabase.from('absence_records')
      .select('*').eq('student_id', sid).order('issued_at', { ascending: false });
    setStudentHistory(data || []);
  }, []);

  const handleSelectStudent = (user: any) => {
    setStudentInfo(prev => ({
      ...prev,
      grade: user.grade ? String(user.grade) : '',
      className: user.class_name || '',
      studentId: user.student_id || '',
      name: user.name || ''
    }));
    setSearchUserQuery('');
    setSearchResults([]);
    fetchStudentHistory(user.student_id);
  };

  const handleClearStudentInfo = () => {
    setStudentInfo({ department: '사진영상콘텐츠과', grade: '', className: '', studentId: '', name: '' });
    setSearchUserQuery('');
    setSearchResults([]);
    setStudentHistory([]);
  };

  // ── 과목 조작 ─────────────────────────────────────
  const handleSubjectChange = (id: number, field: string, value: string) => {
    if (field === 'name') {
      const match = SUBJECT_CATALOG.find(s => s.name === value);
      if (match) {
        const prof = resolveProfessor(match, studentInfo.className);
        setSubjects(subjects.map(s => s.id === id ? { ...s, name: value, professor: prof } : s));
        setSubjectSearch(prev => ({ ...prev, [id]: value }));
        return;
      }
      setSubjects(subjects.map(s => s.id === id ? { ...s, name: value } : s));
      return;
    }
    setSubjects(subjects.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const handleClearSubject = (id: number) => {
    setSubjects(subjects.map(s => s.id === id ? { ...s, name: '', professor: '', date: '', time: '' } : s));
    setSubjectSearch(prev => ({ ...prev, [id]: '' }));
    setActiveSubjectDropdown(null);
  };

  const getSubjectSuggestions = (query: string) => {
    if (!query.trim()) return [];
    const q = query.trim().toLowerCase();
    return SUBJECT_CATALOG.filter(s => s.name.toLowerCase().includes(q));
  };

  const handleSelectSubject = (id: number, entry: SubjectEntry) => {
    const prof = resolveProfessor(entry, studentInfo.className);
    setSubjects(subjects.map(s => s.id === id ? { ...s, name: entry.name, professor: prof } : s));
    setSubjectSearch(prev => ({ ...prev, [id]: entry.name }));
    setActiveSubjectDropdown(null);
  };

  // 과목별 발급 횟수 (현재 학생 기준)
  const getSubjectCount = (subjectName: string) => {
    if (!subjectName.trim() || !studentHistory.length) return 0;
    return studentHistory.reduce((acc, rec) => {
      const subs = Array.isArray(rec.subjects) ? rec.subjects : [];
      return acc + subs.filter((s: any) => s.name === subjectName).length;
    }, 0);
  };

  // 사유별 발급 횟수 (현재 학생 기준)
  const getReasonCount = (reasonId: string) => {
    if (!reasonId || !studentHistory.length) return 0;
    return studentHistory.filter(r => r.reason_id === reasonId).length;
  };

  // ── HWPX 생성 + DB 저장 ───────────────────────────
  const handleDownloadHWP = async () => {
    if (!studentInfo.name || !studentInfo.studentId || !studentInfo.grade || !studentInfo.className)
      return showAlert('학생 검색을 통해 대상자를 먼저 선택해주세요.');
    if (!reason) return showAlert('결석 사유를 선택해주세요.');
    if (!startDate || !endDate) return showAlert('결석 기간을 입력해주세요.');
    if (activeSubjects.length === 0) return showAlert('최소 1개의 결석 과목 정보를 입력해주세요.');

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/generate-hwpx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentInfo, reason, startDate, endDate, subjects })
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
      const dp = `${today.getFullYear()}${String(today.getMonth()+1).padStart(2,'0')}${String(today.getDate()).padStart(2,'0')}`;
      a.download = `${dp}_출석인정허가원_${studentInfo.name}(${studentInfo.studentId}).hwpx`;
      document.body.appendChild(a); a.click();
      window.URL.revokeObjectURL(url); document.body.removeChild(a);

      // DB 저장
      await supabase.from('absence_records').insert({
        student_id: studentInfo.studentId,
        student_name: studentInfo.name,
        grade: studentInfo.grade,
        class_name: studentInfo.className,
        reason_id: reason,
        reason_text: selectedReasonText,
        start_date: startDate,
        end_date: endDate,
        subjects: activeSubjects.map(s => ({ name: s.name, professor: s.professor, date: s.date, time: s.time }))
      });

      await fetchStudentHistory(studentInfo.studentId);
      showAlert('✅ 출석인정허가원 생성이 완료되었습니다!\n이력에 저장되었습니다.');
    } catch (error: any) {
      showAlert(`❌ 오류 발생: ${error.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── 이력 탭 ───────────────────────────────────────
  const fetchAllRecords = useCallback(async () => {
    setHistoryLoading(true);
    const { data } = await supabase.from('absence_records')
      .select('*').order('issued_at', { ascending: false });
    setAllRecords(data || []);
    setHistoryLoading(false);
  }, []);

  useEffect(() => {
    if (activeTab === 'history') fetchAllRecords();
  }, [activeTab, fetchAllRecords]);

  const handleToggleSubmitted = async (rec: any) => {
    const newVal = !rec.submitted;
    const newAt = newVal ? new Date().toISOString() : null;
    await supabase.from('absence_records').update({ submitted: newVal, submitted_at: newAt }).eq('id', rec.id);
    const updater = (r: any) => r.id === rec.id ? { ...r, submitted: newVal, submitted_at: newAt } : r;
    setAllRecords(prev => prev.map(updater));
    setStudentHistory(prev => prev.map(updater));
  };

  const handleDeleteRecord = async (id: number) => {
    await supabase.from('absence_records').delete().eq('id', id);
    setAllRecords(prev => prev.filter(r => r.id !== id));
    setStudentHistory(prev => prev.filter(r => r.id !== id));
  };

  const filteredRecords = allRecords.filter(r => {
    if (historySearch.trim()) {
      const q = historySearch.toLowerCase();
      if (!r.student_name?.toLowerCase().includes(q) && !r.student_id?.toLowerCase().includes(q)) return false;
    }
    if (historyGrade && r.grade !== historyGrade) return false;
    if (historyClass && r.class_name !== historyClass) return false;
    if (historySubmitted === 'submitted' && !r.submitted) return false;
    if (historySubmitted === 'not_submitted' && r.submitted) return false;
    return true;
  });

  const getDisplayGrade = (g: string) => (!g ? '' : /^\d+$/.test(g.trim()) ? `${g}학년` : g);

  const fmtDate = (iso: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  };

  if (isAuthLoading) return null;

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans selection:bg-amber-500/30">

      {customAlert.show && (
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
      )}

      {/* 헤더 */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-500" /> 출석인정허가원
          </h2>
          <p className="text-sm text-neutral-400 mt-1.5">학생별 발급 이력 관리 및 HWPX 서류 생성</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")}
            className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 transition shrink-0">로그아웃</button>
        </div>
      </header>

      {/* 탭 메뉴 */}
      <div className="flex gap-1 mb-6 bg-neutral-900 border border-neutral-800 p-1 rounded-xl w-fit">
        <button onClick={() => setActiveTab('issue')}
          className={`px-5 py-2 rounded-lg text-sm font-bold transition flex items-center gap-2 ${activeTab === 'issue' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <Download size={15} /> 발급
        </button>
        <button onClick={() => setActiveTab('history')}
          className={`px-5 py-2 rounded-lg text-sm font-bold transition flex items-center gap-2 ${activeTab === 'history' ? 'bg-amber-500 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <History size={15} /> 이력
        </button>
      </div>

      {/* ══ 발급 탭 ══════════════════════════════════════════ */}
      {activeTab === 'issue' && (
        <div className="w-full max-w-7xl flex flex-col xl:flex-row gap-6 lg:gap-8">
          <div className="flex-1 space-y-6">

            {/* 1. 학생 정보 */}
            <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-sm relative z-20">
              <div className="flex justify-between items-center mb-5">
                <h2 className="text-base font-bold text-neutral-100 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-sm font-bold border border-blue-500/30 shrink-0">1</span>
                  대상 학생 정보 입력
                </h2>
                <button onClick={handleClearStudentInfo} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
                  <RotateCcw size={14} /> 정보 초기화
                </button>
              </div>

              <div className="relative mb-6 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
                <label className="text-xs text-neutral-400 font-bold block mb-2">학생 검색 (이름 또는 학번)</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input type="text" value={searchUserQuery} onChange={e => setSearchUserQuery(e.target.value)}
                    placeholder="검색하여 선택 시 아래 내용이 자동으로 채워집니다."
                    className="w-full bg-neutral-900 border border-neutral-700 text-base text-neutral-200 rounded-lg pl-9 pr-4 py-3 outline-none focus:border-amber-500 transition placeholder:text-neutral-600 font-medium" />
                </div>
                {searchResults.length > 0 && (
                  <ul className="absolute z-30 w-full left-0 mt-2 bg-neutral-800 border border-neutral-700 rounded-xl max-h-48 overflow-y-auto custom-scrollbar shadow-2xl">
                    {searchResults.map(user => (
                      <li key={user.student_id} onClick={() => handleSelectStudent(user)}
                        className="px-4 py-3 border-b border-neutral-700/50 hover:bg-neutral-700 cursor-pointer flex justify-between items-center group transition">
                        <span className="font-bold text-neutral-100 text-sm">
                          {user.class_name ? `[${user.grade}학년/${user.class_name}반] ` : ''}{user.name} <span className="text-neutral-400 font-medium">({user.student_id})</span>
                        </span>
                        <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-md border border-blue-500/20 group-hover:bg-blue-600 group-hover:text-white transition">선택</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-col md:flex-row gap-4 relative z-10 w-full">
                <div className="flex-1 min-w-[120px]">
                  <label className="text-xs text-neutral-400 font-bold block mb-1.5 text-center">소속</label>
                  <input type="text" value={studentInfo.department} onChange={e => setStudentInfo({ ...studentInfo, department: e.target.value })}
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-2.5 text-base text-white font-medium outline-none focus:border-amber-500 transition text-center" />
                </div>
                <div className="w-full md:w-20 shrink-0">
                  <label className="text-xs text-neutral-500 font-bold block mb-1.5 text-center">학년</label>
                  <input readOnly value={getDisplayGrade(studentInfo.grade)} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-base text-neutral-300 font-medium outline-none cursor-not-allowed text-center" />
                </div>
                <div className="w-full md:w-20 shrink-0">
                  <label className="text-xs text-neutral-500 font-bold block mb-1.5 text-center">반</label>
                  <input readOnly value={studentInfo.className ? `${studentInfo.className}반` : ''} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-base text-neutral-300 font-medium outline-none cursor-not-allowed text-center" />
                </div>
                <div className="flex-[1.5] min-w-[110px]">
                  <label className="text-xs text-neutral-500 font-bold block mb-1.5 text-center">학번</label>
                  <input readOnly value={studentInfo.studentId} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-base text-neutral-300 font-medium outline-none cursor-not-allowed text-center" />
                </div>
                <div className="flex-1 min-w-[80px]">
                  <label className="text-xs text-neutral-500 font-bold block mb-1.5 text-center">성명</label>
                  <input readOnly value={studentInfo.name} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-base text-neutral-300 font-bold outline-none cursor-not-allowed text-center" />
                </div>
              </div>
            </section>

            {/* 2. 결석 사유 */}
            <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-sm relative z-10">
              <h2 className="text-base font-bold text-white mb-5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-sm font-bold border border-blue-500/30 shrink-0">2</span>
                결석 사유 선택
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 auto-rows-fr">
                {REASONS.map(r => {
                  const isSelected = reason === r.id;
                  return (
                    <label key={r.id} className={`relative flex items-center gap-3 py-3 px-4 rounded-xl border min-h-[54px] cursor-pointer transition-all duration-200 ${isSelected ? 'bg-amber-500/10 border-amber-500 shadow-sm' : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600'}`}>
                      <input type="radio" name="reason" value={r.id} checked={isSelected} onChange={e => setReason(e.target.value)} className="w-4 h-4 accent-amber-500 shrink-0" />
                      <span className={`text-[13.5px] font-bold tracking-tight flex-1 ${isSelected ? 'text-amber-400' : 'text-neutral-200'}`}>
                        {r.id}. {r.text}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>

            {/* 3. 기간 + 과목 */}
            <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-sm relative z-10 mb-8 xl:mb-0">
              <h2 className="text-base font-bold text-white mb-5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-sm font-bold border border-blue-500/30 shrink-0">3</span>
                결석 기간 및 과목 입력
              </h2>

              <div className="mb-6 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
                <div className="flex justify-between items-end mb-2.5">
                  <label className="block text-xs font-bold text-neutral-400 ml-1">결석 기간</label>
                  <button onClick={() => { setStartDate(''); setEndDate(''); }} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
                    <RotateCcw size={14} /> 기간 초기화
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); if (!endDate || endDate < e.target.value) setEndDate(e.target.value); }}
                    style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg p-3 text-base text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer text-center"/>
                  <span className="text-neutral-500 font-bold">~</span>
                  <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                    style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg p-3 text-base text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer text-center"/>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-end mb-2.5">
                  <label className="block text-xs font-bold text-neutral-400 ml-1">결석 과목 정보 (최대 7개)</label>
                  <button onClick={() => { setSubjects(defaultSubjects); setSubjectSearch({}); }} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
                    <RotateCcw size={14} /> 표 전체 초기화
                  </button>
                </div>

                <div className="space-y-2">
                  {subjects.map((sub, index) => {
                    const searchVal = subjectSearch[sub.id] ?? sub.name;
                    const suggestions = getSubjectSuggestions(searchVal);
                    const isDropdownOpen = activeSubjectDropdown === sub.id && suggestions.length > 0;
                    return (
                      <div key={sub.id} className="bg-neutral-950/50 hover:bg-neutral-950 border border-neutral-800/80 rounded-lg py-2 px-3 flex items-center gap-2 group transition">
                        <div className="flex-1 grid grid-cols-12 gap-2.5 items-center">

                          <div className="col-span-12 md:col-span-4 flex items-center gap-2 relative">
                            <span className="w-3 text-xs font-bold text-neutral-600 text-right shrink-0">{index + 1}.</span>
                            <div className="relative w-full">
                              <input
                                type="text"
                                placeholder="과목명 입력 또는 검색"
                                value={searchVal}
                                onChange={e => {
                                  const v = e.target.value;
                                  setSubjectSearch(prev => ({ ...prev, [sub.id]: v }));
                                  setActiveSubjectDropdown(sub.id);
                                  handleSubjectChange(sub.id, 'name', v);
                                }}
                                onFocus={() => { if (getSubjectSuggestions(searchVal).length > 0) setActiveSubjectDropdown(sub.id); }}
                                onBlur={() => setTimeout(() => setActiveSubjectDropdown(null), 150)}
                                className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center"
                              />
                              {isDropdownOpen && (
                                <ul className="absolute z-40 left-0 top-full mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg max-h-44 overflow-y-auto shadow-2xl">
                                  {suggestions.map(entry => (
                                    <li key={entry.name} onMouseDown={() => handleSelectSubject(sub.id, entry)}
                                      className="px-3 py-2 text-sm text-neutral-100 hover:bg-neutral-700 cursor-pointer border-b border-neutral-700/50 last:border-0 flex justify-between items-center gap-2">
                                      <span className="font-medium truncate">{entry.name}</span>
                                      <span className="text-xs text-neutral-400 shrink-0">{resolveProfessor(entry, studentInfo.className)}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>

                          <div className="col-span-4 md:col-span-2">
                            <input type="text" placeholder="교수명" value={sub.professor} onChange={e => handleSubjectChange(sub.id, 'professor', e.target.value)}
                              className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center"/>
                          </div>

                          <div className="col-span-5 md:col-span-4">
                            <input type="date" value={sub.date} onChange={e => handleSubjectChange(sub.id, 'date', e.target.value)}
                              style={{ colorScheme: 'dark' }} min={startDate || undefined} max={endDate || undefined}
                              className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer text-center"/>
                          </div>

                          <div className="col-span-3 md:col-span-2">
                            <input type="text" placeholder="교시" value={sub.time} onChange={e => handleSubjectChange(sub.id, 'time', e.target.value)}
                              className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition text-center"/>
                          </div>
                        </div>

                        <button onClick={() => handleClearSubject(sub.id)}
                          className="w-8 h-8 flex items-center justify-center shrink-0 bg-neutral-900 hover:bg-red-500/10 text-neutral-500 hover:text-red-400 border border-neutral-700 hover:border-red-500/30 rounded-md transition" title="이 줄 초기화">
                          <X size={16} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* 우측 요약 패널 */}
          <div className="w-full xl:w-[320px] shrink-0">
            <div className="sticky top-8 bg-neutral-900 border border-neutral-800 p-5 rounded-2xl shadow-sm flex flex-col gap-5">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-1.5 mb-1.5">
                  <ListFilter size={18} className="text-amber-500" /> 발급 신청 정보 요약
                </h3>
                <p className="text-xs text-neutral-400">작성 중인 서류 명세가 실시간으로 반영됩니다.</p>
              </div>

              <div className="divide-y divide-neutral-800 border-y border-neutral-800 text-sm py-1">
                <div className="py-3.5 flex flex-col gap-1.5">
                  <span className="text-neutral-500 font-bold flex items-center gap-1.5"><User size={14}/> 대상 학생</span>
                  <span className="text-neutral-200 font-semibold pl-5">
                    {studentInfo.name ? (
                      <>{studentInfo.name} <span className="text-neutral-400">({studentInfo.studentId})</span><br/>
                      <span className="text-xs text-neutral-500 font-normal mt-1 block">
                        {studentInfo.department} · {getDisplayGrade(studentInfo.grade)} {studentInfo.className ? `${studentInfo.className}반` : ''}
                      </span></>
                    ) : <span className="text-neutral-600 font-normal italic">선택된 학생 없음</span>}
                  </span>
                </div>

                <div className="py-3.5 flex flex-col gap-1.5">
                  <span className="text-neutral-500 font-bold flex items-center gap-1.5"><FileText size={14}/> 결석 사유</span>
                  <span className="text-neutral-200 font-semibold pl-5 break-keep leading-relaxed">
                    {selectedReasonText ? `${reason}번. ${selectedReasonText}` : <span className="text-neutral-600 font-normal italic">사유 미선택</span>}
                  </span>
                </div>

                <div className="py-3.5 flex flex-col gap-1.5">
                  <span className="text-neutral-500 font-bold flex items-center gap-1.5"><Calendar size={14}/> 결석 기간</span>
                  <span className="text-neutral-200 font-semibold pl-5">
                    {startDate && endDate ? `${startDate} ~ ${endDate}` : <span className="text-neutral-600 font-normal italic">기간 미입력</span>}
                  </span>
                </div>

                <div className="py-3.5 flex flex-col gap-2">
                  <span className="text-neutral-500 font-bold flex items-center gap-1.5"><CheckCircle2 size={14}/> 작성된 과목 목록</span>
                  <div className="pl-5 space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                    {activeSubjects.length > 0 ? (
                      activeSubjects.map((s, idx) => (
                        <div key={idx} className="text-neutral-300 font-medium truncate flex justify-between pr-1 text-[13px]">
                          <span>• {s.name}</span>
                          <span className="text-neutral-500 text-xs">{s.professor}교수</span>
                        </div>
                      ))
                    ) : <span className="text-neutral-600 font-normal italic block">입력된 과목 없음</span>}
                  </div>
                </div>

              </div>

              <button onClick={handleDownloadHWP} disabled={isSubmitting}
                className="w-full py-4 bg-amber-600 hover:bg-amber-500 text-white font-extrabold rounded-xl transition shadow-[0_0_20px_rgba(217,119,6,0.2)] disabled:opacity-50 flex flex-col items-center justify-center gap-1.5 mt-2">
                {isSubmitting ? <span className="text-base">문서 생성 중...</span> : (
                  <><Download size={22} /><span className="text-base">HWPX 파일 생성 및 다운로드</span></>
                )}
              </button>

              {/* 발급 이력 요약 (학생 선택 시 표시) */}
              {studentInfo.studentId && studentHistory.length > 0 && (
                <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4">
                  <p className="text-xs font-bold text-neutral-400 mb-3 flex items-center gap-1.5">
                    <History size={12}/> 이 학생 발급 이력
                  </p>
                  <div className="space-y-1.5">
                    {studentHistory.map((rec) => {
                      const subs: any[] = Array.isArray(rec.subjects) ? rec.subjects : [];
                      const subNames = subs.map((s: any) => s.name).filter(Boolean).join(', ');
                      return (
                        <div key={rec.id} className="flex items-center gap-2 text-xs py-1.5 border-b border-neutral-800/50 last:border-0">
                          <span className="text-neutral-400 font-bold shrink-0">사유 {rec.reason_id}번</span>
                          <span className="text-neutral-600">·</span>
                          <span className="text-neutral-500 truncate flex-1">{subNames || '-'}</span>
                          <span className="text-neutral-600 shrink-0">· {subs.length}과목</span>
                          <button onClick={() => handleToggleSubmitted(rec)}
                            className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold border transition ${rec.submitted
                              ? 'bg-green-500/10 text-green-400 border-green-500/30 hover:bg-green-500/20'
                              : 'bg-neutral-800 text-neutral-500 border-neutral-700 hover:border-amber-500/40 hover:text-amber-400'}`}>
                            {rec.submitted ? '제출' : '미제출'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══ 이력 탭 ══════════════════════════════════════════ */}
      {activeTab === 'history' && (
        <div className="w-full max-w-5xl">

          {/* 검색 + 통계 + 필터 */}
          <div className="flex flex-col gap-3 mb-6">
            <div className="flex flex-col sm:flex-row gap-3 items-stretch">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input type="text" value={historySearch} onChange={e => setHistorySearch(e.target.value)}
                  placeholder="이름 또는 학번으로 검색..."
                  className="w-full h-full bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-4 py-3 text-sm text-white outline-none focus:border-amber-500 transition" />
              </div>
              <div className="flex gap-2 shrink-0">
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-2.5 text-center flex-1 sm:flex-none">
                  <div className="text-[10px] text-neutral-500 font-bold uppercase tracking-wide">전체</div>
                  <div className="text-lg font-extrabold text-white leading-tight">{allRecords.length}</div>
                </div>
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-2.5 text-center flex-1 sm:flex-none">
                  <div className="text-[10px] text-neutral-500 font-bold uppercase tracking-wide">제출</div>
                  <div className="text-lg font-extrabold text-green-400 leading-tight">{allRecords.filter(r => r.submitted).length}</div>
                </div>
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-2.5 text-center flex-1 sm:flex-none">
                  <div className="text-[10px] text-neutral-500 font-bold uppercase tracking-wide">미제출</div>
                  <div className="text-lg font-extrabold text-amber-400 leading-tight">{allRecords.filter(r => !r.submitted).length}</div>
                </div>
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <select value={historyGrade} onChange={e => setHistoryGrade(e.target.value)}
                className="bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-amber-500 cursor-pointer">
                <option value="">학년 전체</option>
                {['1','2','3','4'].map(g => <option key={g} value={g}>{g}학년</option>)}
              </select>
              <select value={historyClass} onChange={e => setHistoryClass(e.target.value)}
                className="bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-amber-500 cursor-pointer">
                <option value="">반 전체</option>
                {['A','B','Y'].map(c => <option key={c} value={c}>{c}반</option>)}
              </select>
              <select value={historySubmitted} onChange={e => setHistorySubmitted(e.target.value)}
                className="bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-amber-500 cursor-pointer">
                <option value="">제출여부 전체</option>
                <option value="submitted">제출</option>
                <option value="not_submitted">미제출</option>
              </select>
              {(historyGrade || historyClass || historySubmitted) && (
                <button onClick={() => { setHistoryGrade(''); setHistoryClass(''); setHistorySubmitted(''); }}
                  className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-300 px-2 py-1 transition">
                  <RotateCcw size={11}/> 필터 초기화
                </button>
              )}
            </div>
          </div>

          {historyLoading ? (
            <div className="text-center py-20 text-neutral-500">불러오는 중...</div>
          ) : filteredRecords.length === 0 ? (
            <div className="text-center py-20 text-neutral-500 border border-dashed border-neutral-800 rounded-2xl">
              {historySearch ? '검색 결과가 없습니다.' : '발급 이력이 없습니다.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map(rec => {
                const isExpanded = expandedId === rec.id;
                const subs: any[] = Array.isArray(rec.subjects) ? rec.subjects : [];
                return (
                  <div key={rec.id} className={`bg-neutral-900 border rounded-2xl overflow-hidden transition ${rec.submitted ? 'border-green-500/20' : 'border-neutral-800'}`}>
                    {/* 카드 상단 */}
                    <div className="p-4 flex items-center gap-4 cursor-pointer" onClick={() => setExpandedId(isExpanded ? null : rec.id)}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white">{rec.student_name}</span>
                          <span className="text-xs text-neutral-500">({rec.student_id})</span>
                          {rec.grade && <span className="text-xs text-neutral-500">{rec.grade}학년 {rec.class_name}반</span>}
                        </div>
                        <div className="text-xs text-neutral-500 mt-1 flex items-center gap-2 flex-wrap">
                          <span className="text-neutral-400 font-medium">사유 {rec.reason_id}번</span>
                          <span>·</span>
                          <span>{rec.start_date} ~ {rec.end_date}</span>
                          <span>·</span>
                          <span>{subs.length}과목</span>
                          <span>·</span>
                          <span className="flex items-center gap-1"><Clock size={10}/>{fmtDate(rec.issued_at)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button onClick={e => { e.stopPropagation(); handleToggleSubmitted(rec); }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 border ${rec.submitted
                            ? 'bg-green-500/10 text-green-400 border-green-500/30 hover:bg-green-500/20'
                            : 'bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-amber-500/40 hover:text-amber-400'}`}>
                          <CheckCheck size={13}/>
                          {rec.submitted ? '제출' : '미제출'}
                        </button>
                        <button onClick={e => { e.stopPropagation(); if (confirm('이 이력을 삭제하시겠습니까?')) handleDeleteRecord(rec.id); }}
                          className="p-1.5 rounded-lg text-neutral-600 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition" title="삭제">
                          <Trash2 size={13}/>
                        </button>
                        {isExpanded ? <ChevronUp size={16} className="text-neutral-500"/> : <ChevronDown size={16} className="text-neutral-500"/>}
                      </div>
                    </div>

                    {/* 펼침 상세 */}
                    {isExpanded && (
                      <div className="border-t border-neutral-800 p-4 bg-neutral-950/50">
                        <p className="text-xs font-bold text-neutral-500 mb-3">결석 사유: <span className="text-neutral-300">{rec.reason_text}</span></p>
                        <div className="space-y-2">
                          {subs.map((s: any, i: number) => (
                            <div key={i} className="flex items-center gap-3 text-sm py-2 border-b border-neutral-800/50 last:border-0">
                              <span className="text-xs text-neutral-600 font-bold w-4 shrink-0">{i+1}</span>
                              <span className="font-medium text-neutral-200 flex-1">{s.name}</span>
                              <span className="text-neutral-400 text-xs">{s.professor} 교수</span>
                              <span className="text-neutral-500 text-xs">{s.date}</span>
                              <span className="text-neutral-500 text-xs">{s.time}</span>
                            </div>
                          ))}
                        </div>
                        {rec.submitted && rec.submitted_at && (
                          <p className="text-xs text-green-400 mt-3 flex items-center gap-1.5">
                            <CheckCheck size={12}/> 제출 확인: {fmtDate(rec.submitted_at)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
