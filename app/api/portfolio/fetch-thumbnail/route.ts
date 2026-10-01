import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import dns from 'node:dns/promises';
import net from 'node:net';

export const runtime = 'nodejs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const FETCH_TIMEOUT_MS = 6000;
const MAX_HTML_BYTES = 300 * 1024;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_REDIRECTS = 3;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('::ffff:')) return isPrivateIp(lower.slice(7));
    return false;
  }
  return true;
}

async function assertPublicHost(hostname: string) {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local')) {
    throw new Error('허용되지 않은 주소입니다.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('허용되지 않은 주소입니다.');
    return;
  }
  const records = await dns.lookup(hostname, { all: true });
  if (records.length === 0 || records.some(r => isPrivateIp(r.address))) {
    throw new Error('허용되지 않은 주소입니다.');
  }
}

async function safeFetch(targetUrl: string, accept: string): Promise<Response> {
  let current = targetUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = new URL(current);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('허용되지 않은 프로토콜입니다.');
    await assertPublicHost(parsed.hostname);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SgPhotoBot/1.0)', Accept: accept },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new Error('리다이렉트 대상을 확인할 수 없습니다.');
      current = new URL(location, current).toString();
      continue;
    }
    return res;
  }
  throw new Error('리다이렉트가 너무 많습니다.');
}

async function readBounded(res: Response, maxBytes: number): Promise<Buffer> {
  const reader = res.body?.getReader();
  if (!reader) return Buffer.from(await res.arrayBuffer());
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) { reader.cancel(); break; }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks);
}

function extractOgImage(html: string, baseUrl: string): string | null {
  const metaRegex = /<meta\s+[^>]*>/gi;
  const matches = html.match(metaRegex) || [];
  const props = ['og:image:secure_url', 'og:image', 'twitter:image'];
  const found: Record<string, string> = {};
  for (const tag of matches) {
    const propMatch = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
    const contentMatch = tag.match(/content\s*=\s*["']([^"']*)["']/i);
    if (propMatch && contentMatch) found[propMatch[1].toLowerCase()] = contentMatch[1];
  }
  for (const prop of props) {
    if (found[prop]) {
      try { return new URL(found[prop], baseUrl).toString(); } catch { /* 무시 */ }
    }
  }
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const targetUrl = searchParams.get('url');
  if (!targetUrl) return NextResponse.json({ error: 'url 파라미터가 필요합니다.' }, { status: 400 });

  let parsedTarget: URL;
  try {
    parsedTarget = new URL(targetUrl);
    if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') throw new Error();
  } catch {
    return NextResponse.json({ error: '올바른 URL이 아닙니다.' }, { status: 400 });
  }

  try {
    const pageRes = await safeFetch(parsedTarget.toString(), 'text/html');
    if (!pageRes.ok) return NextResponse.json({ error: '페이지를 불러오지 못했습니다.' }, { status: 502 });
    const contentType = pageRes.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      return NextResponse.json({ error: '이미지를 찾을 수 없습니다.' }, { status: 404 });
    }
    const htmlBuf = await readBounded(pageRes, MAX_HTML_BYTES);
    const html = htmlBuf.toString('utf-8');
    const imageUrl = extractOgImage(html, pageRes.url || parsedTarget.toString());
    if (!imageUrl) return NextResponse.json({ error: '썸네일 이미지를 찾을 수 없습니다. 직접 업로드해주세요.' }, { status: 404 });

    const imageRes = await safeFetch(imageUrl, 'image/*');
    if (!imageRes.ok) return NextResponse.json({ error: '썸네일 이미지를 가져오지 못했습니다.' }, { status: 502 });
    const imageContentType = imageRes.headers.get('content-type') || '';
    if (!imageContentType.startsWith('image/')) {
      return NextResponse.json({ error: '찾은 썸네일이 이미지 형식이 아닙니다.' }, { status: 404 });
    }
    const imageBuf = await readBounded(imageRes, MAX_IMAGE_BYTES);
    if (imageBuf.length === 0) return NextResponse.json({ error: '썸네일 이미지를 가져오지 못했습니다.' }, { status: 502 });

    const ext = imageContentType.split('/')[1]?.split(';')[0].replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-auto-thumb.${ext}`;
    const { error: uploadError } = await supabase.storage.from('portfolio').upload(path, imageBuf, { contentType: imageContentType });
    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from('portfolio').getPublicUrl(path);

    return NextResponse.json({ thumbnail_url: data.publicUrl, thumbnail_path: path });
  } catch (err) {
    const message = err instanceof Error ? err.message : '썸네일을 가져오는 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
