// 스튜디오 신구 NAS(Synology DSM File Station) 연동 공용 헬퍼.
// 업로드(app/api/studio_shingu/nas-upload)와 다운로드(app/api/studio_shingu/nas-download)
// 라우트가 똑같이 로그인/폴더 경로 규칙/에러 포맷을 써야 해서 여기로 뺐음.

import { head, put, list, del } from '@vercel/blob';

export type SynoError = { code: number; [key: string]: unknown };
export type SynoResponse<T> = { success: true; data: T } | { success: false; error: SynoError };

// NAS가 code 숫자 말고 추가 필드(어떤 경로/사유 때문에 막혔는지 등)를 같이 보내주는 경우가
// 있는데, 필드 이름이 뭔지 미리 알 수 없어서(errors일 수도, 다른 이름일 수도 있음) 짐작하지
// 않고 error 객체 전체를 그대로 보여줌.
export function describeSynoError(error: SynoError, httpStatus?: number): string {
  const status = httpStatus !== undefined ? `http=${httpStatus}, ` : '';
  return `${status}code ${error.code}, raw=${JSON.stringify(error)}`;
}

// fetch() 자체가 실패하면(DNS 실패, 연결 거부, TLS 인증서 오류, 타임아웃 등) Node가
// 그냥 "fetch failed"만 던지고 실제 원인은 err.cause에 숨겨둠 — 사용자가 원인을 알 수
// 있도록 cause까지 메시지에 포함시킴(우리가 직접 던진 에러에는 cause가 없어 그대로 노출됨).
export function describeError(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: unknown }).cause;
    const causeText = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : undefined;
    return causeText ? `${err.message}: ${causeText}` : err.message;
  }
  return 'NAS 연동 중 알 수 없는 오류가 발생했습니다.';
}

export function sanitizeSegment(value: string): string {
  const cleaned = value.trim().replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '');
  return cleaned || '미상';
}

const kstDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
// 클라이언트가 보낸 예약일(YYYY-MM-DD)을 쓰되, 형식이 이상하면(비정상 입력 방지 포함) 오늘 날짜(KST)로 대체.
export function resolveDateFolder(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : kstDateFormatter.format(new Date());
}

function nowDateTimeLabel(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00';
  return `${get('year')}${get('month')}${get('day')}_${get('hour')}${get('minute')}`;
}

// 클라이언트가 보낸 예약 일시 라벨(YYYYMMDD_HHmm)을 쓰되, 형식이 이상하면 현재 시각(KST)으로 대체.
export function resolveDateTimeLabel(value: string): string {
  return /^\d{8}_\d{4}$/.test(value) ? value : nowDateTimeLabel();
}

const kstDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false,
});

// 예약 레코드 자체(예약 일시 또는 현장 접수면 입장 시각)로부터 NAS 폴더 경로에 쓰는 날짜/라벨을
// 직접 계산함 — app/studio_shingu/page.tsx에 있는 클라이언트용 버전과 로직이 동일해야 함(둘 다
// 업로드 때 쓴 것과 같은 폴더를 가리켜야 하므로). public-lookup처럼 클라이언트가 이 값을 직접
// 보내지 않고 서버가 예약 레코드만 보고 계산해야 하는 자리에서 씀.
export function reservationSourceDate(r: { reservation_datetime: string | null; checked_in_at: string | null }): Date {
  const source = r.reservation_datetime || r.checked_in_at;
  return source ? new Date(source) : new Date();
}
export function reservationDateFolder(r: { reservation_datetime: string | null; checked_in_at: string | null }): string {
  return kstDateFormatter.format(reservationSourceDate(r));
}
export function reservationDateTimeLabel(r: { reservation_datetime: string | null; checked_in_at: string | null }): string {
  const parts = kstDateTimeFormatter.formatToParts(reservationSourceDate(r));
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00';
  return `${get('year')}${get('month')}${get('day')}_${get('hour')}${get('minute')}`;
}

export async function dsmLogin(nasUrl: string, account: string, password: string): Promise<string> {
  const url = new URL('/webapi/auth.cgi', nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.API.Auth', version: '6', method: 'login',
    account, passwd: password, session: 'FileStation', format: 'sid',
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ sid: string }>;
  if (!data.success) throw new Error(`NAS 로그인에 실패했습니다(${describeSynoError(data.error)}). 계정 정보를 확인해주세요.`);
  return data.data.sid;
}

export async function dsmLogout(nasUrl: string, sid: string) {
  const url = new URL('/webapi/auth.cgi', nasUrl);
  url.search = new URLSearchParams({ api: 'SYNO.API.Auth', version: '6', method: 'logout', session: 'FileStation', _sid: sid }).toString();
  await fetch(url, { cache: 'no-store' }).catch(() => {});
}

// 요청마다 매번 새로 로그인하면("사진 확인" 모달이 사진 여러 장을 거의 동시에 불러올 때나
// 여러 장을 연달아 업로드할 때) NAS 로그인 왕복이 쌓여서 느려짐 — 워밍업된 서버리스
// 인스턴스 안에서는 세션을 잠깐 재사용해서 그 오버헤드를 줄임. 다른 인스턴스로 떨어지면
// (캐시 미스) 그냥 새로 로그인하면 되니 실패해도 안전함.
let cachedSession: { nasUrl: string; account: string; sid: string; expiresAt: number } | null = null;
const SESSION_TTL_MS = 4 * 60 * 1000;

