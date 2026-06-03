"use client";

export default function PushModal({ 
  isOpen, 
  onClose, 
  onConfirm 
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onConfirm: () => void 
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 backdrop-blur-sm">
      {/* 배경을 어둡게 (bg-gray-800) 하고 테두리(border-gray-700)를 주어 입체감을 살림 */}
      <div className="bg-gray-800 p-6 rounded-2xl shadow-2xl w-80 text-center border border-gray-700">
        
        {/* 제목 글씨를 흰색(text-white)으로 변경 */}
        <h2 className="text-lg font-bold text-white mb-2">실시간 알림을 켜보세요!</h2>
        
        {/* 설명 글씨를 밝은 회색(text-gray-300)으로 변경 */}
        <p className="text-gray-300 mb-6 text-sm">
          예약 승인 및 기자재 관련 소식을 가장 빠르게 받아볼 수 있습니다.
        </p>
        
        <div className="flex gap-2">
          {/* '나중에' 버튼: 어두운 회색 글씨 -> 마우스 올리면 배경과 글씨 밝아짐 */}
          <button 
            onClick={onClose} 
            className="flex-1 py-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
          >
            나중에
          </button>
          
          {/* '알림 켜기' 버튼: 파란색 유지하되 마우스 올리면 살짝 더 진해짐 */}
          <button 
            onClick={onConfirm} 
            className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
          >
            알림 켜기
          </button>
        </div>
      </div>
    </div>
  );
}