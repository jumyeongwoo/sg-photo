import { NextResponse } from 'next/server';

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
  if (!data.success) throw new Error(`NAS 로그인에 실패했습니다(code ${data.error.code}). 계정 정보를 확인해주세요.`);
  return data.data.sid;
}

async function dsmLogout(nasUrl: string, sid: string) {
  const url = new URL('/webapi/auth.cgi', nasUrl);
  url.search = new URLSearchParams({ api: 'SYNO.API.Auth', version: '6', method: 'logout', session: 'FileStation', _sid: sid }).toString();
  await fetch(url, { cache: 'no-store' }).catch(() => {});
}

async function dsmUpload(nasUrl: string, sid: string, folder: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('api', 'SYNO.FileStation.Upload');
  form.append('version', '2');
  form.append('method', 'upload');
  form.append('path', folder);
  form.append('create_parents', 'true');
  form.append('overwrite', 'true');
  form.append('file', file, file.name);
  const url = new URL('/webapi/entry.cgi', nasUrl);
  url.searchParams.set('_sid', sid);
  const res = await fetch(url, { method: 'POST', body: form });
  const data = (await res.json()) as SynoResponse<unknown>;
  if (!data.success) throw new Error(`NAS 업로드에 실패했습니다(code ${data.error.code}). 폴더 경로/권한을 확인해주세요.`);
  return `${folder}/${file.name}`;
}

async function dsmCreateShareLink(nasUrl: string, sid: string, path: string): Promise<string> {
  const url = new URL('/webapi/entry.cgi', nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.Sharing', version: '3', method: 'create',
    path: JSON.stringify([path]), _sid: sid,
  }).toString();
  const res = await fetch(url, { method: 'POST', cache: 'no-store' });
  const data = (await res.json()) as SynoResponse<{ links: { url: string }[] }>;
  if (!data.success || !data.data.links?.[0]?.url) throw new Error('NAS 공유 링크 생성에 실패했습니다.');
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
  if (!(file instanceof File)) {
    return NextResponse.json({ error: '업로드할 파일이 없습니다.' }, { status: 400 });
  }

  const folder = kind === 'final' ? process.env.STUDIO_SHINGU_NAS_FINAL_FOLDER : process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!folder) {
    return NextResponse.json({ error: `NAS 업로드 폴더(${kind === 'final' ? 'STUDIO_SHINGU_NAS_FINAL_FOLDER' : 'STUDIO_SHINGU_NAS_RAW_FOLDER'})가 설정되지 않았습니다.` }, { status: 500 });
  }

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    const path = await dsmUpload(nasUrl, sid, folder, file);
    const url = await dsmCreateShareLink(nasUrl, sid, path);
    return NextResponse.json({ path, url });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'NAS 업로드 중 알 수 없는 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