function cachedSid(nasUrl: string, account: string): string | null {
  if (cachedSession && cachedSession.nasUrl === nasUrl && cachedSession.account === account && cachedSession.expiresAt > Date.now()) {
    return cachedSession.sid;
  }
  return null;
}

async function dsmLoginCached(nasUrl: string, account: string, password: string): Promise<string> {
  const hit = cachedSid(nasUrl, account);
  if (hit) return hit;
  const sid = await dsmLogin(nasUrl, account, password);
  cachedSession = { nasUrl, account, sid, expiresAt: Date.now() + SESSION_TTL_MS };
  return sid;
}

// 캐시된 세션으로 fn을 실행하다가 실패하면(세션이 NAS 쪽에서 먼저 끊긴 경우 등) 캐시를
// 지우고 한 번 더 새로 로그인해서 재시도함. 여러 업로드가 거의 동시에 들어올 때(예: 전체
// 촬영본 병렬 업로드) 막 로그인한 세션도 다른 동시 요청의 로그인 때문에 바로 무효화되는
// 경우가 실제로 있어서(NAS 쪽에서 같은 계정의 새 로그인이 이전 세션을 끊어버리는 것으로
// 보임), "캐시된 세션일 때만 재시도"로는 부족함 — 항상 한 번 재시도함. 로그아웃은 일부러
// 안 함(다음 요청이 이 세션을 이어 써야 하므로) — 세션은 TTL이 지나면 자연히 버려짐.
export async function withNasSession<T>(nasUrl: string, account: string, password: string, fn: (sid: string) => Promise<T>): Promise<T> {
  const sid = await dsmLoginCached(nasUrl, account, password);
  try {
    return await fn(sid);
  } catch {
    cachedSession = null;
    const freshSid = await dsmLoginCached(nasUrl, account, password);
    return await fn(freshSid);
  }
}

// 업로드/헤더의 "NAS 폴더" 바로가기가 공통으로 씀 — 폴더의 공유 링크를 만들어서 돌려줌.
export async function dsmCreateShareLink(nasUrl: string, sid: string, path: string): Promise<string> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Sharing');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    // method:'POST'인데 body 없이 쿼리 스트링만 보내면 entry.cgi가 파라미터를 전혀 못
    // 읽어서 code 101(파라미터 없음)로 실패함 — 공식 synology-api 파이썬 패키지 소스를
    // 보면 Sharing.create는 일반 GET 쿼리 요청이고, path도 따옴표 없는 평범한 문자열임.
    api: 'SYNO.FileStation.Sharing', version: String(api.maxVersion), method: 'create',
    path, _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ links: { url: string }[] }>;
  if (!data.success) throw new Error(`NAS 공유 링크 생성에 실패했습니다(${describeSynoError(data.error, res.status)}, path=${api.path}, version=${api.maxVersion}).`);
  if (!data.data.links?.[0]?.url) throw new Error('NAS 공유 링크 생성에 실패했습니다(링크가 비어 있음).');
  return data.data.links[0].url;
}

// webapi/entry.cgi로 아무 API나 바로 호출 가능하다고 가정했던 게 잘못이었음 — API마다 실제
// 등록된 경로/최대 버전이 다를 수 있어, SYNO.API.Info로 먼저 조회해서 그 경로/버전을 써야 함
// (다른 Synology 클라이언트 라이브러리들도 이렇게 동작함).
export async function dsmQueryApiInfo(nasUrl: string, apiName: string): Promise<{ path: string; maxVersion: number }> {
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

// 업로드한 파일을 통째로 삭제(초기화)하거나 다운로드할 때 쓰기 위해, 폴더 안 파일들의 실제 NAS 경로를 모두 가져옴.
// 보정PSD/인화PSD는 같은 "보정" 폴더를 공유하므로(파일명 접두사로만 구분), filenamePrefix를
// 주면 그 접두사로 시작하는 파일만 걸러서 돌려줌(안 주면 폴더 안 파일을 전부 돌려줌).
export async function dsmListFilePaths(nasUrl: string, sid: string, folder: string, filenamePrefix?: string): Promise<string[]> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(api.maxVersion), method: 'list',
    folder_path: folder, _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ files: { path: string; isdir: boolean }[] }>;
  if (!data.success) return [];
  const files = data.data.files.filter(f => !f.isdir);
  const matched = filenamePrefix ? files.filter(f => (f.path.split('/').pop() || '').startsWith(filenamePrefix)) : files;
  return matched.map(f => f.path);
}

// 폴더 바로 아래의 하위 폴더(파일 제외) 경로만 가져옴 — 예: baseFolder 아래 날짜 폴더들,
// 날짜 폴더 아래 예약자 폴더들을 훑어서 실제 NAS 폴더 구조를 점검할 때 씀.
export async function dsmListSubfolderPaths(nasUrl: string, sid: string, folder: string): Promise<string[]> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(api.maxVersion), method: 'list',
    folder_path: folder, _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ files: { path: string; isdir: boolean }[] }>;
  if (!data.success) return [];
  return data.data.files.filter(f => f.isdir).map(f => f.path);
}

