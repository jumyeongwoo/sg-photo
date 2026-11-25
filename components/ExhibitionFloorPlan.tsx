"use client";
import React, { useMemo } from 'react';
import { FloorDef, getSlotGeometries, SLOT_THICKNESS, WALL_THICKNESS, Point } from '@/lib/exhibitionLayout';

export type FloorPlanSlot = {
  id: number;
  floor: number;
  zone: string;
  slot_no: number;
  label: string;
  slot_type: 'photo' | 'video';
  is_active: boolean;
  reservations: { student_id: string; name?: string }[];
};

type Props = {
  floorDef: FloorDef;
  slots: FloorPlanSlot[];
  onSlotClick?: (slot: FloorPlanSlot) => void;
  // 학생 화면: 본인 분야의 자리만 선택 가능하게 하고 나머지는 흐리게
  selectableType?: 'photo' | 'video' | null;
  highlightStudentId?: string | null;
  // 관리자 화면: 선점된 자리 바깥쪽(방 안쪽 방향)에 선점자 이름 표시
  showNames?: boolean;
  // 이미지 다운로드용으로 SVG 요소를 넘겨받음
  svgRef?: React.Ref<SVGSVGElement>;
};

// 한글은 글자 폭이 1em, 영문/숫자/기호는 약 0.6em으로 보고 글자 크기를 정함
const estimateEm = (text: string) => Array.from(text).reduce((sum, ch) => sum + (/[가-힣ㄱ-ㅎ]/.test(ch) ? 1 : 0.6), 0);

// 영상 팀처럼 여러 명이면 이름을 모두 잇고, 너무 길면 "첫 이름 외 n"으로 줄임
const namesLabel = (reservations: { student_id: string; name?: string }[]) => {
  const names = reservations.map(r => r.name || r.student_id);
  if (names.length <= 1) return names[0] || '';
  const joined = names.join('·');
  return estimateEm(joined) <= 9 ? joined : `${names[0]} 외 ${names.length - 1}`;
};

// 사이트 테마(neutral 계열 다크)에 맞춘 색
export const PLAN_COLORS = {
  photo: '#f43f5e', // rose-500
  video: '#3b82f6', // blue-500
  mine: '#22c55e', // green-500
  inactive: '#52525b', // zinc-600
  floor: '#1c1c1f',
  floorStroke: '#3f3f46',
  block: '#141416',
  wall: '#a1a1aa',
  text: '#71717a',
  window: '#38bdf8',
  partition: '#52525b',
};

const toPoints = (pts: Point[]) => pts.map(p => p.join(',')).join(' ');

