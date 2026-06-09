"use client";
import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Search, User, AlertCircle, CheckCircle, 
  ChevronRight, CalendarDays, Phone, Info, Calendar
} from 'lucide-react';

export default function ReturnSurveyPage() {
  // 화면 단계: 'search'(검색) -> 'select'(동명이인 선택) -> 'survey'(설문) -> 'status_view'(결과 및 안내)
  const [step, setStep] = useState<'search' | 'select' | 'survey' | 'status_view'>('search');
  
  const [searchName, setSearchName] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [student, setStudent] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);

  // 설문 상태
  const [isReturning, setIsReturning] = useState<boolean | null>(null);
  const [subIntention, setSubIntention] = useState<string>(''); 
  const [dropoutDate, setDropoutDate] = useState<string>(''); // 자퇴 예정일

  // 커스텀 알림창 상태
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: React.ReactNode | string, onConfirm?: () => void }>({ show: false, message: '' });

  const showAlert = (message: React.ReactNode | string, onConfirm?: () => void) => {
    setCustomAlert({ show: true, message, onConfirm });
  };

  // 모달 스크롤 방지
  useEffect(() => {
    if (customAlert.show) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show]);

  // 1. 이름으로 검색
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchName.trim()) return showAlert('이름을 입력해주세요.');

    setIsLoading(true);
    const { data, error } = await supabase
      .from('return_students')
      .select('*')
      .eq('name', searchName.trim());
    setIsLoading(false);

    if (error) {
      console.error(error);
      return showAlert('검색 중 오류가 발생했습니다.');
    }

    if (!data || data.length === 0) {
      return showAlert(<>입력하신 이름으로 등록된 복학 대상자가 없습니다.<br/>학과 사무실로 문의해주세요.</>);
    }

    if (data.length === 1) {
      checkStudentStatus(data[0]);
    } else {
      setSearchResults(data);
      setStep('select');
    }
  };

  // 2. 동명이인 중 본인 선택
  const handleSelectStudent = (selected: any) => {
    checkStudentStatus(selected);
  };

  // 학생 상태에 따라 화면 분기 (이미 제출했는지 여부)
  const checkStudentStatus = (studentData: any) => {
    setStudent(studentData);
    if (studentData.intention) {
      // 이미 답변한 학생은 안내 화면으로 바로 이동
      setDropoutDate(studentData.dropout_date || '');
      setStep('status_view');
    } else {
      // 답변하지 않은 학생은 설문 진행
      setStep('survey');
    }
  };

  // 3. 최종 답변 제출
  const handleSubmit = async () => {
    if (isReturning === null) return showAlert('복학 여부를 선택해주세요.');
    
    let finalIntention = '';
    if (isReturning) {
      finalIntention = '복학예정';
    } else {
      if (student.can_extend_leave) {
        finalIntention = '휴학연장';
      } else {
        if (!subIntention) return showAlert('휴학 연장이 불가능합니다. 하위 선택지를 골라주세요.');
        finalIntention = subIntention; 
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
      showAlert('제출 중 오류가 발생했습니다. 다시 시도해주세요.');
    } else {
      // 업데이트된 정보를 반영하고 결과 화면으로 이동
      setStudent({ ...student, intention: finalIntention });
      setStep('status_view');
    }
  };

  // 4. 자퇴 예정일 저장
  const handleSaveDropoutDate = async () => {
    if (!dropoutDate) return showAlert('자퇴 접수 예정일을 선택해주세요.');
    
    setIsLoading(true);
    const { error } = await supabase
      .from('return_students')
      .update({ dropout_date: dropoutDate })
      .eq('id', student.id);
    setIsLoading(false);

    if (error) {
      showAlert('예정일 저장 중 오류가 발생했습니다.');
    } else {
      setStudent({ ...student, dropout_date: dropoutDate });
      showAlert('자퇴 접수 예정일이 저장되었습니다.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-neutral-200 flex flex-col items-center justify-center p-4 md:p-6 font-sans selection:bg-amber-500/30 relative">
      
      {/* 커스텀 팝업 모달 */}
      {customAlert.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#161B28] border border-[#2D3446] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 bg-amber-500/20 border border-amber-500/50 rounded-full flex items-center justify-center mb-4 text-amber-500">
              <Info className="w-6 h-6" />
            </div>
            <div className="text-sm text-neutral-200 mb-6 leading-relaxed break-keep font-medium">
              {customAlert.message}
            </div>
            <button 
              onClick={() => {
                const onConfirm = customAlert.onConfirm;
                setCustomAlert({ show: false, message: '' });
                if (onConfirm) onConfirm();
              }} 
              className="w-full py-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition shadow-lg shadow-amber-900/20"
            >
              확인
            </button>
          </div>
        </div>
      )}

      <div className="w-full max-w-md bg-[#161B28] border border-[#2D3446] rounded-3xl shadow-2xl overflow-hidden flex flex-col mb-6">
        
        {/* 🔥 상단 헤더: 로고 크기 조정 및 중복 텍스트 제거 */}
        <div className="bg-[#0B0F19] p-6 md:p-8 text-center border-b border-[#2D3446] flex flex-col items-center justify-center">
          <img 
            src="/logo_photo.png" 
            alt="학과 로고" 
            className="h-10 md:h-12 w-auto mx-auto mb-3 object-contain" 
          />
          <p className="text-base text-amber-400 font-bold">2026학년도 2학기 복학 의사 조사</p>
        </div>

        <div className="p-6 md:p-8 flex-1 flex flex-col justify-center">
          
          {/* STEP 1: 이름 검색 */}
          {step === 'search' && (
            <form onSubmit={handleSearch} className="flex flex-col gap-6 animate-in fade-in duration-500">
              <div className="text-center mb-2">
                <h2 className="text-xl font-bold text-neutral-100">본인 확인</h2>
                {/* 🔥 깔끔한 줄바꿈 및 폰트 색상(가독성) 개선 */}
                <p className="text-[13px] text-neutral-400 mt-3 break-keep leading-relaxed font-medium">
                  원활한 2026학년도 2학기 학사 일정을 위해<br/>
                  복학 대상자 분들의 복학 여부를 조사하고 있습니다.
                </p>
              </div>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                <input 
                  type="text" 
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  placeholder="이름 입력 (예: 홍길동)"
                  className="w-full bg-[#0B0F19] border border-[#2D3446] rounded-xl pl-12 pr-4 py-4 text-neutral-200 font-medium placeholder:text-neutral-500 focus:outline-none focus:border-amber-500 transition"
                  autoFocus
                />
              </div>
              <button 
                type="submit" 
                disabled={isLoading}
                className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl py-4 flex items-center justify-center gap-2 transition disabled:opacity-50 shadow-lg shadow-amber-900/20"
              >
                {isLoading ? '조회 중...' : <><Search size={18} /> 조회하기</>}
              </button>
            </form>
          )}

          {/* STEP 2: 동명이인 선택 */}
          {step === 'select' && (
            <div className="flex flex-col gap-5 animate-in slide-in-from-right-4 duration-300">
              <div className="text-center mb-2">
                <h2 className="text-xl font-bold text-neutral-100">동명이인 확인</h2>
                <p className="text-[13px] text-neutral-400 mt-3 break-keep font-medium leading-relaxed">
                  입력하신 이름으로 여러 명이 검색되었습니다.<br/>
                  본인의 학번을 선택해주세요.
                </p>
              </div>
              <div className="space-y-3">
                {searchResults.map((res) => (
                  <button 
                    key={res.id} 
                    onClick={() => handleSelectStudent(res)}
                    className="w-full bg-[#0B0F19] hover:bg-[#1A2035] border border-[#2D3446] p-4 rounded-xl flex items-center justify-between transition group text-left"
                  >
                    <div>
                      <div className="font-bold text-neutral-100 text-lg">{res.name}</div>
                      <div className="text-sm text-neutral-400 mt-1.5 font-medium">
                        {res.department} {res.grade}학년 {res.class_name}반<br/>
                        <span className="text-blue-400 font-medium mt-1 inline-block">학번: {res.student_id}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-neutral-500 group-hover:text-amber-500 transition" />
                  </button>
                ))}
              </div>
              <button onClick={() => setStep('search')} className="mt-2 text-sm font-medium text-neutral-400 hover:text-neutral-200 underline underline-offset-4 text-center w-full transition">
                이름 다시 검색하기
              </button>
            </div>
          )}

          {/* STEP 3: 설문 진행 */}
          {step === 'survey' && student && (
            <div className="flex flex-col gap-6 animate-in slide-in-from-right-4 duration-300">
              
              {/* 내 정보 요약 카드 */}
              <div className="bg-[#0B0F19] border border-[#2D3446] rounded-xl p-5 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 h-full bg-amber-500"></div>
                <div className="flex justify-between items-start mb-2">
                  <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded border border-amber-500/20">복학 대상자</span>
                </div>
                <div className="text-xl font-extrabold text-white mb-4">{student.name} <span className="text-sm font-medium text-neutral-400 ml-1">학생</span></div>
                
                <div className="text-[13px] text-neutral-300 flex flex-col gap-2.5 font-medium">
                  <div className="flex items-center gap-2">
                    <span className="text-neutral-500 w-14 shrink-0">소속/반</span> 
                    <span className="text-neutral-200">{student.department} {student.grade}학년 {student.class_name}반</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-neutral-500 w-14 shrink-0">학번</span> 
                    <span className="text-neutral-200">{student.student_id}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-neutral-500 w-14 shrink-0">휴학구분</span> 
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
                <h2 className="text-xl font-extrabold text-neutral-100 leading-snug">
                  2026학년도 2학기에<br/>복학 하시겠습니까?
                </h2>
              </div>

              {/* 복학 여부 1차 선택 버튼 */}
              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => { setIsReturning(true); setSubIntention(''); }}
                  className={`py-5 rounded-xl border text-sm font-bold transition flex flex-col items-center gap-2
                    ${isReturning === true ? 'bg-blue-500/20 border-blue-500 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.15)]' : 'bg-[#0B0F19] border-[#2D3446] text-neutral-400 hover:bg-[#1A2035]'}`}
                >
                  <CheckCircle size={22} className={isReturning === true ? "text-blue-400" : "text-neutral-500"}/>
                  네, 복학합니다
                </button>
                <button 
                  onClick={() => setIsReturning(false)}
                  className={`py-5 rounded-xl border text-sm font-bold transition flex flex-col items-center gap-2
                    ${isReturning === false ? 'bg-red-500/20 border-red-500 text-red-400 shadow-[0_0_15px_rgba(239,68,68,0.15)]' : 'bg-[#0B0F19] border-[#2D3446] text-neutral-400 hover:bg-[#1A2035]'}`}
                >
                  <AlertCircle size={22} className={isReturning === false ? "text-red-400" : "text-neutral-500"}/>
                  아니요, 안 합니다
                </button>
              </div>

              {/* 복학 안 함 선택 시 하위 로직 */}
              {isReturning === false && (
                <div className="mt-2 animate-in fade-in slide-in-from-top-2 duration-300">
                  {student.can_extend_leave ? (
                    <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-5 flex gap-3 text-sm text-green-400 leading-relaxed font-medium">
                      <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <div>
                        학생분은 아직 휴학 연장 가능 기간이 남아있습니다.<br/>
                        이대로 제출하시면 <strong>[휴학 연장]</strong>으로 자동 처리됩니다.
                      </div>
                    </div>
                  ) : (
                    <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-5 flex flex-col gap-4">
                      <div className="flex gap-3 text-sm text-red-400 leading-relaxed font-medium pb-4 border-b border-red-500/20">
                        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                        <div>휴학 기간 연장이 불가능합니다.<br/>아래 선택지 중 현재 계획을 선택해주세요.</div>
                      </div>
                      <div className="flex flex-col gap-2.5">
                        {['자퇴예정', '제적예정', '고민중'].map(opt => (
                          <label key={opt} className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition
                            ${subIntention === opt ? 'bg-red-500/20 border-red-500 text-white' : 'bg-[#0B0F19] border-[#2D3446] text-neutral-400 hover:border-neutral-500'}`}>
                            <input 
                              type="radio" 
                              name="subIntention" 
                              value={opt} 
                              checked={subIntention === opt} 
                              onChange={() => setSubIntention(opt)}
                              className="w-4 h-4 accent-red-500 bg-[#0B0F19] border-neutral-600"
                            />
                            <span className="font-bold text-[13px]">{opt}</span>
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
                className="w-full mt-4 bg-neutral-200 hover:bg-white text-[#131314] font-extrabold rounded-xl py-4 transition disabled:opacity-50 disabled:bg-[#2D3446] disabled:text-neutral-500 shadow-lg"
              >
                {isLoading ? '처리 중...' : '최종 답변 제출하기'}
              </button>
            </div>
          )}

          {/* STEP 4: 결과 및 안내 화면 (재진입 시에도 보임) */}
          {step === 'status_view' && student && (
            <div className="flex flex-col gap-6 animate-in zoom-in-95 duration-500">
              
              <div className="text-center pb-2">
                <div className="w-16 h-16 bg-green-500/20 border border-green-500/50 rounded-full flex items-center justify-center mb-4 mx-auto">
                  <CheckCircle className="w-8 h-8 text-green-500" />
                </div>
                <h2 className="text-xl font-extrabold text-white mb-2">답변이 완료되었습니다</h2>
                <p className="text-sm font-medium text-neutral-400">
                  {student.name} 학생의 현재 답변 상태입니다.
                </p>
              </div>

              {/* 상태 뱃지 */}
              <div className="bg-[#0B0F19] border border-[#2D3446] rounded-xl p-5 text-center">
                <span className="text-neutral-400 text-[13px] font-medium block mb-2">제출된 복학 의사</span>
                <span className="text-lg font-extrabold text-amber-400 bg-amber-500/10 px-4 py-1.5 rounded-lg border border-amber-500/30 inline-block">
                  {student.intention}
                </span>
              </div>

              {/* 결과별 맞춤형 안내문 */}
              <div className="bg-[#1A2035]/50 border border-blue-500/30 rounded-xl p-5 flex flex-col gap-3">
                <h3 className="text-sm font-bold text-blue-400 flex items-center gap-2 mb-1">
                  <Info className="w-4 h-4" /> 이후 진행 절차 안내
                </h3>
                
                {student.intention === '복학예정' && (
                  <div className="text-[13px] text-neutral-300 leading-relaxed font-medium">
                    온라인 복학 신청 기간 내에 반드시 복학 신청을 완료하셔야 합니다.<br/><br/>
                    <strong className="text-white">👉 온라인 복학 신청 방법:</strong><br/>
                    [신구대학교 종합정보시스템] 로그인 ➔ [학적] 메뉴 ➔ [복학신청] 진행
                  </div>
                )}

                {student.intention === '휴학연장' && (
                  <div className="text-[13px] text-neutral-300 leading-relaxed font-medium">
                    휴학 기간 연장이 가능합니다. 연장을 원하시는 경우 정해진 연장 신청 기간 내에 처리해주시기 바랍니다.<br/><br/>
                    <span className="text-amber-400 font-bold">⚠️ 주의:</span> 휴학 연장 처리를 위해서는 <strong>학과 사무실 방문이 필수적</strong>입니다. 반드시 기한 내에 방문해 주세요.
                  </div>
                )}

                {student.intention === '자퇴예정' && (
                  <div className="text-[13px] text-neutral-300 leading-relaxed font-medium flex flex-col gap-4">
                    <div>
                      자퇴 절차를 진행하기 위해서는 원서 작성 및 상담을 위해 <strong>학과 사무실 방문이 필수적</strong>입니다.
                    </div>
                    
                    <div className="bg-[#0B0F19] p-4 rounded-xl border border-[#2D3446]">
                      <label className="block text-xs font-bold text-amber-500 mb-2">자퇴 접수(사무실 방문) 예정일 선택</label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                          <input 
                            type="date" 
                            value={dropoutDate}
                            onChange={e => setDropoutDate(e.target.value)}
                            className="w-full bg-[#161B28] border border-[#333538] rounded-lg pl-9 pr-3 py-2.5 text-sm text-neutral-200 outline-none focus:border-amber-500 transition"
                          />
                        </div>
                        <button 
                          onClick={handleSaveDropoutDate}
                          disabled={isLoading}
                          className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-4 rounded-lg transition disabled:opacity-50 whitespace-nowrap"
                        >
                          저장
                        </button>
                      </div>
                      <p className="text-[10px] text-neutral-500 mt-2">일정을 선택하고 저장 버튼을 눌러주세요.</p>
                    </div>
                  </div>
                )}

                {(student.intention === '제적예정' || student.intention === '고민중') && (
                  <div className="text-[13px] text-neutral-300 leading-relaxed font-medium">
                    결정이 완료되거나 절차 진행을 원하실 경우, 기한 내에 학과 사무실로 연락 및 방문해 주시기 바랍니다.
                  </div>
                )}

              </div>

            </div>
          )}

        </div>
      </div>

      {/* 🔥 하단 고정 문의처 푸터 */}
      <footer className="w-full max-w-md text-center flex flex-col gap-1.5 opacity-80 mt-2 pb-6">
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
  );
}