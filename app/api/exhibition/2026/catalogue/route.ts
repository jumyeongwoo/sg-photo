import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 졸업전시 도록(PDF) 열람. 도록 링크로 들어오면 언제든 바로 볼 수 있다.
// (초대장 페이지는 오픈식 시각까지 카운트다운을 그대로 보여준다.)
// PDF는 Supabase Storage 비공개 버킷 exhibition-catalogue 의 2026/catalogue.pdf 에 올리고, 여기서 임시 주소를 내려준다.
const BUCKET = 'exhibition-catalogue';
const PDF_PATH = '2026/catalogue.pdf';
const SIGNED_URL_SECONDS = 60 * 60 * 6;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

const storageClient = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

export async function GET() {
  const { data, error } = await storageClient().storage.from(BUCKET).createSignedUrl(PDF_PATH, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) {
    console.error('[catalogue] 임시 주소를 만들지 못했습니다:', error?.message);
    return json({ state: 'empty' });
  }
  return json({ state: 'ready', url: data.signedUrl });
}
