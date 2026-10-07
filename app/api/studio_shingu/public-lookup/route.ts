import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { reservationDateFolder, reservationDateTimeLabel } from '@/lib/studioShinguNas';

export const runtime = 'nodejs';

// /expo(방문자용 예약 조회 사이트)가 쓰는 공개 API. 대표자명 + 전화번호가 둘 다 맞아야
// 조회되게 해서(이름만으로는 조회 불가) 아무나 못 들여다보게 함. 응답은 꼭 필요한 필드만
// 직접 골라서 내려주고, 담당자 이름(_by 필드들)은 하나도 포함하지 않음(요청사항).
type Row = {
  id: number;
  representative_name: string;
  department: string | null;
  headcount: string | null;
  phone: string | null;
  shoot_types: string[];
  is_walk_in: boolean;
  reservation_datetime: string | null;
  print_counts: Record<string, number> | null;
  frame_counts: Record<string, number> | null;
  checked_in_at: string | null;
  photo_done_at: string | null;
  retouch_done_at: string | null;
  print_done_at: string | null;
  pickup_done_at: string | null;
  created_at: string;
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { representative_name?: string; phone?: string; reservation_id?: number } | null;
  const representativeName = (body?.representative_name || '').trim();
  const phoneDigits = (body?.phone || '').replace(/\D/g, '');
  const reservationId = typeof body?.reservation_id === 'number' ? body.reservation_id : null;
  if (!representativeName || !phoneDigits) {
    return NextResponse.json({ error: '대표자명과 전화번호를 입력해주세요.' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('studio_shingu_reservations')
    .select('id, representative_name, department, headcount, phone, shoot_types, is_walk_in, reservation_datetime, print_counts, frame_counts, checked_in_at, photo_done_at, retouch_done_at, print_done_at, pickup_done_at, created_at')
    .eq('representative_name', representativeName);

  if (error) {
    return NextResponse.json({ error: '조회 중 오류가 발생했습니다.' }, { status: 500 });
  }

  // 전화번호 저장 형식이 들쑥날쑥할 수 있어(하이픈 유무 등) 숫자만 비교.
  const matches = ((data || []) as Row[]).filter(r => (r.phone || '').replace(/\D/g, '') === phoneDigits);
  if (matches.length === 0) {
    return NextResponse.json({ error: '일치하는 예약을 찾을 수 없습니다.\n대표자명과 전화번호를 다시 확인해주세요.' }, { status: 404 });
  }

  // 같은 이름+전화번호로 예약이 여러 건이면(동명이인, 재방문 등) 어느 건인지 먼저 골라야 함
  // — reservation_id 없이 요청이 오면 후보 목록(날짜/구분 정도만, 담당자 정보는 역시 없음)만
  // 돌려주고, 방문자가 그중 하나를 고르면 그 id를 포함해 다시 요청해서 전체 정보를 받아감.
  if (matches.length > 1 && reservationId === null) {
    return NextResponse.json({
      multiple: true,
      candidates: matches
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .map(r => ({
          id: r.id,
          shoot_types: r.shoot_types,
          is_walk_in: r.is_walk_in,
          reservation_datetime: r.reservation_datetime,
          created_at: r.created_at,
        })),
    });
  }

  const match = (reservationId !== null ? matches.find(r => r.id === reservationId) : null)
    // reservation_id가 안 맞거나(다른 사람 id를 끼워 보내는 등) 안 온 경우(단일 매칭) 대비 — 이
    // 경우에도 진행 중인 건을 우선하고 없으면 가장 최근 건으로 안전하게 대체.
    || matches.find(r => !r.pickup_done_at)
    || matches.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

  return NextResponse.json({
    id: match.id,
    representative_name: match.representative_name,
    // NAS 폴더명은 업로드 당시 저장된 phone 문자열(하이픈 포함 등)을 그대로 써서 만들어졌기
    // 때문에, 사진 조회/다운로드 호출에는 방문자가 입력한 값이 아니라 이 값을 그대로 써야 함.
    phone: match.phone,
    department: match.department,
    headcount: match.headcount,
    shoot_types: match.shoot_types,
    is_walk_in: match.is_walk_in,
    reservation_datetime: match.reservation_datetime,
    print_counts: match.print_counts || {},
    frame_counts: match.frame_counts || {},
    stages: {
      checked_in_at: match.checked_in_at,
      photo_done_at: match.photo_done_at,
      retouch_done_at: match.retouch_done_at,
      print_done_at: match.print_done_at,
      pickup_done_at: match.pickup_done_at,
    },
    reservation_date: reservationDateFolder(match),
    reservation_label: reservationDateTimeLabel(match),
  });
}
