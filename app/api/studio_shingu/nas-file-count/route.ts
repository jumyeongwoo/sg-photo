import { NextResponse } from 'next/server';
import { resolveTargetFolder, filenamePrefixFor } from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

type SynoResponse<T> = { success: true; data: T } | { success: false; error: { code: number } };

async function dsmLogin(nasUrl: string, account: string, password: string): Promise<string> {
  const url = new URL('/webapi/auth.cgi', nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.API.Auth', version: '6', method: 'login',
    account, passwd: password, session: 'FileStation', format: 'sid',
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ sid: string }>;
  if (!data.success) throw new Error(`NAS 로그인에 실패했습니다(code ${data.error.code}).`);
  return data.data.sid;
}

async function dsmLogout(nasUrl: string, sid: string) {
  const url = new URL('/webapi/auth.cgi', nasUrl);
  url.search = new URLSearchParams({ api: 'SYNO.API.Auth', version: '6', method: 'logout', session: 'FileStation', _sid: sid }).toString();
  await fetch(url, { cache: 'no-store' }).catch(() => {});
}

async function dsmQueryApiInfo(nasUrl: string, apiName: string): Promise<{ path: string; maxVersion: number }> {
  const url = new URL('/webapi/query.cgi', nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.API.Info', version: '1', method: 'query', query: apiName,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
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
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ files: { path: string; isdir: boolean }[] }>;
  if (!data.success) return 0;
  const files = data.data.files.filter(f => !f.isdir);
  if (!filenamePrefix) return files.length;
  return files.filter(f => (f.path.split('/').pop() || '').startsWith(filenamePrefix)).length;
}

type Item = { id: number; representative_name: string; phone: string; reservation_date: string; reservation_label: string };

// DB에 파일 개수를 따로 저장해두지 않고(NAS와 어긋날 수 있어서) 화면에 보여줄 때마다 NAS에서
// 직접 세어옴 — 여러 예약을 한 번에 받아서 로그인 한 번으로 전부 조회(건마다 로그인하면 느림).
export async function POST(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!nasUrl || !account || !password || !baseFolder) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as { items?: Item[] } | null;
  const items = body?.items ?? [];
  if (items.length === 0) return NextResponse.json({ counts: {} });

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    const listApi = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
    const counts: Record<number, { select: number; folder: number; psd: number; print: number; final: number }> = {};
    for (const item of items) {
      const args = [item.reservation_date, item.reservation_label, item.representative_name, item.phone] as const;
      const selectFolder = resolveTargetFolder(baseFolder, ...args, 'raw', 'select').targetFolder;
      const folderFolder = resolveTargetFolder(baseFolder, ...args, 'raw', 'folder').targetFolder;
      const psdFolder = resolveTargetFolder(baseFolder, ...args, 'psd', 'select').targetFolder;
      const printFolder = resolveTargetFolder(baseFolder, ...args, 'print', 'select').targetFolder;
      const finalFolder = resolveTargetFolder(baseFolder, ...args, 'final', 'select').targetFolder;
      const [select, folder, psd, print, final] = await Promise.all([
        dsmCountFiles(nasUrl, sid, selectFolder, listApi),
        dsmCountFiles(nasUrl, sid, folderFolder, listApi),
        dsmCountFiles(nasUrl, sid, psdFolder, listApi, filenamePrefixFor('psd')),
        dsmCountFiles(nasUrl, sid, printFolder, listApi, filenamePrefixFor('print')),
        dsmCountFiles(nasUrl, sid, finalFolder, listApi, filenamePrefixFor('final')),
      ]);
      counts[item.id] = { select, folder, psd, print, final };
    }
    return NextResponse.json({ counts });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'NAS 조회 중 알 수 없는 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
