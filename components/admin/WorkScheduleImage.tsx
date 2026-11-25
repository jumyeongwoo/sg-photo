import React from 'react';

// 관리자 > 근무 일정표: 학과에서 쓰던 "N월 근무 일정표" 양식을 그대로 그린 SVG.
// 화면 미리보기와 PNG 저장(lib/floorPlanExport의 downloadSvgPng)에 같은 SVG를 쓴다.

// short: 날짜 칸 이름표에 쓸 이름 (지금은 전체 이름 그대로)
export type WorkMember = { name: string; short: string; color: string };
export type WorkContact = { id: number; label: string; phone: string; color?: string; emphasize?: boolean };

export const WORK_COLORS = ['#8BC34A', '#5DADE2', '#D6589B', '#F5A623', '#9B6BD3', '#26A69A'];

export const WIDTH = 1333;
// A4 가로 비율(297×210mm). PNG로 저장할 때 A4_PNG_SCALE배 하면 300dpi A4(3508×2480)가 됨
export const HEIGHT = WIDTH * 210 / 297; // ≈ 942.5
export const A4_PNG_SCALE = 3508 / WIDTH;

const MONTHS_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const SUN = '#D9534F';
const SAT = '#4A6FA5';
const INK = '#1F2937';
const SUB = '#8A94A6';
const LINE = '#E5E9F0';
// 연락처 이름은 근무자·조교·사무실 구분 없이 모두 같은 크기
const CONTACT_LABEL_SIZE = 17;

// 한글 1em, 그 외 0.6em으로 폭을 어림해서, 칸을 넘는 이름은 글자 크기를 줄이지 않고 끝을 "…"로 자름
const emWidth = (text: string) => Array.from(text).reduce((sum, ch) => sum + (/[가-힣ㄱ-ㅎ]/.test(ch) ? 1 : 0.6), 0);
const fitText = (text: string, fontSize: number, maxWidth: number) => {
  if (emWidth(text) * fontSize <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && (emWidth(chars.join('')) + 1) * fontSize > maxWidth) chars.pop();
  return `${chars.join('')}…`;
};

