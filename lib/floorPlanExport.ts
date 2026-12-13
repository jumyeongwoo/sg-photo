// 배치도 SVG를 PNG 이미지로 저장 (관리자 "이미지 다운로드").
// SVG를 <img>로 그리면 페이지에 불러온 웹폰트를 쓰지 못하므로 Pretendard를 SVG 안에 직접 넣어서 그린다.
// 폰트를 못 받아오면(네트워크 차단 등) 기기 기본 글꼴로 그대로 저장한다.

const FONT_BASE = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/woff2';
const FONT_FACES: { file: string; weight: string }[] = [
  { file: 'Pretendard-Regular.woff2', weight: '100 549' },
  { file: 'Pretendard-SemiBold.woff2', weight: '550 649' },
  { file: 'Pretendard-Bold.woff2', weight: '650 749' },
  { file: 'Pretendard-ExtraBold.woff2', weight: '750 900' },
];
const EXPORT_FONT = 'PretendardExport';

let fontCssPromise: Promise<string> | null = null;

const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

function embeddedFontCss(): Promise<string> {
  if (!fontCssPromise) {
    fontCssPromise = Promise.all(FONT_FACES.map(async f => {
      const res = await fetch(`${FONT_BASE}/${f.file}`);
      if (!res.ok) throw new Error(`font ${res.status}`);
      const url = await toDataUrl(await res.blob());
      return `@font-face{font-family:'${EXPORT_FONT}';font-weight:${f.weight};src:url(${url}) format('woff2');}`;
    })).then(parts => parts.join('')).catch(() => {
      fontCssPromise = null; // 다음에 다시 시도할 수 있게
      return '';
    });
  }
  return fontCssPromise;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const escapeXml = (s: string) => s.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c] as string));

// 아무 SVG나 폰트를 넣은 PNG로 저장 (viewBox 크기 × scale 해상도)
export async function downloadSvgPng(svgEl: SVGSVGElement, opts: { filename: string; scale?: number; background?: string }) {
  const scale = opts.scale ?? 2;
  const background = opts.background ?? '#ffffff';
  const [, , vw, vh] = (svgEl.getAttribute('viewBox') || '0 0 1000 1000').split(/\s+/).map(Number);
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('width', String(Math.round(vw * scale)));
  clone.setAttribute('height', String(Math.round(vh * scale)));
  clone.removeAttribute('class');
  clone.style.fontFamily = `'${EXPORT_FONT}', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif`;
  clone.querySelectorAll('title').forEach(t => t.remove());
  const style = document.createElementNS(SVG_NS, 'style');
  style.textContent = await embeddedFontCss();
  clone.insertBefore(style, clone.firstChild);
  await rasterize(clone, Math.round(vw * scale), Math.round(vh * scale), background, opts.filename);
}

async function rasterize(svg: SVGSVGElement, width: number, height: number, background: string, filename: string) {
  const svgText = new XMLSerializer().serializeToString(svg);
  const svgUrl = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('이미지를 만들지 못했습니다.')); img.src = svgUrl; });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('이미지 저장을 지원하지 않는 브라우저입니다.');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('이미지를 저장하지 못했습니다.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

// 화이트(인쇄용) 버전: 화면용 어두운 배치도의 색을 밝은 색으로 바꿔서 저장.
// 배치도(components/ExhibitionFloorPlan.tsx)에 쓰인 색 → 밝은 버전 색. 채움(fill)과 선(stroke)을 따로 바꾼다.
const LIGHT_FILL: Record<string, string> = {
  '#0a0a0a': '#ffffff', // 문틀·기둥 안쪽
  '#1c1c1f': '#ffffff', // 전시 공간 바닥
  '#141416': '#e4e4e7', // 전시 불가 영역
  '#71717a': '#52525b', // 안내 글씨
  '#a1a1aa': '#71717a', // 사용 안 함 자리 글씨
  '#fafafa': '#18181b', // 학생 이름 · 구역 배지 동그라미
  '#09090b': '#ffffff', // 구역 배지 바탕 · 배지 글자
  '#fbbf24': '#b45309', // 강조 안내 글씨
  'rgba(82,82,91,0.35)': 'rgba(161,161,170,0.28)', // 사용 안 함 자리
};
const LIGHT_STROKE: Record<string, string> = {
  '#3f3f46': '#a1a1aa', // 바닥 테두리 · 배지 테두리
  '#a1a1aa': '#27272a', // 건물 외벽 · 문틀 · 기둥
  '#52525b': '#a1a1aa', // 양면 가벽 · 사용 안 함 점선
  '#0a0a0a': '#ffffff', // 학생 이름 글씨 테두리
  '#38bdf8': '#0284c7', // 창문
};

function applyLightTheme(svg: SVGSVGElement) {
  svg.querySelectorAll<SVGElement>('*').forEach(el => {
    const fill = el.getAttribute('fill')?.toLowerCase().replace(/\s+/g, '');
    if (fill && LIGHT_FILL[fill]) el.setAttribute('fill', LIGHT_FILL[fill]);
    const stroke = el.getAttribute('stroke')?.toLowerCase().replace(/\s+/g, '');
    if (stroke && LIGHT_STROKE[stroke]) el.setAttribute('stroke', LIGHT_STROKE[stroke]);
  });
}

export async function downloadFloorPlanPng(svgEl: SVGSVGElement, opts: { filename: string; title: string; subtitle?: string; scale?: number; background?: string; theme?: 'dark' | 'light' }) {
  const scale = opts.scale ?? 2;
  const light = opts.theme === 'light';
  const background = opts.background ?? (light ? '#ffffff' : '#0a0a0a');
  const [vx, vy, vw, vh] = (svgEl.getAttribute('viewBox') || '0 0 1000 1000').split(/\s+/).map(Number);

  // 위쪽에 제목 영역을 덧붙임
  const headerH = opts.subtitle ? 110 : 80;
  const pad = 24;
  const x0 = vx - pad, y0 = vy - headerH, w = vw + pad * 2, h = vh + headerH + pad;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('viewBox', `${x0} ${y0} ${w} ${h}`);
  clone.setAttribute('width', String(Math.round(w * scale)));
  clone.setAttribute('height', String(Math.round(h * scale)));
  clone.removeAttribute('class');
  clone.removeAttribute('role');
  clone.style.fontFamily = `'${EXPORT_FONT}', 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif`;
  // 클릭 영역용 <title> 툴팁은 이미지에 필요 없음
  clone.querySelectorAll('title').forEach(t => t.remove());
  if (light) applyLightTheme(clone);

  const fontCss = await embeddedFontCss();
  const style = document.createElementNS(SVG_NS, 'style');
  style.textContent = fontCss;
  clone.insertBefore(style, clone.firstChild);

  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('x', String(x0)); bg.setAttribute('y', String(y0));
  bg.setAttribute('width', String(w)); bg.setAttribute('height', String(h));
  bg.setAttribute('fill', background);
  clone.insertBefore(bg, style.nextSibling);

  const header = document.createElementNS(SVG_NS, 'g');
  header.innerHTML =
    `<text x="${x0 + pad}" y="${y0 + 52}" font-size="40" font-weight="800" fill="${light ? '#18181b' : '#fafafa'}">${escapeXml(opts.title)}</text>` +
    (opts.subtitle ? `<text x="${x0 + pad}" y="${y0 + 90}" font-size="22" font-weight="400" fill="${light ? '#52525b' : '#a1a1aa'}">${escapeXml(opts.subtitle)}</text>` : '');
  clone.appendChild(header);

  await rasterize(clone, Math.round(w * scale), Math.round(h * scale), background, opts.filename);
}
