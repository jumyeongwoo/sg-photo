"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { upload } from '@vercel/blob/client';
import {
  ClipboardList, Camera, WandSparkles, Printer, PackageCheck,
  Plus, X, Pencil, Trash2, LogIn, Sun, Moon, Phone, Clock, Users,
  Download, Check, CheckCheck, Upload, LoaderCircle, LayoutGrid, Search, CalendarDays, RotateCcw, FolderOpen, Images,
} from 'lucide-react';

const STAFF_NAME_KEY = 'studio_shingu_staff_name';
const THEME_KEY = 'portfolio_theme';
const STAFF_PASSWORD = 'photo1319';

const SHOOT_TYPE_OPTIONS = ['증명', '단체'];
const PAGE_SIZE = 5;
const PRINT_TYPE_OPTIONS = ['4x6', 'A4', '여권/신분증'];
const FRAME_TYPE_OPTIONS = ['4x6(월넛)', 'A4(블랙)', 'A4(브라운)'];
const countLabel = (key: string) => key.startsWith('4x6') ? `4×6${key.slice(3)}` : key;
// lib/studioShinguNas.ts의 sanitizeSegment와 동일한 규칙 — 인화 구분(예: '여권/신분증')이
// 파일명에 섞여 들어갈 때의 형태('여권신분증')와 맞춰봐야 카운트를 구분별로 매칭할 수 있음.
const sanitizeForFilename = (value: string): string => {
  const cleaned = value.trim().replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '');
  return cleaned || '미상';
};

type Reservation = {
  id: number;
  created_at: string;
  department: string | null;
  representative_name: string;
  headcount: string | null;
  phone: string | null;
  is_walk_in: boolean;
  reservation_datetime: string | null;
  shoot_types: string[];
  print_counts: Record<string, number>;
  frame_counts: Record<string, number>;
  notes: string | null;
  checked_in_at: string | null;
  checked_in_by: string | null;
  photo_done_at: string | null;
  photo_done_by: string | null;
  raw_photo_path: string | null;
  raw_photo_url: string | null;
  retouch_started_at: string | null;
  retouch_started_by: string | null;
  retouch_done_at: string | null;
  retouch_done_by: string | null;
  final_photo_path: string | null;
  final_photo_url: string | null;
  print_done_at: string | null;
  print_done_by: string | null;
  pickup_done_at: string | null;
  pickup_done_by: string | null;
  pickup_note: string | null;
  created_by: string | null;
};

type StageKey = 'photo' | 'retouch' | 'print' | 'pickup';
// 촬영 탭은 화면상으로는 단체/증명 두 개로 나뉘어 보이지만, 데이터상으로는 둘 다 같은 'photo' 단계임
// (촬영 완료 처리 자체가 단체/증명으로 나뉘어 있는 게 아니라, 보여주는 목록만 촬영 구분으로 걸러냄).
type ActiveTab = 'overview' | 'reception' | 'photo_group' | 'photo_id' | 'retouch' | 'print' | 'pickup';

const STAGES: { key: StageKey; label: string; icon: typeof Camera }[] = [
  { key: 'photo', label: '촬영', icon: Camera },
  { key: 'retouch', label: '보정', icon: WandSparkles },
  { key: 'print', label: '인화', icon: Printer },
  { key: 'pickup', label: '사진 인수', icon: PackageCheck },
];

const NAV_ITEMS: { key: ActiveTab; label: string; icon: typeof Camera }[] = [
  { key: 'overview', label: '전체', icon: LayoutGrid },
  { key: 'reception', label: '예약 및 접수', icon: ClipboardList },
  { key: 'photo_group', label: '촬영(단체)', icon: Camera },
  { key: 'photo_id', label: '촬영(증명)', icon: Camera },
  { key: 'retouch', label: '보정', icon: WandSparkles },
  { key: 'print', label: '인화', icon: Printer },
  { key: 'pickup', label: '사진 인수', icon: PackageCheck },
];

const formatTime = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const formatDateTime = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${formatTime(iso)}`;
};
// 각 과정(입장/촬영/보정/인화/인수) 완료 시각은 날짜가 바뀐 뒤에도 보일 수 있어서,
// 월/일만으로는 헷갈릴 수 있음 — 연도까지 포함해서 보여줌.
const formatDateTimeWithYear = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} ${formatTime(iso)}`;
};
// 예약 및 접수 탭의 날짜별 묶음에서 쓰는 날짜 키 유틸 — 오늘보다 지난 날짜는
// RECEPTION_PAST_KEY로 묶어서 "지난 예약" 탭 하나로 보여주고 항상 맨 마지막에 둠.
const RECEPTION_PAST_KEY = 'past';
const dateKeyOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const dateKeyTime = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m, d).getTime();
};
const compareReceptionDateKeys = (a: string, b: string) => {
  if (a === RECEPTION_PAST_KEY) return b === RECEPTION_PAST_KEY ? 0 : 1;
  if (b === RECEPTION_PAST_KEY) return -1;
  return dateKeyTime(a) - dateKeyTime(b);
};
// 업로드 오버레이의 경과/예상 남은 시간 표시용 — 초 단위를 "N분 M초"(1분 미만이면 "M초")로 바꿔줌.
const formatDuration = (totalSec: number) => {
  const sec = Math.max(0, Math.round(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}분 ${s}초` : `${s}초`;
};
// <input type="datetime-local">은 타임존 없는 "로컬" 문자열을 쓰므로, ISO(UTC) <-> 로컬 입력값 간 변환이 필요함.
const toDatetimeLocalValue = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const formatCounts = (counts: Record<string, number>) =>
  Object.entries(counts).filter(([, v]) => v > 0).map(([k, v]) => `${countLabel(k)}×${v}`).join(', ');
// 증명/단체 배지가 같은 색이라 헷갈린다는 피드백으로 구분 색 지정 — 카드 배경에도 은은한 그라데이션으로 반영.
const SHOOT_TYPE_STYLES: Record<string, { card: string; button: string }> = {
  '단체': {
    card: 'bg-gradient-to-r from-blue-50 to-white dark:from-blue-500/10 dark:to-neutral-800',
    button: 'bg-gradient-to-r from-blue-500 to-blue-400 text-white shadow-sm shadow-blue-500/30',
  },
  '증명': {
    card: 'bg-gradient-to-r from-violet-50 to-white dark:from-violet-500/10 dark:to-neutral-800',
    button: 'bg-gradient-to-r from-violet-500 to-violet-400 text-white shadow-sm shadow-violet-500/30',
  },
};
const cardAccentClass = (r: Pick<Reservation, 'shoot_types'>, fallback: string) =>
  SHOOT_TYPE_STYLES[r.shoot_types[0]]?.card || fallback;
const shootTypeButtonClass = (type: string) =>
  SHOOT_TYPE_STYLES[type]?.button || 'bg-gradient-to-r from-emerald-500 to-emerald-400 text-white shadow-sm shadow-emerald-500/30';
// 전화번호를 000-0000-0000 형식으로 맞춰 보여줌(저장된 값에 하이픈이 없어도 동작).
const formatPhoneNumber = (value: string) => {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length < 4) return digits;
  if (digits.length < 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length < 11) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`;
};
// NAS 업로드 폴더를 예약일(YYYY-MM-DD, 한국 시간 기준)별로 나누고, 예약자 폴더명 앞에
// 예약 일시(YYYYMMDD_HHmm)를 붙이기 위한 계산 — 예약 일시가 있으면 그 시각, 현장 접수라
// 예약 일시가 없으면 입장(체크인)한 시각을 씀.
const kstDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const kstDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false,
});
const reservationSourceDate = (r: Pick<Reservation, 'reservation_datetime' | 'checked_in_at'>) => {
  const source = r.reservation_datetime || r.checked_in_at;
  return source ? new Date(source) : new Date();
};
const reservationDateFolder = (r: Pick<Reservation, 'reservation_datetime' | 'checked_in_at'>) =>
  kstDateFormatter.format(reservationSourceDate(r));
const reservationDateTimeLabel = (r: Pick<Reservation, 'reservation_datetime' | 'checked_in_at'>) => {
  const parts = kstDateTimeFormatter.formatToParts(reservationSourceDate(r));
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00';
  return `${get('year')}${get('month')}${get('day')}_${get('hour')}${get('minute')}`;
};

// 인수 탭 "사진 확인" 모달이 쓰는 주소 — 목록 조회(nas-photos)와 한 장씩 보기(nas-photo)로 나뉨.
const photosListHref = (r: Pick<Reservation, 'representative_name' | 'phone' | 'reservation_datetime' | 'checked_in_at'>) => {
  const params = new URLSearchParams({
    representative_name: r.representative_name,
    phone: r.phone || '',
    reservation_date: reservationDateFolder(r),
    reservation_label: reservationDateTimeLabel(r),
  });
  return `/api/studio_shingu/nas-photos?${params.toString()}`;
};
const photoImgHref = (r: Pick<Reservation, 'representative_name' | 'phone' | 'reservation_datetime' | 'checked_in_at'>, file: string) => {
  const params = new URLSearchParams({
    representative_name: r.representative_name,
    phone: r.phone || '',
    reservation_date: reservationDateFolder(r),
    reservation_label: reservationDateTimeLabel(r),
    file,
  });
  return `/api/studio_shingu/nas-photo?${params.toString()}`;
};

// 관리 페이지 다운로드 모달(원본 셀렉/보정PSD/인화PSD/최종JPG 공용)이 쓰는 주소 — 목록
// 조회(nas-photos를 kind/mode로 재사용)와 실제 다운로드(nas-download, 파일 하나 또는 전체
// zip)로 나뉨. Vercel 서버가 그대로 중계해서 내려주므로(이전의 NAS 공유 링크 직접 열기 방식은
// 같은 네트워크 안에서 접속이 안 되는 문제 등으로 되돌림), 로그인 없이 바로 받아짐.
const downloadListHref = (r: Pick<Reservation, 'representative_name' | 'phone' | 'reservation_datetime' | 'checked_in_at'>, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder') => {
  const params = new URLSearchParams({
    representative_name: r.representative_name,
    phone: r.phone || '',
    reservation_date: reservationDateFolder(r),
    reservation_label: reservationDateTimeLabel(r),
    kind, mode,
  });
  return `/api/studio_shingu/nas-photos?${params.toString()}`;
};
const downloadAllHref = (r: Pick<Reservation, 'representative_name' | 'phone' | 'reservation_datetime' | 'checked_in_at'>, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder') => {
  const params = new URLSearchParams({
    representative_name: r.representative_name,
    phone: r.phone || '',
    reservation_date: reservationDateFolder(r),
    reservation_label: reservationDateTimeLabel(r),
    kind, mode,
  });
  return `/api/studio_shingu/nas-download?${params.toString()}`;
};
const downloadFileHref = (r: Pick<Reservation, 'representative_name' | 'phone' | 'reservation_datetime' | 'checked_in_at'>, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder', file: string) => {
  const params = new URLSearchParams({
    representative_name: r.representative_name,
    phone: r.phone || '',
    reservation_date: reservationDateFolder(r),
    reservation_label: reservationDateTimeLabel(r),
    kind, mode, file,
  });
  return `/api/studio_shingu/nas-download?${params.toString()}`;
};

const inputClass = "w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md p-2.5 text-sm text-slate-900 dark:text-neutral-100 outline-none focus:border-emerald-400 transition";
const iconButtonClass = "w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 transition shrink-0";
const sectionLabelClass = "text-xs font-bold text-slate-500 dark:text-neutral-400";

type ReservationForm = {
  representative_name: string;
  headcount: string;
  phone: string;
  is_walk_in: boolean;
  reservation_datetime_input: string;
  shoot_types: string[];
  print_counts: Record<string, string>;
  frame_counts: Record<string, string>;
  notes: string;
};
const emptyForm: ReservationForm = {
  representative_name: '', headcount: '', phone: '',
  is_walk_in: false, reservation_datetime_input: '',
  shoot_types: [],
  print_counts: Object.fromEntries(PRINT_TYPE_OPTIONS.map(k => [k, ''])),
  frame_counts: Object.fromEntries(FRAME_TYPE_OPTIONS.map(k => [k, ''])),
  notes: '',
};

