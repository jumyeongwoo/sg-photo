"use client";
import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  FileText, Download, Info, Search, RotateCcw, X
} from 'lucide-react';

const defaultSubjects = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: '', professor: '', date: '', time: '' }));

export default function AdminAbsenceGenerator() {
  const [studentInfo, setStudentInfo] = useState({
    department: '사진영상콘텐츠과',
    grade: '',
    className: '',
    studentId: '',
    name: ''
  });

  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);

  const [reason, setReason] = useState<string>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [subjects, setSubjects] = useState(defaultSubjects);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: React.ReactNode | string }>({ show: false, message: '' });

  const showAlert = (message: React.ReactNode | string) => {
    setCustomAlert({ show: true, message });
  };

  const REASONS = [
    { id: '1', text: '국가에서 부과된 의무 이행', doc: '관련공문' },
    { id: '2', text: '총장 승인 행사 참여', doc: '관련공문' },
    { id: '3', text: '배우자, 본인 및 배우자의 부모 사망', doc: '사망진단서' },
    { id: '4', text: '본인 및 배우자의 (외)조부모, 자녀, 형제자매 사망', doc: '사망진단서, 건강보험 자격득실확인서' },
    { id: '5', text: '본인의 결혼', doc: '청첩장' },
    { id: '6', text: '본인의 질병 및 사고', doc: '진단서' },
    { id: '7', text: '본인 및 배우자 출산', doc: '출생증명서' },
    { id: '8', text: '졸업예정자가 조기 취업이 된 경우', doc: '재직증명서' },
    { id: '9', text: '기타 총장이 부득이하다고 인정한 경우', doc: '관련서류' }
  ];

  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      const query = searchUserQuery.trim();
      if (query.length < 2) { 
        setSearchResults([]); 
        return; 
      }
      
      const { data } = await supabase
        .from('users')
        .select('name, student_id, grade, class_name')
        .or(`name.ilike.%${query}%,student_id.ilike.%${query}%`);
        
      if (data) {
        setSearchResults(data);
      }
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [searchUserQuery]);

  const handleSelectStudent = (user: any) => {
    setStudentInfo(prev => ({
      ...prev, // 소속은 기존에 입력/수정된 값을 그대로 유지합니다.
      grade: user.grade ? String(user.grade) : '',
      className: user.class_name || '',
      studentId: user.student_id || '',
      name: user.name || ''
    }));
    setSearchUserQuery('');
    setSearchResults([]);
  };

  const handleSubjectChange = (id: number, field: string, value: string) => {
    setSubjects(subjects.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const handleClearSubject = (id: number) => {
    setSubjects(subjects.map(s => s.id === id ? { ...s, name: '', professor: '', date: '', time: '' } : s));
  };

  const handleDownloadHWP = async () => {
    if (!studentInfo.name || !studentInfo.studentId || !studentInfo.grade || !studentInfo.className) {
      return showAlert('학생 검색을 통해 대상자를 먼저 선택해주세요.');
    }
    if (!studentInfo.department) {
      return showAlert('소속을 입력해주세요.');
    }
    if (!reason) return showAlert('결석 사유를 선택해주세요.');
    if (!startDate || !endDate) return showAlert('결석 기간을 입력해주세요.');

    const activeSubjects = subjects.filter(s => s.name || s.professor || s.date || s.time);
    if (activeSubjects.length === 0) {
      return showAlert('최소 1개의 결석 과목 정보를 입력해주세요.');
    }
    if (activeSubjects.some(s => !s.name || !s.professor || !s.date || !s.time)) {
      return showAlert('입력하신 과목의 모든 항목(과목명, 교수, 수업일, 수업시간)을 채워주세요.');
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/generate-hwpx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentInfo, reason, startDate, endDate, subjects })
      });

      if (!response.ok) {
        const errorText = await response.text(); 
        console.error("🚨 서버 상세 에러 내용:", errorText);
        let parsedError;
        try { parsedError = JSON.parse(errorText); } catch(e) { /* ignore */ }
        throw new Error(parsedError?.error || `[HTTP ${response.status} 에러] 파일 생성 실패`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const dd = String(today.getDate()).padStart(2, '0');
      const datePrefix = `${yyyy}${mm}${dd}`;
      
      a.download = `${datePrefix}_출석인정허가원_${studentInfo.name}(${studentInfo.studentId}).hwpx`; 
      
      document.body.appendChild(a);
      a.click();
      
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showAlert('✅ 출석인정허가원 생성이 완료되었습니다!');
    } catch (error: any) {
      console.error("잡힌 에러:", error);
      showAlert(`❌ 오류 발생: ${error.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-4 md:p-8 bg-neutral-950 min-h-screen text-white font-sans selection:bg-amber-500/30">
      
      {customAlert.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 bg-amber-500/20 border border-amber-500/50 rounded-full flex items-center justify-center mb-4 text-amber-500">
              <Info className="w-6 h-6" />
            </div>
            <div className="text-sm text-neutral-200 mb-6 leading-relaxed break-keep font-medium">
              {customAlert.message}
            </div>
            <button 
              onClick={() => setCustomAlert({ show: false, message: '' })} 
              className="w-full py-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition shadow-lg shadow-amber-900/20"
            >
              확인
            </button>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-500" /> 출석인정허가원 자동 발급
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학생 검색 후 정보를 입력하면 HWPX 양식 파일이 생성됩니다.</p>
        </div>
      </header>

      <div className="w-full max-w-5xl flex flex-col xl:flex-row gap-6">
        
        <div className="flex-1 space-y-6">
          <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-sm relative z-20">
            <h2 className="text-sm font-bold text-neutral-100 mb-5 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs font-bold border border-blue-500/30 shrink-0">1</span>
              대상 학생 정보 입력
            </h2>
            
            <div className="relative mb-5 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
              <label className="text-[11px] text-neutral-400 font-bold block mb-2">학생 검색 (이름 또는 학번)</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input 
                  type="text" 
                  value={searchUserQuery} 
                  onChange={(e) => setSearchUserQuery(e.target.value)} 
                  placeholder="검색하여 선택 시 아래 내용이 자동으로 채워집니다." 
                  className="w-full bg-neutral-900 border border-neutral-700 text-sm text-neutral-200 rounded-lg pl-9 pr-4 py-3 outline-none focus:border-amber-500 transition placeholder:text-neutral-600 font-medium" 
                />
              </div>
              {searchResults.length > 0 && (
                <ul className="absolute z-30 w-full left-0 mt-2 bg-neutral-800 border border-neutral-700 rounded-xl max-h-48 overflow-y-auto custom-scrollbar shadow-2xl">
                  {searchResults.map(user => (
                    <li 
                      key={user.student_id} 
                      onClick={() => handleSelectStudent(user)} 
                      className="px-4 py-3 border-b border-neutral-700/50 hover:bg-neutral-700 cursor-pointer flex justify-between items-center group transition"
                    >
                      <span className="font-bold text-neutral-100">
                        {user.class_name ? `[${user.grade}학년/${user.class_name}반] ` : ''}{user.name} <span className="text-neutral-400 text-xs font-medium">({user.student_id})</span>
                      </span>
                      <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-md border border-blue-500/20 group-hover:bg-blue-600 group-hover:text-white transition">
                        선택
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-col md:flex-row gap-3 relative z-10 w-full">
              {/* 🔥 소속: 수정 가능하도록 readOnly 제거 및 디자인 변경 */}
              <div className="flex-1 min-w-[120px]">
                <label className="text-[11px] text-neutral-400 font-bold block mb-1.5 ml-1">소속</label>
                <input 
                  type="text" 
                  value={studentInfo.department} 
                  onChange={e => setStudentInfo({ ...studentInfo, department: e.target.value })} 
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-2.5 text-sm text-white font-medium outline-none focus:border-amber-500 transition" 
                />
              </div>
              {/* 나머지 항목: 읽기 전용 유지 */}
              <div className="w-full md:w-16 shrink-0">
                <label className="text-[11px] text-neutral-500 font-bold block mb-1.5 ml-1">학년</label>
                <input readOnly value={studentInfo.grade ? `${studentInfo.grade}학년` : ''} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-sm text-neutral-400 font-medium outline-none cursor-not-allowed text-center" />
              </div>
              <div className="w-full md:w-16 shrink-0">
                <label className="text-[11px] text-neutral-500 font-bold block mb-1.5 ml-1">반</label>
                <input readOnly value={studentInfo.className ? `${studentInfo.className}반` : ''} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-sm text-neutral-400 font-medium outline-none cursor-not-allowed text-center" />
              </div>
              <div className="flex-[1.5] min-w-[100px]">
                <label className="text-[11px] text-neutral-500 font-bold block mb-1.5 ml-1">학번</label>
                <input readOnly value={studentInfo.studentId} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-sm text-neutral-400 font-medium outline-none cursor-not-allowed" />
              </div>
              <div className="flex-1 min-w-[80px]">
                <label className="text-[11px] text-neutral-500 font-bold block mb-1.5 ml-1">성명</label>
                <input readOnly value={studentInfo.name} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-2.5 text-sm text-neutral-400 font-bold outline-none cursor-not-allowed" />
              </div>
            </div>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-sm relative z-10">
            <h2 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs font-bold border border-blue-500/30 shrink-0">2</span>
              결석 사유 선택
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 auto-rows-fr">
              {REASONS.map((r) => {
                const isSelected = reason === r.id;
                return (
                  <label key={r.id} className={`relative flex items-start gap-3 p-3.5 rounded-xl border h-full cursor-pointer transition-all duration-200 ${isSelected ? 'bg-amber-500/10 border-amber-500 shadow-sm' : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600'}`}>
                    <div className="flex items-center h-5 mt-0.5 shrink-0">
                      <input type="radio" name="reason" value={r.id} checked={isSelected} onChange={(e) => setReason(e.target.value)} className="w-4 h-4 accent-amber-500" />
                    </div>
                    <div className="flex flex-col flex-1 gap-1">
                      <span className={`text-[13px] font-bold leading-snug break-keep ${isSelected ? 'text-amber-400' : 'text-neutral-300'}`}>{r.id}. {r.text}</span>
                      <span className="text-[11px] font-medium text-neutral-500">증빙: <span className={isSelected ? 'text-blue-400' : ''}>{r.doc}</span></span>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>

          <section className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-sm relative z-10 mb-8 xl:mb-0">
            <h2 className="text-sm font-bold text-white mb-5 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs font-bold border border-blue-500/30 shrink-0">3</span>
              결석 기간 및 과목 입력
            </h2>
            
            <div className="mb-6 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
              <div className="flex justify-between items-end mb-2">
                <label className="block text-[11px] font-bold text-neutral-400">결석 기간</label>
                <button onClick={() => { setStartDate(''); setEndDate(''); }} className="flex items-center gap-1 text-[11px] font-bold text-neutral-500 hover:text-neutral-300 transition">
                  <RotateCcw size={12} /> 기간 초기화
                </button>
              </div>
              <div className="flex items-center gap-3">
                <input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg p-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer"/>
                <span className="text-neutral-500 font-bold">~</span>
                <input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)} style={{ colorScheme: 'dark' }} className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg p-2 text-sm text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer"/>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-end mb-2">
                <label className="block text-[11px] font-bold text-neutral-400 ml-1">결석 과목 정보 (최대 7개)</label>
                <button onClick={() => setSubjects(defaultSubjects)} className="flex items-center gap-1 text-[11px] font-bold text-neutral-500 hover:text-neutral-300 transition">
                  <RotateCcw size={12} /> 표 전체 초기화
                </button>
              </div>
              <div className="space-y-1.5">
                {subjects.map((sub, index) => (
                  <div key={sub.id} className="bg-neutral-950/50 hover:bg-neutral-950 border border-neutral-800/80 rounded-lg py-1.5 px-3 flex items-center gap-2 group transition">
                    <div className="flex-1 grid grid-cols-12 gap-2 items-center">
                      
                      <div className="col-span-12 md:col-span-4 flex items-center gap-2">
                        <span className="w-3 text-[10px] font-bold text-neutral-600 text-right shrink-0">{index + 1}.</span>
                        <input type="text" placeholder="과목명 (예: 조명실습)" value={sub.name} onChange={e => handleSubjectChange(sub.id, 'name', e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-1.5 px-2 text-xs text-white font-medium outline-none focus:border-amber-500 transition"/>
                      </div>

                      <div className="col-span-4 md:col-span-2">
                        <input type="text" placeholder="교수명" value={sub.professor} onChange={e => handleSubjectChange(sub.id, 'professor', e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-1.5 px-2 text-xs text-white font-medium outline-none focus:border-amber-500 transition"/>
                      </div>

                      <div className="col-span-5 md:col-span-4">
                        <input type="date" value={sub.date} onChange={e => handleSubjectChange(sub.id, 'date', e.target.value)} style={{ colorScheme: 'dark' }} className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-1.5 px-2 text-xs text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer"/>
                      </div>

                      <div className="col-span-3 md:col-span-2">
                        <input type="text" placeholder="1~4교시" value={sub.time} onChange={e => handleSubjectChange(sub.id, 'time', e.target.value)} className="w-full bg-neutral-900 border border-neutral-700 rounded-md py-1.5 px-2 text-xs text-white font-medium outline-none focus:border-amber-500 transition"/>
                      </div>
                    </div>
                    
                    <button 
                      onClick={() => handleClearSubject(sub.id)} 
                      className="w-7 h-7 flex items-center justify-center shrink-0 bg-neutral-900 hover:bg-red-500/10 text-neutral-500 hover:text-red-400 border border-neutral-700 hover:border-red-500/30 rounded-md transition" 
                      title="이 줄 초기화"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-neutral-500 mt-2 ml-1">* 입력이 비어있는 과목은 한글 파일 출력 시 공란으로 표시됩니다.</p>
            </div>
          </section>
        </div>

        <div className="w-full xl:w-[320px] shrink-0">
          <div className="sticky top-8 bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-sm flex flex-col gap-6">
            <div>
              <h3 className="text-sm font-bold text-white mb-2">출력 및 안내</h3>
              <p className="text-xs text-neutral-400 leading-relaxed break-keep">
                왼쪽에서 학생 정보와 결석 사유를 모두 입력한 뒤 아래 버튼을 클릭하면, 한글(HWPX) 양식이 자동으로 채워져 다운로드됩니다.
              </p>
            </div>
            
            <div className="bg-amber-500/5 border border-amber-500/20 p-4 rounded-xl">
              <span className="text-[11px] font-bold text-amber-500 mb-1.5 block">필요 서류 확인</span>
              <p className="text-xs text-neutral-300 leading-snug">
                다운로드된 양식과 함께 <strong>증빙 서류</strong>를 학생에게 안내해 주세요.
              </p>
            </div>

            <button 
              onClick={handleDownloadHWP}
              disabled={isSubmitting}
              className="w-full py-4 bg-amber-600 hover:bg-amber-500 text-white font-extrabold rounded-xl transition shadow-[0_0_20px_rgba(217,119,6,0.2)] disabled:opacity-50 flex flex-col items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <span className="text-sm">문서 생성 중...</span>
              ) : (
                <>
                  <Download size={24} />
                  <span className="text-sm">HWPX 파일 생성 및 다운로드</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}