// 예약자명/전화번호/예약시간이 바뀌어 NAS 폴더 이름을 맞춰줄 때, 바꾸려는 새 이름이 이미
// 다른 폴더로 존재하는지(비슷한 이름의 다른 예약자 등과 우연히 같아지는 경우) 확인하기
// 위함 — 그 자리에 이미 폴더가 있으면 거기로 합쳐버리면 안 되므로 번호를 붙여 피해야 함.
async function dsmFolderExists(nasUrl: string, sid: string, path: string): Promise<boolean> {
  const name = path.split('/').pop();
  const parent = path.split('/').slice(0, -1).join('/');
  if (!name || !parent) return false;
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(api.maxVersion), method: 'list',
    folder_path: parent, _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ files: { path: string; isdir: boolean }[] }>;
  if (!data.success) return false; // 부모 폴더가 없으면 당연히 그 안의 폴더도 없음.
  return data.data.files.some(f => f.isdir && (f.path.split('/').pop() || '') === name);
}

// 폴더를 다른 날짜 폴더 등 다른 부모 아래로 옮김(이름은 그대로 유지된 채 이동됨 — 이름까지
// 바꿔야 하면 이동 후 별도로 dsmRenameFile을 호출해야 함). 삭제(dsmDeleteFiles)와 동일하게
// 비동기 작업(start로 taskid를 받고 status로 finished까지 확인)임.
async function dsmMoveFolder(nasUrl: string, sid: string, path: string, destFolderPath: string): Promise<void> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.CopyMove');
  const startUrl = new URL(`/webapi/${api.path}`, nasUrl);
  startUrl.search = new URLSearchParams({
    api: 'SYNO.FileStation.CopyMove', version: String(api.maxVersion), method: 'start',
    path: JSON.stringify([path]), dest_folder_path: destFolderPath, remove_src: 'true', accurate_progress: 'true', _sid: sid,
  }).toString();
  const startRes = await fetch(startUrl, { cache: 'no-store' });
  const startData = (await startRes.json()) as SynoResponse<{ taskid: string }>;
  if (!startData.success) throw new Error(`NAS 폴더 이동 시작에 실패했습니다(${describeSynoError(startData.error, startRes.status)}).`);
  const taskid = startData.data.taskid;

  for (let i = 0; i < 40; i++) {
    await new Promise(resolve => setTimeout(resolve, 500));
    const statusUrl = new URL(`/webapi/${api.path}`, nasUrl);
    statusUrl.search = new URLSearchParams({
      api: 'SYNO.FileStation.CopyMove', version: String(api.maxVersion), method: 'status', taskid, _sid: sid,
    }).toString();
    const statusRes = await fetch(statusUrl, { cache: 'no-store' });
    const statusData = (await statusRes.json()) as SynoResponse<{ finished: boolean }>;
    if (!statusData.success) throw new Error(`NAS 폴더 이동 확인에 실패했습니다(${describeSynoError(statusData.error)}).`);
    if (statusData.data.finished) return;
  }
  throw new Error('NAS 폴더 이동이 시간 내에 끝나지 않았습니다.');
}

// 예약자명/전화번호/예약시간 중 하나라도 바뀌면 그에 맞춰 NAS 폴더 이름을(날짜가 바뀌면
// 폴더 위치까지) 맞춰줌 — 이 폴더 하나(reservationRootFolder) 아래에 촬영/보정/최종이
// 전부 들어있으므로 이것만 옮기면 전부 같이 따라감. 새 이름 자리에 이미 다른 폴더가 있으면
// (비슷한 이름의 다른 예약자와 우연히 같아지는 경우 등) 그 폴더에 합쳐지지 않도록 "_2",
// "_3"... 번호를 붙여 구분함. 원본 폴더가 아직 없으면(업로드 전) 옮길 게 없으므로 조용히
// 넘어감.
export async function dsmRenameReservationFolder(
  nasUrl: string, sid: string, baseFolder: string,
  before: { date: string; label: string; name: string; phone: string },
  after: { date: string; label: string; name: string; phone: string },
): Promise<{ renamed: boolean; path?: string; reason?: string }> {
  const oldPath = reservationRootFolder(baseFolder, before.date, before.label, before.name, before.phone);
  const wantedPath = reservationRootFolder(baseFolder, after.date, after.label, after.name, after.phone);
  if (oldPath === wantedPath) return { renamed: false, reason: '폴더 경로가 바뀌지 않았습니다.' };
  if (!(await dsmFolderExists(nasUrl, sid, oldPath))) {
    return { renamed: false, reason: '아직 NAS에 폴더가 없어 바꿀 것이 없습니다.' };
  }

  let finalPath = wantedPath;
  for (let suffix = 2; await dsmFolderExists(nasUrl, sid, finalPath); suffix++) {
    finalPath = `${wantedPath}_${suffix}`;
  }

  const oldParent = oldPath.split('/').slice(0, -1).join('/');
  const finalParent = finalPath.split('/').slice(0, -1).join('/');
  const finalName = finalPath.split('/').pop()!;
  if (oldParent !== finalParent) {
    await dsmMoveFolder(nasUrl, sid, oldPath, finalParent);
    const movedPath = `${finalParent}/${oldPath.split('/').pop()}`;
    if (movedPath !== finalPath) await dsmRenameFile(nasUrl, sid, movedPath, finalName);
  } else {
    await dsmRenameFile(nasUrl, sid, oldPath, finalName);
  }
  return { renamed: true, path: finalPath };
}

