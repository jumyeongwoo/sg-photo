"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import AdminSidebar from "@/components/admin/AdminSidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAdminAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        alert("로그인이 필요합니다.");
        router.push("/login");
        return;
      }

      // 관리자 권한 확인 (role 컬럼이 admin인지 체크)
      const { data: user } = await supabase
        .from("users")
        .select("role")
        .eq("email", session.user.email)
        .single();

      if (user?.role !== "admin") {
        alert("관리자 권한이 없습니다.");
        router.push("/dashboard");
        return;
      }

      setIsLoading(false);
    };

    checkAdminAuth();
  }, [router]);

  if (isLoading) {
    return <div className="min-h-screen bg-[#131314] flex items-center justify-center text-white">확인 중...</div>;
  }

  return (
    <div className="flex h-screen bg-[#131314] overflow-hidden text-gray-100">
      {/* 1. 분리된 사이드바 적용 */}
      <AdminSidebar />
      
      {/* 2. 메인 콘텐츠 영역 */}
      <main className="flex-1 overflow-y-auto p-6 md:p-10">
        {children}
      </main>
    </div>
  );
}