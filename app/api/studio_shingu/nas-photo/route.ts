import { NextResponse } from 'next/server';
import {
  type SynoResponse, describeSynoError, describeError, resolveDateFolder, resolveDateTimeLabel,
  dsmQueryApiInfo, resolveTargetFolder, filenamePrefixFor, withNasSession,
  finalPhotoCacheUrl, writeFinalPhotoCache,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 30;

// 확장자로 image/* Content-Type을 직접 정함 — NAS가 돌려주는 content-type을 그대로 믿으면
// mode='download'일 때 종종 application/octet-stream으로 와서, <img> 태그는 바이트를 보고
// 알아서 그려주지만(관대함) 클릭해서 새 탭으로 직접 열 때는 브라우저가 "무슨 파일인지
// 모르겠다"며 다운로드를 띄워버리는 문제가 있었음.
function imageContentTypeFor(filename: string): string {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'heic' || ext === 'heif') return 'image/heic';
  return 'image/jpeg';
}

// "사진 확인" 모달의 <img>가 한 장씩 불러오는 주소 — nas-download는 여러 장이면 zip으로
// 묶어서 "다운로드"로 내려주지만, 여긴 지정한 파일 하나만 이미지 그대로 스트리밍해서
// <img> 태그/새 탭 클릭 둘 다 바로 보여지게(다운로드 아님) 함.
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

  try {
    // 최근 3일 이내에 같은 사진을 조회한 적이 있으면, 우리 서버가 그 바이트를 다시 받아서
    // 내려주지 않고(그러면 캐시가 있어도 매번 Vercel의 Fast Origin Transfer 사용량이 쌓임)
    // Blob의 공개 URL로 바로 리다이렉트시켜서 클라이언트가 Blob에서 직접 받게 함.
    const cachedUrl = await finalPhotoCacheUrl(path);
    if (cachedUrl) return NextResponse.redirect(cachedUrl, 307);

    const buffer = await withNasSession(nasUrl, account, password, async (sid) => {
      const api = await dsmQueryApiInfo(nasUrl, 'SYNO.FileStation.Download');
      const url = new URL(`/webapi/${api.path}`, nasUrl);
      url.search = new URLSearchParams({
        api: 'SYNO.FileStation.Download', version: String(api.maxVersion), method: 'download',
        path: JSON.stringify([path]), mode: 'download', _sid: sid,
      }).toString();
      const res = await fetch(url, { cache: 'no-store' });
      const resContentType = res.headers.get('content-type') || '';
      if (resContentType.includes('application/json')) {
        const data = (await res.json()) as SynoResponse<unknown>;
        const message = !data.success ? describeSynoError(data.error, res.status) : '예상치 못한 응답';
        throw new Error(`NAS 이미지 조회에 실패했습니다(${message}).`);
      }
      return res.arrayBuffer();
    });
    await writeFinalPhotoCache(path, buffer, imageContentTypeFor(file));
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': imageContentTypeFor(file),
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file)}`,
        'Cache-Control': 'private, max-age=60',
      },
    });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
