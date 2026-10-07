import { NextResponse } from 'next/server';
import {
  type SynoResponse, describeSynoError, describeError, resolveDateFolder, resolveDateTimeLabel, sanitizeSegment,
  dsmLogin, dsmLogout, dsmQueryApiInfo, dsmListFilePaths, resolveTargetFolder, filenamePrefixFor,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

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

// 실제 업로드는 nas-upload-blob(+ 토큰 발급용 nas-upload-blob-token)이 맡음 — 브라우저가
// Vercel Blob에 직접 올린 뒤 그 URL만 서버로 넘겨서, 이 라우트가 올라가는 Vercel 서버리스
// 함수의 요청 본문 4.5MB 제한(RAW 파일 같은 큰 파일에서 걸림)을 피해감. 이 라우트는 이제
// 업로드한 파일을 지우는 것만 담당.

// 이미 올라간 파일을 전부 삭제(업로드 초기화)하기 위함 — 셀렉/전체 중 고른 쪽 폴더의 파일만 지움.
export async function DELETE(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    kind?: string; mode?: string; category?: string; representative_name?: string; phone?: string;
    reservation_date?: string; reservation_label?: string;
  } | null;
  const kind = body?.kind === 'psd' ? 'psd' : body?.kind === 'print' ? 'print' : body?.kind === 'final' ? 'final' : 'raw';
  const mode = body?.mode === 'folder' ? 'folder' : 'select';
  // 인화 구분별로 삭제할 때만 씀(예: 인화PSD/최종JPG의 "A4" 구분만 지우기) — 안 주면 그
  // kind의 파일을 전부 지움(기존 동작 그대로).
  const category = (kind === 'print' || kind === 'final') && body?.category ? sanitizeSegment(body.category) : undefined;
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
    const prefix = filenamePrefixFor(kind);
    let paths = await dsmListFilePaths(nasUrl, sid, targetFolder, prefix);
    if (category && prefix) {
      const categoryPrefix = `${prefix}${category}_`;
      paths = paths.filter(p => (p.split('/').pop() || '').startsWith(categoryPrefix));
    }
    await dsmDeleteFiles(nasUrl, sid, paths);
    return NextResponse.json({ deleted: paths.length });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