// 파일/폴더를 지움 — 삭제는 비동기 작업임(method='delete'는 즉시 응답하지만 실제로는 아무
// 일도 안 일어남) — method='start'로 작업을 시작해 taskid를 받고, method='status'로
// finished가 될 때까지 확인해야 실제로 지워짐.
export async function dsmDeletePaths(nasUrl: string, sid: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Delete');
  const startUrl = new URL(`/webapi/${api.path}`, nasUrl);
  startUrl.search = new URLSearchParams({
    api: 'SYNO.FileStation.Delete', version: String(api.maxVersion), method: 'start',
    path: JSON.stringify(paths), accurate_progress: 'true', _sid: sid,
  }).toString();
  const startRes = await fetch(startUrl, { cache: 'no-store' });
  const startData = (await startRes.json()) as SynoResponse<{ taskid: string }>;
  if (!startData.success) throw new Error(`NAS 파일 삭제 시작에 실패했습니다(${describeSynoError(startData.error, startRes.status)}).`);
  const taskid = startData.data.taskid;

  for (let i = 0; i < 40; i++) {
    await new Promise(resolve => setTimeout(resolve, 500));
    const statusUrl = new URL(`/webapi/${api.path}`, nasUrl);
    statusUrl.search = new URLSearchParams({
      api: 'SYNO.FileStation.Delete', version: String(api.maxVersion), method: 'status',
      taskid, _sid: sid,
    }).toString();
    const statusRes = await fetch(statusUrl, { cache: 'no-store' });
    const statusData = (await statusRes.json()) as SynoResponse<{ finished: boolean }>;
    if (!statusData.success) throw new Error(`NAS 파일 삭제 확인에 실패했습니다(${describeSynoError(statusData.error)}).`);
    if (statusData.data.finished) return;
  }
  throw new Error('NAS 파일 삭제가 시간 내에 끝나지 않았습니다.');
}

// fromPath 안의 파일/하위 폴더를 전부 intoPath 밑 같은 상대 위치로 옮김(재귀) — 두 폴더
// 다 각자 촬영/보정 등을 갖고 있을 수 있어서, 같은 이름의 하위 폴더끼리는 합치고 파일은
// 그대로(이름 안 바꾸고) 옮김. 파일명에 예약자명이 박혀있어 사실상 겹칠 일이 없음.
async function dsmMergeFolderContentsRecursive(nasUrl: string, sid: string, fromPath: string, intoPath: string): Promise<number> {
  let moved = 0;
  const files = await dsmListFilePaths(nasUrl, sid, fromPath);
  for (const file of files) {
    await dsmMoveFolder(nasUrl, sid, file, intoPath);
    moved++;
  }
  const subfolders = await dsmListSubfolderPaths(nasUrl, sid, fromPath);
  for (const sub of subfolders) {
    const destSub = `${intoPath}/${sub.split('/').pop()}`;
    await dsmEnsureFolder(nasUrl, sid, destSub);
    moved += await dsmMergeFolderContentsRecursive(nasUrl, sid, sub, destSub);
  }
  return moved;
}

// 예약자명이 과거에 잘못 입력돼서(이 기능이 생기기 전) 같은 예약인데 폴더가 두 개로 갈라진
// 경우를 하나로 합침 — from 폴더의 내용을 전부 into 폴더로 옮긴 뒤, 비어버린 from 폴더는
// 지움. into 폴더가 없으면 새로 만듦.
export async function dsmMergeReservationFolders(
  nasUrl: string, sid: string, baseFolder: string,
  from: { date: string; label: string; name: string; phone: string },
  into: { date: string; label: string; name: string; phone: string },
): Promise<{ merged: boolean; filesMoved: number; reason?: string }> {
  const fromPath = reservationRootFolder(baseFolder, from.date, from.label, from.name, from.phone);
  const intoPath = reservationRootFolder(baseFolder, into.date, into.label, into.name, into.phone);
  if (fromPath === intoPath) return { merged: false, filesMoved: 0, reason: '두 폴더가 같습니다.' };
  if (!(await dsmFolderExists(nasUrl, sid, fromPath))) {
    return { merged: false, filesMoved: 0, reason: '옮길 폴더가 NAS에 없습니다.' };
  }
  await dsmEnsureFolder(nasUrl, sid, intoPath);
  const filesMoved = await dsmMergeFolderContentsRecursive(nasUrl, sid, fromPath, intoPath);
  await dsmDeletePaths(nasUrl, sid, [fromPath]);
  return { merged: true, filesMoved };
}

