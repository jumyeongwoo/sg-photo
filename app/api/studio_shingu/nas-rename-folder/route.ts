import { NextResponse } from 'next/server';
import {
  describeError, resolveDateFolder, resolveDateTimeLabel,
  dsmRenameReservationFolder, withNasSession,
} from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 예약 수정 화면에서 예약자명/전화번호/예약시간 중 하나라도 바뀌면 호출됨 — 이미 NAS에
// 올려둔 파일들이 예전 이름의 폴더에 그대로 남아있지 않도록, 그 폴더를 새 이름(날짜가
// 바뀌면 위치까지)으로 맞춰줌. 업로드된 파일이 아직 없으면(=NAS에 폴더가 없으면) 조용히
// 아무 일도 안 함. DB 수정 자체는 이 호출과 무관하게 이미 끝난 뒤라, 여기서 실패해도
// 예약 정보 저장 자체를 막지 않음(클라이언트가 best-effort로 호출).
export async function POST(req: Request) {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  if (!nasUrl || !account || !password) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    old?: { representative_name?: string; phone?: string; reservation_date?: string; reservation_label?: string };
    new?: { representative_name?: string; phone?: string; reservation_date?: string; reservation_label?: string };
  } | null;
  const oldName = String(body?.old?.representative_name || '');
  const newName = String(body?.new?.representative_name || '');
  if (!oldName || !newName) {
    return NextResponse.json({ error: '예약자 정보가 없어 폴더를 찾을 수 없습니다.' }, { status: 400 });
  }
  const before = {
    date: resolveDateFolder(String(body?.old?.reservation_date || '')),
    label: resolveDateTimeLabel(String(body?.old?.reservation_label || '')),
    name: oldName,
    phone: String(body?.old?.phone || ''),
  };
  const after = {
    date: resolveDateFolder(String(body?.new?.reservation_date || '')),
    label: resolveDateTimeLabel(String(body?.new?.reservation_label || '')),
    name: newName,
    phone: String(body?.new?.phone || ''),
  };

  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!baseFolder) {
    return NextResponse.json({ error: 'NAS 업로드 폴더(STUDIO_SHINGU_NAS_RAW_FOLDER)가 설정되지 않았습니다.' }, { status: 500 });
  }

  try {
    const result = await withNasSession(nasUrl, account, password, (sid) =>
      dsmRenameReservationFolder(nasUrl, sid, baseFolder, before, after)
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
