"use client";
import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

function Section({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-44 mb-16 md:mb-20">
      <div className="flex items-baseline gap-3 mb-6 md:mb-8 pb-3 md:pb-4 border-b border-neutral-800">
        <h2 className="text-xl md:text-2xl font-bold text-white text-balance">{label}</h2>
      </div>
      {children}
    </section>
  );
}

function Step({ num, title, children }: { num: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex gap-4 md:gap-6 mb-7 md:mb-9 last:mb-0">
      <div className="shrink-0 pt-0.5">
        <span className="text-xs md:text-sm font-bold text-amber-500 font-mono tracking-wider">{num}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm md:text-base font-semibold text-neutral-100 mb-1.5 md:mb-2 leading-snug text-pretty">{title}</div>
        {children && <div className="text-sm text-neutral-400 leading-relaxed text-pretty">{children}</div>}
      </div>
    </div>
  );
}

function Note({ children, variant = 'default' }: { children: React.ReactNode; variant?: 'default' | 'warn' }) {
  return (
    <div className={`border-l-2 pl-3 py-1 text-xs leading-relaxed mt-3 ${variant === 'warn' ? 'border-amber-500/60 text-amber-300/80' : 'border-[#444] text-neutral-500'}`}>
      {children}
    </div>
  );
}

