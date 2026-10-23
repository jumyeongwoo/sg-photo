import { NextResponse } from 'next/server';
import { resolveTargetFolder, filenamePrefixFor, printCategoryFromFilename } from '@/lib/studioShinguNas';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';
export const maxDuration = 60;

type SynoResponse<T> = { success: true; data: T } | { success: false; error: { code: number } };

// NAS가 응답을 안 주고 있을 때 fetch가 끝없이 매달리면, 폴링마다 쌓인 요청들이 Vercel
// 함수를 60초씩 붙잡고 있다가 서로 자원을 다투게 됨(한 탭이 여러 번 폴링했는데 이전 요청이
// 아직 안 끝나서 겹치는 식) — 그래서 NAS 호출마다 짧게 타임아웃을 걸어 빨리 실패하게 함.
const NAS_FETCH_TIMEOUT_MS = 10000;
const fetchNas = (url: URL) => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(NAS_FETCH_TIMEOUT_MS) });

async function dsmLogin(nasUrl: string, account: string, password: string): Promise<string> {
  const url = new URL('/webapi/auth.cgi', nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.API.Auth', version: '6', method: 'login',
    account, passwd: password, session: 'FileStation', format: 'sid',
  }).toString();
  const res = await fetchNas(url);
  const data = (await res.json()) as SynoResponse<{ sid: string }>;
  if (!data.success) throw new Error(`NAS 로그인에 실패했습니다(code ${data.error.code}).`);
  return data.data.sid;
}

async function dsmLogout(nasUrl: string, sid: string) {
  const url = new URL('/webapi/auth.cgi', nasUrl);
  url.search = new URLSearchParams({ api: 'SYNO.API.Auth', version: '6', method: 'logout', session: 'FileStation', _sid: sid }).toString();
  await fetchNas(url).catch(() => {});
}

async function dsmQueryApiInfo(nasUrl: string, apiName: string): Promise<{ path: string; maxVersion: number }> {
  const url = new URL('/webapi/query.cgi', nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.API.Info', version: '1', method: 'query', query: apiName,
  }).toString();
  const res = await fetchNas(url);
  const data = (await res.json()) as { success: boolean; data?: Record<string, { path: string; maxVersion: number }> };
  const info = data.data?.[apiName];
  if (!data.success || !info) throw new Error(`NAS API 정보 조회에 실패했습니다(${apiName}).`);
  return { path: info.path, maxVersion: info.maxVersion };
}

// 하위 폴더는 파일이 아니므로 제외하고 셈. 보정PSD/인화PSD는 같은 "보정" 폴더를 함께 쓰므로,
// filenamePrefix를 주면 그 접두사(보정_/인화_/최종_)로 시작하는 파일만 세서 서로 안 섞이게 함.
async function dsmCountFiles(nasUrl: string, sid: string, folder: string, listApi: { path: string; maxVersion: number }, filenamePrefix?: string): Promise<number> {
  const url = new URL(`/webapi/${listApi.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(listApi.maxVersion), method: 'list',
    folder_path: folder, _sid: sid,
  }).toString();
  const res = await fetchNas(url);
  const data = (await res.json()) as SynoResponse<{ files: { path: string; isdir: boolean }[] }>;
  if (!data.success) return 0;
  const files = data.data.files.filter(f => !f.isdir);
  if (!filenamePrefix) return files.length;
  return files.filter(f => (f.path.split('/').pop() || '').startsWith(filenamePrefix)).length;
}

// 인화PSD/최종JPG는 구분(4x6/A4/여권신분증 등)별 진행 현황을 보여줘야 해서, 개수만이
// 아니라 파일명 목록 자체가 필요함 — printCategoryFromFilename으로 구분을 역추출함.
async function dsmListFilenames(nasUrl: string, sid: string, folder: string, listApi: { path: string; maxVersion: number }, filenamePrefix: string): Promise<string[]> {
  const url = new URL(`/webapi/${listApi.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(listApi.maxVersion), method: 'list',
    folder_path: folder, _sid: sid,
  }).toString();
  const res = await fetchNas(url);
  const data = (await res.json()) as SynoResponse<{ files: { path: string; isdir: boolean }[] }>;
  if (!data.success) return [];
  return data.data.files
    .filter(f => !f.isdir)
    .map(f => f.path.split('/').pop() || '')
    .filter(name => name.startsWith(filenamePrefix));
}

function tallyByCategory(filenames: string[], prefix: string): Record<string, number> {
  const tally: Record<string, number> = {};
  for (const name of filenames) {
    const category = printCategoryFromFilename(name, prefix);
    if (!category) continue;
    tally[category] = (tally[category] || 0) + 1;
  }
  return tally;
}

type Item = { id: number; representative_name: string; phone: string; reservation_date: string; reservation_label: string };
type NasCounts = {
  select: number; folder: number; psd: number; print: number; final: number;
  printByCategory: Record<string, number>; finalByCategory: Record<string, number>;
};

