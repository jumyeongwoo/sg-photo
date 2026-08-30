"use client";
import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

const LOGO_B64 = 'data:image/png;base64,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';

function Section({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 mb-16">
      <div className="flex items-baseline gap-3 mb-8 pb-4 border-b border-[#333538]">
        <h2 className="text-xl font-bold text-white">{label}</h2>
      </div>
      {children}
    </section>
  );
}

function Step({ num, title, children }: { num: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex gap-5 mb-8 last:mb-0">
      <div className="shrink-0 pt-0.5">
        <span className="text-xs font-bold text-amber-500 font-mono tracking-wider">{num}</span>
      </div>
      <div className="flex-1">
        <div className="text-sm font-bold text-gray-100 mb-1.5 leading-snug">{title}</div>
        {children && <div className="text-sm text-gray-400 leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}

function Note({ children, variant = 'default' }: { children: React.ReactNode; variant?: 'default' | 'warn' }) {
  return (
    <div className={`border-l-2 pl-3 py-1 text-xs leading-relaxed mt-3 ${variant === 'warn' ? 'border-amber-500/60 text-amber-300/80' : 'border-[#444] text-gray-500'}`}>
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
  ];

  return (
    <div className="min-h-screen bg-[#131314] text-gray-200">

      {/* 헤더 */}
      <header className="border-b border-[#333538] bg-[#1E1F22]">
        <div className="max-w-2xl mx-auto px-6 py-7">
          <img src="/logo_photo.png" alt="신구대학교 사진영상콘텐츠과" className="h-8 w-auto mb-5 opacity-90" />
          <h1 className="text-2xl font-bold text-white leading-tight mb-1.5">
            스튜디오 &amp; 기자재<br className="sm:hidden" /> 이용 안내
          </h1>
          <p className="text-sm text-gray-500">스튜디오 예약, 기자재 대여 신청 방법을 안내합니다.</p>
        </div>
      </header>

      {/* 앵커 내비 */}
      <nav className="sticky top-0 z-30 bg-[#131314] border-b border-[#333538]">
        <div className="max-w-2xl mx-auto px-6 flex gap-0 overflow-x-auto scrollbar-hide">
          {navItems.map(item => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={() => setActiveSection(item.id)}
              className={`shrink-0 px-4 py-3.5 text-xs font-semibold border-b-2 transition ${
                activeSection === item.id
                  ? 'border-amber-500 text-amber-400'
                  : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}
            >
              {item.label}
            </a>
          ))}
        </div>
      </nav>

      {/* 본문 */}
      <main className="max-w-2xl mx-auto px-6 py-12">

        {/* ─── 스튜디오 예약 ─── */}
        <Section id="studio" label="스튜디오 예약 신청">

          <Step num="01" title="학교 G-Suite 계정으로 로그인합니다">
            <span className="font-mono text-gray-300 text-xs">@g.shingu.ac.kr</span> 계정으로 Google 로그인합니다.
          </Step>

          <Step num="02" title="스튜디오 예약 메뉴로 이동합니다">
            메인 화면 또는 사이드바에서 <strong className="text-gray-200 font-semibold">스튜디오 예약</strong>을 선택합니다.
          </Step>

          <Step num="03" title="이용 가능한 스케줄을 확인합니다">
            내 학년·반 조건에 맞는 스케줄만 표시됩니다. 각 스케줄에서 이용 날짜·시간과 선택 가능한 호실을 확인하세요.
            <Note>신청 기간이 시작되지 않은 스케줄은 버튼이 비활성화 상태로 표시됩니다.</Note>
          </Step>

          <Step num="04" title="미리 양식을 작성해 둡니다">
            예약 신청 시간 전에도 호실 선택, 팀원 추가, 메모 등 양식을 미리 작성해 둘 수 있습니다. 신청 시간이 되면 <strong className="text-gray-200 font-semibold">예약 신청</strong> 버튼이 활성화됩니다.
            <Note variant="warn">신청 시작과 동시에 경쟁이 있을 수 있으니 미리 작성해 두는 것을 권장합니다.</Note>
          </Step>

          <Step num="05" title="호실을 선택합니다">
            스케줄에서 이용 가능한 호실을 선택합니다. 이미 마감된 호실은 선택할 수 없습니다.
          </Step>

          <Step num="06" title="팀원을 추가합니다">
            <ul className="space-y-1 mt-1">
              <li><span className="text-gray-300">내부 학생</span> — 학번 또는 이름으로 검색하여 추가</li>
              <li><span className="text-gray-300">외부 모델 / 헤어메이크업 / 어시스턴트</span> — 인원 수 입력</li>
            </ul>
          </Step>

          <Step num="07" title="추가 기자재·메모를 입력하고 신청합니다">
            필요한 추가 기자재나 전달사항을 입력한 뒤 <strong className="text-gray-200 font-semibold">예약 신청</strong> 버튼을 누릅니다.
          </Step>

          {/* 예약 상태 */}
          <div className="mt-8 bg-[#1E1F22] border border-[#333538] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#333538]">
              <span className="text-[11px] font-bold text-gray-500 tracking-wider uppercase">예약 상태 안내</span>
            </div>
            <div className="divide-y divide-[#2a2a2a]">
              {[
                { chip: '대기중', chipCls: 'bg-amber-500/10 text-amber-400', desc: '담당자가 검토 중입니다.' },
                { chip: '승인완료', chipCls: 'bg-green-500/10 text-green-400', desc: '예약이 확정됐습니다. 해당 일시에 이용 가능합니다.' },
                { chip: '거절됨', chipCls: 'bg-red-500/10 text-red-400', desc: '예약이 거절됐습니다. 담당 교수님께 문의하세요.' },
              ].map(r => (
                <div key={r.chip} className="flex items-start gap-3 px-4 py-3">
                  <span className={`mt-0.5 shrink-0 text-[10px] font-bold px-2 py-0.5 rounded ${r.chipCls}`}>{r.chip}</span>
                  <span className="text-sm text-gray-400">{r.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </Section>

        {/* ─── 기자재 대여 ─── */}
        <Section id="equip" label="기자재 대여 신청">
          <Step num="01" title="기자재 대여 메뉴로 이동합니다">
            사이드바에서 <strong className="text-gray-200 font-semibold">외부 반출 예약</strong>을 선택합니다.
          </Step>
          <Step num="02" title="대여할 기자재를 선택합니다">
            대여 가능한 기자재 목록에서 필요한 항목과 수량을 선택합니다.
          </Step>
          <Step num="03" title="대여 신청을 완료합니다">
            신청 버튼을 눌러 대여 신청을 완료합니다. 담당자 승인 후 수령 가능합니다.
          </Step>
          <Step num="04" title="승인 확인 후 기자재를 수령합니다">
            <strong className="text-gray-200 font-semibold">승인완료</strong> 상태가 되면 지정 장소에서 수령합니다.
            <Note variant="warn">반납 기한을 반드시 지켜야 합니다. 연체 시 패널티가 부여됩니다.</Note>
          </Step>
          <Step num="05" title="기자재를 반납합니다">
            사용 후 지정 장소에 반납합니다.
          </Step>
        </Section>

        {/* ─── 앱 설치 ─── */}
        <Section id="install" label="스마트폰에 앱처럼 설치하기">
          <p className="text-sm text-gray-400 mb-6">홈 화면에 추가하면 앱처럼 편리하게 사용할 수 있습니다.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            <div className="bg-[#1E1F22] border border-[#333538] rounded-xl p-5">
              <div className="text-[11px] font-bold text-gray-500 tracking-wider uppercase mb-4">🍎 iPhone / iPad</div>
              <ol className="space-y-3">
                {[
                  <><strong className="text-gray-200">Safari</strong>로 접속합니다</>,
                  <>하단 <span className="font-mono bg-[#2a2a2a] px-1.5 py-0.5 rounded text-[11px] text-gray-300">공유 □↑</span> 버튼을 탭합니다</>,
                  <><span className="font-mono bg-[#2a2a2a] px-1.5 py-0.5 rounded text-[11px] text-gray-300">홈 화면에 추가</span>를 선택합니다</>,
                  <>이름 확인 후 <span className="font-mono bg-[#2a2a2a] px-1.5 py-0.5 rounded text-[11px] text-gray-300">추가</span>를 탭합니다</>,
                ].map((s, i) => (
                  <li key={i} className="flex gap-3 text-sm text-gray-400">
                    <span className="shrink-0 w-4 h-4 mt-0.5 text-[10px] font-bold bg-[#333538] rounded-full flex items-center justify-center text-gray-400">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              <Note>Safari에서만 홈 화면 추가가 가능합니다.</Note>
            </div>

            <div className="bg-[#1E1F22] border border-[#333538] rounded-xl p-5">
              <div className="text-[11px] font-bold text-gray-500 tracking-wider uppercase mb-4">🤖 Android</div>
              <ol className="space-y-3">
                {[
                  <><strong className="text-gray-200">Chrome</strong>으로 접속합니다</>,
                  <>오른쪽 상단 <span className="font-mono bg-[#2a2a2a] px-1.5 py-0.5 rounded text-[11px] text-gray-300">⋮</span> 메뉴를 탭합니다</>,
                  <><span className="font-mono bg-[#2a2a2a] px-1.5 py-0.5 rounded text-[11px] text-gray-300">홈 화면에 추가</span> 또는 <span className="font-mono bg-[#2a2a2a] px-1.5 py-0.5 rounded text-[11px] text-gray-300">앱 설치</span>를 선택합니다</>,
                  <><span className="font-mono bg-[#2a2a2a] px-1.5 py-0.5 rounded text-[11px] text-gray-300">설치</span>를 탭합니다</>,
                ].map((s, i) => (
                  <li key={i} className="flex gap-3 text-sm text-gray-400">
                    <span className="shrink-0 w-4 h-4 mt-0.5 text-[10px] font-bold bg-[#333538] rounded-full flex items-center justify-center text-gray-400">{i + 1}</span>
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

          <div className="text-[11px] font-bold text-gray-500 tracking-wider uppercase mb-4">이용 규정</div>
          <ul className="space-y-2.5 mb-10">
            {[
              '예약 시간을 반드시 지켜야 합니다.',
              '이용 후 장비와 소품을 원래 위치에 정리하고 퇴실해야 합니다.',
              '대여 기자재는 반납 기한 내에 반납해야 합니다.',
              '기자재 분실 또는 파손 시 즉시 담당 교수님께 보고해야 합니다.',
            ].map((rule, i) => (
              <li key={i} className="flex gap-3 text-sm text-gray-400">
                <span className="shrink-0 mt-1 w-1 h-1 rounded-full bg-[#555] translate-y-1.5" />
                {rule}
              </li>
            ))}
          </ul>

          <div className="text-[11px] font-bold text-gray-500 tracking-wider uppercase mb-4">패널티 기준</div>
          <div className="bg-[#1E1F22] border border-[#333538] rounded-xl overflow-hidden mb-4">
            <div className="divide-y divide-[#2a2a2a]">
              {[
                { count: '2회', color: 'text-amber-400', penalty: '1주 대여 정지' },
                { count: '3회', color: 'text-orange-400', penalty: '2주 대여 정지' },
                { count: '4회 이상', color: 'text-red-400', penalty: '학과 회의를 통한 징계 결정' },
              ].map(row => (
                <div key={row.count} className="flex items-center gap-4 px-4 py-3">
                  <span className={`shrink-0 w-16 text-sm font-bold font-mono ${row.color}`}>{row.count}</span>
                  <span className="text-sm text-gray-300">{row.penalty}</span>
                </div>
              ))}
            </div>
          </div>
          <Note variant="warn">
            대여 정지 기간 중 수업 실습이 필요한 경우 <strong className="text-amber-300">후순위 반출</strong>로 처리됩니다.
          </Note>

          <div className="mt-8 text-[11px] font-bold text-gray-500 tracking-wider uppercase mb-4">패널티 부여 사유</div>
          <ul className="space-y-2.5">
            {[
              '무단 노쇼 — 예약 후 사전 연락 없이 이용하지 않은 경우',
              '기자재 연체 반납 — 반납 기한 초과',
              '시설 및 기자재 파손·분실 미신고',
              '예약 인원 초과 이용',
              '스튜디오 정리 미흡 및 기타 규정 위반',
            ].map((item, i) => (
              <li key={i} className="flex gap-3 text-sm text-gray-400">
                <span className="shrink-0 mt-1 w-1 h-1 rounded-full bg-[#555] translate-y-1.5" />
                {item}
              </li>
            ))}
          </ul>

        </Section>

        {/* 홈으로 이동 */}
        <div className="pt-6 border-t border-[#333538] flex justify-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-3 bg-[#1E1F22] border border-[#333538] rounded-xl text-sm font-semibold text-gray-300 hover:text-white hover:border-[#555] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            홈페이지로 이동
          </Link>
        </div>

      </main>
    </div>
  );
}
