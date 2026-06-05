import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase'; 

export async function POST(request: Request) {
  try {
    const { student_id, points, reason } = await request.json();

    if (!student_id || points === undefined) {
      return NextResponse.json({ error: '학번과 점수(points)는 필수입니다.' }, { status: 400 });
    }

    // 1. penalties 테이블에 내역 기록 (차감 시 points에 -값이 들어옴)
    const { error: insertError } = await supabase
      .from('penalties')
      .insert([{ 
        student_id, 
        points,
        reason 
      }]);

    if (insertError) throw insertError;

    // 2. 해당 학생의 모든 패널티 점수 합산
    const { data: penaltiesData, error: fetchError } = await supabase
      .from('penalties')
      .select('points')
      .eq('student_id', student_id);

    if (fetchError) throw fetchError;

    // 전체 점수 합산
    const totalPoints = penaltiesData.reduce((acc, curr) => acc + (Number(curr.points) || 0), 0);
    const finalPoints = Math.max(0, totalPoints); 

    // 🔥 3. 중앙화된 푸시 알림 발송 로직
    // 다른 곳에서 이 API만 호출해도 알림이 자동으로 전송됩니다.
    try {
      const baseUrl = new URL(request.url).origin;
      const statusText = points > 0 ? '부여' : '차감';
      const signText = points > 0 ? '+' : '';
      
      await fetch(`${baseUrl}/api/send-notification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `🚨 패널티 ${statusText} 안내`,
          body: `관리자에 의해 패널티 점수가 ${statusText}되었습니다. (${signText}${points}점)\n사유: ${reason}`,
          targetStudentIds: [student_id]
        })
      });
    } catch (notiError) {
      console.error("푸시 알림 자동 발송 실패 (패널티 기록은 정상):", notiError);
    }

    // 성공 응답 전송
    return NextResponse.json({ success: true, finalPoints });
    
  } catch (error: any) {
    console.error("패널티 API 에러:", error);
    return NextResponse.json({ error: error.message || 'API 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}