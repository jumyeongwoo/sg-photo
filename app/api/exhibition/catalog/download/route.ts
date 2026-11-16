import { NextResponse } from 'next/server';
import { withNasSession, describeError } from '@/lib/studioShinguNas';
import { downloadCatalogFile, getNasConfig, serverSupabase, verifyDownload } from '@/lib/exhibitionCatalog';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

// 목록 API(/api/exhibition/catalog)가 본인 확인 후 내려준 서명 주소로만 받을 수 있다.
// NAS 응답을 그대로 스트리밍해서 큰 파일도 메모리에 쌓지 않고 내려보낸다.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const itemId = Number(searchParams.get('item'));
  const file = searchParams.get('file') || '';
  const exp = Number(searchParams.get('exp'));
  const sig = searchParams.get('sig') || '';

  if (!Number.isInteger(itemId) || !file || file.includes('/') || file.includes('\\') || file === '..') {
    return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 400 });
  }
  if (!/^[0-9a-f]{64}$/.test(sig) || !verifyDownload(itemId, file, exp, sig)) {
    return NextResponse.json({ error: '다운로드 주소가 만료되었습니다. 페이지를 새로고침한 뒤 다시 시도해주세요.' }, { status: 403 });
  }

  const nas = getNasConfig();
  if (!nas) return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });

  const { data: item } = await serverSupabase().from('exhibition_catalog_items').select('folder_path').eq('id', itemId).maybeSingle();
  if (!item?.folder_path) return NextResponse.json({ error: '삭제되었거나 존재하지 않는 항목입니다.' }, { status: 404 });

  try {
    const path = `${item.folder_path.replace(/\/+$/, '')}/${file}`;
    const { body, contentType, contentLength } = await withNasSession(nas.nasUrl, nas.account, nas.password, sid => downloadCatalogFile(nas.nasUrl, sid, path));
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.normalize('NFC'))}`,
      'Cache-Control': 'private, no-store',
    };
    if (contentLength) headers['Content-Length'] = contentLength;
    return new NextResponse(body, { headers });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
