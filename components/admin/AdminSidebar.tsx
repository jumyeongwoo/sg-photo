"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, ClipboardCheck, Camera, Truck, 
  Users, BellRing, Package, Megaphone 
} from "lucide-react";

const ADMIN_MENUS = [
  { name: "관리자 대시보드", href: "/admin", icon: LayoutDashboard },
  { name: "승인 대기 목록", href: "/admin/approvals", icon: ClipboardCheck },
  { name: "스튜디오 예약 관리", href: "/admin/studio", icon: Camera },
  { name: "외부 반출 예약 관리", href: "/admin/rental", icon: Truck },
  { name: "사용자 및 패널티 관리", href: "/admin/users", icon: Users },
  { name: "푸시 알림 전송", href: "/admin/push", icon: BellRing },
  { name: "기자재 관리", href: "/admin/equipments", icon: Package },
  { name: "공지사항 관리", href: "/admin/notices", icon: Megaphone },
];

export default function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-full md:w-72 bg-neutral-950 border-b md:border-b-0 md:border-r border-neutral-800 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto hidden md:flex">
      <div>
        {/* 상단 로고 (기존 학생/대시보드 코드와 동일하게 유지) */}
        <div className="mb-4 md:mb-8 flex justify-center md:justify-start">
          <Link href="/admin">
            <img 
              src="/logo_photo.png" 
              alt="로고" 
              className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" 
            />
          </Link>
        </div>
        
        {/* 메뉴 리스트 */}
        <nav className="flex overflow-x-auto md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0 scrollbar-hide">
          {ADMIN_MENUS.map((menu) => {
            const Icon = menu.icon;
            // 현재 경로가 정확히 일치하거나, 하위 경로일 때 활성화 (예: /admin/studio/1)
            const isActive = pathname === menu.href || (pathname.startsWith(menu.href) && menu.href !== '/admin');
            
            return (
              <Link
                key={menu.href}
                href={menu.href}
                className={`flex items-center gap-3 px-4 py-2.5 md:py-3 text-sm rounded-lg transition whitespace-nowrap shrink-0 ${
                  isActive 
                    ? "font-semibold bg-amber-500/10 text-amber-500 border border-amber-500/20 shadow-sm" 
                    : "font-medium text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4 md:w-5 md:h-5" />
                {menu.name}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}