import React from 'react';

export default function AdminDashboard() {
  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex">
      {/* 1. 관리자용 사이드바 메뉴 */}
      <aside className="w-64 bg-[#111827] border-r border-slate-800 p-6 flex flex-col justify-between">
        <div>
          <div className="mb-8">
            <h1 className="text-lg font-bold text-white tracking-wide">SHINGU PHOTO</h1>
            <p className="text-xs text-blue-400 mt-1 font-medium">✨ 관리자 모드</p>
          </div>
          
          <nav className="space-y-1">
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg bg-blue-600/10 text-blue-500 border border-blue-500/20">
              📊 통합 대시보드
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              ⏱️ 승인 대기 목록
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              📦 기자재 재고 관리
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              📅 스튜디오 스케줄 등록
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              🔴 사용자 및 패널티 관리
            </a>
          </nav>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">시스템 환경</p>
          <p className="text-sm font-medium text-green-400 mt-1">Supabase DB 연동 완료</p>
        </div>
      </aside>

      {/* 2. 메인 콘텐츠 영역 */}
      <main className="flex-1 p-8 overflow-y-auto">
        {/* 상단 바 */}
        <header className="flex justify-between items-center mb-8 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-2xl font-bold text-white">학과 관리자 대시보드</h2>
            <p className="text-sm text-slate-400 mt-1">기자재 외부 반출 및 스튜디오 예약을 실시간으로 통제합니다.</p>
          </div>
          <div className="flex items-center space-x-3 bg-blue-950/40 border border-blue-800/40 px-4 py-2 rounded-xl">
            <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></div>
            <span className="text-sm font-medium text-blue-300">주명우 조교 (총괄 관리자)</span>
          </div>
        </header>

        {/* 상단 요약 현황판 */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-[#111827] border border-slate-800 p-5 rounded-2xl">
            <p className="text-xs font-medium text-slate-400 uppercase">신규 승인대기</p>
            <p className="text-2xl font-bold text-yellow-500 mt-2">5 건</p>
          </div>
          <div className="bg-[#111827] border border-slate-800 p-5 rounded-2xl">
            <p className="text-xs font-medium text-slate-400 uppercase">현재 외부 반출중</p>
            <p className="text-2xl font-bold text-blue-400 mt-2">12 건</p>
          </div>
          <div className="bg-[#111827] border border-slate-800 p-5 rounded-2xl">
            <p className="text-xs font-medium text-slate-400 uppercase">오늘 스튜디오 예약</p>
            <p className="text-2xl font-bold text-purple-400 mt-2">3 팀</p>
          </div>
          <div className="bg-[#111827] border border-slate-800 p-5 rounded-2xl">
            <p className="text-xs font-medium text-slate-400 uppercase">현재 연체중인 학생</p>
            <p className="text-2xl font-bold text-red-500 mt-2">2 명</p>
          </div>
        </div>

        {/* 메인 업무 테이블 레이아웃 */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          
          {/* 왼쪽 2열: 선착순 승인 대기 및 연체 현황 */}
          <div className="xl:col-span-2 space-y-8">
            
            {/* [🔥 선착순 예약/대여 승인 대기 목록] */}
            <section className="bg-[#111827] border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-semibold text-white mb-4">⏳ 실시간 선착순 승인 대기 목록</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400 bg-slate-900/50">
                      <th className="p-3">신청시간(선착순)</th>
                      <th className="p-3">구분</th>
                      <th className="p-3">대표자(학년/반)</th>
                      <th className="p-3">신청 대상 및 수량</th>
                      <th className="p-3 text-center">액션</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm divide-y divide-slate-800/60">
                    <tr className="hover:bg-slate-900/40">
                      <td className="p-3 font-mono text-xs text-amber-400">10:00:05</td>
                      <td className="p-3"><span className="px-2 py-0.5 text-[10px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded">외부반출</span></td>
                      <td className="p-3 font-medium">홍길동 <span className="text-xs text-slate-500">(2학년 A반)</span></td>
                      <td className="p-3 text-slate-300">FX3-001 외 2대</td>
                      <td className="p-3 flex justify-center gap-2">
                        <button className="px-2 py-1 bg-blue-600 hover:bg-blue-500 text-xs text-white rounded-md font-medium">승인</button>
                        <button className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-xs text-slate-400 rounded-md">반려</button>
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-900/40">
                      <td className="p-3 font-mono text-xs text-slate-500">10:00:12</td>
                      <td className="p-3"><span className="px-2 py-0.5 text-[10px] font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded">스튜디오</span></td>
                      <td className="p-3 font-medium">이철수 <span className="text-xs text-slate-500">(3학년 B반)</span></td>
                      <td className="p-3 text-slate-300">Studio A (영화과제)</td>
                      <td className="p-3 flex justify-center gap-2">
                        <button className="px-2 py-1 bg-blue-600 hover:bg-blue-500 text-xs text-white rounded-md font-medium">승인</button>
                        <button className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-xs text-slate-400 rounded-md">반려</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

          </div>

          {/* 오른쪽 1열: 스케줄 퀵 등록 및 패널티 관리 */}
          <div className="space-y-8">
            {/* 스튜디오 스케줄 퀵 등록 폼 프리뷰 */}
            <section className="bg-[#111827] border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-semibold text-white mb-4">📅 스튜디오 스케줄 오픈</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">예약 그룹명</label>
                  <input type="text" placeholder="예: 단편영화제작 실습" className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-slate-200 focus:outline-none" disabled />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1">대상 학년</label>
                    <select className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-slate-400" disabled><option>전체</option></select>
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">대상 분반</label>
                    <select className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-slate-400" disabled><option>전체</option></select>
                  </div>
                </div>
                <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl flex items-center justify-between">
                  <div>
                    <p className="font-medium text-slate-300">⚠️ 패널티 무시 옵션</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">체크 시 정지 학생도 신청 가능</p>
                  </div>
                  <input type="checkbox" className="w-4 h-4 rounded accent-blue-600" checked readOnly />
                </div>
                <button className="w-full bg-slate-800 text-slate-400 font-medium py-2 rounded-lg cursor-not-allowed border border-slate-700 mt-2">
                  새 스케줄 타임라인 등록
                </button>
              </div>
            </section>
          </div>

        </div>
      </main>
    </div>
  );
}