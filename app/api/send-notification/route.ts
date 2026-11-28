import { NextResponse } from 'next/server';
import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

// VAPID 키는 요청을 처리할 때 설정한다. 모듈을 불러올 때 설정하면 키가 없는 환경(미리보기 등)에서 빌드 자체가 실패함.
let vapidReady = false;
function ensureVapid(): string | null {
  if (vapidReady) return null;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return '푸시 알림 키(VAPID)가 서버에 설정되지 않았습니다.';
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@shingu.ac.kr', publicKey, privateKey);
  vapidReady = true;
  return null;
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function POST(req: Request) {
  const vapidError = ensureVapid();
  if (vapidError) return NextResponse.json({ error: vapidError }, { status: 500 });
  try {
    const body = await req.json();
    // 🔥 단일 문자열 대신 배열(targetStudentIds)로 받도록 수정
    const { title, body: notiBody, grades, classes, targetStudentIds } = body;

    let finalTargetIds: string[] = [];

    if (targetStudentIds && Array.isArray(targetStudentIds) && targetStudentIds.length > 0) {
      // 1. 개인/그룹 지정 발송 모드 (대표자 + 조원들)
      finalTargetIds = targetStudentIds;
    } else {
      // 2. 단체 발송 모드 (학년/반 필터링)
      let userQuery = supabase.from('users').select('student_id, grade, class_name');
      if (grades && !grades.includes("전체")) {
        const gradeNums = grades.map((g: string) => g.replace('학년', ''));
        userQuery = userQuery.in('grade', gradeNums);
      }
      if (classes && !classes.includes("전체")) {
        const classStrs = classes.map((c: string) => c.replace('반', ''));
        userQuery = userQuery.in('class_name', classStrs);
      }

      const { data: targetUsers, error: userError } = await userQuery;
      if (userError) throw userError;
      if (!targetUsers || targetUsers.length === 0) {
        return NextResponse.json({ success: true, message: "조건에 맞는 학생이 없습니다.", sentCount: 0 });
      }
      finalTargetIds = targetUsers.map(u => u.student_id);
    }

    // 3. 대상 학생들의 기기(구독 정보) 가져오기
    const { data: subscriptions, error: subError } = await supabase
      .from('push_subscriptions')
      .select('id, subscription')
      .in('student_id', finalTargetIds);

    if (subError) throw subError;
    if (!subscriptions || subscriptions.length === 0) {
      return NextResponse.json({ success: true, message: "알림을 허용한 기기가 없습니다.", sentCount: 0 });
    }

    console.log(`🚀 총 ${subscriptions.length}대의 기기에 알림 발송 시도 시작...`);

    const sendPromises = subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub.subscription, JSON.stringify({ title, body: notiBody }));
        console.log(`✅ [성공] 발송 완료 (DB_ID: ${sub.id})`);
        return { status: 'success', id: sub.id };
      } catch (error: any) {
        console.log(`❌ [실패] 발송 에러 (DB_ID: ${sub.id}) - StatusCode: ${error.statusCode}`);
        if (error.statusCode === 410 || error.statusCode === 404) {
          console.log(`🗑️ [청소] 만료된 기기 감지됨. DB에서 삭제 시도 (DB_ID: ${sub.id})`);
          await supabase.from('push_subscriptions').delete().eq('id', sub.id);
        }
        return { status: 'failed', id: sub.id };
      }
    });

    const results = await Promise.all(sendPromises);
    const successfulSends = results.filter(r => r.status === 'success').length;

    return NextResponse.json({ 
      success: true, 
      sentCount: successfulSends,
      totalTargets: subscriptions.length 
    });

  } catch (error) {
    console.error("🚨 서버 최상단 에러:", error);
    return NextResponse.json({ success: false, error: '서버 에러가 발생했습니다.' }, { status: 500 });
  }
}