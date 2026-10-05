import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

type SynoError = { code: number; [key: string]: unknown };
type SynoResponse<T> = { success: true; data: T } | { success: false; error: SynoError };

// NAS가 code 숫자 말고 추가 필드(어떤 경로/사유 때문에 막혔는지 등)를 같이 보내주는 경우가
// 있는데, 필드 이름이 뭔지 미리 알 수 없어서(errors일 수도, 다른 이름일 수도 있음) 짐작하지
// 않고 error 객체 전체를 그대로 보여줌.
function describeSynoError(error: SynoError, httpStatus?: number): string {
  const status = httpStatus !== undefined ? `http=${httpStatus}, ` : '';
  return `${status}code ${error.code}, raw=${JSON.stringify(error)}`;
}

// fetch() 자체가 실패하면(DNS 실패, 연결 거부, TLS 인증서 오류, 타임아웃 등) Node가
// 그냥 "fetch failed"만 던지고 실제 원인은 err.cause에 숨겨둠 — 사용자가 원인을 알 수
// 있도록 cause까지 메시지에 포함시킴(우리가 직접 던진 에러에는 cause가 없어 그대로 노출됨).
function describeError(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: unknown }).cause;
    const causeText = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : undefined;
    return causeText ? `${err.message}: ${causeText}` : err.message;
  }
  return 'NAS 업로드 중 알 수 없는 오류가 발생했습니다.';
}

function sanitizeSegment(value: string): string {
  const cleaned = value.trim().replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '');
  return cleaned || '미상';
}

function extOf(filename: string): string {
  const m = /\.[^./\\]+$/.exec(filename);
  return m ? m[0] : '';
}

function timestampForFilename(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00';
  return `${get('year')}${get('month')}${get('day')}_${get('hour')}${get('minute')}${get('second')}`;
}

const kstDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
// 클라이언트가 보낸 예약일(YYYY-MM-DD)을 쓰되, 형식이 이상하면(비정상 입력 방지 포함) 오늘 날짜(KST)로 대체.
function resolveDateFolder(value: string): string {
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
function resolveDateTimeLabel(value: string): string {
  return /^\d{8}_\d{4}$/.test(value) ? value : nowDateTimeLabel();
}

async function dsmLogin(nasUrl: string, account: string, password: string): Promise<string> {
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

async function dsmLogout(nasUrl: string, sid: string) {
  const url = new URL('/webapi/auth.cgi', nasUrl);
  url.search = new URLSearchParams({ api: 'SYNO.API.Auth', version: '6', method: 'logout', session: 'FileStation', _sid: sid }).toString();
  await fetch(url, { cache: 'no-store' }).catch(() => {});
}

// webapi/entry.cgi로 아무 API나 바로 호출 가능하다고 가정했던 게 잘못이었음 — API마다 실제
// 등록된 경로/최대 버전이 다를 수 있어, SYNO.API.Info로 먼저 조회해서 그 경로/버전을 써야 함
// (다른 Synology 클라이언트 라이브러리들도 이렇게 동작함).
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

// 올릴 폴더에 이미 파일이 몇 개 있는지 세어서, 이번에 올리는 파일들의 번호를 그 다음부터 이어가기
// 위함. 하위 폴더(예: "전체 촬영본")는 파일이 아니므로 세지 않음. 폴더가 아직 없으면(첫 업로드) 0건으로 봄.
async function dsmCountFiles(nasUrl: string, sid: string, folder: string): Promise<number> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(api.maxVersion), method: 'list',
    folder_path: folder, _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ files: { isdir: boolean }[] }>;
  if (!data.success) return 0; // 폴더가 없거나 비어있으면 0건으로 취급(첫 업로드).
  return data.data.files.filter(f => !f.isdir).length;
}

// 업로드한 파일을 통째로 삭제(초기화)할 때 쓰기 위해, 폴더 안 파일들의 실제 NAS 경로를 모두 가져옴.
async function dsmListFilePaths(nasUrl: string, sid: string, folder: string): Promise<string[]> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.List');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.List', version: String(api.maxVersion), method: 'list',
    folder_path: folder, _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ files: { path: string; isdir: boolean }[] }>;
  if (!data.success) return [];
  return data.data.files.filter(f => !f.isdir).map(f => f.path);
}

