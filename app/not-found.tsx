"use client";

import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import Image from 'next/image';

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative font-sans bg-[#1B160F]">
      <Image src="/background_404.png" alt="" fill priority style={{ objectFit: 'cover', objectPosition: 'center' }} />
      <div className="absolute inset-0 bg-[#1B160F]/80 backdrop-blur-sm z-0"></div>

      <div className="relative z-10 bg-[#241F18] border border-[#4A4030] rounded-2xl p-8 md:p-12 w-full max-w-lg text-center shadow-2xl">
        <AlertTriangle className="w-16 h-16 mx-auto mb-6 text-red-500 opacity-80" />
        <h1 className="text-3xl md:text-4xl font-bold text-gray-100 mb-2">404</h1>
        <h2 className="text-lg md:text-xl font-semibold text-gray-300 mb-4">
          페이지를 찾을 수 없습니다
        </h2>
        <p className="text-sm text-gray-400 mb-8 leading-relaxed break-keep">
          요청하신 페이지가 삭제되었거나, 주소가 변경되었을 수 있습니다.<br />
          입력하신 주소가 정확한지 다시 한번 확인해 주세요.
        </p>
        
        <button 
          onClick={() => router.back()}
          className="inline-block w-full sm:w-auto bg-[#362F24] hover:bg-[#4A4030] text-gray-200 hover:text-white border border-[#4A4030] font-medium text-sm py-3 px-8 rounded-xl transition duration-200 outline-none"
        >
          이전 페이지로 돌아가기
        </button>
      </div>
    </div>
  );
}