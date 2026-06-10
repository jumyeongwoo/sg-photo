import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import JSZip from 'jszip';

export async function POST(req: Request) {
  try {
    // 1. 프론트엔드에서 보낸 데이터 받기
    const body = await req.json();
    const { studentInfo, startDate, endDate } = body;

    // 2. 날짜 및 일수 계산
    let daysCount = '';
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      daysCount = String(diffDays);
    }

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = String(today.getMonth() + 1).padStart(2, '0');
    const currentDateStr = String(today.getDate()).padStart(2, '0');
    const todayFormatted = `${currentYear}년 ${currentMonth}월 ${currentDateStr}일`;

    // 3. 템플릿 파일 경로 설정 (🔥 조교님 원본 파일명으로 수정)
    const templatePath = path.join(process.cwd(), 'public', '출석인정허가원(양식).hwpx');
    
    // 🔥 파일이 존재하는지 먼저 검사
    try {
      await fs.access(templatePath);
    } catch (err) {
      console.error("파일 찾기 실패:", templatePath);
      return NextResponse.json({ error: '서버의 public 폴더에 [출석인정허가원(양식).hwpx] 파일이 없습니다.' }, { status: 404 });
    }

    const fileBuffer = await fs.readFile(templatePath);
    const zip = await JSZip.loadAsync(fileBuffer);

    // HWPX 텍스트 데이터 위치
    const xmlFile = zip.file('Contents/section0.xml');
    if (!xmlFile) {
      return NextResponse.json({ error: '한글 파일 구조가 올바르지 않습니다. (section0.xml 없음)' }, { status: 400 });
    }

    let xmlContent = await xmlFile.async('string');

    // 4. 텍스트 바꿔치기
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

    zip.file('Contents/section0.xml', xmlContent);

    const generatedArrayBuffer = await zip.generateAsync({ type: 'arraybuffer' });

// 8. 완성된 파일을 클라이언트로 전송 (다운로드 처리)
    // 🔥 한글 파일명 깨짐 및 ByteString 에러 방지를 위한 인코딩 처리
    const fileName = `출석인정허가원_${studentInfo.name}.hwpx`;
    const encodedFileName = encodeURIComponent(fileName);

    return new NextResponse(generatedArrayBuffer, {
      headers: {
        'Content-Type': 'application/haansofthwp',
        // 🔥 filename="..." 대신 filename*=UTF-8''... 형식을 사용해야 한글이 안전하게 전송됩니다.
        'Content-Disposition': `attachment; filename*=UTF-8''${encodedFileName}`,
      },
    });

  } catch (error: any) {
    console.error("HWPX 생성 에러:", error);
    return NextResponse.json({ error: error.message || '파일 생성에 실패했습니다.' }, { status: 500 });
  }
}
