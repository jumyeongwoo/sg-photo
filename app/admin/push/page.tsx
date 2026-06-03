"use client";

import React, { useState, useEffect } from "react";
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

const GRADES = ["전체", "1학년", "2학년", "3학년", "4학년"];
const CLASSES = ["전체", "A반", "B반", "Y반"];

export default function PushNotificationPage() {
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [selectedGrades, setSelectedGrades] = useState<string[]>(["전체"]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>(["전체"]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: string }>({ show: false, message: '' });

  useEffect(() => {
    const fetchUserInfo = async (currentSession: any) => {
      if (!currentSession) return;
      const { data: userData } = await supabase.from('users').select('*').eq('email', currentSession.user.email).single();
      if (userData) {
        setUserInfo({
          prefix: userData.class_name ? `[${userData.grade}학년/${userData.class_name}반] ` : `[${userData.grade}] `,
          name: userData.name || '사용자',
          studentId: ` (${userData.student_id || ''})`,
          role: userData.role || '조교',
        });
      }
      setIsAuthLoading(false);
    };
    supabase.auth.getSession().then(({ data: { session } }) => fetchUserInfo(session));
  }, []);

  useEffect(() => {
    if (customAlert.show || isModalOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show, isModalOpen]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case '조교': return "bg-red-500/10 text-red-400 border-red-500/20";
      case '근로': case '근로학생': return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      default: return "bg-green-500/10 text-green-400 border-green-500/20";
    }
  };

  const handleToggle = (item: string, selected: string[], setSelected: React.Dispatch<React.SetStateAction<string[]>>) => {
    if (item === "전체") setSelected(["전체"]);
    else {
      let newSelected = selected.filter((s) => s !== "전체");
      if (newSelected.includes(item)) newSelected = newSelected.filter((s) => s !== item);
      else newSelected.push(item);
      if (newSelected.length === 0) newSelected = ["전체"];
      setSelected(newSelected);
    }
  };

  const handleSendClick = () => {
    if (!title.trim() || !body.trim()) return setCustomAlert({ show: true, message: "알림 제목과 내용을 모두 입력해주세요." });
    setIsModalOpen(true);
  };

  const handleConfirmSend = async () => {
    setIsSending(true);
    try {
      const response = await fetch('/api/send-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, body, grades: selectedGrades, classes: selectedClasses })
      });
      const data = await response.json();
      if (data.success) {
        if (data.sentCount === 0) setCustomAlert({ show: true, message: "조건에 맞는 사용자 중\n알림을 허용한 기기가 없습니다." });
        else { setCustomAlert({ show: true, message: `🚀 전송 성공!\n총 ${data.sentCount}대의 기기에 알림이 발송되었습니다.` }); setTitle(""); setBody(""); }
      } else {
        setCustomAlert({ show: true, message: "알림 전송에 실패했습니다." });
      }
    } catch (error) {
      setCustomAlert({ show: true, message: "서버와 통신 중 오류가 발생했습니다." });
    } finally {
      setIsSending(false); setIsModalOpen(false);
    }
  };

  if (isAuthLoading) return null;

  return (
    <div className="w-full p-4 md:p-8 font-sans">
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #171717; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #404040; border-radius: 9999px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525B; }
      `}}/>

      {/* 🚨 커스텀 기본 알림창 */}
      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4 text-xl">💡</div>
            <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <button onClick={() => setCustomAlert({ show: false, message: '' })} className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition shadow-lg shadow-amber-900/20">확인</button>
          </div>
        </div>
      )}

      {/* 🚨 전송 재확인 모달 (정렬 및 짤림 현상 개선) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[100] backdrop-blur-sm p-4">
          <div className="bg-neutral-900 p-6 md:p-8 rounded-2xl border border-neutral-800 w-full max-w-md shadow-2xl">
            <div className="flex items-center gap-3 mb-2">
              <span className="w-10 h-10 bg-amber-500/10 text-amber-500 rounded-full flex items-center justify-center text-xl border border-amber-500/20">🔔</span>
              <h3 className="text-xl font-bold text-neutral-100">알림을 전송하시겠습니까?</h3>
            </div>
            
            {/* 데이터 표시 영역 */}
            <div className="bg-neutral-950 rounded-xl p-5 mb-8 mt-6 border border-neutral-800 flex flex-col gap-4">
              
              <div className="flex items-start gap-2 text-sm">
                <span className="text-neutral-500 font-semibold w-10 shrink-0 mt-0.5">대상:</span>
                <span className="text-neutral-300 break-keep flex-1 leading-relaxed">
                  {selectedGrades.join(", ")} / {selectedClasses.join(", ")}
                </span>
              </div>
              
              <div className="flex items-start gap-2 text-sm">
                <span className="text-neutral-500 font-semibold w-10 shrink-0 mt-0.5">제목:</span>
                <span className="text-neutral-200 font-bold break-keep flex-1 leading-relaxed">
                  {title}
                </span>
              </div>
              
              <div className="flex items-start gap-2 text-sm">
                <span className="text-neutral-500 font-semibold w-10 shrink-0 mt-0.5">내용:</span>
                <div className="text-neutral-400 whitespace-pre-wrap break-keep max-h-40 overflow-y-auto custom-scrollbar pr-2 flex-1 leading-relaxed">
                  {body}
                </div>
              </div>

            </div>
            
            <div className="flex gap-3">
              <button onClick={() => setIsModalOpen(false)} disabled={isSending} className="flex-1 py-3 text-neutral-400 font-medium hover:text-white hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-700 rounded-xl transition-colors">취소</button>
              <button onClick={handleConfirmSend} disabled={isSending} className="flex-1 py-3 bg-amber-600 hover:bg-amber-500 disabled:bg-amber-800 text-white font-bold rounded-xl transition-colors flex justify-center items-center shadow-lg shadow-amber-900/20">
                {isSending ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span> : "실제 전송"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 통일된 공통 헤더 */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100">푸시 알림 전송</h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학생들에게 스튜디오 청소, 기자재 안내 등 실시간 웹 푸시 알림을 발송합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <span>🎓</span><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">
            로그아웃
          </button>
        </div>
      </header>

      {/* 알림 전송 폼 본문 */}
      <div className="max-w-3xl bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 space-y-8 relative shadow-sm">
        
        {/* 1. 대상 선택 */}
        <div className="space-y-6">
          <h2 className="text-lg font-semibold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2">
            <span className="bg-neutral-800 text-amber-500 w-6 h-6 rounded flex items-center justify-center text-xs">1</span> 대상 선택
          </h2>
          <div>
            <label className="block text-sm font-medium text-neutral-400 mb-3">학년</label>
            <div className="flex flex-wrap gap-2 md:gap-3">
              {GRADES.map((grade) => (
                <label key={grade} className="flex items-center gap-2 cursor-pointer bg-neutral-950 px-3 py-2 rounded-lg border border-neutral-800 hover:border-neutral-700 transition">
                  <input type="checkbox" checked={selectedGrades.includes(grade)} onChange={() => handleToggle(grade, selectedGrades, setSelectedGrades)} className="w-4 h-4 rounded border-neutral-700 text-amber-500 bg-neutral-900 focus:ring-amber-500 focus:ring-offset-neutral-900" />
                  <span className="text-sm text-neutral-300 font-medium">{grade}</span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-400 mb-3">반</label>
            <div className="flex flex-wrap gap-2 md:gap-3">
              {CLASSES.map((cls) => (
                <label key={cls} className="flex items-center gap-2 cursor-pointer bg-neutral-950 px-3 py-2 rounded-lg border border-neutral-800 hover:border-neutral-700 transition">
                  <input type="checkbox" checked={selectedClasses.includes(cls)} onChange={() => handleToggle(cls, selectedClasses, setSelectedClasses)} className="w-4 h-4 rounded border-neutral-700 text-amber-500 bg-neutral-900 focus:ring-amber-500 focus:ring-offset-neutral-900" />
                  <span className="text-sm text-neutral-300 font-medium">{cls}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* 2. 메시지 작성 */}
        <div className="space-y-6 pt-4">
          <h2 className="text-lg font-semibold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2">
            <span className="bg-neutral-800 text-amber-500 w-6 h-6 rounded flex items-center justify-center text-xs">2</span> 메시지 작성
          </h2>
          <div>
            <label className="block text-sm font-medium text-neutral-400 mb-2">알림 제목</label>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="알림 제목을 입력하세요" className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-xl px-4 py-3 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50 transition" />
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-400 mb-2">알림 내용</label>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="알림 상세 내용을 입력하세요" rows={4} className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-xl px-4 py-3 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50 resize-none custom-scrollbar transition" />
          </div>
        </div>

        <div className="pt-6 flex justify-end border-t border-neutral-800">
          <button onClick={handleSendClick} className="w-full md:w-auto bg-amber-600 hover:bg-amber-500 text-white px-8 py-3.5 rounded-xl font-bold transition shadow-lg shadow-amber-900/20 flex items-center justify-center gap-2">
            전송하기
          </button>
        </div>

      </div>
    </div>
  );
}