// components/CustomAlert.tsx
"use client";
import React from 'react';

export default function CustomAlert({ alertData, setAlertData }: { alertData: any, setAlertData: any }) {
  if (!alertData.show) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-[#241F18] border border-[#4A4030] rounded-2xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center animate-in fade-in zoom-in-95 duration-200">
        <div className="w-12 h-12 bg-[#362F24] border border-[#4A4030] rounded-full flex items-center justify-center mb-4 text-xl">
          {alertData.type === 'confirm' ? '❓' : '💡'}
        </div>
        <p className="text-base text-gray-200 font-medium mb-8 break-keep whitespace-pre-wrap">{alertData.message}</p>
        <div className="flex gap-3 w-full">
          {alertData.type === 'confirm' && (
            <button 
              onClick={() => setAlertData({ ...alertData, show: false })}
              className="flex-1 py-3 rounded-xl bg-[#1B160F] hover:bg-[#362F24] border border-[#4A4030] text-gray-400 font-bold transition"
            >
              아니요
            </button>
          )}
          <button 
            onClick={() => {
              if (alertData.onConfirm) alertData.onConfirm();
              setAlertData({ ...alertData, show: false });
            }}
            className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
          >
            {alertData.type === 'confirm' ? '예' : '확인'}
          </button>
        </div>
      </div>
    </div>
  );
}