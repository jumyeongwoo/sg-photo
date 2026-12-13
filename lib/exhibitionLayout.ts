// 졸업전시 배치도 도형 정의.
// 좌표는 학과에서 받은 배치도 이미지의 픽셀 좌표를 그대로 옮긴 것(각 층 약 2000px 너비 기준).
// 실제 치수는 mmPerUnit으로 환산한다 (1층: 8,000mm = 680px, 2층: 8,000mm ≈ 705px).
// 자리 위치는 DB에 저장하지 않고 여기서 계산하므로, 도면이 바뀌면 이 파일만 고치면 된다.

export type Point = [number, number];

export type FixedSlot = { cx: number; cy: number; angle: number; length?: number };

export type ZoneDef = {
  zone: string;
  count: number;
  // 자리들이 놓이는 중심선. 양 끝은 구역 전체의 시작/끝(첫 자리의 바깥 모서리 ~ 마지막 자리의 바깥 모서리)이며,
  // 이 선을 count등분해 각 칸의 가운데에 자리를 놓는다. (첫/마지막 자리의 중심을 넣으면 간격이 좁아지니 주의)
  path?: Point[];
  // 위치를 하나하나 직접 지정해야 하는 구역 (창틀/문 때문에 띄엄띄엄 있는 D, 따로 떨어진 V)
  fixed?: FixedSlot[];
  // 가벽처럼 앞뒤 양면으로 전시하는 구역: path 위에 count/2개의 패널을 놓고 양쪽에 자리를 붙인다.
  doubleSided?: boolean;
  // 자리 번호 시작값 (기본 1). 앞 번호를 없앤 구역(예: F2~F6)에 사용
  firstSlotNo?: number;
  // 자리 사이 간격(mm)을 고정. 지정하면 path를 등분하지 않고 자리 + 간격을 이어 붙여 path 가운데에 놓는다.
  gapMm?: number;
  // 자리(작품) 하나의 폭(mm). 기본 SLOT_LENGTH_MM
  slotMm?: number;
  // gapMm과 함께 쓰면 가운데가 아니라 path 시작점에 첫 자리의 바깥 모서리를 맞춘다.
  alignStart?: boolean;
  // 구역 배지(A · 3/5) 위치
  labelAt: Point;
  // 구역 설명
  note?: string;
};

export type FloorDef = {
  floor: number;
  title: string;
  meta: string;
  width: number;
  height: number;
  mmPerUnit: number;
  // 건물 전체 외곽(두꺼운 벽선)
  building: Point[];
  // 전시 공간(바닥)
  floorArea: Point[];
  // 곡선 벽이 있으면 SVG path 문자열로 직접 지정 (building / floorArea 대신 그림)
  buildingPath?: string;
  floorAreaPath?: string;
  // 창고/계단/사무실 등 전시 불가 영역
  blocks: { points: Point[]; label?: string; labelAt?: Point }[];
  // 창문 (하늘색 선)
  windows: Point[][];
  // 문틀/창틀 등 벽에 끼워진 작은 요소
  frames: { x: number; y: number; w: number; h: number; angle?: number }[];
  // 안내 텍스트
  notes: { at: Point; text: string; rotate?: number; emphasis?: boolean }[];
  pillars: Point[];
  zones: ZoneDef[];
};

export const SLOT_LENGTH_MM = 1200;
// 벽면 구역(A·B·C·F·G)은 1인 공간 1,200mm = 작품 폭 최대 1,050 + 옆 작품과 간격 150 (가벽 D·E는 가벽 1개 = 1인)
export const WALL_SPACE_MM = 1200;
export const WALL_GAP_MM = 150;
export const WALL_WORK_MM = WALL_SPACE_MM - WALL_GAP_MM;

