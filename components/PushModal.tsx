"use client";

export default function PushModal({ isOpen, onClose, onConfirm }: { isOpen: boolean, onClose: () => void, onConfirm: () => void }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-2xl shadow-xl w-80 text-center">
        <h2 className="text-lg font-bold mb-2">실시간 알림을 켜보세요!</h2>
        <p className="text-gray-600 mb-6 text-sm">예약 승인 및 기자재 관련 소식을 가장 빠르게 받아볼 수 있습니다.</p>
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 text-gray-500">나중에</button>
          <button onClick={onConfirm} className="flex-1 py-2 bg-blue-600 text-white rounded-lg">알림 켜기</button>
        </div>
      </div>
    </div>
  );
}