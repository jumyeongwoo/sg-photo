"use client";
import { FileText } from 'lucide-react';
import { formatDateTimeClean } from '@/lib/utils';

interface Props {
  rental: any;
  userInfo: any;
  onClose: () => void;
  getReservationStatus: (rental: any, scheduleObj: any) => { text: string; colorClass: string };
}

export default function ReservationDetailModal({ rental, userInfo, onClose, getReservationStatus }: Props) {
  const scheduleObj = rental.studio_schedules || {};
  const isOwner = rental.student_id === userInfo?.rawStudentId;
  const statusInfo = getReservationStatus(rental, scheduleObj);

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 md:p-8 w-full max-w-3xl shadow-2xl relative flex flex-col text-left max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="닫기"
          className="absolute top-4 right-4 text-neutral-400 hover:text-white transition w-8 h-8 flex items-center justify-center bg-neutral-950 rounded-full border border-neutral-800"
        >
          ✕
        </button>
        <h3 className="text-lg md:text-xl font-bold text-neutral-100 flex items-center gap-2 border-b border-neutral-800 pb-4 mb-5 pr-8">
          <FileText className="w-6 h-6 text-neutral-100" /> 예약 상세 정보
        </h3>
        <div className="overflow-y-auto custom-scrollbar pr-2 space-y-6 flex-1">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className="px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-800 rounded-md text-blue-400 font-extrabold shrink-0">
                {rental.studio_room || '호실 없음'}
              </span>
              <h4 className="text-xl md:text-2xl font-extrabold text-neutral-100 text-balance">
                {scheduleObj?.schedule_name || '알 수 없는 스케줄'}
              </h4>
            </div>
            <p className="text-xs md:text-sm text-neutral-400 bg-neutral-950 w-fit px-3 py-1.5 rounded border border-neutral-800">
              {formatDateTimeClean(scheduleObj?.usage_start_time)} ~ {formatDateTimeClean(scheduleObj?.usage_end_time)}
            </p>
          </div>
          <div className="flex items-center justify-between bg-neutral-950 p-4 rounded-lg border border-neutral-800">
            <span className="text-sm text-neutral-400">예약 상태</span>
            <span className={`px-4 py-2 text-sm font-bold rounded-md border ${statusInfo.colorClass}`}>
              {statusInfo.text}
            </span>
          </div>
          <div className="flex flex-col gap-4 text-sm text-neutral-300 bg-neutral-950 p-5 rounded-lg border border-neutral-800">
            <div className="flex flex-col gap-1">
              <span className="text-neutral-500 font-medium text-xs">대표자</span>
              <span>{isOwner ? `${userInfo?.name}(${rental.student_id})` : `학번: ${rental.student_id}`}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-neutral-500 font-medium text-xs">추가 인원</span>
              <span className="leading-relaxed break-keep">{rental.team_members || '없음'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-neutral-500 font-medium text-xs">추가 기자재</span>
              <span className="leading-relaxed break-keep">{rental.extra_equipment_codes || '없음'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-neutral-500 font-medium text-xs">메모</span>
              <span className="leading-relaxed break-keep whitespace-pre-wrap">{rental.memo || '없음'}</span>
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="w-full py-4 mt-6 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold rounded-lg border border-neutral-800"
        >
          닫기
        </button>
      </div>
    </div>
  );
}
