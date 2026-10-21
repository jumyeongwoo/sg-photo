import { NextResponse } from 'next/server';
import {
  describeError, resolveDateFolder, resolveDateTimeLabel,
  dsmMergeReservationFolders, withNasSession,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 120;

// 일회성 점검/정리용 — 예약자명이 과거에 잘못 입력돼서(예: 오타, 잘못 붙은 호칭) 같은
// 예약인데 NAS 폴더가 두 개로 갈라진 경우를 하나로 합침. from 폴더의 내용(촬영/보정/최종
// 전부)을 into 폴더로 옮기고, 비어버린 from 폴더는 지움. UI에 연결되어 있지 않고 운영자가
// 직접 호출해서 쓰는 용도.
export async function POST(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    from?: { representative_name?: string; phone?: string; reservation_date?: string; reservation_label?: string };
    into?: { representative_name?: string; phone?: string; reservation_date?: string; reservation_label?: string };
  } | null;
  const fromName = String(body?.from?.representative_name || '');
  const intoName = String(body?.into?.representative_name || '');
  if (!fromName || !intoName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 찾을 수 없습니다.' }, { status: 400 });
  }
  const from = {
    date: resolveDateFolder(String(body?.from?.reservation_date || '')),
    label: resolveDateTimeLabel(String(body?.from?.reservation_label || '')),
    name: fromName,
    phone: String(body?.from?.phone || ''),
  };
  const into = {
    date: resolveDateFolder(String(body?.into?.reservation_date || '')),
    label: resolveDateTimeLabel(String(body?.into?.reservation_label || '')),
    name: intoName,
    phone: String(body?.into?.phone || ''),
  };

  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }

  try {
    const result = await withNasSession(nasUrl, account, password, (sid) =>
      dsmMergeReservationFolders(nasUrl, sid, baseFolder, from, into)
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
