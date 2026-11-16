"use client";
import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { BookOpen, Download, RefreshCw, FileText, AlertTriangle } from 'lucide-react';

export type CatalogOwner = { student_id: string; name: string };
export type CatalogFileView = { name: string; size: number | null; mtime: number | null; url: string; owners?: CatalogOwner[]; byNameOnly?: string[] };
export type CatalogItemView = { id: number; title: string; description: string | null; is_visible: boolean; sort_order: number; folder_path?: string; files: CatalogFileView[]; error?: string };

// 서명된 다운로드 주소는 15분 뒤 만료되므로, 그보다 조금 일찍 목록을 다시 받아 주소를 갱신한다.
export const CATALOG_URL_FRESH_MS = 12 * 60 * 1000;

export async function fetchCatalog(admin = false): Promise<CatalogItemView[]> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('로그인 정보가 만료되었습니다. 새로고침 후 다시 시도해주세요.');
  const res = await fetch(`/api/exhibition/catalog${admin ? '?admin=1' : ''}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error || `도록 정보를 불러오지 못했습니다. (${res.status})`);
  return (json?.items || []) as CatalogItemView[];
}

export const nowMs = () => Date.now();
export const isCatalogUrlStale = (fetchedAt: number) => nowMs() - fetchedAt >= CATALOG_URL_FRESH_MS;

// 목록을 새로 받아 같은 파일의 새 서명 주소로 브라우저를 보낸다(다운로드 시작).
export async function refetchAndDownload(itemId: number, fileName: string, admin = false): Promise<{ list: CatalogItemView[]; found: boolean }> {
  const list = await fetchCatalog(admin);
  const fresh = list.find(i => i.id === itemId)?.files.find(f => f.name === fileName);
  if (fresh) window.location.assign(fresh.url);
  return { list, found: !!fresh };
}

export const formatBytes = (size: number | null) => {
  if (size == null) return '';
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))}KB`;
  return `${(size / 1024 / 1024).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)}MB`;
};
export const formatMtime = (mtime: number | null) => (mtime ? new Date(mtime * 1000).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }) : '');

export default function ExhibitionCatalogTab() {
  const [items, setItems] = useState<CatalogItemView[] | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchedAt, setFetchedAt] = useState(0);

  useEffect(() => {
    let alive = true;
    fetchCatalog()
      .then(list => { if (alive) { setItems(list); setError(''); setFetchedAt(nowMs()); } })
      .catch(err => { if (alive) setError(err instanceof Error ? err.message : '도록 정보를 불러오지 못했습니다.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [reloadKey]);

  const reload = () => { setLoading(true); setReloadKey(k => k + 1); };

  // 페이지를 오래 열어둔 뒤 누르면 주소가 만료돼 있을 수 있어, 그때는 목록을 새로 받아 같은 파일의 새 주소로 보낸다.
  const handleDownload = (e: React.MouseEvent, itemId: number, fileName: string) => {
    if (!isCatalogUrlStale(fetchedAt)) return;
    e.preventDefault();
    refetchAndDownload(itemId, fileName)
      .then(({ list, found }) => { setItems(list); setFetchedAt(nowMs()); if (!found) setError('파일이 변경되었습니다. 목록을 다시 확인해주세요.'); })
      .catch(err => setError(err instanceof Error ? err.message : '다운로드 주소를 갱신하지 못했습니다.'));
  };

  return (
    <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 md:p-6">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h3 className="text-sm md:text-base font-semibold text-neutral-100 flex items-center gap-2"><BookOpen className="w-5 h-5 text-neutral-400" /> 도록 작업</h3>
        <button onClick={reload} disabled={loading} className="text-xs font-bold text-neutral-400 hover:text-neutral-200 disabled:opacity-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-neutral-800 hover:border-neutral-700 transition">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 새로고침
        </button>
      </div>
      <p className="text-[11px] text-neutral-500 mb-5">내 학번·이름으로 등록된 도록 파일만 보입니다. 파일이 보이지 않거나 다른 사람의 파일이 보이면 조교에게 알려주세요.</p>

      {error && <div className="mb-4 flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300 break-keep"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {error}</div>}

      {items === null ? (
        !error && <div className="py-12 text-center text-sm text-neutral-500">도록 파일을 확인하는 중입니다...</div>
      ) : items.length === 0 ? (
        <div className="py-12 text-center text-sm text-neutral-500 border border-dashed border-neutral-800 rounded-lg">아직 공개된 도록 작업이 없습니다.</div>
      ) : (
        <div className="space-y-4">
          {items.map(item => (
            <div key={item.id} className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 md:p-5">
              <h4 className="text-base font-bold text-neutral-100">{item.title}</h4>
              {item.description && <p className="text-xs text-neutral-400 mt-1 break-keep whitespace-pre-line">{item.description}</p>}
              <div className="mt-4 space-y-2">
                {item.error ? (
                  <p className="text-sm text-red-300 break-keep">{item.error}</p>
                ) : item.files.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-3 text-center border border-dashed border-neutral-800 rounded-lg break-keep">아직 내 파일이 등록되지 않았습니다.</p>
                ) : item.files.map(f => (
                  <div key={f.name} className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 bg-neutral-900 border border-neutral-800 rounded-lg">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <FileText className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-neutral-200 break-all">{f.name.normalize('NFC')}</p>
                        <p className="text-[11px] text-neutral-500 mt-0.5">{[formatBytes(f.size), formatMtime(f.mtime) && `${formatMtime(f.mtime)} 수정`].filter(Boolean).join(' · ')}</p>
                      </div>
                    </div>
                    <a href={f.url} onClick={e => handleDownload(e, item.id, f.name)} className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold transition">
                      <Download className="w-4 h-4" /> 다운로드
                    </a>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
