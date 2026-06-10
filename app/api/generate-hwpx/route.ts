import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import JSZip from 'jszip';

export async function POST(req: Request) {
  try {
    // 1. 프론트엔드에서 보낸 데이터 받기
    const body = await req.json();
    const { studentInfo, startDate, endDate } = body;

    // 2. 날짜 및 일수 계산 로직
    let daysCount = '';
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      // 날짜 차이 계산 (밀리초 단위 -> 일 단위로 변환 후 +1)
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      daysCount = String(diffDays);
    }

    // 3. 현재일(오늘 날짜) 포맷팅 (예: 2026년 06월 10일)
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = String(today.getMonth() + 1).padStart(2, '0');
    const currentDateStr = String(today.getDate()).padStart(2, '0');
    const todayFormatted = `${currentYear}년 ${currentMonth}월 ${currentDateStr}일`;

    // 4. public 폴더에 넣어둔 원본 템플릿 파일 경로
    const templatePath = path.join(process.cwd(), 'public', '출석인정허가원_템플릿.hwpx');
    
    // 파일 읽어오기
    const fileBuffer = await fs.readFile(templatePath);

    // JSZip으로 HWPX(zip) 압축 해제
    const zip = await JSZip.loadAsync(fileBuffer);

    // HWPX 내부에서 실제 텍스트가 들어있는 파일은 'Contents/section0.xml' 입니다.
    const xmlFile = zip.file('Contents/section0.xml');
    if (!xmlFile) {
      throw new Error('템플릿 파일 내부에 텍스트 영역이 없습니다.');
    }

    // XML 내용을 문자열로 가져오기
    let xmlContent = await xmlFile.async('string');

    // 5. 텍스트 바꿔치기 (기존 필드 + 특수 글자)
    xmlContent = xmlContent.replace(/{{소속}}/g, studentInfo.department || '');
    xmlContent = xmlContent.replace(/{{학년}}/g, studentInfo.grade || '');
    xmlContent = xmlContent.replace(/{{반}}/g, studentInfo.className || '');
    xmlContent = xmlContent.replace(/{{학번}}/g, studentInfo.studentId || '');
    xmlContent = xmlContent.replace(/{{이름}}/g, studentInfo.name || '');
    
    xmlContent = xmlContent.replace(/{{시작일}}/g, startDate || '');
    xmlContent = xmlContent.replace(/{{종료일}}/g, endDate || '');
    
    xmlContent = xmlContent.replace(/{{일수}}/g, daysCount);
    xmlContent = xmlContent.replace(/{{현재일}}/g, todayFormatted);
    xmlContent = xmlContent.replace(/{{신청자}}/g, studentInfo.name || '');

    // 6. 수정된 XML 덮어쓰기
    zip.file('Contents/section0.xml', xmlContent);

    // 7. 다시 압축하여 ArrayBuffer로 만들기 (🔥 nodebuffer 대신 arraybuffer 사용)
    const generatedArrayBuffer = await zip.generateAsync({ type: 'arraybuffer' });

    // 8. 완성된 파일을 클라이언트로 전송 (다운로드 처리)
    return new NextResponse(generatedArrayBuffer, {
      headers: {
        'Content-Type': 'application/haansofthwp',
        'Content-Disposition': `attachment; filename="출석인정허가원_${encodeURIComponent(studentInfo.name)}.hwpx"`,
      },
    });

  } catch (error) {
    console.error("HWPX 생성 에러:", error);
    return NextResponse.json({ error: '파일 생성에 실패했습니다.' }, { status: 500 });
  }
}