async function dsmUpload(nasUrl: string, sid: string, folder: string, file: File, destFilename: string, signal?: AbortSignal): Promise<void> {
  const form = new FormData();
  form.append('api', 'SYNO.FileStation.Upload');
  form.append('version', '2');
  form.append('method', 'upload');
  form.append('path', folder);
  form.append('create_parents', 'true');
  form.append('overwrite', 'true');
  form.append('file', file, destFilename);
  const url = new URL('/webapi/entry.cgi', nasUrl);
  url.searchParams.set('_sid', sid);
  const res = await fetch(url, { method: 'POST', body: form, signal });
  const data = (await res.json()) as SynoResponse<unknown>;
  if (!data.success) throw new Error(`NAS 업로드에 실패했습니다(${describeSynoError(data.error)}). 폴더 경로/권한을 확인해주세요.`);
}

// 삭제는 비동기 작업임(method='delete'는 즉시 응답하지만 실제로는 아무 일도 안 일어남) —
// method='start'로 작업을 시작해 taskid를 받고, method='status'로 finished가 될 때까지
// 확인해야 실제로 지워짐(최대 약 20초, 0.5초 간격 확인).
//
// start를 multipart/form-data POST로 보내면 code 115("Not allowed to upload a file")로
// 실패함 — 실제 파일이 없는데도 entry.cgi가 멀티파트 요청을 업로드로 오인하는 것으로 보임.
// 공식 synology-api 파이썬 패키지 소스(pip로 내려받아 확인)를 보면 Delete.start/Sharing.create
// 둘 다 파일을 보내지 않는 일반 쿼리 파라미터 GET 요청으로 호출함 — 그 방식으로 맞춤.
async function dsmDeleteFiles(nasUrl: string, sid: string, paths: string[]): Promise<void> {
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

async function dsmCreateShareLink(nasUrl: string, sid: string, path: string): Promise<string> {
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

// 설정된 폴더 아래에 예약일(YYYY-MM-DD) 폴더, 그 아래에 예약자별 폴더(예약일시_이름_전화번호)를
// 둠. 촬영 원본(kind='raw')은 그 아래에 "촬영" 폴더를 두고, 전체(mode='folder')는 그 안의
// "전체 촬영본" 폴더를 씀. 보정 최종본(kind='final')은 예약자 폴더를 그대로 씀. 업로드(POST)와
// 파일 삭제(DELETE) 모두 같은 규칙으로 폴더를 찾아야 해서 공통 함수로 뺌.
function resolveTargetFolder(baseFolder: string, reservationDate: string, reservationLabel: string, representativeName: string, phone: string, kind: 'raw' | 'final', mode: 'select' | 'folder') {
  const reservationFolder = `${baseFolder}/${reservationDate}/${reservationLabel}_${sanitizeSegment(representativeName)}_${sanitizeSegment(phone)}`;
  const shootFolder = `${reservationFolder}/촬영`;
  const targetFolder = kind === 'raw' ? (mode === 'folder' ? `${shootFolder}/전체 촬영본` : shootFolder) : reservationFolder;
  const shareFolder = kind === 'raw' ? shootFolder : reservationFolder;
  return { targetFolder, shareFolder };
}

export async function POST(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다. Vercel 환경변수(STUDIO_SHINGU_NAS_URL / STUDIO_SHINGU_NAS_ACCOUNT / STUDIO_SHINGU_NAS_PASSWORD / STUDIO_SHINGU_NAS_RAW_FOLDER)를 먼저 등록해주세요.' }, { status: 500 });
  }

  const formData = await req.formData();
  const files = formData.getAll('files').filter((f): f is File => f instanceof File);
  const kind = formData.get('kind') === 'final' ? 'final' : 'raw';
  const mode = formData.get('mode') === 'folder' ? 'folder' : 'select';
  const representativeName = String(formData.get('representative_name') || '');
  const phone = String(formData.get('phone') || '');
  const reservationDate = resolveDateFolder(String(formData.get('reservation_date') || ''));
  const reservationLabel = resolveDateTimeLabel(String(formData.get('reservation_label') || ''));
  if (files.length === 0) {
    return NextResponse.json({ error: '업로드할 파일이 없습니다.' }, { status: 400 });
  }
  if (!representativeName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 만들 수 없습니다.' }, { status: 400 });
  }

  const baseFolder = kind === 'final' ? process.env.STUDIO_SHINGU_NAS_FINAL_FOLDER : process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: `NAS 업로드 폴더(${kind === 'final' ? 'STUDIO_SHINGU_NAS_FINAL_FOLDER' : 'STUDIO_SHINGU_NAS_RAW_FOLDER'})가 설정되지 않았습니다.` }, { status: 500 });
  }

  // 날짜/예약자 폴더는 없으면 자동 생성되고(create_parents), 이미 있으면 그대로 재사용됨.
  // 셀렉(mode='select')은 "원본_YYYYMMDD_HHMMSS_순번", 전체(mode='folder')는 "순번"만,
  // 보정 최종본(kind='final')은 "최종_순번"으로 저장.
  const { targetFolder, shareFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);
  const batchTimestamp = timestampForFilename();
  const destFilenameFor = (seq: string, ext: string) => {
    if (kind === 'final') return `최종_${seq}${ext}`;
    if (mode === 'folder') return `${seq}${ext}`;
    return `원본_${batchTimestamp}_${seq}${ext}`;
  };

  let sid: string | null = null;
  // 업로드 도중 취소되면, 지금까지 이번 요청으로 올라간 파일들만 다시 지움(기존 파일은 그대로 둠).
  const uploadedPaths: string[] = [];
  try {
    sid = await dsmLogin(nasUrl, account, password);
    const existingCount = await dsmCountFiles(nasUrl, sid, targetFolder);
    for (let i = 0; i < files.length; i++) {
      if (req.signal.aborted) throw new DOMException('업로드가 취소되었습니다.', 'AbortError');
      const file = files[i];
      const seq = String(existingCount + i + 1).padStart(3, '0');
      const destFilename = destFilenameFor(seq, extOf(file.name));
      await dsmUpload(nasUrl, sid, targetFolder, file, destFilename, req.signal);
      uploadedPaths.push(`${targetFolder}/${destFilename}`);
    }
    const count = existingCount + files.length;
    const url = await dsmCreateShareLink(nasUrl, sid, shareFolder);
    return NextResponse.json({ path: targetFolder, url, count });
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    if (aborted && sid) {
      try { await dsmDeleteFiles(nasUrl, sid, uploadedPaths); } catch { /* 롤백 실패해도 취소 자체는 알려줘야 함 */ }
    }
    if (aborted) return NextResponse.json({ error: '업로드가 취소되어 올라간 파일을 삭제했습니다.' }, { status: 499 });
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}

