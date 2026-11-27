import * as THREE from 'three';
import type { Pad, TowerEntity, TowerKind } from '@/core/types';
import { G } from '@/core/state';
import { CAM, camPan, camReset, camZoomAt, camZoomBy, camZoomMin, camZoomNow, camZoomTo } from '@/core/camera';
import { HASH, TAU, clamp, rnd, rr, sat } from '@/core/util';
import { AU } from '@/audio/synth';
import { sfx } from '@/audio/sfx';
import { R, renderFrame, resizeRenderer } from '@/render/post';
import { type LeaderboardState, toyBridge } from '@/platform/toyBridge';
import { fxTimed } from '@/render/fx';
import { MON } from '@/gameplay/monsters';
import { TOWER, TOWER_KINDS } from '@/gameplay/towers';
import { buildTower, callWaveEarly, sellTower, upgradeTower, waveNumber } from '@/gameplay/game';
import { type BannerPayload, T } from '@/i18n';
import { PX, type PixelTextOpts } from './pixelFont';

interface HudRect {
  id?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hot?: boolean;
  fn?: () => void;
  hud?: boolean;
  kind?: TowerKind;
}

interface HudCoin {
  sx: number;
  sy: number;
  t: number;
  T: number;
  value: number;
  cx: number;
  cy: number;
}

interface HudBanner {
  text: string;
  t: number;
  dur: number;
  big?: boolean;
}

interface HudMenu {
  pad: Pad;
  tower: TowerEntity | null;
  t: number;
  focus: number;
  sel: TowerKind | null;
  sellArm: boolean;
}

interface PtrState {
  x: number;
  y: number;
  x0: number;
  y0: number;
}

interface GestureState {
  mode: 'tap' | 'pan' | 'pinch';
  hud?: boolean;
  btn?: HudRect | null;
  d?: number;
  cx?: number;
  cy?: number;
}

type RingMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> & { seg: number };

interface DocFullscreen extends Document {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface ElFullscreen extends HTMLElement {
  webkitRequestFullscreen?: (options?: { navigationUI?: string }) => Promise<void> | void;
}

interface NavStandalone extends Navigator {
  standalone?: boolean;
}

export interface UIState {
  ctx: CanvasRenderingContext2D;
  s: number;
  insetTop: number;
  goldShown: number;
  hurt: number;
  coins: HudCoin[];
  msg: HudBanner | null;
  hover: { pad: Pad; tower: TowerEntity | null } | null;
  menu: HudMenu | null;
  armed: TowerKind | null;
  idle: number;
  mx: number;
  my: number;
  inside: boolean;
  btns: HudRect[];
  hotBtn: HudRect | null;
  press: string | null;
  gp: { sel: number; t: number; prev: boolean[]; active: boolean };
  goldBump: number;
  deny: number;
  hintT: number;
  titleT: number;
  rangeMesh: RingMesh;
  padMesh: RingMesh;
  soundRect: HudRect | null;
  cmdRect: HudRect | null;
  manual: boolean;
  moved: number;
  focus: number;
  slainBump: number;
  lastSlain: number;
  touch: boolean;
  ptrs: Map<number, PtrState>;
  gest: GestureState | null;
  lastTap: { t: number; x: number; y: number };
  waveRect: HudRect | null;
  followRect: HudRect | null;
  menuRect: HudRect | null;
  rankOpen: boolean;
  rankLoading: boolean;
  rankData: LeaderboardState | null;
  rankMsg: string | null;
  rankMsgT: number;
  rankRect: HudRect | null;
  wake: WakeLockSentinel | null;
  panning: boolean;
  hud: HudRect[];
  hudHot?: boolean;
  tips: string[];
  tip: { type: string; t: number } | null;
  keys: Set<string>;
  sndArmed: boolean;
  vvT: number;
  vvN: number;
  proj: (x: number, y: number, z: number) => { x: number; y: number };
  playerActive: () => boolean;
  setManual: (on: boolean) => void;
  banner: (text: string, dur: number, big?: boolean) => void;
  bannerKey: (payload: BannerPayload, dur: number, big?: boolean) => void;
  ping: (x: number, y: number, z: number, byPlayer: boolean) => void;
  closeMenu: () => void;
  coinFrom: (x: number, y: number, z: number, value: number) => void;
  sawMonster: (type: string) => void;
  keepAwake: () => void;
  dropTouches: () => void;
  init: () => void;
  update: (dt: number) => void;
  draw: () => void;
}

export const UI: UIState = (() => {
  const U = {
    ctx: null as unknown as CanvasRenderingContext2D,
    s: 3,
    insetTop: 0,
    goldShown: 0,
    hurt: 0,
    coins: [] as HudCoin[],
    msg: null as HudBanner | null,
    hover: null as { pad: Pad; tower: TowerEntity | null } | null,
    menu: null as HudMenu | null,
    armed: null as TowerKind | null,
    idle: 99,
    mx: -1,
    my: -1,
    inside: false,
    btns: [] as HudRect[],
    hotBtn: null as HudRect | null,
    press: null as string | null,
    gp: { sel: -1, t: 0, prev: [] as boolean[], active: false },
    goldBump: 0,
    deny: 0,
    hintT: 0,
    titleT: 0,
    rangeMesh: null as unknown as RingMesh,
    padMesh: null as unknown as RingMesh,
    soundRect: null as HudRect | null,
    cmdRect: null as HudRect | null,
    manual: false,
    moved: 99,
    focus: 0,
    slainBump: 0,
    lastSlain: 0,
    touch: false,
    ptrs: new Map<number, PtrState>(),
    gest: null as GestureState | null,
    lastTap: { t: -9, x: 0, y: 0 },
    waveRect: null as HudRect | null,
    followRect: null as HudRect | null,
    menuRect: null as HudRect | null,
    rankOpen: false,
    rankLoading: false,
    rankData: null as LeaderboardState | null,
    rankMsg: null as string | null,
    rankMsgT: 0,
    rankRect: null as HudRect | null,
    wake: null as WakeLockSentinel | null,
    panning: false,
    hud: [] as HudRect[],
    hudHot: false,
    tips: [] as string[],
    tip: null as { type: string; t: number } | null,
    keys: new Set<string>(),
    sndArmed: false,
    vvT: 0,
    vvN: 0,
  } as UIState;

  const COLR = {
    bg: 'rgba(9,11,17,0.86)',
    bg2: 'rgba(24,27,38,0.94)',
    bd: '#5d4c35',
    bdHi: '#e8b04a',
    tx: '#efe4cd',
    dim: '#a79e8a',
    amber: '#e8b04a',
    ember: '#ff8a3c',
    cold: '#8fc7ff',
    red: '#e5553c',
    dark: '#0b0d14',
    ok: '#9fd08a',
  };

  const _pv = new THREE.Vector3();
  const _o = new THREE.Vector3();
  const _d = new THREE.Vector3();

  function proj(x: number, y: number, z: number) {
    _pv.set(x, y, z).project(R.cam);
    return { x: (_pv.x * 0.5 + 0.5) * R.dw, y: (1 - (_pv.y * 0.5 + 0.5)) * R.dh };
  }

  U.proj = proj;
  U.playerActive = () => U.manual;
  U.setManual = (on: boolean) => {
    U.manual = !!on;
    if (!on) {
      U.menu = null;
      U.armed = null;
    }
  };
  U.banner = (txt: string, dur: number, big?: boolean) => {
    U.msg = { text: txt, t: 0, dur, big };
  };
  U.bannerKey = (payload: BannerPayload, dur: number, big?: boolean) => {
    let txt = '';
    if (payload.key === 'wave') txt = T.banners.wave(payload.wave);
    else if (payload.key === 'bossWave') txt = T.banners.bossWave(payload.wave, T.monsters[payload.bossType]?.name || payload.bossType);
    else if (payload.key === 'clear') txt = T.banners.clear;
    else if (payload.key === 'defeat') txt = T.banners.defeat;
    else if (payload.key === 'biome') txt = T.biomes[payload.biomeKey];
    U.banner(txt, dur, big);
  };
  U.ping = (x: number, y: number, z: number, byPlayer: boolean) => {
    fxTimed(4, x, y + 0.12, z, 5, 5, byPlayer ? 1.0 : 1.5, byPlayer ? 1.4 : 1.1, byPlayer ? 1.8 : 0.5, 0.7, 0.55, { ground: true });
  };
  U.closeMenu = () => {
    U.menu = null;
    U.armed = null;
  };
  U.coinFrom = (x: number, y: number, z: number, value: number) => {
    if (U.coins.length > 70) {
      U.goldShown += value;
      return;
    }
    const p = proj(x, y, z);
    U.coins.push({ sx: p.x, sy: p.y, t: 0, T: rr(0.55, 0.8), value, cx: p.x + rr(-60, 60) * U.s, cy: p.y - rr(30, 70) * U.s });
  };

  function plate(x: number, y: number, w: number, h: number, o: { bd?: string; bg?: string; hi?: string | null } = {}) {
    const c = U.ctx;
    const s = U.s;
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    if (!R.pixelMode) {
      const r = Math.min(Math.round(4 * s), w * 0.45, h * 0.45);
      const dpr = R.dpr || 1;
      const bdCol =
        !o.bd || o.bd === COLR.bd
          ? 'rgba(220,184,120,0.28)'
          : o.bd === COLR.bdHi
            ? 'rgba(238,186,86,0.85)'
            : o.bd === '#8a6a3a'
              ? 'rgba(220,184,120,0.52)'
              : o.bd;
      c.save();
      c.beginPath();
      c.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r);
      c.shadowColor = 'rgba(0,0,0,0.38)';
      c.shadowBlur = 5 * s;
      c.shadowOffsetX = 0;
      c.shadowOffsetY = 1.5 * s;
      if (o.bg) {
        c.fillStyle = o.bg;
      } else {
        const grad = c.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, 'rgba(20,24,36,0.78)');
        grad.addColorStop(1, 'rgba(10,13,20,0.72)');
        c.fillStyle = grad;
      }
      c.fill();
      c.shadowColor = 'transparent';
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
      c.lineWidth = Math.max(1, 0.5 * dpr);
      c.strokeStyle = bdCol;
      c.stroke();
      const hiW = Math.max(0, w - r * 2);
      if (hiW > 2) {
        c.fillStyle = o.hi || 'rgba(255,244,224,0.08)';
        c.fillRect(x + r, y + 1, hiW, Math.max(1, Math.round(0.5 * dpr)));
      }
      c.restore();
      return;
    }
    c.fillStyle = o.bd || COLR.bd;
    c.fillRect(x + s, y, w - 2 * s, h);
    c.fillRect(x, y + s, w, h - 2 * s);
    c.fillStyle = o.bg || COLR.bg;
    c.fillRect(x + 2 * s, y + s, w - 4 * s, h - 2 * s);
    c.fillRect(x + s, y + 2 * s, w - 2 * s, h - 4 * s);
    if (o.hi) {
      c.fillStyle = o.hi;
      c.fillRect(x + 2 * s, y + s, w - 4 * s, s);
    }
  }

