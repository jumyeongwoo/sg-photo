// 졸업전시 배치도 도형 정의. 단위는 mm(도면 치수 그대로), SVG viewBox도 mm 좌표를 그대로 씀.
// 자리(슬롯)의 위치는 DB에 저장하지 않고 구역(zone)의 중심선 폴리라인 위에 개수만큼 등간격으로 놓아 계산함.

export type Point = [number, number];

export type ZoneDef = {
  zone: string;
  count: number;
  // 자리들이 놓이는 중심선 (벽에서 안쪽으로 약간 들어온 선)
  path: Point[];
  // 안내용 라벨 위치
  labelAt: Point;
};

export type FloorDef = {
  floor: number;
  title: string;
  meta: string;
  width: number;
  height: number;
  // 전시 공간(베이지) 외곽선
  outline: Point[];
  // 창고/계단/사무실 등 사용 불가 영역 (회색)
  blocks: { points: Point[]; label: string; labelAt: Point }[];
  // 창문 표시선
  windows: Point[][];
  // 출입문 등 텍스트 표기
  notes: { at: Point; text: string }[];
  pillars: Point[];
  zones: ZoneDef[];
};

export const SLOT_LENGTH = 1200;
export const SLOT_THICKNESS = 320;

export const FLOORS: FloorDef[] = [
  {
    floor: 1,
    title: '1층 전시실',
    meta: '층고 2.9M · 53평',
    width: 17800,
    height: 12600,
    outline: [
      [0, 4300], [8600, 4300], [8600, 1400], [11300, 1400], [17100, 4300],
      [15200, 11900], [10300, 9400], [9400, 9400], [0, 9400],
    ],
    blocks: [
      { points: [[0, 0], [11300, 0], [11300, 1400], [8600, 1400], [8600, 4300], [0, 4300]], label: 'STOCK · STAIRS · INFO', labelAt: [4300, 2300] },
    ],
    windows: [
      [[60, 5600], [60, 8600]],
      [[800, 9340], [3000, 9340]],
      [[3900, 9340], [6200, 9340]],
    ],
    notes: [
      { at: [7800, 9850], text: '출입문' },
      { at: [1900, 9850], text: 'WINDOW' },
      { at: [5050, 9850], text: 'WINDOW' },
    ],
    pillars: [[14400, 5400]],
    zones: [
      { zone: 'A', count: 5, path: [[11500, 1950], [16650, 4500]], labelAt: [14200, 2500] },
      { zone: 'B', count: 5, path: [[16650, 4900], [15000, 11250]], labelAt: [16800, 8200] },
      { zone: 'C', count: 4, path: [[14700, 11450], [10700, 9450]], labelAt: [11900, 11600] },
      { zone: 'D', count: 6, path: [[600, 8950], [8400, 8950]], labelAt: [4500, 8300] },
      { zone: 'E', count: 12, path: [[8300, 6900], [11200, 5800], [13000, 5800], [14100, 5000]], labelAt: [11000, 5100] },
    ],
  },
  {
    floor: 2,
    title: '2층 전시실',
    meta: '층고 2.4M · 47평',
    width: 18400,
    height: 11000,
    outline: [
      [0, 2900], [13800, 2900], [17600, 2900], [15600, 10200],
      [13900, 9800], [13900, 8300], [13600, 7400], [12900, 6800], [12000, 6600],
      [11100, 6900], [10500, 7600], [10300, 8500], [0, 7900],
    ],
    blocks: [
      { points: [[0, 0], [6200, 0], [11300, 600], [17600, 2900], [0, 2900]], label: 'STAIRS · OFFICE', labelAt: [7500, 1500] },
      { points: [[2000, 2900], [3000, 2900], [3000, 3600], [2600, 3600], [2600, 3900], [2000, 3900]], label: '안내데스크', labelAt: [4300, 3450] },
    ],
    windows: [
      [[60, 3200], [60, 7700]],
    ],
    notes: [
      { at: [15800, 4350], text: '기둥' },
    ],
    pillars: [[15800, 3700]],
    zones: [
      { zone: 'F', count: 6, path: [[6000, 3350], [12800, 3350]], labelAt: [9400, 4100] },
      { zone: 'G', count: 8, path: [[600, 7450], [10100, 7950]], labelAt: [5400, 6900] },
      { zone: 'V', count: 2, path: [[15300, 3300], [15000, 9700]], labelAt: [14300, 6000] },
    ],
  },
];

export type SlotGeometry = {
  floor: number;
  zone: string;
  slot_no: number;
  cx: number;
  cy: number;
  angle: number; // deg
};

function polylineLength(path: Point[]) {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  }
  return total;
}

function pointAt(path: Point[], dist: number): { p: Point; angle: number } {
  let remaining = dist;
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1];
    const [x1, y1] = path[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (remaining <= seg || i === path.length - 1) {
      const t = seg === 0 ? 0 : Math.min(1, remaining / seg);
      return { p: [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], angle: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI };
    }
    remaining -= seg;
  }
  return { p: path[0], angle: 0 };
}

// 2층 V 구역(영상)은 벽을 따라 늘어선 게 아니라 두 군데 따로 있는 자리라 위치를 직접 지정함.
const FIXED_SLOTS: Record<string, { cx: number; cy: number; angle: number }[]> = {
  '2-V': [
    { cx: 15300, cy: 3250, angle: 0 },
    { cx: 14900, cy: 9800, angle: 20 },
  ],
};

export function getSlotGeometries(floorDef: FloorDef): SlotGeometry[] {
  const out: SlotGeometry[] = [];
  for (const z of floorDef.zones) {
    const fixed = FIXED_SLOTS[`${floorDef.floor}-${z.zone}`];
    if (fixed) {
      fixed.forEach((f, i) => out.push({ floor: floorDef.floor, zone: z.zone, slot_no: i + 1, ...f }));
      continue;
    }
    const total = polylineLength(z.path);
    for (let i = 0; i < z.count; i++) {
      const { p, angle } = pointAt(z.path, ((i + 0.5) / z.count) * total);
      out.push({ floor: floorDef.floor, zone: z.zone, slot_no: i + 1, cx: p[0], cy: p[1], angle });
    }
  }
  return out;
}

export const EXHIBITION_CATEGORIES = ['사진(상업)', '사진(순수)', '사진(매체)', '영상(개인)', '영상(팀)'] as const;
export type ExhibitionCategory = (typeof EXHIBITION_CATEGORIES)[number];

export const slotTypeForCategory = (category: string | null | undefined): 'photo' | 'video' | null => {
  if (!category) return null;
  return category.startsWith('영상') ? 'video' : 'photo';
};