export default function ExhibitionFloorPlan({ floorDef, slots, onSlotClick, selectableType, highlightStudentId, showNames, svgRef }: Props) {
  const geometries = useMemo(() => getSlotGeometries(floorDef), [floorDef]);
  // 이름을 놓을 방향(방 안쪽)을 정하기 위한 전시 공간의 대략적인 중심
  const floorCenter = useMemo(() => {
    const pts = floorDef.floorArea;
    return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length] as Point;
  }, [floorDef]);
  const slotMap = useMemo(() => {
    const m = new Map<string, FloorPlanSlot>();
    slots.forEach(s => m.set(`${s.zone}-${s.slot_no}`, s));
    return m;
  }, [slots]);

  // 불필요한 여백 없이 실제 도형(건물 + 배지 + 안내문)만 감싸는 viewBox
  const viewBox = useMemo(() => {
    const xs: number[] = []; const ys: number[] = [];
    floorDef.building.forEach(([x, y]) => { xs.push(x); ys.push(y); });
    floorDef.zones.forEach(z => { xs.push(z.labelAt[0] - 90, z.labelAt[0] + 90); ys.push(z.labelAt[1] - 30, z.labelAt[1] + 30); });
    floorDef.notes.forEach(n => { const half = n.rotate ? 20 : n.text.length * 8; xs.push(n.at[0] - half, n.at[0] + half); ys.push(n.at[1] - 20, n.at[1] + 20); });
    const pad = 16;
    const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad;
    return `${minX} ${minY} ${Math.max(...xs) + pad - minX} ${Math.max(...ys) + pad - minY}`;
  }, [floorDef]);

  return (
    <svg
      ref={svgRef}
      viewBox={viewBox}
      className="w-full h-auto select-none min-w-[640px] md:min-w-0"
      role="img"
      aria-label={`${floorDef.title} 배치도`}
      style={{ fontFamily: "'Pretendard', 'Pretendard Variable', -apple-system, BlinkMacSystemFont, system-ui, sans-serif" }}
    >
      {/* 바닥 */}
      {floorDef.floorAreaPath ? (
        <path d={floorDef.floorAreaPath} fill={PLAN_COLORS.floor} stroke={PLAN_COLORS.floorStroke} strokeWidth={2} strokeLinejoin="round" />
      ) : (
        <polygon points={toPoints(floorDef.floorArea)} fill={PLAN_COLORS.floor} stroke={PLAN_COLORS.floorStroke} strokeWidth={2} strokeLinejoin="round" />
      )}

      {/* 전시 불가 영역 */}
      {floorDef.blocks.map((b, i) => (
        <g key={i}>
          <polygon points={toPoints(b.points)} fill={PLAN_COLORS.block} stroke={PLAN_COLORS.floorStroke} strokeWidth={2} strokeLinejoin="round" />
          {b.label && b.labelAt && (
            <text x={b.labelAt[0]} y={b.labelAt[1]} fontSize={26} fill={PLAN_COLORS.text} textAnchor="middle" dominantBaseline="middle" fontWeight={600}>{b.label}</text>
          )}
        </g>
      ))}

      {/* 건물 외벽 */}
      {floorDef.buildingPath ? (
        <path d={floorDef.buildingPath} fill="none" stroke={PLAN_COLORS.wall} strokeWidth={5} strokeLinejoin="round" opacity={0.9} />
      ) : (
        <polygon points={toPoints(floorDef.building)} fill="none" stroke={PLAN_COLORS.wall} strokeWidth={5} strokeLinejoin="round" opacity={0.9} />
      )}

      {/* 창문 */}
      {floorDef.windows.map((w, i) => (
        <polyline key={i} points={toPoints(w)} fill="none" stroke={PLAN_COLORS.window} strokeWidth={6} strokeLinecap="round" opacity={0.85} />
      ))}

      {/* 문틀/창틀 */}
      {floorDef.frames.map((f, i) => (
        <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} rx={3} fill="#0a0a0a" stroke={PLAN_COLORS.wall} strokeWidth={3}
          transform={f.angle ? `rotate(${f.angle} ${f.x} ${f.y})` : undefined} />
      ))}

      {/* 기둥 */}
      {floorDef.pillars.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={22} fill="#0a0a0a" stroke={PLAN_COLORS.wall} strokeWidth={4} />
      ))}

      {/* 안내 텍스트 */}
      {floorDef.notes.map((n, i) => (
        <text key={i} x={n.at[0]} y={n.at[1]} fontSize={n.emphasis ? 26 : 24} fontWeight={n.emphasis ? 700 : 400} fill={n.emphasis ? '#fbbf24' : PLAN_COLORS.text} textAnchor="middle" dominantBaseline="middle" letterSpacing={1}
          transform={n.rotate ? `rotate(${n.rotate} ${n.at[0]} ${n.at[1]})` : undefined}>{n.text}</text>
      ))}

      {/* 양면 가벽 본체 */}
      {floorDef.zones.filter(z => z.doubleSided && z.path).map(z => (
        <polyline key={z.zone} points={toPoints(z.path!)} fill="none" stroke={PLAN_COLORS.partition} strokeWidth={WALL_THICKNESS} strokeLinejoin="round" strokeLinecap="round" />
      ))}

      {/* 자리 */}
      {geometries.map(g => {
        const slot = slotMap.get(`${g.zone}-${g.slot_no}`);
        const type = slot?.slot_type || 'photo';
        const color = PLAN_COLORS[type];
        const taken = !!slot && slot.reservations.length > 0;
        const mine = !!highlightStudentId && !!slot && slot.reservations.some(r => r.student_id === highlightStudentId);
        const inactive = !!slot && !slot.is_active;
        const selectable = !!slot && !!onSlotClick;
        const dimmed = !!selectableType && type !== selectableType;
        const label = `${g.zone}${g.slot_no}`;
        const upright = Math.abs(g.angle) > 90;
        // 이웃 자리와 외곽선이 붙어 보이지 않도록 실제 길이보다 조금 짧게 그림
        const drawLen = g.length * 0.9;

        // 빈 자리: 외곽선만 / 선점됨: 분야 색으로 채움 / 내 자리: 초록 채움 / 비활성: 회색 점선
        const fill = inactive ? 'rgba(82,82,91,0.35)' : mine ? PLAN_COLORS.mine : taken ? color : 'rgba(0,0,0,0)';
        const stroke = inactive ? PLAN_COLORS.inactive : mine ? PLAN_COLORS.mine : color;
        const textFill = inactive ? '#a1a1aa' : mine || taken ? '#ffffff' : color;
        const names = slot?.reservations.map(r => r.name || r.student_id).join(', ');

        // 이름 라벨: 양면 가벽은 가벽 반대쪽, 벽면 자리는 방 안쪽(전시 공간 중심 방향)으로 붙임
        const rad = (g.angle * Math.PI) / 180;
        const normal: Point = [-Math.sin(rad), Math.cos(rad)];
        const towardCenter = (floorCenter[0] - g.cx) * normal[0] + (floorCenter[1] - g.cy) * normal[1] >= 0 ? 1 : -1;
        const nameSide = g.side !== 0 ? g.side : towardCenter;
        const nameText = showNames && taken && slot ? namesLabel(slot.reservations) : '';
        // 팀(여러 명)은 자리 폭보다 조금 넓게 써도 됨 — 영상 자리는 주변이 비어 있음
        const nameBudget = g.length * ((slot?.reservations.length || 0) > 1 ? 1.7 : 1.02);
        const nameFont = nameText ? Math.max(13, Math.min(17, nameBudget / estimateEm(nameText))) : 0;
        const nameOffset = nameSide * (SLOT_THICKNESS / 2 + 4 + nameFont * 0.62);

        return (
          <g
            key={`${g.zone}-${g.slot_no}`}
            transform={`translate(${g.cx} ${g.cy}) rotate(${g.angle})`}
            opacity={dimmed ? 0.3 : 1}
            onClick={() => slot && selectable && onSlotClick?.(slot)}
            style={{ cursor: selectable ? 'pointer' : 'default' }}
          >
            <title>{slot ? `${slot.label} · ${type === 'video' ? '영상' : '사진'}${inactive ? ' · 사용 안 함' : taken ? ` · ${names}` : ' · 비어 있음'}` : ''}</title>
            {/* 터치 영역을 넓히기 위한 투명 히트박스 */}
            <rect x={-g.length / 2} y={-SLOT_THICKNESS / 2 - 8} width={g.length} height={SLOT_THICKNESS + 16} fill="transparent" />
            <rect
              x={-drawLen / 2} y={-SLOT_THICKNESS / 2} width={drawLen} height={SLOT_THICKNESS} rx={5}
              fill={fill}
              stroke={stroke}
              strokeWidth={mine ? 4 : 3}
              strokeDasharray={inactive ? '8 6' : undefined}
            />
            <text
              fontSize={Math.min(18, drawLen / 4.5)}
              fontWeight={800}
              fill={textFill}
              textAnchor="middle"
              dominantBaseline="central"
              letterSpacing={0.5}
              transform={upright ? 'rotate(180)' : undefined}
              style={{ pointerEvents: 'none' }}
            >
              {label}
            </text>
            {nameText && (
              <text
                transform={`translate(0 ${nameOffset})${upright ? ' rotate(180)' : ''}`}
                fontSize={nameFont}
                fontWeight={700}
                fill={inactive ? '#a1a1aa' : '#fafafa'}
                textAnchor="middle"
                dominantBaseline="central"
                paintOrder="stroke"
                stroke="#0a0a0a"
                strokeWidth={4}
                strokeLinejoin="round"
                style={{ pointerEvents: 'none' }}
              >
                {nameText}
              </text>
            )}
          </g>
        );
      })}

      {/* 구역 배지 */}
      {floorDef.zones.map(z => {
        const zoneSlots = slots.filter(s => s.zone === z.zone);
        const active = zoneSlots.filter(s => s.is_active);
        const taken = active.filter(s => s.reservations.length > 0).length;
        const countText = zoneSlots.length ? `${taken}/${active.length}` : String(z.count);
        const w = 64 + countText.length * 15;
        const zoneType = zoneSlots[0]?.slot_type || (z.zone === 'V' ? 'video' : 'photo');
        return (
          <g key={z.zone} transform={`translate(${z.labelAt[0]} ${z.labelAt[1]})`} style={{ pointerEvents: 'none' }}>
            <rect x={-w / 2} y={-22} width={w} height={44} rx={22} fill="#09090b" stroke="#3f3f46" strokeWidth={2} />
            <circle cx={-w / 2 + 22} cy={0} r={15} fill="#fafafa" />
            <text x={-w / 2 + 22} y={1} fontSize={19} fontWeight={900} fill="#09090b" textAnchor="middle" dominantBaseline="central">{z.zone}</text>
            <text x={-w / 2 + 46} y={1} fontSize={21} fontWeight={800} fill={PLAN_COLORS[zoneType]} textAnchor="start" dominantBaseline="central">{countText}</text>
          </g>
        );
      })}
    </svg>
  );
}