// 직접 세는 비용이 커서(예약마다 5개 폴더 조회) DB(studio_shingu_reservations.nas_counts)에
// 캐시해둠 — 캐시가 이 시간보다 오래됐을 때만 실제로 NAS를 다시 세러 감. 캐시는 realtime
// 구독으로 모든 탭에 바로 반영되므로, 누군가 한 명만 새로 세어와도 다른 탭들도 거의 바로 보임.
// 실제 영업 중(동시에 여러 건 업로드·인화 진행) NAS 응답이 느릴 때는 너무 짧은 TTL이 오히려
// 매 폴링마다 무거운 재조회를 유발해 NAS를 더 밀리게 하므로, 다소 여유 있게 잡음.
const TTL_MS = 15000;

// 여러 탭이 동시에 폴링해도 실제로 NAS를 세러 가는 건 한 번만 되게 하는 장치 — 캐시가 오래된
// 행만, "방금 내가 갱신 시각을 찍었다"는 조건부 UPDATE로 선점(claim)함. 이 UPDATE가 영향을
// 준(반환된) 행만 내가 세고, 나머지(이미 신선하거나 남이 막 선점한 행)는 캐시값을 그대로 씀.
async function claimStaleIds(ids: number[], force: boolean): Promise<number[]> {
  if (ids.length === 0) return [];
  const nowIso = new Date().toISOString();
  let query = supabase.from('studio_shingu_reservations').update({ nas_counts_checked_at: nowIso }).in('id', ids);
  if (!force) {
    const thresholdIso = new Date(Date.now() - TTL_MS).toISOString();
    query = query.or(`nas_counts_checked_at.is.null,nas_counts_checked_at.lt.${thresholdIso}`);
  }
  const { data } = await query.select('id');
  return (data ?? []).map(r => r.id);
}

// DB에 파일 개수를 영구히 신뢰하진 않고(NAS 실제 상태와 어긋날 수 있어서) 위 TTL/선점 장치로
// "최근 값"만 캐시함 — 여러 예약을 한 번에 받아서 로그인 한 번으로 전부 조회(건마다 로그인하면 느림).
export async function POST(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!nasUrl || !account || !password || !baseFolder) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as { items?: Item[]; force?: boolean } | null;
  const items = body?.items ?? [];
  const force = body?.force === true;
  if (items.length === 0) return NextResponse.json({ counts: {} });
  const ids = items.map(item => item.id);

  const { data: cachedRows } = await supabase
    .from('studio_shingu_reservations')
    .select('id, nas_counts')
    .in('id', ids);
  const cached = new Map<number, NasCounts>();
  (cachedRows ?? []).forEach(row => { if (row.nas_counts) cached.set(row.id, row.nas_counts as NasCounts); });

  const claimedIds = new Set(await claimStaleIds(ids, force));
  const counts: Record<number, NasCounts> = {};
  cached.forEach((value, id) => { if (!claimedIds.has(id)) counts[id] = value; });

  const claimedItems = items.filter(item => claimedIds.has(item.id));
  if (claimedItems.length === 0) return NextResponse.json({ counts });

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    const listApi = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
    for (const item of claimedItems) {
      const args = [item.reservation_date, item.reservation_label, item.representative_name, item.phone] as const;
      const selectFolder = resolveTargetFolder(baseFolder, ...args, 'raw', 'select').targetFolder;
      const folderFolder = resolveTargetFolder(baseFolder, ...args, 'raw', 'folder').targetFolder;
      const psdFolder = resolveTargetFolder(baseFolder, ...args, 'psd', 'select').targetFolder;
      const printFolder = resolveTargetFolder(baseFolder, ...args, 'print', 'select').targetFolder;
      const finalFolder = resolveTargetFolder(baseFolder, ...args, 'final', 'select').targetFolder;
      // print/final은 filenamePrefixFor가 항상 값을 주는 kind라 ?? ''는 타입을 맞추기 위한 것뿐.
      const printPrefix = filenamePrefixFor('print') ?? '';
      const finalPrefix = filenamePrefixFor('final') ?? '';
      const [select, folder, psd, printFiles, finalFiles] = await Promise.all([
        dsmCountFiles(nasUrl, sid, selectFolder, listApi),
        dsmCountFiles(nasUrl, sid, folderFolder, listApi),
        dsmCountFiles(nasUrl, sid, psdFolder, listApi, filenamePrefixFor('psd')),
        dsmListFilenames(nasUrl, sid, printFolder, listApi, printPrefix),
        dsmListFilenames(nasUrl, sid, finalFolder, listApi, finalPrefix),
      ]);
      counts[item.id] = {
        select, folder, psd,
        print: printFiles.length,
        final: finalFiles.length,
        printByCategory: tallyByCategory(printFiles, printPrefix),
        finalByCategory: tallyByCategory(finalFiles, finalPrefix),
      };
    }

    // nas_counts_checked_at은 claim 시점에 이미 찍었으므로 여기서는 결과값만 채워 넣음 —
    // 이 upsert가 studio_shingu_reservations를 바꾸므로, 이미 구독 중인 realtime 채널을 통해
    // 다른 탭들도 곧바로 최신 개수를 받게 됨.
    await supabase.from('studio_shingu_reservations').upsert(
      claimedItems.map(item => ({ id: item.id, nas_counts: counts[item.id] }))
    );
    return NextResponse.json({ counts });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'NAS 조회 중 알 수 없는 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
