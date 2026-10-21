import { NextResponse } from 'next/server';
import {
  type SynoResponse, describeSynoError, describeError, resolveDateFolder, resolveDateTimeLabel,
  dsmLogin, dsmLogout, dsmQueryApiInfo, dsmListFilePaths, resolveTargetFolder, filenamePrefixFor,
  printCategoryFromFilename,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 촬영 원본(셀렉)을 폴더 공유 링크가 아니라 실제 파일로 바로 내려주기 위함. SYNO.FileStation.Download는
// path를 하나만 주면 그 파일 그대로, 여러 개를 JSON 배열로 주면 NAS가 서버에서 알아서 압축(zip)해서
// 내려줌(DSM File Station 자체 동작 — 별도로 압축 처리를 할 필요 없음).
//
// 응답을 arrayBuffer()로 통째로 메모리에 모았다가 보내면, NAS가 다 보낼 때까지(큰 zip이면
// 꽤 걸림) 클라이언트는 첫 바이트도 못 받고 기다려야 함 — res.body 스트림을 그대로
// NextResponse에 넘겨서 받는 즉시 클라이언트로 흘려보내도록 바꿈.
async function dsmDownloadFiles(nasUrl: string, sid: string, paths: string[]): Promise<{ body: ReadableStream<Uint8Array>; contentType: string; filename: string }> {
  const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Download');
  const url = new URL(`/webapi/${api.path}`, nasUrl);
  url.search = new URLSearchParams({
    api: 'SYNO.FileStation.Download', version: String(api.maxVersion), method: 'download',
    path: JSON.stringify(paths), mode: 'download', _sid: sid,
  }).toString();
  const res = await fetch(url, { cache: 'no-store' });
  const contentType = res.headers.get('content-type') || '';
  // 성공하면 바이너리(파일 또는 zip)가 그대로 오고, 실패하면 평소처럼 JSON 에러가 옴.
  if (contentType.includes('application/json')) {
    const data = (await res.json()) as SynoResponse<unknown>;
    if (!data.success) throw new Error(`NAS 다운로드에 실패했습니다(${describeSynoError(data.error, res.status)}).`);
    throw new Error('NAS 다운로드에 실패했습니다(예상치 못한 응답).');
  }
  if (!res.body) throw new Error('NAS 다운로드 응답에 내용이 없습니다.');
  const disposition = res.headers.get('content-disposition') || '';
  const match = /filename\*?=(?:UTF-8''|")?([^";]+)"?/i.exec(disposition);
  const fallbackName = paths.length === 1 ? (paths[0].split('/').pop() || '다운로드') : '다운로드.zip';
  const filename = match ? decodeURIComponent(match[1]) : fallbackName;
  return { body: res.body, contentType: contentType || 'application/octet-stream', filename };
}

// 보정 카드의 "원본 다운로드(셀렉)" 버튼이 바로 이 주소로 이동(a 태그)해서 다운로드를 받음.
export async function GET(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const { searchParams } = new URL(req.url);
  const kindParam = searchParams.get('kind');
  const kind = kindParam === 'psd' ? 'psd' : kindParam === 'print' ? 'print' : kindParam === 'final' ? 'final' : 'raw';
  const mode = searchParams.get('mode') === 'folder' ? 'folder' : 'select';
  const representativeName = searchParams.get('representative_name') || '';
  const phone = searchParams.get('phone') || '';
  const reservationDate = resolveDateFolder(searchParams.get('reservation_date') || '');
  const reservationLabel = resolveDateTimeLabel(searchParams.get('reservation_label') || '');
  // 다운로드 모달에서 파일 하나만 받고 싶을 때 지정 — 경로 조작 방지로 슬래시가 섞인 값은 거부.
  const file = searchParams.get('file');
  // 인화PSD/최종JPG를 인화 구분(4x6/A4/여권신분증 등)별로만 받고 싶을 때 지정 — 파라미터 자체가
  // 없으면 필터링 없이 전부, 빈 문자열로라도 명시돼 있으면 "구분 없이 올라간 옛 파일만"로 봄.
  const hasCategory = searchParams.has('category');
  const category = searchParams.get('category') || '';
  if (!representativeName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 찾을 수 없습니다.' }, { status: 400 });
  }
  if (file && (file.includes('/') || file.includes('\\'))) {
    return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 400 });
  }

  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }
  const { targetFolder } = resolveTargetFolder(baseFolder, reservationDate, reservationLabel, representativeName, phone, kind, mode);

  let sid: string | null = null;
  try {
    sid = await dsmLogin(nasUrl, account, password);
    // 파일을 지정했으면 그 파일 하나만, 아니면 보정PSD/인화PSD가 같은 "보정" 폴더를 쓰므로
    // 접두사로 걸러서 폴더 안 전체를 내려감(여러 개면 NAS가 알아서 zip으로 묶어줌). category까지
    // 지정했으면(인화PSD/최종JPG만 해당) 그 구분으로 한 번 더 걸러서 해당 구분 파일만 내려줌.
    const prefix = filenamePrefixFor(kind);
    let paths = file ? [`${targetFolder}/${file}`] : await dsmListFilePaths(nasUrl, sid, targetFolder, prefix);
    if (!file && hasCategory) {
      paths = paths.filter(p => printCategoryFromFilename(p.split('/').pop() || '', prefix || '') === category);
    }
    if (paths.length === 0) {
      return NextResponse.json({ error: '다운로드할 파일이 없습니다.' }, { status: 404 });
    }
    const { body, contentType, filename } = await dsmDownloadFiles(nasUrl, sid, paths);
    return new NextResponse(body, {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  } finally {
    if (sid) await dsmLogout(nasUrl, sid);
  }
}
