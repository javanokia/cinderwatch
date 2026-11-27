export interface PixelTextOpts {
  align?: 'l' | 'c' | 'r';
  shadow?: string;
  outline?: string;
  alpha?: number;
}

export interface PixelFontApi {
  LINE: number;
  CAP: number;
  measure: (str: string) => number;
  text: (ctx: CanvasRenderingContext2D, str: string, x: number, y: number, s?: number, color?: string, opts?: PixelTextOpts) => number;
  icon: (ctx: CanvasRenderingContext2D, name: string, x: number, y: number, s?: number, alpha?: number) => void;
  iconSize: (name: string) => [number, number];
  setSmoothMode: (smooth: boolean) => void;
  isSmoothMode: () => boolean;
  icons: string[];
  palette: Record<string, string>;
}

interface Glyph {
  w: number;
  bits: Uint16Array;
}

interface CacheEntry {
  cv: HTMLCanvasElement;
  w?: number;
  o?: number;
}

export const PX: PixelFontApi = (() => {
  const LINE = 9;
  const CAP = 7;
  const GAP = 1;
  const CACHE_MAX = 500;

  const SRC: Record<string, string> = {
    '!': '#/#/#/#/#/./#',
    '"': '#.#/#.#',
    '#': '.#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.',
    '$': '..#../.####/#.#../.###./..#.#/####./..#..',
    '%': '##.../##..#/...#./..#../.#.../#..##/...##',
    '&': '.##../#..#./#.#../.#.../#.#.#/#..#./.##.#',
    "'": '#/#',
    '(': '.#/#./#./#./#./#./.#',
    ')': '#./.#/.#/.#/.#/.#/#.',
    '*': '1:#.#/.#./#.#',
    '+': '2:.#./###/.#.',
    ',': '5:.#/.#/#.',
    '-': '3:###',
    '.': '6:#',
    '/': '..#/..#/.#./.#./.#./#../#..',
    '0': '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
    '1': '..#../.##../..#../..#../..#../..#../.###.',
    '2': '.###./#...#/....#/...#./..#../.#.../#####',
    '3': '.###./#...#/....#/..##./....#/#...#/.###.',
    '4': '...#./..##./.#.#./#..#./#####/...#./...#.',
    '5': '#####/#..../####./....#/....#/#...#/.###.',
    '6': '..##./.#.../#..../####./#...#/#...#/.###.',
    '7': '#####/....#/...#./..#../..#../..#../..#..',
    '8': '.###./#...#/#...#/.###./#...#/#...#/.###.',
    '9': '.###./#...#/#...#/.####/....#/...#./.##..',
    ':': '2:#/././#',
    ';': '2:.#/../../.#/.#/#.',
    '<': '1:..#/.#./#../.#./..#',
    '=': '2:###/.../###',
    '>': '1:#../.#./..#/.#./#..',
    '?': '.###./#...#/....#/...#./..#../...../..#..',
    '@': '.###./#...#/#.###/#.#.#/#.###/#..../.###.',
    'A': '.###./#...#/#...#/#####/#...#/#...#/#...#',
    'B': '####./#...#/#...#/####./#...#/#...#/####.',
    'C': '.###./#...#/#..../#..../#..../#...#/.###.',
    'D': '####./#...#/#...#/#...#/#...#/#...#/####.',
    'E': '#####/#..../#..../####./#..../#..../#####',
    'F': '#####/#..../#..../####./#..../#..../#....',
    'G': '.###./#...#/#..../#.###/#...#/#...#/.###.',
    'H': '#...#/#...#/#...#/#####/#...#/#...#/#...#',
    'I': '###/.#./.#./.#./.#./.#./###',
    'J': '...#/...#/...#/...#/...#/#..#/.##.',
    'K': '#...#/#..#./#.#../##.../#.#../#..#./#...#',
    'L': '#.../#.../#.../#.../#.../#.../####',
    'M': '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
    'N': '#...#/#...#/##..#/#.#.#/#..##/#...#/#...#',
    'O': '.###./#...#/#...#/#...#/#...#/#...#/.###.',
    'P': '####./#...#/#...#/####./#..../#..../#....',
    'Q': '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
    'R': '####./#...#/#...#/####./#.#../#..#./#...#',
    'S': '.###./#...#/#..../.###./....#/#...#/.###.',
    'T': '#####/..#../..#../..#../..#../..#../..#..',
    'U': '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
    'V': '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
    'W': '#...#/#...#/#...#/#.#.#/#.#.#/#.#.#/.#.#.',
    'X': '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
    'Y': '#...#/#...#/.#.#./..#../..#../..#../..#..',
    'Z': '#####/....#/...#./..#../.#.../#..../#####',
    '[': '##/#./#./#./#./#./##',
    '\\': '#../#../.#./.#./.#./..#/..#',
    ']': '##/.#/.#/.#/.#/.#/##',
    '^': '.#./#.#',
    '_': '7:####',
    '`': '#./.#',
    'a': '2:.###./....#/.####/#...#/.####',
    'b': '#..../#..../####./#...#/#...#/#...#/####.',
    'c': '2:.###/#.../#.../#.../.###',
    'd': '....#/....#/.####/#...#/#...#/#...#/.####',
    'e': '2:.###./#...#/#####/#..../.###.',
    'f': '..##/.#../####/.#../.#../.#../.#..',
    'g': '2:.####/#...#/#...#/#...#/.####/....#/.###.',
    'h': '#..../#..../####./#...#/#...#/#...#/#...#',
    'i': '#/./#/#/#/#/#',
    'j': '..#/.../..#/..#/..#/..#/..#/..#/##.',
    'k': '#.../#.../#..#/#.#./##../#.#./#..#',
    'l': '#./#./#./#./#./#./.#',
    'm': '2:####./#.#.#/#.#.#/#.#.#/#.#.#',
    'n': '2:####./#...#/#...#/#...#/#...#',
    'o': '2:.###./#...#/#...#/#...#/.###.',
    'p': '2:####./#...#/#...#/#...#/####./#..../#....',
    'q': '2:.####/#...#/#...#/#...#/.####/....#/....#',
    'r': '2:#.##/##../#.../#.../#...',
    's': '2:.####/#..../.###./....#/####.',
    't': '1:.#../####/.#../.#../.#../..##',
    'u': '2:#...#/#...#/#...#/#...#/.####',
    'v': '2:#...#/#...#/#...#/.#.#./..#..',
    'w': '2:#...#/#...#/#.#.#/#.#.#/.#.#.',
    'x': '2:#...#/.#.#./..#../.#.#./#...#',
    'y': '2:#...#/#...#/#...#/#...#/.####/....#/.###.',
    'z': '2:#####/...#./..#../.#.../#####',
    '{': '..#/.#./.#./#../.#./.#./..#',
    '|': '#/#/#/#/#/#/#',
    '}': '#../.#./.#./..#/.#./.#./#..',
    '~': '2:.#.../#.#.#/...#.',
    '·': '3:#',
    '×': '3:#.#/.#./#.#',
    '←': '1:..#../.#.../#####/.#.../..#..',
    '→': '1:..#../...#./#####/...#./..#..',
    '↑': '..#../.###./#.#.#/..#../..#../..#../..#..',
    '↓': '..#../..#../..#../..#../#.#.#/.###./..#..',
    '–': '3:####',
    '…': '6:#.#.#',
  };
  const UNKNOWN_SRC = '1:####/#..#/#..#/#..#/#..#/####';

  function parse(def: string): Glyph {
    let off = 0;
    let s = def;
    if (s.length > 1 && s[1] === ':' && s[0] >= '0' && s[0] <= '9') {
      off = +s[0];
      s = s.slice(2);
    }
    const rows = s.split('/');
    let w = 0;
    for (const r of rows) if (r.length > w) w = r.length;
    const bits = new Uint16Array(LINE);
    for (let i = 0; i < rows.length && off + i < LINE; i++) {
      const r = rows[i];
      let b = 0;
      for (let x = 0; x < r.length; x++) if (r[x] === '#') b |= 1 << x;
      bits[off + i] = b;
    }
    return { w, bits };
  }

  const glyphs = new Map<string, Glyph>();
  glyphs.set(' ', { w: 3, bits: new Uint16Array(LINE) });
  for (const ch in SRC) glyphs.set(ch, parse(SRC[ch]));
  const UNKNOWN = parse(UNKNOWN_SRC);

  const cjkGlyphs = new Map<string, Glyph>();
  let rasterCtx: CanvasRenderingContext2D | null = null;
  let smoothMode = true;
  const SMOOTH_SIZE = 7;
  const CJK_FONT = '9px "PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","WenQuanYi Micro Hei",sans-serif';
  const SMOOTH_FAMILY = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Inter",-apple-system,sans-serif';

  function getRasterCtx(): CanvasRenderingContext2D | null {
    if (rasterCtx) return rasterCtx;
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = 16;
    cv.height = LINE;
    rasterCtx = cv.getContext('2d', { willReadFrequently: true });
    return rasterCtx;
  }

  function rasterizeGlyph(ch: string): Glyph {
    const cached = cjkGlyphs.get(ch);
    if (cached) return cached;
    const ctx = getRasterCtx();
    if (!ctx) return UNKNOWN;
    ctx.font = CJK_FONT;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const m = ctx.measureText(ch);
    const isNarrow = ch.charCodeAt(0) < 0x2000;
    const rawW = Math.ceil(m.width);
    const w = Math.max(isNarrow ? 2 : 5, Math.min(12, rawW || (isNarrow ? 3 : 9)));
    ctx.clearRect(0, 0, 16, LINE);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ch, 0, 0);
    const img = ctx.getImageData(0, 0, w, LINE).data;
    const bits = new Uint16Array(LINE);
    let hasPixel = false;
    for (let y = 0; y < LINE; y++) {
      let rowBits = 0;
      for (let x = 0; x < w; x++) {
        const alpha = img[(y * w + x) * 4 + 3];
        if (alpha >= 88) {
          rowBits |= 1 << x;
          hasPixel = true;
        }
      }
      bits[y] = rowBits;
    }
    const g: Glyph = hasPixel || ch === '\u3000' ? { w, bits } : UNKNOWN;
    cjkGlyphs.set(ch, g);
    return g;
  }

  function resolveGlyph(ch: string): Glyph {
    const g = glyphs.get(ch);
    if (g) return g;
    return rasterizeGlyph(ch);
  }

  function measure(str: string): number {
    str = String(str);
    if (smoothMode) {
      const ctx = getRasterCtx();
      if (ctx) {
        ctx.font = `500 ${SMOOTH_SIZE * 10}px ${SMOOTH_FAMILY}`;
        return ctx.measureText(str).width / 10;
      }
    }
    let w = 0;
    let n = 0;
    for (const ch of str) {
      w += resolveGlyph(ch).w + GAP;
      n++;
    }
    return n ? w - GAP : 0;
  }

  const cache = new Map<string, CacheEntry>();
  const DIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

  function remember(key: string, entry: CacheEntry): CacheEntry {
    cache.set(key, entry);
    if (cache.size > CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    return entry;
  }

  function run(str: string, color: string, shadow: string, outline: string): { cv: HTMLCanvasElement; w: number; o: number } {
    const key = 't\u0001' + str + '\u0001' + color + '\u0001' + shadow + '\u0001' + outline;
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key);
      cache.set(key, hit);
      return hit as { cv: HTMLCanvasElement; w: number; o: number };
    }
    const gl: Glyph[] = [];
    let w = 0;
    for (const ch of str) {
      const g = resolveGlyph(ch);
      gl.push(g);
      w += g.w + GAP;
    }
    if (gl.length) w -= GAP;
    const o = outline ? 1 : 0;
    const sh = shadow ? 1 : 0;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, w + 2 * o + sh);
    cv.height = LINE + 2 * o + sh;
    const c = cv.getContext('2d')!;
    const paint = (dx: number, dy: number) => {
      let x = o + dx;
      for (const g of gl) {
        for (let r = 0; r < LINE; r++) {
          let b = g.bits[r];
          let cx = 0;
          while (b) {
            if (b & 1) c.fillRect(x + cx, o + r + dy, 1, 1);
            b >>= 1;
            cx++;
          }
        }
        x += g.w + GAP;
      }
    };
    if (shadow) {
      c.fillStyle = shadow;
      paint(1, 1);
      if (outline) for (const d of DIRS) paint(d[0] + 1, d[1] + 1);
    }
    if (outline) {
      c.fillStyle = outline;
      for (const d of DIRS) paint(d[0], d[1]);
    }
    c.fillStyle = color;
    paint(0, 0);
    return remember(key, { cv, w, o }) as { cv: HTMLCanvasElement; w: number; o: number };
  }

  const NOOPT: PixelTextOpts = {};

  function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, s?: number, color?: string, opts?: PixelTextOpts): number {
    str = String(str);
    if (!str.length) return 0;
    s = Math.max(1, Math.round(s || 1));
    const op = opts || NOOPT;
    const a = op.alpha === undefined ? 1 : op.alpha;
    if (smoothMode) {
      const pxSize = Math.round(SMOOTH_SIZE * s);
      ctx.save();
      ctx.font = `500 ${pxSize}px ${SMOOTH_FAMILY}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = op.align === 'c' ? 'center' : op.align === 'r' ? 'right' : 'left';
      const wpx = Math.ceil(ctx.measureText(str).width);
      if (a <= 0) {
        ctx.restore();
        return wpx;
      }
      ctx.imageSmoothingEnabled = true;
      if (a < 1) ctx.globalAlpha *= a;
      const ty = y + (LINE * s) * 0.52;
      if (op.shadow) {
        ctx.fillStyle = op.shadow;
        ctx.fillText(str, x + Math.max(1, s * 0.5), ty + Math.max(1, s * 0.5));
      }
      if (op.outline) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1.5, s * 0.95);
        ctx.strokeStyle = op.outline;
        ctx.strokeText(str, x, ty);
      }
      ctx.fillStyle = color || '#ffffff';
      ctx.fillText(str, x, ty);
      ctx.restore();
      return wpx;
    }
    const e = run(str, color || '#ffffff', op.shadow || '', op.outline || '');
    const wpx = e.w * s;
    let dx = x;
    if (op.align === 'c') dx = x - wpx / 2;
    else if (op.align === 'r') dx = x - wpx;
    dx = Math.round(dx);
    const dy = Math.round(y);
    if (a <= 0) return wpx;
    if (ctx.imageSmoothingEnabled) ctx.imageSmoothingEnabled = false;
    const ga = ctx.globalAlpha;
    if (a < 1) ctx.globalAlpha = ga * a;
    ctx.drawImage(e.cv, dx - e.o * s, dy - e.o * s, e.cv.width * s, e.cv.height * s);
    if (a < 1) ctx.globalAlpha = ga;
    return wpx;
  }

  const PAL: Record<string, string> = {
    G: '#e8b04a', g: '#a8742a', Y: '#ffe2a0',
    B: '#e9dfc8', b: '#b9ad93',
    E: '#ff8a3c', e: '#c9481e', d: '#7a2a14',
    C: '#8fc7ff', c: '#4f86c6',
    S: '#9aa3b0', s: '#5b6472', k: '#353b49',
    W: '#8a6a48', w: '#5a4330',
    o: '#0b0d14',
  };

  const ICONS: Record<string, string[]> = {
    coin: [
      '..oooo..',
      '.oYYGGo.',
      'oYGGGGgo',
      'oYGgGGgo',
      'oGGgGGgo',
      'oGGGGggo',
      '.oGgggo.',
      '..oooo..',
    ],
    flame: [
      '....o...',
      '...oEo..',
      '...oEEo.',
      '..oEEEo.',
      '.oEEYEEo',
      'oEEYYEEo',
      'oEYYYYEo',
      'oeEYYEeo',
      '.oeEEeo.',
      '..oooo..',
    ],
    skull: [
      '..ooooo..',
      '.oBBBBBo.',
      'oBBBBBBBo',
      'oBooBooBo',
      'oBooBooBo',
      'oBBBoBBbo',
      '.oBBBBbo.',
      '.oBoBobo.',
      '..ooooo..',
    ],
    banner: [
      'S.......',
      'Wddddddd',
      'WeEEEEEe',
      'WeEEYEEe',
      'WeEYEYEe',
      'WeEEYEEe',
      'WeEEEEEe',
      'WeEe.eEe',
      'Wed...de',
      'W.......',
    ],
    hourglass: [
      'WWWWWWW',
      '.S...S.',
      '.SGGGS.',
      '..SGS..',
      '...S...',
      '..SGS..',
      '.S.G.S.',
      '.SGGGS.',
      'WWWWWWW',
    ],
    sound: [
      '...B......',
      '..BB...G..',
      'BBBB....G.',
      'BBBB.G..G.',
      'BBBB.G..G.',
      'BBBB....G.',
      '..bb...G..',
      '...b......',
    ],
    mute: [
      '...B......',
      '..BB......',
      'BBBB.e..e.',
      'BBBB..ee..',
      'BBBB..ee..',
      'BBBB.e..e.',
      '..bb......',
      '...b......',
    ],
    archer: [
      '...WW........',
      '...bWWW......',
      '...b..WW.....',
      '...b...WW....',
      '...b....W.E..',
      '...b....WEYE.',
      'bBSSSSSSSSYYE',
      '...b....WEYE.',
      '...b....W.E..',
      '...b...WW....',
      '...b..WW.....',
      '...bWWW......',
      '...WW........',
    ],
    bombard: [
      '.............',
      '...........S.',
      '.........Sso.',
      '.......SSSso.',
      '.E...SSSSsks.',
      '.e.SSSSsssk..',
      '.SSSSssss....',
      'sSSssssww....',
      'sssssooowww..',
      '.sswoWWWowww.',
      '...woWSWowww.',
      '....oWWWo....',
      '.....ooo.....',
    ],
    spire: [
      '.....C.......',
      '....CCc......',
      '....CCc....C.',
      '.....c....CC.',
      '.........CC..',
      '....sSk.CCCC.',
      '....sSk...Cc.',
      '....sCk..Cc..',
      '....sSk..c...',
      '...ssSkk.....',
      '...sSSSk.....',
      '..ssSSSkk....',
      '..sssskkk....',
    ],
    guard: [
      '..........oB.',
      '.sssssss.oBBo',
      '.sCCCCCCoBBo.',
      '.sCCCCCoBBo..',
      '.sCCccoBBo.s.',
      '.sCCcoBBocCs.',
      '.sCo.BBocCCs.',
      '.sGGoBocCCCs.',
      '..GGGocCCCs..',
      '.oGoGGoCCCs..',
      'oGo.sGocCs...',
      '.o...sscs....',
      '......ss.....',
    ],
    upgrade: [
      '....Y....',
      '...YGG...',
      '..YG.GG..',
      '.YG...GG.',
      '....G....',
      '...GGg...',
      '..GG.gg..',
      '.GG...gg.',
      '.........',
    ],
    sell: [
      '..ooooo..',
      '.oYYGGGo.',
      '.oYGgGGo.',
      '.oGGgGgo.',
      '.oGGGggo.',
      '..ooooo..',
      '..EEEEE..',
      '...EeE...',
      '....e....',
    ],
    helm: [
      '....E....',
      '..SSSSS..',
      '.SBSSSSs.',
      '.SSSSSSs.',
      '.SooSoos.',
      '.SS.S.ss.',
      '.SS.S.ss.',
      '..S...s..',
    ],
    hand: [
      '...oo....',
      '..oBBo...',
      '..oBBo...',
      '..oBBooo.',
      '..oBBbBbo',
      'ooBBBbBbo',
      'oBBBBBBBo',
      '.oBBBBbo.',
      '..ooooo..',
    ],
    star: [
      '..Y..',
      'YGGGG',
      '.GGG.',
      'GG.Gg',
      'G...g',
    ],
    starEmpty: [
      '..s..',
      'sssss',
      '.sss.',
      'ss.ss',
      's...s',
    ],
  };

  const iconMeta: Record<string, [number, number]> = {};
  for (const name in ICONS) {
    const rows = ICONS[name];
    let w = 0;
    for (const r of rows) if (r.length > w) w = r.length;
    iconMeta[name] = [w, rows.length];
  }

  function iconCanvas(name: string): CacheEntry {
    const key = 'i\u0001' + name;
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key);
      cache.set(key, hit);
      return hit;
    }
    const rows = ICONS[name];
    const m = iconMeta[name];
    const cv = document.createElement('canvas');
    cv.width = m[0];
    cv.height = m[1];
    const c = cv.getContext('2d')!;
    for (let y = 0; y < rows.length; y++) {
      const r = rows[y];
      for (let x = 0; x < r.length; x++) {
        const col = PAL[r[x]];
        if (col) {
          c.fillStyle = col;
          c.fillRect(x, y, 1, 1);
        }
      }
    }
    return remember(key, { cv });
  }

  function icon(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, s?: number, alpha?: number): void {
    if (!ICONS[name]) return;
    const a = alpha === undefined ? 1 : alpha;
    if (a <= 0) return;
    s = Math.max(1, Math.round(s || 1));
    const e = iconCanvas(name);
    if (ctx.imageSmoothingEnabled) ctx.imageSmoothingEnabled = false;
    const ga = ctx.globalAlpha;
    if (a < 1) ctx.globalAlpha = ga * a;
    ctx.drawImage(e.cv, Math.round(x), Math.round(y), e.cv.width * s, e.cv.height * s);
    if (a < 1) ctx.globalAlpha = ga;
  }

  function iconSize(name: string): [number, number] {
    const m = iconMeta[name];
    return m ? [m[0], m[1]] : [0, 0];
  }

  function setSmoothMode(smooth: boolean): void {
    smoothMode = smooth;
  }

  function isSmoothMode(): boolean {
    return smoothMode;
  }

  return { LINE, CAP, measure, text, icon, iconSize, setSmoothMode, isSmoothMode, icons: Object.keys(ICONS), palette: PAL };
})();
