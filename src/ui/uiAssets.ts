export interface UiTextOpts {
  align?: 'l' | 'c' | 'r';
  shadow?: string;
  outline?: string;
  alpha?: number;
  weight?: number;
}

export interface UiAssetsApi {
  LINE: number;
  CAP: number;
  measure: (str: string, weight?: number) => number;
  text: (
    ctx: CanvasRenderingContext2D,
    str: string,
    x: number,
    y: number,
    s?: number,
    color?: string,
    opts?: UiTextOpts
  ) => number;
  icon: (ctx: CanvasRenderingContext2D, name: string, x: number, y: number, s?: number, alpha?: number) => void;
  iconSize: (name: string) => [number, number];
}

const FONT_FAMILY =
  '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Inter",-apple-system,BlinkMacSystemFont,sans-serif';

const ICON_SIZES: Record<string, [number, number]> = {
  flame: [9, 10],
  heart: [9, 9],
  coin: [9, 9],
  skull: [9, 10],
  banner: [9, 10],
  hourglass: [8, 10],
  sound: [10, 9],
  mute: [10, 9],
  archer: [13, 13],
  bombard: [13, 13],
  spire: [13, 13],
  guard: [13, 13],
  ranger: [13, 13],
  musketeer: [13, 13],
  paladin: [13, 13],
  barbarian: [13, 13],
  arcane: [13, 13],
  sorcerer: [13, 13],
  tesla: [13, 13],
  bertha: [13, 13],
  upgrade: [9, 9],
  sell: [9, 9],
  helm: [9, 9],
  hand: [9, 9],
  star: [6, 6],
  starEmpty: [6, 6],
  rally: [12, 12],
  hero: [12, 12],
  meteor: [12, 12],
  reinforce: [12, 12],
  skill: [12, 12],
  armor: [8, 8],
  magicRes: [8, 8],
  settings: [10, 10],
};

function drawStarPath(c: CanvasRenderingContext2D, cx: number, cy: number, rOut: number, rIn: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOut : rIn;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
}

