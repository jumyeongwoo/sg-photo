"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import AdminSidebar from "@/components/admin/AdminSidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [customAlert, setCustomAlert] = useState<{ show: boolean, message: string, onConfirm?: () => void }>({ show: false, message: '' });

  useEffect(() => {
    const checkAdminAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        setCustomAlert({ show: true, message: "로그인이 필요합니다.", onConfirm: () => router.push("/") });
        return;
      }

      const { data: user } = await supabase.from("users").select("role").ilike("email", session.user.email || "").single();

      if (user?.role !== "조교" && user?.role !== "근로학생") {
        setCustomAlert({ show: true, message: "관리자 페이지에 접근할 권한이 없습니다.", onConfirm: () => router.push("/") });
        return;
      }

      setIsLoading(false);
    };

    checkAdminAuth();
  }, [router]);

  if (isLoading || customAlert.show) {
    return (
      <div className="min-h-dvh bg-neutral-950 flex items-center justify-center text-white font-sans">
        {isLoading && !customAlert.show && <span>확인 중...</span>}
        {customAlert.show && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4 text-xl">🚫</div>
              <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
              <button 
                onClick={() => {
                  setCustomAlert({ ...customAlert, show: false });
                  if (customAlert.onConfirm) customAlert.onConfirm();
                }}
                className="w-full py-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold transition shadow-lg shadow-red-900/20"
              >
                메인으로 이동
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    // 🔥 flex-col md:flex-row 추가! 모바일에서는 위아래로, PC에서는 좌우로 분할됩니다.
    <div className="flex flex-col md:flex-row h-dvh bg-neutral-950 overflow-hidden text-neutral-100 selection:bg-indigo-400/30 font-sans">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-md focus:bg-indigo-500 focus:text-white focus:font-bold">본문으로 바로가기</a>
      <AdminSidebar />
      <main id="main-content" className="flex-1 overflow-y-auto custom-scrollbar">
        {children}
      </main>
    </div>
  );
}