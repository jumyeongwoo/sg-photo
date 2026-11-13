"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

// 카카오톡 공유 카드의 description은 2~3줄 넘으면 "..."으로 잘려서 안 보이므로,
// 전체 스케줄 안내 내용은 이 페이지(로그인 불필요)에 그대로 보여줌.
function NoticeContent() {
  const params = useSearchParams();
  const title = params.get("title") || "스튜디오 스케줄 안내";
  const msg = params.get("msg") || "";

  return (
    <div className="min-h-dvh bg-neutral-950 text-neutral-100 font-sans flex justify-center p-4 md:p-8">
      <div className="w-full max-w-2xl">
        <h1 className="text-lg md:text-xl font-bold mb-6 pb-4 border-b border-neutral-800 break-keep">{title}</h1>
        {msg ? (
          <p className="whitespace-pre-wrap break-keep text-sm md:text-base leading-relaxed">{msg}</p>
        ) : (
          <p className="text-sm text-neutral-500">안내 내용이 없습니다.</p>
        )}
      </div>
    </div>
  );
}

export default function StudioNoticePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-neutral-950" />}>
      <NoticeContent />
    </Suspense>
  );
}
