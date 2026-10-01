import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import dns from 'node:dns/promises';
import net from 'node:net';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

export const runtime = 'nodejs';
export const maxDuration = 45;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const NAV_TIMEOUT_MS = 9000;
// 접속 후 화면이 완전히 렌더링될 시간을 주기 위해 캡처 전 대기하는 시간
const SETTLE_DELAY_MS = 10000;
// 썸네일 카드가 16:9 비율로 표시되므로 같은 비율의 뷰포트로 캡처합니다.
const VIEWPORT = { width: 1280, height: 720 };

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

async function assertPublicHost(hostname: string, cache?: Map<string, boolean>) {
  const lower = hostname.toLowerCase();
  const cached = cache?.get(lower);
  if (cached !== undefined) {
    if (!cached) throw new Error('허용되지 않은 주소입니다.');
    return;
  }
  try {
    if (lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local')) {
      throw new Error('허용되지 않은 주소입니다.');
    }
    if (net.isIP(hostname)) {
      if (isPrivateIp(hostname)) throw new Error('허용되지 않은 주소입니다.');
    } else {
      const records = await dns.lookup(hostname, { all: true });
      if (records.length === 0 || records.some(r => isPrivateIp(r.address))) {
        throw new Error('허용되지 않은 주소입니다.');
      }
    }
    cache?.set(lower, true);
  } catch (err) {
    cache?.set(lower, false);
    throw err;
  }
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

  const hostCache = new Map<string, boolean>();

  try {
    await assertPublicHost(parsedTarget.hostname, hostCache);
  } catch (err) {
    const message = err instanceof Error ? err.message : '허용되지 않은 주소입니다.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null;
  try {
    browser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: VIEWPORT,
      executablePath: await chromium.executablePath(),
      headless: true,
    });

    const page = await browser.newPage();
    // 리다이렉트나 하위 리소스 요청이 사설/루프백 주소로 가지 않는지 요청마다 확인합니다(동일 호스트는 캐시로 재검사 생략).
    await page.setRequestInterception(true);
    page.on('request', async request => {
      try {
        const u = new URL(request.url());
        if (u.protocol !== 'http:' && u.protocol !== 'https:') { await request.abort(); return; }
        await assertPublicHost(u.hostname, hostCache);
        await request.continue();
      } catch {
        await request.abort();
      }
    });

    await page.goto(parsedTarget.toString(), { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT_MS });
    await new Promise(resolve => setTimeout(resolve, SETTLE_DELAY_MS));

    const screenshot = await page.screenshot({ type: 'jpeg', quality: 80 });
    await browser.close();
    browser = null;

    const imageBuf = Buffer.from(screenshot);
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-auto-thumb.jpg`;
    const { error: uploadError } = await supabase.storage.from('portfolio').upload(path, imageBuf, { contentType: 'image/jpeg' });
    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from('portfolio').getPublicUrl(path);

    return NextResponse.json({ thumbnail_url: data.publicUrl, thumbnail_path: path });
  } catch (err) {
    const isTimeout = err instanceof Error && /timeout/i.test(err.message);
    const message = isTimeout
      ? '사이트 로딩이 너무 오래 걸려 캡처하지 못했습니다. 직접 업로드해주세요.'
      : err instanceof Error ? err.message : '사이트 화면을 캡처하지 못했습니다. 직접 업로드해주세요.';
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}
