"use client";
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import ResetPushNotificationButton from '@/components/ResetPushNotificationButton';
import { supabase } from '@/lib/supabase';
import { useAdminAuth, useLogout } from '@/lib/hooks';
import { getRoleBadge } from '@/lib/utils';
import {
  FileText, Download, Info, Search, RotateCcw, X, User, Calendar, CheckCircle2,
  ListFilter, GraduationCap, History, CheckCheck, Clock, ChevronDown, ChevronUp,
  Trash2, AlertTriangle, Plus, Pencil, BookOpen
} from 'lucide-react';

const defaultSubjects = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: '', professor: '', date: '', time: '' }));

interface DBSubject { id: number; name: string; professor: string; class_section: string; class_time: string; sort_order: number; }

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

export default function AdminAbsenceGenerator() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [activeTab, setActiveTab] = useState<'issue' | 'history' | 'subjects'>('issue');

  // ── 수업 카탈로그 ──────────────────────────────────
  const [subjectCatalog, setSubjectCatalog] = useState<DBSubject[]>([]);
  const [newSubjectForm, setNewSubjectForm] = useState({ name: '', class_section: '', professor: '', class_time: '' });
  const [editingSubjectId, setEditingSubjectId] = useState<number | null>(null);
  const [editSubjectForm, setEditSubjectForm] = useState({ name: '', class_section: '', professor: '', class_time: '' });
  const [addingSectionTo, setAddingSectionTo] = useState<string | null>(null);
  const [newSectionForm, setNewSectionForm] = useState({ class_section: '', professor: '', class_time: '' });
  const [editingGroupName, setEditingGroupName] = useState<string | null>(null);
  const [groupRenameValue, setGroupRenameValue] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const toggleGroup = (name: string) => setExpandedGroups(prev => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });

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

  // ── 수업 카탈로그 로드 ────────────────────────────
  const fetchSubjectCatalog = useCallback(async () => {
    const { data } = await supabase.from('absence_subjects').select('*').order('sort_order').order('name');
    if (data) setSubjectCatalog(data);
  }, []);

  useEffect(() => { fetchSubjectCatalog(); }, [fetchSubjectCatalog]);

  const handleAddSubject = async () => {
    if (!newSubjectForm.name.trim()) return;
    const maxOrder = subjectCatalog.length > 0 ? Math.max(...subjectCatalog.map(s => s.sort_order)) + 1 : 1;
    const { data } = await supabase.from('absence_subjects')
      .insert({ name: newSubjectForm.name.trim(), class_section: newSubjectForm.class_section.trim(), professor: newSubjectForm.professor.trim(), class_time: newSubjectForm.class_time.trim(), sort_order: maxOrder })
      .select().single();
    if (data) { setSubjectCatalog(prev => [...prev, data]); setNewSubjectForm({ name: '', class_section: '', professor: '', class_time: '' }); }
  };

  const handleAddSection = async (subjectName: string) => {
    const maxOrder = subjectCatalog.length > 0 ? Math.max(...subjectCatalog.map(s => s.sort_order)) + 1 : 1;
    const { data } = await supabase.from('absence_subjects')
      .insert({ name: subjectName, class_section: newSectionForm.class_section.trim(), professor: newSectionForm.professor.trim(), class_time: newSectionForm.class_time.trim(), sort_order: maxOrder })
      .select().single();
    if (data) { setSubjectCatalog(prev => [...prev, data]); setAddingSectionTo(null); setNewSectionForm({ class_section: '', professor: '', class_time: '' }); }
  };

  const handleUpdateSubject = async (id: number) => {
    if (!editSubjectForm.name.trim()) return;
    await supabase.from('absence_subjects').update({ name: editSubjectForm.name.trim(), class_section: editSubjectForm.class_section.trim(), professor: editSubjectForm.professor.trim(), class_time: editSubjectForm.class_time.trim() }).eq('id', id);
    setSubjectCatalog(prev => prev.map(s => s.id === id ? { ...s, name: editSubjectForm.name.trim(), class_section: editSubjectForm.class_section.trim(), professor: editSubjectForm.professor.trim(), class_time: editSubjectForm.class_time.trim() } : s));
    setEditingSubjectId(null);
  };

  const handleDeleteSubjectDB = async (id: number) => {
    if (!confirm('이 과목을 삭제하시겠습니까?')) return;
    await supabase.from('absence_subjects').delete().eq('id', id);
    setSubjectCatalog(prev => prev.filter(s => s.id !== id));
  };

  const handleRenameSubjectGroup = async (oldName: string) => {
    const newName = groupRenameValue.trim();
    if (!newName || newName === oldName) { setEditingGroupName(null); return; }
    await supabase.from('absence_subjects').update({ name: newName }).eq('name', oldName);
    setSubjectCatalog(prev => prev.map(s => s.name === oldName ? { ...s, name: newName } : s));
    setEditingGroupName(null);
  };

  const handleDeleteSubjectGroup = async (subjectName: string) => {
    if (!confirm(`"${subjectName}" 수업을 분반 전체 삭제하시겠습니까?`)) return;
    await supabase.from('absence_subjects').delete().eq('name', subjectName);
    setSubjectCatalog(prev => prev.filter(s => s.name !== subjectName));
  };

  // ── CSV 내보내기 ──────────────────────────────────
  const handleExportCSV = () => {
    const rows = [
      ['발급일시', '이름', '학번', '학년', '반', '사유', '결석시작', '결석종료', '과목목록', '제출여부', '제출일시'],
      ...allRecords.map(r => {
        const subs = Array.isArray(r.subjects) ? r.subjects : [];
        return [
          fmtDate(r.issued_at), r.student_name, r.student_id, r.grade ? `${r.grade}학년` : '', r.class_name ? `${r.class_name}반` : '',
          REASON_LABELS[r.reason_id] || `사유${r.reason_id}`,
          r.start_date, r.end_date,
          subs.map((s: any) => s.name).join(' / '),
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
    a.download = `출석인정허가원_이력_${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}.csv`;
    document.body.appendChild(a); a.click();
    URL.revokeObjectURL(url); document.body.removeChild(a);
  };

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
      const match = subjectCatalog.find(s => s.name === value);
      if (match) {
        setSubjects(subjects.map(s => s.id === id ? { ...s, name: value, professor: match.professor, time: match.class_time } : s));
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

  const getSubjectSuggestions = (query: string): DBSubject[] => {
    if (!query.trim()) return [];
    const q = query.trim().toLowerCase();
    return subjectCatalog.filter(s => s.name.toLowerCase().includes(q));
  };

  const handleSelectSubject = (id: number, entry: DBSubject) => {
    const autoDate = startDate && endDate && startDate === endDate ? startDate : undefined;
    setSubjects(subjects.map(s => s.id === id ? { ...s, name: entry.name, professor: entry.professor, time: entry.class_time, ...(autoDate ? { date: autoDate } : {}) } : s));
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
    <div className="p-4 md:p-8 bg-neutral-950 min-h-dvh text-white font-sans selection:bg-indigo-400/30">

      {customAlert.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-indigo-400/20 border border-indigo-400/50 rounded-full flex items-center justify-center mb-4 text-indigo-400">
              <Info className="w-6 h-6" />
            </div>
            <div className="text-base text-neutral-200 mb-6 leading-relaxed break-keep font-medium whitespace-pre-line">
              {customAlert.message}
            </div>
            <button onClick={() => setCustomAlert({ show: false, message: '' })}
              className="w-full py-3.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition">
              확인
            </button>
          </div>
        </div>
      )}

      {/* 헤더 */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <FileText className="w-6 h-6 text-indigo-400" /> 출석인정허가원
          </h2>
          <p className="text-sm text-neutral-400 mt-1.5">학생별 발급 이력 관리 및 HWPX 서류 생성</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <ResetPushNotificationButton />
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")}
            className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>

      {/* 탭 메뉴 */}
      <div className="flex gap-1 mb-6 bg-neutral-900 border border-neutral-800 p-1 rounded-lg w-fit">
        <button onClick={() => setActiveTab('issue')}
          className={`px-5 py-2 rounded-md text-sm font-bold transition flex items-center gap-2 ${activeTab === 'issue' ? 'bg-indigo-400 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <Download size={15} /> 발급
        </button>
        <button onClick={() => setActiveTab('history')}
          className={`px-5 py-2 rounded-md text-sm font-bold transition flex items-center gap-2 ${activeTab === 'history' ? 'bg-indigo-400 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <History size={15} /> 이력
        </button>
        <button onClick={() => setActiveTab('subjects')}
          className={`px-5 py-2 rounded-md text-sm font-bold transition flex items-center gap-2 ${activeTab === 'subjects' ? 'bg-indigo-400 text-neutral-950 shadow' : 'text-neutral-400 hover:text-white'}`}>
          <BookOpen size={15} /> 수업 관리
        </button>
      </div>

      {/* ══ 발급 탭 ══════════════════════════════════════════ */}
      {activeTab === 'issue' && (
        <div className="w-full max-w-7xl flex flex-col xl:flex-row gap-6 lg:gap-8">
          <div className="flex-1 space-y-6">

            {/* 1. 학생 정보 */}
            <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl shadow-sm relative z-20">
              <div className="flex justify-between items-center mb-5">
                <h2 className="text-base font-bold text-neutral-100 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-sm font-bold border border-blue-500/30 shrink-0">1</span>
                  대상 학생 정보 입력
                </h2>
                <button onClick={handleClearStudentInfo} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
                  <RotateCcw size={14} /> 정보 초기화
                </button>
              </div>

              <div className="relative mb-6 bg-neutral-950 p-4 rounded-lg border border-neutral-800">
                <label className="text-xs text-neutral-400 font-bold block mb-2">학생 검색 (이름 또는 학번)</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input type="text" value={searchUserQuery} onChange={e => setSearchUserQuery(e.target.value)}
                    placeholder="검색하여 선택 시 아래 내용이 자동으로 채워집니다."
                    className="w-full bg-neutral-900 border border-neutral-700 text-base text-neutral-200 rounded-md pl-9 pr-4 py-3 outline-none focus:border-indigo-400 transition placeholder:text-neutral-600 font-medium" />
                </div>
                {searchResults.length > 0 && (
                  <ul className="absolute z-30 w-full left-0 mt-2 bg-neutral-800 border border-neutral-700 rounded-lg max-h-48 overflow-y-auto custom-scrollbar shadow-2xl">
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
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-md p-2.5 text-base text-white font-medium outline-none focus:border-indigo-400 transition text-center" />
                </div>
                <div className="w-full md:w-20 shrink-0">
                  <label className="text-xs text-neutral-500 font-bold block mb-1.5 text-center">학년</label>
                  <input readOnly value={getDisplayGrade(studentInfo.grade)} className="w-full bg-neutral-950 border border-neutral-800 rounded-md p-2.5 text-base text-neutral-300 font-medium outline-none cursor-not-allowed text-center" />
                </div>
                <div className="w-full md:w-20 shrink-0">
                  <label className="text-xs text-neutral-500 font-bold block mb-1.5 text-center">반</label>
                  <input readOnly value={studentInfo.className ? `${studentInfo.className}반` : ''} className="w-full bg-neutral-950 border border-neutral-800 rounded-md p-2.5 text-base text-neutral-300 font-medium outline-none cursor-not-allowed text-center" />
                </div>
                <div className="flex-[1.5] min-w-[110px]">
                  <label className="text-xs text-neutral-500 font-bold block mb-1.5 text-center">학번</label>
                  <input readOnly value={studentInfo.studentId} className="w-full bg-neutral-950 border border-neutral-800 rounded-md p-2.5 text-base text-neutral-300 font-medium outline-none cursor-not-allowed text-center" />
                </div>
                <div className="flex-1 min-w-[80px]">
                  <label className="text-xs text-neutral-500 font-bold block mb-1.5 text-center">성명</label>
                  <input readOnly value={studentInfo.name} className="w-full bg-neutral-950 border border-neutral-800 rounded-md p-2.5 text-base text-neutral-300 font-bold outline-none cursor-not-allowed text-center" />
                </div>
              </div>
            </section>

            {/* 2. 결석 사유 */}
            <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl shadow-sm relative z-10">
              <h2 className="text-base font-bold text-white mb-5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-sm font-bold border border-blue-500/30 shrink-0">2</span>
                결석 사유 선택
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 auto-rows-fr">
                {REASONS.map(r => {
                  const isSelected = reason === r.id;
                  return (
                    <label key={r.id} className={`relative flex items-center gap-3 py-3 px-4 rounded-lg border min-h-[54px] cursor-pointer transition-all duration-200 ${isSelected ? 'bg-indigo-400/10 border-indigo-400 shadow-sm' : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600'}`}>
                      <input type="radio" name="reason" value={r.id} checked={isSelected} onChange={e => setReason(e.target.value)} className="w-4 h-4 accent-indigo-400 shrink-0" />
                      <span className={`text-[13.5px] font-bold tracking-tight flex-1 ${isSelected ? 'text-indigo-300' : 'text-neutral-200'}`}>
                        {r.id}. {r.text}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>

            {/* 3. 기간 + 과목 */}
            <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl shadow-sm relative z-10 mb-8 xl:mb-0">
              <h2 className="text-base font-bold text-white mb-5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-sm font-bold border border-blue-500/30 shrink-0">3</span>
                결석 기간 및 과목 입력
              </h2>

              <div className="mb-6 bg-neutral-950 p-4 rounded-lg border border-neutral-800">
                <div className="flex justify-between items-end mb-2.5">
                  <label className="block text-xs font-bold text-neutral-400 ml-1">결석 기간</label>
                  <button onClick={() => { setStartDate(''); setEndDate(''); }} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-neutral-300 transition">
                    <RotateCcw size={14} /> 기간 초기화
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); if (!endDate || endDate < e.target.value) setEndDate(e.target.value); }}
                    style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-900 border border-neutral-700 rounded-md p-3 text-base text-white font-medium outline-none focus:border-indigo-400 transition cursor-pointer text-center"/>
                  <span className="text-neutral-500 font-bold">~</span>
                  <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                    style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-900 border border-neutral-700 rounded-md p-3 text-base text-white font-medium outline-none focus:border-indigo-400 transition cursor-pointer text-center"/>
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
                    const subjectCount = getSubjectCount(sub.name);
                    const isOverLimit = reason === '6' && subjectCount >= 2;
                    return (
                      <div key={sub.id} className={`hover:bg-neutral-950 border rounded-md py-2 px-3 flex items-center gap-2 group transition ${isOverLimit ? 'bg-red-500/5 border-red-500/30' : 'bg-neutral-950/50 border-neutral-800/80'}`}>
                        <div className="flex-1 grid grid-cols-12 gap-2.5 items-center">

                          <div className="col-span-12 md:col-span-4 flex items-center gap-2 relative">
                            <span className="w-3 text-xs font-bold text-neutral-600 text-right shrink-0">{index + 1}.</span>
                            <div className="relative w-full">
                              <input
                                type="text"
                                placeholder="과목명 입력 또는 검색"
                                aria-label={`과목 ${index + 1} 이름 입력 또는 검색`}
                                value={searchVal}
                                onChange={e => {
                                  const v = e.target.value;
                                  setSubjectSearch(prev => ({ ...prev, [sub.id]: v }));
                                  setActiveSubjectDropdown(sub.id);
                                  handleSubjectChange(sub.id, 'name', v);
                                }}
                                onFocus={() => { if (getSubjectSuggestions(searchVal).length > 0) setActiveSubjectDropdown(sub.id); }}
                                onBlur={() => setTimeout(() => setActiveSubjectDropdown(null), 150)}
                                className={`w-full rounded-md py-2 px-2 text-sm font-medium outline-none transition text-center ${isOverLimit ? 'bg-red-900/20 border border-red-500/50 text-red-300 focus:border-red-400' : 'bg-neutral-900 border border-neutral-700 text-white focus:border-indigo-400'}`}
                              />
                              {isOverLimit && (
                                <div className="absolute -top-6 left-0 bg-red-900/90 border border-red-500/50 text-red-300 text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap flex items-center gap-1 shadow-lg z-50">
                                  <AlertTriangle size={9}/> 이미 {subjectCount}회 발급됨
                                </div>
                              )}
                              {isDropdownOpen && (
                                <ul className="absolute z-40 left-0 top-full mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-md max-h-44 overflow-y-auto shadow-2xl custom-scrollbar">
                                  {suggestions.map(entry => (
                                    <li key={entry.id} onMouseDown={() => handleSelectSubject(sub.id, entry)}
                                      className="px-3 py-2 text-sm text-neutral-100 hover:bg-neutral-700 cursor-pointer border-b border-neutral-700/50 last:border-0 flex justify-between items-center gap-2">
                                      <span className="font-medium truncate">{entry.name}{entry.class_section && <span className="ml-1.5 text-[10px] text-indigo-300 font-bold">({entry.class_section})</span>}</span>
                                      <span className="text-xs text-neutral-500 shrink-0 flex items-center gap-1.5">{entry.professor}{entry.class_time && <span className="text-[10px] text-neutral-600">· {entry.class_time}</span>}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>

                          <div className="col-span-4 md:col-span-2">
                            <input type="text" placeholder="교수명" value={sub.professor} onChange={e => handleSubjectChange(sub.id, 'professor', e.target.value)}
                              className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-indigo-400 transition text-center"/>
                          </div>

                          <div className="col-span-5 md:col-span-4">
                            <input type="date" value={sub.date} onChange={e => handleSubjectChange(sub.id, 'date', e.target.value)}
                              style={{ colorScheme: 'dark' }} min={startDate || undefined} max={endDate || undefined}
                              className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-indigo-400 transition cursor-pointer text-center"/>
                          </div>

                          <div className="col-span-3 md:col-span-2">
                            <input type="text" placeholder="교시" value={sub.time} onChange={e => handleSubjectChange(sub.id, 'time', e.target.value)}
                              className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-2 px-2 text-sm text-white font-medium outline-none focus:border-indigo-400 transition text-center"/>
                          </div>
                        </div>

                        <button onClick={() => handleClearSubject(sub.id)}
                          className="w-8 h-8 flex items-center justify-center shrink-0 bg-neutral-900 hover:bg-red-500/10 text-neutral-500 hover:text-red-400 border border-neutral-700 hover:border-red-500/30 rounded-md transition" title="이 줄 초기화" aria-label="이 줄 초기화">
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
            <div className="sticky top-8 bg-neutral-900 border border-neutral-800 p-5 rounded-xl shadow-sm flex flex-col gap-5">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-1.5 mb-1.5">
                  <ListFilter size={18} className="text-indigo-400" /> 발급 신청 정보 요약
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
                className="w-full py-4 bg-indigo-500 hover:bg-indigo-400 text-white font-extrabold rounded-lg transition shadow-[0_0_20px_rgba(217,119,6,0.2)] disabled:opacity-50 flex flex-col items-center justify-center gap-1.5 mt-2 active:scale-[0.97]">
                {isSubmitting ? <span className="text-base">문서 생성 중...</span> : (
                  <><Download size={22} /><span className="text-base">HWPX 파일 생성 및 다운로드</span></>
                )}
              </button>

              {/* 발급 이력 요약 (학생 선택 시 표시) */}
              {studentInfo.studentId && studentHistory.length > 0 && (
                <div className="bg-neutral-950 border border-neutral-800 rounded-lg overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-neutral-800 bg-neutral-900">
                    <p className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
                      <BookOpen size={12} className="text-indigo-400"/> 이 학생 발급 이력
                    </p>
                    <span className="text-[10px] font-bold text-neutral-500">{studentHistory.length}건</span>
                  </div>
                  <div className="divide-y divide-neutral-800/60 max-h-52 overflow-y-auto custom-scrollbar">
                    {studentHistory.map((rec) => {
                      const subs: any[] = Array.isArray(rec.subjects) ? rec.subjects : [];
                      return (
                        <div key={rec.id} className="px-4 py-2.5">
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300">
                              {REASON_LABELS[rec.reason_id] || `사유${rec.reason_id}`}
                            </span>
                            <span className="text-[10px] text-neutral-500">{rec.start_date} ~ {rec.end_date}</span>
                            <div className="ml-auto flex items-center gap-1.5">
                              <button onClick={() => handleToggleSubmitted(rec)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition ${rec.submitted
                                  ? 'bg-green-500/10 text-green-400 border-green-500/30'
                                  : 'bg-neutral-800 text-neutral-500 border-neutral-700 hover:text-indigo-300 hover:border-indigo-400/40'}`}>
                                {rec.submitted ? '제출' : '미제출'}
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {subs.map((s: any, i: number) => {
                              const cnt = getSubjectCount(s.name);
                              return (
                                <span key={i} className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${cnt >= 2 ? 'bg-red-500/10 text-red-400 border-red-500/30' : 'bg-neutral-800 text-neutral-400 border-neutral-700/50'}`}>
                                  {s.name}{cnt >= 2 ? ` (${cnt}회)` : ''}
                                </span>
                              );
                            })}
                          </div>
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
        <div className="w-full">
          {/* 검색 + 통계 + 필터 + 내보내기 */}
          <div className="flex flex-col gap-3 mb-5">
            <div className="flex flex-col sm:flex-row gap-3 items-stretch">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input type="text" value={historySearch} onChange={e => setHistorySearch(e.target.value)}
                  placeholder="이름 또는 학번으로 검색..."
                  className="w-full h-full bg-neutral-900 border border-neutral-800 rounded-lg pl-9 pr-4 py-3 text-sm text-white outline-none focus:border-indigo-400 transition" />
              </div>
              <div className="flex gap-2 shrink-0">
                {[
                  { label: '전체', value: allRecords.length, color: 'text-white' },
                  { label: '제출', value: allRecords.filter(r => r.submitted).length, color: 'text-green-400' },
                  { label: '미제출', value: allRecords.filter(r => !r.submitted).length, color: 'text-amber-400' },
                ].map(s => (
                  <div key={s.label} className="bg-neutral-900 border border-neutral-800 rounded-lg px-4 py-2.5 text-center flex-1 sm:flex-none min-w-[56px]">
                    <div className="text-[10px] text-neutral-500 font-bold">{s.label}</div>
                    <div className={`text-lg font-extrabold leading-tight ${s.color}`}>{s.value}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex gap-2 flex-wrap items-center">
              <select value={historyGrade} onChange={e => setHistoryGrade(e.target.value)}
                className="bg-neutral-900 border border-neutral-800 rounded-md px-3 py-2 text-xs text-white outline-none focus:border-indigo-400 cursor-pointer">
                <option value="">학년 전체</option>
                {['1','2','3','4'].map(g => <option key={g} value={g}>{g}학년</option>)}
              </select>
              <select value={historyClass} onChange={e => setHistoryClass(e.target.value)}
                className="bg-neutral-900 border border-neutral-800 rounded-md px-3 py-2 text-xs text-white outline-none focus:border-indigo-400 cursor-pointer">
                <option value="">반 전체</option>
                {['A','B','Y'].map(c => <option key={c} value={c}>{c}반</option>)}
              </select>
              <select value={historySubmitted} onChange={e => setHistorySubmitted(e.target.value)}
                className="bg-neutral-900 border border-neutral-800 rounded-md px-3 py-2 text-xs text-white outline-none focus:border-indigo-400 cursor-pointer">
                <option value="">제출여부 전체</option>
                <option value="submitted">제출</option>
                <option value="not_submitted">미제출</option>
              </select>
              {(historyGrade || historyClass || historySubmitted) && (
                <button onClick={() => { setHistoryGrade(''); setHistoryClass(''); setHistorySubmitted(''); }}
                  className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-300 px-2 py-1 transition">
                  <RotateCcw size={11}/> 초기화
                </button>
              )}
              <div className="flex-1"/>
              <button onClick={handleExportCSV}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-green-400 bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 rounded-md transition active:scale-[0.97]">
                <Download size={13}/> CSV 다운로드
              </button>
              <button onClick={fetchAllRecords} title="새로고침" aria-label="새로고침"
                className="flex items-center gap-1 p-2 text-neutral-500 hover:text-neutral-300 bg-neutral-900 border border-neutral-800 rounded-md transition">
                <RotateCcw size={13}/>
              </button>
            </div>
          </div>

          {historyLoading ? (
            <div className="text-center py-20 text-neutral-500">불러오는 중...</div>
          ) : filteredRecords.length === 0 ? (
            <div className="text-center py-20 text-neutral-500 border border-dashed border-neutral-800 rounded-xl">
              {historySearch || historyGrade || historyClass || historySubmitted ? '검색 결과가 없습니다.' : '발급 이력이 없습니다.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-neutral-800 custom-scrollbar">
              <table className="w-full text-sm min-w-[900px]">
                <thead className="bg-neutral-800/80 text-neutral-400 text-xs border-b border-neutral-700">
                  <tr>
                    <th className="px-4 py-3 text-left font-bold whitespace-nowrap">발급일시</th>
                    <th className="px-4 py-3 text-left font-bold">이름</th>
                    <th className="px-4 py-3 text-left font-bold">학번</th>
                    <th className="px-3 py-3 text-center font-bold whitespace-nowrap">학년/반</th>
                    <th className="px-3 py-3 text-center font-bold">사유</th>
                    <th className="px-4 py-3 text-left font-bold whitespace-nowrap">결석기간</th>
                    <th className="px-4 py-3 text-left font-bold">과목</th>
                    <th className="px-3 py-3 text-center font-bold">제출</th>
                    <th className="px-3 py-3 text-center font-bold">삭제</th>
                  </tr>
                </thead>
                <tbody className="bg-neutral-900 divide-y divide-neutral-800">
                  {filteredRecords.map(rec => {
                    const isExpanded = expandedId === rec.id;
                    const subs: any[] = Array.isArray(rec.subjects) ? rec.subjects : [];
                    return (
                      <React.Fragment key={rec.id}>
                        <tr className={`hover:bg-neutral-800/40 cursor-pointer transition ${rec.submitted ? 'bg-green-500/3' : ''}`}
                          onClick={() => setExpandedId(isExpanded ? null : rec.id)}>
                          <td className="px-4 py-3 text-neutral-500 text-xs whitespace-nowrap">
                            <span className="flex items-center gap-1"><Clock size={10}/>{fmtDate(rec.issued_at)}</span>
                          </td>
                          <td className="px-4 py-3 font-bold text-white whitespace-nowrap">{rec.student_name}</td>
                          <td className="px-4 py-3 text-neutral-400 text-xs">{rec.student_id}</td>
                          <td className="px-3 py-3 text-center text-neutral-400 text-xs whitespace-nowrap">
                            {rec.grade ? `${rec.grade}학년` : ''} {rec.class_name ? `${rec.class_name}반` : ''}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-neutral-800 text-neutral-300 whitespace-nowrap">
                              {REASON_LABELS[rec.reason_id] || `사유${rec.reason_id}`}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-neutral-400 text-xs whitespace-nowrap">{rec.start_date} ~ {rec.end_date}</td>
                          <td className="px-4 py-3 text-neutral-500 text-xs max-w-[200px] truncate">
                            {subs.map((s: any) => s.name).join(', ')}
                          </td>
                          <td className="px-3 py-3 text-center" onClick={e => e.stopPropagation()}>
                            <button onClick={() => handleToggleSubmitted(rec)}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold border transition whitespace-nowrap flex items-center gap-1 mx-auto ${rec.submitted
                                ? 'bg-green-500/10 text-green-400 border-green-500/30 hover:bg-green-500/20'
                                : 'bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-indigo-400/40 hover:text-indigo-300'}`}>
                              <CheckCheck size={11}/>{rec.submitted ? '제출' : '미제출'}
                            </button>
                          </td>
                          <td className="px-3 py-3 text-center" onClick={e => e.stopPropagation()}>
                            <button onClick={() => { if (confirm('이 이력을 삭제하시겠습니까?')) handleDeleteRecord(rec.id); }}
                              aria-label="이력 삭제"
                              className="p-1.5 rounded text-neutral-600 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition mx-auto block">
                              <Trash2 size={13}/>
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={9} className="px-6 py-4 bg-neutral-950/70">
                              <p className="text-xs text-neutral-500 mb-2.5">
                                <span className="font-bold text-neutral-400">결석 사유: </span>{rec.reason_text}
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {subs.map((s: any, i: number) => (
                                  <div key={i} className="flex items-center gap-2 text-xs py-1.5 px-3 bg-neutral-900 rounded-md border border-neutral-800">
                                    <span className="text-neutral-600 font-bold w-4 shrink-0">{i+1}</span>
                                    <span className="font-medium text-neutral-200 flex-1">{s.name}</span>
                                    <span className="text-neutral-400">{s.professor} 교수</span>
                                    <span className="text-neutral-500">{s.date}</span>
                                    <span className="text-neutral-500">{s.time}</span>
                                  </div>
                                ))}
                              </div>
                              {rec.submitted && rec.submitted_at && (
                                <p className="text-xs text-green-400 mt-2.5 flex items-center gap-1.5">
                                  <CheckCheck size={11}/> 제출 확인: {fmtDate(rec.submitted_at)}
                                </p>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ══ 수업 관리 탭 ══════════════════════════════════════ */}
      {activeTab === 'subjects' && (() => {
        const groupedSubjects: [string, DBSubject[]][] = [];
        const seen = new Map<string, DBSubject[]>();
        subjectCatalog.forEach(s => {
          if (!seen.has(s.name)) { seen.set(s.name, []); groupedSubjects.push([s.name, seen.get(s.name)!]); }
          seen.get(s.name)!.push(s);
        });
        return (
        <div className="w-full max-w-2xl space-y-4">
          {/* 새 과목 추가 */}
          <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <h3 className="text-sm font-bold text-neutral-300 mb-2.5 flex items-center gap-2">
              <Plus size={15} className="text-indigo-400"/> 새 과목 추가
            </h3>
            <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-2">
              <input type="text" value={newSubjectForm.name} onChange={e => setNewSubjectForm(p => ({ ...p, name: e.target.value }))}
                placeholder="과목명 *" onKeyDown={e => { if (e.key === 'Enter') handleAddSubject(); }}
                className="bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400 transition" />
              <input type="text" value={newSubjectForm.class_section} onChange={e => setNewSubjectForm(p => ({ ...p, class_section: e.target.value }))}
                placeholder="분반" onKeyDown={e => { if (e.key === 'Enter') handleAddSubject(); }}
                className="w-20 bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400 transition text-center" />
              <input type="text" value={newSubjectForm.professor} onChange={e => setNewSubjectForm(p => ({ ...p, professor: e.target.value }))}
                placeholder="교수명" onKeyDown={e => { if (e.key === 'Enter') handleAddSubject(); }}
                className="w-24 bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400 transition text-center" />
              <input type="text" value={newSubjectForm.class_time} onChange={e => setNewSubjectForm(p => ({ ...p, class_time: e.target.value }))}
                placeholder="교시" onKeyDown={e => { if (e.key === 'Enter') handleAddSubject(); }}
                className="w-20 bg-neutral-950 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400 transition text-center" />
              <button onClick={handleAddSubject} disabled={!newSubjectForm.name.trim()}
                className="px-4 py-2.5 bg-indigo-500 hover:bg-indigo-400 text-white font-bold rounded-md text-sm transition disabled:opacity-40 shrink-0 active:scale-[0.97]">
                등록
              </button>
            </div>
            <p className="text-[11px] text-neutral-600 mt-2">분반이 여러 개인 경우 등록 후 과목별 [+ 분반 추가] 버튼을 사용하세요.</p>
          </section>

          {/* 과목 그룹 목록 */}
          {groupedSubjects.length === 0 ? (
            <div className="text-center py-16 text-neutral-500 text-sm bg-neutral-900 border border-neutral-800 rounded-xl">등록된 과목이 없습니다.</div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-neutral-500">등록된 과목 ({groupedSubjects.length}개)</span>
                <div className="flex items-center gap-3">
                  <button onClick={() => setExpandedGroups(new Set(groupedSubjects.map(([n]) => n)))} className="text-[11px] font-bold text-neutral-500 hover:text-indigo-300 transition">모두 펼치기</button>
                  <button onClick={() => setExpandedGroups(new Set())} className="text-[11px] font-bold text-neutral-500 hover:text-indigo-300 transition">모두 접기</button>
                </div>
              </div>
              {groupedSubjects.map(([subjectName, sections]) => {
                const isExpanded = expandedGroups.has(subjectName);
                const uniqueProfessors = Array.from(new Set(sections.map(s => s.professor).filter(Boolean)));
                return (
                <div key={subjectName} className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
                  {/* 과목 헤더 */}
                  <div className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${isExpanded ? 'bg-neutral-800/50 border-b border-neutral-800' : 'hover:bg-neutral-800/30 cursor-pointer transition'}`}
                    onClick={() => editingGroupName !== subjectName && toggleGroup(subjectName)}>
                    {editingGroupName === subjectName ? (
                      <div className="flex items-center gap-2 flex-1" onClick={e => e.stopPropagation()}>
                        <input value={groupRenameValue} onChange={e => setGroupRenameValue(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') handleRenameSubjectGroup(subjectName); if (e.key === 'Escape') setEditingGroupName(null); }}
                          autoFocus
                          className="flex-1 bg-neutral-950 border border-indigo-400/40 rounded-md px-2.5 py-1.5 text-sm text-white outline-none focus:border-indigo-400 transition" />
                        <button onClick={() => handleRenameSubjectGroup(subjectName)} className="px-2.5 py-1.5 bg-indigo-500 hover:bg-indigo-400 text-white font-bold rounded-md text-xs transition">저장</button>
                        <button onClick={() => setEditingGroupName(null)} className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-400 font-bold rounded-md text-xs transition">취소</button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          {isExpanded ? <ChevronUp size={14} className="text-neutral-600 shrink-0"/> : <ChevronDown size={14} className="text-neutral-600 shrink-0"/>}
                          <span className="text-sm font-bold text-neutral-100 truncate">{subjectName}</span>
                          <span className="text-[10px] font-bold text-indigo-300 bg-indigo-400/10 px-1.5 py-0.5 rounded shrink-0">{sections.length}개 분반</span>
                          {!isExpanded && uniqueProfessors.length > 0 && (
                            <span className="text-xs text-neutral-500 truncate hidden sm:inline">{uniqueProfessors.join(' · ')}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                          <button onClick={() => { setEditingGroupName(subjectName); setGroupRenameValue(subjectName); }}
                            className="p-1.5 rounded-md text-neutral-500 hover:text-indigo-300 hover:bg-indigo-400/10 border border-transparent hover:border-indigo-400/20 transition" title="수업 이름 변경" aria-label="수업 이름 변경">
                            <Pencil size={13}/>
                          </button>
                          <button onClick={() => handleDeleteSubjectGroup(subjectName)}
                            className="p-1.5 rounded-md text-neutral-600 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition" title="수업 전체 삭제" aria-label="수업 전체 삭제">
                            <Trash2 size={13}/>
                          </button>
                          <button onClick={() => { setExpandedGroups(prev => new Set(prev).add(subjectName)); setAddingSectionTo(subjectName); setNewSectionForm({ class_section: '', professor: sections[sections.length - 1]?.professor || '', class_time: '' }); }}
                            className="flex items-center gap-1 text-xs font-bold text-indigo-300 hover:text-indigo-200 px-2.5 py-1.5 rounded-md bg-indigo-400/10 hover:bg-indigo-400/20 border border-indigo-400/20 transition">
                            <Plus size={12}/> 분반 추가
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  {/* 분반 목록 */}
                  {isExpanded && (
                  <div className="divide-y divide-neutral-800/60">
                    {/* 컬럼 헤더 */}
                    <div className="px-4 py-1.5 grid grid-cols-[80px_1fr_1fr_64px] gap-3 text-[10px] font-bold text-neutral-600 uppercase tracking-wide">
                      <span>분반</span><span>교수명</span><span>교시</span><span></span>
                    </div>

                    {sections.map(sec => (
                      editingSubjectId === sec.id ? (
                        <div key={sec.id} className="px-4 py-2.5 bg-indigo-400/5 grid grid-cols-[80px_1fr_1fr_auto] gap-2 items-center">
                          <input value={editSubjectForm.class_section} onChange={e => setEditSubjectForm(p => ({ ...p, class_section: e.target.value }))}
                            placeholder="분반" className="bg-neutral-950 border border-indigo-400/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-indigo-400 text-center w-full" />
                          <input value={editSubjectForm.professor} onChange={e => setEditSubjectForm(p => ({ ...p, professor: e.target.value }))}
                            placeholder="교수명" className="bg-neutral-950 border border-indigo-400/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-indigo-400 w-full" />
                          <input value={editSubjectForm.class_time} onChange={e => setEditSubjectForm(p => ({ ...p, class_time: e.target.value }))}
                            placeholder="교시" className="bg-neutral-950 border border-indigo-400/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-indigo-400 w-full" />
                          <div className="flex gap-1.5">
                            <button onClick={() => handleUpdateSubject(sec.id)} className="px-2.5 py-1.5 bg-indigo-500 hover:bg-indigo-400 text-white font-bold rounded-md text-xs transition">저장</button>
                            <button onClick={() => setEditingSubjectId(null)} className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-400 font-bold rounded-md text-xs transition">취소</button>
                          </div>
                        </div>
                      ) : (
                        <div key={sec.id} className="px-4 py-2.5 grid grid-cols-[80px_1fr_1fr_64px] gap-3 items-center hover:bg-neutral-800/20 transition group">
                          <span className="text-xs font-bold text-indigo-300">{sec.class_section || '—'}</span>
                          <span className="text-sm text-neutral-200">{sec.professor || <span className="text-neutral-600">미입력</span>}</span>
                          <span className="text-sm text-neutral-400">{sec.class_time || <span className="text-neutral-600">미입력</span>}</span>
                          <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition">
                            <button onClick={() => { setEditingSubjectId(sec.id); setEditSubjectForm({ name: sec.name, class_section: sec.class_section, professor: sec.professor, class_time: sec.class_time }); }}
                              className="p-1.5 rounded text-neutral-500 hover:text-indigo-300 hover:bg-indigo-400/10 transition" title="수정" aria-label="수정">
                              <Pencil size={12}/>
                            </button>
                            <button onClick={() => handleDeleteSubjectDB(sec.id)}
                              className="p-1.5 rounded text-neutral-600 hover:text-red-400 hover:bg-red-500/10 transition" title="삭제" aria-label="삭제">
                              <Trash2 size={12}/>
                            </button>
                          </div>
                        </div>
                      )
                    ))}

                    {/* 분반 추가 인라인 폼 */}
                    {addingSectionTo === subjectName && (
                      <div className="px-4 py-3 bg-blue-500/5 border-t border-blue-500/20 grid grid-cols-[80px_1fr_1fr_auto] gap-2 items-center">
                        <input value={newSectionForm.class_section} onChange={e => setNewSectionForm(p => ({ ...p, class_section: e.target.value }))}
                          placeholder="분반명" className="bg-neutral-950 border border-blue-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-blue-400 text-center w-full" autoFocus />
                        <input value={newSectionForm.professor} onChange={e => setNewSectionForm(p => ({ ...p, professor: e.target.value }))}
                          placeholder="교수명" className="bg-neutral-950 border border-blue-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-blue-400 w-full" />
                        <input value={newSectionForm.class_time} onChange={e => setNewSectionForm(p => ({ ...p, class_time: e.target.value }))}
                          placeholder="교시" onKeyDown={e => { if (e.key === 'Enter') handleAddSection(subjectName); if (e.key === 'Escape') setAddingSectionTo(null); }}
                          className="bg-neutral-950 border border-blue-500/40 rounded-md px-2 py-1.5 text-sm text-white outline-none focus:border-blue-400 w-full" />
                        <div className="flex gap-1.5">
                          <button onClick={() => handleAddSection(subjectName)} className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-md text-xs transition">추가</button>
                          <button onClick={() => setAddingSectionTo(null)} className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-400 font-bold rounded-md text-xs transition">취소</button>
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>
        );
      })()}
    </div>
  );
}
