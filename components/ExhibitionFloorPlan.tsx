"use client";
import React, { useMemo } from 'react';
import { FloorDef, getSlotGeometries, SLOT_LENGTH, SLOT_THICKNESS } from '@/lib/exhibitionLayout';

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
  showNames?: boolean;
};

const COLORS = {
  photo: { fill: '#e8334a', stroke: '#ff8a98', taken: '#7a1f2a' },
  video: { fill: '#2f6bff', stroke: '#8fb0ff', taken: '#1b3a8a' },
};

export default function ExhibitionFloorPlan({ floorDef, slots, onSlotClick, selectableType, highlightStudentId, showNames }: Props) {
  const geometries = useMemo(() => getSlotGeometries(floorDef), [floorDef]);
  const slotMap = useMemo(() => {
    const m = new Map<string, FloorPlanSlot>();
    slots.forEach(s => m.set(`${s.zone}-${s.slot_no}`, s));
    return m;
  }, [slots]);

  const toPoints = (pts: [number, number][]) => pts.map(p => p.join(',')).join(' ');
  const pad = 500;

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${floorDef.width + pad * 2} ${floorDef.height + pad * 2}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label={`${floorDef.title} 배치도`}
    >
      {/* 전시 공간 */}
      <polygon points={toPoints(floorDef.outline)} fill="#e7d9c7" stroke="#1f1a17" strokeWidth={90} strokeLinejoin="round" />

      {/* 사용 불가 영역 */}
      {floorDef.blocks.map((b, i) => (
        <g key={i}>
          <polygon points={toPoints(b.points)} fill="#f0ebe3" stroke="#1f1a17" strokeWidth={70} strokeLinejoin="round" />
          <text x={b.labelAt[0]} y={b.labelAt[1]} fontSize={440} fill="#7a736b" textAnchor="middle" dominantBaseline="middle" fontWeight={600}>{b.label}</text>
        </g>
      ))}

      {/* 창문 */}
      {floorDef.windows.map((w, i) => (
        <polyline key={i} points={toPoints(w)} fill="none" stroke="#7cc4ff" strokeWidth={110} strokeLinecap="round" />
      ))}

      {/* 기둥 */}
      {floorDef.pillars.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={260} fill="#ffffff" stroke="#1f1a17" strokeWidth={70} />
      ))}

      {floorDef.notes.map((n, i) => (
        <text key={i} x={n.at[0]} y={n.at[1]} fontSize={340} fill="#8a8278" textAnchor="middle" dominantBaseline="middle">{n.text}</text>
      ))}

      {/* 구역 라벨 */}
      {floorDef.zones.map(z => {
        const zoneSlots = slots.filter(s => s.zone === z.zone);
        const taken = zoneSlots.filter(s => s.reservations.length > 0).length;
        return (
          <g key={z.zone}>
            <circle cx={z.labelAt[0]} cy={z.labelAt[1]} r={330} fill="#ffffff" stroke="#1f1a17" strokeWidth={60} />
            <text x={z.labelAt[0]} y={z.labelAt[1] + 20} fontSize={380} fontWeight={800} fill="#1f1a17" textAnchor="middle" dominantBaseline="middle">{z.zone}</text>
            <text x={z.labelAt[0] + 520} y={z.labelAt[1] + 20} fontSize={400} fontWeight={800} fill="#e8334a" textAnchor="start" dominantBaseline="middle">
              {zoneSlots.length ? `${taken}/${zoneSlots.length}` : z.count}
            </text>
          </g>
        );
      })}

      {/* 자리 */}
      {geometries.map(g => {
        const slot = slotMap.get(`${g.zone}-${g.slot_no}`);
        const type = slot?.slot_type || 'photo';
        const palette = COLORS[type];
        const taken = !!slot && slot.reservations.length > 0;
        const mine = !!highlightStudentId && !!slot && slot.reservations.some(r => r.student_id === highlightStudentId);
        const inactive = !!slot && !slot.is_active;
        const selectable = !!slot && !!onSlotClick && (selectableType ? type === selectableType : true);
        const dimmed = !!selectableType && type !== selectableType;
        const fill = inactive ? '#9a948c' : taken ? palette.taken : palette.fill;
        const label = slot ? `${g.zone}${g.slot_no}` : '';
        const firstName = slot?.reservations[0]?.name;

        return (
          <g
            key={`${g.zone}-${g.slot_no}`}
            transform={`translate(${g.cx} ${g.cy}) rotate(${g.angle})`}
            opacity={dimmed ? 0.35 : 1}
            onClick={() => slot && selectable && onSlotClick?.(slot)}
            style={{ cursor: selectable ? 'pointer' : 'default' }}
          >
            <title>{slot ? `${slot.label} · ${type === 'video' ? '영상' : '사진'}${taken ? ` · ${slot.reservations.map(r => r.name || r.student_id).join(', ')}` : ' · 비어 있음'}` : ''}</title>
            <rect
              x={-SLOT_LENGTH / 2} y={-SLOT_THICKNESS / 2} width={SLOT_LENGTH} height={SLOT_THICKNESS} rx={40}
              fill={fill}
              stroke={mine ? '#fde047' : '#ffffff'}
              strokeWidth={mine ? 90 : 50}
              strokeDasharray={inactive ? '120 80' : undefined}
            />
            {taken && !inactive && (
              <line x1={-SLOT_LENGTH / 2 + 80} y1={0} x2={SLOT_LENGTH / 2 - 80} y2={0} stroke="rgba(255,255,255,0.45)" strokeWidth={60} />
            )}
            <text
              y={-SLOT_THICKNESS / 2 - 130}
              fontSize={260}
              fontWeight={700}
              fill="#3b332c"
              textAnchor="middle"
              transform={Math.abs(g.angle) > 90 ? 'rotate(180)' : undefined}
            >
              {label}
            </text>
            {showNames && firstName && (
              <text
                y={SLOT_THICKNESS / 2 + 330}
                fontSize={250}
                fontWeight={600}
                fill="#1f1a17"
                textAnchor="middle"
                transform={Math.abs(g.angle) > 90 ? 'rotate(180)' : undefined}
              >
                {slot!.reservations.length > 1 ? `${firstName} 외 ${slot!.reservations.length - 1}` : firstName}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