  function text(str: string, x: number, y: number, col?: string, o?: PixelTextOpts) {
    return PX.text(U.ctx, str, x, y, U.s, col || COLR.tx, o);
  }
  const tw = (str: string) => PX.measure(str) * U.s;

  const PAN: Record<string, [number, number]> = {
    ArrowLeft: [1, 0],
    ArrowRight: [-1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1],
    KeyA: [1, 0],
    KeyD: [-1, 0],
    KeyW: [0, 1],
    KeyS: [0, -1],
  };

  function initUI() {
    PX.setSmoothMode(!R.pixelMode);
    const cv = document.getElementById('hud') as HTMLCanvasElement;
    U.ctx = cv.getContext('2d')!;
    U.ctx.imageSmoothingEnabled = false;
    const mk = (seg: number, col: THREE.Color): RingMesh => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((seg + 1) * 6), 3));
      const idx: number[] = [];
      for (let i = 0; i < seg; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
      g.setIndex(idx);
      const m = new THREE.Mesh(
        g,
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -6,
          side: THREE.DoubleSide,
        })
      ) as unknown as RingMesh;
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 6;
      m.seg = seg;
      R.scene.add(m);
      return m;
    };
    U.rangeMesh = mk(96, new THREE.Color(1.5, 1.15, 0.6));
    U.padMesh = mk(40, new THREE.Color(2.2, 1.7, 0.9));
    U.touch = !!(typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    const D = () => R.dpr || 1;
    const pos = (e: PointerEvent | WheelEvent): [number, number] => [e.clientX * D(), e.clientY * D()];
    window.addEventListener(
      'pointerdown',
      e => {
        const [x, y] = pos(e);
        U.touch = e.pointerType !== 'mouse';
        U.mx = x;
        U.my = y;
        U.inside = true;
        U.gp.active = false;
        U.moved = 0;
        U.ptrs.set(e.pointerId, { x, y, x0: x, y0: y });
        audioGesture();
        CAM.za = null;
        if (U.ptrs.size === 1) {
          const b = btnAt(x, y);
          U.gest = { mode: 'tap', hud: !!b || hudAt(x, y), btn: b };
          U.press = b ? b.id || null : null;
        } else if (U.ptrs.size === 2) {
          const [a, b] = [...U.ptrs.values()];
          U.gest = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
          U.press = null;
        }
        e.preventDefault();
      },
      { passive: false }
    );
    window.addEventListener('pointermove', e => {
      const [x, y] = pos(e);
      const p = U.ptrs.get(e.pointerId);
      if (e.pointerType === 'mouse' || p) {
        U.mx = x;
        U.my = y;
        U.inside = true;
        U.moved = 0;
        U.gp.active = false;
      }
      if (!p) return;
      const g = U.gest;
      if (g && g.mode === 'pinch' && U.ptrs.size >= 2) {
        p.x = x;
        p.y = y;
        const [a, b] = [...U.ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        camPan(cx - (g.cx || 0), cy - (g.cy || 0));
        camZoomAt(d / (g.d || 1), cx, cy);
        g.d = d;
        g.cx = cx;
        g.cy = cy;
        return;
      }
      if (g && g.mode === 'tap' && !g.hud && Math.hypot(x - p.x0, y - p.y0) > (U.touch ? 10 : 6) * D()) {
        g.mode = 'pan';
        U.press = null;
      }
      if (g && g.mode === 'pan') camPan(x - p.x, y - p.y);
      p.x = x;
      p.y = y;
    });
    const up = (e: PointerEvent) => {
      const p = U.ptrs.get(e.pointerId);
      if (!p) return;
      U.ptrs.delete(e.pointerId);
      audioGesture();
      U.keepAwake();
      const g = U.gest;
      if (U.ptrs.size === 0) {
        if (g && g.mode === 'tap' && e.type === 'pointerup') onTap(p.x, p.y, g.btn);
        U.gest = null;
        U.press = null;
        if (U.touch) U.inside = false;
      } else if (g && g.mode === 'pinch') U.gest = { mode: 'pan' };
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('pointerleave', () => {
      if (!U.ptrs.size) U.inside = false;
    });
    document.addEventListener('mouseleave', () => {
      if (!U.ptrs.size) U.inside = false;
    });
    window.addEventListener(
      'wheel',
      e => {
        const [x, y] = pos(e);
        const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
        camZoomTo(camZoomNow() * Math.exp(-clamp(d, -160, 160) * (e.ctrlKey ? 0.012 : 0.0024)), x, y, 16);
        e.preventDefault();
      },
      { passive: false }
    );
    const stop = (e: Event) => {
      if (e.cancelable) e.preventDefault();
    };
    for (const ev of ['touchmove', 'touchcancel', 'dblclick', 'gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, stop, { passive: false });
    document.addEventListener(
      'touchstart',
      e => {
        stop(e);
        const n = e.touches.length;
        if (n < U.ptrs.size) {
          const keys = [...U.ptrs.keys()];
          for (let i = 0; i < keys.length - n; i++) U.ptrs.delete(keys[i]);
          if (U.ptrs.size <= 1) {
            const p = [...U.ptrs.values()][0];
            U.gest = p ? { mode: 'tap', hud: !!btnAt(p.x, p.y) || hudAt(p.x, p.y) } : null;
          }
        }
      },
      { passive: false }
    );
    document.addEventListener(
      'touchend',
      e => {
        audioGesture();
        stop(e);
        if (!e.touches.length && U.ptrs.size) {
          setTimeout(() => {
            if (U.ptrs.size) U.dropTouches();
          }, 80);
        }
      },
      { passive: false }
    );
    if (window.visualViewport) for (const ev of ['resize', 'scroll']) window.visualViewport.addEventListener(ev, fixPageZoom);
    try {
      if (localStorage.getItem('cinderwatch.muted') === '1') AU.muted = true;
      G.best = +(localStorage.getItem('cinderwatch.best') || 0) || 0;
    } catch (_e) {
      // Ignore storage errors
    }
    window.addEventListener('keyup', e => {
      U.keys.delete(e.code);
    });
    window.addEventListener('blur', () => U.keys.clear());
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      if (PAN[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) {
        U.keys.add(e.code);
        e.preventDefault();
      }
      if (e.repeat) return;
      audioGesture();
      U.keepAwake();
      U.touch = false;
      const k = e.key;
      if (k >= '1' && k <= '4') {
        pickKind(TOWER_KINDS[+k - 1]);
        e.preventDefault();
      } else if (k === ' ' || k === 'Enter') {
        callWave();
        e.preventDefault();
      } else if (k === 'Escape') {
        if (U.rankOpen) U.rankOpen = false;
        else U.closeMenu();
      } else if (k === 'u' || k === 'U') {
        const t = (U.menu && U.menu.tower) || (U.hover && U.hover.tower);
        if (t) {
          touchInput();
          doUpgrade(t);
        }
      } else if (k === 'x' || k === 'X' || k === 'Delete' || k === 'Backspace') {
        const t = U.menu && U.menu.tower;
        if (t) {
          touchInput();
          if (U.menu!.sellArm) doSell(t);
          else {
            U.menu!.sellArm = true;
            sfx('uiHover', t.x, t.z, 0.8);
          }
        }
      } else if (k === 'p' || k === 'P') {
        togglePause();
      } else if (k === 'Tab') {
        cycleSpeed();
        e.preventDefault();
      } else if (k === '0') {
        camReset();
      } else if (k === 'm' || k === 'M') {
        setMute(!AU.muted);
      } else if (k === 'l' || k === 'L') {
        toggleRank();
      } else if (k === '+' || k === '=') {
        camZoomBy(1.4);
      } else if (k === '-' || k === '_') {
        camZoomBy(1 / 1.4);
      } else if (k === 'c' || k === 'C') {
        toggleCommand();
      } else if (k === 'f' || k === 'F' || k === 'Home') {
        camReset();
      }
    });
  }

  function togglePause() {
    G.paused = !G.paused;
    sfx('uiClick', CAM.x, CAM.z, 0.6);
  }

  function cycleSpeed() {
    G.speed = G.speed % 3 + 1;
    if (G.paused) G.paused = false;
    sfx('uiClick', CAM.x, CAM.z, 0.6);
  }

  function soundTap() {
    if (AU.ready && U.sndArmed) setMute(!AU.muted);
  }

  function refreshRank(force = false) {
    if (U.rankLoading) return;
    U.rankLoading = true;
    void toyBridge.fetchLeaderboard(force).then(data => {
      U.rankLoading = false;
      U.rankData = data;
      if (data.rateLimited) {
        U.rankMsg = T.hud.rankRateLimited;
        U.rankMsgT = 3;
      }
    });
  }

  function toggleRank() {
    U.rankOpen = !U.rankOpen;
    if (U.rankOpen) {
      U.menu = null;
      U.armed = null;
      refreshRank(false);
    }
    sfx('uiClick', CAM.x, CAM.z, 0.6);
  }

  function shareBattle() {
    const hudCv = document.getElementById('hud') as HTMLCanvasElement | null;
    const prevOpen = U.rankOpen;
    U.rankOpen = false;
    renderFrame();
    draw();
    U.rankOpen = prevOpen;
    void toyBridge.shareScreenshot(R.canvas, hudCv).then(ok => {
      U.rankMsg = ok ? T.hud.rankShared : T.hud.rankShareFail;
      U.rankMsgT = 2.6;
      sfx(ok ? 'uiClick' : 'uiDeny', CAM.x, CAM.z, 0.6);
    });
  }

  U.sawMonster = (type: string) => {
    if (G.seen[type]) return;
    G.seen[type] = 1;
    if (T.monsters[type]?.tip && U.tips.length < 4) U.tips.push(type);
  };
  U.keepAwake = () => {
    try {
      if (navigator.wakeLock && !document.hidden && (!U.wake || U.wake.released)) {
        navigator.wakeLock.request('screen').then(
          w => {
            U.wake = w;
          },
          () => {}
        );
      }
    } catch (_e) {
      // Ignore wakeLock errors
    }
  };
  U.dropTouches = () => {
    U.ptrs.clear();
    U.gest = null;
    U.press = null;
    if (U.touch) U.inside = false;
  };

  function fixPageZoom() {
    const vv = window.visualViewport;
    const m = document.getElementById('vp');
    if (!vv || !m || Math.abs(vv.scale - 1) < 0.02) {
      U.vvN = 0;
      return;
    }
    const now = performance.now();
    if (now - U.vvT < 250 || U.vvN > 12) return;
    U.vvT = now;
    U.vvN++;
    const c = 'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
    m.setAttribute('content', c + ',shrink-to-fit=no');
    setTimeout(() => {
      m.setAttribute('content', c);
      try {
        window.scrollTo(0, 0);
      } catch (_e) {
        // Ignore scroll errors
      }
      resizeRenderer();
    }, 40);
  }

  function setMute(b: boolean) {
    AU.setMuted(b);
    try {
      localStorage.setItem('cinderwatch.muted', b ? '1' : '0');
    } catch (_e) {
      // Ignore storage errors
    }
  }

  function fullscreenOK() {
    const d = document as DocFullscreen;
    const nav = window.navigator as NavStandalone;
    return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) && !nav.standalone;
  }

  function isFull() {
    const d = document as DocFullscreen;
    return !!(d.fullscreenElement || d.webkitFullscreenElement);
  }

  function toggleFull() {
    const d = document as DocFullscreen;
    const el = d.documentElement as ElFullscreen;
    try {
      if (isFull()) {
        const exit = d.exitFullscreen || d.webkitExitFullscreen;
        if (exit) exit.call(d);
      } else {
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (req) {
          const r = req.call(el, { navigationUI: 'hide' });
          if (r && r.catch) r.catch(() => {});
        }
      }
    } catch (_e) {
      // Ignore fullscreen errors
    }
  }

  function buzz(p: number | number[]) {
    if (U.touch && navigator.vibrate) {
      try {
        navigator.vibrate(p);
      } catch (_e) {
        // Ignore vibration errors
      }
    }
  }

  function inRect(r: HudRect | null | undefined, x: number, y: number, min = 0) {
    if (!r) return false;
    const m = min * (R.dpr || 1);
    const mw = Math.max(0, m - r.w) / 2;
    const mh = Math.max(0, m - r.h) / 2;
    return x >= r.x - mw && x <= r.x + r.w + mw && y >= r.y - mh && y <= r.y + r.h + mh;
  }

  function btnAt(x: number, y: number): HudRect | null {
    const m = U.touch ? 44 : 0;
    for (const b of U.btns) if (inRect(b, x, y, m)) return b;
    for (const b of U.hud) if (inRect(b, x, y, m)) return b;
    return null;
  }

  function hudAt(x: number, y: number) {
    return inRect(U.menuRect, x, y, 0) || inRect(U.rankRect, x, y, 0);
  }

  function callWave() {
    touchInput();
    if (callWaveEarly()) {
      sfx('uiClick', CAM.x, CAM.z, 0.8);
      buzz(10);
    } else sfx('uiDeny', CAM.x, CAM.z, 0.5);
  }

  function audioGesture() {
    if (!AU.ready) AU.unlock();
  }

  function touchInput() {
    U.idle = 0;
    U.manual = true;
  }

  function toggleCommand() {
    U.setManual(!U.manual);
    U.idle = 0;
    sfx('uiClick', CAM.x, CAM.z, 0.8);
  }

  function deny() {
    U.deny = 1;
    sfx('uiDeny', CAM.x, CAM.z, 0.6);
    buzz([18, 40, 18]);
  }

  function doBuild(pad: Pad, kind: TowerKind) {
    touchInput();
    if (buildTower(pad, kind, true)) {
      sfx('uiClick', pad.x, pad.z, 0.8);
      buzz(12);
      U.menu = null;
      U.armed = null;
      return true;
    }
    deny();
    return false;
  }

  function doUpgrade(t: TowerEntity) {
    if (upgradeTower(t, true)) {
      sfx('uiClick', t.x, t.z, 0.8);
      buzz(12);
      U.menu = null;
      return true;
    }
    deny();
    return false;
  }

  function doSell(t: TowerEntity) {
    if (sellTower(t)) {
      U.menu = null;
      return true;
    }
    return false;
  }

  function pickKind(kind: TowerKind) {
    touchInput();
    if (U.menu && U.menu.pad && !U.menu.pad.tower) {
      doBuild(U.menu.pad, kind);
      return;
    }
    if (U.hover && !U.hover.tower) {
      doBuild(U.hover.pad, kind);
      return;
    }
    if (U.gp.active && U.gp.sel >= 0 && !G.B.pads[U.gp.sel].tower) {
      doBuild(G.B.pads[U.gp.sel], kind);
      return;
    }
    U.armed = U.armed === kind ? null : kind;
    U.menu = null;
    sfx('uiHover', CAM.x, CAM.z, 0.7);
  }

  function pickPad(mx: number, my: number): { pad: Pad; tower: TowerEntity | null } | null {
    if (!G.B || G.phase !== 'play') return null;
    const cam = R.cam;
    _o.set(mx / R.dw * 2 - 1, 1 - my / R.dh * 2, -1).unproject(cam);
    cam.getWorldDirection(_d);
    let best: Pad | null = null;
    let bd = 1e9;
    const slop = U.touch ? clamp(24 * (R.viewW || 40) / (R.cssW || 800), 1.55, 2.3) : 1.55;
    for (const pad of G.B.pads) {
      const top = pad.tower ? Math.min(3.4, pad.tower.mounts ? pad.tower.mounts.top : 2) : 0.1;
      for (let h = 0; h <= top; h += 0.6) {
        const t = (pad.y + h - _o.y) / _d.y;
        const x = _o.x + _d.x * t;
        const z = _o.z + _d.z * t;
        const d = Math.hypot(x - pad.x, z - pad.z);
        const r = h === 0 ? slop : slop - 0.55;
        if (d < r && d + h * 0.01 < bd) {
          bd = d;
          best = pad;
        }
      }
    }
    return best ? { pad: best, tower: best.tower } : null;
  }

  function onTap(x: number, y: number, held?: HudRect | null) {
    const now = performance.now();
    const b = held && inRect(held, x, y, U.touch ? 44 : 8) ? held : btnAt(x, y);
    if (b) {
      if (!b.hud) touchInput();
      if (b.fn) b.fn();
      return;
    }
    if (inRect(U.menuRect, x, y, 0) || inRect(U.rankRect, x, y, 0)) return;
    if (U.rankOpen) {
      U.rankOpen = false;
      return;
    }
    const h = pickPad(x, y);
    if (h) {
      touchInput();
      U.lastTap.t = -9;
      if (!h.tower && U.armed) {
        doBuild(h.pad, U.armed);
        return;
      }
      if (U.menu && U.menu.pad === h.pad) {
        U.menu = null;
        return;
      }
      U.menu = { pad: h.pad, tower: h.tower, t: 0, focus: 0, sel: null, sellArm: false };
      U.armed = null;
      sfx('uiHover', h.pad.x, h.pad.z, 0.9);
      buzz(6);
      return;
    }
    if (U.menu || U.armed) {
      U.menu = null;
      U.armed = null;
      U.lastTap.t = -9;
      return;
    }
    if (now - U.lastTap.t < 330 && Math.hypot(x - U.lastTap.x, y - U.lastTap.y) < 40 * (R.dpr || 1)) {
      U.lastTap.t = -9;
      if (CAM.man && CAM.mzoom > 1.3) camReset();
      else camZoomTo(Math.max(1.9, (CAM.man ? CAM.mzoom : CAM.zoom) * 1.6), x, y);
    } else {
      U.lastTap.t = now;
      U.lastTap.x = x;
      U.lastTap.y = y;
    }
  }

  function setRing(mesh: RingMesh, cx: number, cz: number, radius: number, width: number) {
    const P = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const a = P.array as Float32Array;
    const H = G.B.heightAt;
    const n = mesh.seg;
    for (let i = 0; i <= n; i++) {
      const t = i / n * TAU;
      const c = Math.cos(t);
      const s = Math.sin(t);
      for (let k = 0; k < 2; k++) {
        const r = radius + (k ? width : 0);
        const x = cx + c * r;
        const z = cz + s * r;
        const o = (i * 2 + k) * 3;
        a[o] = x;
        a[o + 1] = H(x, z) + 0.1;
        a[o + 2] = z;
      }
    }
    P.needsUpdate = true;
    mesh.visible = true;
  }

  function pollGamepad(dt: number) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp: Gamepad | null = null;
    for (const p of pads) if (p && p.connected) { gp = p; break; }
    if (!gp || !G.B || G.phase !== 'play') return;
    const st = U.gp;
    const b = (i: number) => !!(gp!.buttons[i] && gp!.buttons[i].pressed);
    const was = (i: number) => !!st.prev[i];
    const hit = (i: number) => b(i) && !was(i);
    const ax = (Math.abs(gp.axes[0]) > 0.5 ? Math.sign(gp.axes[0]) : 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
    const ay = (Math.abs(gp.axes[1]) > 0.5 ? Math.sign(gp.axes[1]) : 0) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    st.t -= dt;
    if ((ax || ay) && st.t <= 0) {
      st.t = 0.22;
      st.active = true;
      touchInput();
      audioGesture();
      if (U.menu) {
        const n = U.btns.length || 1;
        U.menu.focus = ((U.menu.focus + (ax || ay)) % n + n) % n;
        sfx('uiHover', CAM.x, CAM.z, 0.6);
      } else {
        const P = G.B.pads;
        if (st.sel < 0) st.sel = 0;
        const cur = proj(P[st.sel].x, P[st.sel].y, P[st.sel].z);
        let best = -1;
        let bs = 1e9;
        P.forEach((p, i) => {
          if (i === st.sel) return;
          const q = proj(p.x, p.y, p.z);
          const dx = q.x - cur.x;
          const dy = q.y - cur.y;
          const along = dx * ax + dy * ay;
          if (along <= 4) return;
          const off = Math.abs(-dx * ay + dy * ax);
          const sc = along + off * 2.2;
          if (sc < bs) {
            bs = sc;
            best = i;
          }
        });
        if (best >= 0) {
          st.sel = best;
          sfx('uiHover', CAM.x, CAM.z, 0.6);
        }
      }
    }
    if (!ax && !ay) st.t = 0;
    if (hit(0)) {
      touchInput();
      audioGesture();
      st.active = true;
      if (st.sel < 0) st.sel = 0;
      if (U.menu) {
        const bt = U.btns[U.menu.focus];
        if (bt && bt.fn) bt.fn();
      } else {
        const pad = G.B.pads[st.sel];
        U.menu = { pad, tower: pad.tower, t: 0, focus: 0, sel: null, sellArm: false };
        sfx('uiHover', pad.x, pad.z, 0.9);
      }
    }
    if (hit(1)) {
      U.closeMenu();
      touchInput();
    }
    if (hit(2)) {
      const pad = st.sel >= 0 ? G.B.pads[st.sel] : null;
      if (pad && pad.tower) {
        touchInput();
        doUpgrade(pad.tower);
      }
    }
    if (hit(3) || hit(9)) callWave();
    for (let i = 0; i < 16; i++) st.prev[i] = b(i);
  }

  function update(dt: number) {
    U.idle += dt;
    U.moved += dt;
    if (U.rankMsgT > 0) {
      U.rankMsgT = Math.max(0, U.rankMsgT - dt);
      if (U.rankMsgT <= 0) U.rankMsg = null;
    }
    U.hurt = Math.max(0, U.hurt - dt * 1.6);
    U.goldBump = Math.max(0, U.goldBump - dt * 5);
    U.deny = Math.max(0, U.deny - dt * 3);
    U.titleT += dt;
    U.slainBump = Math.max(0, U.slainBump - dt * 4);
    if (G.slain !== U.lastSlain) {
      U.lastSlain = G.slain;
      U.slainBump = 1;
    }
    {
      const dpr = R.dpr || 1;
      const iw = (n: string) => PX.iconSize(n)[0];
      const m3 = PX.measure('000');
      let sc = Math.max(2, Math.round(clamp(Math.min(R.cssH / 430, R.cssW / 225), 1.6, 4) * dpr));
      let st = 4;
      for (const [ic, v] of [['flame', G.lives], ['coin', Math.floor(U.goldShown)], ['skull', G.slain]] as Array<[string, number]>) {
        st += iw(ic) + 8 + Math.max(PX.measure('' + v), m3);
      }
      const cm = Math.max(iw('helm') + 3 + PX.measure(T.hud.aiCommander), PX.measure(T.hud.cmdSubAi(U.touch))) + 12;
      const minS = Math.max(2, Math.ceil(1.3 * dpr));
      const extra = R.pixelMode ? 0 : 34;
      while (sc > minS && (st + cm + 13 + extra) * sc + R.safe[0] + R.safe[2] > R.dw) sc--;
      U.s = sc;
    }
    U.panning = !!(U.gest && U.gest.mode === 'pan');
    if (AU.ready && !U.ptrs.size) U.sndArmed = true;
    if (U.keys.size) {
      let kx = 0;
      let ky = 0;
      for (const k of U.keys) {
        kx += PAN[k][0];
        ky += PAN[k][1];
      }
      if (kx || ky) {
        CAM.za = null;
        camPan(kx * R.dh * 0.9 * dt, ky * R.dh * 0.9 * dt);
      }
    }
    if (U.tip) {
      U.tip.t += dt;
      if (U.tip.t > 5.2) U.tip = null;
    } else if (U.tips.length && U.titleT > 7.5) {
      U.tip = { type: U.tips.shift()!, t: 0 };
    }
    if (window.visualViewport && Math.abs(window.visualViewport.scale - 1) > 0.02) fixPageZoom();
    pollGamepad(dt);
    if (U.menu) {
      U.menu.t += dt;
      if ((U.menu.tower && !U.menu.tower.alive) || G.phase !== 'play') U.menu = null;
      else if (U.menu.pad.tower !== U.menu.tower) U.menu.tower = U.menu.pad.tower;
    }
    if (G.phase !== 'play') {
      U.armed = null;
      U.hover = null;
    } else U.hover = U.inside && !U.touch && !U.hotBtn && !U.panning ? pickPad(U.mx, U.my) : null;
    if (U.goldShown > G.gold) U.goldShown = G.gold;
    if (!U.coins.length && U.goldShown < G.gold) U.goldShown = Math.min(G.gold, U.goldShown + Math.max(1, (G.gold - U.goldShown) * 6 * dt));
    const tgt = U.menu ? U.menu : (U.gp.active && U.gp.sel >= 0 && G.phase === 'play' ? { pad: G.B.pads[U.gp.sel], tower: G.B.pads[U.gp.sel].tower } : U.hover);
    if (tgt && G.B && G.phase === 'play') {
      const pad = tgt.pad;
      const pulse = 0.5 + 0.5 * Math.sin(G.t * 5);
      setRing(U.padMesh, pad.x, pad.z, 1.5, 0.1);
      U.padMesh.material.opacity = 0.45 + 0.25 * pulse;
      let range = 0;
      if (tgt.tower) range = tgt.tower.range;
      else {
        const kind = (U.menu && (U.menu.sel || (U.hotBtn && U.hotBtn.kind))) || U.armed || (U.menu && U.btns[U.menu.focus] && U.gp.active && U.btns[U.menu.focus].kind) || 'archer';
        range = TOWER[kind].range[0];
      }
      setRing(U.rangeMesh, pad.x, pad.z, range, 0.07);
      U.rangeMesh.material.opacity = 0.34;
    } else {
      U.padMesh.visible = false;
      U.rangeMesh.visible = false;
    }
    R.canvas.style.cursor = U.panning ? 'grabbing' : (U.hotBtn || U.hover || U.hudHot) ? 'pointer' : 'default';
  }

  function draw() {
    const c = U.ctx;
    const s = U.s;
    const W = R.dw;
    const H = R.dh;
    const dpr = R.dpr || 1;
    const smooth = !R.pixelMode;
    const pad = 5 * s;
    const edge = (smooth ? 9 : 5) * s;
    const padX = (smooth ? 8 : 5) * s;
    const padY = (smooth ? 6 : 5) * s;
    const g3 = (smooth ? 5 : 3) * s;
    const rowGap = (smooth ? 3 : 1) * s;
    const vOff = smooth ? 0 : s;
    const iOff = smooth ? 0 : -s;
    const icGap = (smooth ? 3.5 : 2) * s;
    const statGap = (smooth ? 10 : 6) * s;
    const bgHot = smooth ? 'rgba(28,33,48,0.88)' : COLR.bg2;
    const LH = PX.LINE * s;
    c.clearRect(0, 0, W, H);
    U.btns.length = 0;
    let hot: HudRect | null = null;
    const pix = Math.max(1, Math.round(R.dh / R.ih));
    for (const b of G.hbars) {
      const p = proj(b.x, b.y, b.z);
      const w = (b.boss ? 34 : b.man ? 8 : 9) * pix;
      const h = (b.boss ? 2 : 1) * pix;
      const x = Math.round(p.x - w / 2);
      const y = Math.round(p.y);
      if (x < -w || x > W || y < 0 || y > H) continue;
      c.globalAlpha = b.f >= 0.999 ? 0.4 : 0.95;
      c.fillStyle = COLR.dark;
      c.fillRect(x - pix, y - pix, w + 2 * pix, h + 2 * pix);
      c.fillStyle = b.man ? '#7fb6ea' : (b.f > 0.5 ? '#d9a13c' : b.f > 0.25 ? '#e0762c' : '#e04a32');
      c.fillRect(x, y, Math.max(pix, Math.round(w * b.f)), h);
      c.globalAlpha = 1;
      if (b.boss && b.monsterType) text(T.monsters[b.monsterType]?.name || b.monsterType, p.x, y - LH - 2 * pix, COLR.tx, { align: 'c', outline: COLR.dark });
    }
    const [iL, iT, iR, iB] = R.safe;
    const Wr = W - iR;
    const Hb = H - iB;
    const tch = U.touch;
    const mouse = U.inside && !tch && !U.panning;
    const over = (x: number, y: number, w: number, h: number) => mouse && U.mx >= x && U.mx <= x + w && U.my >= y && U.my <= y + h;
    const stats: Array<[string, string, string]> = [
      ['flame', '' + G.lives, U.hurt > 0 ? COLR.red : COLR.tx],
      ['coin', '' + Math.floor(U.goldShown), U.deny > 0 ? COLR.red : (U.goldBump > 0 ? '#ffe2a0' : COLR.tx)],
      ['skull', '' + G.slain, U.slainBump > 0.5 ? '#ffffff' : COLR.tx],
    ];
    let wS = padX;
    for (const st of stats) wS += PX.iconSize(st[0])[0] * s + icGap + Math.max(tw(st[1]), tw('000')) + statGap;
    wS += padX - statGap;
    const hS = smooth ? Math.max(10 * s, LH) + padY * 2 : 10 * s + pad * 2 - 2 * s;
    const x0 = edge + iL;
    const y0 = edge + iT + U.insetTop;
    plate(x0, y0, wS, hS, U.hurt > 0 ? { bd: COLR.red } : {});
    let x = x0 + padX;
    const goldPos = { x: 0, y: 0 };
    stats.forEach((st, idx) => {
      const [iw, ih] = PX.iconSize(st[0]);
      const iy = y0 + Math.round((hS - ih * s) / 2);
      PX.icon(c, st[0], x, iy, s, st[0] === 'flame' ? 0.55 + 0.45 * (G.lives / G.maxLives) : 1);
      if (st[0] === 'coin') {
        goldPos.x = x + iw * s / 2;
        goldPos.y = iy + ih * s / 2;
      }
      x += iw * s + icGap;
      text(st[1], x, y0 + Math.round((hS - LH) / 2) + vOff, st[2]);
      x += Math.max(tw(st[1]), tw('000')) + statGap;
      if (smooth && idx < stats.length - 1) {
        c.fillStyle = 'rgba(255,240,210,0.12)';
        c.fillRect(Math.round(x - statGap / 2), y0 + padY, Math.max(1, Math.round(0.5 * dpr)), hS - padY * 2);
      }
    });
    const wn = T.hud.waveLabel(Math.max(1, waveNumber()));
    const callable = G.phase === 'play' && !G.spawning && !G.bossWave && G.nextIn > 0.4;
    let sub: string;
    let frac = -1;
    if (G.phase === 'play') {
      if (!G.spawning && !G.bossWave && G.nextIn > 0) {
        sub = callable && (tch || over(U.waveRect ? U.waveRect.x : -1, U.waveRect ? U.waveRect.y : -1, U.waveRect ? U.waveRect.w : 0, U.waveRect ? U.waveRect.h : 0))
          ? T.hud.callNow(Math.round(G.nextIn * 3), tch)
          : T.hud.nextWaveIn(Math.ceil(G.nextIn));
        frac = 1 - G.nextIn / 6.5;
      } else {
        const n = G.mons.length + G.queue.length;
        sub = T.hud.onTheRoad(n);
      }
    } else sub = G.phase === 'defeat' ? T.hud.phaseDefeat : G.phase === 'clear' ? T.hud.phaseClear : T.hud.phaseTransition;
    const bw = PX.iconSize('banner')[0] * s;
    const wW = Math.max(bw + icGap + tw(wn), tw(sub), tw(T.hud.nextWaveIn(0)), tw(T.hud.callNow(10, true))) + padX * 2 + (smooth ? 6 : 4) * s;
    const hW = smooth ? padY * 2 + LH * 2 + rowGap + 4 * s : LH * 2 + pad * 2 + s;
    const you = U.playerActive();
    const ct = you ? T.hud.youCommand : T.hud.aiCommander;
    const cs = you ? T.hud.cmdSubYou(tch) : T.hud.cmdSubAi(tch);
    const ic = you ? 'hand' : 'helm';
    const icw = PX.iconSize(ic)[0] * s;
    const cW = Math.max(icw + icGap + tw(ct), tw(cs)) + padX * 2 + 2 * s;
    const xc = Wr - cW - edge;
    const xw = Math.round(W / 2 - wW / 2);
    let yc = y0;
    let yw = y0;
    if (xc < x0 + wS + g3) yc = y0 + hS + g3;
    if (xw < x0 + wS + g3 || (yc === y0 && xw + wW > xc - g3) || yc !== y0) yw = Math.max(y0 + hS, yc + (yc === y0 || xw + wW > xc - g3 ? hW : 0)) + g3;
    const topH = Math.max(y0 + hS, yc + hW, yw + hW) - y0;
    R.hudTop = y0 + topH;
    U.hud.length = 0;
    U.hudHot = false;
    const hotW = callable && over(xw, yw, wW, hW);
    U.waveRect = callable ? { id: 'wave', x: xw, y: yw, w: wW, h: hW, hot: hotW, fn: callWave, hud: true } : null;
    if (callable && U.waveRect) U.hud.push(U.waveRect);
    if (hotW) U.hudHot = true;
    plate(xw, yw, wW, hW, hotW ? { bd: COLR.bdHi, bg: bgHot } : callable && tch ? { bd: '#8a6a3a' } : {});
    const tx0 = Math.round(W / 2 - (bw + icGap + tw(wn)) / 2);
    PX.icon(c, 'banner', tx0, yw + padY + iOff, s);
    text(wn, tx0 + bw + icGap, yw + padY, COLR.amber);
    text(sub, W / 2, yw + padY + LH + rowGap, callable && (tch || hotW) ? COLR.tx : COLR.dim, { align: 'c' });
    if (frac >= 0) {
      const bxBar = xw + (smooth ? padX : 3 * s);
      const bwBar = wW - (smooth ? padX * 2 : 6 * s);
      const byBar = yw + hW - Math.round((smooth ? 3.5 : 3) * s);
      const barH = smooth ? Math.max(2, Math.round(1.2 * s)) : s;
      if (smooth) {
        c.save();
        c.fillStyle = 'rgba(255,255,255,0.1)';
        c.beginPath();
        c.roundRect(bxBar, byBar, bwBar, barH, barH / 2);
        c.fill();
        const fillW = Math.round(bwBar * sat(frac));
        if (fillW > 0) {
          c.fillStyle = COLR.amber;
          c.beginPath();
          c.roundRect(bxBar, byBar, fillW, barH, barH / 2);
          c.fill();
        }
        c.restore();
      } else {
        c.fillStyle = '#2a2620';
        c.fillRect(bxBar, byBar, bwBar, barH);
        c.fillStyle = COLR.amber;
        c.fillRect(bxBar, byBar, Math.round(bwBar * sat(frac)), barH);
      }
    }
    const hotC = over(xc, yc, cW, hW);
    U.cmdRect = { id: 'cmd', x: xc, y: yc, w: cW, h: hW, hot: hotC, fn: toggleCommand, hud: true };
    U.hud.push(U.cmdRect);
    if (hotC) U.hudHot = true;
    plate(xc, yc, cW, hW, hotC ? { bd: COLR.bdHi, bg: bgHot } : you ? { bd: COLR.bdHi } : {});
    const cmdTop = smooth ? yc + Math.round((hW - (LH * 2 + rowGap)) / 2) : yc + pad;
    PX.icon(c, ic, xc + padX, cmdTop + iOff, s);
    text(ct, xc + padX + icw + icGap, cmdTop, you ? COLR.amber : COLR.tx);
    text(cs, xc + padX, cmdTop + LH + rowGap, COLR.dim);
    const hB = smooth ? LH + padY * 2 : LH + pad * 2 - s;
    const zb = tch ? Math.max(22 * s, Math.round(42 * dpr)) : hB;
    const yB = Hb - zb - edge;
    let tipB: { x: number; tip: string } | null = null;
    const sq = (id: string, sx: number, w: number, fn: () => void, tip: string, icon: (bx: number, by: number, active: boolean, bw: number) => void, on: boolean) => {
      const r: HudRect = { id, x: sx, y: yB, w, h: zb, fn, hud: true };
      const hot2 = over(sx, yB, w, zb);
      const down = U.press === id;
      const dy = down ? s : 0;
      U.hud.push(r);
      if (hot2) {
        U.hudHot = true;
        tipB = { x: sx + w / 2, tip };
      }
      plate(sx, yB + dy, w, zb, hot2 || down ? { bd: COLR.bdHi, bg: bgHot } : on ? { bd: '#8a6a3a' } : {});
      icon(sx, yB + dy, hot2 || down, w);
      return r;
    };
    const glyph = (g: string, col: string) => (bx: number, by: number) => {
      if (smooth) {
        const cx2 = bx + zb / 2;
        const cy2 = by + zb / 2;
        const arm = zb * 0.19;
        c.save();
        c.strokeStyle = col;
        c.lineWidth = Math.max(1.5, Math.round(s * 0.75));
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(cx2 - arm, cy2);
        c.lineTo(cx2 + arm, cy2);
        if (g === '+') {
          c.moveTo(cx2, cy2 - arm);
          c.lineTo(cx2, cy2 + arm);
        }
        c.stroke();
        c.restore();
        return;
      }
      const k = Math.max(s, Math.floor(zb / 10));
      PX.text(c, g, bx + zb / 2, by + Math.round(zb / 2 - 3.5 * k), k, col, { align: 'c' });
    };
    const label = (t: string, col: string) => (bx: number, by: number, _active?: boolean, bw2?: number) => {
      const cx2 = bx + (bw2 || zb) / 2;
      if (smooth) {
        text(t, cx2, by + Math.round((zb - LH) / 2), col, { align: 'c' });
        return;
      }
      const k = Math.max(s, Math.floor(zb / 15));
      PX.text(c, t, cx2, by + Math.round((zb - PX.LINE * k) / 2) + k, k, col, { align: 'c' });
    };
    const bars = (bx: number, by: number) => {
      if (smooth) {
        c.save();
        c.fillStyle = COLR.tx;
        const cx2 = bx + zb / 2;
        const cy2 = by + zb / 2;
        if (G.paused) {
          const r2 = zb * 0.2;
          c.beginPath();
          c.moveTo(cx2 - r2 * 0.72, cy2 - r2);
          c.lineTo(cx2 + r2 * 1.05, cy2);
          c.lineTo(cx2 - r2 * 0.72, cy2 + r2);
          c.closePath();
          c.fill();
        } else {
          const bw2 = Math.max(2, zb * 0.1);
          const bh2 = zb * 0.36;
          const gap2 = zb * 0.08;
          const rad2 = bw2 / 2;
          c.beginPath();
          c.roundRect(cx2 - gap2 - bw2, cy2 - bh2 / 2, bw2, bh2, rad2);
          c.roundRect(cx2 + gap2, cy2 - bh2 / 2, bw2, bh2, rad2);
          c.fill();
        }
        c.restore();
        return;
      }
      const u = zb / 18;
      c.fillStyle = COLR.tx;
      if (G.paused) {
        for (let i = 0; i < 4; i++) c.fillRect(Math.round(bx + (6.5 + i * 1.5) * u), Math.round(by + (5 + i) * u), Math.ceil(1.5 * u), Math.round((8 - 2 * i) * u));
      } else {
        c.fillRect(Math.round(bx + 6 * u), Math.round(by + 5 * u), Math.round(2.2 * u), Math.round(8 * u));
        c.fillRect(Math.round(bx + 9.8 * u), Math.round(by + 5 * u), Math.round(2.2 * u), Math.round(8 * u));
      }
    };
    const corners = (bx: number, by: number) => {
      const u = Math.round(zb / 9);
      const q = Math.round(zb / 5);
      const f = isFull();
      c.fillStyle = COLR.tx;
      for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const cx = bx + (ax ? zb - q - u : q);
        const cy = by + (ay ? zb - q - u : q);
        const ix = f ? (ax ? -1 : 1) : (ax ? 1 : -1);
        const iy = f ? (ay ? -1 : 1) : (ay ? 1 : -1);
        c.fillRect(cx, cy, u, u);
        c.fillRect(cx - ix * u, cy, u, u);
        c.fillRect(cx, cy - iy * u, u, u);
      }
    };
    const play = G.phase === 'play' || G.phase === 'defeat';
    const nR = fullscreenOK() && tch ? 3 : 2;
    const rightW = nR * zb + (nR - 1) * g3;
    const speedW = smooth ? Math.max(zb, tw('3x') + padX * 2) : zb;
    const rankW = smooth ? Math.max(zb, tw(T.hud.rankShort) + padX * 2) : zb;
    let xl = edge + iL;
    sq('pause', xl, zb, togglePause, T.hud.pauseTip(G.paused), bars, G.paused);
    xl += zb + g3;
    sq('speed', xl, speedW, cycleSpeed, T.hud.speedTip, label(G.speed + 'x', G.speed > 1 ? COLR.amber : COLR.tx), G.speed > 1);
    xl += speedW + g3;
    {
      const on = AU.ready && !AU.muted;
      const icn = on ? 'sound' : 'mute';
      const k = Math.max(s, Math.floor(zb / 14));
      const [iw2, ih2] = PX.iconSize(icn);
      const lbl = T.hud.tapForSound(tch);
      const wl = iw2 * s + icGap + tw(lbl) + padX * 2;
      const wide = !AU.ready && xl + wl + g3 + rankW + g3 + rightW + edge + iR <= W;
      U.soundRect = sq(
        'sound',
        xl,
        wide ? wl : zb,
        soundTap,
        T.hud.soundTip(AU.ready, AU.muted),
        (bx, by) => {
          if (wide) {
            PX.icon(c, icn, bx + padX, by + Math.round((zb - ih2 * s) / 2), s, 0.85);
            text(lbl, bx + padX + iw2 * s + icGap, by + Math.round((zb - LH) / 2) + vOff, COLR.tx);
          } else PX.icon(c, icn, bx + Math.round((zb - iw2 * k) / 2), by + Math.round((zb - ih2 * k) / 2), k, AU.ready ? 1 : 0.8);
        },
        !AU.ready
      );
      xl += (wide ? wl : zb) + g3;
    }
    sq('rank', xl, rankW, toggleRank, T.hud.rankTip, label(T.hud.rankShort, U.rankOpen ? COLR.amber : COLR.tx), U.rankOpen);
    xl += rankW + g3;
    let xr = Wr - edge - zb;
    const cur = camZoomNow();
    if (nR === 3) {
      sq('full', xr, zb, toggleFull, T.hud.fullScreenTip, corners, false);
      xr -= zb + g3;
    }
    sq('zin', xr, zb, () => camZoomBy(1.5), T.hud.zoomInTip, glyph('+', cur < 2.99 ? COLR.tx : '#5a5448'), false);
    xr -= zb + g3;
    sq('zout', xr, zb, () => camZoomBy(1 / 1.5), T.hud.zoomOutTip, glyph('-', cur > camZoomMin() + 0.01 ? COLR.tx : '#5a5448'), false);
    let yUp = yB - Math.round(g3 * (smooth ? 1.4 : 1));
    if (CAM.man && play) {
      const lbl = T.hud.followFight;
      const w = tw(lbl) + padX * 2;
      const fits = xr - g3 - w >= xl;
      const xf2 = fits ? xr - g3 - w : Wr - w - edge;
      const yf = fits ? yB + Math.round((zb - hB) / 2) : yB - g3 - hB;
      const hotF = over(xf2, yf, w, hB);
      plate(xf2, yf, w, hB, hotF ? { bd: COLR.bdHi, bg: bgHot } : { bd: '#8a6a3a' });
      text(lbl, xf2 + padX, yf + Math.round((hB - LH) / 2) + vOff, COLR.tx);
      U.followRect = {
        id: 'follow',
        x: xf2,
        y: yf,
        w,
        h: hB,
        hot: hotF,
        fn: () => {
          camReset();
          sfx('uiClick', CAM.x, CAM.z, 0.6);
        },
        hud: true,
      };
      U.hud.push(U.followRect);
      if (hotF) U.hudHot = true;
      if (!fits) yUp = yf - g3;
    } else U.followRect = null;
    if (tipB && !tch) {
      const tb = tipB as { x: number; tip: string };
      const w = tw(tb.tip) + padX * 2;
      const tx = clamp(Math.round(tb.x - w / 2), edge + iL, Wr - w - edge);
      const ty2 = yB - g3 - hB;
      plate(tx, ty2, w, hB, { bd: COLR.bdHi });
      text(tb.tip, tx + padX, ty2 + Math.round((hB - LH) / 2) + vOff, COLR.tx);
      yUp = Math.min(yUp, ty2 - g3);
    }
    const wrap = (str: string, maxW: number) => {
      const out: string[] = [];
      let cur2 = '';
      if (str.includes(' ')) {
        for (const wd of str.split(' ')) {
          const t = cur2 ? cur2 + ' ' + wd : wd;
          if (cur2 && tw(t) > maxW) {
            out.push(cur2);
            cur2 = wd;
          } else cur2 = t;
        }
      } else {
        for (const ch of str) {
          const t = cur2 + ch;
          if (cur2 && tw(t) > maxW) {
            out.push(cur2);
            cur2 = ch;
          } else cur2 = t;
        }
      }
      if (cur2) out.push(cur2);
      return out;
    };
    const boxW = Wr - iL - edge * 2;
    if (G.paused) {
      const k = s + 1;
      const t1 = T.hud.pausedLabel;
      const bpX = smooth ? Math.round(padX * 2.4) : pad * 2;
      const bpY = smooth ? Math.round(padY * 1.35) : pad;
      const w = PX.measure(t1) * k + bpX * 2;
      const h = PX.LINE * k + bpY * 2;
      plate(Math.round(W / 2 - w / 2), yUp - h, w, h, { bd: COLR.bdHi });
      PX.text(c, t1, W / 2, yUp - h + bpY, k, COLR.amber, { align: 'c' });
      yUp -= h + g3;
    }
    if (U.tip && !U.menu) {
      const d = MON[U.tip.type];
      const ml = T.monsters[U.tip.type];
      const a = sat(Math.min(U.tip.t * 4, (5.2 - U.tip.t) * 2));
      const head = (d.boss ? T.hud.bossPrefix : T.hud.newPrefix) + (ml ? ml.name : U.tip.type);
      const tpX = smooth ? Math.round(padX * 1.25) : pad;
      const tpY = padY;
      const lines = wrap(ml?.tip || '', Math.min(boxW - tpX * 2, 46 * 6 * s));
      let w = tw(head);
      for (const l of lines) w = Math.max(w, tw(l));
      w += tpX * 2;
      const h = smooth ? tpY * 2 + LH * (lines.length + 1) + rowGap * lines.length : LH * (lines.length + 1) + pad * 2 - s;
      const tx = Math.round((iL + Wr - w) / 2);
      const ty = yUp - h;
      c.globalAlpha = a;
      plate(tx, ty, w, h, { bd: d.boss ? COLR.ember : '#8a6a3a' });
      text(head, tx + w / 2, ty + tpY + iOff, COLR.amber, { align: 'c' });
      lines.forEach((l, k) => text(l, tx + w / 2, ty + tpY + iOff + (k + 1) * (LH + (smooth ? rowGap : 0)), COLR.tx, { align: 'c' }));
      c.globalAlpha = 1;
      yUp = ty - g3;
    } else {
      const first = U.titleT < 16;
      const a = tch ? sat(Math.min(U.titleT - 7.2, first ? 1 : 3 - U.moved, U.manual && !first ? 0 : 1, 62 - U.titleT)) : sat(Math.min(U.titleT - 7.2, 3 - Math.min(U.moved, U.idle > 20 ? U.moved : 0) + (U.titleT < 18 ? 8 : 0)));
      if (a > 0.02 && !U.menu && !G.paused) {
        const parts = tch ? T.hud.hintsTouch : T.hud.hintsDesktop;
        const hpX = smooth ? Math.round(padX * 1.25) : pad;
        const hpY = smooth ? Math.round(padY * 0.85) : pad;
        let lines = [parts.join(' · ')];
        if (tw(lines[0]) + hpX * 2 > boxW) {
          lines = parts.length > 3 ? [parts.slice(0, 2).join(' · '), parts.slice(2).join(' · ')] : parts;
          if (lines.some(l => tw(l) + hpX * 2 > boxW)) lines = parts;
        }
        let w = 0;
        for (const l of lines) w = Math.max(w, tw(l));
        w += hpX * 2;
        const h = smooth ? hpY * 2 + LH * lines.length + rowGap * Math.max(0, lines.length - 1) : LH * lines.length + pad * 2 - s;
        const hx = Math.round((iL + Wr - w) / 2);
        const hy = yUp - h;
        if (w <= boxW) {
          c.globalAlpha = a;
          plate(hx, hy, w, h, smooth ? { bg: 'rgba(11,14,22,0.62)', bd: 'rgba(220,184,120,0.18)' } : {});
          lines.forEach((l, k) => text(l, hx + w / 2, hy + hpY + iOff + k * (LH + (smooth ? rowGap : 0)), COLR.dim, { align: 'c' }));
          c.globalAlpha = 1;
        }
      }
    }
    for (let i = U.coins.length - 1; i >= 0; i--) {
      const q = U.coins[i];
      q.t += R.frameDt;
      const u = sat(q.t / q.T);
      const e = u * u * (3 - 2 * u);
      const a = 1 - e;
      const px = a * a * q.sx + 2 * a * e * q.cx + e * e * goldPos.x;
      const py = a * a * q.sy + 2 * a * e * q.cy + e * e * goldPos.y;
      PX.icon(c, 'coin', Math.round(px - 4 * s * 0.75), Math.round(py - 4 * s * 0.75), Math.max(2, s - 1), 1);
      if (u >= 1) {
        U.goldShown = Math.min(G.gold, U.goldShown + q.value);
        U.goldBump = 1;
        sfx('coin', CAM.x, CAM.z, 0.35, rnd());
        U.coins.splice(i, 1);
      }
    }
    if (U.msg) {
      const m = U.msg;
      m.t += R.frameDt;
      const a = sat(Math.min(m.t * 3, (m.dur - m.t) * 2));
      if (m.t >= m.dur) U.msg = null;
      else {
        let sc = s + (m.big ? 2 : 1);
        const bpX = smooth ? Math.round(padX * 2.4) : pad * 2;
        const bpY = smooth ? Math.round(padY * 1.35) : pad;
        while (sc > 2 && PX.measure(m.text) * sc + bpX * 2 > Wr - iL - edge * 2) sc--;
        const w = PX.measure(m.text) * sc + bpX * 2;
        const h = PX.LINE * sc + bpY * 2;
        c.globalAlpha = a;
        const yb = Math.max(Math.round(H * 0.2), y0 + topH + g3 * 2);
        plate(Math.round(W / 2 - w / 2), yb, w, h, { bd: m.big ? COLR.ember : COLR.bdHi });
        PX.text(c, m.text, W / 2, yb + bpY, sc, m.big ? '#ffd9a8' : COLR.tx, { align: 'c' });
        c.globalAlpha = 1;
      }
    }
    U.menuRect = null;
    if (U.menu && G.phase === 'play') {
      const m = U.menu;
      const p = proj(m.pad.x, m.pad.y + (m.tower ? Math.min(3.6, m.tower.mounts.top) : 1.2), m.pad.z);
      const a = sat(m.t * 8);
      const mp = (smooth ? 9 : 6) * s;
      const button = (bx: number, by: number, bw2: number, bh2: number, id: string, enabled: boolean, fn: () => void, kind: TowerKind | undefined, on: boolean) => {
        const ov = over(bx, by, bw2, bh2) && !U.gp.active;
        const focused = U.gp.active && U.btns.length === m.focus;
        const b: HudRect = { id, fn, kind, x: bx, y: by, w: bw2, h: bh2 };
        U.btns.push(b);
        if (ov) hot = b;
        const down = U.press === id;
        const lit = ov || focused || on || down;
        plate(bx, by + (down ? s : 0), bw2, bh2, {
          bg: lit ? bgHot : smooth ? 'rgba(18,22,34,0.82)' : 'rgba(16,18,27,0.96)',
          bd: lit ? COLR.bdHi : (enabled ? COLR.bd : '#3a342c'),
          hi: lit ? 'rgba(232,176,74,0.18)' : null,
        });
        return { lit, dy: down ? s : 0 };
      };
      const place = (wP: number, hP: number): [number, number] => {
        const below = p.y - hP - 7 * s < y0 + topH + 2 * s && p.y + 26 * s + hP < Hb - edge;
        return [
          clamp(Math.round(p.x - wP / 2), edge + iL, Wr - wP - edge),
          below ? Math.round(p.y + 26 * s) : clamp(Math.round(p.y - hP - 7 * s), Math.min(y0 + topH + g3, Hb - hP - edge), Hb - hP - edge),
        ];
      };
      c.globalAlpha = a;
      if (!m.tower) {
        const bwid = (smooth ? 34 : 31) * s;
        const bh = (smooth ? 38 : 35) * s;
        const gapb = (smooth ? 5 : 3) * s;
        const rowW = 4 * bwid + 3 * gapb;
        let lit: TowerKind | null = null;
        const fk: TowerKind | null = U.gp.active ? TOWER_KINDS[m.focus % 4] : null;
        const lines = (k: TowerKind | null) =>
          k ? [T.towers[k].name, ...T.towers[k].desc] : T.hud.chooseTower(tch);
        let textW = tw(T.hud.tapAgainToBuild);
        for (const k of [null, ...TOWER_KINDS] as Array<TowerKind | null>) for (const l of lines(k)) textW = Math.max(textW, tw(l));
        const hdrGap = (smooth ? 5 : 3) * s;
        const descGap = (smooth ? 6 : 4) * s;
        const wP = Math.max(rowW, textW) + mp * 2;
        const hP = mp * 2 + LH + hdrGap + bh + descGap + LH * 3 + rowGap * 2 + (tch ? LH + rowGap : 0);
        const [px, py] = place(wP, hP);
        U.menuRect = { x: px, y: py, w: wP, h: hP };
        plate(px, py, wP, hP);
        text(T.hud.buildHere, px + mp, py + mp + iOff, COLR.amber);
        const bx0 = px + Math.round((wP - rowW) / 2);
        const by = py + mp + LH + hdrGap;
        TOWER_KINDS.forEach((kind, i) => {
          const d = TOWER[kind];
          const can = G.gold >= d.cost[0];
          const bx = bx0 + i * (bwid + gapb);
          const r = button(
            bx,
            by,
            bwid,
            bh,
            'b' + kind,
            can,
            () => {
              if (U.touch && m.sel !== kind) {
                m.sel = kind;
                sfx('uiHover', m.pad.x, m.pad.z, 0.8);
              } else doBuild(m.pad, kind);
            },
            kind,
            m.sel === kind
          );
          const [iw, ih] = PX.iconSize(d.icon);
          PX.icon(c, d.icon, bx + Math.round((bwid - iw * s) / 2), by + Math.round((bh - LH - 4 * s - ih * s) / 2) + r.dy, s, can ? 1 : 0.45);
          if (!tch) text('' + (i + 1), bx + (smooth ? 4 : 3) * s, by + (smooth ? 3 : 2) * s + r.dy, COLR.dim);
          const cw2 = 8 * s + 2 * s + tw('' + d.cost[0]);
          const cx0 = bx + Math.round((bwid - cw2) / 2);
          PX.icon(c, 'coin', cx0, by + bh - LH - (smooth ? 4 : 3) * s + r.dy, s, can ? 1 : 0.5);
          text('' + d.cost[0], cx0 + 10 * s, by + bh - LH - (smooth ? 4 : 3) * s + r.dy, can ? COLR.amber : COLR.red);
          if (r.lit) lit = kind;
        });
        const ty = by + bh + descGap;
        if (smooth) {
          c.fillStyle = 'rgba(255,240,210,0.09)';
          c.fillRect(px + mp, ty - Math.round(descGap * 0.55), wP - mp * 2, Math.max(1, Math.round(0.5 * dpr)));
        }
        const ls = lines(lit || fk);
        text(ls[0], px + mp, ty, lit || fk ? COLR.tx : COLR.dim);
        text(ls[1], px + mp, ty + LH + rowGap, COLR.dim);
        if (ls[2]) text(ls[2], px + mp, ty + (LH + rowGap) * 2, COLR.dim);
        if (tch && m.sel) {
          const can = G.gold >= TOWER[m.sel].cost[0];
          text(can ? T.hud.tapAgainToBuild : T.hud.notEnoughGold, px + mp, ty + (LH + rowGap) * 3, can ? COLR.amber : COLR.red);
        }
      } else {
        const t = m.tower;
        const d = t.def;
        const tl = T.towers[t.kind];
        const maxed = t.lvl >= 2;
        const upc = maxed ? 0 : d.cost[t.lvl + 1];
        const can = !maxed && G.gold >= upc && t.state === 'active';
        const refund = Math.round(t.spent * 0.6);
        const L1 = t.lvl + 1;
        const ul = maxed ? T.hud.maxLevel : T.hud.upgradeCost(upc);
        const sl = m.sellArm ? T.hud.confirmSell(refund) : T.hud.sellRefund(refund);
        const iw9 = 9 * s;
        const btnPad = (smooth ? 14 : 11) * s;
        const btnGap2 = (smooth ? 5 : 3) * s;
        const bw3 = Math.max(tw(ul), tw(sl), tw(T.hud.confirmSell(refund))) + iw9 + btnPad;
        const bh = (tch ? 24 : smooth ? 19 : 15) * s;
        const by0 = Math.round((bh - LH) / 2);
        const bi0 = Math.round((bh - iw9) / 2);
        const st = t.kind === 'guard' ? T.hud.guardStats(d.n![t.lvl], d.hp![t.lvl]) : T.hud.towerStats(d.range[t.lvl].toFixed(1), d.dmg[t.lvl]);
        const nx = maxed ? T.hud.killsCount(t.kills) : (t.kind === 'guard' ? T.hud.nextGuardStats(d.n![L1], d.hp![L1]) : T.hud.nextTowerStats(d.range[L1].toFixed(1), d.dmg[L1]));
        const actGap = (smooth ? 8 : 6) * s;
        const wP = Math.max(bw3 * 2 + btnGap2, tw(tl.name) + 26 * s, tw(st), tw(nx)) + mp * 2;
        const hP = mp * 2 + LH * 3 + rowGap * 2 + actGap + bh;
        const [px, py] = place(wP, hP);
        U.menuRect = { x: px, y: py, w: wP, h: hP };
        plate(px, py, wP, hP);
        text(tl.name, px + mp, py + mp + iOff, COLR.amber);
        for (let i = 0; i < 3; i++) PX.icon(c, i <= t.lvl ? 'star' : 'starEmpty', px + wP - mp - (3 - i) * 6 * s, py + mp + Math.round((LH - 5 * s) / 2), s);
        text(st, px + mp, py + mp + LH + rowGap, COLR.tx);
        text(nx, px + mp, py + mp + (LH + rowGap) * 2, maxed ? COLR.dim : COLR.ok);
        const by = py + mp + LH * 3 + rowGap * 2 + actGap;
        const bwf = Math.floor((wP - mp * 2 - btnGap2) / 2);
        let r = button(px + mp, by, bwf, bh, 'up', can, () => doUpgrade(t), undefined, false);
        PX.icon(c, 'upgrade', px + mp + (smooth ? 6 : 4) * s, by + (smooth ? bi0 : by0) + r.dy, s, can ? 1 : 0.4);
        text(ul, px + mp + (smooth ? 6 : 4) * s + iw9 + icGap, by + by0 + r.dy, can ? COLR.tx : (maxed ? COLR.dim : COLR.red));
        r = button(
          px + mp + bwf + btnGap2,
          by,
          bwf,
          bh,
          'sell',
          true,
          () => {
            if (!m.sellArm) {
              m.sellArm = true;
              sfx('uiHover', t.x, t.z, 0.8);
            } else {
              buzz(16);
              doSell(t);
            }
          },
          undefined,
          m.sellArm
        );
        PX.icon(c, 'sell', px + mp + bwf + btnGap2 + (smooth ? 6 : 4) * s, by + (smooth ? bi0 : by0) + r.dy, s);
        text(sl, px + mp + bwf + btnGap2 + (smooth ? 6 : 4) * s + iw9 + icGap, by + by0 + r.dy, m.sellArm ? COLR.ember : COLR.tx);
      }
      c.globalAlpha = 1;
    }
    U.rankRect = null;
    if (U.rankOpen) {
      if (smooth) {
        c.fillStyle = 'rgba(5,7,12,0.45)';
        c.fillRect(0, 0, W, H);
      }
      const mp = (smooth ? 10 : 6) * s;
      const items = (U.rankData?.items || []).slice(0, 8);
      const rowsN = Math.max(1, items.length);
      const rowH = LH + (smooth ? 7 : 3) * s;
      const btnH = (tch ? 24 : smooth ? 19 : 14) * s;
      const btnGap = (smooth ? 5 : 3) * s;
      const hdrGap = (smooth ? 7 : 5) * s;
      const footGap = (smooth ? 8 : 6) * s;
      const bLabels = [T.hud.rankRefresh, T.hud.rankShare, T.hud.rankClose];
      let btnMinW = 0;
      for (const bl of bLabels) btnMinW = Math.max(btnMinW, tw(bl) + (smooth ? 14 : 10) * s);
      const minRowW = btnMinW * 3 + btnGap * 2;
      const titleW = tw(T.hud.rankTitle) + (U.rankData?.isMock ? tw(T.hud.rankMockTag) + 14 * s : 0);
      const myInfo = U.rankData?.myRank
        ? T.hud.rankMine(U.rankData.myRank.rank, Math.max(U.rankData.myRank.score, G.best))
        : T.hud.rankUnranked(G.best);
      let wR = Math.max(minRowW, titleW, tw(myInfo), tw(T.hud.rankRateLimited), (smooth ? 172 : 150) * s) + mp * 2;
      wR = Math.min(wR, Wr - iL - edge * 2);
      const hasMsg = !!U.rankMsg;
      const hR = mp * 2 + LH + hdrGap + rowsN * rowH + footGap + LH + (hasMsg ? LH + 5 * s : 0) + footGap + btnH;
      const rx = Math.round(W / 2 - wR / 2);
      const ry = clamp(Math.round(H / 2 - hR / 2), y0 + topH + g3, Hb - hR - zb - edge * 2);
      U.rankRect = { x: rx, y: ry, w: wR, h: hR };
      plate(rx, ry, wR, hR, { bd: COLR.bdHi, bg: smooth ? 'rgba(12,15,24,0.92)' : 'rgba(12,14,22,0.96)' });
      text(T.hud.rankTitle, rx + mp, ry + mp + iOff, COLR.amber);
      if (U.rankData?.isMock) text(T.hud.rankMockTag, rx + wR - mp, ry + mp + iOff, COLR.dim, { align: 'r' });
      const listY = ry + mp + LH + hdrGap;
      if (U.rankLoading && !items.length) {
        text(T.hud.rankLoading, rx + wR / 2, listY + Math.round((rowH - LH) / 2), COLR.dim, { align: 'c' });
      } else if (!items.length) {
        text(T.hud.rankEmpty, rx + wR / 2, listY + Math.round((rowH - LH) / 2), COLR.dim, { align: 'c' });
      } else {
        items.forEach((it, idx) => {
          const yRow = listY + idx * rowH;
          const rty = smooth ? yRow + Math.round((rowH - LH) / 2) : yRow;
          const isMe = !!(it.isMe || (toyBridge.user && it.nickname === toyBridge.user.nickname));
          if (idx % 2 === 0) {
            c.fillStyle = smooth ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.03)';
            if (smooth) {
              c.save();
              c.beginPath();
              c.roundRect(rx + mp, yRow, wR - mp * 2, rowH - 2 * s, 2 * s);
              c.fill();
              c.restore();
            } else {
              c.fillRect(rx + mp, yRow - s, wR - mp * 2, rowH - s);
            }
          }
          text(`#${it.rank}`, rx + mp + (smooth ? 4 : 2) * s, rty, idx === 0 ? COLR.amber : isMe ? COLR.ok : COLR.dim);
          const nickMax = wR - mp * 2 - tw('#00  ') - tw(T.hud.rankWave(999)) - 12 * s;
          let nick = it.nickname || '---';
          while (nick.length > 1 && tw(nick) > nickMax) nick = nick.slice(0, -1);
          text(nick, rx + mp + tw('#00 ') + (smooth ? 4 : 2) * s, rty, isMe ? COLR.ok : COLR.tx);
          text(T.hud.rankWave(it.score), rx + wR - mp - (smooth ? 4 : 2) * s, rty, COLR.amber, { align: 'r' });
        });
      }
      const myY = listY + rowsN * rowH + Math.round(footGap * 0.7);
      c.fillStyle = 'rgba(232,176,74,0.22)';
      c.fillRect(rx + mp, myY - Math.round(footGap * 0.45), wR - mp * 2, Math.max(1, Math.round(0.5 * dpr)));
      text(myInfo, rx + mp, myY, COLR.tx);
      if (U.rankMsg) {
        text(U.rankMsg, rx + mp, myY + LH + 4 * s, U.rankData?.rateLimited ? COLR.red : COLR.ok);
      }
      const bY = ry + hR - mp - btnH;
      const bW = Math.floor((wR - mp * 2 - btnGap * 2) / 3);
      const bBy0 = Math.round((btnH - LH) / 2);
      const addModalBtn = (idx: number, id: string, lbl: string, fn: () => void, hi = false) => {
        const bx = rx + mp + idx * (bW + btnGap);
        const ov = over(bx, bY, bW, btnH);
        const b: HudRect = { id, fn, x: bx, y: bY, w: bW, h: btnH, hud: true };
        U.btns.push(b);
        if (ov) hot = b;
        const down = U.press === id;
        const lit = ov || down || hi;
        plate(bx, bY + (down ? s : 0), bW, btnH, {
          bg: lit ? bgHot : smooth ? 'rgba(20,24,36,0.85)' : 'rgba(16,18,27,0.96)',
          bd: lit ? COLR.bdHi : COLR.bd,
        });
        text(lbl, bx + bW / 2, bY + bBy0 + (down ? s : 0), lit ? COLR.amber : COLR.tx, { align: 'c' });
      };
      addModalBtn(0, 'rkRefresh', T.hud.rankRefresh, () => refreshRank(true));
      addModalBtn(1, 'rkShare', T.hud.rankShare, shareBattle, true);
      addModalBtn(2, 'rkClose', T.hud.rankClose, () => { U.rankOpen = false; });
    }
    if (hot !== U.hotBtn && hot) sfx('uiHover', CAM.x, CAM.z, 0.5);
    U.hotBtn = hot;
    if (U.armed && mouse && G.phase === 'play') {
      const l = T.hud.armedHint(T.towers[U.armed].name);
      const w = tw(l) + padX * 2;
      const xx = clamp(U.mx + 10 * s, edge, W - w - edge);
      const yy = clamp(U.my + 10 * s, edge, H - hB - edge);
      plate(xx, yy, w, hB, { bd: COLR.bdHi });
      text(l, xx + padX, yy + Math.round((hB - LH) / 2) + vOff, COLR.tx);
    }
    if (U.titleT < 7 && !U.menu) {
      const a = sat(Math.min((U.titleT - 0.4) * 1.5, (6.6 - U.titleT) * 1.2));
      if (a > 0) {
        const sc = s * 2;
        const t1 = T.meta.title.split(' · ')[0];
        const bioName = T.biomes[G.B.bio.key];
        const full = T.hud.introSubtitle(bioName);
        const ipX = smooth ? Math.round(padX * 2.4) : pad * 2;
        const ipY = smooth ? Math.round(padY * 1.4) : pad;
        const t2 = tw(full) + ipX * 2 > Wr - iL - edge * 2 ? T.hud.introFallbackLines(bioName) : [full];
        if (G.best > 5) t2.push(T.hud.bestRun(G.best));
        let w = PX.measure(t1) * sc;
        for (const l of t2) w = Math.max(w, tw(l));
        w += ipX * 2;
        const subGap = smooth ? rowGap * 2 : s;
        const h = PX.LINE * sc + subGap + LH * t2.length + rowGap * Math.max(0, t2.length - 1) + ipY * 2;
        const yy = Hb - h - 14 * s - zb;
        c.globalAlpha = a;
        plate(Math.round(W / 2 - w / 2), yy, w, h);
        PX.text(c, t1, W / 2, yy + ipY, sc, '#ffd9a8', { align: 'c' });
        t2.forEach((l, k) => text(l, W / 2, yy + ipY + PX.LINE * sc + subGap + k * (LH + (smooth ? rowGap : 0)), k === 0 && t2.length > 1 ? COLR.tx : COLR.dim, { align: 'c' }));
        c.globalAlpha = 1;
      }
    }
    if (HASH.fps) text(R.fpsText || '', 6 * s + iL, Hb - 30 * s, COLR.ok, { outline: COLR.dark });
  }

  U.init = initUI;
  U.update = update;
  U.draw = draw;
  return U;
})();
