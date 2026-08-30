"use client";
import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { 
  Search, User, AlertCircle, CheckCircle,
  ChevronRight, CalendarDays, Info, Calendar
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
  const [notReturnReason, setNotReturnReason] = useState<string>(''); // 복학 안 함 사유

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
    if (isReturning === false && !notReturnReason.trim()) return showAlert('복학하지 않는 사유를 입력해주세요.');

    let finalIntention = '';
    if (isReturning) {
      finalIntention = '복학예정';
    } else {
      if (student.can_extend_leave) {
        finalIntention = '휴학연장';
      } else {
        if (!subIntention) return showAlert('휴학 연장이 불가능합니다. 하위 선택지를 골라주세요.');
        if (subIntention === '자퇴예정' && !dropoutDate) return showAlert('자퇴 예정일을 선택해주세요.');
        finalIntention = subIntention;
      }
    }

    setIsLoading(true);
    const updatePayload: any = { intention: finalIntention, updated_at: new Date(), reason: notReturnReason.trim() || null };
    if (finalIntention === '자퇴예정' && dropoutDate) updatePayload.dropout_date = dropoutDate;
    const { error } = await supabase
      .from('return_students')
      .update(updatePayload)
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
    <div className="min-h-screen bg-[#1B160F] text-neutral-200 flex flex-col items-center justify-center p-4 md:p-8 font-sans selection:bg-amber-500/30">

      {/* 커스텀 팝업 모달 */}
      {customAlert.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-[#241F18] border border-[#4A4030] rounded-2xl p-6 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/20 rounded-full flex items-center justify-center mb-4">
              <Info className="w-6 h-6 text-amber-400" />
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
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition"
            >
              확인
            </button>
          </div>
        </div>
      )}

      {/* 헤더 */}
      <div className="w-full max-w-2xl mb-6 text-center">
        <img src="/logo_photo.png" alt="학과 로고" className="h-10 w-auto mx-auto mb-4 opacity-90" />
        <h1 className="text-lg font-bold text-amber-400">2026학년도 2학기 복학 의사 조사</h1>
      </div>

      {/* 메인 카드 */}
      <div className="w-full max-w-2xl bg-[#241F18] border border-[#4A4030] rounded-2xl shadow-2xl overflow-hidden mb-6">
        <div className="p-6 md:p-10">

          {/* STEP 1: 이름 검색 */}
          {step === 'search' && (
            <form onSubmit={handleSearch} className="flex flex-col gap-6 max-w-md mx-auto">
              <div className="text-center">
                <h2 className="text-2xl font-bold text-neutral-100 mb-3">본인 확인</h2>
                <p className="text-sm text-neutral-400 leading-relaxed break-keep">
                  원활한 2026학년도 2학기 학사 일정을 위해<br/>
                  복학 대상자 분들의 복학 여부를 조사하고 있습니다.
                </p>
              </div>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500" />
                <input
                  type="text"
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  placeholder="이름 입력 (예: 홍길동)"
                  className="w-full bg-[#1B160F] border border-[#4A4030] rounded-xl pl-12 pr-4 py-3.5 text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-amber-500 transition"
                  autoFocus
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl py-3.5 flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {isLoading ? '조회 중...' : <><Search size={18} /> 조회하기</>}
              </button>
            </form>
          )}

          {/* STEP 2: 동명이인 선택 */}
          {step === 'select' && (
            <div className="flex flex-col gap-5 max-w-md mx-auto">
              <div className="text-center">
                <h2 className="text-2xl font-bold text-neutral-100 mb-3">동명이인 확인</h2>
                <p className="text-sm text-neutral-400 leading-relaxed break-keep">
                  입력하신 이름으로 여러 명이 검색되었습니다.<br/>본인의 학번을 선택해주세요.
                </p>
              </div>
              <div className="space-y-2.5">
                {searchResults.map((res) => (
                  <button
                    key={res.id}
                    onClick={() => handleSelectStudent(res)}
                    className="w-full bg-[#1B160F] hover:bg-[#362F24] border border-[#4A4030] p-4 rounded-xl flex items-center justify-between transition group text-left"
                  >
                    <div>
                      <div className="font-bold text-neutral-100 text-base">{res.name}</div>
                      <div className="text-sm text-neutral-400 mt-1">
                        {res.department} {res.grade}학년 {res.class_name}반 &middot; <span className="text-blue-400">학번: {res.student_id}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-neutral-600 group-hover:text-amber-500 transition" />
                  </button>
                ))}
              </div>
              <button onClick={() => setStep('search')} className="text-sm text-neutral-500 hover:text-neutral-300 underline underline-offset-4 text-center w-full transition">
                이름 다시 검색하기
              </button>
            </div>
          )}

          {/* STEP 3: 설문 진행 */}
          {step === 'survey' && student && (
            <div className="flex flex-col gap-6">

              {/* 내 정보 */}
              <div className="bg-[#1B160F] border border-[#4A4030] rounded-xl p-5 flex items-start gap-4">
                <div className="w-1 self-stretch bg-amber-500 rounded-full shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">복학 대상자</span>
                  </div>
                  <div className="text-xl font-extrabold text-white mb-3">{student.name} <span className="text-sm font-medium text-neutral-400">학생</span></div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 text-sm text-neutral-300">
                    <div className="flex gap-2"><span className="text-neutral-500 w-16 shrink-0">소속/반</span><span>{student.department} {student.grade}학년 {student.class_name}반</span></div>
                    <div className="flex gap-2"><span className="text-neutral-500 w-16 shrink-0">학번</span><span>{student.student_id}</span></div>
                    <div className="flex gap-2 items-center"><span className="text-neutral-500 w-16 shrink-0">휴학구분</span>
                      {student.is_registered_leave
                        ? <span className="text-blue-400 text-sm font-semibold">등록휴학</span>
                        : <span className="text-amber-400 text-sm font-semibold">미등록휴학</span>}
                    </div>
                  </div>
                </div>
              </div>

              {/* 메인 질문 */}
              <div className="text-center py-2">
                <CalendarDays className="w-8 h-8 text-blue-400 mx-auto mb-3" />
                <h2 className="text-xl font-extrabold text-neutral-100">2026학년도 2학기에<br/>복학 하시겠습니까?</h2>
              </div>

              {/* 복학 여부 선택 */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => { setIsReturning(true); setSubIntention(''); }}
                  className={`py-5 rounded-xl border text-sm font-bold transition flex flex-col items-center gap-2
                    ${isReturning === true ? 'bg-blue-500/20 border-blue-500 text-blue-300' : 'bg-[#1B160F] border-[#4A4030] text-neutral-400 hover:bg-[#362F24]'}`}
                >
                  <CheckCircle size={22} className={isReturning === true ? 'text-blue-400' : 'text-neutral-600'} />
                  네, 복학합니다
                </button>
                <button
                  onClick={() => setIsReturning(false)}
                  className={`py-5 rounded-xl border text-sm font-bold transition flex flex-col items-center gap-2
                    ${isReturning === false ? 'bg-red-500/20 border-red-500 text-red-300' : 'bg-[#1B160F] border-[#4A4030] text-neutral-400 hover:bg-[#362F24]'}`}
                >
                  <AlertCircle size={22} className={isReturning === false ? 'text-red-400' : 'text-neutral-600'} />
                  아니요, 안 합니다
                </button>
              </div>

              {/* 복학 안 함 하위 선택 */}
              {isReturning === false && (
                <div className="flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
                  {student.can_extend_leave ? (
                    <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 flex gap-3 text-sm text-green-400 leading-relaxed">
                      <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <div>휴학 연장 가능 기간이 남아있습니다.<br/>이대로 제출하시면 <strong>[휴학 연장]</strong>으로 자동 처리됩니다.</div>
                    </div>
                  ) : (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex flex-col gap-4">
                      <div className="flex gap-3 text-sm text-red-400 leading-relaxed pb-3 border-b border-red-500/20">
                        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                        <div><strong>휴학 기간 연장이 불가능합니다.</strong><br/>현재 계획을 선택해주세요.</div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {['자퇴예정', '제적예정', '미결정'].map(opt => (
                          <label key={opt} className={`flex items-center justify-center gap-2 p-3 rounded-xl border cursor-pointer transition text-sm font-bold
                            ${subIntention === opt ? 'bg-red-500/20 border-red-500 text-red-300' : 'bg-[#1B160F] border-[#4A4030] text-neutral-400 hover:bg-[#362F24]'}`}>
                            <input type="radio" name="subIntention" value={opt} checked={subIntention === opt} onChange={() => setSubIntention(opt)} className="hidden" />
                            {opt}
                          </label>
                        ))}
                      </div>
                      {subIntention === '자퇴예정' && (
                        <div className="flex flex-col gap-2 animate-in fade-in duration-200">
                          <label className="text-sm font-bold text-amber-400">자퇴 예정일을 선택해주세요 <span className="text-red-400">*</span></label>
                          <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                            <input type="date" value={dropoutDate} onChange={e => setDropoutDate(e.target.value)}
                              className="w-full bg-[#1B160F] border border-[#4A4030] rounded-lg pl-9 pr-3 py-2.5 text-sm text-neutral-200 outline-none focus:border-amber-500 transition" />
                          </div>
                          <p className="text-xs text-neutral-500">정확한 날짜는 이후 조교를 통해 연락 후 확정됩니다.</p>
                        </div>
                      )}
                    </div>
                  )}
                  {/* 사유 입력 (필수) */}
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-bold text-neutral-300">복학하지 않는 사유 <span className="text-red-400">*</span></label>
                    <textarea
                      value={notReturnReason}
                      onChange={e => setNotReturnReason(e.target.value)}
                      placeholder="사유를 간략하게 입력해주세요."
                      rows={3}
                      className="w-full bg-[#1B160F] border border-[#4A4030] rounded-xl px-4 py-3 text-sm text-neutral-200 placeholder:text-neutral-600 outline-none focus:border-amber-500 transition resize-none"
                    />
                  </div>
                </div>
              )}

              <button
                onClick={handleSubmit}
                disabled={isLoading || isReturning === null || (isReturning === false && !notReturnReason.trim()) || (isReturning === false && !student.can_extend_leave && !subIntention) || (subIntention === '자퇴예정' && !dropoutDate)}
                className="w-full bg-neutral-100 hover:bg-white text-[#1B160F] font-extrabold rounded-xl py-4 transition disabled:opacity-30 disabled:bg-[#4A4030] disabled:text-neutral-500"
              >
                {isLoading ? '처리 중...' : '최종 답변 제출하기'}
              </button>
            </div>
          )}

          {/* STEP 4: 결과 화면 */}
          {step === 'status_view' && student && (
            <div className="flex flex-col gap-6">

              <div className="text-center">
                <div className="w-16 h-16 bg-green-500/10 border border-green-500/20 rounded-full flex items-center justify-center mb-4 mx-auto">
                  <CheckCircle className="w-8 h-8 text-green-400" />
                </div>
                <h2 className="text-2xl font-extrabold text-white mb-1.5">답변이 완료되었습니다</h2>
                <p className="text-sm text-neutral-400">{student.name} 학생의 현재 답변 상태입니다.</p>
              </div>

              <div className="bg-[#1B160F] border border-[#4A4030] rounded-xl p-5 text-center">
                <span className="text-xs text-neutral-500 block mb-2">제출된 복학 의사</span>
                <span className="text-xl font-extrabold text-amber-400">{student.intention}</span>
              </div>

              {/* 결과별 안내 */}
              <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-5 flex flex-col gap-3">
                <h3 className="text-sm font-bold text-blue-400 flex items-center gap-2">
                  <Info className="w-4 h-4" /> 이후 진행 절차 안내
                </h3>

                {student.intention === '복학예정' && (
                  <p className="text-sm text-neutral-300 leading-relaxed">
                    온라인 복학 신청 기간 내에 반드시 복학 신청을 완료하셔야 합니다.<br/><br/>
                    <strong className="text-white">👉 온라인 복학 신청 방법</strong><br/>
                    [신구대학교 종합정보시스템] 로그인 → [학적] → [복학신청] 진행
                  </p>
                )}

                {student.intention === '휴학연장' && (
                  <p className="text-sm text-neutral-300 leading-relaxed">
                    휴학 연장을 원하시는 경우 정해진 신청 기간 내에 처리해주시기 바랍니다.<br/><br/>
                    <span className="text-amber-400 font-bold">⚠️ 주의:</span> 휴학 연장 처리를 위해서는 <strong>학과 사무실 방문이 필수</strong>입니다.
                  </p>
                )}

                {student.intention === '자퇴예정' && (
                  <div className="flex flex-col gap-4 text-sm text-neutral-300 leading-relaxed">
                    <p>자퇴 절차를 위해 원서 작성 및 상담을 위한 <strong>학과 사무실 방문이 필수</strong>입니다.</p>
                    <div className="bg-[#1B160F] border border-[#4A4030] rounded-xl p-4">
                      <label className="block text-xs font-bold text-amber-400 mb-2">자퇴 접수(사무실 방문) 예정일</label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                          <input
                            type="date"
                            value={dropoutDate}
                            onChange={e => setDropoutDate(e.target.value)}
                            className="w-full bg-[#241F18] border border-[#4A4030] rounded-lg pl-9 pr-3 py-2.5 text-sm text-neutral-200 outline-none focus:border-amber-500 transition"
                          />
                        </div>
                        <button
                          onClick={handleSaveDropoutDate}
                          disabled={isLoading}
                          className="bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold px-4 rounded-lg transition disabled:opacity-50 whitespace-nowrap"
                        >
                          저장
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {(student.intention === '제적예정' || student.intention === '고민중') && (
                  <p className="text-sm text-neutral-300 leading-relaxed">
                    결정이 완료되거나 절차 진행을 원하시면 기한 내에 학과 사무실로 연락 및 방문해 주시기 바랍니다.
                  </p>
                )}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* 하단 문의처 */}
      <footer className="w-full max-w-2xl text-center pb-6">
        <p className="text-xs text-neutral-500">
          학과 사무실 : <a href="tel:031-740-1319" className="text-amber-500 hover:underline">031-740-1319</a>
        </p>
      </footer>

    </div>
  );
}