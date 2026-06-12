"use client";

import React, { useState, useEffect } from "react";
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { getRoleBadge } from '@/lib/utils';
import { GraduationCap, Lightbulb, Bell, Rocket, X, Loader2, BellRing } from 'lucide-react';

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

  const handleToggle = (item: string, selected: string[], setSelected: React.Dispatch<React.SetStateAction<string[]>>) => {
    if (item === "전체") { setSelected(["전체"]); } 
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
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, body, grades: selectedGrades, classes: selectedClasses })
      });
      const data = await response.json();
      if (data.success) {
        if (data.sentCount === 0) setCustomAlert({ show: true, message: "조건에 맞는 사용자 중\n알림을 허용한 기기가 없습니다." });
        else { setCustomAlert({ show: true, message: `전송 성공!\n총 ${data.sentCount}대의 기기에 알림이 발송되었습니다.` }); setTitle(""); setBody(""); }
      } else {
        setCustomAlert({ show: true, message: "알림 전송에 실패했습니다." });
      }
    } catch (error) {
      setCustomAlert({ show: true, message: "서버와 통신 중 오류가 발생했습니다." });
    } finally {
      setIsSending(false); setIsModalOpen(false);
    }
  };

  const renderToggles = (items: string[], selectedItems: string[], setSelected: React.Dispatch<React.SetStateAction<string[]>>) => {
    const isAllSelected = selectedItems.includes("전체");
    return items.map((item) => {
      const isThisAll = item === "전체";
      const isActive = isThisAll ? isAllSelected : (!isAllSelected && selectedItems.includes(item));
      const isDisabled = !isThisAll && isAllSelected;
      let cls = "px-3.5 py-2 rounded-lg border text-sm font-semibold transition-all duration-150 ";
      if (isActive) cls += "bg-amber-500/15 border-amber-500/50 text-amber-400 shadow-sm";
      else if (isDisabled) cls += "bg-neutral-900/50 border-neutral-800/40 text-neutral-600 cursor-not-allowed opacity-50";
      else cls += "bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-neutral-300";
      return (
        <button key={item} type="button" onClick={() => handleToggle(item, selectedItems, setSelected)} className={cls}>
          {item}
        </button>
      );
    });
  };

  if (isAuthLoading) return null;

  return (
    <div className="w-full p-4 md:p-8 font-sans">

      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4"><Lightbulb className="w-6 h-6 text-amber-500" /></div>
            <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <button onClick={() => setCustomAlert({ show: false, message: '' })} className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition shadow-lg shadow-amber-900/20">확인</button>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[100] backdrop-blur-sm p-4">
          <div className="bg-neutral-900 p-6 md:p-8 rounded-2xl border border-neutral-800 w-full max-w-lg shadow-2xl relative">
            <button onClick={() => setIsModalOpen(false)} className="absolute top-4 right-4 text-neutral-400 hover:text-white transition"><X className="w-5 h-5"/></button>
            <div className="flex items-center gap-3 mb-2">
              <span className="w-10 h-10 bg-amber-500/10 text-amber-500 rounded-full flex items-center justify-center border border-amber-500/20"><Bell className="w-5 h-5" /></span>
              <h3 className="text-xl font-bold text-neutral-100">알림을 전송하시겠습니까?</h3>
            </div>
            
            <div className="bg-neutral-950 rounded-xl p-5 md:p-6 mb-8 mt-6 border border-neutral-800">
              <div className="grid grid-cols-[45px_1fr] gap-x-2 gap-y-4 text-sm">
                <span className="text-neutral-500 font-semibold pt-0.5">대상:</span>
                <span className="text-neutral-300 break-keep leading-relaxed pt-0.5">{selectedGrades.join(", ")} / {selectedClasses.join(", ")}</span>
                <span className="text-neutral-500 font-semibold pt-0.5">제목:</span>
                <span className="text-neutral-200 font-bold break-words whitespace-pre-wrap leading-relaxed pt-0.5">{title}</span>
                <span className="text-neutral-500 font-semibold pt-0.5">내용:</span>
                <div className="text-neutral-400 whitespace-pre-wrap break-words max-h-48 overflow-y-auto custom-scrollbar pr-2 leading-relaxed pt-0.5">{body}</div>
              </div>
            </div>
            
            <div className="flex gap-3">
              <button onClick={() => setIsModalOpen(false)} disabled={isSending} className="flex-1 py-3 text-neutral-400 font-medium hover:text-white hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-700 rounded-xl transition-colors">취소</button>
              <button onClick={handleConfirmSend} disabled={isSending} className="flex-1 py-3 bg-amber-600 hover:bg-amber-500 disabled:bg-amber-800 text-white font-bold rounded-xl transition-colors flex justify-center items-center gap-2 shadow-lg shadow-amber-900/20">
                {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Rocket className="w-4 h-4" /> 실제 전송</>}
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
           <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
                      <BellRing className="w-6 h-6 text-amber-500" /> 푸시 알림 전송
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">학생들에게 스튜디오 청소, 기자재 안내 등 실시간 웹 푸시 알림을 발송합니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-xl flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl hover:bg-red-500/20 hover:text-red-300 transition shrink-0 shadow-sm">로그아웃</button>
        </div>
      </header>

      <div className="flex flex-col xl:flex-row gap-6 max-w-5xl">
        {/* 작성 패널 */}
        <div className="flex-1 bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 space-y-8 shadow-sm">
          <div className="space-y-5">
            <h2 className="text-base font-bold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2.5">
              <span className="bg-amber-500/20 text-amber-400 w-6 h-6 rounded-md flex items-center justify-center text-xs font-extrabold border border-amber-500/30">1</span>
              대상 선택
            </h2>
            <div>
              <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-2.5">학년</p>
              <div className="flex flex-wrap gap-2">
                {renderToggles(GRADES, selectedGrades, setSelectedGrades)}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-2.5">반</p>
              <div className="flex flex-wrap gap-2">
                {renderToggles(CLASSES, selectedClasses, setSelectedClasses)}
              </div>
            </div>
            <div className="bg-neutral-950 rounded-xl px-4 py-2.5 border border-neutral-800 text-xs text-neutral-400">
              전송 대상: <span className="text-amber-400 font-bold">{selectedGrades.join(', ')}</span> / <span className="text-amber-400 font-bold">{selectedClasses.join(', ')}</span>
            </div>
          </div>

          <div className="space-y-5">
            <h2 className="text-base font-bold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2.5">
              <span className="bg-amber-500/20 text-amber-400 w-6 h-6 rounded-md flex items-center justify-center text-xs font-extrabold border border-amber-500/30">2</span>
              메시지 작성
            </h2>
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-neutral-400">알림 제목</label>
                <span className={`text-xs font-mono ${title.length > 60 ? 'text-red-400' : 'text-neutral-600'}`}>{title.length}/65</span>
              </div>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={65} placeholder="예) 내일(금요일) 스튜디오 청소 안내" className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-xl px-4 py-3 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50 transition text-sm placeholder:text-neutral-600" />
            </div>
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-neutral-400">알림 내용</label>
                <span className={`text-xs font-mono ${body.length > 220 ? 'text-red-400' : 'text-neutral-600'}`}>{body.length}/240</span>
              </div>
              <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={240} placeholder="알림에 들어갈 상세 내용을 입력하세요." rows={5} className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-xl px-4 py-3 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50 resize-none custom-scrollbar transition text-sm placeholder:text-neutral-600" />
            </div>
          </div>

          <div className="pt-2 border-t border-neutral-800">
            <button onClick={handleSendClick} className="w-full bg-amber-600 hover:bg-amber-500 text-white px-8 py-3.5 rounded-xl font-bold transition shadow-lg shadow-amber-900/20 flex items-center justify-center gap-2">
              <Rocket className="w-5 h-5" /> 선택한 대상에게 전송하기
            </button>
          </div>
        </div>

        {/* 미리보기 패널 */}
        <div className="xl:w-72 bg-neutral-900 border border-neutral-800 rounded-2xl p-6 shadow-sm flex flex-col gap-4 shrink-0">
          <h2 className="text-base font-bold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2.5">
            <BellRing className="w-4 h-4 text-amber-400" /> 알림 미리보기
          </h2>
          <div className="bg-neutral-950 rounded-2xl p-4 border border-neutral-800 flex flex-col gap-2 min-h-[120px]">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-6 h-6 rounded bg-amber-600 flex items-center justify-center shrink-0">
                <Bell className="w-3.5 h-3.5 text-white" />
              </div>
              <span className="text-[11px] font-semibold text-neutral-400">신구 사진영상</span>
              <span className="text-[11px] text-neutral-600 ml-auto">지금</span>
            </div>
            <p className="text-sm font-bold text-neutral-100 leading-snug break-keep">
              {title || <span className="text-neutral-600 font-normal italic">알림 제목을 입력하세요</span>}
            </p>
            <p className="text-xs text-neutral-400 leading-relaxed break-keep whitespace-pre-wrap">
              {body || <span className="text-neutral-600 italic">알림 내용이 여기에 표시됩니다</span>}
            </p>
          </div>
          <p className="text-[11px] text-neutral-600 leading-relaxed">실제 기기에서 보이는 형태와 다를 수 있습니다. 제목은 최대 65자, 내용은 최대 240자까지 입력 가능합니다.</p>
        </div>
      </div>
    </div>
  );
}