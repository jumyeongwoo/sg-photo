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

// 예약자별로 폴더를 나누고(이름_전화번호), 원본 카메라 파일명 대신 "원본/최종_날짜시간"으로
// 통일된 이름을 붙여 올림 — 보정/인화 담당자가 폴더만 봐도 누구 것인지 바로 알 수 있도록 함.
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

async function dsmUpload(nasUrl: string, sid: string, folder: string, file: File, destFilename: string): Promise<string> {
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
  const res = await fetch(url, { method: 'POST', body: form });
  const data = (await res.json()) as SynoResponse<unknown>;
  if (!data.success) throw new Error(`NAS 업로드에 실패했습니다(code ${data.error.code}). 폴더 경로/권한을 확인해주세요.`);
  return `${folder}/${destFilename}`;
}

// webapi/entry.cgi로 아무 API나 호출 가능하다고 가정했던 게 잘못이었음 — API마다 실제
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

async function dsmCreateShareLink(nasUrl: string, sid: string, path: string): Promise<string> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Sharing');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.Sharing', version: String(api.maxVersion), method: 'create',
    path, _sid: sid,
  }).toString();
  const res = await fetch(url, { method: 'POST', cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ links: { url: string }[] }>;
  if (!data.success) throw new Error(`NAS 공유 링크 생성에 실패했습니다(code ${data.error.code}).`);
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
  const file = formData.get('file');
  const kind = formData.get('kind') === 'final' ? 'final' : 'raw';
  const representativeName = String(formData.get('representative_name') || '');
  const phone = String(formData.get('phone') || '');
  const reservationDate = resolveDateFolder(String(formData.get('reservation_date') || ''));
  const reservationLabel = resolveDateTimeLabel(String(formData.get('reservation_label') || ''));
  if (!(file instanceof File)) {
    return NextResponse.json({ error: '업로드할 파일이 없습니다.' }, { status: 400 });
  }
  if (!representativeName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 만들 수 없습니다.' }, { status: 400 });
  }

  const baseFolder = kind === 'final' ? process.env.STUDIO_SHINGU_NAS_FINAL_FOLDER : process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: `NAS 업로드 폴더(${kind === 'final' ? 'STUDIO_SHINGU_NAS_FINAL_FOLDER' : 'STUDIO_SHINGU_NAS_RAW_FOLDER'})가 설정되지 않았습니다.` }, { status: 500 });
  }

  // 설정된 폴더 아래에 예약일(YYYY-MM-DD) 폴더, 그 아래에 예약자별 폴더
  // (예약일시_이름_전화번호)를 두고 그 안에 "원본/최종_날짜시간" 이름으로 저장.
  // 날짜/예약자 폴더는 없으면 자동 생성되고(create_parents), 이미 있으면 그대로 재사용됨(새로 안 만들고 건너뜀).
  const reservationFolder = `${baseFolder}/${reservationDate}/${reservationLabel}_${sanitizeSegment(representativeName)}_${sanitizeSegment(phone)}`;
  const destFilename = `${kind === 'final' ? '최종' : '원본'}_${timestampForFilename()}${extOf(file.name)}`;

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    const path = await dsmUpload(nasUrl, sid, reservationFolder, file, destFilename);
    const url = await dsmCreateShareLink(nasUrl, sid, path);
    return NextResponse.json({ path, url });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