function drawVectorIcon(c: CanvasRenderingContext2D, name: string, w: number, h: number): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const u = Math.min(w, h);
  c.lineJoin = 'round';
  c.lineCap = 'round';

  if (name === 'flame') {
    const g = c.createLinearGradient(cx, h * 0.08, cx, h * 0.94);
    g.addColorStop(0, '#ffe89c');
    g.addColorStop(0.5, '#ff8d2e');
    g.addColorStop(1, '#c83416');
    c.beginPath();
    c.moveTo(cx, h * 0.06);
    c.bezierCurveTo(w * 0.88, h * 0.34, w * 0.92, h * 0.72, cx, h * 0.94);
    c.bezierCurveTo(w * 0.08, h * 0.72, w * 0.14, h * 0.36, cx, h * 0.06);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = u * 0.08;
    c.strokeStyle = '#3a140c';
    c.stroke();
    c.beginPath();
    c.ellipse(cx, h * 0.65, w * 0.16, h * 0.2, 0, 0, Math.PI * 2);
    c.fillStyle = '#fff4c2';
    c.fill();
    return;
  }

  if (name === 'heart') {
    const g = c.createLinearGradient(cx, h * 0.12, cx, h * 0.92);
    g.addColorStop(0, '#ff6d64');
    g.addColorStop(1, '#b62020');
    c.beginPath();
    c.moveTo(cx, h * 0.88);
    c.bezierCurveTo(w * 0.06, h * 0.56, w * 0.08, h * 0.16, cx, h * 0.32);
    c.bezierCurveTo(w * 0.92, h * 0.16, w * 0.94, h * 0.56, cx, h * 0.88);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = u * 0.08;
    c.strokeStyle = '#380c0e';
    c.stroke();
    return;
  }

  if (name === 'coin') {
    const g = c.createRadialGradient(cx - u * 0.14, cy - u * 0.14, u * 0.06, cx, cy, u * 0.44);
    g.addColorStop(0, '#fff2b0');
    g.addColorStop(0.55, '#eab240');
    g.addColorStop(1, '#9d6819');
    c.beginPath();
    c.arc(cx, cy, u * 0.42, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = u * 0.08;
    c.strokeStyle = '#3c2508';
    c.stroke();
    c.beginPath();
    c.arc(cx, cy, u * 0.25, 0, Math.PI * 2);
    c.strokeStyle = '#fff0ae';
    c.lineWidth = u * 0.06;
    c.stroke();
    return;
  }

  if (name === 'skull') {
    const g = c.createLinearGradient(cx, h * 0.1, cx, h * 0.9);
    g.addColorStop(0, '#f6efe0');
    g.addColorStop(1, '#b8ab92');
    c.beginPath();
    c.arc(cx, h * 0.44, u * 0.36, Math.PI * 0.85, Math.PI * 0.15, false);
    c.lineTo(w * 0.68, h * 0.86);
    c.lineTo(w * 0.32, h * 0.86);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    c.lineWidth = u * 0.08;
    c.strokeStyle = '#181a22';
    c.stroke();
    c.fillStyle = '#181a22';
    c.beginPath();
    c.arc(w * 0.36, h * 0.46, u * 0.09, 0, Math.PI * 2);
    c.arc(w * 0.64, h * 0.46, u * 0.09, 0, Math.PI * 2);
    c.fill();
    return;
  }

  if (name === 'banner') {
    c.strokeStyle = '#8b6a44';
    c.lineWidth = u * 0.11;
    c.beginPath();
    c.moveTo(w * 0.18, h * 0.92);
    c.lineTo(w * 0.18, h * 0.08);
    c.stroke();
    const g = c.createLinearGradient(w * 0.2, h * 0.12, w * 0.9, h * 0.72);
    g.addColorStop(0, '#ff7842');
    g.addColorStop(1, '#bd2e1e');
    c.beginPath();
    c.moveTo(w * 0.22, h * 0.12);
    c.lineTo(w * 0.88, h * 0.22);
    c.lineTo(w * 0.72, h * 0.42);
    c.lineTo(w * 0.88, h * 0.62);
    c.lineTo(w * 0.22, h * 0.68);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    c.lineWidth = u * 0.07;
    c.strokeStyle = '#401410';
    c.stroke();
    return;
  }

  if (name === 'sound' || name === 'mute') {
    c.fillStyle = '#efe4cd';
    c.beginPath();
    c.moveTo(w * 0.14, h * 0.38);
    c.lineTo(w * 0.32, h * 0.38);
    c.lineTo(w * 0.54, h * 0.16);
    c.lineTo(w * 0.54, h * 0.84);
    c.lineTo(w * 0.32, h * 0.62);
    c.lineTo(w * 0.14, h * 0.62);
    c.closePath();
    c.fill();
    if (name === 'sound') {
      c.strokeStyle = '#e8b04a';
      c.lineWidth = u * 0.09;
      c.beginPath();
      c.arc(w * 0.56, cy, u * 0.18, -0.75, 0.75);
      c.stroke();
      c.beginPath();
      c.arc(w * 0.56, cy, u * 0.32, -0.85, 0.85);
      c.stroke();
    } else {
      c.strokeStyle = '#e5553c';
      c.lineWidth = u * 0.11;
      c.beginPath();
      c.moveTo(w * 0.66, h * 0.34);
      c.lineTo(w * 0.88, h * 0.66);
      c.moveTo(w * 0.88, h * 0.34);
      c.lineTo(w * 0.66, h * 0.66);
      c.stroke();
    }
    return;
  }

  if (name === 'star' || name === 'starEmpty') {
    drawStarPath(c, cx, cy, u * 0.45, u * 0.2);
    if (name === 'star') {
      const g = c.createLinearGradient(cx, 0, cx, h);
      g.addColorStop(0, '#fff0a4');
      g.addColorStop(1, '#d88c22');
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = '#5c3808';
    } else {
      c.fillStyle = 'rgba(120,130,150,0.22)';
      c.fill();
      c.strokeStyle = 'rgba(180,190,210,0.45)';
    }
    c.lineWidth = u * 0.08;
    c.stroke();
    return;
  }

  if (name === 'helm') {
    const g = c.createLinearGradient(cx, h * 0.1, cx, h * 0.9);
    g.addColorStop(0, '#c6d2e4');
    g.addColorStop(1, '#586478');
    c.beginPath();
    c.arc(cx, h * 0.48, u * 0.34, Math.PI, 0);
    c.lineTo(w * 0.84, h * 0.84);
    c.lineTo(w * 0.6, h * 0.84);
    c.lineTo(w * 0.6, h * 0.56);
    c.lineTo(w * 0.4, h * 0.56);
    c.lineTo(w * 0.4, h * 0.84);
    c.lineTo(w * 0.16, h * 0.84);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    c.lineWidth = u * 0.08;
    c.strokeStyle = '#141822';
    c.stroke();
    c.fillStyle = '#ff8432';
    c.fillRect(cx - u * 0.06, h * 0.06, u * 0.12, h * 0.16);
    return;
  }

  if (name === 'hand') {
    c.fillStyle = '#f2d9b8';
    c.strokeStyle = '#3c2a18';
    c.lineWidth = u * 0.08;
    c.beginPath();
    c.roundRect(w * 0.24, h * 0.32, w * 0.52, h * 0.54, u * 0.14);
    c.fill();
    c.stroke();
    c.beginPath();
    c.roundRect(w * 0.42, h * 0.12, w * 0.16, h * 0.34, u * 0.07);
    c.fill();
    c.stroke();
    return;
  }

  if (name === 'upgrade') {
    c.fillStyle = '#9fd08a';
    c.strokeStyle = '#1b3018';
    c.lineWidth = u * 0.08;
    c.beginPath();
    c.moveTo(cx, h * 0.1);
    c.lineTo(w * 0.84, h * 0.5);
    c.lineTo(w * 0.62, h * 0.5);
    c.lineTo(w * 0.62, h * 0.88);
    c.lineTo(w * 0.38, h * 0.88);
    c.lineTo(w * 0.38, h * 0.5);
    c.lineTo(w * 0.16, h * 0.5);
    c.closePath();
    c.fill();
    c.stroke();
    return;
  }

  if (name === 'sell') {
    drawVectorIcon(c, 'coin', w, h);
    c.fillStyle = '#ff6a42';
    c.beginPath();
    c.moveTo(w * 0.62, h * 0.58);
    c.lineTo(w * 0.92, h * 0.58);
    c.lineTo(w * 0.77, h * 0.88);
    c.closePath();
    c.fill();
    return;
  }

  if (name === 'archer' || name === 'ranger' || name === 'musketeer') {
    c.strokeStyle = name === 'musketeer' ? '#d4a65a' : '#c48642';
    c.lineWidth = u * 0.1;
    c.beginPath();
    c.arc(w * 0.34, cy, u * 0.36, -1.15, 1.15);
    c.stroke();
    c.strokeStyle = '#efe4cd';
    c.lineWidth = u * 0.05;
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.18);
    c.lineTo(w * 0.5, h * 0.82);
    c.stroke();
    c.strokeStyle = name === 'ranger' ? '#8be06e' : '#ff9840';
    c.lineWidth = u * 0.09;
    c.beginPath();
    c.moveTo(w * 0.16, cy);
    c.lineTo(w * 0.86, cy);
    c.stroke();
    c.fillStyle = name === 'ranger' ? '#b8ff8e' : '#ffd26a';
    c.beginPath();
    c.moveTo(w * 0.92, cy);
    c.lineTo(w * 0.72, cy - u * 0.12);
    c.lineTo(w * 0.72, cy + u * 0.12);
    c.closePath();
    c.fill();
    return;
  }

  if (name === 'bombard' || name === 'bertha' || name === 'tesla') {
    const g = c.createLinearGradient(w * 0.16, h * 0.2, w * 0.84, h * 0.8);
    g.addColorStop(0, name === 'tesla' ? '#92d2ff' : '#8a94a6');
    g.addColorStop(1, name === 'tesla' ? '#3668a8' : '#323846');
    c.save();
    c.translate(w * 0.44, h * 0.56);
    c.rotate(-0.55);
    c.fillStyle = g;
    c.strokeStyle = '#141822';
    c.lineWidth = u * 0.07;
    c.beginPath();
    c.roundRect(-u * 0.24, -u * 0.14, u * 0.56, u * 0.28, u * 0.08);
    c.fill();
    c.stroke();
    c.restore();
    c.fillStyle = '#8b5e34';
    c.beginPath();
    c.arc(w * 0.42, h * 0.7, u * 0.16, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#24180c';
    c.lineWidth = u * 0.07;
    c.stroke();
    c.fillStyle = name === 'tesla' ? '#a6ebff' : '#ff943a';
    c.beginPath();
    c.arc(w * 0.78, h * 0.26, u * 0.11, 0, Math.PI * 2);
    c.fill();
    return;
  }

  if (name === 'spire' || name === 'arcane' || name === 'sorcerer') {
    const g = c.createLinearGradient(cx, h * 0.08, cx, h * 0.92);
    g.addColorStop(0, name === 'arcane' ? '#e8b6ff' : '#bce8ff');
    g.addColorStop(1, name === 'arcane' ? '#7a3ec8' : '#2f72d4');
    c.beginPath();
    c.moveTo(cx, h * 0.08);
    c.lineTo(w * 0.76, cy);
    c.lineTo(cx, h * 0.92);
    c.lineTo(w * 0.24, cy);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = '#162440';
    c.lineWidth = u * 0.07;
    c.stroke();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx, h * 0.36, u * 0.08, 0, Math.PI * 2);
    c.fill();
    return;
  }

  if (name === 'guard' || name === 'paladin' || name === 'barbarian' || name === 'hero' || name === 'armor') {
    const g = c.createLinearGradient(cx, h * 0.1, cx, h * 0.9);
    g.addColorStop(0, name === 'paladin' || name === 'hero' ? '#ffe088' : '#b8c4d8');
    g.addColorStop(1, name === 'paladin' || name === 'hero' ? '#b87c22' : '#4a5c78');
    c.beginPath();
    c.moveTo(w * 0.2, h * 0.18);
    c.lineTo(w * 0.8, h * 0.18);
    c.lineTo(w * 0.8, h * 0.52);
    c.quadraticCurveTo(w * 0.8, h * 0.82, cx, h * 0.92);
    c.quadraticCurveTo(w * 0.2, h * 0.82, w * 0.2, h * 0.52);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = '#182030';
    c.lineWidth = u * 0.08;
    c.stroke();
    c.fillStyle = name === 'barbarian' ? '#d84a38' : '#3b74be';
    c.fillRect(cx - u * 0.06, h * 0.28, u * 0.12, h * 0.42);
    return;
  }

  if (name === 'rally') {
    drawVectorIcon(c, 'banner', w, h);
    c.strokeStyle = '#70c8ff';
    c.lineWidth = u * 0.08;
    c.beginPath();
    c.ellipse(cx, h * 0.84, w * 0.34, h * 0.1, 0, 0, Math.PI * 2);
    c.stroke();
    return;
  }

  if (name === 'meteor' || name === 'skill') {
    const g = c.createRadialGradient(w * 0.42, h * 0.58, u * 0.05, w * 0.42, h * 0.58, u * 0.36);
    g.addColorStop(0, '#fff2b8');
    g.addColorStop(0.55, '#ff7e28');
    g.addColorStop(1, '#a62210');
    c.beginPath();
    c.moveTo(w * 0.86, h * 0.12);
    c.lineTo(w * 0.54, h * 0.64);
    c.lineTo(w * 0.34, h * 0.46);
    c.closePath();
    c.fillStyle = '#ffa842';
    c.fill();
    c.beginPath();
    c.arc(w * 0.42, h * 0.62, u * 0.24, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    return;
  }

  if (name === 'reinforce') {
    c.fillStyle = '#e8b04a';
    c.strokeStyle = '#2d1c08';
    c.lineWidth = u * 0.08;
    c.beginPath();
    c.arc(w * 0.34, h * 0.34, u * 0.14, 0, Math.PI * 2);
    c.arc(w * 0.66, h * 0.34, u * 0.14, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.roundRect(w * 0.2, h * 0.52, w * 0.28, h * 0.34, u * 0.08);
    c.roundRect(w * 0.52, h * 0.52, w * 0.28, h * 0.34, u * 0.08);
    c.fill();
    return;
  }

  if (name === 'magicRes') {
    c.beginPath();
    c.moveTo(cx, h * 0.1);
    c.lineTo(w * 0.88, cy);
    c.lineTo(cx, h * 0.9);
    c.lineTo(w * 0.12, cy);
    c.closePath();
    c.fillStyle = '#9268f0';
    c.fill();
    c.strokeStyle = '#261448';
    c.lineWidth = u * 0.09;
    c.stroke();
    return;
  }

  if (name === 'settings') {
    const rOut = u * 0.43;
    const rIn = u * 0.31;
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a0 = (i * Math.PI) / 8 - Math.PI / 16;
      const a1 = a0 + Math.PI / 16;
      const r = i % 2 === 0 ? rOut : rIn;
      const x0 = cx + Math.cos(a0) * r;
      const y0 = cy + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r;
      const y1 = cy + Math.sin(a1) * r;
      if (i === 0) c.moveTo(x0, y0);
      else c.lineTo(x0, y0);
      c.lineTo(x1, y1);
    }
    c.closePath();
    const g = c.createLinearGradient(cx, h * 0.08, cx, h * 0.92);
    g.addColorStop(0, '#f5d89a');
    g.addColorStop(1, '#a97a2c');
    c.fillStyle = g;
    c.fill();
    c.lineWidth = u * 0.08;
    c.strokeStyle = '#1b1d26';
    c.stroke();
    c.beginPath();
    c.arc(cx, cy, u * 0.14, 0, Math.PI * 2);
    c.fillStyle = '#141720';
    c.fill();
    c.stroke();
    return;
  }

  // Fallback generic diamond
  c.fillStyle = '#e8b04a';
  c.beginPath();
  c.arc(cx, cy, u * 0.32, 0, Math.PI * 2);
  c.fill();
}