export default function StudioShinguPage() {
  const [staffName, setStaffName] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [now, setNow] = useState<Date | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  // 진행 현황 모달에서 수정을 열 때는 예약 일시/현장 여부를 못 바꾸게 잠금 — 이미 입장/촬영이
  // 진행된 뒤라 예약 일시를 바꾸면 NAS 폴더 경로(예약 일시 기준)가 이미 올라간 파일들과
  // 어긋나버림. 접수 단계에서 쓰는 일반 "예약 수정"에서는 그대로 바꿀 수 있어야 해서 안 잠금.
  const [editScheduleLocked, setEditScheduleLocked] = useState(false);
  const [form, setForm] = useState<ReservationForm>(emptyForm);
  const selectFileInputRef = useRef<HTMLInputElement>(null);
  const folderFileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetId, setUploadTargetId] = useState<number | null>(null);
  const [uploadKind, setUploadKind] = useState<'raw' | 'psd' | 'print' | 'final'>('raw');
  const [uploadMode, setUploadMode] = useState<'select' | 'folder'>('select');
  // 인화PSD/최종JPG는 올리기 전에 인화 구분(4x6/A4/여권/신분증)을 먼저 고르게 해서 파일명에
  // 섞어 넣음 — 같은 선택 모달을 두 kind 모두에 재사용(kind로 어느 쪽인지 구분).
  const [uploadCategory, setUploadCategory] = useState<string | null>(null);
  const [categoryPickerTarget, setCategoryPickerTarget] = useState<{ id: number; kind: 'print' | 'final' } | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // 업로드 버튼 위로 파일을 드래그 중일 때 어느 버튼인지(아래 uploadDragHandlers의 key)
  // 표시만 하려고 둠 — 실제 업로드 대상 식별은 startUpload에 바로 넘기는 인자로 함.
  const [dragUploadKey, setDragUploadKey] = useState<string | null>(null);
  // 업로드 중인 버튼 배경을 이 값(0~100)만큼 채워서 진행률을 보여줌. 브라우저->Blob
  // 전송과 서버->NAS 중계라는 서로 다른 두 단계를 하나의 값으로 보여줘야 해서, 앞 단계는
  // 0~50%, 뒤 단계는 50~100%로 나눠 채움(안 그러면 50% 근처에서 한번 꽉 찼다가 다시
  // 차오르는 것처럼 보임).
  const [uploadProgress, setUploadProgress] = useState(0);
  // 전체 화면 업로드 오버레이에 보여줄 단계 설명과, 그 단계에서 지금까지 끝난 파일 수 —
  // 단계가 바뀌면(Blob 전송 -> NAS 저장) 파일 수 카운터도 0부터 다시 셈.
  const [uploadStageLabel, setUploadStageLabel] = useState('');
  const [uploadFileDone, setUploadFileDone] = useState(0);
  const [uploadFileTotal, setUploadFileTotal] = useState(0);
  // 업로드 시작 시각(경과 시간 표시용) — 렌더와 무관해서 ref로 들고, 화면에 보여줄 경과
  // 초만 1초 간격으로 state에 반영함.
  const uploadStartedAtRef = useRef<number | null>(null);
  const [uploadElapsedSec, setUploadElapsedSec] = useState(0);
  // 예상 남은 시간은 "전체 경과시간 ÷ 전체 진행률"로 계산하면 안 됨 — Blob 전송과 NAS
  // 중계는 속도가 완전히 다른데(예: Blob은 금방 끝나고 NAS가 오래 걸림), 단계가 바뀌는
  // 순간 진행률이 50%로 점프하면서 "경과시간 = 남은시간"이 되어버려 그 뒤로도 그냥
  // 경과시간을 따라 올라가는 것처럼 보이는 문제가 있었음. 그래서 현재 단계가 시작된
  // 시각과, 그 단계 안에서의 진행률만으로 남은 시간을 계산함(단계가 바뀌면 기준도 리셋).
  const uploadPhaseStartedAtRef = useRef<number | null>(null);
  const [uploadPhase, setUploadPhase] = useState<'blob' | 'nas' | null>(null);
  // 여러 명이 동시에 업로드할 때 NAS 중계(Blob -> NAS) 단계를 전역 대기열로 묶어서 처리
  // 개수를 제한함 — 지금 이 업로드 안의 파일들 중 아직 대기열에서 자기 차례를 못 받은
  // 파일이 하나라도 있으면 null이 아니게 채워서 오버레이에 "대기 중" 화면을 보여줌.
  // 파일마다 따로 대기열에 들어가므로(여러 파일이 동시에 대기할 수 있음), 콜마다 남은
  // 예상 시간을 queueEtaByCallRef에 모아뒀다가 그중 가장 긴 값을 보여줌(전부 자기 차례가
  // 되면 null로 돌아감).
  const queueEtaByCallRef = useRef<Map<number, number>>(new Map());
  const [queueInfo, setQueueInfo] = useState<{ totalWaiting: number; etaMs: number } | null>(null);
  const [photoCounts, setPhotoCounts] = useState<Record<number, {
    select: number; folder: number; psd: number; print: number; final: number;
    printByCategory: Record<string, number>; finalByCategory: Record<string, number>;
  }>>({});
  const [deletingUploadKey, setDeletingUploadKey] = useState<string | null>(null);
  // 인수 탭 "사진 확인" 모달 — 최종JPG 다운로드 대신 NAS에 올라온 사진을 바로 팝업으로 보여줌.
  const [photoViewerId, setPhotoViewerId] = useState<number | null>(null);
  const [photoViewerFiles, setPhotoViewerFiles] = useState<string[] | null>(null);
  const [photoViewerLoading, setPhotoViewerLoading] = useState(false);
  const [photoViewerError, setPhotoViewerError] = useState<string | null>(null);
  // 관리 페이지 다운로드 모달(원본 셀렉/보정PSD/인화PSD/최종JPG) — 폴더 공유 링크로 바로 열면
  // 같은 네트워크 안에서 접속이 안 되는 경우가 있어, 파일 목록을 모달로 보여주고 각각(또는
  // 전체 zip)을 Vercel 서버 경유로 내려받게 되돌림.
  const [downloadModal, setDownloadModal] = useState<{ id: number; kind: 'raw' | 'psd' | 'print' | 'final'; mode: 'select' | 'folder'; label: string } | null>(null);
  const [downloadFiles, setDownloadFiles] = useState<string[] | null>(null);
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [searchPage, setSearchPage] = useState(1);
  const [stageSearch, setStageSearch] = useState('');
  const [receptionDateKey, setReceptionDateKey] = useState<string | null>(null);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [statsDate, setStatsDate] = useState('');
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyDate, setHistoryDate] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  // 삭제 등 되돌릴 수 없는 작업 전 경고 모달 — 네이티브 confirm() 대신 모든 경고를 이 모달
  // 하나로 통일(바깥 클릭으로 안 닫히는 것도 다른 모달들과 동일하게).
  // danger=true면 삭제류(빨간 버튼), false면 완료/확인류(초록 버튼) — 버튼 문구/색이 실제
  // 동작과 맞게 매번 지정해서 씀("완료 처리하시겠습니까?"에 빨간 "삭제" 버튼이 뜨던 문제 수정).
  const [confirmState, setConfirmState] = useState<{ message: string; confirmLabel: string; danger: boolean; onConfirm: () => void } | null>(null);
  // 카드(예약자 정보 영역)를 클릭하면 단계별 진행 현황(누가 언제 처리했는지)을 모달로 보여줌.
  const [detailId, setDetailId] = useState<number | null>(null);

  // 업로드 오버레이의 경과 시간 표시 — 업로드 중일 때만 1초마다 갱신.
  useEffect(() => {
    if (uploadingId === null) return;
    const timer = setInterval(() => {
      if (uploadStartedAtRef.current !== null) {
        setUploadElapsedSec(Math.floor((Date.now() - uploadStartedAtRef.current) / 1000));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [uploadingId]);

  useEffect(() => {
    try {
      const storedName = localStorage.getItem(STAFF_NAME_KEY);
      if (storedName) setStaffName(storedName);
      const storedTheme = localStorage.getItem(THEME_KEY);
      const initial = storedTheme === 'dark' ? 'dark' : 'light';
      setTheme(initial);
      document.documentElement.classList.toggle('dark', initial === 'dark');
    } catch { /* 프라이빗 모드 등 접근 불가 시 무시 */ }
  }, []);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'light' ? 'dark' : 'light';
      try { localStorage.setItem(THEME_KEY, next); } catch { /* 무시 */ }
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  };

  const enterWithName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    if (passwordInput !== STAFF_PASSWORD) {
      setPasswordError(true);
      return;
    }
    setPasswordError(false);
    try { localStorage.setItem(STAFF_NAME_KEY, trimmed); } catch { /* 무시 */ }
    setStaffName(trimmed);
  };

  const changeName = () => {
    try { localStorage.removeItem(STAFF_NAME_KEY); } catch { /* 무시 */ }
    setStaffName(null);
    setNameInput('');
    setPasswordInput('');
    setPasswordError(false);
  };

  const fetchAll = async () => {
    const { data } = await supabase.from('studio_shingu_reservations').select('*').order('created_at', { ascending: true });
    setReservations((data as Reservation[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    const channel = supabase.channel('studio_shingu_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_shingu_reservations' }, fetchAll)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const pendingReception = useMemo(() => reservations.filter(r => !r.checked_in_at), [reservations]);

  // 예약 및 접수 탭 목록 순서: 현장 접수가 맨 위, 그다음은 예약 시간순으로 1시간 단위 묶음
  // ("10월 5일 13시" 같은 라벨 + 건수)으로 나눠서 보여줌 — 시간 순서가 가장 중요하다는 요청.
  // 스케줄 보기와 처리(수정/삭제/입장확인)가 따로 있으면 예약이 쌓였을 때 같은 건을
  // 두 군데서 찾아야 해서 불편하다는 피드백으로, 증명/단체를 좌우 두 칸으로만 나누고
  // 보기와 처리를 다시 한 곳으로 합침(카드에 기존 처리 버튼을 그대로 둠).
  // 날짜별로 묶고, 그 안에서는 시간대가 바뀔 때마다 "N시" 중제목을 끼워 넣어서
  // 한눈에 훑을 수 있게 함. 날짜가 쌓이면 한 화면에 다 보이는 게 오히려 길어져서
  // 날짜 탭으로 하루씩만 보여줌(현장 접수는 접수된 날짜 기준으로 묶임). 오늘보다
  // 지난 날짜는 각각 탭으로 나누지 않고 "지난 예약" 하나로 모아서 맨 마지막 탭에 표시.
  type ReceptionEntry =
    | { kind: 'reservation'; key: string; r: Reservation }
    | { kind: 'hour'; key: string; label: string };
  type ReceptionDateGroup = { key: string; label: string; walkIns: Reservation[]; entries: ReceptionEntry[] };
  const receptionGroupsByType = useMemo(() => {
    const todayKey = dateKeyOf(new Date().toISOString());
    const todayTime = dateKeyTime(todayKey);
    const bucketKeyFor = (iso: string) => {
      const key = dateKeyOf(iso);
      return dateKeyTime(key) < todayTime ? RECEPTION_PAST_KEY : key;
    };
    const buildFor = (type: string): ReceptionDateGroup[] => {
      const list = pendingReception.filter(r => r.shoot_types[0] === type);
      const byDate = new Map<string, { walkIns: Reservation[]; scheduled: Reservation[] }>();
      const ensure = (key: string) => {
        if (!byDate.has(key)) byDate.set(key, { walkIns: [], scheduled: [] });
        return byDate.get(key)!;
      };
      ensure(todayKey);
      list.forEach(r => {
        if (r.is_walk_in) {
          ensure(bucketKeyFor(r.created_at)).walkIns.push(r);
        } else if (r.reservation_datetime) {
          ensure(bucketKeyFor(r.reservation_datetime)).scheduled.push(r);
        }
      });

      const timeOf = (r: Reservation) => new Date(r.reservation_datetime as string).getTime();
      return Array.from(byDate.entries())
        .sort(([a], [b]) => compareReceptionDateKeys(a, b))
        .map(([key, { walkIns, scheduled }]) => {
          const sorted = [...scheduled].sort((a, b) => timeOf(a) - timeOf(b));
          const isPast = key === RECEPTION_PAST_KEY;
          let label: string;
          if (isPast) label = '지난 예약';
          else if (key === todayKey) label = '오늘';
          else {
            const [, m, d] = key.split('-').map(Number);
            label = `${m + 1}월 ${d}일`;
          }
          const entries: ReceptionEntry[] = [];
          if (isPast) {
            // 여러 날짜가 섞여 있어서 "N시" 중제목은 의미가 없음 — 카드 자체에 날짜가 찍히므로 시간순으로만 나열.
            sorted.forEach(r => entries.push({ kind: 'reservation', key: `r${r.id}`, r }));
          } else {
            let lastHour: number | null = null;
            sorted.forEach(r => {
              const hour = new Date(r.reservation_datetime as string).getHours();
              if (hour !== lastHour) {
                entries.push({ kind: 'hour', key: `h${key}-${hour}`, label: `${hour}시` });
                lastHour = hour;
              }
              entries.push({ kind: 'reservation', key: `r${r.id}`, r });
            });
          }
          return { key, label, walkIns, entries };
        });
    };
    return { id: buildFor('증명'), group: buildFor('단체') };
  }, [pendingReception]);

  const queues = useMemo(() => {
    const isDone = (r: Reservation, key: StageKey) => !!r[`${key}_done_at` as const];
    // 각 단계로 "넘어온 시각"(= 이전 단계 완료 시각, 촬영은 입장 시각) 기준으로 줄을 세움 — 먼저 넘어온 건이 위로.
    const prevDoneAt = (r: Reservation, idx: number): string | null => idx === 0 ? r.checked_in_at : r[`${STAGES[idx - 1].key}_done_at` as const];
    const prevDone = (r: Reservation, idx: number) => !!prevDoneAt(r, idx);
    const result: Record<StageKey, { pending: Reservation[] }> = {
      photo: { pending: [] },
      retouch: { pending: [] },
      print: { pending: [] },
      pickup: { pending: [] },
    };
    STAGES.forEach((stage, idx) => {
      let pending = reservations
        .filter(r => prevDone(r, idx) && !isDone(r, stage.key))
        .sort((a, b) => new Date(prevDoneAt(a, idx)!).getTime() - new Date(prevDoneAt(b, idx)!).getTime());
      // 보정 탭은 "본인이 보정 중인 건"이 맨 위, "다른 사람이 보정 중인 건"이 중간, "아직 아무도
      // 안 시작한 건"이 맨 아래로 오도록 한 번 더 정렬함(각 구간 안에서는 위 시간순이 유지됨 —
      // JS sort는 안정 정렬이라 tier가 같으면 원래 순서 그대로 둠).
      if (stage.key === 'retouch') {
        const tier = (r: Reservation) => r.retouch_started_by === staffName ? 0 : r.retouch_started_by ? 1 : 2;
        pending = [...pending].sort((a, b) => tier(a) - tier(b));
      }
      result[stage.key].pending = pending;
    });
    return result;
  }, [reservations, staffName]);

  // 파일 개수는 DB에 저장해두지 않고(NAS 실제 상태와 어긋날 수 있어서) 볼 때마다 NAS에서 직접
  // 세어옴. 촬영 탭에서는 촬영 대기 목록을, 보정/인화 탭에서는 각각의 대기 목록을 셈(세 탭 모두
  // 같은 API가 예약당 셀렉/전체/보정PSD/인화PSD/최종JPG 다섯 가지를 한꺼번에 세어서 돌려줌 —
  // 최종JPG는 인화 탭에서 올리므로 인화 대기 목록을 셀 때만 최신화됨).
  const refreshPhotoCounts = useCallback(async () => {
    const pendingList = activeTab === 'retouch' ? queues.retouch.pending : activeTab === 'print' ? queues.print.pending : queues.photo.pending;
    const items = pendingList.map(r => ({
      id: r.id,
      representative_name: r.representative_name,
      phone: r.phone || '',
      reservation_date: reservationDateFolder(r),
      reservation_label: reservationDateTimeLabel(r),
    }));
    if (items.length === 0) return;
    try {
      const res = await fetch('/api/studio_shingu/nas-file-count', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (res.ok && data.counts) setPhotoCounts(prev => ({ ...prev, ...data.counts }));
    } catch { /* 실패해도 조용히 무시 — 카운트 표시만 비게 됨 */ }
  }, [activeTab, queues.photo.pending, queues.retouch.pending, queues.print.pending]);

  // 촬영(단체)/촬영(증명)/보정/인화 탭을 보고 있는 동안은 주기적으로 다시 세어와서 실시간처럼 보이게 함.
  useEffect(() => {
    if (activeTab !== 'photo_group' && activeTab !== 'photo_id' && activeTab !== 'retouch' && activeTab !== 'print') return;
    refreshPhotoCounts();
    const id = setInterval(refreshPhotoCounts, 10000);
    return () => clearInterval(id);
  }, [activeTab, refreshPhotoCounts]);

  // 탭을 옮기면 이전 탭에서 하던 영역 내 검색은 비워줌.
  useEffect(() => { setStageSearch(''); }, [activeTab]);

  // "완료"는 인화까지 끝난 건을 기준으로 셈 — 사진 인수는 손님이 찾으러 올 때까지 그냥
  // 대기하는 상태일 뿐이라(스태프가 뭘 더 하는 단계가 아님) 완료 집계에서는 제외함.
  const todayCompletedCount = useMemo(() => {
    const today = kstDateFormatter.format(new Date());
    return reservations.filter(r => r.print_done_at && kstDateFormatter.format(new Date(r.print_done_at)) === today).length;
  }, [reservations]);

  // 예약일시가 오늘(현장 방문은 접수 시각이 곧 예약일시로 저장됨) 기준 전체 예약 건수.
  const todayTotalReservations = useMemo(() => {
    const today = kstDateFormatter.format(new Date());
    return reservations.filter(r => reservationDateFolder(r) === today).length;
  }, [reservations]);

  // 여러 예약의 인화/액자 수량을 세부 구분(4x6, A4 등)별로 합쳐서 보여주기 위함.
  const mergeCounts = (list: Reservation[], field: 'print_counts' | 'frame_counts'): Record<string, number> => {
    const result: Record<string, number> = {};
    list.forEach(r => {
      Object.entries(r[field]).forEach(([k, v]) => { result[k] = (result[k] || 0) + v; });
    });
    return result;
  };

  // "통계 확인하기"에서 고른 날짜의 전체/촬영구분별 예약 건수와 인화·액자 세부 구분별 수량.
  const dateStats = useMemo(() => {
    if (!statsDate) return null;
    const onDate = reservations.filter(r => reservationDateFolder(r) === statsDate);
    const byType = (type: string) => {
      const list = onDate.filter(r => r.shoot_types[0] === type);
      return {
        count: list.length,
        printCounts: mergeCounts(list, 'print_counts'),
        frameCounts: mergeCounts(list, 'frame_counts'),
      };
    };
    return { total: onDate.length, group: byType('단체'), id: byType('증명') };
  }, [reservations, statsDate]);

  // 예약이 있는 날짜만(빈 날짜는 건너뜀) 최근 순으로 최대 14일치 전체 예약 건수(막대그래프용).
  // 막대를 누르면 그 날짜로 바로 이동할 수 있어서 날짜 선택기를 여러 번 왔다갔다 할 필요가 없음.
  const TREND_DAYS = 14;
  const trendData = useMemo(() => {
    const counts = new Map<string, number>();
    reservations.forEach(r => {
      const date = reservationDateFolder(r);
      counts.set(date, (counts.get(date) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-TREND_DAYS)
      .map(([date, count]) => ({ date, count }));
  }, [reservations]);
  const trendMax = Math.max(1, ...trendData.map(d => d.count));

  const openStatsModal = () => {
    setStatsDate(kstDateFormatter.format(new Date()));
    setStatsModalOpen(true);
  };

  // "예약 내역 조회"에서 고른 날짜(+ 선택한 검색어)에 해당하는 예약 목록.
  const historyResults = useMemo(() => {
    if (!historyDate) return [];
    const q = historySearch.trim();
    return reservations.filter(r =>
      reservationDateFolder(r) === historyDate &&
      (!q || r.representative_name.includes(q) || (r.phone || '').includes(q))
    );
  }, [reservations, historyDate, historySearch]);
  const openHistoryModal = () => {
    setHistoryDate(kstDateFormatter.format(new Date()));
    setHistorySearch('');
    setHistoryPage(1);
    setHistoryModalOpen(true);
  };
  useEffect(() => { setHistoryPage(1); }, [historyDate, historySearch]);
  const historyTotalPages = Math.max(1, Math.ceil(historyResults.length / PAGE_SIZE));
  const historyPaged = historyResults.slice((historyPage - 1) * PAGE_SIZE, historyPage * PAGE_SIZE);

  // 입력 중에는 검색하지 않고, 엔터(제출)를 눌렀을 때의 검색어로만 결과를 보여줌.
  const searchResults = useMemo(() => {
    const q = activeSearch.trim();
    if (!q) return [];
    return reservations.filter(r => r.representative_name.includes(q) || (r.phone || '').includes(q));
  }, [reservations, activeSearch]);
  useEffect(() => { setSearchPage(1); }, [activeSearch]);
  const searchTotalPages = Math.max(1, Math.ceil(searchResults.length / PAGE_SIZE));
  const searchPaged = searchResults.slice((searchPage - 1) * PAGE_SIZE, searchPage * PAGE_SIZE);
  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchQuery.trim());
  };
  const closeSearch = () => {
    setActiveSearch('');
    setSearchQuery('');
  };

  // final_photo_url DB 필드만 보고 "최종JPG 다운로드" 버튼 색을 정하면, 파일이 NAS에서
  // 지워진 뒤에도 그대로 색이 남아있을 수 있음 — 검색 결과/예약 내역 조회를 열어볼 때마다
  // NAS에서 실제로 파일이 있는지 직접 세어와서 photoCounts를 채움(downloadLinksRow가 이걸 읽음).
  useEffect(() => {
    if (searchResults.length === 0) return;
    const items = searchResults.map(r => ({
      id: r.id, representative_name: r.representative_name, phone: r.phone || '',
      reservation_date: reservationDateFolder(r), reservation_label: reservationDateTimeLabel(r),
    }));
    (async () => {
      try {
        const res = await fetch('/api/studio_shingu/nas-file-count', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }),
        });
        const data = await res.json();
        if (res.ok && data.counts) setPhotoCounts(prev => ({ ...prev, ...data.counts }));
      } catch { /* 실패해도 조용히 무시 — 회색(미확인)으로 남음 */ }
    })();
  }, [searchResults]);

  useEffect(() => {
    if (!historyModalOpen || historyResults.length === 0) return;
    const items = historyResults.map(r => ({
      id: r.id, representative_name: r.representative_name, phone: r.phone || '',
      reservation_date: reservationDateFolder(r), reservation_label: reservationDateTimeLabel(r),
    }));
    (async () => {
      try {
        const res = await fetch('/api/studio_shingu/nas-file-count', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }),
        });
        const data = await res.json();
        if (res.ok && data.counts) setPhotoCounts(prev => ({ ...prev, ...data.counts }));
      } catch { /* 실패해도 조용히 무시 — 회색(미확인)으로 남음 */ }
    })();
  }, [historyModalOpen, historyResults]);

  // 현장 방문이 아닌 예약끼리, 같은 시간에 같은 촬영 구분이 이미 있는지 확인(경고용 — 추가 자체는 막지 않음).
  // 문자열 그대로 비교(===)하면 절대 안 걸림 — Supabase가 돌려주는 timestamptz 값은
  // "...+00:00"(오프셋 표기)인데, new Date(...).toISOString()은 항상 "...Z"로 끝나서
  // 같은 시각이어도 문자열이 달라 매번 false가 됨. 실제 시각(getTime())으로 비교해야 함.
  const reservationTimeConflict = useMemo(() => {
    if (form.is_walk_in || !form.reservation_datetime_input || form.shoot_types.length === 0) return false;
    const targetTime = new Date(form.reservation_datetime_input).getTime();
    if (Number.isNaN(targetTime)) return false;
    return reservations.some(r =>
      r.id !== editingId && !r.is_walk_in && r.reservation_datetime &&
      new Date(r.reservation_datetime).getTime() === targetTime &&
      (r.shoot_types || []).some(t => form.shoot_types.includes(t))
    );
  }, [reservations, editingId, form.is_walk_in, form.reservation_datetime_input, form.shoot_types]);

  const openAddForm = () => { setEditingId(null); setForm(emptyForm); setFormOpen(true); };
  const openEditForm = (r: Reservation, lockSchedule = false) => {
    setEditingId(r.id);
    setForm({
      representative_name: r.representative_name || '',
      headcount: r.headcount || '', phone: r.phone || '',
      is_walk_in: r.is_walk_in, reservation_datetime_input: r.reservation_datetime ? toDatetimeLocalValue(r.reservation_datetime) : '',
      shoot_types: r.shoot_types || [],
      print_counts: Object.fromEntries(PRINT_TYPE_OPTIONS.map(k => [k, r.print_counts?.[k] ? String(r.print_counts[k]) : ''])),
      frame_counts: Object.fromEntries(FRAME_TYPE_OPTIONS.map(k => [k, r.frame_counts?.[k] ? String(r.frame_counts[k]) : ''])),
      notes: r.notes || '',
    });
    setEditScheduleLocked(lockSchedule);
    setFormOpen(true);
  };
  const closeForm = () => { setFormOpen(false); setEditingId(null); setForm(emptyForm); setEditScheduleLocked(false); };

  // 촬영 구분은 하나만 고를 수 있음(다시 누르면 선택 해제).
  const selectShootType = (opt: string) => {
    setForm(f => ({ ...f, shoot_types: f.shoot_types[0] === opt ? [] : [opt] }));
  };
  const setCountValue = (group: 'print_counts' | 'frame_counts', key: string, value: string) => {
    setForm(f => ({ ...f, [group]: { ...f[group], [key]: value } }));
  };
  const parseCounts = (counts: Record<string, string>) =>
    Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, parseInt(v, 10) || 0]).filter(([, v]) => (v as number) > 0));

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.representative_name.trim()) return;
    const payload = {
      representative_name: form.representative_name.trim(),
      headcount: form.headcount.trim() || null,
      phone: form.phone.trim() || null,
      is_walk_in: form.is_walk_in,
      reservation_datetime: form.reservation_datetime_input ? new Date(form.reservation_datetime_input).toISOString() : null,
      shoot_types: form.shoot_types,
      print_counts: parseCounts(form.print_counts),
      frame_counts: parseCounts(form.frame_counts),
      notes: form.notes.trim() || null,
    };
    if (editingId !== null) {
      const original = reservations.find(r => r.id === editingId);
      await supabase.from('studio_shingu_reservations').update(payload).eq('id', editingId);
      // 예약자명/전화번호/예약시간이 바뀌었으면 NAS에 이미 올라간 폴더도 맞춰줌 — 실패해도
      // (NAS 연결 문제 등) 예약 저장 자체는 이미 끝난 뒤라 조용히 무시함(best-effort).
      if (original) {
        const merged = { ...original, ...payload };
        const oldName = original.representative_name || '';
        const newName = merged.representative_name || '';
        const oldPhone = original.phone || '';
        const newPhone = merged.phone || '';
        const oldDate = reservationDateFolder(original);
        const oldLabel = reservationDateTimeLabel(original);
        const newDate = reservationDateFolder(merged);
        const newLabel = reservationDateTimeLabel(merged);
        if (oldName && (oldName !== newName || oldPhone !== newPhone || oldDate !== newDate || oldLabel !== newLabel)) {
          fetch('/api/studio_shingu/nas-rename-folder', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              old: { representative_name: oldName, phone: oldPhone, reservation_date: oldDate, reservation_label: oldLabel },
              new: { representative_name: newName, phone: newPhone, reservation_date: newDate, reservation_label: newLabel },
            }),
          }).catch(() => {});
        }
      }
    } else {
      await supabase.from('studio_shingu_reservations').insert({ ...payload, created_by: staffName });
    }
    closeForm();
  };

  // 접수 탭/검색 결과/예약 내역 조회 등 호출하는 곳이 여러 군데라, 여기 하나에만
  // 확인 모달을 띄워서 전부 적용되게 함.
  const deleteReservation = (id: number) => {
    setConfirmState({
      message: '이 예약을 삭제하시겠습니까?\n삭제하면 되돌릴 수 없습니다.',
      confirmLabel: '삭제', danger: true,
      onConfirm: async () => { await supabase.from('studio_shingu_reservations').delete().eq('id', id); },
    });
  };

  // 입장 확인도 실수로 누르는 경우가 있어 다른 완료 처리들과 동일하게 확인 모달을 띄움.
  const checkIn = (id: number) => {
    setConfirmState({
      message: '입장 확인하시겠습니까?',
      confirmLabel: '확인', danger: false,
      onConfirm: async () => {
        await supabase.from('studio_shingu_reservations').update({ checked_in_at: new Date().toISOString(), checked_in_by: staffName }).eq('id', id);
      },
    });
  };

  const completeStage = async (id: number, stage: StageKey, extra: Record<string, string | null> = {}) => {
    await supabase.from('studio_shingu_reservations').update({
      [`${stage}_done_at`]: new Date().toISOString(),
      [`${stage}_done_by`]: staffName,
      ...extra,
    }).eq('id', id);
  };
  // 각 단계 완료 버튼은 completeStage를 바로 부르지 않고 이 확인 모달을 거치게 함(입장 확인과
  // 동일한 이유).
  const completeStageWithConfirm = (id: number, stage: StageKey, label: string, extra: Record<string, string | null> = {}) => {
    setConfirmState({
      message: `${label} 완료 처리하시겠습니까?`,
      confirmLabel: '완료', danger: false,
      onConfirm: () => completeStage(id, stage, extra),
    });
  };

  // 카드 클릭 시 보여주는 진행 현황(입장->촬영->보정->인화->인수) 순서 — stageStatus와 "이전
  // 단계로 되돌리기"가 함께 씀.
  const STAGE_PROGRESS: { label: string; atField: 'checked_in_at' | 'photo_done_at' | 'retouch_done_at' | 'print_done_at' | 'pickup_done_at'; byField: 'checked_in_by' | 'photo_done_by' | 'retouch_done_by' | 'print_done_by' | 'pickup_done_by' }[] = [
    { label: '입장', atField: 'checked_in_at', byField: 'checked_in_by' },
    { label: '촬영', atField: 'photo_done_at', byField: 'photo_done_by' },
    { label: '보정', atField: 'retouch_done_at', byField: 'retouch_done_by' },
    { label: '인화', atField: 'print_done_at', byField: 'print_done_by' },
    { label: '인수', atField: 'pickup_done_at', byField: 'pickup_done_by' },
  ];
  // 가장 마지막으로 완료된 단계(= 그 다음 단계는 아직 완료 전인 지점)를 찾음 — "이전 단계로
  // 보내기"는 이 단계 하나만 취소해서 그 단계의 대기 목록으로 돌려보냄.
  const lastCompletedStage = (r: Reservation) => {
    for (let i = STAGE_PROGRESS.length - 1; i >= 0; i--) {
      if (r[STAGE_PROGRESS[i].atField]) return STAGE_PROGRESS[i];
    }
    return null;
  };
  const revertLastStage = (r: Reservation) => {
    const stage = lastCompletedStage(r);
    if (!stage) return;
    setConfirmState({
      message: `${stage.label} 완료를 취소하고 이전 단계로 되돌리시겠습니까?`,
      confirmLabel: '되돌리기', danger: true,
      onConfirm: async () => {
        const update: Record<string, string | null> = { [stage.atField]: null, [stage.byField]: null };
        // 보정 완료를 취소하면 "누가 보정 중이었는지"도 같이 풀어줘서, 되돌아간 건이 원래
        // 담당자에게 그대로 재배정된 것처럼 보이지 않고 미지정 상태로 돌아가 아무나 다시
        // "보정 시작"을 누를 수 있게 함.
        if (stage.atField === 'retouch_done_at') {
          update.retouch_started_at = null;
          update.retouch_started_by = null;
        }
        await supabase.from('studio_shingu_reservations').update(update).eq('id', r.id);
        setDetailId(null);
      },
    });
  };

  // 누가 보정을 시작했는지 표시해서 다른 담당자가 같은 건을 중복으로 작업하지 않게 함.
  const startRetouch = async (id: number) => {
    await supabase.from('studio_shingu_reservations').update({ retouch_started_at: new Date().toISOString(), retouch_started_by: staffName }).eq('id', id);
  };
  // 이미 내가 보정 중인 다른 건이 있는 상태에서 또 "보정 시작"을 누르면, 여러 건을 동시에
  // 붙잡고 있다가 깜빡 잊는 걸 막기 위해 한 번 더 확인시킴. 보정 중인 게 없으면 바로 시작.
  const startRetouchWithConfirm = (r: Reservation) => {
    const alreadyInProgress = reservations.some(other => other.id !== r.id && other.retouch_started_by === staffName && !other.retouch_done_at);
    if (!alreadyInProgress) {
      startRetouch(r.id);
      return;
    }
    setConfirmState({
      message: '이미 보정 중인 건이 있습니다.\n이 건도 보정을 시작하시겠습니까?',
      confirmLabel: '시작', danger: false,
      onConfirm: () => startRetouch(r.id),
    });
  };
  // "보정 중" 표시를 다시 눌러서 해제함 — 본인이 시작한 건만 풀 수 있어야 해서(화면에는 본인이
  // 시작한 건에만 이 버튼이 보이지만) 서버에도 한 번 더 소유자 확인을 함. 실수로 누르는 경우를
  // 막기 위해 다른 완료/취소류 동작과 동일하게 확인 모달을 거침.
  const stopRetouch = (id: number) => {
    const target = reservations.find(r => r.id === id);
    if (!target || target.retouch_started_by !== staffName) return;
    setConfirmState({
      message: '보정 상태를 취소하시겠습니까?',
      confirmLabel: '해제', danger: false,
      onConfirm: async () => {
        await supabase.from('studio_shingu_reservations').update({ retouch_started_at: null, retouch_started_by: null }).eq('id', id);
      },
    });
  };



  // 촬영 원본/보정 쪽 업로드와 "완료" 처리는 분리되어 있음 — 파일은 몇 번에 걸쳐서든 추가로
  // 올릴 수 있고(올릴 때마다 NAS의 기존 파일 수를 세어 그 다음 번호부터 이어붙임), 완료 여부와는
  // 무관함. mode='select'는 파일 여러 개를 직접 고르는 선택창, mode='folder'는 폴더 하나를
  // 통째로 선택(촬영 원본에만 있음). 보정 쪽은 보정PSD(kind='psd')/인화PSD(kind='print')/
  // 최종JPG(kind='final') 세 가지로 나뉨 — final만 print/pickup 단계가 쓰는
  // final_photo_path/url에 연결되고, psd/print는 NAS 보관/개수 확인용일 뿐 DB 필드가 없음.
  const triggerUpload = (id: number, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder', category?: string) => {
    setUploadError(null);
    setUploadTargetId(id);
    setUploadKind(kind);
    setUploadMode(mode);
    setUploadCategory(category ?? null);
    (mode === 'select' ? selectFileInputRef : folderFileInputRef).current?.click();
  };
  // 응답이 JSON이 아닐 수도 있는 자리(예: 플랫폼이 평문 에러를 돌려주는 경우)에서 안전하게
  // 파싱 — res.json()을 바로 호출하면 "Unexpected token..." 으로 그대로 깨져버림.
  const parseJsonSafe = async (res: Response): Promise<{ path?: string; url?: string; error?: string }> => {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return {};
    }
  };

  // 동시에 NAS로 보낼 최대 개수 — 번호 매기기는 미리 계산해서 보내므로 충돌 걱정은 없지만,
  // 너무 많이 한꺼번에 쏘면 작은 사무실 NAS에 부담이 될 수 있어 적당히 묶어서 보냄. 실제
  // NAS 중계 동시 개수는 서버 쪽 전역 대기열(waitForUploadSlot)이 다시 한 번 제한하므로,
  // 이 값은 여러 명이 아니라 "나 혼자 올릴 때" 체감 속도를 위한 로컬 묶음 크기임.
  const NAS_UPLOAD_CONCURRENCY = 4;

  const queueDisplayFromMap = () => {
    const values = Array.from(queueEtaByCallRef.current.values());
    if (values.length === 0) { setQueueInfo(null); return; }
    setQueueInfo(prev => ({ totalWaiting: prev?.totalWaiting ?? 0, etaMs: Math.max(...values) }));
  };
  // NAS 중계(dsmRelayFromBlobViaDownloadStation) 직전에 호출 — 전역 대기열에 등록하고,
  // 자기 차례(status: 'active')가 될 때까지 짧은 간격으로 상태를 확인함. 대기열 쪽에 문제가
  // 있어도(테이블이 없거나 네트워크 오류) 업로드 자체는 막지 않고 그냥 바로 진행시킴.
  const waitForUploadSlot = async (callKey: number): Promise<number | null> => {
    let queueId: number | null = null;
    try {
      const joinRes = await fetch('/api/studio_shingu/nas-upload-queue-join', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staff_name: staffName }),
      });
      const joinData = await joinRes.json().catch(() => null) as { id?: number } | null;
      if (!joinRes.ok || !joinData?.id) return null;
      queueId = joinData.id;
      for (;;) {
        const statusRes = await fetch(`/api/studio_shingu/nas-upload-queue-status?id=${queueId}`);
        if (!statusRes.ok) break;
        const statusData = await statusRes.json().catch(() => null) as { status?: string; totalWaiting?: number; etaMs?: number } | null;
        if (!statusData || statusData.status === 'active') break;
        queueEtaByCallRef.current.set(callKey, statusData.etaMs ?? 0);
        setQueueInfo({ totalWaiting: statusData.totalWaiting ?? 0, etaMs: Math.max(...Array.from(queueEtaByCallRef.current.values())) });
        await new Promise(r => setTimeout(r, 1200));
      }
    } catch {
      // 대기열 자체가 실패해도 업로드는 계속 진행 — 아래에서 큐 없이 바로 올라감.
    } finally {
      queueEtaByCallRef.current.delete(callKey);
      queueDisplayFromMap();
    }
    return queueId;
  };

  // Vercel 서버리스 함수(우리 /api 라우트)는 요청 본문 크기가 약 4.5MB로 고정 제한돼 있어서,
  // RAW 카메라 파일처럼 큰 파일은 우리 서버로 직접 보낼 수 없음(NAS 쪽 문제가 아니라 브라우저
  // -> 우리 서버 구간에서부터 막힘). 그래서 파일을 우리 서버에 보내지 않고 브라우저에서
  // Vercel Blob에 바로 올린 뒤(이 한도와 무관), Blob URL만 작은 JSON으로 서버에 넘겨서
  // 서버가 Blob에서 받아 NAS로 중계하게 함(nas-upload-blob). 파일명 번호(순번)는 매번 다시
  // 세면 여러 요청이 동시에 같은 번호를 매길 수 있어서(경쟁 조건), 시작 전에 nas-upload-count로
  // 현재 개수를 한 번만 받아와 파일마다 겹치지 않는 번호를 미리 계산해 넘겨줌 — 그래서 NAS
  // 중계도 순서대로가 아니라 몇 개씩 묶어 병렬로 보낼 수 있음.
  // 파일 선택창(handleFileChange)과 버튼에 직접 드래그해서 놓는 경우(uploadDragHandlers) 둘 다
  // 결국 "이 예약의 이 종류/모드/구분에 이 파일들을 올린다"로 귀결되므로 로직을 여기로 모음.
  const startUpload = async (id: number, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder', category: string | null, files: File[]) => {
    if (files.length === 0) return;
    const target = reservations.find(r => r.id === id);
    setUploadTargetId(id);
    setUploadKind(kind);
    setUploadMode(mode);
    setUploadCategory(category);
    setUploadingId(id);
    setUploadError(null);
    setUploadProgress(0);
    setUploadStageLabel('서버로 전송 중');
    setUploadFileDone(0);
    setUploadFileTotal(files.length);
    setUploadElapsedSec(0);
    uploadStartedAtRef.current = Date.now();
    setUploadPhase('blob');
    uploadPhaseStartedAtRef.current = Date.now();
    const fileProgress = new Array(files.length).fill(0);
    // 1단계(브라우저 -> Blob)는 0~50%, 2단계(서버 -> NAS)는 50~100%로 나눠 채움 — 하나의
    // 0~100 값을 두 단계가 각자 처음부터 다시 계산하면, 1단계가 99%에서 끝나고 2단계가
    // 낮은 값부터 다시 시작하면서 한번 꽉 찼다가 빠졌다 다시 차는 것처럼 보이는 문제가 있었음.
    const applyProgress = () => {
      const sum = fileProgress.reduce((a, b) => a + b, 0);
      setUploadProgress(Math.min(50, Math.round((sum / files.length) * 50)));
      setUploadFileDone(fileProgress.filter(p => p >= 1).length);
    };
    const countBody = JSON.stringify({
      kind, mode,
      representative_name: target?.representative_name || '',
      phone: target?.phone || '',
      reservation_date: target ? reservationDateFolder(target) : '',
      reservation_label: target ? reservationDateTimeLabel(target) : '',
    });
    try {
      // 1) Blob 업로드(파일끼리 서로 독립적이라 한꺼번에 올림)와, NAS 쪽 시작 번호 조회를
      //    동시에 진행함 — 어차피 서로 무관한 작업이라 기다릴 이유가 없음.
      const [blobs, countData] = await Promise.all([
        Promise.all(files.map((file, i) => upload(file.name, file, {
          access: 'public',
          handleUploadUrl: '/api/studio_shingu/nas-upload-blob-token',
          // 용량 제한을 풀면서, 큰 파일(수백MB~)도 안정적으로 올라가도록 여러 조각으로
          // 나눠 병렬 업로드하고 실패한 조각만 재시도하는 멀티파트 모드를 켬.
          multipart: true,
          onUploadProgress: ({ percentage }) => {
            fileProgress[i] = percentage / 100;
            applyProgress();
          },
        }))),
        fetch('/api/studio_shingu/nas-upload-count', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: countBody })
          .then(async (res) => {
            const data = await parseJsonSafe(res);
            if (!res.ok) throw new Error(data.error || '업로드 시작 번호 조회에 실패했습니다.');
            return data;
          }),
      ]);
      const baseCount = Number((countData as { count?: number }).count) || 0;

      // 2) NAS 중계는 번호가 이미 겹치지 않게 정해져 있으므로, 몇 개씩 묶어 병렬로 처리.
      //    1단계가 끝났으니 50%로 맞추고, 파일 수 카운터와 "현재 단계 시작 시각"도 이
      //    단계 기준으로 리셋함(예상 남은 시간이 Blob 단계 속도에 끌려가지 않도록).
      setUploadProgress(50);
      setUploadStageLabel('NAS에 저장 중');
      setUploadFileDone(0);
      setUploadPhase('nas');
      uploadPhaseStartedAtRef.current = Date.now();
      const results: { path?: string; url?: string }[] = new Array(files.length);
      let completedCount = 0;
      for (let start = 0; start < files.length; start += NAS_UPLOAD_CONCURRENCY) {
        const chunk = files.slice(start, start + NAS_UPLOAD_CONCURRENCY);
        await Promise.all(chunk.map(async (file, offset) => {
          const i = start + offset;
          const seq = String(baseCount + 1 + i).padStart(3, '0');
          const queueId = await waitForUploadSlot(i);
          const res = await fetch('/api/studio_shingu/nas-upload-blob', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              blob_url: blobs[i].url,
              filename: file.name,
              kind, mode, seq,
              category: category || undefined,
              representative_name: target?.representative_name || '',
              phone: target?.phone || '',
              reservation_date: target ? reservationDateFolder(target) : '',
              reservation_label: target ? reservationDateTimeLabel(target) : '',
              queue_id: queueId ?? undefined,
            }),
          });
          const data = await parseJsonSafe(res);
          if (!res.ok) throw new Error(data.error || `${file.name} 업로드에 실패했습니다.`);
          results[i] = data;
          completedCount += 1;
          setUploadFileDone(completedCount);
          setUploadProgress(50 + Math.round((completedCount / files.length) * 50));
        }));
      }
      const lastResult = results[files.length - 1] || {};
      if (kind === 'raw') {
        await supabase.from('studio_shingu_reservations').update({ raw_photo_path: lastResult.path, raw_photo_url: lastResult.url }).eq('id', id);
      } else if (kind === 'final') {
        await supabase.from('studio_shingu_reservations').update({ final_photo_path: lastResult.path, final_photo_url: lastResult.url }).eq('id', id);
      }
      // psd(보정PSD)/print(인화PSD)는 작업용 파일이라 공유 링크가 필요 없어 DB 필드 연결 없이 NAS에만 저장.
      refreshPhotoCounts();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : '업로드 중 오류가 발생했습니다.');
    } finally {
      setUploadingId(null);
      setUploadTargetId(null);
      setUploadCategory(null);
      setUploadProgress(0);
      setUploadStageLabel('');
      setUploadFileDone(0);
      setUploadFileTotal(0);
      setUploadElapsedSec(0);
      uploadStartedAtRef.current = null;
      setUploadPhase(null);
      uploadPhaseStartedAtRef.current = null;
      queueEtaByCallRef.current.clear();
      setQueueInfo(null);
    }
  };
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (uploadTargetId === null) return;
    await startUpload(uploadTargetId, uploadKind, uploadMode, uploadCategory, files);
  };
  // 업로드 버튼 위에 파일을 드래그&드롭하면 파일 선택창을 거치지 않고 바로 올라가게 함.
  // key는 버튼마다 달라야 하는 용도(드래그 중 하이라이트 표시)로만 쓰고, 실제 업로드 대상은
  // startUpload에 인자로 바로 넘김. Safari(macOS)는 dragenter에서도 preventDefault를 안 하면
  // 드롭을 거부하고, <button> 자체보다 감싸는 <div>에 올렸을 때 더 안정적으로 동작해서
  // 드래그 영역은 버튼을 감싸는 바깥 div에 둠(className의 하이라이트는 버튼 쪽에 그대로 표시).
  const uploadDragHandlers = (id: number, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder', category?: string) => {
    const key = `${id}-${kind}-${mode}-${category ?? ''}`;
    return {
      isDragOver: dragUploadKey === key,
      onDragEnter: (e: React.DragEvent) => {
        e.preventDefault();
        if (uploadingId === null) setDragUploadKey(key);
      },
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (uploadingId === null) setDragUploadKey(key);
      },
      onDragLeave: () => setDragUploadKey(prev => (prev === key ? null : prev)),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        setDragUploadKey(null);
        if (uploadingId !== null) return;
        const files = Array.from(e.dataTransfer.files || []);
        startUpload(id, kind, mode, category ?? null, files);
      },
    };
  };

  // 셀렉/전체/보정PSD/인화PSD/최종JPG 중 고른 쪽에 이미 올라간 파일을 전부 지움(업로드 초기화).
  // 잘못 올렸을 때 다시 시작할 수 있게.
  const deleteUploadedFiles = (id: number, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder') => {
    const label = kind === 'psd' ? '보정PSD' : kind === 'print' ? '인화PSD' : kind === 'final' ? '최종JPG' : mode === 'select' ? '셀렉' : '전체';
    setConfirmState({
      message: `${label}로 올라간 파일을 모두 삭제하시겠습니까?\nNAS에서 영구 삭제되며 되돌릴 수 없습니다.`,
      confirmLabel: '삭제', danger: true,
      onConfirm: async () => {
        const target = reservations.find(r => r.id === id);
        if (!target) return;
        const key = `${id}-${kind}-${mode}`;
        setDeletingUploadKey(key);
        setUploadError(null);
        try {
          const res = await fetch('/api/studio_shingu/nas-upload', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              kind, mode,
              representative_name: target.representative_name,
              phone: target.phone || '',
              reservation_date: reservationDateFolder(target),
              reservation_label: reservationDateTimeLabel(target),
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || '삭제에 실패했습니다.');
          // final_photo_url은 검색 결과/예약 내역 조회의 "최종JPG 다운로드" 버튼이 색을 칠지
          // 말지 판단하는 값이라, 실제 파일을 지웠으면 이 필드도 같이 비워야 함(안 그러면 파일은
          // 없는데 버튼만 계속 색이 칠해진 채로 남음).
          if (kind === 'final') {
            await supabase.from('studio_shingu_reservations').update({ final_photo_path: null, final_photo_url: null }).eq('id', id);
          }
          await refreshPhotoCounts();
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : '삭제 중 오류가 발생했습니다.');
        } finally {
          setDeletingUploadKey(null);
        }
      },
    });
  };

  // 인화PSD/최종JPG의 인화 구분별 업로드 현황 — nas-file-count가 파일명에서 역추출해서
  // 돌려준 printByCategory/finalByCategory를 읽음(구분 미지정인 과거 파일은 빠짐).
  const categoryCounts = (id: number, kind: 'print' | 'final'): Record<string, number> =>
    (kind === 'print' ? photoCounts[id]?.printByCategory : photoCounts[id]?.finalByCategory) ?? {};
  // 접수 때 입력한 print_counts(구분별 주문 수량)에서 실제로 주문된(0보다 큰) 구분만
  // 골라서 돌려줌 — 셋 다 주문 안 하고 비워둔 예약이면(과거 데이터 등) 기존처럼 3개
  // 전부를 요구함(완전히 게이팅이 풀려버리는 걸 방지).
  const requiredPrintCategories = (id: number): string[] => {
    const r = reservations.find(x => x.id === id);
    const required = PRINT_TYPE_OPTIONS.filter(opt => (r?.print_counts?.[opt] ?? 0) > 0);
    return required.length > 0 ? required : PRINT_TYPE_OPTIONS;
  };
  const completedCategoryCount = (id: number, kind: 'print' | 'final') => {
    const counts = categoryCounts(id, kind);
    return requiredPrintCategories(id).filter(opt => (counts[sanitizeForFilename(opt)] ?? 0) > 0).length;
  };
  const categoriesComplete = (id: number, kind: 'print' | 'final') => {
    const counts = categoryCounts(id, kind);
    return requiredPrintCategories(id).every(opt => (counts[sanitizeForFilename(opt)] ?? 0) > 0);
  };
  // 인화 구분 선택 모달을 여는 버튼은, 그 안의 구분들 중 하나라도 삭제 중이면 같이 막아야
  // 삭제와 업로드가 동시에 NAS에 걸리는 걸 방지할 수 있음.
  const isDeletingCategoryFor = (id: number, kind: 'print' | 'final') =>
    !!deletingUploadKey?.startsWith(`${id}-${kind}-select-`);

  // 인화PSD/최종JPG는 구분별로 따로 지워야 해서(한 카테고리만 다시 올리고 싶을 때), 위
  // deleteUploadedFiles(전체 삭제)와 별도로 둠 — final이라도 구분 하나만 지우는 거라
  // final_photo_path/url(인수 단계가 보는 값)은 건드리지 않음.
  const deleteCategoryFiles = (id: number, kind: 'print' | 'final', category: string) => {
    const label = kind === 'print' ? '인화PSD' : '최종JPG';
    setConfirmState({
      message: `${countLabel(category)} ${label} 파일을 모두 삭제하시겠습니까?\nNAS에서 영구 삭제되며 되돌릴 수 없습니다.`,
      confirmLabel: '삭제', danger: true,
      onConfirm: async () => {
        const target = reservations.find(r => r.id === id);
        if (!target) return;
        const key = `${id}-${kind}-select-${sanitizeForFilename(category)}`;
        setDeletingUploadKey(key);
        setUploadError(null);
        try {
          const res = await fetch('/api/studio_shingu/nas-upload', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              kind, mode: 'select', category,
              representative_name: target.representative_name,
              phone: target.phone || '',
              reservation_date: reservationDateFolder(target),
              reservation_label: reservationDateTimeLabel(target),
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || '삭제에 실패했습니다.');
          await refreshPhotoCounts();
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : '삭제 중 오류가 발생했습니다.');
        } finally {
          setDeletingUploadKey(null);
        }
      },
    });
  };

  // 인수 탭 "사진 확인" — 최종JPG를 다운로드하는 대신, NAS에 올라온 사진을 모달에서 바로
  // 볼 수 있게 함(파일 목록만 먼저 받아오고, 실제 이미지는 각 <img>가 알아서 불러옴).
  const openPhotoViewer = async (r: Reservation) => {
    setPhotoViewerId(r.id);
    setPhotoViewerFiles(null);
    setPhotoViewerError(null);
    setPhotoViewerLoading(true);
    try {
      const res = await fetch(photosListHref(r));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '사진을 불러오지 못했습니다.');
      setPhotoViewerFiles(data.files || []);
    } catch (err) {
      setPhotoViewerError(err instanceof Error ? err.message : '사진을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setPhotoViewerLoading(false);
    }
  };
  const closePhotoViewer = () => {
    setPhotoViewerId(null);
    setPhotoViewerFiles(null);
    setPhotoViewerError(null);
  };

  // 다운로드 버튼(원본 셀렉/보정PSD/인화PSD/최종JPG)을 누르면 바로 받아지지 않고, 먼저 모달로
  // 그 안의 파일 목록을 보여줌 — 전체 zip 또는 파일 하나씩 골라서 받을 수 있게.
  const openDownloadModal = async (r: Reservation, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder', label: string) => {
    setDownloadModal({ id: r.id, kind, mode, label });
    setDownloadFiles(null);
    setDownloadError(null);
    setDownloadLoading(true);
    try {
      const res = await fetch(downloadListHref(r, kind, mode));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '파일 목록을 불러오지 못했습니다.');
      setDownloadFiles(data.files || []);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : '파일 목록을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setDownloadLoading(false);
    }
  };
  const closeDownloadModal = () => {
    setDownloadModal(null);
    setDownloadFiles(null);
    setDownloadError(null);
  };
  // 다운로드 모달 위에 인화 구분 선택 모달(파일 삭제/재업로드)을 열어뒀다가 닫으면, 그 사이에
  // 파일이 바뀌었을 수 있으니 다운로드 목록을 다시 불러옴.
  useEffect(() => {
    if (categoryPickerTarget === null && downloadModal !== null) {
      const r = reservations.find(x => x.id === downloadModal.id);
      if (r) openDownloadModal(r, downloadModal.kind, downloadModal.mode, downloadModal.label);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryPickerTarget]);

  // 이름/비밀번호 입력 게이트 — 로그인 없이, 처음 접속 시 이름+공용 비밀번호만 맞으면 됨(기기당 1회, localStorage).
  if (!staffName) {
    return (
      <div className={`min-h-dvh flex items-center justify-center bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 font-sans px-5 transition-colors ${theme === 'dark' ? 'dark' : ''}`}>
        <form onSubmit={enterWithName} className="w-full max-w-xs bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-lg p-6 text-center">
          <img src="/studio-shingu-logo.png" alt="스튜디오 신구" className="w-48 mx-auto mb-4 invert dark:invert-0 transition-[filter]" />
          <p className="text-xs text-slate-500 dark:text-neutral-400 mb-5">이름과 비밀번호를 입력하고 입장해주세요</p>
          <div className="flex flex-col gap-2">
            <input autoFocus value={nameInput} onChange={e => setNameInput(e.target.value)} placeholder="이름" className={inputClass + " text-center"} />
            <input type="password" value={passwordInput} onChange={e => { setPasswordInput(e.target.value); setPasswordError(false); }} placeholder="비밀번호" className={inputClass + " text-center"} />
            {passwordError && <p className="text-xs text-red-500">비밀번호가 올바르지 않습니다.</p>}
            <button type="submit" disabled={!nameInput.trim() || !passwordInput.trim()} className="w-full py-2.5 bg-emerald-500 text-white text-sm font-bold rounded-md hover:bg-emerald-400 transition disabled:opacity-40">입장하기</button>
          </div>
        </form>
      </div>
    );
  }

  // 카드 왼쪽의 예약 정보 블록 — 목록 카드와 검색 모달에서 함께 씀.
  // 클릭하면 단계별 진행 현황(누가 언제 처리했는지) 모달이 열림 — 목록 카드/검색 결과/예약
  // 내역 조회 등 이 함수를 쓰는 모든 곳에서 공통으로 동작함.
  const reservationInfo = (r: Reservation) => (
    <div onClick={() => setDetailId(r.id)} className="flex-1 min-w-0 flex flex-col gap-1.5 cursor-pointer">
      <div className="flex items-center gap-2 flex-wrap">
        {r.shoot_types.map(t => <span key={t} className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${shootTypeButtonClass(t)}`}>{t}</span>)}
        <span className="font-bold text-base">{r.representative_name}</span>
        {r.department && <span className="text-xs text-slate-400 dark:text-neutral-500">{r.department}</span>}
        {r.headcount && <span className="flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-neutral-400 bg-slate-100 dark:bg-neutral-700 px-1.5 py-0.5 rounded"><Users size={11} />{r.headcount}명</span>}
      </div>
      <div className="flex items-center gap-4 flex-wrap">
        {/* 현장 접수는 reservation_datetime이 비어있어서(예약 일시가 따로 없음), 접수(등록)
            시각인 created_at을 대신 보여줌 — "현장"이라고만 뜨면 언제 왔는지 알 수 없음.
            예약 및 접수에서는 시간이 가장 중요한 정보라는 피드백으로, 전화번호보다 크고
            굵게 보여줌. */}
        <span className="flex items-center gap-1.5 text-base font-extrabold tabular-nums text-slate-800 dark:text-neutral-100">
          <Clock size={15} className="text-slate-400 dark:text-neutral-500" />
          {r.is_walk_in ? `현장 ${formatDateTime(r.created_at)}` : formatDateTime(r.reservation_datetime)}
        </span>
        {r.phone && <span className="flex items-center gap-1 text-sm font-medium tabular-nums text-slate-600 dark:text-neutral-300"><Phone size={13} className="text-slate-400 dark:text-neutral-500" />{formatPhoneNumber(r.phone)}</span>}
      </div>
      {/* 비고가 있는 카드만 한 줄 더 길어지면 목록을 훑어볼 때 카드 높이가 들쭉날쭉해
          보인다는 피드백으로, 비고가 없어도 자리는 항상 띄워 두고(줄 높이만 차지, 안
          보임) 내용이 있을 때만 보이게 함 — 모든 카드 높이가 비고 유무와 무관하게
          같아짐. 길어도 카드가 늘어나지 않도록 한 줄로 자름. */}
      <p className={`text-xs text-slate-500 dark:text-neutral-400 truncate ${r.notes ? '' : 'invisible'}`}>
        <span className="font-bold">비고</span> {r.notes || ' '}
      </p>
    </div>
  );

  // 인화/액자 구분별 수량 — reservationInfo에 같이 두면 이름 몇 글자 때문에 카드가
  // 세로로 길어지므로 따로 뺌. 목록 카드(renderRow)에서는 정보란과 버튼 사이에 비는
  // 공간을 채우는 가운데 열로, 검색 결과/예약 내역 카드(resultCard)에서는 구분선으로
  // 나눈 별도 섹션으로 보여줌.
  const hasCounts = (r: Reservation) => !!(formatCounts(r.print_counts) || formatCounts(r.frame_counts));
  // 항목명과 숫자를 justify-between으로 양 끝에 띄우면, 이 블록이 놓이는 칸 너비에 따라
  // 둘 사이 간격이 멀어져서(특히 목록 카드의 가변폭 가운데 칸) 옆 칸 값과 헷갈릴 수 있었음 —
  // 폭과 무관하게 항목명 바로 옆에 숫자가 붙도록 gap만 주고 늘어나지 않게 함. 인화 블록은
  // 고정 폭(w-28)을 줘서, 인화 구분명 길이(예: "A4" vs "여권/신분증")에 따라 액자 블록이
  // 시작하는 위치가 카드마다 들쭉날쭉해지지 않고 항상 같은 자리에서 시작하게 함.
  // 각 카테고리 안의 항목들은 grid-cols-[max-content_max-content]로 묶어서, 항목명 길이가
  // 서로 달라도(4×6/A4 등) 숫자가 한 줄로 정렬되게 함.
  const countsBlock = (r: Reservation) => (
    <div className="flex items-start gap-4">
      <div className="w-28 shrink-0 flex flex-col gap-0.5">
        <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">인화</span>
        {Object.entries(r.print_counts).filter(([, v]) => v > 0).length === 0 ? (
          <span className="text-xs text-slate-400 dark:text-neutral-500">없음</span>
        ) : (
          <div className="grid grid-cols-[max-content_max-content] gap-x-1.5 gap-y-0.5 text-xs">
            {Object.entries(r.print_counts).filter(([, v]) => v > 0).map(([k, v]) => (
              <React.Fragment key={k}>
                <span className="text-slate-600 dark:text-neutral-300">{countLabel(k)}</span>
                <span className="font-bold tabular-nums text-right text-indigo-600 dark:text-indigo-400">{v}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">액자</span>
        {Object.entries(r.frame_counts).filter(([, v]) => v > 0).length === 0 ? (
          <span className="text-xs text-slate-400 dark:text-neutral-500">없음</span>
        ) : (
          <div className="grid grid-cols-[max-content_max-content] gap-x-1.5 gap-y-0.5 text-xs">
            {Object.entries(r.frame_counts).filter(([, v]) => v > 0).map(([k, v]) => (
              <React.Fragment key={k}>
                <span className="text-slate-600 dark:text-neutral-300">{countLabel(k)}</span>
                <span className="font-bold tabular-nums text-right text-rose-600 dark:text-rose-400">{v}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  // 업로드 중인 버튼 배경을 진행률만큼 왼쪽부터 채워서 보여줌 — 버튼 쪽에서 position:
  // relative + overflow-hidden을 주고, 아이콘/텍스트는 이 레이어 위에 z-10으로 띄워야 함.
  const uploadFill = (active: boolean) => active && (
    <span className="absolute inset-y-0 left-0 bg-white/30 transition-[width] duration-200 ease-out pointer-events-none" style={{ width: `${uploadProgress}%` }} />
  );

  // 보정 카드처럼 버튼(+개수 캡션)이 여러 개인 경우, flex-wrap으로는 버튼마다 너비가 달라서
  // 캡션이 자기 버튼 밑이 아니라 다른 자리로 밀려 보이는 문제가 있었음 — 2열 그리드로 바꿔서
  // 각 버튼(+캡션)이 항상 자기 칸 안에 가지런히 정렬되게 함.
  // 가로 배치(정보/인화·액자/버튼이 한 줄)로 바뀌는 기준을 뷰포트 너비(sm:)가 아니라 이
  // 카드가 실제로 놓이는 칸의 너비(컨테이너 쿼리, @container)로 바꿈 — 예약 및 접수 탭의
  // 증명/단체 2단 레이아웃처럼 카드가 뷰포트 절반 정도의 좁은 칸에 들어가면, 뷰포트 기준
  // sm: 이상에서 무조건 가로로 펼치려다 고정폭(basis-72 + w-80 등 합 600px+)을 다 못
  // 담아 버튼/정보가 칸 밖으로 삐져나오는 문제가 있었음.
  const renderRow = (r: Reservation, children: React.ReactNode, opts?: { ringClass?: string }) => (
    <div key={r.id} className={`${cardAccentClass(r, 'bg-white dark:bg-neutral-800')} border border-slate-200 dark:border-neutral-700 ${opts?.ringClass || ''} rounded-xl p-4 flex flex-col @3xl:flex-row @3xl:items-center gap-3`}>
      {/* 현장 접수는 "현장 10/7 21:46"처럼 접두어가 붙어 글자 수가 늘어나는데, 이게 전화번호와
          나란히 한 줄에 못 들어갈 만큼 칸이 좁으면 flex-wrap 때문에 전화번호만 다음 줄로 떨어져
          보임 — basis를 넉넉히 줘서 현장 접수 건도 한 줄에 들어가게 함. */}
      <div className="@3xl:basis-72 @3xl:shrink @3xl:grow-0 min-w-0">{reservationInfo(r)}</div>
      {/* 이름이 보통 몇 글자뿐이라 정보란과 버튼 사이에 비는 공간이 생기는데, 인화/액자
          수량이 있으면 그 자리를 채워서 보여줌(없으면 그냥 빈 채로 둠). 세로 배치(좁은 칸)에서는
          전화번호 바로 아래, 가로 배치(넓은 칸)에서는 전화번호 바로 옆에 붙어버려 헷갈리기
          쉬워서 구분선+여백을 평소보다 넉넉하게 둠. */}
      {hasCounts(r) && (
        <div className="pt-2.5 border-t border-slate-100 dark:border-neutral-700 @3xl:pt-0 @3xl:border-t-0 @3xl:border-l @3xl:pl-10 @3xl:flex-1 @3xl:min-w-0">
          {countsBlock(r)}
        </div>
      )}
      {/* 버튼 칸 너비(w-80)가 고정폭이라, 구분선(border-l) 위치는 이 너비로 결정됨 —
          인화/액자 글자와 구분선 사이가 너무 붙어 보여서 버튼 칸을 살짝 줄여 구분선을
          오른쪽으로 밀어줌. */}
      <div className="grid grid-cols-2 gap-2 shrink-0 w-full @3xl:w-80 @3xl:pl-3 @3xl:border-l border-slate-100 dark:border-neutral-700">{children}</div>
    </div>
  );

  // 검색 결과 모달에서 예약의 전체 진행 상태(등록 -> 입장 -> 촬영 -> 보정 -> 인화 -> 인수)를 한눈에 보여줌.
  const stageStatus = (r: Reservation) => {
    const steps: { label: string; at: string | null; by: string | null }[] = [
      { label: '입장', at: r.checked_in_at, by: r.checked_in_by },
      { label: '촬영', at: r.photo_done_at, by: r.photo_done_by },
      { label: '보정', at: r.retouch_done_at, by: r.retouch_done_by },
      { label: '인화', at: r.print_done_at, by: r.print_done_by },
      { label: '인수', at: r.pickup_done_at, by: r.pickup_done_by },
    ];
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        {steps.map(s => (
          <span key={s.label} className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${s.at ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-slate-100 dark:bg-neutral-700 text-slate-400 dark:text-neutral-500'}`}>
            {s.label} {s.at ? `${formatDateTimeWithYear(s.at)}·${s.by}` : '대기'}
          </span>
        ))}
      </div>
    );
  };

  // 검색 결과/예약 내역 조회 모달에서 건수가 많을 때 5개씩 나눠 보여주기 위한 페이지 이동 버튼.
  const paginationControls = (page: number, totalPages: number, setPage: React.Dispatch<React.SetStateAction<number>>) => {
    if (totalPages <= 1) return null;
    return (
      <div className="flex items-center justify-center gap-3 pt-1">
        <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-neutral-600 text-xs font-bold text-slate-600 dark:text-neutral-300 disabled:opacity-40 hover:border-emerald-400 transition">이전</button>
        <span className="text-xs text-slate-500 dark:text-neutral-400 tabular-nums">{page} / {totalPages}</span>
        <button type="button" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-neutral-600 text-xs font-bold text-slate-600 dark:text-neutral-300 disabled:opacity-40 hover:border-emerald-400 transition">다음</button>
      </div>
    );
  };

  // 검색 결과/예약 내역 조회에서는 결과 한 건이 실무적으로 궁금한 건 최종 결과물(최종JPG)이라
  // 그것만 보여줌 — 눌러서 다운로드 모달을 열면 됨.
  // 아직 하나도 안 올라갔으면(final_photo_url이 비어있으면) 눌러도 받을 게 없으니 회색으로
  // 비활성 표시만 하고 링크는 안 걺.
  // final_photo_url은 "한 번이라도 올린 적 있다"는 DB 기록일 뿐이라, 올린 뒤 NAS에서 직접
  // 지워지거나 다른 경로로 삭제되면 어긋날 수 있음 — 그래서 여기는 DB 필드 대신 NAS에서
  // 직접 세어온 photoCounts.final(아래 useEffect들이 검색/내역 조회 결과에 대해 채워줌)로
  // 실시간 존재 여부를 판단함. 아직 세어오지 못했으면(undefined) 섣불리 색을 칠하지 않고
  // 회색으로 둠.
  const downloadLinksRow = (r: Reservation) => (
    (photoCounts[r.id]?.final ?? 0) > 0 ? (
      <button onClick={() => openDownloadModal(r, 'final', 'select', '최종JPG 다운로드')} className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 transition w-fit">
        <Download size={12} />최종JPG 다운로드
      </button>
    ) : (
      <span className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-200 dark:bg-neutral-700 text-slate-400 dark:text-neutral-500 text-xs font-bold w-fit">
        <Download size={12} />최종JPG 다운로드
      </span>
    )
  );

  // 검색 결과/예약 내역 조회 카드 — 예약 정보/진행 현황/다운로드가 전부 같은 글자 크기로
  // 붙어 있어 구분이 잘 안 된다는 피드백으로, 구분선 + 작은 라벨로 섹션을 나눠서 한눈에
  // 읽히게 함. 두 모달이 똑같은 구조라 공용 함수로 뺌.
  const resultCard = (r: Reservation, onEdit: () => void, onDelete: () => void) => (
    <div key={r.id} className={`${cardAccentClass(r, 'bg-slate-50 dark:bg-neutral-900')} border border-slate-200 dark:border-neutral-700 rounded-xl p-3.5 flex flex-col gap-3`}>
      <div className="flex items-start justify-between gap-2">
        {reservationInfo(r)}
        <div className="flex items-center gap-1.5 shrink-0">
          <button onClick={onEdit} aria-label="수정" className="text-slate-400 hover:text-emerald-500 transition"><Pencil size={14} /></button>
          <button onClick={onDelete} aria-label="삭제" className="text-slate-400 hover:text-red-500 transition"><Trash2 size={14} /></button>
        </div>
      </div>
      {hasCounts(r) && (
        <div className="pt-2.5 border-t border-slate-100 dark:border-neutral-700">
          {countsBlock(r)}
        </div>
      )}
      <div className="flex flex-col gap-1.5 pt-2.5 border-t border-slate-100 dark:border-neutral-700">
        <span className="text-[10px] font-bold text-slate-400 dark:text-neutral-500 tracking-wide">진행 현황</span>
        {stageStatus(r)}
      </div>
      <div className="pt-2.5 border-t border-slate-100 dark:border-neutral-700">
        {downloadLinksRow(r)}
      </div>
    </div>
  );

  // 촬영 구분이 아직 없는 예약은 어느 탭에서도 안 보이면 놓치기 쉬우니 양쪽 탭에 모두 표시.
  // 예약 및 접수 탭 옆 숫자는 전체 대기 건수가 아니라 오늘 처리할 건수(현장 접수 + 오늘 예약)만 셈.
  const tabCounts: Record<string, number> = {
    reception: pendingReception.filter(r => r.is_walk_in || (r.reservation_datetime && dateKeyOf(r.reservation_datetime) === dateKeyOf(new Date().toISOString()))).length,
    photo_group: queues.photo.pending.filter(r => r.shoot_types[0] === '단체' || !r.shoot_types[0]).length,
    photo_id: queues.photo.pending.filter(r => r.shoot_types[0] === '증명' || !r.shoot_types[0]).length,
    retouch: queues.retouch.pending.length,
    print: queues.print.pending.length,
    pickup: queues.pickup.pending.length,
  };

  return (
    // 업로드 버튼이 아닌 곳에 파일을 놓치고 떨어뜨리면 브라우저가 그 파일을 새 탭으로
    // 열어버리는 기본 동작이 있어서, 페이지 전체에서 기본 동작만 막아둠(실제 업로드는
    // 각 버튼의 onDrop에서 처리).
    <div
      className="min-h-dvh bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 font-sans transition-colors"
      onDragOver={e => e.preventDefault()}
      onDrop={e => e.preventDefault()}
    >
      {/* accept="image/*"였을 때 RAW 파일(CR2/NEF/ARW 등)이 브라우저에 이미지로 인식되지 않아 선택조차 안 됐음 — 모든 파일 허용으로 변경. */}
      <input ref={selectFileInputRef} type="file" multiple className="hidden" onChange={handleFileChange} />
      {/* 전에는 폴더째로 고르는 방식(webkitdirectory)이었는데, 폴더 선택창은 안의 파일 목록이 안 보여서 뭘 고르는지 확인하기 어려웠음 — 셀렉과 동일하게 여러 파일을 직접 골라서 보고 선택하는 방식으로 변경. */}
      <input ref={folderFileInputRef} type="file" multiple className="hidden" onChange={handleFileChange} />

      <header className="sticky top-0 z-20 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-slate-200 dark:border-neutral-800">
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-3.5 flex items-center justify-between">
          <button onClick={() => setActiveTab('overview')} className="flex items-center gap-2">
            <img src="/studio-shingu-logo.png" alt="스튜디오 신구" className="h-9 w-auto invert dark:invert-0 transition-[filter]" />
            <span className="font-extrabold text-base tracking-tight">STUDIO SHINGU</span>
          </button>
          <div className="flex items-center gap-2">
            {now && (
              <span className="hidden sm:inline text-sm font-semibold text-slate-500 dark:text-neutral-400 tabular-nums">
                {`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`}
              </span>
            )}
            {/* 공유 링크로 보내면 File Station 전체가 아니라 폴더 하나만 보여주는 공유 페이지로
                들어가서 불편하다는 피드백으로, 그냥 NAS 로그인 페이지를 새 탭으로 열어서 평소처럼
                직접 로그인하게 함(STUDIO_SHINGU_NAS_URL은 서버 환경변수라 /api 라우트를 거쳐서 엶). */}
            <a href="/api/studio_shingu/nas-folder-link" target="_blank" rel="noopener noreferrer" className="h-9 flex items-center gap-1.5 px-3 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-neutral-700 transition">
              <FolderOpen size={14} /> <span className="hidden sm:inline">NAS</span>
            </a>
            <button onClick={changeName} className="h-9 flex items-center px-3 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-neutral-700 transition">{staffName}</button>
            <button onClick={toggleTheme} aria-label="테마 전환" title="테마 전환" className={iconButtonClass}>
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-5 md:px-8 flex items-center gap-3">
          <nav className="flex-1 min-w-0 flex gap-1 overflow-x-auto scrollbar-hide">
            {NAV_ITEMS.map(t => {
              const Icon = t.icon;
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setActiveTab(t.key)}
                  className={`shrink-0 flex items-center gap-1.5 px-3.5 py-3 text-sm font-bold transition border-b-2 ${active
                    ? 'text-emerald-600 dark:text-emerald-400 border-emerald-600 dark:border-emerald-400'
                    : 'text-slate-500 dark:text-neutral-400 border-transparent hover:text-slate-800 dark:hover:text-neutral-200'}`}
                >
                  <Icon size={14} />{t.label}
                  {t.key !== 'overview' && (
                    <span className={`min-w-[18px] px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-neutral-700 text-[10px] text-center tabular-nums ${tabCounts[t.key] > 0 ? '' : 'invisible'}`}>
                      {tabCounts[t.key] || 0}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <form onSubmit={submitSearch} className="relative w-28 sm:w-44 shrink-0">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="검색"
              className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-full pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-neutral-100 outline-none focus:border-emerald-400 transition"
            />
          </form>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 md:px-8 py-8">
        {uploadError && (
          <div className="mb-5 flex items-start justify-between gap-3 px-4 py-3 rounded-md bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-sm">
            <span>{uploadError}</span>
            <button onClick={() => setUploadError(null)} className="shrink-0"><X size={16} /></button>
          </div>
        )}
        {loading ? (
          <div className="py-20 text-center text-slate-400 dark:text-neutral-600 text-sm">불러오는 중입니다...</div>
        ) : activeTab === 'overview' ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-stretch gap-2.5">
              <div className="flex-1 flex items-center gap-3 p-4 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20">
                <div className="w-11 h-11 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                  <CalendarDays size={20} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-sky-700 dark:text-sky-400">오늘의 전체 예약 건수</span>
                  <span className="text-2xl font-extrabold text-sky-700 dark:text-sky-300">{todayTotalReservations}</span>
                </div>
              </div>
              <div className="flex-1 flex items-center gap-3 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20">
                <div className="w-11 h-11 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <CheckCheck size={20} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">오늘의 완료 건수</span>
                  <span className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">{todayCompletedCount}</span>
                  {queues.pickup.pending.length > 0 && (
                    <span className="text-[11px] text-emerald-600/70 dark:text-emerald-400/70">({queues.pickup.pending.length}건 사진인수 대기중)</span>
                  )}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {[
                { label: '현재 예약된 건수', value: pendingReception.length, icon: ClipboardList },
                { label: '촬영(단체) 진행 건수', value: tabCounts.photo_group, icon: Camera },
                { label: '촬영(증명) 진행 건수', value: tabCounts.photo_id, icon: Camera },
                { label: '보정 중인 건수', value: queues.retouch.pending.length, icon: WandSparkles },
                { label: '인화 중인 건수', value: queues.print.pending.length, icon: Printer },
                { label: '사진 인수 대기 건수', value: queues.pickup.pending.length, icon: PackageCheck },
              ].map(stat => {
                const StatIcon = stat.icon;
                return (
                  <div key={stat.label} className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700">
                    <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-neutral-700 text-slate-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                      <StatIcon size={15} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs text-slate-500 dark:text-neutral-400 truncate">{stat.label}</span>
                      <span className="text-lg font-extrabold">{stat.value}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-center gap-2.5">
              <button onClick={openStatsModal} className="flex items-center gap-1.5 px-4 py-2 rounded-md border border-slate-300 dark:border-neutral-600 text-slate-600 dark:text-neutral-300 text-xs font-bold hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition">
                <CalendarDays size={14} /> 통계 확인하기
              </button>
              <button onClick={openHistoryModal} className="flex items-center gap-1.5 px-4 py-2 rounded-md border border-slate-300 dark:border-neutral-600 text-slate-600 dark:text-neutral-300 text-xs font-bold hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition">
                <Search size={14} /> 예약 내역 조회
              </button>
            </div>
          </div>
        ) : activeTab === 'reception' ? (() => {
            const receptionSearchQ = stageSearch.trim();
            const matchesReceptionSearch = (r: Reservation) => !receptionSearchQ || r.representative_name.includes(receptionSearchQ) || (r.phone || '').includes(receptionSearchQ);
            const countOfGroup = (g: ReceptionDateGroup) => g.walkIns.length + g.entries.filter(e => e.kind === 'reservation').length;
            const countOfGroups = (gs: ReceptionDateGroup[]) => gs.reduce((n, g) => n + countOfGroup(g), 0);
            const emptyGroup: ReceptionDateGroup = { key: '', label: '', walkIns: [], entries: [] };
            const groupFor = (data: ReceptionDateGroup[], key: string | null) => (key ? data.find(g => g.key === key) ?? emptyGroup : emptyGroup);

            // 날짜별 탭 목록 — 증명/단체 중 하나라도 그 날짜에 건이 있으면 탭으로 보여줌(오늘은 항상 있음).
            const dateTabs = (() => {
              const map = new Map<string, string>();
              [...receptionGroupsByType.id, ...receptionGroupsByType.group].forEach(g => { if (!map.has(g.key)) map.set(g.key, g.label); });
              return Array.from(map.entries()).sort(([a], [b]) => compareReceptionDateKeys(a, b)).map(([key, label]) => ({ key, label }));
            })();
            const todayTabKey = dateTabs.find(t => t.label === '오늘')?.key ?? null;
            const effectiveDateKey = receptionDateKey && dateTabs.some(t => t.key === receptionDateKey)
              ? receptionDateKey
              : (todayTabKey ?? dateTabs[0]?.key ?? null);

            // 검색 중에는 "지금 몇 시가 비어있나" 날짜 탭이 아니라 특정 건 찾기가 목적이라,
            // 탭은 무시하고 전체 날짜에서 매칭되는 카드만 날짜별로 묶어서 보여줌.
            const searchGroupsOf = (data: ReceptionDateGroup[]) => data
              .map(g => ({
                ...g,
                walkIns: g.walkIns.filter(matchesReceptionSearch),
                entries: g.entries.filter((e): e is Extract<ReceptionEntry, { kind: 'reservation' }> => e.kind === 'reservation' && matchesReceptionSearch(e.r)),
              }))
              .filter(g => g.walkIns.length > 0 || g.entries.length > 0);

            const columns = receptionSearchQ
              ? [
                  { type: '증명' as const, groups: searchGroupsOf(receptionGroupsByType.id), showDateHeader: true },
                  { type: '단체' as const, groups: searchGroupsOf(receptionGroupsByType.group), showDateHeader: true },
                ]
              : [
                  { type: '증명' as const, groups: [groupFor(receptionGroupsByType.id, effectiveDateKey)], showDateHeader: false },
                  { type: '단체' as const, groups: [groupFor(receptionGroupsByType.group, effectiveDateKey)], showDateHeader: false },
                ];
            const filteredReceptionCount = columns.reduce((n, col) => n + countOfGroups(col.groups), 0);
            const receptionActions = (r: Reservation) => (
              <>
                <button onClick={() => openEditForm(r)} className="flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-slate-600 dark:bg-neutral-600 text-white text-xs font-bold rounded-md hover:bg-slate-500 dark:hover:bg-neutral-500 transition">
                  <Pencil size={13} /> 예약 수정
                </button>
                <button onClick={() => deleteReservation(r.id)} className="flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-red-500 text-white text-xs font-bold rounded-md hover:bg-red-400 transition">
                  <Trash2 size={13} /> 예약 삭제
                </button>
                <button onClick={() => checkIn(r.id)} className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-emerald-500 text-white text-xs font-bold rounded-md hover:bg-emerald-400 transition">
                  <LogIn size={13} /> 입장 확인
                </button>
              </>
            );
            // 타임라인 한 줄(예약 카드 또는 시간대 중제목) — 왼쪽에 점을 찍어서 바깥의
            // 세로선과 이어지게 함. 예약 카드는 기존 renderRow 그대로 써서 처리 버튼이
            // 그대로 남아있음.
            const timelineEntry = (entry: ReceptionEntry) => entry.kind === 'reservation' ? (
              <div key={entry.key} className="flex items-start gap-2.5">
                <div className="w-7 shrink-0 flex justify-center pt-4">
                  <span className={`w-2.5 h-2.5 rounded-full border-2 border-white dark:border-neutral-900 ${entry.r.shoot_types[0] === '단체' ? 'bg-blue-400' : 'bg-violet-400'}`} />
                </div>
                <div className="flex-1 min-w-0">{renderRow(entry.r, receptionActions(entry.r))}</div>
              </div>
            ) : (
              <div key={entry.key} className="pl-7 pt-1.5 first:pt-0">
                <span className="text-xs font-bold text-slate-400 dark:text-neutral-500">{entry.label}</span>
              </div>
            );
            return (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-3 min-h-9 flex-wrap">
              <h2 className="text-sm font-bold text-slate-500 dark:text-neutral-400">대기 중 ({filteredReceptionCount})</h2>
              <div className="flex items-center gap-2">
                <div className="relative w-full max-w-[220px]">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
                  <input
                    value={stageSearch}
                    onChange={e => setStageSearch(e.target.value)}
                    placeholder="대표자명 또는 전화번호 검색"
                    className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-neutral-100 outline-none focus:border-emerald-400 transition"
                  />
                </div>
                <button onClick={openAddForm} className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500 text-white text-sm font-bold rounded-md hover:bg-emerald-400 transition">
                  <Plus size={15} /> 새 예약 추가
                </button>
              </div>
            </div>
            {/* 보기(시간대/구분)와 처리(수정/삭제/입장확인)가 따로 있으면 예약이 쌓였을 때
                같은 건을 두 군데서 찾아야 해서 불편하다는 피드백으로, 한 목록 안에서
                증명/단체만 좌우로 나누고 각 카드에 처리 버튼을 그대로 둠. 날짜가 쌓이면
                한 화면에 다 보여주는 게 오히려 길어진다는 피드백으로, 날짜 탭을 눌러
                하루씩만 보여줌(검색 중에는 탭 대신 전체 날짜에서 찾음). 날짜 안에서는
                왼쪽 세로선 + 점으로 시간 흐름을 보여주고, 시간대가 바뀔 때마다 "N시"
                중제목을 끼워 넣어서 훑어보기 쉽게 함. */}
            {!receptionSearchQ && dateTabs.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {dateTabs.map(tab => {
                  const count = countOfGroups([groupFor(receptionGroupsByType.id, tab.key), groupFor(receptionGroupsByType.group, tab.key)]);
                  const active = tab.key === effectiveDateKey;
                  return (
                    <button
                      key={tab.key}
                      onClick={() => setReceptionDateKey(tab.key)}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition ${active ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400 hover:bg-slate-200 dark:hover:bg-neutral-700'}`}
                    >
                      {tab.label} ({count})
                    </button>
                  );
                })}
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {columns.map(col => (
                <div key={col.type} className="flex flex-col gap-5 @container">
                  <h3 className={`text-xs font-bold ${col.type === '증명' ? 'text-violet-600 dark:text-violet-400' : 'text-blue-600 dark:text-blue-400'}`}>
                    {col.type} ({countOfGroups(col.groups)})
                  </h3>
                  {col.groups.every(g => g.walkIns.length === 0 && g.entries.length === 0) ? (
                    <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-8">대기 중인 예약이 없습니다.</p>
                  ) : (
                    col.groups.map(group => (
                      <div key={group.key} className="flex flex-col gap-2.5">
                        {col.showDateHeader && (
                          <h4 className="text-xs font-bold text-slate-400 dark:text-neutral-500">
                            {group.label} ({countOfGroup(group)}건)
                          </h4>
                        )}
                        {group.walkIns.length > 0 && (
                          <div className="flex flex-col gap-2.5">
                            <h4 className="text-xs font-bold text-slate-400 dark:text-neutral-500">현장 접수 ({group.walkIns.length}건)</h4>
                            {group.walkIns.map(r => renderRow(r, receptionActions(r)))}
                          </div>
                        )}
                        {group.entries.length > 0 && (
                          <div className="relative">
                            <div className="absolute left-[13px] top-1 bottom-1 w-0.5 bg-slate-200 dark:bg-neutral-700" />
                            <div className="relative flex flex-col gap-2.5">
                              {group.entries.map(timelineEntry)}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              ))}
            </div>
          </div>
            );
          })() : (
          (() => {
            // 촬영(단체)/촬영(증명)은 화면상의 별도 탭이지만 데이터상으로는 둘 다 'photo' 단계를 가리킴 —
            // 촬영 구분으로 목록만 걸러서 보여줌(구분이 아직 없는 예약은 어느 쪽에도 보이게 함).
            const photoView = activeTab === 'photo_group' ? '단체' : activeTab === 'photo_id' ? '증명' : null;
            const stage = STAGES.find(s => s.key === (photoView ? 'photo' : activeTab))!;
            const matchesPhotoView = (r: Reservation) => !photoView || r.shoot_types[0] === photoView || !r.shoot_types[0];
            const searchQ = stageSearch.trim();
            const matchesStageSearch = (r: Reservation) => !searchQ || r.representative_name.includes(searchQ) || (r.phone || '').includes(searchQ);
            const pending = queues[stage.key].pending.filter(matchesPhotoView).filter(matchesStageSearch);

            const pendingChildren = (r: Reservation) => {
              // 파일 선택 버튼에 직접 드래그&드롭으로도 올릴 수 있게 함(종류/모드별로 하나씩).
              const rawSelectDrag = uploadDragHandlers(r.id, 'raw', 'select');
              const rawFolderDrag = uploadDragHandlers(r.id, 'raw', 'folder');
              const psdSelectDrag = uploadDragHandlers(r.id, 'psd', 'select');
              return (
              <>
                {stage.key === 'pickup' && (
                  <button onClick={() => openPhotoViewer(r)} className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition">
                    <Images size={13} /> 사진 확인
                  </button>
                )}
                {stage.key === 'photo' ? (
                  <>
                    <div className="flex flex-col items-center gap-1" onDragEnter={rawSelectDrag.onDragEnter} onDragOver={rawSelectDrag.onDragOver} onDragLeave={rawSelectDrag.onDragLeave} onDrop={rawSelectDrag.onDrop}>
                      <button onClick={() => triggerUpload(r.id, 'raw', 'select')} disabled={uploadingId === r.id || deletingUploadKey === `${r.id}-raw-select`} className={`relative overflow-hidden flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-sky-600 text-white text-xs font-bold rounded-md hover:bg-sky-500 transition disabled:opacity-60 ${rawSelectDrag.isDragOver ? 'ring-2 ring-sky-300' : ''}`}>
                        {uploadFill(uploadingId === r.id && uploadMode === 'select')}
                        <span className="relative z-10 flex items-center gap-1.5">
                          {uploadingId === r.id && uploadMode === 'select' ? <LoaderCircle size={13} className="animate-spin" /> : <Upload size={13} />}
                          파일 업로드(셀렉)
                        </span>
                      </button>
                      <span className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-neutral-500">
                        셀렉 {photoCounts[r.id]?.select ?? 0}개
                        {(photoCounts[r.id]?.select ?? 0) > 0 && (
                          <button onClick={() => deleteUploadedFiles(r.id, 'raw', 'select')} disabled={deletingUploadKey === `${r.id}-raw-select` || uploadingId === r.id} aria-label="셀렉 업로드 파일 삭제" className="text-slate-400 hover:text-red-500 transition disabled:opacity-50">
                            {deletingUploadKey === `${r.id}-raw-select` ? <LoaderCircle size={11} className="animate-spin" /> : <Trash2 size={11} />}
                          </button>
                        )}
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-1" onDragEnter={rawFolderDrag.onDragEnter} onDragOver={rawFolderDrag.onDragOver} onDragLeave={rawFolderDrag.onDragLeave} onDrop={rawFolderDrag.onDrop}>
                      <button onClick={() => triggerUpload(r.id, 'raw', 'folder')} disabled={uploadingId === r.id || deletingUploadKey === `${r.id}-raw-folder`} className={`relative overflow-hidden flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-amber-600 text-white text-xs font-bold rounded-md hover:bg-amber-500 transition disabled:opacity-60 ${rawFolderDrag.isDragOver ? 'ring-2 ring-amber-300' : ''}`}>
                        {uploadFill(uploadingId === r.id && uploadMode === 'folder')}
                        <span className="relative z-10 flex items-center gap-1.5">
                          {uploadingId === r.id && uploadMode === 'folder' ? <LoaderCircle size={13} className="animate-spin" /> : <Upload size={13} />}
                          파일 업로드(전체)
                        </span>
                      </button>
                      <span className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-neutral-500">
                        전체 {photoCounts[r.id]?.folder ?? 0}개
                        {(photoCounts[r.id]?.folder ?? 0) > 0 && (
                          <button onClick={() => deleteUploadedFiles(r.id, 'raw', 'folder')} disabled={deletingUploadKey === `${r.id}-raw-folder` || uploadingId === r.id} aria-label="전체 업로드 파일 삭제" className="text-slate-400 hover:text-red-500 transition disabled:opacity-50">
                            {deletingUploadKey === `${r.id}-raw-folder` ? <LoaderCircle size={11} className="animate-spin" /> : <Trash2 size={11} />}
                          </button>
                        )}
                      </span>
                    </div>
                    {/* 셀렉(select)을 하나도 안 올리면 완료를 못 누르게 막음(단체/증명 공통) —
                        전체(folder) 업로드는 나중에 올려도 되므로 게이팅하지 않음. */}
                    <button
                      onClick={() => completeStageWithConfirm(r.id, 'photo', '촬영')}
                      disabled={(photoCounts[r.id]?.select ?? 0) === 0}
                      className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 w-full bg-emerald-500 text-white text-xs font-bold rounded-md hover:bg-emerald-400 transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Check size={13} /> 촬영 완료
                    </button>
                  </>
                ) : stage.key === 'retouch' ? (
                  r.retouch_started_by !== staffName ? (
                    // 아직 아무도 시작 안 한 건 — 중복 작업 방지를 위해 보정 시작 전에는 다른
                    // 버튼(다운로드/업로드/완료)을 안 보이게 함. 다른 사람이 이미 시작한 건은
                    // 이 분기에 오지 않고 pendingList에서 작게 보이는 행으로 따로 그려짐.
                    <button onClick={() => startRetouchWithConfirm(r)} className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-slate-600 dark:bg-neutral-600 text-white text-xs font-bold rounded-md hover:bg-slate-500 dark:hover:bg-neutral-500 transition">
                      <WandSparkles size={13} /> 보정 시작
                    </button>
                  ) : (
                    <>
                      {/* 본인이 시작한 건이라 한 번 더 누르면 해제(보정 시작 전 상태로 되돌림) —
                          다른 담당자 화면에는 이 버튼이 안 보이고(위 분기로 빠짐) 작게 보정 중
                          표시만 뜸(실시간 구독이라 바로 반영됨). */}
                      <button onClick={() => stopRetouch(r.id)} className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full rounded-md bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-500/20 transition">
                        <WandSparkles size={13} /> 보정 중 ({formatTime(r.retouch_started_at)}~)
                      </button>
                      {/* 다운로드는 "업로드"(sky/amber)와 구분되도록, 앱 전체에서 다운로드
                          모달에 쓰는 것과 같은 연한 에메랄드 스타일로 맞춤(linkField와 동일한 톤). */}
                      <button onClick={() => openDownloadModal(r, 'raw', 'select', '원본 다운로드(셀렉)')} className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition">
                        <Download size={13} /> 원본 다운로드(셀렉)
                      </button>
                      <div className="flex flex-col items-center gap-1" onDragEnter={psdSelectDrag.onDragEnter} onDragOver={psdSelectDrag.onDragOver} onDragLeave={psdSelectDrag.onDragLeave} onDrop={psdSelectDrag.onDrop}>
                        <button onClick={() => triggerUpload(r.id, 'psd', 'select')} disabled={uploadingId === r.id || deletingUploadKey === `${r.id}-psd-select`} className={`relative overflow-hidden flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-sky-600 text-white text-xs font-bold rounded-md hover:bg-sky-500 transition disabled:opacity-60 ${psdSelectDrag.isDragOver ? 'ring-2 ring-sky-300' : ''}`}>
                          {uploadFill(uploadingId === r.id && uploadKind === 'psd')}
                          <span className="relative z-10 flex items-center gap-1.5">
                            {uploadingId === r.id && uploadKind === 'psd' ? <LoaderCircle size={13} className="animate-spin" /> : <Upload size={13} />}
                            <span>파일 업로드<br />(보정PSD)</span>
                          </span>
                        </button>
                        <span className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-neutral-500">
                          보정PSD {photoCounts[r.id]?.psd ?? 0}개
                          {(photoCounts[r.id]?.psd ?? 0) > 0 && (
                            <button onClick={() => deleteUploadedFiles(r.id, 'psd', 'select')} disabled={deletingUploadKey === `${r.id}-psd-select` || uploadingId === r.id} aria-label="보정PSD 업로드 파일 삭제" className="text-slate-400 hover:text-red-500 transition disabled:opacity-50">
                              {deletingUploadKey === `${r.id}-psd-select` ? <LoaderCircle size={11} className="animate-spin" /> : <Trash2 size={11} />}
                            </button>
                          )}
                        </span>
                      </div>
                      {/* 인화PSD 업로드는 없애고 그 자리에 최종JPG 업로드를 넣음 — 최종JPG도
                          이제 인화가 아니라 보정 담당자가 함(인화 담당자는 받아서 인화만 함).
                          인화 구분(4x6/A4/여권신분증)별로 올려야 하는 건 그대로라 같은 선택
                          모달(categoryPickerTarget)을 그대로 씀. */}
                      <div className="flex flex-col items-center gap-1">
                        <button onClick={() => setCategoryPickerTarget({ id: r.id, kind: 'final' })} disabled={uploadingId === r.id || isDeletingCategoryFor(r.id, 'final')} className="relative overflow-hidden flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-violet-600 text-white text-xs font-bold rounded-md hover:bg-violet-500 transition disabled:opacity-60">
                          {uploadFill(uploadingId === r.id && uploadKind === 'final')}
                          <span className="relative z-10 flex items-center gap-1.5">
                            {uploadingId === r.id && uploadKind === 'final' ? <LoaderCircle size={13} className="animate-spin" /> : <Upload size={13} />}
                            <span>파일 업로드<br />(최종JPG)</span>
                          </span>
                        </button>
                        <span className="text-[11px] text-slate-400 dark:text-neutral-500">
                          {completedCategoryCount(r.id, 'final')}/{requiredPrintCategories(r.id).length} 완료
                        </span>
                      </div>
                      {/* 보정 완료는 인화 구분(4x6/A4/여권신분증)마다 최종JPG가 하나 이상씩 다
                          올라와야만 누를 수 있게 막음 — 인화 담당자가 넘겨받았을 때 구분이
                          비어있는 걸 방지. */}
                      <button
                        onClick={() => completeStageWithConfirm(r.id, 'retouch', '보정')}
                        disabled={!categoriesComplete(r.id, 'final')}
                        className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 w-full bg-emerald-500 text-white text-xs font-bold rounded-md hover:bg-emerald-400 transition disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Check size={13} /> 보정 완료
                      </button>
                    </>
                  )
                ) : stage.key === 'print' ? (
                  <>
                    {/* 최종JPG/보정PSD는 둘 다 보정 단계에서 이미 올라간 파일 — 인화 담당자는
                        그걸 받아서 실제로 인화만 하면 됨(여러 장이면 nas-download가 zip으로
                        묶어서 내려줌). 보정PSD는 크롭 등 문제가 있을 때만 가끔 받는 보조
                        자료라 최종JPG보다 덜 눈에 띄는 회색 톤으로 두고, 순서도 앞에 둠(평소엔
                        건너뛰고 바로 최종JPG만 받으면 되도록). */}
                    <button onClick={() => openDownloadModal(r, 'psd', 'select', '보정PSD 다운로드')} className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full rounded-md bg-slate-100 dark:bg-neutral-700/50 text-slate-500 dark:text-neutral-400 text-xs font-bold hover:bg-slate-200 dark:hover:bg-neutral-700 transition">
                      <Download size={13} /> 보정PSD 다운로드
                    </button>
                    <button onClick={() => openDownloadModal(r, 'final', 'select', '최종JPG 다운로드')} className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition">
                      <Download size={13} /> 최종JPG 다운로드
                    </button>
                    <button
                      onClick={() => completeStageWithConfirm(r.id, stage.key, stage.label)}
                      className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 w-full bg-emerald-500 text-white text-xs font-bold rounded-md hover:bg-emerald-400 transition"
                    >
                      <Check size={13} /> {stage.label} 완료
                    </button>
                  </>
                ) : stage.key === 'pickup' ? (
                  <button onClick={() => completeStageWithConfirm(r.id, 'pickup', '인수')} className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-emerald-500 text-white text-xs font-bold rounded-md hover:bg-emerald-400 transition">
                    <PackageCheck size={13} /> 인수 완료
                  </button>
                ) : (
                  <button onClick={() => completeStageWithConfirm(r.id, stage.key, stage.label)} className="flex items-center justify-center gap-1.5 px-3 py-1.5 w-full bg-emerald-500 text-white text-xs font-bold rounded-md hover:bg-emerald-400 transition">
                    <Check size={13} /> {stage.label} 완료
                  </button>
                )}
              </>
              );
            };

            // 다른 담당자가 이미 보정 중인 건은 본인이 누를 수 있는 버튼이 없으니, 전체 카드
            // 대신 누가 보정 중인지만 작게 보여주는 행으로 그림(목록에서 덜 눈에 띄게).
            const retouchOthersRow = (r: Reservation) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 dark:border-neutral-700/60 bg-slate-50 dark:bg-neutral-900/40 px-3.5 py-2 opacity-80">
                <div className="flex items-center gap-2 min-w-0">
                  {r.shoot_types.map(t => <span key={t} className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${shootTypeButtonClass(t)}`}>{t}</span>)}
                  <span className="font-bold text-sm truncate">{r.representative_name}</span>
                  {r.phone && <span className="text-xs text-slate-400 dark:text-neutral-500 tabular-nums shrink-0">{formatPhoneNumber(r.phone)}</span>}
                </div>
                <span className="flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                  <WandSparkles size={12} /> {r.retouch_started_by}님 보정 중 ({formatTime(r.retouch_started_at)}~)
                </span>
              </div>
            );

            const pendingList = (items: Reservation[], emptyMessage = '대기 중인 항목이 없습니다.') => (
              <div className="flex flex-col gap-2.5 @container">
                {items.length === 0 ? (
                  <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-8">{emptyMessage}</p>
                ) : items.map(r => (
                  stage.key === 'retouch' && r.retouch_started_by && r.retouch_started_by !== staffName
                    ? retouchOthersRow(r)
                    : renderRow(r, pendingChildren(r), stage.key === 'retouch' && r.retouch_started_by === staffName
                        ? { ringClass: 'ring-2 ring-amber-300 dark:ring-amber-500/50' }
                        : undefined)
                ))}
              </div>
            );

            // 보정 탭은 "이미 시작된 건"과 "아직 안 시작한 건"이 의미가 완전히 달라서(하나는
            // 진행 중, 하나는 진짜 대기), 같이 "대기 중"으로 뭉뚱그리지 않고 구역을 나눠서 보여줌.
            const retouchInProgress = stage.key === 'retouch' ? pending.filter(r => r.retouch_started_by) : [];
            const retouchNotStarted = stage.key === 'retouch' ? pending.filter(r => !r.retouch_started_by) : pending;

            return (
              <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between gap-3 min-h-9 flex-wrap">
                  <h2 className="text-sm font-bold text-slate-500 dark:text-neutral-400">
                    {stage.key === 'retouch' ? `보정 중 (${retouchInProgress.length}) · 대기 중 (${retouchNotStarted.length})` : `대기 중 (${pending.length})`}
                  </h2>
                  <div className="relative w-full max-w-[220px]">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
                    <input
                      value={stageSearch}
                      onChange={e => setStageSearch(e.target.value)}
                      placeholder="대표자명 또는 전화번호 검색"
                      className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-neutral-100 outline-none focus:border-emerald-400 transition"
                    />
                  </div>
                </div>
                {stage.key === 'retouch' ? (
                  <div className="flex flex-col gap-6">
                    <div className="flex flex-col gap-2.5">
                      <h3 className="text-xs font-bold text-amber-600 dark:text-amber-400">보정 중 ({retouchInProgress.length})</h3>
                      {pendingList(retouchInProgress, '보정 중인 건이 없습니다.')}
                    </div>
                    <div className="flex flex-col gap-2.5">
                      <h3 className="text-xs font-bold text-slate-400 dark:text-neutral-500">대기 중 ({retouchNotStarted.length})</h3>
                      {pendingList(retouchNotStarted, '대기 중인 건이 없습니다.')}
                    </div>
                  </div>
                ) : pendingList(pending)}
              </div>
            );
          })()
        )}
      </main>

      {activeSearch.trim() !== '' && (
        <div className="fixed inset-0 z-[100] bg-black/60 flex items-start sm:items-center justify-center p-4">
          <div onClick={e => e.stopPropagation()} className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4 mt-10 sm:mt-0">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">검색 결과 ({searchResults.length})</h3>
              <button type="button" onClick={closeSearch} className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition"><X size={18} /></button>
            </div>
            {searchResults.length === 0 ? (
              <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-10">검색 결과가 없습니다.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {searchPaged.map(r => resultCard(r, () => { closeSearch(); openEditForm(r); }, () => deleteReservation(r.id)))}
                {paginationControls(searchPage, searchTotalPages, setSearchPage)}
              </div>
            )}
          </div>
        </div>
      )}

      {statsModalOpen && (
        <div className="fixed inset-0 z-[100] bg-black/60 flex items-start sm:items-center justify-center p-4">
          <div onClick={e => e.stopPropagation()} className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4 mt-10 sm:mt-0">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">날짜별 통계</h3>
              <button type="button" onClick={() => setStatsModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition"><X size={18} /></button>
            </div>
            <input type="date" value={statsDate} onChange={e => setStatsDate(e.target.value)} style={{ colorScheme: theme }} className={inputClass} />

            {/* 최근 14일 예약 추이 — 막대를 누르면 그 날짜 통계로 바로 이동. */}
            <div className="flex flex-col gap-2">
              <p className={sectionLabelClass}>예약 있었던 날 추이(최근 {TREND_DAYS}일)</p>
              <div className="flex items-end gap-1 h-20 px-1">
                {trendData.map(d => {
                  const selected = d.date === statsDate;
                  const heightPct = Math.max((d.count / trendMax) * 100, d.count > 0 ? 8 : 3);
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setStatsDate(d.date)}
                      className="flex-1 min-w-0 flex flex-col items-center gap-1 group"
                      aria-label={`${d.date} 예약 ${d.count}건`}
                    >
                      <span className={`text-[9px] font-bold tabular-nums ${selected ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-neutral-500'}`}>{d.count || ''}</span>
                      {/* 막대 높이(%)는 고정 높이를 가진 부모를 기준으로 계산되는데, 바로 위
                          button은 내용에 맞춰 늘어나는 높이라 기준이 없어 막대가 늘 0으로
                          보이던 문제가 있었음 — 고정 높이 래퍼를 끼워서 그 안에서 퍼센트가
                          제대로 계산되게 함. */}
                      <div className="w-full h-12 flex items-end">
                        <span
                          style={{ height: `${heightPct}%` }}
                          className={`w-full rounded-t transition ${selected ? 'bg-sky-500' : 'bg-sky-200 dark:bg-sky-500/25 group-hover:bg-sky-300 dark:group-hover:bg-sky-500/40'}`}
                        />
                      </div>
                      <span className={`text-[9px] tabular-nums ${selected ? 'text-sky-600 dark:text-sky-400 font-bold' : 'text-slate-400 dark:text-neutral-500'}`}>{d.date.slice(5).replace('-', '/')}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {dateStats && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2.5 p-3 rounded-lg bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20">
                  <div className="w-8 h-8 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                    <CalendarDays size={15} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-sky-700 dark:text-sky-400">전체 예약건수</span>
                    <span className="text-lg font-extrabold text-sky-700 dark:text-sky-300">{dateStats.total}</span>
                  </div>
                </div>
                {[
                  { label: '단체', data: dateStats.group },
                  { label: '증명', data: dateStats.id },
                ].map(group => (
                  <div key={group.label} className={`p-3 rounded-lg border border-slate-200 dark:border-neutral-700 flex flex-col gap-3 ${cardAccentClass({ shoot_types: [group.label] }, 'bg-slate-50 dark:bg-neutral-900')}`}>
                    <div className="flex items-center justify-between">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${shootTypeButtonClass(group.label)}`}>{group.label}</span>
                      <span className="text-xs text-slate-400 dark:text-neutral-500">예약 {group.data.count}건</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">인화</span>
                        {Object.entries(group.data.printCounts).filter(([, v]) => v > 0).length === 0 ? (
                          <span className="text-xs text-slate-400 dark:text-neutral-500">없음</span>
                        ) : Object.entries(group.data.printCounts).filter(([, v]) => v > 0).map(([k, v]) => (
                          <div key={k} className="flex items-center gap-1.5 text-xs">
                            <span className="text-slate-600 dark:text-neutral-300">{countLabel(k)}</span>
                            <span className="font-bold tabular-nums text-indigo-600 dark:text-indigo-400">{v}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">액자</span>
                        {Object.entries(group.data.frameCounts).filter(([, v]) => v > 0).length === 0 ? (
                          <span className="text-xs text-slate-400 dark:text-neutral-500">없음</span>
                        ) : Object.entries(group.data.frameCounts).filter(([, v]) => v > 0).map(([k, v]) => (
                          <div key={k} className="flex items-center gap-1.5 text-xs">
                            <span className="text-slate-600 dark:text-neutral-300">{countLabel(k)}</span>
                            <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {historyModalOpen && (
        <div className="fixed inset-0 z-[100] bg-black/60 flex items-start sm:items-center justify-center p-4">
          <div onClick={e => e.stopPropagation()} className="w-full max-w-lg max-h-[85vh] overflow-y-auto overflow-x-hidden bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4 mt-10 sm:mt-0">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">예약 내역 조회 ({historyResults.length})</h3>
              <button type="button" onClick={() => setHistoryModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition"><X size={18} /></button>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="date"
                value={historyDate}
                onChange={e => setHistoryDate(e.target.value)}
                style={{ colorScheme: theme }}
                className="shrink-0 bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md p-2.5 text-sm text-slate-900 dark:text-neutral-100 outline-none focus:border-emerald-400 transition"
              />
              <div className="relative flex-1 min-w-[140px]">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
                <input
                  value={historySearch}
                  onChange={e => setHistorySearch(e.target.value)}
                  placeholder="대표자명 또는 전화번호 검색"
                  className="w-full bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 rounded-md pl-8 pr-2.5 py-2.5 text-sm text-slate-900 dark:text-neutral-100 outline-none focus:border-emerald-400 transition"
                />
              </div>
            </div>
            {historyResults.length === 0 ? (
              <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-10">해당 날짜의 예약 내역이 없습니다.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {historyPaged.map(r => resultCard(r, () => { setHistoryModalOpen(false); openEditForm(r); }, () => deleteReservation(r.id)))}
                {paginationControls(historyPage, historyTotalPages, setHistoryPage)}
              </div>
            )}
          </div>
        </div>
      )}

      {photoViewerId !== null && (() => {
        const viewerReservation = reservations.find(r => r.id === photoViewerId);
        if (!viewerReservation) return null;
        return (
          <div className="fixed inset-0 z-[105] bg-black/60 flex items-center justify-center p-4">
            <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">{viewerReservation.representative_name} 사진 확인{photoViewerFiles ? ` (${photoViewerFiles.length})` : ''}</h3>
                <button type="button" onClick={closePhotoViewer} className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition"><X size={18} /></button>
              </div>
              {photoViewerLoading ? (
                <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-10">불러오는 중...</p>
              ) : photoViewerError ? (
                <p className="text-center text-sm text-red-500 py-10">{photoViewerError}</p>
              ) : !photoViewerFiles || photoViewerFiles.length === 0 ? (
                <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-10">아직 올라온 최종JPG가 없습니다.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {photoViewerFiles.map(file => (
                    <a key={file} href={photoImgHref(viewerReservation, file)} target="_blank" rel="noopener noreferrer" className="block rounded-md overflow-hidden border border-slate-200 dark:border-neutral-700">
                      {/* eslint-disable-next-line @next/next/no-img-element -- NAS에서 바로 스트리밍해오는 동적 이미지라 next/image 최적화 대상이 아님(로고와 동일한 이유). */}
                      <img src={photoImgHref(viewerReservation, file)} alt={file} className="w-full aspect-square object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {downloadModal !== null && (() => {
        const dlReservation = reservations.find(r => r.id === downloadModal.id);
        if (!dlReservation) return null;
        return (
          <div className="fixed inset-0 z-[105] bg-black/60 flex items-center justify-center p-4">
            <div className="w-full max-w-sm max-h-[85vh] overflow-y-auto bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">{dlReservation.representative_name} {downloadModal.label}{downloadFiles ? ` (${downloadFiles.length})` : ''}</h3>
                <button type="button" onClick={closeDownloadModal} className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition"><X size={18} /></button>
              </div>
              {/* 인화PSD/최종JPG는 인화 구분별 업로드/삭제 모달(categoryPickerTarget)이 이미
                  있어서, 여기서 새로 안 만들고 그걸 그대로 열어줌 — 닫으면(아래 useEffect)
                  이 다운로드 목록도 같이 새로고침됨. 인화 섹션에서 최종JPG를 받다가 잘못된
                  파일을 보면 바로 여기서 지우고 다시 올릴 수 있음. */}
              {(downloadModal.kind === 'print' || downloadModal.kind === 'final') && (
                <button
                  type="button"
                  onClick={() => setCategoryPickerTarget({ id: downloadModal.id, kind: downloadModal.kind as 'print' | 'final' })}
                  className="-mt-2 flex items-center justify-center gap-1.5 px-3 py-1.5 w-full rounded-md border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 text-xs font-bold hover:border-slate-300 dark:hover:border-neutral-600 transition"
                >
                  <Upload size={13} /> 파일 삭제/재업로드
                </button>
              )}
              {downloadLoading ? (
                <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-10">불러오는 중...</p>
              ) : downloadError ? (
                <p className="text-center text-sm text-red-500 py-10">{downloadError}</p>
              ) : !downloadFiles || downloadFiles.length === 0 ? (
                <p className="text-center text-sm text-slate-400 dark:text-neutral-600 py-10">다운로드할 파일이 없습니다.</p>
              ) : (
                <>
                  <a href={downloadAllHref(dlReservation, downloadModal.kind, downloadModal.mode)} className="flex items-center justify-center gap-1.5 px-3 py-2 w-full bg-emerald-500 text-white text-xs font-bold rounded-md hover:bg-emerald-400 transition">
                    <Download size={13} /> 전체 다운로드({downloadFiles.length}개{downloadFiles.length > 1 ? ', zip' : ''})
                  </a>
                  <div className="flex flex-col gap-1.5">
                    {downloadFiles.map(file => (
                      <a key={file} href={downloadFileHref(dlReservation, downloadModal.kind, downloadModal.mode, file)} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 dark:border-neutral-700 text-xs hover:border-emerald-300 dark:hover:border-emerald-400/60 transition">
                        <span className="truncate">{file}</span>
                        <Download size={13} className="text-slate-400 shrink-0" />
                      </a>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {detailId !== null && (() => {
        const detailReservation = reservations.find(r => r.id === detailId);
        if (!detailReservation) return null;
        const revertStage = lastCompletedStage(detailReservation);
        return (
          <div className="fixed inset-0 z-[105] bg-black/60 flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">{detailReservation.representative_name} 진행 현황</h3>
                <div className="flex items-center gap-2.5">
                  <button type="button" onClick={() => { setDetailId(null); openEditForm(detailReservation, true); }} aria-label="예약 수정" className="text-slate-400 hover:text-emerald-500 transition"><Pencil size={16} /></button>
                  <button type="button" onClick={() => setDetailId(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition"><X size={18} /></button>
                </div>
              </div>
              {/* 검색 결과 목록 같은 좁은 자리에서는 작은 배지로 충분하지만, 이 모달은 한 건만
                  크게 보여주는 자리라 세로 목록 + 구분선으로 한눈에 읽히게 함. */}
              <div className="flex flex-col rounded-lg border border-slate-200 dark:border-neutral-700 divide-y divide-slate-100 dark:divide-neutral-700 overflow-hidden">
                {STAGE_PROGRESS.map(stage => {
                  const at = detailReservation[stage.atField];
                  const by = detailReservation[stage.byField];
                  return (
                    <div key={stage.label} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <span className={`text-sm font-bold ${at ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-neutral-500'}`}>{stage.label}</span>
                      {at ? (
                        <span className="text-sm text-slate-600 dark:text-neutral-300">{formatDateTimeWithYear(at)} · {by}</span>
                      ) : (
                        <span className="text-sm text-slate-400 dark:text-neutral-500">대기</span>
                      )}
                    </div>
                  );
                })}
              </div>
              {revertStage && (
                <button type="button" onClick={() => revertLastStage(detailReservation)} className="flex items-center justify-center gap-1.5 px-3 py-2 w-full bg-red-500 text-white text-xs font-bold rounded-md hover:bg-red-400 transition">
                  <RotateCcw size={13} /> {revertStage.label} 완료 취소(이전 단계로 보내기)
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* 파일 업로드 중에는 화면 전체를 덮는 오버레이로 진행률을 크게 보여줌 — 버튼 안의
          작은 진행률 채우기만으로는 업로드 중인지 눈에 잘 안 띈다는 피드백으로 추가함.
          다른 모달보다도 위(z-150)에 떠서, 업로드 중엔 다른 조작을 못 하게 막음. */}
      {uploadingId !== null && (() => {
        // 예상 남은 시간은 "전체 경과시간 ÷ 전체 진행률"로 계산하면 안 됨 — Blob 전송과
        // NAS 중계는 속도가 완전히 다른데, 단계가 바뀌는 순간 진행률이 50%로 점프하면서
        // (경과시간 ÷ 50%)가 그대로 "남은 시간"이 되어버려 그 뒤로도 경과시간을 거의
        // 그대로 따라가는 것처럼 보였음. 그래서 현재 단계가 시작된 시각과 그 단계 안에서의
        // 진행률만으로 계산함(단계가 바뀌면 둘 다 리셋되므로 앞 단계 속도에 안 끌려감).
        const phaseProgressFraction = uploadPhase === 'blob' ? uploadProgress / 50
          : uploadPhase === 'nas' ? (uploadProgress - 50) / 50
            : 0;
        const phaseElapsedSec = uploadPhaseStartedAtRef.current !== null
          ? (Date.now() - uploadPhaseStartedAtRef.current) / 1000
          : uploadElapsedSec;
        // 단계가 막 시작했을 땐(그 단계 안에서 진행률이 거의 없을 때) 추정치가 터무니없이
        // 크게 나올 수 있어서, 어느 정도 진행된 뒤부터만 보여줌.
        const remainingSec = phaseProgressFraction >= 0.05
          ? Math.max(0, Math.round((phaseElapsedSec * (1 - phaseProgressFraction)) / phaseProgressFraction))
          : null;
        return (
          <div className="fixed inset-0 z-[150] bg-black/60 flex items-center justify-center p-4">
            <div className="w-full max-w-xs bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-6 flex flex-col items-center gap-3">
              <LoaderCircle size={28} className="animate-spin text-emerald-500" />
              <p className="text-sm font-bold text-slate-700 dark:text-neutral-200">파일 업로드 중입니다</p>
              {uploadStageLabel && (
                <p className="-mt-2 text-[11px] text-slate-400 dark:text-neutral-500">
                  {uploadStageLabel}
                  {uploadFileTotal > 0 && ` · ${uploadFileDone}/${uploadFileTotal}개`}
                </p>
              )}
              {/* 여러 명이 동시에 올릴 때 NAS 중계 자리를 기다리는 중이면, 전체 대기 인원과
                  내 차례까지 예상 시간을 따로 보여줌 — 진행률 바가 안 움직여서 멈춘 것처럼
                  보이는 걸 방지. */}
              {queueInfo && (
                <p className="-mt-2 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                  <Clock size={11} /> 대기열 {queueInfo.totalWaiting}명 대기 중 · 내 차례까지 약 {formatDuration(Math.round(queueInfo.etaMs / 1000))}
                </p>
              )}
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-neutral-700 overflow-hidden">
                <div className="h-full bg-emerald-500 transition-[width] duration-200 ease-out" style={{ width: `${uploadProgress}%` }} />
              </div>
              <span className="text-xs font-bold tabular-nums text-slate-500 dark:text-neutral-400">{uploadProgress}%</span>
              <div className="flex items-center gap-3 text-[11px] text-slate-400 dark:text-neutral-500 tabular-nums">
                <span>경과 {formatDuration(uploadElapsedSec)}</span>
                {remainingSec !== null && <span>약 {formatDuration(remainingSec)} 남음</span>}
              </div>
            </div>
          </div>
        );
      })()}

      {confirmState && (
        <div className="fixed inset-0 z-[110] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4">
            <p className="text-sm text-slate-700 dark:text-neutral-200 whitespace-pre-line">{confirmState.message}</p>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setConfirmState(null)} className="px-3.5 py-1.5 rounded-md border border-slate-300 dark:border-neutral-600 text-xs font-bold text-slate-600 dark:text-neutral-300 hover:border-slate-400 dark:hover:border-neutral-500 transition">취소</button>
              <button type="button" onClick={() => { confirmState.onConfirm(); setConfirmState(null); }} className={`px-3.5 py-1.5 rounded-md text-white text-xs font-bold transition ${confirmState.danger ? 'bg-red-500 hover:bg-red-400' : 'bg-emerald-500 hover:bg-emerald-400'}`}>{confirmState.confirmLabel}</button>
            </div>
          </div>
        </div>
      )}

      {/* 인화PSD/최종JPG는 올리기 전에 어느 인화 구분(4x6/A4/여권/신분증)인지 먼저 골라야,
          파일명에 그 구분을 섞어 넣어 나중에 파일명만 보고도 구분할 수 있음(destFilenameFor
          참고). 한 번에 한 구분씩만 올리는 게 아니라 이어서 여러 구분을 올릴 수 있어야 해서,
          구분 버튼을 눌러도 모달이 안 닫히고 "닫기"를 눌러야만 닫힘(인화 구분 선택 창 자체가
          업로드 진행 현황 패널 역할도 함). */}
      {categoryPickerTarget && (
        <div className="fixed inset-0 z-[108] bg-black/60 flex items-center justify-center p-4" onClick={() => setCategoryPickerTarget(null)}>
          <div onClick={e => e.stopPropagation()} className="w-full max-w-sm bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-6 flex flex-col gap-4">
            <h3 className="font-bold text-sm">인화 구분 선택</h3>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
              업로드할 {categoryPickerTarget.kind === 'print' ? '인화PSD' : '최종JPG'}의 인화 구분을 선택해주세요.
              <br />
              구분을 이어서 여러 번 올릴 수 있습니다.
            </p>
            <div className="flex flex-col gap-2">
              {requiredPrintCategories(categoryPickerTarget.id).map(opt => {
                const { id, kind } = categoryPickerTarget;
                const sanitized = sanitizeForFilename(opt);
                const count = categoryCounts(id, kind)[sanitized] ?? 0;
                const done = count > 0;
                const isUploadingThis = uploadingId === id && uploadKind === kind && uploadCategory === opt;
                const deleteKey = `${id}-${kind}-select-${sanitized}`;
                const categoryDrag = uploadDragHandlers(id, kind, 'select', opt);
                return (
                  <div
                    key={opt}
                    onDragEnter={categoryDrag.onDragEnter}
                    onDragOver={categoryDrag.onDragOver}
                    onDragLeave={categoryDrag.onDragLeave}
                    onDrop={categoryDrag.onDrop}
                    className={`relative overflow-hidden flex items-center gap-2 rounded-lg border px-4 py-3 transition ${
                      done
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40'
                        : 'bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-700'
                    } ${categoryDrag.isDragOver ? 'ring-2 ring-sky-300' : ''}`}
                  >
                    {uploadFill(isUploadingThis)}
                    <button
                      type="button"
                      onClick={() => triggerUpload(id, kind, 'select', opt)}
                      disabled={uploadingId === id || deletingUploadKey === deleteKey}
                      className={`relative z-10 flex-1 flex items-center gap-1.5 text-left text-sm font-bold disabled:opacity-60 ${done ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
                    >
                      {isUploadingThis ? <LoaderCircle size={14} className="animate-spin" /> : done ? <Check size={14} /> : <Upload size={14} />}
                      {countLabel(opt)}{done && ` · ${count}개`}
                    </button>
                    {done && (
                      <button
                        type="button"
                        onClick={() => deleteCategoryFiles(id, kind, opt)}
                        disabled={deletingUploadKey === deleteKey || uploadingId === id}
                        aria-label={`${countLabel(opt)} 파일 삭제`}
                        className="relative z-10 text-slate-400 hover:text-red-500 transition disabled:opacity-50"
                      >
                        {deletingUploadKey === deleteKey ? <LoaderCircle size={13} className="animate-spin" /> : <Trash2 size={13} />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={() => setCategoryPickerTarget(null)} className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition self-end">닫기</button>
          </div>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={submitForm} onClick={e => e.stopPropagation()} className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">{editingId !== null ? '예약 수정' : '새 예약 추가'}</h3>
              <button type="button" onClick={closeForm} className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-300 transition"><X size={18} /></button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="flex flex-col gap-4 md:pr-6">
                <div className="flex flex-col gap-2">
                  <label className="flex flex-col gap-1">
                    <span className={sectionLabelClass}>대표자 이름 *</span>
                    <input value={form.representative_name} onChange={e => setForm(f => ({ ...f, representative_name: e.target.value }))} required className={inputClass} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className={sectionLabelClass}>전화번호</span>
                    <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: formatPhoneNumber(e.target.value) }))} inputMode="numeric" className={inputClass} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className={sectionLabelClass}>전체 인원</span>
                    <input type="number" min="0" value={form.headcount} onChange={e => setForm(f => ({ ...f, headcount: e.target.value }))} className={inputClass} />
                  </label>
                </div>

                <div className="flex flex-col gap-2">
                  <p className={sectionLabelClass}>예약 시간</p>
                  <button
                    type="button"
                    onClick={() => {
                      const checked = !form.is_walk_in;
                      setForm(f => ({
                        ...f,
                        is_walk_in: checked,
                        reservation_datetime_input: checked ? toDatetimeLocalValue(new Date().toISOString()) : f.reservation_datetime_input,
                      }));
                    }}
                    className="flex items-center gap-2.5 w-fit disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span className={`relative inline-flex items-center h-6 w-11 shrink-0 rounded-full transition ${form.is_walk_in ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-neutral-600'}`}>
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${form.is_walk_in ? 'translate-x-6' : 'translate-x-1'}`} />
                    </span>
                    <span className="text-sm text-slate-700 dark:text-neutral-200">현장 방문(사전 예약 없음)</span>
                  </button>
                  <input
                    type="datetime-local"
                    step={300}
                    value={form.reservation_datetime_input}
                    disabled={form.is_walk_in}
                    onChange={e => setForm(f => ({ ...f, reservation_datetime_input: e.target.value }))}
                    className={`${inputClass} disabled:opacity-60 disabled:cursor-not-allowed ${reservationTimeConflict ? 'border-red-400 dark:border-red-500 focus:border-red-400' : ''}`}
                  />
                  {reservationTimeConflict && <p className="text-xs text-red-500">이미 해당 시간에 예약이 있습니다.</p>}
                  {/* 진행 현황 모달에서 열었을 때만 표시 — 바꾸는 건 막지 않되, 이미 올라간
                      NAS 파일들의 폴더 경로가 예약 일시 기준이라 바꾸면 기존 파일 위치와
                      어긋날 수 있다는 것만 알려줌. */}
                  {editScheduleLocked && <p className="text-xs text-amber-600 dark:text-amber-400">이미 진행 중인 예약이에요 — 일시를 바꾸면 이미 올라간 파일 위치와 어긋날 수 있어요.</p>}
                </div>

                <div className="flex flex-col gap-2">
                  <p className={sectionLabelClass}>촬영 구분</p>
                  <div className="flex gap-2">
                    {SHOOT_TYPE_OPTIONS.map(opt => {
                      const selected = form.shoot_types[0] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => selectShootType(opt)}
                          className={`flex-1 py-2 rounded-lg text-sm font-bold border transition ${
                            selected
                              ? `${shootTypeButtonClass(opt)} border-transparent`
                              : 'bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 text-slate-400 dark:text-neutral-500 hover:border-slate-300 dark:hover:border-neutral-600'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4 md:pl-6 md:border-l md:border-slate-200 dark:md:border-neutral-700">
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <p className={sectionLabelClass}>인화 구분(수량)</p>
                    <div className="flex flex-col gap-1.5">
                      {PRINT_TYPE_OPTIONS.map(opt => (
                        <div key={opt} className="flex items-center gap-2">
                          <span className="text-xs text-slate-500 dark:text-neutral-400 w-20 shrink-0">{countLabel(opt)}</span>
                          <input type="number" min="0" value={form.print_counts[opt]} onChange={e => setCountValue('print_counts', opt, e.target.value)} className={inputClass} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <p className={sectionLabelClass}>액자 구분(수량)</p>
                    <div className="flex flex-col gap-1.5">
                      {FRAME_TYPE_OPTIONS.map(opt => (
                        <div key={opt} className="flex items-center gap-2">
                          <span className="text-xs text-slate-500 dark:text-neutral-400 w-20 shrink-0">{countLabel(opt)}</span>
                          <input type="number" min="0" value={form.frame_counts[opt]} onChange={e => setCountValue('frame_counts', opt, e.target.value)} className={inputClass} />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className={sectionLabelClass}>비고</span>
                  <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={4} className={inputClass + " resize-none"} />
                </label>
              </div>
            </div>

            <button type="submit" disabled={!form.representative_name.trim()} className="py-2.5 bg-emerald-500 text-white text-sm font-bold rounded-md hover:bg-emerald-400 transition disabled:opacity-40">
              {editingId !== null ? '저장' : '추가'}
            </button>
          </form>
        </div>
      )}

    </div>
  );
}
