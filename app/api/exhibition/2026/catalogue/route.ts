import { NextResponse } from 'next/server';
import { authenticateRequest, serverSupabase } from '@/lib/exhibitionCatalog';
import { EXHIBITION as E } from '@/app/public/exhibition/2026/content';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 졸업전시 도록(PDF) 열람.
// - 오픈식 시각(E.openingAt) 이후: 누구나 볼 수 있도록 비공개 버킷의 PDF에 대한 임시 주소를 내려준다.
// - 오픈식 전: 로그인한 조교만 미리 볼 수 있고, 나머지는 잠금 상태만 알려준다.
// PDF는 Supabase Storage 비공개 버킷 exhibition-catalogue 의 2026/catalogue.pdf 에 올린다.
const BUCKET = 'exhibition-catalogue';
const PDF_PATH = '2026/catalogue.pdf';
const SIGNED_URL_SECONDS = 60 * 60 * 6;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: Request) {
  const db = serverSupabase();
  const opened = Date.now() >= Date.parse(E.openingAt);

  let preview = false;
  if (!opened) {
    const user = await authenticateRequest(req, db);
    if (user?.role !== '조교') return json({ state: 'locked' });
    preview = true;
  }

  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(PDF_PATH, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) return json({ state: 'empty', preview });
  return json({ state: 'ready', preview, url: data.signedUrl });
}