export const UIX: UiAssetsApi = (() => {
  const LINE = 9;
  const CAP = 7;
  const BASE_FONT_SIZE = 7;
  let measureCtx: CanvasRenderingContext2D | null = null;
  const iconCache = new Map<string, HTMLCanvasElement>();

  function getMeasureCtx(): CanvasRenderingContext2D | null {
    if (measureCtx) return measureCtx;
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = 16;
    cv.height = 16;
    measureCtx = cv.getContext('2d');
    return measureCtx;
  }

  function measure(str: string, weight = 500): number {
    const s = String(str);
    const ctx = getMeasureCtx();
    if (!ctx) return s.length * 5;
    ctx.font = `${weight} ${BASE_FONT_SIZE * 10}px ${FONT_FAMILY}`;
    return ctx.measureText(s).width / 10;
  }

  function text(
    ctx: CanvasRenderingContext2D,
    str: string,
    x: number,
    y: number,
    s = 1,
    color = '#ffffff',
    opts: UiTextOpts = {}
  ): number {
    const txt = String(str);
    if (!txt.length) return 0;
    const scale = Math.max(1, s);
    const a = opts.alpha === undefined ? 1 : opts.alpha;
    const weight = opts.weight || 500;
    const pxSize = Math.round(BASE_FONT_SIZE * scale);
    ctx.save();
    ctx.font = `${weight} ${pxSize}px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = opts.align === 'c' ? 'center' : opts.align === 'r' ? 'right' : 'left';
    const wpx = Math.ceil(ctx.measureText(txt).width);
    if (a <= 0) {
      ctx.restore();
      return wpx;
    }
    ctx.imageSmoothingEnabled = true;
    if (a < 1) ctx.globalAlpha *= a;
    const ty = y + LINE * scale * 0.52;
    if (opts.shadow) {
      ctx.fillStyle = opts.shadow;
      ctx.fillText(txt, x + Math.max(1, scale * 0.45), ty + Math.max(1, scale * 0.45));
    }
    if (opts.outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(1.5, scale * 0.95);
      ctx.strokeStyle = opts.outline;
      ctx.strokeText(txt, x, ty);
    }
    ctx.fillStyle = color;
    ctx.fillText(txt, x, ty);
    ctx.restore();
    return wpx;
  }

  function iconSize(name: string): [number, number] {
    return ICON_SIZES[name] || [9, 9];
  }

  function getCachedIcon(name: string, pxW: number, pxH: number): HTMLCanvasElement {
    const key = `${name}:${pxW}x${pxH}`;
    const hit = iconCache.get(key);
    if (hit) return hit;
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, pxW);
    cv.height = Math.max(2, pxH);
    const c = cv.getContext('2d')!;
    c.imageSmoothingEnabled = true;
    drawVectorIcon(c, name, cv.width, cv.height);
    if (iconCache.size > 160) {
      const oldest = iconCache.keys().next().value;
      if (oldest !== undefined) iconCache.delete(oldest);
    }
    iconCache.set(key, cv);
    return cv;
  }

  function icon(
    ctx: CanvasRenderingContext2D,
    name: string,
    x: number,
    y: number,
    s = 1,
    alpha = 1
  ): void {
    if (alpha <= 0) return;
    const [iw, ih] = iconSize(name);
    const pxW = Math.max(4, Math.round(iw * s));
    const pxH = Math.max(4, Math.round(ih * s));
    const cv = getCachedIcon(name, pxW, pxH);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (alpha < 1) ctx.globalAlpha *= alpha;
    ctx.drawImage(cv, Math.round(x), Math.round(y), pxW, pxH);
    ctx.restore();
  }

  return { LINE, CAP, measure, text, icon, iconSize };
})();
