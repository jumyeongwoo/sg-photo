"use client";
import React, { Fragment, useEffect, useState } from 'react';
import {
  LogIn, Camera, WandSparkles, Printer, PackageCheck,
  Search, Check, Download, Images, LoaderCircle, Users, RefreshCw, TriangleAlert,
} from 'lucide-react';

// 방문자용 예약 조회 사이트 — 스태프용 /studio_shingu와 달리 로그인/비밀번호 없이 누구나
// 들어올 수 있음. 대표자명 + 전화번호가 둘 다 맞아야 조회되므로(이름만으로는 안 됨) 그
// 조합을 아는 본인만 자기 예약을 볼 수 있음. 담당자가 누구인지는 보여주지 않음.

const formatPhoneNumber = (value: string) => {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length < 4) return digits;
  if (digits.length < 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length < 11) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`;
};
const formatTime = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const formatDateTime = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${formatTime(iso)}`;
};
// 단계별 완료 시각은 날짜가 바뀐 뒤에도 보일 수 있어서, 월/일만으로는 헷갈릴 수 있음 —
// 연도까지 포함해서 보여줌.
const formatDateTimeWithYear = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${formatTime(iso)}`;
};
const countLabel = (key: string) => key.startsWith('4x6') ? `4×6${key.slice(3)}` : key;
// "4×6×10"처럼 구분(4×6)과 개수가 둘 다 ×로 이어지면 어디까지가 구분이고 어디부터가 개수인지
// 헷갈려서, 개수 쪽은 ×가 아니라 띄어쓰기+"개"로 분리함(4x6(월넛) 같은 액자 구분도 마찬가지).
const formatCounts = (counts: Record<string, number>) =>
  Object.entries(counts).filter(([, v]) => v > 0).map(([k, v]) => `${countLabel(k)} ${v}개`).join(', ');

type Stages = {
  checked_in_at: string | null;
  photo_done_at: string | null;
  retouch_done_at: string | null;
  print_done_at: string | null;
  pickup_done_at: string | null;
};
// 같은 이름+전화번호로 예약이 여러 건 걸렸을 때 고를 수 있게 보여주는 간단한 요약 —
// 전체 정보(LookupResult)와 달리 어느 건인지 구분할 정도의 최소 정보만 담음.
type Candidate = {
  id: number;
  shoot_types: string[];
  is_walk_in: boolean;
  reservation_datetime: string | null;
  created_at: string;
};
type LookupResult = {
  id: number;
  representative_name: string;
  phone: string;
  department: string | null;
  headcount: string | null;
  shoot_types: string[];
  is_walk_in: boolean;
  reservation_datetime: string | null;
  print_counts: Record<string, number>;
  frame_counts: Record<string, number>;
  stages: Stages;
  reservation_date: string;
  reservation_label: string;
};

const STAGE_DEFS: { key: keyof Stages; label: string; icon: typeof LogIn }[] = [
  { key: 'checked_in_at', label: '입장', icon: LogIn },
  { key: 'photo_done_at', label: '촬영', icon: Camera },
  { key: 'retouch_done_at', label: '보정', icon: WandSparkles },
  { key: 'print_done_at', label: '인화', icon: Printer },
  { key: 'pickup_done_at', label: '인수', icon: PackageCheck },
];

export default function ExpoPage() {
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [photoFiles, setPhotoFiles] = useState<string[] | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const submitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || !phoneInput.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/studio_shingu/public-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ representative_name: nameInput.trim(), phone: phoneInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '조회에 실패했습니다.');
      // 같은 이름+전화번호로 예약이 여러 건이면 바로 결과를 보여주는 대신 먼저 골라달라고 함.
      if (data.multiple) setCandidates(data.candidates);
      else setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '조회 중 네트워크 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // 후보 목록에서 하나를 고르면, 이번엔 그 id까지 같이 보내서 전체 정보를 받아옴(이름+전화번호
  // 조합은 여전히 다시 보내서 서버 쪽 조회 조건이 그대로 유지되게 함).
  const selectCandidate = async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/studio_shingu/public-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ representative_name: nameInput.trim(), phone: phoneInput, reservation_id: id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '조회에 실패했습니다.');
      setCandidates(null);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '조회 중 네트워크 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setResult(null);
    setCandidates(null);
    setError(null);
    setPhotoFiles(null);
    setPhotoError(null);
    setNameInput('');
    setPhoneInput('');
  };

  // 조회 화면을 보고 있는 동안 진행 상황이 바뀔 수 있어서, 처음부터 다시 검색하지 않고도
  // 같은 예약 건(id)을 그대로 다시 불러올 수 있게 함.
  const refreshResult = async () => {
    if (!result) return;
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch('/api/studio_shingu/public-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ representative_name: result.representative_name, phone: result.phone, reservation_id: result.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '새로고침에 실패했습니다.');
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '새로고침 중 오류가 발생했습니다.');
    } finally {
      setRefreshing(false);
    }
  };

  // 인화 단계까지 진행된 건만(= 인수 대기 이상) 사진이 올라와 있을 수 있으므로 그때만 조회.
  useEffect(() => {
    if (!result || !result.stages.print_done_at) return;
    let cancelled = false;
    setPhotoLoading(true);
    setPhotoError(null);
    const params = new URLSearchParams({
      representative_name: result.representative_name,
      phone: result.phone,
      reservation_date: result.reservation_date,
      reservation_label: result.reservation_label,
    });
    fetch(`/api/studio_shingu/nas-photos?${params.toString()}`)
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || '사진을 불러오지 못했습니다.');
        if (!cancelled) setPhotoFiles(data.files || []);
      })
      .catch(err => {
        if (!cancelled) setPhotoError(err instanceof Error ? err.message : '사진을 불러오는 중 오류가 발생했습니다.');
      })
      .finally(() => {
        if (!cancelled) setPhotoLoading(false);
      });
    return () => { cancelled = true; };
  }, [result]);

  // destFilenameFor(lib/studioShinguNas.ts)가 최종JPG 파일명에 끼워 넣는 인화 구분(예:
  // 최종_4x6_홍길동_20261007_143000_001.jpg)을 거꾸로 뽑아냄 — printCategoryFromFilename과
  // 같은 규칙(접두사 뒤 첫 구간이 날짜(8자리 숫자)면 구분 없이 올라간 옛 파일로 봄). 이
  // 페이지는 클라이언트 컴포넌트라 서버 전용 코드가 섞인 lib/studioShinguNas를 그대로
  // import하지 않고 이 규칙만 그대로 복사해서 씀.
  const FINAL_PREFIX = '최종_';
  const parseFinalCategory = (filename: string): string => {
    const rest = filename.startsWith(FINAL_PREFIX) ? filename.slice(FINAL_PREFIX.length) : filename;
    const firstSegment = rest.split('_')[0];
    return /^\d{8}$/.test(firstSegment) ? '' : firstSegment;
  };
  const categoryLabel = (c: string) => c === '여권신분증' ? '여권/신분증' : c ? countLabel(c) : '구분 없음';
  const photoCategoryGroups = (() => {
    const groups = new Map<string, string[]>();
    for (const file of photoFiles || []) {
      const category = parseFinalCategory(file);
      groups.set(category, [...(groups.get(category) || []), file]);
    }
    return Array.from(groups.entries()).map(([category, files]) => ({ category, files }));
  })();
  const downloadCategoryHref = (category: string) => {
    if (!result) return '';
    const params = new URLSearchParams({
      representative_name: result.representative_name,
      phone: result.phone,
      reservation_date: result.reservation_date,
      reservation_label: result.reservation_label,
      kind: 'final', mode: 'select',
    });
    // 빈 문자열(구분 없이 올라간 옛 파일)도 명시적으로 넘겨야 서버가 "필터 없음"이 아니라
    // "구분이 비어있는 파일만" 필터링함 — nas-download는 category 파라미터 자체가 없을 때만
    // 필터링을 건너뜀.
    params.set('category', category);
    return `/api/studio_shingu/nas-download?${params.toString()}`;
  };

  return (
    <div className="min-h-dvh bg-gradient-to-b from-emerald-50 via-white to-white font-sans text-slate-900">
      <div className="min-h-dvh flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          {/* NAS 점검 등 일시적인 서버 문제를 방문자에게 미리 안내하는 공지 배너 — 문제가
              해결되면 이 블록을 지우면 됨. */}
          <div className="flex items-start gap-2 mb-4 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed">
            <TriangleAlert size={15} className="shrink-0 mt-0.5" />
            <span>현재 서버 점검으로 인해 사진 다운로드 및 예약 조회가 원활하지 않을 수 있습니다. 잠시 후 다시 이용해주세요.</span>
          </div>
          <div className="flex flex-col items-center gap-2 mb-6">
            {/* eslint-disable-next-line @next/next/no-img-element -- 정적 로고, 내부 스태프 페이지와 동일하게 처리 */}
            <img src="/studio-shingu-logo.png" alt="스튜디오 신구" className="w-48 h-auto invert" />
          </div>

          {!result && !candidates ? (
            <form onSubmit={submitSearch} className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-500">대표자명</label>
                <input
                  autoFocus
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  placeholder="예약하신 대표자 이름"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 text-base text-slate-900 outline-none focus:border-emerald-400 focus:bg-white transition"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-500">전화번호</label>
                <input
                  value={phoneInput}
                  onChange={e => setPhoneInput(formatPhoneNumber(e.target.value))}
                  inputMode="numeric"
                  placeholder="010-0000-0000"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 text-base text-slate-900 outline-none focus:border-emerald-400 focus:bg-white transition"
                />
              </div>
              {error && <p className="text-sm text-red-500 text-center whitespace-pre-line">{error}</p>}
              <button
                type="submit"
                disabled={loading || !nameInput.trim() || !phoneInput.trim()}
                className="flex items-center justify-center gap-2 w-full py-3.5 bg-emerald-500 text-white font-bold rounded-xl hover:bg-emerald-400 transition disabled:opacity-50"
              >
                {loading ? <LoaderCircle size={18} className="animate-spin" /> : <Search size={18} />}
                내 예약 조회하기
              </button>
            </form>
          ) : candidates ? (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">일치하는 예약이 여러 건 있어요</h3>
                <button type="button" onClick={reset} className="text-xs font-bold text-slate-400 hover:text-slate-600 transition">처음으로</button>
              </div>
              <p className="text-xs text-slate-500 -mt-2">본인 예약을 골라주세요.</p>
              <div className="flex flex-col gap-2">
                {candidates.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={loading}
                    onClick={() => selectCandidate(c.id)}
                    className="flex items-center justify-between gap-2 px-4 py-3.5 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 transition text-left disabled:opacity-50"
                  >
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      {c.shoot_types.map(t => (
                        <span key={t} className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">{t}</span>
                      ))}
                      <span className="text-sm text-slate-600">
                        {c.is_walk_in ? `현장 접수 · ${formatDateTime(c.created_at)}` : formatDateTime(c.reservation_datetime)}
                      </span>
                    </div>
                    {loading ? <LoaderCircle size={15} className="animate-spin text-slate-400 shrink-0" /> : null}
                  </button>
                ))}
              </div>
              {error && <p className="text-sm text-red-500 text-center whitespace-pre-line">{error}</p>}
            </div>
          ) : result ? (
            <div className="flex flex-col gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 flex flex-col gap-6">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    {result.shoot_types.map(t => (
                      <span key={t} className="shrink-0 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">{t}</span>
                    ))}
                    <span className="font-bold text-lg truncate">{result.representative_name}님</span>
                  </div>
                  {/* 아이콘만 있는 버튼과 텍스트만 있는 버튼을 나란히 두면 높이/무게감이 안
                      맞아 보여서, 새로고침도 처음으로와 같은 text-xs font-bold 기준으로
                      아이콘+글자를 함께 둠. */}
                  <div className="flex items-center gap-3 shrink-0">
                    <button type="button" onClick={refreshResult} disabled={refreshing} className="flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-emerald-600 transition disabled:opacity-50">
                      <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                      새로고침
                    </button>
                    <button type="button" onClick={reset} className="text-xs font-bold text-slate-400 hover:text-slate-600 transition">처음으로</button>
                  </div>
                </div>
                <div className="flex items-center gap-2 -mt-4">
                  <p className="text-sm text-slate-500">
                    {result.is_walk_in
                      ? (result.stages.checked_in_at ? `현장 접수 · ${formatDateTime(result.stages.checked_in_at)}` : '현장 접수')
                      : formatDateTime(result.reservation_datetime)}
                  </p>
                  {result.headcount && (
                    <span className="flex items-center gap-1 text-xs font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                      <Users size={11} />{result.headcount}명
                    </span>
                  )}
                </div>
                {(formatCounts(result.print_counts) || formatCounts(result.frame_counts)) && (
                  <div className="flex flex-col gap-0.5 -mt-4 text-xs text-slate-500">
                    {formatCounts(result.print_counts) && <span><span className="font-bold">인화</span> {formatCounts(result.print_counts)}</span>}
                    {formatCounts(result.frame_counts) && <span><span className="font-bold">액자</span> {formatCounts(result.frame_counts)}</span>}
                  </div>
                )}

                {/* 단계 표시(택배 조회 같은 느낌) */}
                <div className="flex items-center">
                  {STAGE_DEFS.map((stage, i) => {
                    const done = !!result.stages[stage.key];
                    const prevDone = i === 0 || !!result.stages[STAGE_DEFS[i - 1].key];
                    const isCurrent = !done && prevDone;
                    const Icon = stage.icon;
                    return (
                      <Fragment key={stage.key}>
                        {i > 0 && <div className={`flex-1 h-0.5 ${prevDone ? 'bg-emerald-400' : 'bg-slate-200'}`} />}
                        <div className="flex flex-col items-center gap-1.5 shrink-0">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center transition ${
                            done ? 'bg-emerald-500 text-white'
                              : isCurrent ? 'bg-white text-emerald-600 border-2 border-emerald-500'
                                : 'bg-slate-100 text-slate-400 border border-slate-200'
                          }`}>
                            {done ? <Check size={16} /> : <Icon size={15} />}
                          </div>
                          <span className={`text-[11px] font-bold ${done || isCurrent ? 'text-emerald-600' : 'text-slate-400'}`}>{stage.label}</span>
                        </div>
                      </Fragment>
                    );
                  })}
                </div>

                {/* 단계별 상세 시각 */}
                <div className="flex flex-col rounded-xl border border-slate-100 divide-y divide-slate-100 overflow-hidden">
                  {STAGE_DEFS.map(stage => {
                    const at = result.stages[stage.key];
                    return (
                      <div key={stage.key} className="flex items-center justify-between px-4 py-2.5">
                        <span className={`text-sm font-bold ${at ? 'text-emerald-600' : 'text-slate-400'}`}>{stage.label}</span>
                        <span className="text-sm text-slate-500 tabular-nums">{at ? formatDateTimeWithYear(at) : '대기 중'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 flex flex-col items-center gap-4 text-center">
                <h3 className="font-bold text-sm flex items-center gap-1.5 text-slate-700"><Images size={15} /> 완성된 사진</h3>
                {!result.stages.print_done_at ? (
                  <p className="text-sm text-slate-400 py-2">
                    아직 {STAGE_DEFS.find(s => !result.stages[s.key])?.label} 진행 중입니다.
                  </p>
                ) : photoLoading ? (
                  <p className="text-sm text-slate-400 py-2 flex items-center justify-center gap-1.5"><LoaderCircle size={14} className="animate-spin" />불러오는 중...</p>
                ) : photoError ? (
                  <p className="text-sm text-red-500 py-2">{photoError}</p>
                ) : !photoFiles || photoFiles.length === 0 ? (
                  <p className="text-sm text-slate-400 py-2">아직 올라온 사진이 없습니다. 잠시 후 다시 확인해주세요.</p>
                ) : (
                  <>
                    {/* 인화 구분(4x6/A4/여권신분증 등)별로 따로 받을 수 있게 — 전체를 한 번에
                        받는 버튼은 필요 없다는 피드백으로 없앰. */}
                    <div className="w-full flex flex-col gap-2">
                      {photoCategoryGroups.map(({ category, files }) => (
                        <a key={category || '__none__'} href={downloadCategoryHref(category)} className="flex items-center justify-between gap-2 w-full py-3.5 px-5 bg-emerald-500 text-white font-bold rounded-xl hover:bg-emerald-400 transition">
                          <span>{categoryLabel(category)}</span>
                          <span className="flex items-center gap-1.5">
                            <Download size={16} /> {files.length}장
                          </span>
                        </a>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
