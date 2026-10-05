import { NextResponse } from 'next/server';
import {
  type SynoResponse, describeSynoError, describeError, resolveDateFolder, resolveDateTimeLabel,
  dsmLogin, dsmLogout, dsmQueryApiInfo, resolveTargetFolder, filenamePrefixFor,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 30;

// "사진 확인" 모달의 <img>가 한 장씩 불러오는 주소 — nas-download는 여러 장이면 zip으로
// 묶어서 "다운로드"로 내려주지만, 여긴 지정한 파일 하나만 이미지 그대로 스트리밍해서
// <img> 태그가 바로 렌더링할 수 있게 함.
export async function GET(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const { searchParams } = new URL(req.url);
  const representativeName = searchParams.get('representative_name') || '';
  const phone = searchParams.get('phone') || '';
  const reservationDate = resolveDateFolder(searchParams.get('reservation_date') || '');
  const reservationLabel = resolveDateTimeLabel(searchParams.get('reservation_label') || '');
  const file = searchParams.get('file') || '';
  const prefix = filenamePrefixFor('final') || '';
  // 경로 조작 방지 — 최종_ 접두사로 시작하고 슬래시가 없는 파일명만 허용(그 폴더 밖은 못 읽게).
  if (!representativeName || !file || !file.startsWith(prefix) || file.includes('/') || file.includes('\\')) {
    return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 400 });
  }

  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }
  const { targetFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, 'final', 'select');
  const path = `${targetFolder}/${file}`;

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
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
      const message = !data.success ? describeSynoError(data.error, res.status) : '예상치 못한 응답';
      return NextResponse.json({ error: `NAS 이미지 조회에 실패했습니다(${message}).` }, { status: 500 });
    }
    const buffer = await res.arrayBuffer();
    // Content-Disposition을 attachment로 줘도 <img> 태그는 무시하고 그대로 그려주므로 상관없음.
    return new NextResponse(buffer, {
      headers: { 'Content-Type': contentType || 'image/jpeg', 'Cache-Control': 'private, max-age=60' },
    });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