// 보정PSD(kind='psd')/인화PSD(kind='print')/최종JPG(kind='final')는 전부 파일명 접두사로
// 구분되는데, 보정PSD/인화PSD는 같은 "보정" 폴더를 공유해서(resolveTargetFolder 참고) 그
// 안에서 어느 쪽 파일인지 걸러낼 때도 이 접두사를 그대로 씀.
export function filenamePrefixFor(kind: 'raw' | 'psd' | 'print' | 'final'): string | undefined {
  if (kind === 'psd') return '보정_';
  if (kind === 'print') return '인화_';
  if (kind === 'final') return '최종_';
  return undefined;
}

export function extOf(filename: string): string {
  const m = /\.[^./\\]+$/.exec(filename);
  return m ? m[0] : '';
}

export function timestampForFilename(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00';
  return `${get('year')}${get('month')}${get('day')}_${get('hour')}${get('minute')}${get('second')}`;
}

// 언제 올라온 파일인지 파일명만 보고 바로 알 수 있어야 해서, 모든 종류가 "라벨_YYYYMMDD_
// HHMMSS_순번" 형식을 씀(예: 원본_20261005_155505_001). 작은 파일(멀티파트 직접 업로드)과
// 큰 파일(Blob 경유 업로드) 두 경로가 똑같은 이름 규칙을 써야 해서 공용으로 뺌.
//
// 예약자명(representativeName)도 항상 끼워 넣음 — 파일이 폴더 밖으로 나와(다운로드해서
// 한 곳에 모아두거나 여러 건을 한꺼번에 받는 경우) 폴더 구조와 분리되면 어느 예약자 건인지
// 파일명만으로는 알 수 없어 헷갈린다는 피드백으로 추가함. 인화PSD/최종JPG는 인화 구분을
// 먼저 두고(printCategoryFromFilename이 접두사 바로 다음 구간을 구분으로 읽으므로, 그
// 파싱이 깨지지 않도록 이름은 구분 "다음"에 둠), 나머지는 접두사 바로 다음에 둠.
export function destFilenameFor(kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder', seq: string, ext: string, batchTimestamp: string, representativeName: string, category?: string): string {
  const name = sanitizeSegment(representativeName);
  if (kind === 'psd') return `보정_${name}_${batchTimestamp}_${seq}${ext}`;
  // 인화PSD/최종JPG는 올리기 전에 고른 인화 구분(4x6/A4/여권신분증 등)을 파일명에 끼워 넣어서,
  // 나중에 파일명만 보고도 어느 구분인지 바로 알 수 있게 함(예: 인화_A4_홍길동_20261007_143000_001.psd).
  // 또한 개수를 구분별로 셀 때도(nas-file-count) 이 규칙으로 파일명을 거꾸로 파싱함.
  if (kind === 'print') return `인화_${category ? `${category}_` : ''}${name}_${batchTimestamp}_${seq}${ext}`;
  if (kind === 'final') return `최종_${category ? `${category}_` : ''}${name}_${batchTimestamp}_${seq}${ext}`;
  if (mode === 'folder') return `${name}_${batchTimestamp}_${seq}${ext}`;
  return `원본_${name}_${batchTimestamp}_${seq}${ext}`;
}

// destFilenameFor가 만든 파일명에서 인화 구분을 거꾸로 뽑아냄 — 구분 없이 올라간
// 과거 파일(접두사 바로 뒤가 날짜 YYYYMMDD)은 빈 문자열로 봄.
export function printCategoryFromFilename(filename: string, prefix: string): string {
  const rest = filename.startsWith(prefix) ? filename.slice(prefix.length) : filename;
  const firstSegment = rest.split('_')[0];
  return /^\d{8}$/.test(firstSegment) ? '' : firstSegment;
}

// 올릴 폴더에 이미 파일이 몇 개 있는지 세어서, 이번에 올리는 파일의 번호를 그 다음부터 이어가기
// 위함. 하위 폴더(예: "전체 촬영본")는 파일이 아니므로 세지 않음. 폴더가 아직 없으면(첫 업로드)
// 0건으로 봄. 보정PSD/인화PSD는 "보정" 폴더를 함께 쓰므로, filenamePrefix를 주면 그 접두사로
// 시작하는 파일만 세서 번호가 종류별로 따로 1부터 이어지게 함.
export async function dsmCountFiles(nasUrl: string, sid: string, folder: string, filenamePrefix?: string): Promise<number> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(api.maxVersion), method: 'list',
    folder_path: folder, _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ files: { path: string; isdir: boolean }[] }>;
  if (!data.success) return 0; // 폴더가 없거나 비어있으면 0건으로 취급(첫 업로드).
  const files = data.data.files.filter(f => !f.isdir);
  if (!filenamePrefix) return files.length;
  return files.filter(f => (f.path.split('/').pop() || '').startsWith(filenamePrefix)).length;
}

// 해당 예약의 첫 업로드면 폴더가 아직 없어서 Download Station이 destination을 못 찾고
// 실패함 — 다운로드를 걸기 전에 미리 만들어둠. 이미 있으면(code 408) 성공으로 봄(목적은
// "이 폴더가 존재하게만 하면 됨"이라 이미 있어도 문제 없음).
export async function dsmEnsureFolder(nasUrl: string, sid: string, folderPath: string): Promise<void> {
  const parts = folderPath.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) return;
  const parent = `/${parts.join('/')}`;
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.CreateFolder');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.CreateFolder', version: String(api.maxVersion), method: 'create',
    folder_path: parent, name, force_parent: 'true', _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<unknown>;
  if (!data.success && data.error.code !== 408) {
    throw new Error(`NAS 폴더 생성에 실패했습니다(${describeSynoError(data.error, res.status)}).`);
  }
}

