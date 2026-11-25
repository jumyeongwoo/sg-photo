"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, ClipboardCheck, Camera, Truck,
  Users, BellRing, Package, Megaphone, ScanBarcode, ShieldCheck,
  Menu, X, FileText, ExternalLink, Globe, GraduationCap, CalendarDays
} from "lucide-react";

const ADMIN_MENUS = [
  { name: "관리자 대시보드", href: "/admin", icon: LayoutDashboard },
  { name: "승인 대기 목록", href: "/admin/approvals", icon: ClipboardCheck },
  { name: "스튜디오 예약 관리", href: "/admin/studio", icon: Camera },
  { name: "외부 반출 예약 관리", href: "/admin/rental", icon: Truck },
  { name: "사용자 및 페널티 관리", href: "/admin/users", icon: Users },
  { name: "알림 전송", href: "/admin/push", icon: BellRing },
  { name: "기자재 관리", href: "/admin/equipments", icon: Package },
  { name: "공지사항 관리", href: "/admin/notices", icon: Megaphone },
  { name: "재물조사 관리", href: "/admin/assets", icon: ScanBarcode },
  { name: "감사 준비 현황", href: "/admin/audit", icon: ShieldCheck },
  { name: "졸업전시 관리", href: "/admin/exhibition", icon: GraduationCap },
  { name: "근무 일정표", href: "/admin/work-schedule", icon: CalendarDays },
  { name: "포트폴리오", href: "/portfolio", icon: Globe, external: true },
  { name: "출석인정허가원", href: `/public/absence_form?dept=${encodeURIComponent('사진영상콘텐츠과')}`, icon: FileText, external: true },
];

export default function AdminSidebar() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <aside className="w-full md:w-72 bg-neutral-950 border-b md:border-b-0 md:border-r border-neutral-800 flex flex-col shrink-0 z-50 md:sticky md:top-0 md:h-screen overflow-y-auto">
      <div className="p-4 md:p-6 flex flex-col h-full">
        
        {/* 🔥 상단 로고 및 햄버거 버튼 영역 (로고 가운데 정렬 복구!) */}
        <div className="relative flex items-center justify-center md:justify-start min-h-[40px] md:mb-6 md:pb-6 border-b border-transparent md:border-neutral-800 transition-all">
          <Link href="/admin" onClick={() => setIsOpen(false)}>
            <img 
              src="/logo_photo.png" 
              alt="로고" 
              className="h-8 md:h-10 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" 
            />
          </Link>
          
          {/* 모바일 햄버거 토글 버튼 (우측 절대 위치로 고정) */}
          <button 
            onClick={() => setIsOpen(!isOpen)}
            className="md:hidden absolute right-0 p-2 -mr-2 text-neutral-400 hover:text-white transition"
            aria-label="메뉴 토글"
          >
            {isOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
        
        {/* 메뉴 리스트 (모바일: isOpen 상태에 따라 숨김/표시, PC: 항상 표시) */}
        <div className={`${isOpen ? "block mt-4" : "hidden"} md:block transition-all duration-300`}>
          <nav className="grid grid-cols-2 md:flex md:flex-col gap-2 md:gap-0 md:space-y-1 pb-2 md:pb-0">
            {ADMIN_MENUS.map((menu) => {
              const Icon = menu.icon;
              // 현재 경로가 정확히 일치하거나, 하위 경로일 때 활성화 (단, /admin 루트는 예외 처리)
              const isActive = pathname === menu.href || (pathname.startsWith(menu.href + '/') && menu.href !== '/admin');
              
              return (
                <Link
                  key={menu.href}
                  href={menu.href}
                  {...(menu.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  onClick={() => setIsOpen(false)} // 클릭 시 모바일 메뉴 자동 닫힘
                  className={`flex justify-center md:justify-start items-center gap-2.5 px-2 md:px-4 py-3 text-[13px] md:text-sm font-medium rounded-md transition break-keep shrink-0 ${
                    isActive
                      ? "font-bold bg-indigo-500 text-white shadow-sm"
                      : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 border border-transparent hover:border-neutral-800"
                  }`}
                >
                  <Icon className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
                  {menu.name}
                  {menu.external && <ExternalLink className="w-3 h-3 md:w-3.5 md:h-3.5 shrink-0 opacity-60" />}
                </Link>
              );
            })}
          </nav>
        </div>

      </div>
    </aside>
  );
}