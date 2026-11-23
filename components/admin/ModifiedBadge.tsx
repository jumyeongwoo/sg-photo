import React from 'react';
import { PencilLine } from 'lucide-react';

const fmt = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
};

// 학생이 예약을 1회 수정한 경우 표시. 수정하면 신청 시각이 수정 시각으로 바뀌므로 그 사실도 함께 알려준다.
export default function ModifiedBadge({ modified, modifiedAt, withTime = false }: { modified?: boolean | null; modifiedAt?: string | null; withTime?: boolean }) {
  if (!modified) return null;
  const at = fmt(modifiedAt);
  return (
    <span
      title={at ? `학생이 ${at}에 수정함 (신청 시각이 수정 시각으로 바뀜)` : '학생이 수정한 예약 (신청 시각이 수정 시각으로 바뀜)'}
      className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border bg-amber-500/10 text-amber-300 border-amber-500/30 shrink-0 whitespace-nowrap"
    >
      <PencilLine className="w-3 h-3" /> 수정됨{withTime && at ? ` ${at}` : ''}
    </span>
  );
}
