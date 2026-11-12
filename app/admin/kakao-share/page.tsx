"use client";

import React, { useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { useAdminAuth, useLogout } from "@/lib/hooks";
import { getRoleBadge } from "@/lib/utils";
import { GraduationCap, Share2, Lightbulb, Link2, Image as ImageIcon, Plus, Trash2 } from "lucide-react";

declare global {
  interface Window {
    Kakao?: {
      init: (key: string) => void;
      isInitialized: () => boolean;
      Share: {
        sendDefault: (settings: Record<string, unknown>) => void;
      };
    };
  }
}

const KAKAO_JS_KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;

type ShareButton = { label: string; url: string };

export default function KakaoSharePage() {
  const { userInfo, isAuthLoading } = useAdminAuth();
  const handleLogout = useLogout();

  const [isSdkReady, setIsSdkReady] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [buttons, setButtons] = useState<ShareButton[]>([{ label: "", url: "" }]);
  const [customAlert, setCustomAlert] = useState<{ show: boolean; message: string }>({ show: false, message: "" });

  const handleSdkLoad = () => {
    if (!window.Kakao || !KAKAO_JS_KEY) return;
    if (!window.Kakao.isInitialized()) window.Kakao.init(KAKAO_JS_KEY);
    setIsSdkReady(true);
  };

  const updateButton = (index: number, field: keyof ShareButton, value: string) => {
    setButtons((prev) => prev.map((b, i) => (i === index ? { ...b, [field]: value } : b)));
  };

  const addButton = () => setButtons((prev) => (prev.length >= 2 ? prev : [...prev, { label: "", url: "" }]));
  const removeButton = (index: number) => setButtons((prev) => prev.filter((_, i) => i !== index));

  const handleShare = () => {
    if (!window.Kakao || !isSdkReady) {
      setCustomAlert({ show: true, message: "카카오 SDK가 아직 준비되지 않았습니다.\n잠시 후 다시 시도해주세요." });
      return;
    }
    if (!title.trim() || !linkUrl.trim()) {
      setCustomAlert({ show: true, message: "제목과 공유 링크는 필수입니다." });
      return;
    }

    // 카카오 피드(이미지) 템플릿만 버튼마다 다른 링크를 지원함 — 텍스트 템플릿은 버튼이 있어도
    // 기본 링크 하나로만 동작하므로, 이미지가 없을 땐 혼동을 주지 않도록 버튼을 보내지 않음.
    const validButtons = imageUrl.trim()
      ? buttons
          .filter((b) => b.label.trim() && b.url.trim())
          .slice(0, 2)
          .map((b) => ({ title: b.label.trim(), link: { webUrl: b.url.trim(), mobileWebUrl: b.url.trim() } }))
      : [];

    const link = { webUrl: linkUrl.trim(), mobileWebUrl: linkUrl.trim() };

    try {
      const payload: Record<string, unknown> = imageUrl.trim()
        ? { objectType: "feed", content: { title: title.trim(), description: description.trim(), imageUrl: imageUrl.trim(), link } }
        : { objectType: "text", text: description.trim() ? `${title.trim()}\n${description.trim()}` : title.trim(), link };
      // buttons 키는 값이 없을 때 undefined로라도 넣으면 카카오 SDK 검증에서 오류가 나므로, 있을 때만 추가.
      if (validButtons.length > 0) payload.buttons = validButtons;
      window.Kakao.Share.sendDefault(payload);
    } catch (err) {
      console.error("카카오톡 공유 실패:", err);
      const detail = err instanceof Error ? err.message : String(err);
      setCustomAlert({ show: true, message: `카카오톡 공유 창을 여는 중 오류가 발생했습니다.\n${detail}` });
    }
  };

  if (isAuthLoading) return null;

  return (
    <div className="w-full p-4 md:p-8 font-sans">
      <Script src="https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js" onLoad={handleSdkLoad} />

      {customAlert.show && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center mb-4"><Lightbulb className="w-6 h-6 text-indigo-400" /></div>
            <p className="text-base text-neutral-200 font-medium mb-8 break-keep whitespace-pre-wrap">{customAlert.message}</p>
            <button onClick={() => setCustomAlert({ show: false, message: "" })} className="w-full py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold transition shadow-lg shadow-indigo-900/20">확인</button>
          </div>
        </div>
      )}

      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 pb-4 border-b border-neutral-800 gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 flex items-center gap-2">
            <Share2 className="w-6 h-6 text-yellow-400" /> 카톡 공유
          </h2>
          <p className="text-xs md:text-sm text-neutral-400 mt-1">공지, 행사 안내 등을 카카오톡 채팅방으로 바로 공유할 메시지를 만듭니다.</p>
        </div>
        <div className="flex items-center space-x-3 w-full lg:w-auto justify-between lg:justify-end">
          <Link href="/" onClick={() => sessionStorage.setItem("viewAsStudent", "true")} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition shrink-0 flex items-center gap-1.5 shadow-sm">
            <GraduationCap className="w-4 h-4" /><span>학생</span>
          </Link>
          <div className="bg-neutral-900 border border-neutral-800 px-3 md:px-4 py-2 rounded-lg flex items-center space-x-3 truncate shadow-sm">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(userInfo?.role || '조교')}`}>{userInfo?.role || '조교'}</span>
            <span className="text-xs md:text-sm font-medium text-neutral-300 truncate">{userInfo ? <>{userInfo.prefix}<span className="font-bold text-neutral-100">{userInfo.name}</span>{userInfo.studentId}</> : '사용자'}</span>
          </div>
          <button onClick={handleLogout} className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition shrink-0 active:scale-[0.97]">로그아웃</button>
        </div>
      </header>

      {!KAKAO_JS_KEY && (
        <div className="flex items-start gap-2.5 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3.5 mb-6 max-w-3xl">
          <Lightbulb className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-300 font-medium leading-relaxed break-keep">
            카카오 공유 기능을 쓰려면 먼저 설정이 필요합니다. <a href="https://developers.kakao.com" target="_blank" rel="noopener noreferrer" className="underline font-bold">카카오 디벨로퍼스</a>에서 앱을 만들고 JavaScript 키를 발급받은 뒤,
            이 사이트 도메인(sg-photo.site)을 플랫폼에 등록하고, 발급받은 키를 Vercel 프로젝트 환경변수 <code className="bg-neutral-800 px-1 rounded">NEXT_PUBLIC_KAKAO_JS_KEY</code>에 등록하고 재배포해주세요.
          </p>
        </div>
      )}

      <div className="max-w-3xl">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 space-y-8 shadow-sm">
          <div className="space-y-5">
            <h2 className="text-base font-bold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2.5">
              <span className="bg-indigo-400/20 text-indigo-300 w-6 h-6 rounded-md flex items-center justify-center text-xs font-extrabold border border-indigo-400/30">1</span>
              메시지 작성
            </h2>
            <div>
              <label className="block text-sm font-medium text-neutral-400 mb-2">제목 <span className="text-red-400">*</span></label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예) 2026 사진영상콘텐츠과 졸업작품전 안내" className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/50 transition text-sm placeholder:text-neutral-600" />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-400 mb-2">설명</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="상세 내용을 입력하세요." rows={3} className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/50 resize-none custom-scrollbar transition text-sm placeholder:text-neutral-600" />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-400 mb-2 flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5" /> 이미지 URL (선택)</label>
              <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://... (외부에서 접근 가능한 이미지 주소, 비워두면 이미지 없는 텍스트 메시지로 보내집니다)" className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/50 transition text-sm placeholder:text-neutral-600" />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-400 mb-2 flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" /> 공유 링크 <span className="text-red-400">*</span></label>
              <input type="text" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://sg-photo.site/..." className="w-full bg-neutral-950 border border-neutral-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/50 transition text-sm placeholder:text-neutral-600" />
              <p className="text-[11px] text-neutral-500 mt-1.5">메시지를 누르면 이동할 주소입니다. 카카오 디벨로퍼스에 등록된 도메인만 연결됩니다.</p>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-base font-bold text-neutral-200 border-b border-neutral-800 pb-3 flex items-center gap-2.5">
              <span className="bg-indigo-400/20 text-indigo-300 w-6 h-6 rounded-md flex items-center justify-center text-xs font-extrabold border border-indigo-400/30">2</span>
              버튼 (선택, 최대 2개)
            </h2>
            {!imageUrl.trim() && (
              <p className="text-[11px] text-amber-400/90 break-keep">이미지가 있을 때만 버튼마다 다른 링크로 동작합니다. 이미지 없이 보내면 버튼 없이 공유 링크 하나로만 전송됩니다.</p>
            )}
            <div className="space-y-3">
              {buttons.map((b, i) => (
                <div key={i} className="flex flex-col sm:flex-row gap-2">
                  <input type="text" value={b.label} onChange={(e) => updateButton(i, "label", e.target.value)} placeholder="버튼 이름 (예: 자세히 보기)" className="sm:w-48 bg-neutral-950 border border-neutral-800 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-indigo-400/50 transition text-sm placeholder:text-neutral-600" />
                  <input type="text" value={b.url} onChange={(e) => updateButton(i, "url", e.target.value)} placeholder="https://... 버튼을 누르면 이동할 링크" className="flex-1 bg-neutral-950 border border-neutral-800 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-indigo-400/50 transition text-sm placeholder:text-neutral-600" />
                  <button type="button" onClick={() => removeButton(i)} className="shrink-0 px-3 py-2.5 text-red-400 hover:bg-red-500/10 rounded-lg transition flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              {buttons.length < 2 && (
                <button type="button" onClick={addButton} className="flex items-center gap-1.5 text-xs font-bold text-indigo-300 hover:text-indigo-200 transition"><Plus className="w-3.5 h-3.5" /> 버튼 추가</button>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-neutral-800">
            <button onClick={handleShare} disabled={!KAKAO_JS_KEY} className="w-full bg-[#FEE500] hover:bg-[#FDD835] disabled:opacity-40 disabled:cursor-not-allowed text-[#191919] px-8 py-3.5 rounded-lg font-bold transition shadow-lg flex items-center justify-center gap-2 active:scale-[0.97]">
              <Share2 className="w-5 h-5" /> 카카오톡으로 공유하기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
