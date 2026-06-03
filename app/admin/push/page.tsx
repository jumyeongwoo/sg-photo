"use client";

import { useState, useEffect } from "react";

const GRADES = ["전체", "1학년", "2학년", "3학년", "4학년"];
const CLASSES = ["전체", "A반", "B반", "Y반"];

export default function PushNotificationPage() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  
  const [selectedGrades, setSelectedGrades] = useState<string[]>(["전체"]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>(["전체"]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // 🔥 커스텀 알림창 상태 관리
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: string }>({ show: false, message: '' });

  // 팝업이 열려있을 때 배경 스크롤 방지
  useEffect(() => {
    if (customAlert.show || isModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [customAlert.show, isModalOpen]);

  const handleToggle = (
    item: string, 
    selected: string[], 
    setSelected: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    if (item === "전체") {
      setSelected(["전체"]);
    } else {
      let newSelected = selected.filter((s) => s !== "전체");
      if (newSelected.includes(item)) {
        newSelected = newSelected.filter((s) => s !== item);
      } else {
        newSelected.push(item);
      }
      if (newSelected.length === 0) newSelected = ["전체"];
      setSelected(newSelected);
    }
  };

  const handleSendClick = () => {
    if (!title.trim() || !body.trim()) {
      setCustomAlert({ show: true, message: "알림 제목과 내용을 모두 입력해주세요." });
      return;
    }
    setIsModalOpen(true);
  };

  const handleConfirmSend = async () => {
    setIsSending(true);
    
    try {
      const response = await fetch('/api/send-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          body,
          grades: selectedGrades,
          classes: selectedClasses
        })
      });

      const data = await response.json();

      if (data.success) {
        if (data.sentCount === 0) {
          setCustomAlert({ show: true, message: "조건에 맞는 사용자 중\n알림을 허용한 기기가 없습니다." });
        } else {
          setCustomAlert({ show: true, message: `🚀 전송 성공!\n총 ${data.sentCount}대의 기기에 알림이 발송되었습니다.` });
          setTitle("");
          setBody("");
        }
      } else {
        setCustomAlert({ show: true, message: "알림 전송에 실패했습니다." });
      }
    } catch (error) {
      console.error(error);
      setCustomAlert({ show: true, message: "서버와 통신 중 오류가 발생했습니다." });
    } finally {
      setIsSending(false);
      setIsModalOpen(false);
    }
  };

  return (
    <div className="max-w-3xl font-sans">
      
      {/* 🚨 커스텀 기본 알림창 (alert 대체) */}
      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4 text-xl">💡</div>
            <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <button 
              onClick={() => setCustomAlert({ show: false, message: '' })}
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition shadow-lg shadow-amber-900/20"
            >
              확인
            </button>
          </div>
        </div>
      )}

      {/* 🚨 전송 재확인 모달 (테마 맞춤) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[100] backdrop-blur-sm p-4">
          <div className="bg-neutral-900 p-6 md:p-8 rounded-2xl border border-neutral-800 w-full max-w-md shadow-2xl">
            <div className="flex items-center gap-3 mb-2">
              <span className="w-10 h-10 bg-amber-500/10 text-amber-500 rounded-full flex items-center justify-center text-xl border border-amber-500/20">🔔</span>
              <h3 className="text-xl font-bold text-neutral-100">알림을 전송하시겠습니까?</h3>
            </div>
            
            <div className="bg-neutral-950 rounded-xl p-5 mb-8 mt-6 border border-neutral-800 flex flex-col gap-3">
              <div className="flex items-start gap-2 text-sm">
                <span className="text-neutral-500 font-semibold w-12 shrink-0">대상:</span>
                <span className="text-neutral-300 break-keep">{selectedGrades.join(", ")} / {selectedClasses.join(", ")}</span>
              </div>
              <div className="flex items-start gap-2 text-sm">
                <span className="text-neutral-500 font-semibold w-12 shrink-0">제목:</span>
                <span className="text-neutral-200 font-bold break-keep">{title}</span>
              </div>
              <div className="flex items-start gap-2 text-sm">
                <span className="text-neutral-500 font-semibold w-12 shrink-0">내용:</span>
                <span className="text-neutral-400 break-keep line-clamp-3">{body}</span>
              </div>
            </div>
            
            <div className="flex gap-3">
              <button 
                onClick={() => setIsModalOpen(false)}
                disabled={isSending}
                className="flex-1 py-3 text-neutral-400 font-medium hover:text-white hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-700 rounded-xl transition-colors"
              >
                취소
              </button>
              <button 
                onClick={handleConfirmSend}
                disabled={isSending}
                className="flex-1 py-3 bg-amber-600 hover:bg-amber-500 disabled:bg-amber-800 text-white font-bold rounded-xl transition-colors flex justify-center items-center shadow-lg shadow-amber-900/20"
              >
                {isSending ? (
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                ) : "실제 전송"}
              </button>
            </div>
          </div>
        </div>
      )}

      <h1 className="text-2xl font-bold text-neutral-100 mb-8">푸시 알림 전송</h1>

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 space-y-8 relative shadow-sm">
        
        {/* 대상 선택 영역 */}
        <div className="space-y-6">
          <h2 className="text-lg font-semibold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2">
            <span className="bg-neutral-800 text-amber-500 w-6 h-6 rounded flex items-center justify-center text-xs">1</span> 
            대상 선택
          </h2>
          
          <div>
            <label className="block text-sm font-medium text-neutral-400 mb-3">학년</label>
            <div className="flex flex-wrap gap-2 md:gap-3">
              {GRADES.map((grade) => (
                <label key={grade} className="flex items-center gap-2 cursor-pointer bg-neutral-950 px-3 py-2 rounded-lg border border-neutral-800 hover:border-neutral-700 transition">
                  <input 
                    type="checkbox" 
                    checked={selectedGrades.includes(grade)}
                    onChange={() => handleToggle(grade, selectedGrades, setSelectedGrades)}
                    className="w-4 h-4 rounded border-neutral-700 text-amber-500 bg-neutral-900 focus:ring-amber-500 focus:ring-offset-neutral-900" 
                  />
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
                  <input 
                    type="checkbox" 
                    checked={selectedClasses.includes(cls)}
                    onChange={() => handleToggle(cls, selectedClasses, setSelectedClasses)}
                    className="w-4 h-4 rounded border-neutral-700 text-amber-500 bg-neutral-900 focus:ring-amber-500 focus:ring-offset-neutral-900" 
                  />
                  <span className="text-sm text-neutral-300 font-medium">{cls}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* 메시지 작성 영역 */}
        <div className="space-y-6 pt-4">
          <h2 className="text-lg font-semibold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2">
            <span className="bg-neutral-800 text-amber-500 w-6 h-6 rounded flex items-center justify-center text-xs">2</span> 
            메시지 작성
          </h2>
          
          <div>
            <label className="block text-sm font-medium text-neutral-400 mb-2">알림 제목</label>
            <input 
              type="text" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예) 내일(금요일) 스튜디오 청소 안내"
              className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-xl px-4 py-3 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50 transition"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-400 mb-2">알림 내용</label>
            <textarea 
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="알림에 들어갈 상세 내용을 입력하세요."
              rows={4}
              className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-xl px-4 py-3 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50 resize-none transition"
            />
          </div>
        </div>

        {/* 전송 버튼 */}
        <div className="pt-6 flex justify-end border-t border-neutral-800">
          <button 
            onClick={handleSendClick}
            className="w-full md:w-auto bg-amber-600 hover:bg-amber-500 text-white px-8 py-3.5 rounded-xl font-bold transition shadow-lg shadow-amber-900/20 flex items-center justify-center gap-2"
          >
            선택한 대상에게 전송하기 🚀
          </button>
        </div>

      </div>
    </div>
  );
}