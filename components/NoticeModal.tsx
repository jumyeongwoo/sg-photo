"use client";
import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const LinkedNoticeCard = ({
  id,
  onLinkClick,
  isRecent,
}: {
  id: number;
  onLinkClick: (id: number) => void;
  isRecent: (date: string) => boolean;
}) => {
  const [notice, setNotice] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('notices')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        if (data) setNotice(data);
        setLoading(false);
      });
  }, [id]);

  if (loading)
    return (
      <div className="w-full p-4 my-2 bg-[#131314] border border-[#333538] rounded-xl text-center text-xs text-gray-500 animate-pulse">
        게시글을 불러오는 중...
      </div>
    );
  if (!notice) return null;

  return (
    <button
      onClick={() => onLinkClick(id)}
      className={`w-full text-left p-3.5 my-2 border rounded-xl flex items-start justify-between gap-4 transition group ${
        notice.is_urgent
          ? 'bg-red-500/5 hover:bg-red-500/10 border-red-500/20 hover:border-red-500/30'
          : 'bg-[#131314] hover:bg-[#282A2C] border-[#333538] hover:border-[#44474A]'
      }`}
    >
      <div className="flex items-start gap-3 overflow-hidden">
        {notice.is_urgent ? (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 mt-0.5 shrink-0">
            중요
          </span>
        ) : (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400 mt-0.5 shrink-0">
            일반
          </span>
        )}
        <div className="overflow-hidden">
          <div className="flex items-center gap-2">
            <span className="text-xs md:text-sm font-medium text-gray-200 block truncate">{notice.title}</span>
            {isRecent(notice.created_at) && (
              <span className="w-4 h-4 flex items-center justify-center text-[9px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">
                N
              </span>
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-1 line-clamp-1 break-keep">
            {(notice.content || '')
              .replace(/\{([^}]+)\}/g, '')
              .replace(/\[게시글:\d+\]/g, '[연관 공지사항]')
              .trim()
              .split('\n')[0]}
          </p>
        </div>
      </div>
    </button>
  );
};

export const renderParsedContent = (
  content: string,
  onLinkClick: (id: number) => void,
  isRecent: (date: string) => boolean
) => {
  if (!content) return null;
  return content.split(/(\{[^}]+\}|\[게시글:\d+\])/g).map((part, index) => {
    if (part.startsWith('{') && part.endsWith('}'))
      return (
        <img
          key={index}
          src={part.slice(1, -1)}
          alt="이미지"
          className="my-3 rounded-xl border border-[#333538] max-w-full block mx-auto"
        />
      );
    if (part.startsWith('[게시글:') && part.endsWith(']'))
      return (
        <LinkedNoticeCard
          key={index}
          id={parseInt(part.replace(/[^0-9]/g, ''), 10)}
          onLinkClick={onLinkClick}
          isRecent={isRecent}
        />
      );
    return <span key={index}>{part}</span>;
  });
};

interface Props {
  notice: any;
  onClose: () => void;
  onBack: () => void;
  onLinkClick: (id: number) => void;
  isRecent: (date: string) => boolean;
  showAuthor?: boolean;
}

export default function NoticeModal({ notice, onClose, onBack, onLinkClick, isRecent, showAuthor }: Props) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-[#1E1F22] border border-[#333538] rounded-2xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[80vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-[#131314] rounded-full border border-[#333538]"
        >
          ✕
        </button>
        <h2 className="text-xl font-bold mb-2 break-keep flex items-center gap-3 pr-10">
          {notice.is_urgent ? (
            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-500/20 text-red-400 shrink-0">중요</span>
          ) : (
            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-zinc-800 text-gray-400 shrink-0">일반</span>
          )}
          {notice.title}
        </h2>
        {showAuthor && (
          <div className="text-xs text-gray-500 pb-4 mb-4 border-b border-[#333538]">
            {new Date(notice.created_at).toLocaleString('ko-KR')} • {notice.author || '관리자'}
          </div>
        )}
        <div className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap overflow-y-auto flex-1 pr-2 custom-scrollbar mt-4">
          {renderParsedContent(notice.content, onLinkClick, isRecent)}
        </div>
        <button
          onClick={onBack}
          className="mt-6 w-full py-3 bg-[#282A2C] border border-[#333538] rounded-xl text-sm font-medium text-gray-200 transition hover:bg-[#333538]"
        >
          닫기
        </button>
      </div>
    </div>
  );
}
