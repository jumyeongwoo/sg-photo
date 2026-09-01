import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';

const REASON_LIST = [
  { id: '1', text: '국가에서 부과된 의무 이행', doc: '관련공문' },
  { id: '2', text: '총장 승인 행사 참여', doc: '관련공문' },
  { id: '3', text: '배우자, 본인 및 배우자의 부모 사망', doc: '사망진단서' },
  { id: '4', text: '본인 및 배우자의 (외)조부모, 자녀, 형제자매 사망', doc: '사망진단서, 건강보험자격득실확인서' },
  { id: '5', text: '본인의 결혼', doc: '청첩장' },
  { id: '6', text: '본인의 질병 및 사고', doc: '진단서' },
  { id: '7', text: '본인 및 배우자 출산', doc: '출생증명서' },
  { id: '8', text: '졸업예정자가 조기 취업이 된 경우', doc: '재직증명서' },
  { id: '9', text: '기타 총장이 부득이하다고 인정한 경우', doc: '관련서류' },
];

const formatDateWithDay = (dateString: string) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${days[d.getDay()]}요일`;
};

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { studentInfo, reason, startDate, endDate, subjects } = body;

    let daysCount = '';
    let formattedStartDate = '';
    let formattedEndDate = '';
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const diffDays = Math.ceil(Math.abs(end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      daysCount = String(diffDays);
      formattedStartDate = formatDateWithDay(startDate);
      formattedEndDate = formatDateWithDay(endDate);
    }

    const kstParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const kstYear = kstParts.find(p => p.type === 'year')?.value;
    const kstMonth = kstParts.find(p => p.type === 'month')?.value;
    const kstDay = kstParts.find(p => p.type === 'day')?.value;
    const todayFormatted = `${kstYear}년 ${Number(kstMonth)}월 ${Number(kstDay)}일`;

    const regularFontPath = path.join(process.cwd(), 'public', 'fonts', 'NotoSansKR-Regular.ttf');
    const boldFontPath = path.join(process.cwd(), 'public', 'fonts', 'NotoSansKR-Bold.ttf');
    await fs.access(regularFontPath);
    await fs.access(boldFontPath);

    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    doc.registerFont('KR', regularFontPath);
    doc.registerFont('KR-Bold', boldFontPath);
    doc.font('KR');

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    const donePromise = new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });

    const pageLeft = doc.page.margins.left;
    const pageWidth = doc.page.width - pageLeft - doc.page.margins.right;

    // ── 제목 ──
    doc.font('KR-Bold').fontSize(20).text('출석인정허가원', pageLeft, 50, { width: pageWidth, align: 'center' });
    doc.moveDown(1.5);

    // ── 표를 그리기 위한 헬퍼 ──
    let cursorY = 100;
    const drawRow = (cells: { text: string; width: number; bold?: boolean; align?: 'left' | 'center' }[], height: number, x = pageLeft) => {
      let cx = x;
      const rowY = cursorY;
      for (const cell of cells) {
        doc.rect(cx, rowY, cell.width, height).stroke();
        doc.font(cell.bold ? 'KR-Bold' : 'KR').fontSize(9.5).text(cell.text, cx + 4, rowY + height / 2 - 5, {
          width: cell.width - 8,
          align: cell.align || 'center',
        });
        cx += cell.width;
      }
      cursorY += height;
    };

    // ── 인적사항 ──
    const infoLabelW = pageWidth / 5;
    drawRow([
      { text: '소속', width: infoLabelW, bold: true },
      { text: '학년', width: infoLabelW, bold: true },
      { text: '학번', width: infoLabelW, bold: true },
      { text: '반', width: infoLabelW, bold: true },
      { text: '성명', width: infoLabelW, bold: true },
    ], 22);
    drawRow([
      { text: studentInfo?.department || '', width: infoLabelW },
      { text: studentInfo?.grade || '', width: infoLabelW },
      { text: studentInfo?.studentId || '', width: infoLabelW },
      { text: studentInfo?.className || '', width: infoLabelW },
      { text: studentInfo?.name || '', width: infoLabelW },
    ], 24);

    cursorY += 14;
    doc.font('KR-Bold').fontSize(11).text('결석사유', pageLeft, cursorY);
    cursorY += 16;
    doc.font('KR').fontSize(8.5).text('아래 결석사유 중 해당되는 곳에 체크하고 증빙서류를 첨부하여 제출하시기 바랍니다.', pageLeft, cursorY, { width: pageWidth });
    cursorY += 18;

    // ── 결석사유 표 (좌: 1~5, 우: 6~9) ──
    const checkW = 20, reasonW = pageWidth / 2 - checkW - 60, docW = 60;
    const leftReasons = REASON_LIST.slice(0, 5);
    const rightReasons = REASON_LIST.slice(5, 9);
    const minRowH = 22;
    for (let i = 0; i < 5; i++) {
      const l = leftReasons[i];
      const r = rightReasons[i];
      // 셀 내용 중 가장 긴 줄바꿈을 기준으로 행 높이를 계산해 텍스트가 잘리지 않게 한다
      doc.font('KR').fontSize(8);
      const lReasonH = doc.heightOfString(`${l.id}. ${l.text}`, { width: reasonW - 8 });
      doc.font('KR').fontSize(7.5);
      const lDocH = doc.heightOfString(l.doc, { width: docW - 4 });
      let rReasonH = 0, rDocH = 0;
      if (r) {
        doc.font('KR').fontSize(8);
        rReasonH = doc.heightOfString(`${r.id}. ${r.text}`, { width: reasonW - 8 });
        doc.font('KR').fontSize(7.5);
        rDocH = doc.heightOfString(r.doc, { width: docW - 4 });
      }
      const rowH = Math.max(minRowH, lReasonH + 10, lDocH + 10, rReasonH + 10, rDocH + 10);
      const rowY = cursorY;
      doc.rect(pageLeft, rowY, checkW, rowH).stroke();
      doc.font('KR-Bold').fontSize(11).text(String(reason) === l.id ? '■' : '□', pageLeft, rowY + 5, { width: checkW, align: 'center' });
      doc.rect(pageLeft + checkW, rowY, reasonW, rowH).stroke();
      doc.font('KR').fontSize(8).text(`${l.id}. ${l.text}`, pageLeft + checkW + 4, rowY + rowH / 2 - lReasonH / 2, { width: reasonW - 8 });
      doc.rect(pageLeft + checkW + reasonW, rowY, docW, rowH).stroke();
      doc.font('KR').fontSize(7.5).text(l.doc, pageLeft + checkW + reasonW + 2, rowY + rowH / 2 - lDocH / 2, { width: docW - 4, align: 'center' });

      const rx = pageLeft + checkW + reasonW + docW;
      doc.rect(rx, rowY, checkW, rowH).stroke();
      if (r) {
        doc.font('KR-Bold').fontSize(11).text(String(reason) === r.id ? '■' : '□', rx, rowY + 5, { width: checkW, align: 'center' });
        doc.rect(rx + checkW, rowY, reasonW, rowH).stroke();
        doc.font('KR').fontSize(8).text(`${r.id}. ${r.text}`, rx + checkW + 4, rowY + rowH / 2 - rReasonH / 2, { width: reasonW - 8 });
        doc.rect(rx + checkW + reasonW, rowY, docW, rowH).stroke();
        doc.font('KR').fontSize(7.5).text(r.doc, rx + checkW + reasonW + 2, rowY + rowH / 2 - rDocH / 2, { width: docW - 4, align: 'center' });
      } else {
        doc.rect(rx + checkW, rowY, reasonW, rowH).stroke();
        doc.rect(rx + checkW + reasonW, rowY, docW, rowH).stroke();
      }
      cursorY += rowH;
    }

    cursorY += 14;
    doc.font('KR-Bold').fontSize(11).text('결석기간', pageLeft, cursorY);
    cursorY += 16;
    doc.font('KR').fontSize(10).text(
      `${formattedStartDate}  ～  ${formattedEndDate}  (${daysCount}일간)`,
      pageLeft, cursorY, { width: pageWidth }
    );
    cursorY += 26;

    doc.font('KR-Bold').fontSize(11).text('결석과목', pageLeft, cursorY);
    cursorY += 18;

    const subjectCols = [pageWidth * 0.42, pageWidth * 0.18, pageWidth * 0.2, pageWidth * 0.2];
    drawRow([
      { text: '과목명', width: subjectCols[0], bold: true },
      { text: '담당교수', width: subjectCols[1], bold: true },
      { text: '수업일', width: subjectCols[2], bold: true },
      { text: '수업시간', width: subjectCols[3], bold: true },
    ], 20);

    const subjectRows = Array.isArray(subjects) ? subjects.filter((s: any) => s?.name?.trim()) : [];
    for (const sub of subjectRows) {
      let formattedSubDate = '';
      if (sub?.date) {
        const sd = new Date(sub.date);
        if (!isNaN(sd.getTime())) formattedSubDate = `${sd.getMonth() + 1}/${sd.getDate()}`;
      }
      const trimmedTime = sub?.time?.trim() || '';
      const formattedSubTime = trimmedTime && !trimmedTime.endsWith('교시') ? `${trimmedTime}교시` : trimmedTime;
      drawRow([
        { text: sub?.name || '', width: subjectCols[0], align: 'left' },
        { text: sub?.professor || '', width: subjectCols[1] },
        { text: formattedSubDate, width: subjectCols[2] },
        { text: formattedSubTime, width: subjectCols[3] },
      ], 20);
    }

    cursorY += 30;
    doc.font('KR').fontSize(10).text(
      '상기와 같은 사유로 출석인정허가원을 제출하오니 허락하여 주시기 바랍니다.',
      pageLeft, cursorY, { width: pageWidth, align: 'center' }
    );
    cursorY += 30;
    doc.text(todayFormatted, pageLeft, cursorY, { width: pageWidth, align: 'center' });
    cursorY += 30;
    const spacedName = studentInfo?.name ? studentInfo.name.split('').join('  ') : '';
    doc.text(`신  청  자 :    ${spacedName}    (인)`, pageLeft, cursorY, { width: pageWidth, align: 'center' });
    cursorY += 36;
    doc.font('KR-Bold').fontSize(13).text('신구대학교총장 귀하', pageLeft, cursorY, { width: pageWidth, align: 'center' });

    doc.end();
    const pdfBuffer = await donePromise;

    const fileName = `출석인정허가원_${studentInfo?.name}(${studentInfo?.studentId}).pdf`;
    const encodedFileName = encodeURIComponent(fileName);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename*=UTF-8''${encodedFileName}`,
      },
    });
  } catch (error: any) {
    console.error('PDF 생성 에러:', error);
    return NextResponse.json({ error: error.message || 'PDF 생성에 실패했습니다.' }, { status: 500 });
  }
}
