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
        points, // 데이터베이스에 points 컬럼이 있어야 합니다!
        reason 
      }]);

    if (insertError) throw insertError;

    // 2. 해당 학생의 모든 패널티 점수 합산
    const { data: penaltiesData, error: fetchError } = await supabase
      .from('penalties')
      .select('points')
      .eq('student_id', student_id);

    if (fetchError) throw fetchError;

    // 전체 점수 합산 (DB에 있는 모든 +와 -를 더함)
    const totalPoints = penaltiesData.reduce((acc, curr) => acc + (Number(curr.points) || 0), 0);
    const finalPoints = Math.max(0, totalPoints); // 총점이 0점 미만으로 내려가지 않도록 방어

    // 3. users 테이블의 penalty_points 동기화 업데이트
    const { error: updateError } = await supabase
      .from('users')
      .update({ penalty_points: finalPoints })
      .eq('student_id', student_id);

    if (updateError) throw updateError;

    return NextResponse.json({ success: true, finalPoints });
  } catch (error: any) {
    console.error("패널티 API 에러:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}