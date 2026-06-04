"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, ClipboardCheck, Camera, Truck, 
  Users, BellRing, Package, Megaphone, ScanBarcode
} from "lucide-react";

// 🔥 원래 사용하시던 순서 그대로 원상복구!
const ADMIN_MENUS = [
  { name: "관리자 대시보드", href: "/admin", icon: LayoutDashboard },
  { name: "승인 대기 목록", href: "/admin/approvals", icon: ClipboardCheck },
  { name: "스튜디오 예약 관리", href: "/admin/studio", icon: Camera },
  { name: "외부 반출 예약 관리", href: "/admin/rental", icon: Truck },
  { name: "사용자 및 패널티 관리", href: "/admin/users", icon: Users },
  { name: "푸시 알림 전송", href: "/admin/push", icon: BellRing },
  { name: "기자재 관리", href: "/admin/equipments", icon: Package },
  { name: "공지사항 관리", href: "/admin/notices", icon: Megaphone },
  { name: "재물조사 관리", href: "/admin/assets", icon: ScanBarcode },
];

export default function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-full md:w-72 bg-neutral-950 border-b md:border-b-0 md:border-r border-neutral-800 p-4 md:p-6 flex flex-col justify-between shrink-0 z-10 md:sticky md:top-0 md:h-screen overflow-y-auto">
      <div>
        {/* 상단 로고 */}
        <div className="mb-4 md:mb-6 pb-4 md:pb-6 border-b border-neutral-800 md:border-transparent flex justify-center md:justify-start">
          <Link href="/admin">
            <img 
              src="/logo_photo.png" 
              alt="로고" 
              className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" 
            />
          </Link>
        </div>
        
        {/* 메뉴 리스트 (모바일: 2열 그리드 / PC: 세로 정렬) */}
        <nav className="grid grid-cols-2 md:flex md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0">
          {ADMIN_MENUS.map((menu) => {
            const Icon = menu.icon;
            // 현재 경로가 정확히 일치하거나, 하위 경로일 때 활성화 (단, /admin 루트는 예외 처리)
            const isActive = pathname === menu.href || (pathname.startsWith(menu.href) && menu.href !== '/admin');
            
            return (
              <Link
                key={menu.href}
                href={menu.href}
                className={`flex justify-center md:justify-start items-center gap-2.5 px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-lg transition break-keep shrink-0 ${
                  isActive 
                    ? "font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20 shadow-sm" 
                    : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 border border-transparent hover:border-neutral-800"
                }`}
              >
                <Icon className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
                {menu.name}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}