export const dateKey = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// 그 달을 일요일 시작 주 단위로 나눈 칸(빈 칸은 null)
export function monthWeeks(year: number, month: number): (number | null)[][] {
  const first = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

type Props = {
  year: number;
  month: number;
  title: string;
  members: WorkMember[];
  assignments: Record<string, string[]>;
  contacts: WorkContact[];
  svgRef?: React.Ref<SVGSVGElement>;
  className?: string;
};

export default function WorkScheduleImage({ year, month, title, members, assignments, contacts, svgRef, className }: Props) {
  const memberMap = new Map(members.map(m => [m.name, m]));
  const weeks = monthWeeks(year, month);

  // 달력 카드
  const conX = 64, conW = 1205, conH = 142, conY = HEIGHT - 28 - conH;
  const calX = 64, calY = 136, calW = 1205, calH = conY - 28 - calY, headH = 50;
  const colW = calW / 7;
  const rowH = (calH - headH) / weeks.length;

  // 연락처 카드
  const shownContacts = contacts.slice(0, 6);
  const conColW = (conW - 44) / Math.max(1, shownContacts.length);

  // 오른쪽 위 근무자 범례 (오른쪽 정렬)
  const legendW = 134, legendGap = 16;
  const legendStart = calX + calW - (members.length * legendW + (members.length - 1) * legendGap);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={className}
      role="img"
      aria-label={title}
      style={{ fontFamily: "'Pretendard', 'Pretendard Variable', -apple-system, BlinkMacSystemFont, system-ui, sans-serif" }}
    >
      <rect x={0} y={0} width={WIDTH} height={HEIGHT} fill="#F4F6FB" />

      {/* 제목 */}
      <rect x={64} y={40} width={6} height={72} rx={2} fill="#8BC34A" />
      <text x={84} y={54} fontSize={15} letterSpacing={1.5} fill={SUB}>{`${year}  /  ${MONTHS_EN[month - 1]}`}</text>
      <text x={84} y={104} fontSize={40} fontWeight={800} fill={INK}>{title}</text>

      {/* 근무자 범례 */}
      {members.map((m, i) => {
        const x = legendStart + i * (legendW + legendGap);
        return (
          <g key={m.name}>
            <rect x={x} y={77} width={legendW} height={39} rx={9} fill={m.color} fillOpacity={0.12} />
            <circle cx={x + 20} cy={96.5} r={5} fill={m.color} />
            <text x={x + 34} y={97} fontSize={15} fontWeight={600} fill={m.color} dominantBaseline="central">{m.name}</text>
          </g>
        );
      })}

      {/* 달력 */}
      <rect x={calX} y={calY} width={calW} height={calH} rx={12} fill="#FFFFFF" stroke={LINE} />
      <path d={`M${calX + 12},${calY} h${calW - 24} a12,12 0 0 1 12,12 v${headH - 12} h-${calW} v-${headH - 12} a12,12 0 0 1 12,-12 z`} fill="#F1F4F9" />
      {WEEKDAYS.map((w, i) => (
        <text key={w} x={calX + i * colW + 12} y={calY + headH / 2 + 1} fontSize={16} fontWeight={600} dominantBaseline="central" fill={i === 0 ? SUN : i === 6 ? SAT : '#374151'}>{w}</text>
      ))}
      {/* 칸 구분선 */}
      {Array.from({ length: 6 }, (_, i) => (
        <line key={`v${i}`} x1={calX + (i + 1) * colW} y1={calY} x2={calX + (i + 1) * colW} y2={calY + calH} stroke={LINE} />
      ))}
      {weeks.map((_, r) => (
        <line key={`h${r}`} x1={calX} y1={calY + headH + r * rowH} x2={calX + calW} y2={calY + headH + r * rowH} stroke={LINE} />
      ))}

      {weeks.map((week, r) => week.map((day, c) => {
        if (!day) return null;
        const x = calX + c * colW, y = calY + headH + r * rowH;
        const people = (assignments[dateKey(year, month, day)] || []).map(n => memberMap.get(n)).filter(Boolean) as WorkMember[];
        const lead = people[0];
        const numColor = lead ? lead.color : c === 0 ? SUN : c === 6 ? SAT : INK;
        const pillW = people.length > 1 ? Math.min(88, (colW - 26 - (people.length - 1) * 6) / people.length) : 88;
        const pillFont = Math.min(15, (pillW - 10) / 3.1);
        return (
          <g key={`${r}-${c}`}>
            {lead && <rect x={x + 6} y={y + 6} width={colW - 12} height={rowH - 12} rx={8} fill={people.length > 1 ? '#EEF1F6' : lead.color} fillOpacity={people.length > 1 ? 1 : 0.13} />}
            <text x={x + 16} y={y + Math.min(34, rowH * 0.42)} fontSize={20} fill={numColor}>{day}</text>
            {people.map((p, i) => {
              const px = x + 12 + i * (pillW + 6);
              const py = y + Math.min(50, rowH * 0.56);
              return (
                <g key={p.name}>
                  <rect x={px} y={py} width={pillW} height={26} rx={7} fill={p.color} />
                  <text x={px + pillW / 2} y={py + 13.5} fontSize={pillFont} fontWeight={600} fill="#FFFFFF" textAnchor="middle" dominantBaseline="central">{p.short}</text>
                </g>
              );
            })}
          </g>
        );
      }))}

      {/* 연락처 */}
      <rect x={conX} y={conY} width={conW} height={conH} rx={12} fill="#FFFFFF" stroke={LINE} />
      <text x={conX + 22} y={conY + 32} fontSize={17} fontWeight={700} fill={INK}>연락처</text>
      <line x1={conX + 22} y1={conY + 46} x2={conX + conW - 22} y2={conY + 46} stroke={LINE} />
      {shownContacts.map((ct, i) => {
        const x = conX + 22 + i * conColW;
        return (
          <g key={ct.id}>
            <circle cx={x + 4} cy={conY + 74} r={3.5} fill={ct.color || '#6B7280'} />
            <text x={x + 14} y={conY + 74} fontSize={CONTACT_LABEL_SIZE} fontWeight={700} fill={INK} dominantBaseline="central">{fitText(ct.label, CONTACT_LABEL_SIZE, conColW - 24)}</text>
            <text x={x} y={conY + 114} fontSize={21} fontWeight={500} fill={INK}>{ct.phone}</text>
          </g>
        );
      })}
    </svg>
  );
}