// Download Station의 destination 파라미터는 FileStation의 folder_path와 똑같이
// "공유폴더명/하위경로" 형식을 쓰는데(FileStation 경로 자체가 이미 공유폴더명부터
// 시작함 — "/volume1/..." 같은 물리 경로가 아님), 맨 앞 슬래시만 없으면 됨. 처음에
// 볼륨 마운트 세그먼트가 하나 더 있다고 잘못 가정해서 공유폴더명 자체를 잘라버렸던
// 버그가 있었음(destination을 못 찾아 code 403으로 실패).
function toDownloadDestination(absoluteFolder: string): string {
  return absoluteFolder.replace(/^\/+/, '');
}

// Blob URL을 NAS가 직접 받아오도록(끌어오기) 다운로드 작업만 등록함 — 이 요청 자체는
// 작업 등록으로 바로 끝나고, 실제 파일 전송은 NAS가 자기 네트워크로 따로 진행하므로
// Vercel 함수가 긴 전송 연결을 들고 있을 필요가 없어짐.
//
// "전체 촬영본"처럼 같은 폴더에 여러 파일을 동시에 올릴 때, 폴더를 막 만든 직후(바로
// 앞의 dsmEnsureFolder) 곧바로 이 작업을 등록하면 가끔 code 403("대상 폴더 없음")으로
// 실패하는 경우가 실제로 있었음 — 동시에 여러 요청이 같은 폴더를 각자 만들려고 하면서
// 생기는 타이밍 문제로 보여, 그냥 기다렸다 재시도하는 것보다 재시도 때마다 폴더를 한 번
// 더 만들어봄(이미 있으면 CreateFolder가 조용히 넘어감 — dsmEnsureFolder 참고)이 더
// 확실함. 재시도 횟수/대기 시간도 늘림(5번, 최대 5초까지).
async function dsmCreateDownloadTask(nasUrl: string, sid: string, url: string, destinationFolder: string): Promise<void> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.DownloadStation.Task');
  const dlUrl = new URL(`/webapi/${api.path}`, nasUrl);
  dlUrl.search = new URLSearchParams({
    api: 'SYNO.DownloadStation.Task', version: String(api.maxVersion), method: 'create',
    uri: url, destination: toDownloadDestination(destinationFolder), _sid: sid,
  }).toString();
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(dlUrl, { cache: 'no-store' });
    const data = (await res.json()) as SynoResponse<unknown>;
    if (data.success) return;
    if (data.error.code !== 403 || attempt === maxAttempts) {
      throw new Error(`NAS 다운로드 작업 생성에 실패했습니다(${describeSynoError(data.error, res.status)}). Download Station이 설치/활성화되어 있는지 확인해주세요.`);
    }
    await new Promise(resolve => setTimeout(resolve, attempt * 1000));
    await dsmEnsureFolder(nasUrl, sid, destinationFolder).catch(() => {});
  }
}

type DownloadTaskInfo = { id: string; status: string; title: string };

// create가 작업 id를 안 돌려주는 DSM 버전도 있어서, 등록해둔 Blob URL(uri)로 작업 목록에서
// 직접 찾음 — Blob URL은 매 업로드마다 임의 접미사가 붙어 고유하므로 안전하게 매칭됨.
// title은 Download Station이 실제로 저장한 파일명(폴더 안에서 "전/후"를 비교해 새 파일을
// 추측하면 같은 폴더에 여러 파일이 동시에 들어올 때 — 예: 전체 촬영본 병렬 업로드 — 서로
// 다른 요청이 남이 받은 파일을 자기 것으로 착각할 수 있어서, 대신 이 title을 그대로 씀.
async function dsmFindDownloadTaskByUri(nasUrl: string, sid: string, uri: string): Promise<DownloadTaskInfo | null> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.DownloadStation.Task');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.DownloadStation.Task', version: String(api.maxVersion), method: 'list',
    additional: 'detail', _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ tasks: { id: string; title: string; status: string; additional?: { detail?: { uri?: string } } }[] }>;
  if (!data.success) return null;
  const match = data.data.tasks.find(t => t.additional?.detail?.uri === uri);
  return match ? { id: match.id, status: match.status, title: match.title } : null;
}

async function dsmDeleteDownloadTask(nasUrl: string, sid: string, taskId: string): Promise<void> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.DownloadStation.Task');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.DownloadStation.Task', version: String(api.maxVersion), method: 'delete',
    id: taskId, force_complete: 'false', _sid: sid,
  }).toString();
  await fetch(url, { cache: 'no-store' }).catch(() => {});
}

