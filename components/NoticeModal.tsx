"use client";
import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ExternalLink } from 'lucide-react';

const parseInlineFormatting = (text: string): React.ReactNode => {
  const regex = /(\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|__[^_\n]+?__|~~[^~\n]+?~~|\[[^\]\n]+?\]\(https?:\/\/[^)\n]+?\)|https?:\/\/\S+)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<React.Fragment key={k++}>{text.slice(lastIndex, match.index)}</React.Fragment>);
    }
    const token = match[0];
    const key = k++;
    if (token.startsWith('**')) {
      parts.push(<strong key={key} className="font-bold text-neutral-100">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*')) {
      parts.push(<em key={key} className="italic">{token.slice(1, -1)}</em>);
    } else if (token.startsWith('__')) {
      parts.push(<u key={key}>{token.slice(2, -2)}</u>);
    } else if (token.startsWith('~~')) {
      parts.push(<s key={key} className="line-through opacity-70">{token.slice(2, -2)}</s>);
    } else if (token.startsWith('[')) {
      const m = token.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (m) parts.push(
        <a key={key} href={m[2]} target="_blank" rel="noopener noreferrer"
          className="text-blue-400 hover:text-blue-300 underline underline-offset-2 break-all transition">{m[1]}</a>
      );
    } else if (token.startsWith('http')) {
      parts.push(
        <a key={key} href={token} target="_blank" rel="noopener noreferrer"
          className="text-blue-400 hover:text-blue-300 underline underline-offset-2 break-all transition">{token}</a>
      );
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) {
    parts.push(<React.Fragment key={k++}>{text.slice(lastIndex)}</React.Fragment>);
  }
  return parts.length === 0 ? <>{text}</> : <>{parts}</>;
};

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
    supabase.from('notices').select('*').eq('id', id).single().then(({ data }) => {
      if (data) setNotice(data);
      setLoading(false);
    });
  }, [id]);

  if (loading)
    return (
      <div className="mr-4 my-0.5 px-3 py-3 bg-neutral-950 border border-neutral-800 rounded-lg text-center text-xs text-neutral-500 animate-pulse">
        불러오는 중...
      </div>
    );
  if (!notice) return null;

  return (
    <div className="block my-0.5 mr-4">
      <button
        onClick={() => onLinkClick(id)}
        className={`w-full text-left px-3 py-3 border rounded-lg flex items-center gap-3 transition group ${
          notice.is_urgent
            ? 'bg-red-500/5 hover:bg-red-500/10 border-red-500/20 hover:border-red-500/30'
            : 'bg-neutral-950 hover:bg-neutral-800 border-neutral-800 hover:border-neutral-700'
        }`}
      >
        {notice.is_urgent ? (
          <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-red-500/20 text-red-400 shrink-0">중요</span>
        ) : (
          <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-neutral-800 text-neutral-400 shrink-0">일반</span>
        )}
        <span className="text-xs font-medium text-neutral-200 truncate flex-1">{notice.title}</span>
        {isRecent(notice.created_at) && (
          <span className="w-3.5 h-3.5 flex items-center justify-center text-[8px] font-bold rounded-full bg-red-500 text-white shrink-0 leading-none">N</span>
        )}
        <span className="flex items-center gap-1 text-[10px] text-neutral-500 group-hover:text-neutral-300 shrink-0 transition">
          <ExternalLink size={11} />
          <span className="hidden sm:inline">보기</span>
        </span>
      </button>
    </div>
  );
};

export const renderParsedContent = (
  content: string,
  onLinkClick: (id: number) => void,
  isRecent: (date: string) => boolean
) => {
  if (!content) return null;
  return content.trimEnd().split(/(\{[^}]+\}|\[게시글:\d+\])/g).map((part, index) => {
    if (part.startsWith('{') && part.endsWith('}'))
      return (
        <img
          key={index}
          src={part.slice(1, -1)}
          alt="이미지"
          className="my-3 rounded-lg border border-neutral-800 max-w-full block mx-auto"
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
    if (!part.trim()) return null;
    return <span key={index}>{parseInlineFormatting(part)}</span>;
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
        className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[80vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="닫기"
          className="absolute top-4 right-4 text-neutral-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-neutral-950 rounded-full border border-neutral-800"
        >
          ✕
        </button>
        <h2 className="text-xl font-bold mb-2 break-keep text-balance flex items-center gap-3 pr-10">
          {notice.is_urgent ? (
            <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-red-500/20 text-red-400 border border-red-500/30 shrink-0">중요</span>
          ) : (
            <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-neutral-800 text-neutral-400 border border-neutral-700 shrink-0">일반</span>
          )}
          {notice.title}
        </h2>
        {showAuthor && (
          <div className="text-xs text-neutral-500 pb-4 mb-4 border-b border-neutral-800">
            {new Date(notice.created_at).toLocaleString('ko-KR')} • {notice.author || '관리자'}
          </div>
        )}
        <div className="text-neutral-300 text-sm leading-relaxed whitespace-pre-wrap overflow-y-auto flex-1 pr-2 custom-scrollbar mt-4">
          {renderParsedContent(notice.content, onLinkClick, isRecent)}
        </div>
        <button
          onClick={onBack}
          className="mt-6 w-full py-3 bg-neutral-800 border border-neutral-800 rounded-lg text-sm font-medium text-neutral-200 transition hover:bg-neutral-700"
        >
          닫기
        </button>
      </div>
    </div>
  );
}
