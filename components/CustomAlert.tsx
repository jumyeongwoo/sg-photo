// components/CustomAlert.tsx
"use client";
import React from 'react';

export default function CustomAlert({ alertData, setAlertData }: { alertData: any, setAlertData: any }) {
  if (!alertData.show) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center animate-in fade-in zoom-in-95 duration-200">
        <div className="w-12 h-12 bg-neutral-800 border border-neutral-800 rounded-full flex items-center justify-center mb-4 text-xl">
          {alertData.type === 'confirm' ? '❓' : '💡'}
        </div>
        <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{alertData.message}</p>
        <div className="flex gap-3 w-full">
          {alertData.type === 'confirm' && (
            <button 
              onClick={() => setAlertData({ ...alertData, show: false })}
              className="flex-1 py-3 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 font-bold transition"
            >
              아니요
            </button>
          )}
          <button 
            onClick={() => {
              if (alertData.onConfirm) alertData.onConfirm();
              setAlertData({ ...alertData, show: false });
            }}
            className="flex-1 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-lg shadow-blue-900/20"
          >
            {alertData.type === 'confirm' ? '예' : '확인'}
          </button>
        </div>
      </div>
    </div>
  );
}