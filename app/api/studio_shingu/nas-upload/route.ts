import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

type SynoResponse<T> = { success: true; data: T } | { success: false; error: { code: number } };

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
  if (!data.success) throw new Error(`NAS 로그인에 실패했습니다(code ${data.error.code}). 계정 정보를 확인해주세요.`);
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
  if (!data.success) throw new Error(`NAS 업로드에 실패했습니다(code ${data.error.code}). 폴더 경로/권한을 확인해주세요.`);
}

// 취소 시 이미 올라간 파일들을 되돌리기 위한 삭제. 여러 경로를 한 번에 지울 때는 JSON 배열로 넘김
// (공유 링크 생성(create)의 path는 문자열 하나라 다르지만, 삭제는 여러 경로를 받는 게 일반적인 동작).
async function dsmDeleteFiles(nasUrl: string, sid: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Delete');
  const form = new FormData();
  form.append('api', 'SYNO.FileStation.Delete');
  form.append('version', String(api.maxVersion));
  form.append('method', 'delete');
  form.append('path', JSON.stringify(paths));
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.searchParams.set('_sid', sid);
  await fetch(url, { method: 'POST', body: form }).catch(() => {});
}

async function dsmCreateShareLink(nasUrl: string, sid: string, path: string): Promise<string> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Sharing');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.Sharing', version: String(api.maxVersion), method: 'create',
    path, _sid: sid,
  }).toString();
  const res = await fetch(url, { method: 'POST', cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ links: { url: string }[] }>;
  // 경로 형식/엔드포인트 자동 조회 두 가지 수정으로도 안 고쳐져서, 다음 실패 시 원인을
  // 바로 알 수 있도록 실제 조회된 경로/버전까지 에러 메시지에 남김.
  if (!data.success) throw new Error(`NAS 공유 링크 생성에 실패했습니다(code ${data.error.code}, path=${api.path}, version=${api.maxVersion}).`);
  if (!data.data.links?.[0]?.url) throw new Error('NAS 공유 링크 생성에 실패했습니다(링크가 비어 있음).');
  return data.data.links[0].url;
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

  // 설정된 폴더 아래에 예약일(YYYY-MM-DD) 폴더, 그 아래에 예약자별 폴더(예약일시_이름_전화번호)를
  // 둠. 날짜/예약자 폴더는 없으면 자동 생성되고(create_parents), 이미 있으면 그대로 재사용됨.
  //
  // 촬영 원본(kind='raw')은 그 아래에 "촬영" 폴더를 두고:
  //  - 셀렉(mode='select', 직접 고른 파일들): 촬영/ 바로 밑에 "원본_YYYYMMDD_HHMMSS_순번"
  //  - 전체(mode='folder', 폴더째로): 촬영/전체 촬영본/ 밑에 "순번"만
  // 보정 최종본(kind='final')은 예약자 폴더 바로 밑에 "최종_순번"으로 저장.
  const reservationFolder = `${baseFolder}/${reservationDate}/${reservationLabel}_${sanitizeSegment(representativeName)}_${sanitizeSegment(phone)}`;
  const shootFolder = `${reservationFolder}/촬영`;
  const targetFolder = kind === 'raw' ? (mode === 'folder' ? `${shootFolder}/전체 촬영본` : shootFolder) : reservationFolder;
  const shareFolder = kind === 'raw' ? shootFolder : reservationFolder;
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
    if (aborted && sid) await dsmDeleteFiles(nasUrl, sid, uploadedPaths);
    if (aborted) return NextResponse.json({ error: '업로드가 취소되어 올라간 파일을 삭제했습니다.' }, { status: 499 });
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