export default function GuidePage() {
  const [activeSection, setActiveSection] = useState('studio');

  const navItems = [
    { id: 'studio', label: '스튜디오 예약' },
    { id: 'equip', label: '기자재 대여' },
    { id: 'install', label: '앱 설치' },
    { id: 'rules', label: '주의사항' },
    { id: 'penalty-check', label: '패널티 확인' },
  ];

  return (
    <div className="guide-page min-h-dvh bg-neutral-950 text-neutral-200">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@300;400;500;600;700;800&display=swap');
        .guide-page, .guide-page * {
          font-family: 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;
        }
        .scrollbar-none::-webkit-scrollbar { display: none; }
        .scrollbar-none { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* 상단 고정 영역: 헤더 + 탭 내비 */}
      <div className="sticky top-0 z-30 bg-neutral-900 border-b border-neutral-800 shadow-md">
        {/* 헤더 */}
        <header className="max-w-5xl mx-auto px-4 md:px-8 pt-4 md:pt-5 pb-3 md:pb-4">
          <img
            src="/logo_photo.png"
            alt="신구대학교 사진영상콘텐츠과"
            className="h-6 md:h-8 w-auto mb-2.5 md:mb-4 opacity-90"
          />
          <h1 className="text-base md:text-xl font-bold text-white leading-snug text-balance">
            스튜디오 예약 및 기자재 대여 시스템 이용 안내
          </h1>
        </header>

        {/* 앵커 내비 */}
        <nav className="max-w-5xl mx-auto px-4 md:px-8 flex gap-0 overflow-x-auto scrollbar-none">
          {navItems.map(item => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={() => setActiveSection(item.id)}
              className={`shrink-0 px-3 md:px-4 py-3 text-xs font-semibold border-b-2 transition whitespace-nowrap ${
                activeSection === item.id
                  ? 'border-amber-500 text-amber-400'
                  : 'border-transparent text-neutral-500 hover:text-neutral-300'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>

      {/* 본문 */}
      <main className="max-w-5xl mx-auto px-4 md:px-8 py-10 md:py-14">

        {/* ─── 스튜디오 예약 ─── */}
        <Section id="studio" label="스튜디오 예약 신청">

          <Step num="01" title="학교 G-Suite 계정으로 로그인합니다">
            <span className="font-mono text-neutral-300">@g.shingu.ac.kr</span> 계정으로 Google 로그인합니다.
          </Step>

          <Step num="02" title="스튜디오 예약 메뉴로 이동합니다">
            메인 화면 또는 사이드바에서 <strong className="text-neutral-200 font-semibold">스튜디오 예약</strong>을 선택합니다.
          </Step>

          <Step num="03" title="이용 가능한 스케줄을 확인합니다">
            내 학년·반 조건에 맞는 스케줄만 표시됩니다. 각 스케줄에서 이용 날짜·시간과 선택 가능한 호실을 확인하세요.
            <Note>신청 기간이 시작되지 않은 스케줄은 버튼이 비활성화 상태로 표시됩니다.</Note>
          </Step>

          <Step num="04" title="미리 양식을 작성해 둡니다">
            예약 신청 시간 전에도 호실 선택, 팀원 추가, 메모 등 양식을 미리 작성해 둘 수 있습니다. 신청 시간이 되면 <strong className="text-neutral-200 font-semibold">예약 신청</strong> 버튼이 활성화됩니다.
            <Note variant="warn">신청 시작과 동시에 경쟁이 있을 수 있으니 미리 작성해 두는 것을 권장합니다.</Note>
          </Step>

          <Step num="05" title="호실을 선택합니다">
            스케줄에서 이용 가능한 호실을 선택합니다. 이미 마감된 호실은 선택할 수 없습니다.
          </Step>

          <Step num="06" title="팀원을 추가합니다">
            <ul className="space-y-1.5 mt-1">
              <li><span className="text-neutral-300 font-medium">내부 학생</span> — 학번 또는 이름으로 검색 후 목록에서 <strong className="text-neutral-200">클릭</strong>하여 등록합니다. 검색만 하고 클릭하지 않으면 추가되지 않습니다.</li>
              <li><span className="text-neutral-300 font-medium">외부 모델 / 헤어메이크업 / 어시스턴트</span> — 인원 수 입력</li>
            </ul>
          </Step>

          <Step num="07" title="추가 기자재·메모를 입력하고 신청합니다">
            필요한 추가 기자재나 전달사항을 입력한 뒤 <strong className="text-neutral-200 font-semibold">예약 신청</strong> 버튼을 누릅니다.
          </Step>

          {/* 예약 상태 */}
          <div className="mt-8 md:mt-10 bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden">
            <div className="px-4 md:px-5 py-3 border-b border-neutral-800">
              <span className="text-xs font-bold text-neutral-500 tracking-wider uppercase">예약 상태 안내</span>
            </div>
            <div className="divide-y divide-neutral-800">
              {[
                { chip: '대기중', chipCls: 'bg-amber-500/10 text-amber-400', desc: '담당자가 검토 중입니다.' },
                { chip: '승인완료', chipCls: 'bg-green-500/10 text-green-400', desc: '예약이 확정됐습니다. 해당 일시에 이용 가능합니다.' },
                { chip: '거절됨', chipCls: 'bg-red-500/10 text-red-400', desc: '예약이 거절됐습니다. 조교에게 문의하세요.' },
              ].map(r => (
                <div key={r.chip} className="flex items-start gap-3 md:gap-4 px-4 md:px-5 py-3.5 md:py-4">
                  <span className={`mt-0.5 shrink-0 text-xs font-bold px-2 md:px-2.5 py-0.5 md:py-1 rounded ${r.chipCls}`}>{r.chip}</span>
                  <span className="text-sm text-neutral-400">{r.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </Section>

        {/* ─── 기자재 대여 ─── */}
        <Section id="equip" label="기자재 대여 신청">
          <Step num="01" title="기자재 대여 메뉴로 이동합니다">
            사이드바에서 <strong className="text-neutral-200 font-semibold">외부 반출 예약</strong>을 선택합니다.
          </Step>
          <Step num="02" title="대여할 기자재를 선택합니다">
            대여 가능한 기자재 목록에서 필요한 항목과 수량을 선택합니다.
          </Step>
          <Step num="03" title="추가 인원을 입력합니다">
            <ul className="space-y-1.5 mt-1">
              <li><span className="text-neutral-300 font-medium">내부 학생</span> — 학번 또는 이름으로 검색 후 목록에서 <strong className="text-neutral-200">클릭</strong>하여 등록합니다. 검색만 하고 클릭하지 않으면 추가되지 않습니다.</li>
              <li><span className="text-neutral-300 font-medium">외부 인원</span> — 함께 사용할 외부 인원 수를 입력합니다.</li>
            </ul>
          </Step>
          <Step num="04" title="대여 신청을 완료합니다">
            신청 버튼을 눌러 대여 신청을 완료합니다. 담당자 승인 후 수령 가능합니다.
          </Step>
          <Step num="05" title="승인 확인 후 기자재를 수령합니다">
            <strong className="text-neutral-200 font-semibold">승인완료</strong> 상태가 되면 지정 장소에서 수령합니다.
            <Note variant="warn">반납 기한을 반드시 지켜야 합니다. 연체 시 패널티가 부여됩니다.</Note>
          </Step>
          <Step num="06" title="기자재를 반납합니다">
            사용 후 지정 장소에 반납합니다.
          </Step>
        </Section>

        {/* ─── 앱 설치 ─── */}
        <Section id="install" label="스마트폰에 앱처럼 설치하기">
          <p className="text-sm text-neutral-400 mb-6 md:mb-8 leading-relaxed">홈 화면에 추가하면 앱처럼 편리하게 사용할 수 있습니다.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5">

            <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-5 md:p-6">
              <div className="text-xs font-bold text-neutral-500 tracking-wider uppercase mb-4 md:mb-5">🍎 iPhone / iPad</div>
              <ol className="space-y-3 md:space-y-4">
                {[
                  <><strong className="text-neutral-200 font-semibold">Safari</strong>로 접속합니다</>,
                  <>하단 <span className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-neutral-300">공유 □↑</span> 버튼을 탭합니다</>,
                  <><span className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-neutral-300">홈 화면에 추가</span>를 선택합니다</>,
                  <>이름 확인 후 <span className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-neutral-300">추가</span>를 탭합니다</>,
                ].map((s, i) => (
                  <li key={i} className="flex gap-3 text-sm text-neutral-400">
                    <span className="shrink-0 w-5 h-5 mt-0.5 text-[10px] font-bold bg-neutral-800 rounded-full flex items-center justify-center text-neutral-400">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              <Note>Safari에서만 홈 화면 추가가 가능합니다.</Note>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-5 md:p-6">
              <div className="text-xs font-bold text-neutral-500 tracking-wider uppercase mb-4 md:mb-5">🤖 Android</div>
              <ol className="space-y-3 md:space-y-4">
                {[
                  <><strong className="text-neutral-200 font-semibold">Chrome</strong>으로 접속합니다</>,
                  <>오른쪽 상단 <span className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-neutral-300">⋮</span> 메뉴를 탭합니다</>,
                  <><span className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-neutral-300">홈 화면에 추가</span> 또는 <span className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-neutral-300">앱 설치</span>를 선택합니다</>,
                  <><span className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-xs text-neutral-300">설치</span>를 탭합니다</>,
                ].map((s, i) => (
                  <li key={i} className="flex gap-3 text-sm text-neutral-400">
                    <span className="shrink-0 w-5 h-5 mt-0.5 text-[10px] font-bold bg-neutral-800 rounded-full flex items-center justify-center text-neutral-400">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              <Note>기기나 Android 버전에 따라 메뉴 이름이 다를 수 있습니다.</Note>
            </div>

          </div>
        </Section>

        {/* ─── 주의사항 / 패널티 ─── */}
        <Section id="rules" label="주의사항 및 패널티">

          <div className="text-xs font-bold text-neutral-500 tracking-wider uppercase mb-4 md:mb-5">이용 규정</div>
          <ul className="space-y-3 mb-10 md:mb-12">
            {[
              '예약 시간을 반드시 지켜야 합니다.',
              '이용 후 장비와 소품을 원래 위치에 정리하고 퇴실해야 합니다.',
              '대여 기자재는 반납 기한 내에 반납해야 합니다.',
              '기자재 분실 또는 파손 시 즉시 조교에게 보고해야 합니다.',
            ].map((rule, i) => (
              <li key={i} className="flex gap-3 text-sm text-neutral-400">
                <span className="shrink-0 mt-2 w-1 h-1 rounded-full bg-[#555]" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>

          <div className="text-xs font-bold text-neutral-500 tracking-wider uppercase mb-4 md:mb-5">패널티 기준</div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden mb-4">
            <div className="divide-y divide-neutral-800">
              {[
                { count: '2회', color: 'text-amber-400', penalty: '1주 대여 정지' },
                { count: '3회', color: 'text-orange-400', penalty: '2주 대여 정지' },
                { count: '4회 이상', color: 'text-red-400', penalty: '학과 회의를 통한 징계 결정' },
              ].map(row => (
                <div key={row.count} className="flex items-center gap-4 md:gap-5 px-4 md:px-5 py-3.5 md:py-4">
                  <span className={`shrink-0 w-16 md:w-20 text-sm font-bold font-mono ${row.color}`}>{row.count}</span>
                  <span className="text-sm text-neutral-300">{row.penalty}</span>
                </div>
              ))}
            </div>
          </div>
          <Note variant="warn">
            대여 정지 기간 중 수업 실습이 필요한 경우 <strong className="text-amber-300">후순위 반출</strong>로 처리됩니다.
          </Note>

          <div className="mt-8 md:mt-10 text-xs font-bold text-neutral-500 tracking-wider uppercase mb-4 md:mb-5">패널티 부여 사유</div>
          <ul className="space-y-3">
            {[
              '무단 노쇼 — 예약 후 사전 연락 없이 이용하지 않은 경우',
              '기자재 연체 반납 — 반납 기한 초과',
              '시설 및 기자재 파손·분실 미신고',
              '예약 인원 초과 이용',
              '스튜디오 정리 미흡 및 기타 규정 위반',
            ].map((item, i) => (
              <li key={i} className="flex gap-3 text-sm text-neutral-400">
                <span className="shrink-0 mt-2 w-1 h-1 rounded-full bg-[#555]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

        </Section>

        {/* ─── 패널티 확인 방법 ─── */}
        <Section id="penalty-check" label="패널티 확인 방법">
          <p className="text-sm text-neutral-400 mb-6 md:mb-8 leading-relaxed">
            내 패널티 현황과 상세 내역은 사이드바 하단에서 바로 확인할 수 있습니다.
          </p>

          <div className="bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden mb-6">
            <div className="px-4 md:px-5 py-3 border-b border-neutral-800">
              <span className="text-xs font-bold text-neutral-500 tracking-wider uppercase">사이드바 하단 패널티 영역</span>
            </div>
            <div className="divide-y divide-neutral-800">
              {[
                {
                  title: '누적 점수 표시',
                  desc: <>사이드바 하단 <strong className="text-neutral-300">패널티 현황</strong> 박스에서 현재 누적 패널티 점수를 확인할 수 있습니다.</>,
                },
                {
                  title: '상세 내역 확인',
                  desc: <><strong className="text-neutral-300">패널티 내역 확인</strong> 링크를 클릭하면 부여된 패널티 사유와 날짜를 상세하게 확인할 수 있습니다.</>,
                },
                {
                  title: '신규 패널티 알림',
                  desc: <>최근 7일 이내 새로운 패널티가 부여되면 링크 옆에 <span className="inline-flex items-center justify-center w-4 h-4 text-[9px] font-bold rounded-full bg-red-500 text-white align-middle">N</span> 표시가 나타납니다.</>,
                },
                {
                  title: '초기화 주기',
                  desc: <>패널티는 <strong className="text-neutral-300">매 학기 초</strong>에 초기화됩니다.</>,
                },
              ].map((row, i) => (
                <div key={i} className="px-4 md:px-5 py-4">
                  <div className="text-sm font-semibold text-neutral-200 mb-1">{row.title}</div>
                  <div className="text-sm text-neutral-400 leading-relaxed">{row.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <Note variant="warn">
            패널티 내역에 이의가 있을 경우 조교에게 직접 문의하세요.
          </Note>
        </Section>

        {/* 홈으로 이동 */}
        <div className="border-t border-neutral-800 pt-6">
          <Link
            href="/"
            className="flex items-center justify-center gap-2 w-full py-4 bg-neutral-900 border border-neutral-800 rounded-lg text-sm font-semibold text-neutral-400 hover:text-white hover:border-[#555] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            홈페이지로 이동
          </Link>
        </div>

      </main>
    </div>
  );
}
