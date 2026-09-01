import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import JSZip from 'jszip';

// 📅 날짜를 "2026년  6월  4일  목요일" 형식으로 변환 (스페이스 2칸)
const formatDateWithDay = (dateString: string) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${d.getFullYear()}년  ${d.getMonth() + 1}월  ${d.getDate()}일  ${days[d.getDay()]}요일`;
};

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { studentInfo, reason, startDate, endDate, subjects } = body;

    // --- 1. 데이터 및 포맷팅 계산 ---
    
    // 일수 및 요일이 포함된 시작/종료일 계산
    let daysCount = '';
    let formattedStartDate = '';
    let formattedEndDate = '';

    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      daysCount = String(diffDays);

      formattedStartDate = formatDateWithDay(startDate);
      formattedEndDate = formatDateWithDay(endDate);
    }

    // 현재일 — Vercel 서버는 UTC이므로 Asia/Seoul 타임존 명시
    const kstParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const kstYear = Number(kstParts.find(p => p.type === 'year')?.value);
    const kstMonth = Number(kstParts.find(p => p.type === 'month')?.value);
    const kstDay = Number(kstParts.find(p => p.type === 'day')?.value);
    const todayFormatted = `${kstYear} 년  ${kstMonth} 월  ${kstDay} 일`;

    // 이름 글자 사이에 스페이스바 2칸 삽입 (예: "홍  길  동")
    const spacedName = studentInfo?.name ? studentInfo.name.split('').join('  ') : '';

    // --- 2. HWPX 템플릿 열기 ---
    const templatePath = path.join(process.cwd(), 'public', '출석인정허가원(양식).hwpx');
    
    try {
      await fs.access(templatePath);
    } catch (err) {
      return NextResponse.json({ error: '서버의 public 폴더에 [출석인정허가원(양식).hwpx] 파일이 없습니다.' }, { status: 404 });
    }

    const fileBuffer = await fs.readFile(templatePath);
    const zip = await JSZip.loadAsync(fileBuffer);
    
    const xmlFile = zip.file('Contents/section0.xml');
    if (!xmlFile) throw new Error('템플릿 파일 구조 오류 (section0.xml 누락)');
    
    let xmlContent = await xmlFile.async('string');

    // --- 3. 텍스트 치환 (정규식) ---
    
    // 기본 인적사항
    xmlContent = xmlContent.replace(/{{소속}}/g, studentInfo?.department || '');
    xmlContent = xmlContent.replace(/{{학년}}/g, studentInfo?.grade || '');
    xmlContent = xmlContent.replace(/{{반}}/g, studentInfo?.className || '');
    xmlContent = xmlContent.replace(/{{학번}}/g, studentInfo?.studentId || '');
    xmlContent = xmlContent.replace(/{{이름}}/g, studentInfo?.name || '');

    // 날짜 및 특수 포맷
    xmlContent = xmlContent.replace(/{{시작일}}/g, formattedStartDate);
    xmlContent = xmlContent.replace(/{{종료일}}/g, formattedEndDate);
    xmlContent = xmlContent.replace(/{{일수}}/g, daysCount);
    xmlContent = xmlContent.replace(/{{현재일}}/g, todayFormatted);
    xmlContent = xmlContent.replace(/{{신청자}}/g, spacedName);

    // 결석 사유 체크박스 (1~9번 중 선택된 것만 ■, 나머진 □)
    for (let i = 1; i <= 9; i++) {
      const isSelected = String(reason) === String(i);
      const mark = isSelected ? '■' : '□';
      xmlContent = xmlContent.replace(new RegExp(`{{사유${i}}}`, 'g'), mark);
    }

    // 🔥 과목 목록 치환 (최대 7개 확장 및 수업일 포맷 수정)
    const maxSubjects = 7;
    for (let i = 0; i < maxSubjects; i++) {
      const sub = subjects && subjects[i] ? subjects[i] : null;
      const idx = i + 1; 
      
      let formattedSubDate = '';
      if (sub?.date) {
        const sd = new Date(sub.date);
        if (!isNaN(sd.getTime())) {
          // 🔥 월/일 형식으로 패딩 없이 변환 (예: 6/9)
          formattedSubDate = `${sd.getMonth() + 1}/${sd.getDate()}`;
        }
      }

      const trimmedTime = sub?.time?.trim() || '';
      const formattedSubTime = trimmedTime && !trimmedTime.endsWith('교시') ? `${trimmedTime}교시` : trimmedTime;

      xmlContent = xmlContent.replace(new RegExp(`{{과목명${idx}}}`, 'g'), sub?.name || '');
      xmlContent = xmlContent.replace(new RegExp(`{{담당교수${idx}}}`, 'g'), sub?.professor || '');
      xmlContent = xmlContent.replace(new RegExp(`{{수업일${idx}}}`, 'g'), formattedSubDate);
      xmlContent = xmlContent.replace(new RegExp(`{{수업시간${idx}}}`, 'g'), formattedSubTime);
    }

    // --- 4. 파일 압축 및 응답 반환 ---
    zip.file('Contents/section0.xml', xmlContent);
    const generatedArrayBuffer = await zip.generateAsync({ type: 'arraybuffer' });

    // 파일명 지정: YYYYMMDD_출석인정허가원_이름(학번).hwpx
    const datePrefix = `${kstYear}${String(kstMonth).padStart(2, '0')}${String(kstDay).padStart(2, '0')}`;
    const fileName = `${datePrefix}_출석인정허가원_${studentInfo?.name}(${studentInfo?.studentId}).hwpx`;
    const encodedFileName = encodeURIComponent(fileName);

    return new NextResponse(generatedArrayBuffer, {
      headers: {
        'Content-Type': 'application/haansofthwp',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodedFileName}`,
      },
    });

  } catch (error: any) {
    console.error("HWPX 생성 에러:", error);
    return NextResponse.json({ error: error.message || '파일 생성에 실패했습니다.' }, { status: 500 });
  }
}