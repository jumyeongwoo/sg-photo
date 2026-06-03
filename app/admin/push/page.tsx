"use client";

import { useState } from "react";

const GRADES = ["전체", "1학년", "2학년", "3학년", "4학년"];
const CLASSES = ["전체", "A반", "B반", "Y반"];

export default function PushNotificationPage() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  
  // 체크박스 상태 (기본값 '전체')
  const [selectedGrades, setSelectedGrades] = useState<string[]>(["전체"]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>(["전체"]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // 다중 체크 로직 ('전체'를 누르면 나머지가 해제되고, 다른 걸 누르면 '전체'가 해제됨)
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
      // 다 해제되면 다시 '전체'로 복구
      if (newSelected.length === 0) newSelected = ["전체"];
      setSelected(newSelected);
    }
  };

  const handleSendClick = () => {
    if (!title.trim() || !body.trim()) {
      alert("알림 제목과 내용을 모두 입력해주세요.");
      return;
    }
    setIsModalOpen(true);
  };

  const handleConfirmSend = async () => {
    setIsSending(true);
    
    try {
      // 위에서 만든 백엔드 API로 데이터 쏘기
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
          alert(`조건에 맞는 사용자 중 알림을 허용한 기기가 없습니다.`);
        } else {
          alert(`🚀 전송 성공! 총 ${data.sentCount}대의 기기에 알림이 발송되었습니다.`);
          setTitle("");
          setBody("");
        }
      } else {
        alert("알림 전송에 실패했습니다.");
      }
    } catch (error) {
      console.error(error);
      alert("서버와 통신 중 오류가 발생했습니다.");
    } finally {
      setIsSending(false);
      setIsModalOpen(false);
    }
  };


  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-white mb-8">푸시 알림 전송</h1>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-8 relative">
        
        {/* 대상 선택 영역 */}
        <div className="space-y-6">
          <h2 className="text-lg font-semibold text-gray-200 border-b border-gray-800 pb-2">1. 대상 선택</h2>
          
          {/* 학년 선택 */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-3">학년</label>
            <div className="flex flex-wrap gap-3">
              {GRADES.map((grade) => (
                <label key={grade} className="flex items-center gap-2 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={selectedGrades.includes(grade)}
                    onChange={() => handleToggle(grade, selectedGrades, setSelectedGrades)}
                    className="w-4 h-4 rounded border-gray-600 text-blue-500 bg-gray-800 focus:ring-blue-500 focus:ring-offset-gray-900" 
                  />
                  <span className="text-sm text-gray-300">{grade}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 반 선택 */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-3">반</label>
            <div className="flex flex-wrap gap-3">
              {CLASSES.map((cls) => (
                <label key={cls} className="flex items-center gap-2 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={selectedClasses.includes(cls)}
                    onChange={() => handleToggle(cls, selectedClasses, setSelectedClasses)}
                    className="w-4 h-4 rounded border-gray-600 text-blue-500 bg-gray-800 focus:ring-blue-500 focus:ring-offset-gray-900" 
                  />
                  <span className="text-sm text-gray-300">{cls}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* 메시지 작성 영역 */}
        <div className="space-y-6">
          <h2 className="text-lg font-semibold text-gray-200 border-b border-gray-800 pb-2">2. 메시지 작성</h2>
          
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">알림 제목</label>
            <input 
              type="text" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예) 내일(금요일) 스튜디오 청소 안내"
              className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">알림 내용</label>
            <textarea 
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="알림에 들어갈 상세 내용을 입력하세요."
              rows={4}
              className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>
        </div>

        {/* 전송 버튼 */}
        <div className="pt-4 flex justify-end">
          <button 
            onClick={handleSendClick}
            className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-3 rounded-lg font-medium transition-colors"
          >
            선택한 대상에게 전송하기
          </button>
        </div>

        {/* 🚨 전송 확인 모달 */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 backdrop-blur-sm">
            <div className="bg-gray-800 p-6 rounded-2xl border border-gray-700 w-96 shadow-2xl">
              <h3 className="text-xl font-bold text-white mb-2">알림을 전송하시겠습니까?</h3>
              <div className="bg-gray-900 rounded-lg p-4 mb-6 mt-4 border border-gray-700">
                <p className="text-sm text-gray-300 mb-1"><span className="text-gray-500">대상:</span> {selectedGrades.join(", ")} / {selectedClasses.join(", ")}</p>
                <p className="text-sm text-gray-300 font-bold mb-1"><span className="text-gray-500 font-normal">제목:</span> {title}</p>
                <p className="text-sm text-gray-400 line-clamp-2"><span className="text-gray-500">내용:</span> {body}</p>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSending}
                  className="flex-1 py-2.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
                >
                  취소
                </button>
                <button 
                  onClick={handleConfirmSend}
                  disabled={isSending}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white rounded-lg transition-colors flex justify-center items-center"
                >
                  {isSending ? (
                    <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  ) : "실제 전송"}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}