import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase'; // 설정해두신 supabase 클라이언트 경로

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

    // 2. 해당 학생의 모든 패널티 점수 합산하여 프론트로 반환 (users 테이블 업데이트 삭제!)
    const { data: penaltiesData, error: fetchError } = await supabase
      .from('penalties')
      .select('points')
      .eq('student_id', student_id);

    if (fetchError) throw fetchError;

    // 전체 점수 합산
    const totalPoints = penaltiesData.reduce((acc, curr) => acc + (Number(curr.points) || 0), 0);
    const finalPoints = Math.max(0, totalPoints); 

    // 성공 응답 전송
    return NextResponse.json({ success: true, finalPoints });
    
  } catch (error: any) {
    console.error("패널티 API 에러:", error);
    return NextResponse.json({ error: error.message || 'API 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}