import React from 'react';
import Link from 'next/link';
import { Phone } from 'lucide-react';

export default function PrivacyPolicy() {
  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-200 font-sans p-4 md:p-8 flex justify-center">
      {/* 🔥 max-w-3xl -> max-w-4xl 로 가로 너비 확장 */}
      <div className="w-full max-w-4xl bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-2xl flex flex-col my-8">
        
        <div className="p-6 md:p-8 border-b border-neutral-800 flex items-center justify-between sticky top-0 bg-neutral-900 z-10">
          <div className="flex flex-col gap-3">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-6 md:h-8 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
            <h1 className="text-2xl md:text-3xl font-extrabold text-neutral-100 tracking-tight text-balance">개인정보 처리방침</h1>
          </div>
          <Link href="/" className="px-5 py-2.5 bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 hover:text-red-300 rounded-lg text-sm font-bold transition shrink-0">
            돌아가기
          </Link>
        </div>

        <div className="p-6 md:p-8 overflow-y-auto space-y-10 text-sm md:text-base text-neutral-300 leading-relaxed custom-scrollbar break-keep text-pretty">
          <section>
            <p>
              신구대학교 사진영상콘텐츠과(이하 '학과')는 학생들의 개인정보를 중요시하며, "개인정보 보호법" 등 관련 법령을 준수하고 있습니다. 학과는 본 개인정보 처리방침을 통하여 제공하시는 개인정보가 어떠한 용도와 방식으로 이용되고 있으며, 개인정보 보호를 위해 어떠한 조치가 취해지고 있는지 알려드립니다.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-yellow-500 pl-3 text-balance">1. 수집하는 개인정보 항목 및 수집 방법</h2>
            <ul className="list-disc list-outside space-y-2.5 ml-2 pl-4">
              <li><strong>수집 항목:</strong> 성명, 학번, 이메일(Google Workspace 계정), 학년, 반, 역할(학생, 근로, 조교 등), 대여 및 예약 기록, 패널티 내역</li>
              <li><strong>수집 방법:</strong> 시스템 최초 로그인(SSO 연동) 및 시스템 내 대여/예약 신청 시 수집</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-yellow-500 pl-3 text-balance">2. 개인정보의 수집 및 이용 목적</h2>
            <ul className="list-disc list-outside space-y-2.5 ml-2 pl-4">
              <li>기자재 대여 및 스튜디오 예약 시스템 이용에 따른 본인 식별 및 인증</li>
              <li>대여 물품의 분실, 파손, 연체 등 관리 및 패널티 부여</li>
              <li>학과 주요 공지사항 전달 및 시스템 이용 관련 안내</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-yellow-500 pl-3 text-balance">3. 개인정보의 보유 및 이용 기간</h2>
            <p>
              원칙적으로, 학과 소속 학생의 신분이 유지되는 동안(졸업, 자퇴, 제적 등 학적 변동 발생 전까지) 개인정보를 보존합니다. 단, 대여 기록 및 패널티 내역은 학과 내규에 따라 매 학기 말 또는 학년도 말에 초기화되거나 별도 분리 보관될 수 있습니다.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-yellow-500 pl-3 text-balance">4. 개인정보의 파기 절차 및 방법</h2>
            <p>
              이용자의 개인정보는 원칙적으로 보유기간이 경과하거나 처리목적이 달성된 경우에는 지체 없이 파기합니다. 전자적 파일 형태로 저장된 개인정보는 기록을 재생할 수 없는 기술적 방법을 사용하여 삭제합니다.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-yellow-500 pl-3 text-balance">5. 이용자의 권리와 그 행사방법</h2>
            <p>
              이용자는 언제든지 등록되어 있는 자신의 개인정보를 조회하거나 수정할 수 있으며, 시스템 관리자에게 삭제를 요청할 수 있습니다. 단, 시스템의 필수적인 이용을 위해 학적이 확인된 계정의 삭제 시 대여 시스템 이용이 불가능합니다.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-yellow-500 pl-3 text-balance">6. 문의처</h2>
            <p>
              본 시스템 및 개인정보 관련 문의사항은 사진영상콘텐츠과 학과 사무실로 문의해 주시기 바랍니다.<br />
              <span className="block mt-2 text-sm text-neutral-400">
                <Phone className="w-3.5 h-3.5 inline-block align-text-bottom mr-1 text-neutral-400" /> 031-740-1319 | 성남시 중원구 광명로 377(금광2동 2685) 남관 105호 정보미디어학부 사무실
              </span>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}