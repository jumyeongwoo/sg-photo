import { NextResponse } from 'next/server';
import { withNasSession, describeError } from '@/lib/studioShinguNas';
import {
  type CatalogPerson, authenticateRequest, getNasConfig, isPermanentNasError, listCatalogFiles, matchOwners,
  serverSupabase, signedDownloadUrl,
} from '@/lib/exhibitionCatalog';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// 졸업전시 도록 작업 목록.
// - 학생: 공개된 항목별로 "내 파일"만(학번 또는 이름이 파일명에 들어 있는 것) 서명된 다운로드 주소와 함께 내려줌.
// - 관리자(?admin=1, 조교/근로학생): 모든 항목의 전체 파일과 각 파일이 누구에게 매칭됐는지 내려줌.
export async function GET(req: Request) {
  const db = serverSupabase();
  const user = await authenticateRequest(req, db);
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

  const isStaff = user.role === '조교' || user.role === '근로학생';
  const adminMode = new URL(req.url).searchParams.get('admin') === '1';
  if (adminMode && !isStaff) return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 });

  if (!isStaff) {
    const { data: part } = await db.from('exhibition_participants').select('is_visible').eq('student_id', user.student_id).maybeSingle();
    if (!part?.is_visible) return NextResponse.json({ error: '졸업전시 메뉴가 공개되지 않은 계정입니다.' }, { status: 403 });
  }

  let itemsQuery = db.from('exhibition_catalog_items').select('*').order('sort_order').order('id');
  if (!adminMode) itemsQuery = itemsQuery.eq('is_visible', true);
  const [{ data: items, error: itemsError }, { data: peopleRows }] = await Promise.all([
    itemsQuery,
    db.from('users').select('student_id, name').eq('grade', '3'),
  ]);
  if (itemsError) return NextResponse.json({ error: `항목을 불러오지 못했습니다. ${itemsError.message}` }, { status: 500 });

  const people: CatalogPerson[] = (peopleRows || []).map(p => ({ student_id: String(p.student_id), name: p.name || '' }));
  // 조교 본인이 3학년 명단에 없어도 자기 학번/이름이 들어간 파일은 찾을 수 있게 한다.
  if (!people.some(p => p.student_id === user.student_id)) people.push({ student_id: user.student_id, name: user.name });

  const nas = getNasConfig();
  const result = [];
  for (const item of items || []) {
    const base = { id: item.id, title: item.title, description: item.description, is_visible: item.is_visible, sort_order: item.sort_order, ...(adminMode ? { folder_path: item.folder_path } : {}) };
    if (!nas) { result.push({ ...base, files: [], error: 'NAS 연동이 아직 설정되지 않았습니다.' }); continue; }
    try {
      const files = await withNasSession(nas.nasUrl, nas.account, nas.password, async sid => {
        try {
          return await listCatalogFiles(nas.nasUrl, sid, item.folder_path);
        } catch (err) {
          // 경로 없음/권한 없음은 다시 로그인해도 같으므로 재시도하지 않고 그대로 결과로 돌려준다.
          if (isPermanentNasError(err)) return err as Error;
          throw err;
        }
      });
      if (files instanceof Error) { result.push({ ...base, files: [], error: adminMode ? files.message : '파일을 불러오지 못했습니다. 조교에게 문의해주세요.' }); continue; }

      const mapped = files.map(f => ({ file: f, ...matchOwners(f.name, people) }));
      if (adminMode) {
        result.push({
          ...base,
          files: mapped.map(m => ({
            name: m.file.name, size: m.file.size, mtime: m.file.mtime,
            owners: m.owners, byNameOnly: m.byNameOnly,
            url: signedDownloadUrl(item.id, m.file.name),
          })),
        });
      } else {
        result.push({
          ...base,
          files: mapped
            .filter(m => m.owners.some(o => o.student_id === user.student_id))
            .map(m => ({ name: m.file.name, size: m.file.size, mtime: m.file.mtime, url: signedDownloadUrl(item.id, m.file.name) })),
        });
      }
    } catch (err) {
      result.push({ ...base, files: [], error: adminMode ? describeError(err) : '파일을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.' });
    }
  }

  return NextResponse.json({ items: result }, { headers: { 'Cache-Control': 'no-store' } });
}
