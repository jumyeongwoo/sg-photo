import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';
export const maxDuration = 15;

// 여러 명이 동시에 업로드하면 NAS 쪽 인터넷 회선을 나눠 쓰게 되어 다 같이 느려지는 문제가
// 있어서, NAS 중계 단계(Blob -> NAS) 직전에 전역 대기열을 하나 둠. 이 라우트는 파일 하나당
// 한 번씩 호출돼서 대기열에 "대기 중" 행 하나를 만들고 id를 돌려줌 — 실제로 자기 차례가
// 됐는지는 nas-upload-queue-status를 반복 호출해서 확인함.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { staff_name?: string } | null;
  const staffName = String(body?.staff_name || '').slice(0, 100) || null;

  // 함수가 중간에 죽거나 타임아웃돼서 release를 못 부른 채 남은 묵은 행들을 정리 — 매번
  // 할 필요는 없지만 join 시점마다 가볍게 한 번씩 해두면 따로 배치 작업을 둘 필요가 없음.
  await supabase.rpc('studio_shingu_cleanup_upload_queue').then(() => {}, () => {});

  const { data, error } = await supabase
    .from('studio_shingu_upload_queue')
    .insert({ staff_name: staffName })
    .select('id')
    .single();
  if (error || !data) {
    return NextResponse.json({ error: error?.message || '대기열 등록에 실패했습니다.' }, { status: 500 });
  }
  return NextResponse.json({ id: data.id });
}
