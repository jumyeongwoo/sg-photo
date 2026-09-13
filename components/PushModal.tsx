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
      <div className="bg-gray-800 p-6 rounded-2xl shadow-2xl w-80 text-center border border-gray-700">
        
        <h2 className="text-lg font-bold text-white mb-3">실시간 알림을 켜보세요!</h2>
        
        {/* 🔥 줄바꿈(<br />) 적용 및 줄 간격(leading-relaxed) 추가 */}
        <p className="text-gray-300 mb-6 text-sm leading-relaxed">
          예약 승인 및 기자재 관련 소식을<br />
          가장 빠르게 받아볼 수 있습니다.
        </p>
        
        <div className="flex gap-2">
          <button 
            onClick={onClose} 
            className="flex-1 py-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
          >
            나중에
          </button>
          
          <button 
            onClick={onConfirm} 
            className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors active:scale-[0.97]"
          >
            알림 켜기
          </button>
        </div>
      </div>
    </div>
  );
}