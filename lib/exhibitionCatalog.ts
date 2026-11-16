// 졸업전시 도록 작업: NAS(File Station) 폴더에 있는 개인별 도록 파일을 학생 본인에게만 내려주기 위한 서버 전용 헬퍼.
// NAS 로그인/세션은 스튜디오 신구 연동(lib/studioShinguNas)과 같은 계정을 그대로 씀.

import { createHmac, timingSafeEqual } from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { type SynoResponse, describeSynoError, dsmQueryApiInfo } from '@/lib/studioShinguNas';

export type CatalogPerson = { student_id: string; name: string };
export type CatalogFile = { name: string; path: string; size: number | null; mtime: number | null };

export function getNasConfig(): { nasUrl: string; account: string; password: string } | null {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) return null;
  return { nasUrl, account, password };
}

// 빌드 시점(환경변수 없음)에 모듈 최상단에서 만들면 터지므로 요청 때 만든다.
export function serverSupabase(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export type CatalogUser = { student_id: string; name: string; role: string; grade: string };

// 클라이언트가 보낸 Supabase 액세스 토큰으로 로그인 사용자를 확인하고 users 행을 찾는다.
export async function authenticateRequest(req: Request, db: SupabaseClient): Promise<CatalogUser | null> {
  const header = req.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  const email = data?.user?.email;
  if (error || !email) return null;
  const { data: row } = await db.from('users').select('student_id, name, role, grade').ilike('email', email).maybeSingle();
  if (!row?.student_id) return null;
  return { student_id: String(row.student_id), name: row.name || '', role: row.role || '학생', grade: String(row.grade ?? '') };
}

// 관리자가 "photography > 2026 졸업 전시 > 폴더"처럼 적어도 File Station 경로(/a/b/c)로 맞춰준다.
export function normalizeFolderPath(input: string): string {
  const parts = input.split(/[>/\\]/).map(p => p.trim()).filter(Boolean);
  return parts.length ? `/${parts.join('/')}` : '';
}

const FRIENDLY_LIST_ERRORS: Record<number, string> = {
  400: '경로 형식이 올바르지 않습니다.',
  402: 'NAS 시스템이 바빠 응답하지 못했습니다. 잠시 후 다시 시도해주세요.',
  407: 'NAS 계정에 이 폴더를 읽을 권한이 없습니다.',
  408: '해당 경로의 폴더를 찾을 수 없습니다. 경로와 공유 폴더 이름을 확인해주세요.',
};

// 폴더 안의 파일(하위 폴더 제외) 목록. 실패하면 관리자가 원인을 알 수 있도록 에러를 던진다.
export async function listCatalogFiles(nasUrl: string, sid: string, folder: string): Promise<CatalogFile[]> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(Math.min(api.maxVersion, 2)), method: 'list',
    folder_path: folder, additional: '["size","time"]', _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ files: { name: string; path: string; isdir: boolean; additional?: { size?: number; time?: { mtime?: number } } }[] }>;
  if (!data.success) {
    const hint = FRIENDLY_LIST_ERRORS[data.error.code];
    throw new CatalogNasError(hint ? `${hint} (${describeSynoError(data.error, res.status)})` : `NAS 폴더 조회에 실패했습니다(${describeSynoError(data.error, res.status)}).`, data.error.code);
  }
  return data.data.files
    .filter(f => !f.isdir && !f.name.startsWith('.') && !f.name.startsWith('@') && f.name !== 'Thumbs.db')
    .map(f => ({ name: f.name, path: f.path, size: f.additional?.size ?? null, mtime: f.additional?.time?.mtime ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

// 세션 만료(119 등)와 "경로 없음/권한 없음"을 구분하기 위한 에러. 후자는 다시 로그인해도 소용없다.
export class CatalogNasError extends Error {
  code: number;
  constructor(message: string, code: number) { super(message); this.code = code; }
}
export const isPermanentNasError = (err: unknown) => err instanceof CatalogNasError && [400, 407, 408].includes(err.code);

export async function downloadCatalogFile(nasUrl: string, sid: string, path: string): Promise<{ body: ReadableStream<Uint8Array>; contentType: string; contentLength: string | null }> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Download');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.Download', version: String(api.maxVersion), method: 'download',
    path: JSON.stringify([path]), mode: 'download', _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = (await res.json()) as SynoResponse<unknown>;
    if (!data.success) throw new CatalogNasError(`NAS 다운로드에 실패했습니다(${describeSynoError(data.error, res.status)}).`, data.error.code);
    throw new Error('NAS 다운로드에 실패했습니다(예상치 못한 응답).');
  }
  if (!res.ok || !res.body) throw new Error(`NAS 다운로드에 실패했습니다(http=${res.status}).`);
  return { body: res.body, contentType: contentType || 'application/octet-stream', contentLength: res.headers.get('content-length') };
}

// ───────── 파일명 ↔ 학생 매칭 ─────────

type CharClass = 'hangul' | 'latin' | 'digit' | 'other';
const classOf = (ch: string | undefined): CharClass => {
  if (!ch) return 'other';
  if (/[가-힣]/.test(ch)) return 'hangul';
  if (/[a-zA-Z]/.test(ch)) return 'latin';
  if (/[0-9]/.test(ch)) return 'digit';
  return 'other';
};

// needle이 "한 덩어리"로 들어 있는지 확인한다. 앞뒤 글자가 같은 종류(한글/영문/숫자)면 다른 단어의 일부로 본다.
// 예: "김민"은 "김민수"에 매칭되지 않고, 학번 "2024123"은 "20241234"에 매칭되지 않는다.
export function hasToken(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase();
  let from = 0;
  for (;;) {
    const i = h.indexOf(n, from);
    if (i < 0) return false;
    const before = classOf(h[i - 1]);
    const after = classOf(h[i + n.length]);
    const head = classOf(n[0]);
    const tail = classOf(n[n.length - 1]);
    if ((before === 'other' || before !== head) && (after === 'other' || after !== tail)) return true;
    from = i + 1;
  }
}

// 한글이 연달아 붙어 있는 덩어리(예: "이서연박지훈")를 알려진 이름들로 빈틈없이 쪼갤 수 있으면 그 이름들을 돌려준다.
// "김민수"는 [김민수]로만 쪼개지고 [김민]+"수"로는 안 쪼개지므로 "김민" 학생에게 잘못 매칭되지 않는다.
export function namesInHangulRuns(text: string, names: string[]): Set<string> {
  const known = new Set(names.filter(n => /^[가-힣]{2,}$/.test(n)));
  const found = new Set<string>();
  for (const run of text.match(/[가-힣]+/g) || []) {
    // reach[i]: run의 i번째 글자부터 끝까지를 이름들로 빈틈없이 쪼갤 수 있는가
    const reach = new Array<boolean>(run.length + 1).fill(false);
    reach[run.length] = true;
    for (let i = run.length - 1; i >= 0; i--) {
      for (let j = i + 2; j <= run.length; j++) {
        if (reach[j] && known.has(run.slice(i, j))) { reach[i] = true; break; }
      }
    }
    if (!reach[0]) continue;
    // 앞에서부터 도달 가능한 위치만 따라가며 실제로 쓰인 이름을 모은다
    const start = new Array<boolean>(run.length + 1).fill(false);
    start[0] = true;
    for (let i = 0; i < run.length; i++) {
      if (!start[i]) continue;
      for (let j = i + 2; j <= run.length; j++) {
        if (reach[j] && known.has(run.slice(i, j))) { found.add(run.slice(i, j)); start[j] = true; }
      }
    }
  }
  return found;
}

// 파일 하나가 누구 것인지 판정한다.
// 1) 파일명에 학번이 들어 있는 학생은 무조건 소유자.
// 2) 학번은 없고 이름만 들어 있는 학생도 소유자로 본다(영상 팀 도록처럼 이름이 여러 개인 파일 대응).
//    단, 같은 이름의 다른 학생이 학번으로 이미 매칭됐다면 동명이인으로 보고 제외한다.
// macOS에서 올린 파일은 한글이 자모 분리(NFD)로 저장되므로 NFC로 맞춘 뒤 비교한다.
export function matchOwners(fileName: string, people: CatalogPerson[]): { owners: CatalogPerson[]; byNameOnly: string[] } {
  const base = fileName.normalize('NFC').replace(/\.[^.]+$/, '');
  const idOwners = people.filter(p => p.student_id && hasToken(base, String(p.student_id)));
  const idOwnerIds = new Set(idOwners.map(p => p.student_id));
  const idOwnerNames = new Set(idOwners.map(p => p.name.normalize('NFC').trim()));
  const glued = namesInHangulRuns(base, people.map(p => (p.name || '').normalize('NFC').trim()));
  const nameOwners = people.filter(p => {
    const name = (p.name || '').normalize('NFC').trim();
    if (name.length < 2 || idOwnerIds.has(p.student_id)) return false;
    if (idOwnerNames.has(name)) return false;
    return hasToken(base, name) || glued.has(name);
  });
  return { owners: [...idOwners, ...nameOwners], byNameOnly: nameOwners.map(p => p.student_id) };
}

// ───────── 서명된 다운로드 주소 ─────────
// <a href>로 바로 받게 하려면 Authorization 헤더를 못 붙이므로, 목록 API가 본인 확인 후
// 짧은 유효기간의 서명 주소를 내려주고 다운로드 라우트는 서명만 검증한다.

const DOWNLOAD_TTL_SEC = 15 * 60;

function signingSecret(): string {
  return `exhibition-catalog:${process.env.STUDIO_SHINGU_NAS_PASSWORD || ''}:${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`;
}
function sign(itemId: number, file: string, exp: number): string {
  return createHmac('sha256', signingSecret()).update(`${itemId}\n${file}\n${exp}`).digest('hex');
}
export function signedDownloadUrl(itemId: number, file: string): string {
  const exp = Math.floor(Date.now() / 1000) + DOWNLOAD_TTL_SEC;
  const qs = new URLSearchParams({ item: String(itemId), file, exp: String(exp), sig: sign(itemId, file, exp) });
  return `/api/exhibition/catalog/download?${qs.toString()}`;
}
export function verifyDownload(itemId: number, file: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(sign(itemId, file, exp), 'hex');
  const given = Buffer.from(sig, 'hex');
  return expected.length === given.length && timingSafeEqual(expected, given);
}
