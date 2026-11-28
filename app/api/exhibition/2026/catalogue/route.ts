import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authenticateRequest, serverSupabase } from '@/lib/exhibitionCatalog';
import { EXHIBITION as E } from '@/app/public/exhibition/2026/content';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 졸업전시 도록(PDF) 열람.
// - 오픈식 시각(E.openingAt) 이후: 누구나 볼 수 있도록 비공개 버킷의 PDF에 대한 임시 주소를 내려준다.
// - 오픈식 전: 로그인한 조교만 미리 볼 수 있고, 나머지는 잠금 상태만 알려준다.
// PDF는 Supabase Storage 비공개 버킷 exhibition-catalogue 의 2026/catalogue.pdf 에 올린다.
// 읽기 권한은 storage.objects 의 "exhibition catalogue read" 정책(오픈식 이후 누구나 / 그 전엔 조교)이 한 번 더 막는다.
const BUCKET = 'exhibition-catalogue';
const PDF_PATH = '2026/catalogue.pdf';
const SIGNED_URL_SECONDS = 60 * 60 * 6;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

const bearer = (req: Request) => {
  const h = req.headers.get('authorization') || '';
  return h.toLowerCase().startsWith('bearer ') ? h.slice(7).trim() : '';
};

// service role 키가 있으면 그걸로, 없으면 방문자 본인 토큰으로 저장소에 접근 (정책이 권한을 판단)
const storageClient = (token: string) => {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return serverSupabase();
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  });
};

export async function GET(req: Request) {
  const opened = Date.now() >= Date.parse(E.openingAt);
  const token = bearer(req);

  let preview = false;
  if (!opened) {
    const user = await authenticateRequest(req, serverSupabase());
    if (user?.role !== '조교') return json({ state: 'locked' });
    preview = true;
  }

  const { data, error } = await storageClient(token).storage.from(BUCKET).createSignedUrl(PDF_PATH, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) {
    console.error('[catalogue] 임시 주소를 만들지 못했습니다:', error?.message);
    return json({ state: 'empty', preview });
  }
  return json({ state: 'ready', preview, url: data.signedUrl });
}
