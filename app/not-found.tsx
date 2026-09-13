"use client";

import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import Image from 'next/image';

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 relative font-sans bg-neutral-950">
      <Image src="/background_404.png" alt="" fill priority style={{ objectFit: 'cover', objectPosition: 'center' }} />
      <div className="absolute inset-0 bg-neutral-950/80 backdrop-blur-sm z-0"></div>

      <div className="relative z-10 bg-neutral-900 border border-neutral-800 rounded-xl p-8 md:p-12 w-full max-w-lg text-center shadow-2xl">
        <AlertTriangle className="w-16 h-16 mx-auto mb-6 text-red-500 opacity-80" />
        <h1 className="text-3xl md:text-4xl font-bold text-neutral-100 mb-2">404</h1>
        <h2 className="text-lg md:text-xl font-semibold text-neutral-300 mb-4">
          페이지를 찾을 수 없습니다
        </h2>
        <p className="text-sm text-neutral-400 mb-8 leading-relaxed break-keep">
          요청하신 페이지가 삭제되었거나, 주소가 변경되었을 수 있습니다.<br />
          입력하신 주소가 정확한지 다시 한번 확인해 주세요.
        </p>
        
        <button 
          onClick={() => router.back()}
          className="inline-block w-full sm:w-auto bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white border border-neutral-800 font-medium text-sm py-3 px-8 rounded-lg transition duration-200 outline-none"
        >
          이전 페이지로 돌아가기
        </button>
      </div>
    </div>
  );
}