// 이미 올라간 파일을 전부 삭제(업로드 초기화)하기 위함 — 셀렉/전체 중 고른 쪽 폴더의 파일만 지움.
export async function DELETE(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    kind?: string; mode?: string; representative_name?: string; phone?: string;
    reservation_date?: string; reservation_label?: string;
  } | null;
  const kind = body?.kind === 'final' ? 'final' : 'raw';
  const mode = body?.mode === 'folder' ? 'folder' : 'select';
  const representativeName = String(body?.representative_name || '');
  const phone = String(body?.phone || '');
  const reservationDate = resolveDateFolder(String(body?.reservation_date || ''));
  const reservationLabel = resolveDateTimeLabel(String(body?.reservation_label || ''));
  if (!representativeName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 찾을 수 없습니다.' }, { status: 400 });
  }

  const baseFolder = kind === 'final' ? process.env.STUDIO_SHINGU_NAS_FINAL_FOLDER : process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: `NAS 업로드 폴더(${kind === 'final' ? 'STUDIO_SHINGU_NAS_FINAL_FOLDER' : 'STUDIO_SHINGU_NAS_RAW_FOLDER'})가 설정되지 않았습니다.` }, { status: 500 });
  }
  const { targetFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    const paths = await dsmListFilePaths(nasUrl, sid, targetFolder);
    await dsmDeleteFiles(nasUrl, sid, paths);
    return NextResponse.json({ deleted: paths.length });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
