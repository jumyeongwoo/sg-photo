import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';
import { EXHIBITION as E } from '@/app/public/exhibition/2026/content';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 졸업전시 도록(PDF) 열람.
// - 오픈식 시각(E.openingAt) 이후: 누구나 볼 수 있도록 비공개 버킷의 PDF에 대한 임시 주소를 내려준다.
// - 오픈식 전: 미리보기 비밀번호(x-catalogue-password 헤더)가 맞을 때만 열어준다.
// PDF는 Supabase Storage 비공개 버킷 exhibition-catalogue 의 2026/catalogue.pdf 에 올린다.
// 저장소 정책은 오픈식 이후에만 일반 접근을 허용하므로, 오픈식 전 미리보기는 service role 키로 주소를 만든다.
const BUCKET = 'exhibition-catalogue';
const PDF_PATH = '2026/catalogue.pdf';
const SIGNED_URL_SECONDS = 60 * 60 * 6;
// 미리보기 비밀번호 (서버에서만 확인; Vercel 환경변수 CATALOGUE_PREVIEW_PASSWORD로 바꿀 수 있음)
const PREVIEW_PASSWORD = process.env.CATALOGUE_PREVIEW_PASSWORD || '1319';

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

const passwordMatches = (input: string) => {
  const a = Buffer.from(input);
  const b = Buffer.from(PREVIEW_PASSWORD);
  return a.length === b.length && timingSafeEqual(a, b);
};

const anonClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const serviceClient = () =>
  process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

export async function GET(req: Request) {
  const opened = Date.now() >= Date.parse(E.openingAt);

  let preview = false;
  if (!opened) {
    const input = (req.headers.get('x-catalogue-password') || '').trim();
    if (!input) return json({ state: 'locked' });
    if (!passwordMatches(input)) {
      // 무작위 대입을 늦추기 위해 틀리면 잠깐 기다렸다가 응답
      await new Promise(r => setTimeout(r, 800));
      return json({ state: 'locked', wrongPassword: true });
    }
    preview = true;
  }

  // 오픈식 이후에는 공개 정책으로, 미리보기는 service role로 임시 주소를 만듦
  const db = preview ? serviceClient() : (serviceClient() || anonClient());
  if (!db) {
    console.error('[catalogue] 미리보기에 필요한 SUPABASE_SERVICE_ROLE_KEY가 없습니다.');
    return json({ state: 'config', preview });
  }

  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(PDF_PATH, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) {
    console.error('[catalogue] 임시 주소를 만들지 못했습니다:', error?.message);
    return json({ state: 'empty', preview });
  }
  return json({ state: 'ready', preview, url: data.signedUrl });
}
