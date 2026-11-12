"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";

// 카카오톡 공유 메시지의 링크는 카카오 디벨로퍼스에 등록된 도메인(sg-photo.site)만
// 실제로 이동이 되고, naver.com 같은 외부 도메인은 등록할 수 없어 그대로 걸면 무시됨.
// 그래서 외부 링크는 일단 이 페이지(내 도메인)로 보낸 뒤 여기서 다시 외부로 리다이렉트함.
function GoRedirect() {
  const params = useSearchParams();

  useEffect(() => {
    const to = params.get("to");
    if (!to) return;
    try {
      const target = new URL(to);
      if (target.protocol === "http:" || target.protocol === "https:") {
        window.location.replace(target.toString());
      }
    } catch {
      // 잘못된 주소면 그냥 아무 것도 하지 않음 (아래 안내 문구만 보임)
    }
  }, [params]);

  return (
    <div className="min-h-dvh bg-neutral-950 flex items-center justify-center text-neutral-400 text-sm font-sans">
      이동 중입니다...
    </div>
  );
}

export default function GoPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-neutral-950 flex items-center justify-center text-neutral-400 text-sm font-sans">이동 중입니다...</div>}>
      <GoRedirect />
    </Suspense>
  );
}
