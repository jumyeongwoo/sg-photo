"use client";

import { useRouter } from 'next/navigation';

export default function NotFound() {
  const router = useRouter();

  return (
    <div 
      className="min-h-screen flex items-center justify-center p-4 relative font-sans bg-[#131314]"
      style={{ 
        // 💡 public 폴더의 이미지를 배경으로 지정
        backgroundImage: "url('/background_404.png')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat'
      }}
    >
      {/* 🔹 어두운 덮개 + 블러 효과 */}
      <div className="absolute inset-0 bg-[#131314]/80 backdrop-blur-sm z-0"></div>

      {/* 🔹 중앙 콘텐츠 카드 */}
      <div className="relative z-10 bg-[#1E1F22] border border-[#333538] rounded-2xl p-8 md:p-12 w-full max-w-lg text-center shadow-2xl">
        <div className="text-6xl mb-6 opacity-80">🚨</div>
        <h1 className="text-3xl md:text-4xl font-bold text-gray-100 mb-2">404</h1>
        <h2 className="text-lg md:text-xl font-semibold text-gray-300 mb-4">
          페이지를 찾을 수 없습니다
        </h2>
        <p className="text-sm text-gray-400 mb-8 leading-relaxed break-keep">
          요청하신 페이지가 삭제되었거나, 주소가 변경되었을 수 있습니다.<br />
          입력하신 주소가 정확한지 다시 한번 확인해 주세요.
        </p>
        
        {/* 🔥 Link 대신 이전 페이지로 가기(router.back) 기능을 넣은 버튼으로 변경 */}
        <button 
          onClick={() => router.back()}
          className="inline-block w-full sm:w-auto bg-[#282A2C] hover:bg-[#333538] text-gray-200 hover:text-white border border-[#333538] font-medium text-sm py-3 px-8 rounded-xl transition duration-200 outline-none"
        >
          이전 페이지로 돌아가기
        </button>
      </div>
    </div>
  );
}