import React from 'react';
import Link from 'next/link';

export default function TermsOfService() {
  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-200 font-sans p-4 md:p-8 flex justify-center">
      {/* 🔥 max-w-3xl -> max-w-4xl 로 가로 너비 확장 */}
      <div className="w-full max-w-4xl bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-2xl flex flex-col my-8">
        
        <div className="p-6 md:p-8 border-b border-neutral-800 flex items-center justify-between sticky top-0 bg-neutral-900 z-10">
          <div className="flex flex-col gap-3">
            <Link href="/">
              <img src="/logo_photo.png" alt="로고" className="h-6 md:h-8 w-auto opacity-90 hover:opacity-100 transition cursor-pointer" />
            </Link>
            <h1 className="text-2xl md:text-3xl font-extrabold text-neutral-100 tracking-tight text-balance">서비스 이용약관</h1>
          </div>
          <Link href="/" className="px-5 py-2.5 bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 hover:text-red-300 rounded-lg text-sm font-bold transition shrink-0">
            돌아가기
          </Link>
        </div>

        <div className="p-6 md:p-8 overflow-y-auto space-y-10 text-sm md:text-base text-neutral-300 leading-relaxed custom-scrollbar break-keep text-pretty">
          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-blue-500 pl-3 text-balance">제 1 조 (목적)</h2>
            <p>
              본 약관은 신구대학교 사진영상콘텐츠과(이하 '학과')가 제공하는 기자재 및 스튜디오 대여 시스템(이하 '서비스')의 이용 조건, 절차, 책임 사항 및 기타 필요한 사항을 규정함을 목적으로 합니다.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-blue-500 pl-3 text-balance">제 2 조 (이용 자격)</h2>
            <p>
              본 서비스는 신구대학교 사진영상콘텐츠과에 재학 중인 학생 및 학과에서 승인한 교직원(조교, 교수 등)만이 이용할 수 있으며, 타인에게 계정을 양도하거나 대여 권한을 위임할 수 없습니다. 타인의 명의를 도용하여 대여할 경우 강력한 제재를 받을 수 있습니다.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-blue-500 pl-3 text-balance">제 3 조 (기자재 및 스튜디오 대여)</h2>
            <ul className="list-disc list-outside space-y-2.5 ml-2 pl-4">
              <li>이용자는 학과가 정한 규정과 절차에 따라 대여 시스템을 통해 사전에 예약을 진행해야 합니다.</li>
              <li>대여한 기자재 및 스튜디오의 사용 목적은 학업 및 전공 관련 활동으로 제한됩니다. 상업적 목적의 사용은 원칙적으로 금지됩니다.</li>
              <li>대여 물품 수령 시 이용자는 물품의 상태(파손, 작동 여부 등)를 반드시 확인해야 하며, 이상이 있을 경우 즉시 관리자에게 보고해야 합니다. 보고하지 않은 파손에 대한 책임은 이용자에게 있습니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-blue-500 pl-3 text-balance">제 4 조 (반납 및 연체)</h2>
            <ul className="list-disc list-outside space-y-2.5 ml-2 pl-4">
              <li>이용자는 지정된 반납 일시 및 장소에 맞추어 기자재를 정상적인 상태로 반납해야 합니다.</li>
              <li>사전 연락 없이 지정된 시간을 초과하여 반납하는 경우 '연체'로 간주되며, 학과 내규에 따른 패널티가 부여됩니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-blue-500 pl-3 text-balance">제 5 조 (손해배상 및 패널티)</h2>
            <ul className="list-disc list-outside space-y-2.5 ml-2 pl-4">
              <li><strong>파손 및 분실:</strong> 이용자의 부주의 또는 과실로 인해 기자재가 파손되거나 분실된 경우, 이용자는 수리비를 전액 부담하거나 동일한 스펙의 장비로 변상해야 합니다.</li>
              <li><strong>패널티:</strong> 연체, 미반납, 장비 무단 양도, 대여 목적 위반 등의 사유가 발생할 경우, 학과는 패널티를 부여할 수 있으며 누적 패널티에 따라 일정 기간 대여가 제한될 수 있습니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-blue-500 pl-3 text-balance">제 6 조 (서비스 제공의 중지)</h2>
            <p>
              학과는 시스템 점검, 교체, 고장, 통신 두절 또는 천재지변 등의 불가항력적인 사유가 발생한 경우에는 서비스의 제공을 일시적으로 중단할 수 있습니다.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-neutral-100 mb-4 border-l-4 border-blue-500 pl-3 text-balance">제 7 조 (기타)</h2>
            <p>
              본 약관에 명시되지 않은 사항은 신구대학교 학칙 및 사진영상콘텐츠과 내부 규정에 따릅니다.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}