export const FLOORS: FloorDef[] = [
  {
    floor: 1,
    title: '1층',
    meta: '32자리',
    width: 2000,
    height: 1180,
    mmPerUnit: 11.76,
    building: [[68, 65], [445, 70], [720, 100], [1195, 178], [1760, 410], [1560, 1085], [1070, 935], [975, 940], [60, 905]],
    floorArea: [[68, 500], [760, 500], [815, 485], [850, 430], [850, 178], [1195, 178], [1760, 410], [1560, 1085], [1070, 935], [975, 940], [60, 905]],
    blocks: [
      { points: [[68, 65], [445, 70], [720, 100], [1195, 178], [850, 178], [850, 430], [815, 485], [760, 500], [68, 500]] },
      { points: [[68, 95], [175, 95], [175, 320], [68, 320]], label: 'S/W', labelAt: [122, 215] },
    ],
    windows: [
      [[62, 670], [62, 860]],
      [[95, 914], [308, 923]],
      [[455, 930], [665, 939]],
    ],
    frames: [
      { x: 320, y: 904, w: 100, h: 22, angle: 2.2 },
      { x: 670, y: 916, w: 82, h: 22, angle: 2.2 },
      { x: 58, y: 598, w: 20, h: 60 },
      { x: 56, y: 880, w: 24, h: 26 },
    ],
    notes: [
      { at: [480, 150], text: 'STOCK' },
      { at: [245, 320], text: 'INFO' },
      { at: [450, 295], text: 'STAIRS' },
      { at: [855, 1012], text: '출입문' },
      { at: [180, 980], text: 'WINDOW' },
      { at: [550, 995], text: 'WINDOW' },
      { at: [20, 760], text: 'WINDOW', rotate: -90 },
      { at: [1530, 458], text: '기둥' },
      { at: [560, 806], text: 'D 구역은 와이어 사용 전시만 가능', emphasis: true },
    ],
    pillars: [[1468, 488]],
    zones: [
      { zone: 'A', gapMm: WALL_GAP_MM, slotMm: WALL_WORK_MM, count: 5, path: [[1212, 207], [1738, 421]], labelAt: [1440, 200] },
      { zone: 'B', gapMm: WALL_GAP_MM, slotMm: WALL_WORK_MM, count: 5, path: [[1729, 456], [1555, 1046]], labelAt: [1720, 900] },
      { zone: 'C', gapMm: WALL_GAP_MM, slotMm: WALL_WORK_MM, count: 4, path: [[1108, 926], [1545, 1060]], labelAt: [1290, 1080] },
      {
        zone: 'D', count: 6, labelAt: [240, 800], note: '창문 가벽존 · 창에 밀착',
        fixed: [
          { cx: 150, cy: 894, angle: 2.2 }, { cx: 255, cy: 898, angle: 2.2 },
          { cx: 510, cy: 908, angle: 2.2 }, { cx: 612, cy: 912, angle: 2.2 },
          { cx: 802, cy: 919, angle: 2.2 }, { cx: 902, cy: 923, angle: 2.2 },
        ],
      },
      {
        zone: 'E', count: 12, doubleSided: true, labelAt: [1000, 740], note: '중앙 가벽존 · 1,200×6 양면',
        path: [[878, 660], [1068, 598], [1270, 598], [1368, 541], [1455, 500]],
      },
    ],
  },
  {
    floor: 2,
    title: '2층',
    meta: '15자리',
    width: 2000,
    height: 1080,
    mmPerUnit: 11.35,
    building: [[60, 10], [455, 13], [705, 45], [1050, 88], [1190, 88], [1772, 300], [1765, 335], [1580, 1010], [1380, 945], [1435, 745], [1120, 745], [1080, 858], [60, 815]],
    buildingPath: 'M60,10 L455,13 L705,45 L1050,88 L1190,88 L1772,300 L1765,335 L1580,1010 L1380,945 L1435,745 A157.5,157.5 0 0 0 1120,745 L1080,858 L60,815 Z',
    floorArea: [[60, 270], [280, 270], [280, 330], [1765, 330], [1580, 1010], [1380, 945], [1435, 745], [1120, 745], [1080, 858], [60, 815]],
    floorAreaPath: 'M60,270 L280,270 L280,330 L1765,330 L1580,1010 L1380,945 L1435,745 A157.5,157.5 0 0 0 1120,745 L1080,858 L60,815 Z',
    blocks: [
      { points: [[60, 10], [455, 13], [705, 45], [1050, 88], [1190, 88], [1772, 300], [1768, 330], [280, 330], [280, 270], [60, 270]] },
      { points: [[280, 335], [320, 335], [320, 405], [375, 405], [375, 445], [280, 445]], label: '안내데스크', labelAt: [480, 425] },
    ],
    windows: [
      [[63, 365], [63, 585]],
      [[63, 650], [63, 810]],
    ],
    frames: [
      { x: 60, y: 280, w: 40, h: 80 },
      { x: 60, y: 585, w: 40, h: 65 },
    ],
    notes: [
      { at: [450, 100], text: 'STAIRS' },
      { at: [1020, 215], text: 'OFFICE' },
      { at: [20, 500], text: 'WINDOW', rotate: -90 },
      { at: [1470, 466], text: '기둥' },
    ],
    pillars: [[1470, 420]],
    zones: [
      // F1을 없앤 F2~F6. F2 시작점(기존 F1 바깥 끝)은 그대로 두고 오른쪽으로 작품 1,050 + 간격 150 (5×1,050 + 4×150 = 5,850mm)
      { zone: 'F', count: 5, firstSlotNo: 2, gapMm: WALL_GAP_MM, slotMm: WALL_WORK_MM, alignStart: true, path: [[643, 357], [1158.4, 357]], labelAt: [820, 432] },
      { zone: 'G', gapMm: WALL_GAP_MM, slotMm: WALL_WORK_MM, count: 8, path: [[94, 795], [1048, 838]], labelAt: [540, 745] },
      {
        zone: 'V', count: 2, labelAt: [1650, 470], note: '영상 자리',
        fixed: [
          { cx: 1575, cy: 357, angle: 0, length: 80 },
          { cx: 1487, cy: 960, angle: 18 },
        ],
      },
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
  length: number; // 도면 단위(px)
  // 양면 가벽일 때 가벽 중심선으로부터 어느 쪽인지 (+1/-1), 일반 자리는 0
  side: 0 | 1 | -1;
};

function polylineLength(path: Point[]) {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return total;
}

function pointAt(path: Point[], dist: number): { p: Point; angle: number; dir: Point } {
  let remaining = dist;
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1];
    const [x1, y1] = path[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (remaining <= seg || i === path.length - 1) {
      const t = seg === 0 ? 0 : Math.min(1, remaining / seg);
      const dir: Point = seg === 0 ? [1, 0] : [(x1 - x0) / seg, (y1 - y0) / seg];
      return { p: [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], angle: (Math.atan2(dir[1], dir[0]) * 180) / Math.PI, dir };
    }
    remaining -= seg;
  }
  return { p: path[0], angle: 0, dir: [1, 0] };
}

export const slotLengthFor = (floorDef: FloorDef) => SLOT_LENGTH_MM / floorDef.mmPerUnit;

// 양면 가벽: 가벽 두께 + 양쪽 자리 두께. 도면 단위(px).
export const WALL_THICKNESS = 10;
export const SLOT_THICKNESS = 30;

export function getSlotGeometries(floorDef: FloorDef): SlotGeometry[] {
  const out: SlotGeometry[] = [];
  const defaultLen = slotLengthFor(floorDef);
  for (const z of floorDef.zones) {
    if (z.fixed) {
      z.fixed.forEach((f, i) => out.push({ floor: floorDef.floor, zone: z.zone, slot_no: i + 1, cx: f.cx, cy: f.cy, angle: f.angle, length: f.length ?? defaultLen, side: 0 }));
      continue;
    }
    if (!z.path) continue;
    const total = polylineLength(z.path);
    if (z.doubleSided) {
      const panels = Math.ceil(z.count / 2);
      const offset = WALL_THICKNESS / 2 + SLOT_THICKNESS / 2;
      for (let i = 0; i < panels; i++) {
        const { p, angle, dir } = pointAt(z.path, ((i + 0.5) / panels) * total);
        // 진행 방향 기준 오른쪽(화면에서 아래/바깥쪽)을 1번 면으로 둔다
        const n: Point = [-dir[1], dir[0]];
        const front = i + 1;
        const back = panels + i + 1;
        out.push({ floor: floorDef.floor, zone: z.zone, slot_no: front, cx: p[0] + n[0] * offset, cy: p[1] + n[1] * offset, angle, length: defaultLen, side: 1 });
        if (back <= z.count) out.push({ floor: floorDef.floor, zone: z.zone, slot_no: back, cx: p[0] - n[0] * offset, cy: p[1] - n[1] * offset, angle, length: defaultLen, side: -1 });
      }
      continue;
    }
    const first = z.firstSlotNo ?? 1;
    const len = z.slotMm != null ? z.slotMm / floorDef.mmPerUnit : defaultLen;
    const gap = z.gapMm != null ? z.gapMm / floorDef.mmPerUnit : null;
    const start = gap == null ? 0 : z.alignStart ? 0 : (total - (z.count * len + (z.count - 1) * gap)) / 2;
    for (let i = 0; i < z.count; i++) {
      const dist = gap != null ? start + len / 2 + i * (len + gap) : ((i + 0.5) / z.count) * total;
      const { p, angle } = pointAt(z.path, dist);
      out.push({ floor: floorDef.floor, zone: z.zone, slot_no: first + i, cx: p[0], cy: p[1], angle, length: len, side: 0 });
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
