import React from 'react';

export default function Dashboard() {
  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex">
      {/* 1. 사이드바 메뉴 */}
      <aside className="w-64 bg-[#111827] border-r border-slate-800 p-6 flex flex-col justify-between">
        <div>
          <div className="mb-8">
            <h1 className="text-lg font-bold text-white tracking-wide">SHINGU PHOTO</h1>
            <p className="text-xs text-slate-500 mt-1">사진영상콘텐츠과 예약시스템</p>
          </div>
          
          <nav className="space-y-1">
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg bg-blue-600/10 text-blue-500 border border-blue-500/20">
              📊 대시보드
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              📦 기자재 조회 및 예약
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              🏢 스튜디오 예약
            </a>
            <a href="#" className="flex items-center px-4 py-3 text-sm font-medium rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition">
              📢 학과 공지사항
            </a>
          </nav>
        </div>

        {/* 내 상태 요약 */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-500">내 이용 권한</span>
            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-green-500/10 text-green-400 border border-green-500/20">정상</span>
          </div>
          <p className="text-sm font-medium text-slate-300">이용 제한 없음</p>
        </div>
      </aside>

      {/* 2. 메인 콘텐츠 영역 */}
      <main className="flex-1 p-8 overflow-y-auto">
        {/* 상단 바 */}
        <header className="flex justify-between items-center mb-8 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-2xl font-bold text-white">학생 대시보드</h2>
            <p className="text-sm text-slate-400 mt-1">오늘의 학과 공지 및 대여 현황을 확인하세요.</p>
          </div>
          <div className="flex items-center space-x-3 bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl">
            <div className="w-2 h-2 rounded-full bg-green-500"></div>
            <span className="text-sm font-medium text-slate-300">주명우 (학생)</span>
          </div>
        </header>

        {/* 대시보드 그리드 레이아웃 */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          
          {/* 왼쪽 2열: 공지사항 & 대여 현황 */}
          <div className="xl:col-span-2 space-y-8">
            
            {/* [📢 학과 주요 공지사항] */}
            <section className="bg-[#111827] border border-slate-800 rounded-2xl p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">📢 학과 주요 공지사항</h3>
                <button className="text-xs text-slate-500 hover:text-slate-300">더보기</button>
              </div>
              <div className="space-y-3">
                <div className="p-3.5 bg-red-500/5 border border-red-500/10 rounded-xl flex items-start gap-3">
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 mt-0.5">긴급</span>
                  <div>
                    <p className="text-sm font-medium text-slate-200">이번 주 금요일 전체 스튜디오 실습실 바닥 왁스 작업으로 사용 제한</p>
                    <span className="text-xs text-slate-500 block mt-1">관리자 • 2시간 전</span>
                  </div>
                </div>
                <div className="p-3.5 bg-slate-900/60 border border-slate-800 rounded-xl flex items-start gap-3">
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-800 text-slate-400 mt-0.5">안내</span>
                  <div>
                    <p className="text-sm font-medium text-slate-200">2026학년도 하계 방학 기자재 및 시설 장기 대여 신청 일정 안내</p>
                    <span className="text-xs text-slate-500 block mt-1">관리자 • 1일 전</span>
                  </div>
                </div>
              </div>
            </section>

            {/* [📦 나의 예약 및 대여 내역] */}
            <section className="bg-[#111827] border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">📦 나의 예약 및 대여 내역</h3>
              <div className="space-y-3">
                {/* 대여 상태 카드 1 */}
                <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl flex justify-between items-center">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-slate-800 rounded-lg flex items-center justify-center text-lg">📷</div>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-200">Sony FX3 (FX3-002)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">반출 장비 대여 • 조원: 김철수, 박영희</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">대여 중</span>
                    <p className="text-xs text-slate-400 mt-1.5 font-medium">반납 예정: 6월 2일 (D-2)</p>
                  </div>
                </div>

                {/* 대여 상태 카드 2 */}
                <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl flex justify-between items-center">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-slate-800 rounded-lg flex items-center justify-center text-lg">🏢</div>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-200">Studio A (2학기 정기 촬영 실습)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">시설 예약 • 추가 장비: LIGHT-001</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">승인 대기</span>
                    <p className="text-xs text-slate-400 mt-1.5 font-medium">사용 시간: 6월 10일 13:00 ~ 16:00</p>
                  </div>
                </div>
              </div>
            </section>

          </div>

          {/* 오른쪽 1열: 빠른 실행 버튼 및 상태 요약 */}
          <div className="space-y-8">
            <section className="bg-gradient-to-br from-blue-600/20 to-indigo-600/5 border border-blue-500/20 rounded-2xl p-6">
              <h3 className="text-base font-semibold text-white mb-2">⚡ 빠른 예약하기</h3>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">원하는 기자재나 촬영용 스튜디오 슬롯을 신속하게 신청할 수 있습니다.</p>
              <div className="space-y-2">
                <button className="w-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm py-3 px-4 rounded-xl transition shadow-lg shadow-blue-600/10">
                  📦 기자재 반출 신청
                </button>
                <button className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm py-3 px-4 rounded-xl transition border border-slate-700">
                  🏢 스튜디오 시설 신청
                </button>
              </div>
            </section>
          </div>

        </div>
      </main>
    </div>
  );
}