// 다운로드 작업이 끝날 때까지 짧은 간격으로 상태만 확인함 — 실제 파일 전송 중인 긴
// 연결을 직접 들고 있는 게 아니라 매번 작은 JSON 요청 하나만 보내므로 중간에 끊길 일이
// 없음. maxDuration(300초)보다 여유를 둔 시간만 기다리고, 그래도 안 끝나면 포기함.
async function dsmWaitForDownloadTask(nasUrl: string, sid: string, uri: string, timeoutMs = 250_000, intervalMs = 3000): Promise<DownloadTaskInfo> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const task = await dsmFindDownloadTaskByUri(nasUrl, sid, uri);
    if (task) {
      if (task.status === 'error') throw new Error('NAS가 Blob에서 파일을 받아오는 중 오류가 발생했습니다(Download Station 작업 실패).');
      if (task.status === 'finished') return task;
    }
    if (Date.now() >= deadline) throw new Error('NAS 다운로드가 제한 시간 안에 끝나지 않았습니다. 연결이 느리거나 Download Station이 멈춘 것 같습니다.');
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
}

export async function dsmRenameFile(nasUrl: string, sid: string, path: string, newName: string): Promise<void> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Rename');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.Rename', version: String(api.maxVersion), method: 'rename',
    path, name: newName, _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<unknown>;
  if (!data.success) throw new Error(`NAS 파일 이름 변경에 실패했습니다(${describeSynoError(data.error, res.status)}).`);
}

// 파일 하나를 NAS로 보냄. 예전엔 Vercel 함수가 Blob에서 받은 바이트를 NAS로 그대로
// 흘려보냈는데(스트리밍 중계), 전송에 몇 분씩 걸리는 큰 파일에서 "fetch failed: other
// side closed"로 매번 비슷한 시점에 끊겼음 — Vercel 쪽 outbound 연결 자체에 일정 시간이
// 지나면 끊기는 제한이 있는 것으로 보이고(maxDuration을 늘려도 소용없었음), 재시도도
// 전체 파일을 처음부터 다시 보내야 해서 같은 벽에 또 부딪힘. 그래서 Vercel 함수가 파일을
// 들고 있지 않고 NAS가 Blob URL에서 직접 받아오게(Download Station) 바꿈 — 실제 전송은
// NAS 자신의 네트워크로 진행되므로 Vercel의 연결 시간 제한과 전혀 무관해짐. 이 함수는
// 다운로드 작업을 등록하고 끝날 때까지 짧게짧게 상태만 확인한 뒤, 받은 파일의 이름을
// Download Station이 붙인 임시 이름에서 우리가 쓰는 규칙(destFilename)으로 바꿈.
export async function dsmRelayFromBlobViaDownloadStation(
  nasUrl: string, sid: string, folder: string, blobUrl: string, destFilename: string,
): Promise<void> {
  // DownloadStation 전용으로 따로 로그인해봤더니(session='DownloadStation') DSM
  // 로그 센터에 아무 기록도 안 남기고 code 405로 튕겨서(자격 증명 확인 단계까지도
  // 못 간 것으로 보임), 애초에 "세션이 다른 앱 소속이라 권한 없음"이 아니라 그냥
  // "이 계정이 Download Station을 쓸 권한이 없었다"는 뜻으로 보임(code 105) —
  // 이제 계정에 관리자 권한을 줬으니 기존 FileStation 세션 하나로 충분함.
  await dsmEnsureFolder(nasUrl, sid, folder);
  await dsmCreateDownloadTask(nasUrl, sid, blobUrl, folder);
  const task = await dsmWaitForDownloadTask(nasUrl, sid, blobUrl);
  await dsmRenameFile(nasUrl, sid, `${folder}/${task.title}`, destFilename);
  await dsmDeleteDownloadTask(nasUrl, sid, task.id);
}

// 예약자 한 명의 모든 파일(촬영/보정/최종)이 공통으로 들어있는 최상위 폴더 — 예약일시_이름_
// 전화번호. 이 폴더 하나만 옮기면 그 아래 전부(촬영/보정/최종)가 같이 따라가므로, 예약자명/
// 전화번호/예약시간이 바뀌었을 때 NAS 폴더를 맞춰주는 기능도 이 폴더 하나만 다루면 됨.
export function reservationRootFolder(baseFolder: string, reservationDate: string, reservationLabel: string, representativeName: string, phone: string): string {
  return `${baseFolder}/${reservationDate}/${reservationLabel}_${sanitizeSegment(representativeName)}_${sanitizeSegment(phone)}`;
}

// 설정된 폴더 아래에 예약일(YYYY-MM-DD) 폴더, 그 아래에 예약자별 폴더(예약일시_이름_전화번호)를
// 둠. 촬영 원본(kind='raw')은 그 아래에 "촬영" 폴더를 두고, 전체(mode='folder')는 그 안의
// "전체 촬영본" 폴더를 씀. 보정PSD(kind='psd')와 인화PSD(kind='print')는 같은 "보정" 폴더를
// 쓰되 파일명 접두사(보정_/인화_)로만 구분함. 최종JPG(kind='final')는 보정 폴더보다 한 단계
// 위, 예약자 폴더(reservationFolder) 바로 아래에 최종_ 파일로 저장함. 업로드/삭제/다운로드
// 모두 같은 규칙으로 폴더를 찾아야 해서 공통 함수로 뺌.
export function resolveTargetFolder(baseFolder: string, reservationDate: string, reservationLabel: string, representativeName: string, phone: string, kind: 'raw' | 'psd' | 'print' | 'final', mode: 'select' | 'folder') {
  const reservationFolder = reservationRootFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone);
  const shootFolder = `${reservationFolder}/촬영`;
  const retouchFolder = `${reservationFolder}/보정`;
  const targetFolder =
    kind === 'raw' ? (mode === 'folder' ? `${shootFolder}/전체 촬영본` : shootFolder) :
    kind === 'psd' || kind === 'print' ? retouchFolder : reservationFolder;
  const shareFolder = kind === 'raw' ? shootFolder : kind === 'psd' || kind === 'print' ? retouchFolder : reservationFolder;
  return { targetFolder, shareFolder };
}

