"use client";
import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  FileText, Calendar, Plus, Trash2, Download, AlertCircle, CheckCircle, Info, Phone, Search
} from 'lucide-react';

export default function AbsenceRequestPage() {
  // 학생 정보 상태
  const [studentInfo, setStudentInfo] = useState({
    department: '사진영상콘텐츠학과', 
    grade: '',
    className: '',
    studentId: '',
    name: ''
  });

  // 검색 관련 상태
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);

  const [reason, setReason] = useState<string>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [subjects, setSubjects] = useState([{ id: 1, name: '', professor: '', date: '', time: '' }]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 커스텀 알림창 상태
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: React.ReactNode | string }>({ show: false, message: '' });

  const showAlert = (message: React.ReactNode | string) => {
    setCustomAlert({ show: true, message });
  };

  // 결석 사유 목록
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

  // 학생 검색 실시간 디바운스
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

  // 검색된 학생 선택 시 폼에 자동 입력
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
  };

  const handleAddSubject = () => {
    setSubjects([...subjects, { id: Date.now(), name: '', professor: '', date: '', time: '' }]);
  };

  const handleRemoveSubject = (id: number) => {
    if (subjects.length > 1) setSubjects(subjects.filter(s => s.id !== id));
  };

  const handleSubjectChange = (id: number, field: string, value: string) => {
    setSubjects(subjects.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  const handleDownloadHWP = async () => {
    // 필수값 검증
    if (!studentInfo.name || !studentInfo.studentId || !studentInfo.grade || !studentInfo.className) {
      return showAlert('학생 정보(이름, 학번, 학년, 반)를 모두 입력해주세요.');
    }
    if (!reason) return showAlert('결석 사유를 선택해주세요.');
    if (!startDate || !endDate) return showAlert('결석 기간을 입력해주세요.');
    if (subjects.some(s => !s.name || !s.professor)) return showAlert('결석 과목 정보를 모두 입력해주세요.');

    setIsSubmitting(true);

    try {
      // 🚀 백엔드로 데이터를 보내서 HWPX 파일을 생성하고 받아오는 로직이 들어갈 자리입니다.
      /*
      const response = await fetch('/api/generate-hwp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentInfo, reason, startDate, endDate, subjects })
      });
      // 다운로드 처리 로직...
      */
      
      // 임시 딜레이 (파일 생성 중 연출)
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      showAlert('✅ 한글 파일(출석인정허가원.hwpx) 다운로드가 완료되었습니다!');
    } catch (error) {
      showAlert('파일 생성 중 오류가 발생했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-neutral-200 p-4 md:p-8 font-sans pb-24 relative selection:bg-amber-500/30">
      
      {/* 커스텀 팝업 모달 */}
      {customAlert.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#161B28] border border-[#2D3446] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-200">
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

      <div className="max-w-3xl mx-auto space-y-6">
        
        {/* 헤더 */}
        <header className="bg-[#161B28] border border-[#2D3446] p-6 md:p-8 rounded-3xl shadow-xl flex items-center gap-5">
          <img src="/logo_photo.png" alt="로고" className="w-14 h-14 object-contain shrink-0" />
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight">출석인정허가원 자동 생성기</h1>
            <p className="text-[13px] md:text-sm text-amber-400 mt-1 font-medium">관리자용 양식 출력 시스템</p>
          </div>
        </header>

        {/* 1. 대상 학생 정보 (DB 검색 및 직접 입력) */}
        <section className="bg-[#161B28] border border-[#2D3446] p-6 rounded-3xl shadow-sm relative z-20">
          <h2 className="text-lg font-bold text-white mb-5 flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs font-bold border border-blue-500/30 shrink-0">1</span>
            대상 학생 정보 입력
          </h2>
          
          {/* 🔥 추가된 검색 영역 */}
          <div className="relative mb-5 z-20 bg-[#0B0F19] p-4 rounded-xl border border-[#2D3446]">
            <label className="text-[11px] text-neutral-400 font-bold block mb-2">학생 검색 (이름 또는 학번)</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input 
                type="text" 
                value={searchUserQuery} 
                onChange={(e) => setSearchUserQuery(e.target.value)} 
                placeholder="이름이나 학번 검색 후 선택하면 자동 입력됩니다" 
                className="w-full bg-[#161B28] border border-[#333538] text-sm text-neutral-200 rounded-lg pl-9 pr-4 py-3 outline-none focus:border-amber-500 transition placeholder:text-neutral-600 font-medium" 
              />
            </div>
            {searchResults.length > 0 && (
              <ul className="absolute z-30 w-full left-0 mt-2 bg-[#1E1F22] border border-[#333538] rounded-xl max-h-48 overflow-y-auto custom-scrollbar shadow-2xl">
                {searchResults.map(user => (
                  <li 
                    key={user.student_id} 
                    onClick={() => handleSelectStudent(user)} 
                    className="px-4 py-3 border-b border-[#333538]/50 hover:bg-[#282A2C] cursor-pointer flex justify-between items-center group transition"
                  >
                    <span className="font-bold text-neutral-100">
                      {user.class_name ? `[${user.grade}학년/${user.class_name}반] ` : ''}{user.name} <span className="text-neutral-500 text-xs font-medium">({user.student_id})</span>
                    </span>
                    <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-md border border-blue-500/20 group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-500 transition">
                      선택
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4 relative z-10">
            <div className="col-span-2 md:col-span-2">
              <label className="text-[11px] text-neutral-400 font-bold block mb-1.5 ml-1">소속</label>
              <input 
                type="text" value={studentInfo.department} onChange={e=>setStudentInfo({...studentInfo, department: e.target.value})}
                className="w-full bg-[#0B0F19] border border-[#2D3446] rounded-xl p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition" 
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 font-bold block mb-1.5 ml-1">학년</label>
              <select value={studentInfo.grade} onChange={e=>setStudentInfo({...studentInfo, grade: e.target.value})} className="w-full bg-[#0B0F19] border border-[#2D3446] rounded-xl p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer">
                <option value="">선택</option>
                {['1', '2', '3', '4'].map(g => <option key={g} value={g}>{g}학년</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-neutral-400 font-bold block mb-1.5 ml-1">반</label>
              <select value={studentInfo.className} onChange={e=>setStudentInfo({...studentInfo, className: e.target.value})} className="w-full bg-[#0B0F19] border border-[#2D3446] rounded-xl p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer">
                <option value="">선택</option>
                {['A', 'B', 'Y'].map(c => <option key={c} value={c}>{c}반</option>)}
              </select>
            </div>
            <div className="col-span-1 md:col-span-1">
              <label className="text-[11px] text-neutral-400 font-bold block mb-1.5 ml-1">성명</label>
              <input 
                type="text" placeholder="예: 홍길동" value={studentInfo.name} onChange={e=>setStudentInfo({...studentInfo, name: e.target.value})}
                className="w-full bg-[#0B0F19] border border-[#2D3446] rounded-xl p-3 text-sm text-white font-bold outline-none focus:border-amber-500 transition" 
              />
            </div>
            <div className="col-span-2 md:col-span-5 border-t border-[#2D3446] mt-2 pt-4">
              <label className="text-[11px] text-neutral-400 font-bold block mb-1.5 ml-1">학번</label>
              <input 
                type="text" placeholder="예: 2024108000" value={studentInfo.studentId} onChange={e=>setStudentInfo({...studentInfo, studentId: e.target.value})}
                className="w-full bg-[#0B0F19] border border-[#2D3446] rounded-xl p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition" 
              />
            </div>
          </div>
        </section>

        {/* 2. 결석 사유 */}
        <section className="bg-[#161B28] border border-[#2D3446] p-6 rounded-3xl shadow-sm relative z-10">
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs font-bold border border-blue-500/30 shrink-0">2</span>
            결석 사유 선택
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {REASONS.map((r) => {
              const isSelected = reason === r.id;
              return (
                <label 
                  key={r.id} 
                  className={`flex flex-col p-4 rounded-xl border cursor-pointer transition-all duration-200
                    ${isSelected ? 'bg-amber-500/10 border-amber-500' : 'bg-[#0B0F19] border-[#2D3446] hover:border-neutral-600'}
                  `}
                >
                  <div className="flex items-start gap-3">
                    <input 
                      type="radio" name="reason" value={r.id} 
                      checked={isSelected} onChange={(e) => setReason(e.target.value)}
                      className="mt-1 w-4 h-4 accent-amber-500 shrink-0"
                    />
                    <div className="flex flex-col gap-1.5">
                      <span className={`text-[13px] md:text-sm font-bold leading-snug break-keep ${isSelected ? 'text-amber-400' : 'text-neutral-300'}`}>
                        {r.id}. {r.text}
                      </span>
                      {isSelected && (
                        <span className="text-[11px] font-medium text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded w-fit border border-blue-500/20 mt-1">
                          증빙 서류: {r.doc}
                        </span>
                      )}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* 3. 결석 기간 및 과목 */}
        <section className="bg-[#161B28] border border-[#2D3446] p-6 rounded-3xl shadow-sm relative z-10">
          <h2 className="text-lg font-bold text-white mb-5 flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs font-bold border border-blue-500/30 shrink-0">3</span>
            결석 기간 및 과목 입력
          </h2>
          
          <div className="mb-6 bg-[#0B0F19] p-4 rounded-xl border border-[#2D3446]">
            <label className="block text-[11px] font-bold text-neutral-400 mb-2">결석 기간</label>
            <div className="flex items-center gap-3">
              <input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} className="flex-1 bg-[#161B28] border border-[#333538] rounded-xl p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer"/>
              <span className="text-neutral-500 font-bold">~</span>
              <input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)} className="flex-1 bg-[#161B28] border border-[#333538] rounded-xl p-3 text-sm text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer"/>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-end mb-3">
              <label className="block text-[11px] font-bold text-neutral-400 ml-1">결석 과목 정보 (시간표 참조)</label>
              <button onClick={handleAddSubject} className="text-[11px] font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 px-3 py-1.5 rounded-lg border border-blue-500/30 transition flex items-center gap-1">
                <Plus size={14} /> 과목 추가
              </button>
            </div>
            
            <div className="space-y-3">
              {subjects.map((sub, index) => (
                <div key={sub.id} className="bg-[#0B0F19] border border-[#2D3446] rounded-xl p-4 flex flex-col md:flex-row gap-3 relative group">
                  <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <span className="text-[10px] text-neutral-500 block mb-1 font-bold">과목명</span>
                      <input type="text" placeholder="예: 조명실습" value={sub.name} onChange={e => handleSubjectChange(sub.id, 'name', e.target.value)} className="w-full bg-[#161B28] border border-[#333538] rounded-lg p-2.5 text-sm text-white font-medium outline-none focus:border-amber-500 transition"/>
                    </div>
                    <div>
                      <span className="text-[10px] text-neutral-500 block mb-1 font-bold">담당교수</span>
                      <input type="text" placeholder="예: 홍길동" value={sub.professor} onChange={e => handleSubjectChange(sub.id, 'professor', e.target.value)} className="w-full bg-[#161B28] border border-[#333538] rounded-lg p-2.5 text-sm text-white font-medium outline-none focus:border-amber-500 transition"/>
                    </div>
                    <div>
                      <span className="text-[10px] text-neutral-500 block mb-1 font-bold">수업일</span>
                      <input type="date" value={sub.date} onChange={e => handleSubjectChange(sub.id, 'date', e.target.value)} className="w-full bg-[#161B28] border border-[#333538] rounded-lg p-2.5 text-sm text-white font-medium outline-none focus:border-amber-500 transition cursor-pointer"/>
                    </div>
                    <div>
                      <span className="text-[10px] text-neutral-500 block mb-1 font-bold">수업시간</span>
                      <input type="text" placeholder="예: 09:00~11:50" value={sub.time} onChange={e => handleSubjectChange(sub.id, 'time', e.target.value)} className="w-full bg-[#161B28] border border-[#333538] rounded-lg p-2.5 text-sm text-white font-medium outline-none focus:border-amber-500 transition"/>
                    </div>
                  </div>
                  {subjects.length > 1 && (
                    <button onClick={() => handleRemoveSubject(sub.id)} className="w-full md:w-10 h-10 mt-auto bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20 rounded-lg flex items-center justify-center transition shrink-0">
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 하단 고정 문의처 푸터 */}
        <footer className="w-full text-center flex flex-col gap-1.5 opacity-80 pt-4">
          <p className="text-[13px] font-bold text-neutral-500 flex items-center justify-center gap-1.5 mb-1.5">
            <Phone className="w-4 h-4" /> 자세한 문의 및 상담
          </p>
          <p className="text-[13px] font-medium text-neutral-400">
            학과 사무실 : <a href="tel:031-740-1319" className="text-amber-500 hover:underline">031-740-1319</a>
          </p>
          <p className="text-[13px] font-medium text-neutral-400">
            실습 조교 : <a href="tel:010-5798-5338" className="text-amber-500 hover:underline">010-5798-5338</a>
          </p>
        </footer>

      </div>

      {/* 하단 고정 다운로드 버튼 */}
      <div className="fixed bottom-0 left-0 w-full bg-[#0B0F19]/90 backdrop-blur-md border-t border-[#2D3446] p-4 md:p-5 flex justify-center z-50">
        <button 
          onClick={handleDownloadHWP}
          disabled={isSubmitting}
          className="w-full max-w-3xl py-4 bg-amber-600 hover:bg-amber-500 text-white font-extrabold rounded-2xl transition shadow-[0_0_20px_rgba(217,119,6,0.3)] disabled:opacity-50 flex items-center justify-center gap-2 text-lg"
        >
          {isSubmitting ? '문서 생성 중...' : <><Download size={22} /> 작성된 출석인정허가원(HWPX) 다운로드</>}
        </button>
      </div>
    </div>
  );
}