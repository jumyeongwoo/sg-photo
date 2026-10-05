import { NextResponse } from 'next/server';
import {
  type SynoResponse, describeSynoError, describeError, resolveDateFolder, resolveDateTimeLabel,
  dsmLogin, dsmLogout, dsmQueryApiInfo, dsmListFilePaths, resolveTargetFolder, filenamePrefixFor,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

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

// 올릴 폴더에 이미 파일이 몇 개 있는지 세어서, 이번에 올리는 파일들의 번호를 그 다음부터 이어가기
// 위함. 하위 폴더(예: "전체 촬영본")는 파일이 아니므로 세지 않음. 폴더가 아직 없으면(첫 업로드) 0건으로 봄.
// 보정PSD/인화PSD는 "보정" 폴더를 함께 쓰므로, filenamePrefix를 주면 그 접두사(보정_/인화_)로
// 시작하는 파일만 세서 번호가 종류별로 따로 1부터 이어지게 함.
async function dsmCountFiles(nasUrl: string, sid: string, folder: string, filenamePrefix?: string): Promise<number> {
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

export async function POST(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다. Vercel 환경변수(STUDIO_SHINGU_NAS_URL / STUDIO_SHINGU_NAS_ACCOUNT / STUDIO_SHINGU_NAS_PASSWORD / STUDIO_SHINGU_NAS_RAW_FOLDER)를 먼저 등록해주세요.' }, { status: 500 });
  }

  const formData = await req.formData();
  const files = formData.getAll('files').filter((f): f is File => f instanceof File);
  const kindRaw = formData.get('kind');
  const kind = kindRaw === 'psd' ? 'psd' : kindRaw === 'print' ? 'print' : kindRaw === 'final' ? 'final' : 'raw';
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

  // 보정 쪽(psd/print/final)도 촬영 원본과 같은 예약자 폴더 밑에 하위 폴더로 들어가므로,
  // 베이스 폴더는 kind와 상관없이 항상 STUDIO_SHINGU_NAS_RAW_FOLDER 하나만 씀.
  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }

  // 날짜/예약자 폴더는 없으면 자동 생성되고(create_parents), 이미 있으면 그대로 재사용됨.
  // 셀렉(mode='select')은 "원본_YYYYMMDD_HHMMSS_순번", 전체(mode='folder')는 "순번"만, 보정PSD/
  // 인화PSD/최종JPG는 각각의 하위 폴더 안에 "보정_순번"/"인화_순번"/"최종_순번"으로 저장.
  const { targetFolder, shareFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);
  const batchTimestamp = timestampForFilename();
  const destFilenameFor = (seq: string, ext: string) => {
    if (kind === 'psd') return `보정_${seq}${ext}`;
    if (kind === 'print') return `인화_${seq}${ext}`;
    if (kind === 'final') return `최종_${seq}${ext}`;
    if (mode === 'folder') return `${seq}${ext}`;
    return `원본_${batchTimestamp}_${seq}${ext}`;
  };

  let sid: string | null = null;
  // 업로드 도중 취소되면, 지금까지 이번 요청으로 올라간 파일들만 다시 지움(기존 파일은 그대로 둠).
  const uploadedPaths: string[] = [];
  try {
    sid = await dsmLogin(nasUrl, account, password);
    const existingCount = await dsmCountFiles(nasUrl, sid, targetFolder, filenamePrefixFor(kind));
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
  const kind = body?.kind === 'psd' ? 'psd' : body?.kind === 'print' ? 'print' : body?.kind === 'final' ? 'final' : 'raw';
  const mode = body?.mode === 'folder' ? 'folder' : 'select';
  const representativeName = String(body?.representative_name || '');
  const phone = String(body?.phone || '');
  const reservationDate = resolveDateFolder(String(body?.reservation_date || ''));
  const reservationLabel = resolveDateTimeLabel(String(body?.reservation_label || ''));
  if (!representativeName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 찾을 수 없습니다.' }, { status: 400 });
  }

  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }
  const { targetFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    // 보정PSD/인화PSD는 같은 "보정" 폴더를 쓰므로, 접두사로 걸러야 서로 안 건드림.
    const paths = await dsmListFilePaths(nasUrl, sid, targetFolder, filenamePrefixFor(kind));
    await dsmDeleteFiles(nasUrl, sid, paths);
    return NextResponse.json({ deleted: paths.length });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
