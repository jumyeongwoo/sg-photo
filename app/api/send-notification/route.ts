import { NextResponse } from 'next/server';
import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

// VAPID 키 설정 (환경변수에서 가져옴)
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:admin@shingu.ac.kr',
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

// 서버용 Supabase 클라이언트 세팅 (DB 전체 조회를 위해 필요)
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function POST(req: Request) {
  try {
    // 프론트엔드에서 보낸 데이터 받기
    const { title, body, grades, classes } = await req.json();

    // 1. 조건에 맞는 사용자(student_id) 검색 쿼리 만들기
    let userQuery = supabase.from('users').select('student_id, grade, class_name');

    // '전체'가 아니라면 특정 학년만 필터링 ("1학년" -> "1" 로 변환)
    if (!grades.includes("전체")) {
      const gradeNums = grades.map((g: string) => g.replace('학년', ''));
      userQuery = userQuery.in('grade', gradeNums);
    }

    // '전체'가 아니라면 특정 반만 필터링 ("A반" -> "A" 로 변환)
    if (!classes.includes("전체")) {
      const classStrs = classes.map((c: string) => c.replace('반', ''));
      userQuery = userQuery.in('class_name', classStrs);
    }

    const { data: targetUsers, error: userError } = await userQuery;
    if (userError) throw userError;

    if (!targetUsers || targetUsers.length === 0) {
      return NextResponse.json({ success: true, message: "조건에 맞는 학생이 없습니다.", sentCount: 0 });
    }

    // 대상 학생들의 학번 배열 추출
    const targetStudentIds = targetUsers.map(u => u.student_id);

    // 2. 해당 학생들의 푸시 구독 정보 가져오기 (다중 기기 포함)
    const { data: subscriptions, error: subError } = await supabase
      .from('push_subscriptions')
      .select('id, subscription')
      .in('student_id', targetStudentIds);

    if (subError) throw subError;

    if (!subscriptions || subscriptions.length === 0) {
      return NextResponse.json({ success: true, message: "알림을 허용한 기기가 없습니다.", sentCount: 0 });
    }

    // 3. 알림 일괄 전송 (병렬 처리)
    const sendPromises = subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub.subscription, JSON.stringify({ title, body }));
        return { status: 'success', id: sub.id };
      } catch (error: any) {
        // 🔥 만약 브라우저 알림 권한을 취소했거나 만료된 기기라면 DB에서 자동 삭제
        if (error.statusCode === 410 || error.statusCode === 404) {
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
    console.error("알림 발송 에러:", error);
    return NextResponse.json({ success: false, error: '서버 에러가 발생했습니다.' }, { status: 500 });
  }
}