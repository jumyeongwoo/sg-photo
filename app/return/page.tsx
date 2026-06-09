"use client";
import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Search, User, GraduationCap, AlertCircle, CheckCircle, 
  ChevronRight, CalendarDays
} from 'lucide-react';

export default function ReturnSurveyPage() {
  // 화면 단계: 'search'(검색) -> 'select'(동명이인 선택) -> 'survey'(설문) -> 'complete'(완료)
  const [step, setStep] = useState<'search' | 'select' | 'survey' | 'complete'>('search');
  
  const [searchName, setSearchName] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [student, setStudent] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);

  // 설문 상태
  const [isReturning, setIsReturning] = useState<boolean | null>(null);
  const [subIntention, setSubIntention] = useState<string>(''); 

  // 1. 이름으로 검색
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchName.trim()) return alert('이름을 입력해주세요.');

    setIsLoading(true);
    const { data, error } = await supabase
      .from('return_students')
      .select('*')
      .eq('name', searchName.trim());

    setIsLoading(false);

    if (error) {
      console.error(error);
      alert('검색 중 오류가 발생했습니다.');
      return;
    }

    if (!data || data.length === 0) {
      alert('입력하신 이름으로 등록된 복학 대상자가 없습니다.\n학과 사무실로 문의해주세요.');
      return;
    }

    if (data.length === 1) {
      // 1명만 검색되면 바로 설문으로 이동
      setStudent(data[0]);
      setStep('survey');
    } else {
      // 동명이인이면 선택 창으로 이동
      setSearchResults(data);
      setStep('select');
    }
  };

  // 2. 동명이인 중 본인 선택
  const handleSelectStudent = (selected: any) => {
    setStudent(selected);
    setStep('survey');
  };

  // 3. 최종 제출
  const handleSubmit = async () => {
    if (isReturning === null) return alert('복학 여부를 선택해주세요.');
    
    let finalIntention = '';
    
    if (isReturning) {
      finalIntention = '복학예정';
    } else {
      if (student.can_extend_leave) {
        finalIntention = '휴학연장';
      } else {
        if (!subIntention) return alert('휴학 연장이 불가능합니다. 하위 선택지를 골라주세요.');
        finalIntention = subIntention; // 자퇴예정, 제적예정, 고민중
      }
    }

    setIsLoading(true);
    const { error } = await supabase
      .from('return_students')
      .update({ intention: finalIntention, updated_at: new Date() })
      .eq('id', student.id);
      
    setIsLoading(false);

    if (error) {
      console.error(error);
      alert('제출 중 오류가 발생했습니다. 다시 시도해주세요.');
    } else {
      setStep('complete');
    }
  };

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200 flex flex-col items-center justify-center p-4 font-sans selection:bg-amber-500/30">
      
      <div className="w-full max-w-md bg-[#1E1F22] border border-[#333538] rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        
        {/* 상단 헤더 */}
        <div className="bg-[#18191B] p-6 text-center border-b border-[#333538]">
          <GraduationCap className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-white tracking-tight">신구대학교 사진영상콘텐츠학과</h1>
          <p className="text-sm text-gray-400 mt-1">2026학년도 2학기 복학 의사 조사</p>
        </div>

        <div className="p-6 md:p-8 flex-1">
          {/* STEP 1: 이름 검색 */}
          {step === 'search' && (
            <form onSubmit={handleSearch} className="flex flex-col gap-6 animate-in fade-in zoom-in duration-300">
              <div className="text-center mb-2">
                <h2 className="text-lg font-bold text-gray-100">본인 확인</h2>
                <p className="text-xs text-gray-500 mt-2 break-keep leading-relaxed">
                  원활한 2026학년도 2학기 학사 일정을 위해 복학 대상자 분들의 복학 여부를 조사하고 있습니다. 이름을 입력해주세요.
                </p>
              </div>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                <input 
                  type="text" 
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  placeholder="이름을 입력하세요 (예: 홍길동)"
                  className="w-full bg-[#131314] border border-[#333538] rounded-xl pl-12 pr-4 py-4 text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition"
                  autoFocus
                />
              </div>
              <button 
                type="submit" 
                disabled={isLoading}
                className="w-full bg-amber-500 hover:bg-amber-400 text-[#131314] font-extrabold rounded-xl py-4 flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {isLoading ? '검색 중...' : <><Search size={18} /> 조회하기</>}
              </button>
            </form>
          )}

          {/* STEP 2: 동명이인 선택 */}
          {step === 'select' && (
            <div className="flex flex-col gap-4 animate-in slide-in-from-right-4 duration-300">
              <div className="text-center mb-2">
                <h2 className="text-lg font-bold text-gray-100">동명이인 확인</h2>
                <p className="text-xs text-gray-500 mt-2">입력하신 이름으로 여러 명이 검색되었습니다.<br/>본인의 학번을 선택해주세요.</p>
              </div>
              <div className="space-y-3">
                {searchResults.map((res) => (
                  <button 
                    key={res.id} 
                    onClick={() => handleSelectStudent(res)}
                    className="w-full bg-[#131314] hover:bg-[#282A2C] border border-[#333538] p-4 rounded-xl flex items-center justify-between transition group text-left"
                  >
                    <div>
                      <div className="font-bold text-gray-200 text-lg">{res.name}</div>
                      {/* 🔥 학년, 반 정보 추가 */}
                      <div className="text-sm text-gray-500 mt-1">
                        {res.department} {res.grade}학년 {res.class_name}반 | 학번: <span className="text-blue-400 font-medium">{res.student_id}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-600 group-hover:text-amber-500 transition" />
                  </button>
                ))}
              </div>
              <button onClick={() => setStep('search')} className="mt-4 text-sm text-gray-500 hover:text-gray-300 underline underline-offset-4 text-center w-full">
                이름 다시 검색하기
              </button>
            </div>
          )}

          {/* STEP 3: 설문 진행 */}
          {step === 'survey' && student && (
            <div className="flex flex-col gap-6 animate-in slide-in-from-right-4 duration-300">
              
              {/* 내 정보 요약 카드 */}
              <div className="bg-[#131314] border border-[#333538] rounded-xl p-5 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 h-full bg-amber-500"></div>
                <div className="flex justify-between items-start mb-1">
                  <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">복학 대상자</span>
                </div>
                <div className="text-xl font-extrabold text-white mb-2">{student.name} <span className="text-sm font-medium text-gray-500 ml-1">학생</span></div>
                
                {/* 🔥 소속/학년/반 및 등록휴학 여부 표시 */}
                <div className="text-sm text-gray-400 flex flex-col gap-2 mt-3">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600 font-medium w-14 shrink-0">소속/반</span> 
                    <span className="text-gray-200">{student.department} {student.grade}학년 {student.class_name}반</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600 font-medium w-14 shrink-0">학번</span> 
                    <span className="text-gray-200 font-medium">{student.student_id}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600 font-medium w-14 shrink-0">휴학구분</span> 
                    {student.is_registered_leave ? (
                      <span className="text-blue-400 font-bold bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20 text-xs">등록휴학</span>
                    ) : (
                      <span className="text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 text-xs">미등록휴학</span>
                    )}
                  </div>
                </div>
              </div>

              {/* 메인 질문 */}
              <div className="mt-2 text-center">
                <CalendarDays className="w-8 h-8 text-blue-400 mx-auto mb-3" />
                <h2 className="text-xl font-extrabold text-gray-100 leading-snug">
                  2026학년도 2학기에<br/>복학 하시겠습니까?
                </h2>
              </div>

              {/* 복학 여부 1차 선택 버튼 */}
              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => { setIsReturning(true); setSubIntention(''); }}
                  className={`py-4 rounded-xl border text-sm font-bold transition flex flex-col items-center gap-2
                    ${isReturning === true ? 'bg-blue-500/20 border-blue-500 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.15)]' : 'bg-[#131314] border-[#333538] text-gray-400 hover:bg-[#282A2C]'}`}
                >
                  <CheckCircle size={20} className={isReturning === true ? "text-blue-400" : "text-gray-600"}/>
                  네, 복학하겠습니다
                </button>
                <button 
                  onClick={() => setIsReturning(false)}
                  className={`py-4 rounded-xl border text-sm font-bold transition flex flex-col items-center gap-2
                    ${isReturning === false ? 'bg-red-500/20 border-red-500 text-red-400 shadow-[0_0_15px_rgba(239,68,68,0.15)]' : 'bg-[#131314] border-[#333538] text-gray-400 hover:bg-[#282A2C]'}`}
                >
                  <AlertCircle size={20} className={isReturning === false ? "text-red-400" : "text-gray-600"}/>
                  아니요, 하지 않습니다
                </button>
              </div>

              {/* 복학 안 함 선택 시 하위 로직 */}
              {isReturning === false && (
                <div className="mt-2 animate-in fade-in slide-in-from-top-2 duration-300">
                  {student.can_extend_leave ? (
                    <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-4 flex gap-3 text-sm text-green-400 leading-relaxed">
                      <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <div>학생분은 아직 휴학 연장 가능 기간이 남아있습니다. 이대로 제출하시면 <strong>[휴학 연장]</strong>으로 자동 처리됩니다.</div>
                    </div>
                  ) : (
                    <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-5 flex flex-col gap-4">
                      <div className="flex gap-3 text-sm text-red-400 leading-relaxed font-medium pb-4 border-b border-red-500/20">
                        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                        <div>휴학 기간 연장이 불가능합니다.<br/>아래 선택지 중 현재 계획을 선택해주세요.</div>
                      </div>
                      <div className="flex flex-col gap-2">
                        {['자퇴예정', '제적예정', '고민중'].map(opt => (
                          <label key={opt} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition
                            ${subIntention === opt ? 'bg-red-500/20 border-red-500 text-white' : 'bg-[#131314] border-[#333538] text-gray-400 hover:border-gray-600'}`}>
                            <input 
                              type="radio" 
                              name="subIntention" 
                              value={opt} 
                              checked={subIntention === opt} 
                              onChange={() => setSubIntention(opt)}
                              className="w-4 h-4 accent-red-500 bg-[#131314] border-gray-600"
                            />
                            <span className="font-bold text-sm">{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button 
                onClick={handleSubmit}
                disabled={isLoading || isReturning === null || (isReturning === false && !student.can_extend_leave && !subIntention)}
                className="w-full mt-4 bg-gray-100 hover:bg-white text-[#131314] font-extrabold rounded-xl py-4 transition disabled:opacity-50 disabled:bg-[#282A2C] disabled:text-gray-500"
              >
                {isLoading ? '처리 중...' : '최종 답변 제출하기'}
              </button>
            </div>
          )}

          {/* STEP 4: 완료 */}
          {step === 'complete' && (
            <div className="flex flex-col items-center justify-center text-center py-8 animate-in zoom-in-95 duration-500">
              <div className="w-20 h-20 bg-green-500/20 border border-green-500/50 rounded-full flex items-center justify-center mb-6">
                <CheckCircle className="w-10 h-10 text-green-500" />
              </div>
              <h2 className="text-2xl font-extrabold text-white mb-3">응답이 완료되었습니다</h2>
              <p className="text-sm text-gray-400 leading-relaxed mb-8 break-keep">
                복학 의사 조사에 참여해 주셔서 감사합니다.<br/>제출하신 정보는 학사 관리에 안전하게 활용됩니다.
              </p>
              <button 
                onClick={() => window.location.href = '/'}
                className="w-full bg-[#282A2C] hover:bg-[#333538] border border-[#333538] text-white font-bold rounded-xl py-3.5 transition"
              >
                처음으로 돌아가기
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}