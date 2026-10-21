import { NextResponse } from 'next/server';
import { describeError, dsmListSubfolderPaths, withNasSession } from '@/lib/studioShinguNas';

export const runtime = 'nodejs';
export const maxDuration = 60;

// NAS에 실제로 있는 예약자 폴더(baseFolder/날짜/예약자폴더) 전체 경로 목록을 그대로 돌려줌 —
// 과거(이 기능이 생기기 전)에 예약 수정으로 이름이 바뀌었는데 NAS 폴더는 예전 이름 그대로
// 남은 경우를 찾아내기 위한 일회성 점검용. DB의 "현재 예약 정보로 계산한 기대 경로"와
// 바깥에서 비교해서 안 맞는 폴더를 찾음(여기서는 목록만 보여주고 아무것도 바꾸지 않음).
export async function GET() {
  const nasUrl = process.env.STUDIO_SHINGU_NAS_URL;
  const account = process.env.STUDIO_SHINGU_NAS_ACCOUNT;
  const password = process.env.STUDIO_SHINGU_NAS_PASSWORD;
  const baseFolder = process.env.STUDIO_SHINGU_NAS_RAW_FOLDER;
  if (!nasUrl || !account || !password || !baseFolder) {
    return NextResponse.json({ error: 'NAS 연동이 아직 설정되지 않았습니다.' }, { status: 500 });
  }

  try {
    const folders = await withNasSession(nasUrl, account, password, async (sid) => {
      const dateFolders = await dsmListSubfolderPaths(nasUrl, sid, baseFolder);
      const reservationFolders: string[] = [];
      for (const dateFolder of dateFolders) {
        reservationFolders.push(...await dsmListSubfolderPaths(nasUrl, sid, dateFolder));
      }
      return reservationFolders;
    });
    return NextResponse.json({ folders });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
