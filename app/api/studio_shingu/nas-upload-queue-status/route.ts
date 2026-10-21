import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';
export const maxDuration = 15;

// 한 번에 실제로 NAS 중계를 진행할 수 있는 최대 개수 — 스튜디오 NAS 인터넷 회선 하나를
// 너무 많이 쪼개지 않도록 적당히 제한. 환경변수로 조절 가능(기본 2).
const MAX_CONCURRENT = Number(process.env.STUDIO_SHINGU_NAS_RELAY_CONCURRENCY) || 2;

// nas-upload-queue-join이 만든 대기열 행의 상태를 확인 — 아직 대기 중(waiting)이면 자리가
// 나는지 먼저 시도해보고(claim), 그 결과와 함께 "앞에 몇 명이나 더 있는지"/"전체 대기
// 인원"/"예상 대기시간"을 같이 돌려줘서 클라이언트가 대기열 화면을 보여줄 수 있게 함.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get('id'));
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 400 });
  }

  const { data: row } = await supabase
    .from('studio_shingu_upload_queue')
    .select('id, created_at, status')
    .eq('id', id)
    .maybeSingle();
  // 이미 지워졌다면(정리됐거나, 뭔가 꼬여서) 더 기다리게 하지 않고 바로 진행시킴.
  if (!row) {
    return NextResponse.json({ status: 'active', totalWaiting: 0, aheadCount: 0, etaMs: 0 });
  }

  let status = row.status as 'waiting' | 'active';
  if (status === 'waiting') {
    const { data: claimed } = await supabase.rpc('studio_shingu_claim_upload_slot', { p_id: id, p_max: MAX_CONCURRENT });
    if (claimed) status = 'active';
  }

  const { data: statsRow } = await supabase
    .from('studio_shingu_upload_queue_stats')
    .select('avg_duration_ms')
    .eq('id', 1)
    .maybeSingle();
  const avgDurationMs = statsRow?.avg_duration_ms ?? 45000;

  const { count: totalWaiting } = await supabase
    .from('studio_shingu_upload_queue')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'waiting');
  let aheadCount = 0;
  if (status === 'waiting') {
    const { count } = await supabase
      .from('studio_shingu_upload_queue')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'waiting')
      .lt('created_at', row.created_at);
    aheadCount = count ?? 0;
  }
  const etaMs = status === 'waiting' ? Math.ceil((aheadCount + 1) / MAX_CONCURRENT) * avgDurationMs : 0;

  return NextResponse.json({ status, totalWaiting: totalWaiting ?? 0, aheadCount, etaMs });
}