// 최종JPG(인화 완료본)는 방문자가 /expo에서, 스태프가 "사진 확인"에서 같은 사진을 반복
// 조회하는 경우가 많아, NAS(가정/사무실 회선이라 느림)를 매번 다시 거치지 않도록 Vercel
// Blob에 캐시해둠. RAW/PSD 등 다른 종류는 한 번 올리면 그 후로는 거의 다시 안 받아보는
// 파일이라 캐싱 대상이 아니고 용량만 두 배로 먹으므로 여기 넣지 않음.
const FINAL_PHOTO_CACHE_PREFIX = 'final-photo-cache/';
export const FINAL_PHOTO_CACHE_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 최근 3일치만

function finalPhotoCacheKey(nasPath: string): string {
  return `${FINAL_PHOTO_CACHE_PREFIX}${nasPath.replace(/^\/+/, '')}`;
}

// 캐시에 있고 3일 이내면 그 Blob URL만 돌려줌(바이트는 안 받음) — 호출하는 쪽이 이 URL로
// 클라이언트를 바로 리다이렉트시키면, 캐시 적중분은 우리 Vercel 함수를 거치지 않고 Blob에서
// 직접 받아가게 되어 Fast Origin Transfer 사용량이 안 쌓임(반복 조회가 훨씬 많아서 효과가 큼).
// 없거나 오래됐으면 null.
export async function finalPhotoCacheUrl(nasPath: string): Promise<string | null> {
  try {
    const info = await head(finalPhotoCacheKey(nasPath));
    if (Date.now() - info.uploadedAt.getTime() > FINAL_PHOTO_CACHE_TTL_MS) return null;
    return info.url;
  } catch {
    return null;
  }
}

// NAS에서 방금 받아온 내용을 캐시에 적어둠(이미 있던 캐시는 덮어씀 — allowOverwrite).
// 캐시 쓰기가 실패해도 사용자에게 보여줄 사진은 이미 받은 뒤라 조용히 무시.
export async function writeFinalPhotoCache(nasPath: string, buffer: ArrayBuffer, contentType: string): Promise<void> {
  await put(finalPhotoCacheKey(nasPath), Buffer.from(buffer), {
    access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType,
  }).catch(() => {});
}

// 3일 지난 캐시를 실제로 지워서 용량이 계속 쌓이지 않게 함 — 캐시는 읽을 때 날짜만 확인하고
// 안 지우므로(다시 안 보는 사진은 영영 안 지워짐), 하루 한 번 크론(vercel.json)이 이걸 불러야 함.
export async function cleanupFinalPhotoCache(): Promise<{ checked: number; deleted: number }> {
  let checked = 0;
  let deleted = 0;
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: FINAL_PHOTO_CACHE_PREFIX, cursor, limit: 1000 });
    checked += page.blobs.length;
    const stale = page.blobs.filter(b => Date.now() - b.uploadedAt.getTime() > FINAL_PHOTO_CACHE_TTL_MS);
    if (stale.length > 0) {
      await del(stale.map(b => b.url));
      deleted += stale.length;
    }
    cursor = page.cursor;
  } while (cursor);
  return { checked, deleted };
}

// nas-upload-blob-token/nas-upload-blob이 NAS 중계용으로 임시로 올리는 파일은 보통 중계가
// 끝나자마자(nas-upload-blob의 finally) 곧바로 지워짐 — 그런데 중간에 함수가 죽으면(예:
// 메모리 부족으로 강제 종료) 그 finally가 아예 실행되지 못해 Blob에 그대로 남음. 이런
// 건 final-photo-cache/ 접두사가 없는 블롭 전부가 후보라 거기서 final-photo-cache/만 뺀
// 나머지 중 한 시간 넘게 남아있는 것만 지움(정상 진행 중인 업로드는 보통 몇 분 안에 끝남).
const ORPHANED_UPLOAD_TTL_MS = 60 * 60 * 1000; // 1시간
export async function cleanupOrphanedUploadBlobs(): Promise<{ checked: number; deleted: number }> {
  let checked = 0;
  let deleted = 0;
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000 });
    const candidates = page.blobs.filter(b => !b.pathname.startsWith(FINAL_PHOTO_CACHE_PREFIX));
    checked += candidates.length;
    const stale = candidates.filter(b => Date.now() - b.uploadedAt.getTime() > ORPHANED_UPLOAD_TTL_MS);
    if (stale.length > 0) {
      await del(stale.map(b => b.url));
      deleted += stale.length;
    }
    cursor = page.cursor;
  } while (cursor);
  return { checked, deleted };
}
