import * as THREE from 'three';
import type { Monster, Pad, SpellId, TowerBranch, TowerEntity, TowerKind } from '@/core/types';
import { G } from '@/core/state';
import { CAM, camPan, camReset, camZoomAt, camZoomBy, camZoomMin, camZoomNow, camZoomTo } from '@/core/camera';
import {
  type QualityPreset,
  SETTINGS,
  type ShakeLevel,
  resetAllSettings,
  updateSetting,
} from '@/core/settings';
import { HASH, TAU, clamp, rnd, rr, sat } from '@/core/util';
import { AU } from '@/audio/synth';
import { sfx } from '@/audio/sfx';
import { R, renderFrame, resizeRenderer } from '@/render/post';
import { type LeaderboardState, toyBridge } from '@/platform/toyBridge';
import { fxTimed } from '@/render/fx';
import {
  CAMPAIGN_STAGES,
  UPGRADE_CATEGORIES,
  UPGRADE_COSTS,
  availableStars,
  buyUpgrade,
  canBuyUpgrade,
  resetUpgrades,
  saveCampaignProgress,
} from '@/gameplay/campaign';
import { commandHero } from '@/gameplay/hero';
import { MON } from '@/gameplay/monsters';
import { SPELL_DEF, canCastSpell, castMeteor, castReinforce } from '@/gameplay/spells';
import { BRANCH_DEF, TOWER, TOWER_BRANCHES, TOWER_KINDS, towerCost } from '@/gameplay/towers';
import { buildTower, callWaveEarly, sellTower, specializeTower, startStage, summarizeWave, upgradeTower, waveNumber } from '@/gameplay/game';
import { type BannerPayload, type LocaleCode, T } from '@/i18n';
import { UIX, type UiTextOpts } from './uiAssets';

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
  spellMesh: RingMesh;
  castSpell: SpellId | null;
  rallyTower: TowerEntity | null;
  heroMove: boolean;
  stagesOpen: boolean;
  upgradesOpen: boolean;
  settingsOpen: boolean;
  modalRect: HudRect | null;
  waveFlagRect: HudRect | null;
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
    spellMesh: null as unknown as RingMesh,
    castSpell: null as SpellId | null,
    rallyTower: null as TowerEntity | null,
    heroMove: false,
    stagesOpen: false,
    upgradesOpen: false,
    settingsOpen: false,
    modalRect: null as HudRect | null,
    waveFlagRect: null as HudRect | null,
    soundRect: null as HudRect | null,
    cmdRect: null as HudRect | null,
    manual: true,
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
      U.castSpell = null;
      U.rallyTower = null;
      U.heroMove = false;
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
    U.castSpell = null;
    U.rallyTower = null;
    U.heroMove = false;
    U.stagesOpen = false;
    U.upgradesOpen = false;
    U.settingsOpen = false;
    G.selectedMonster = null;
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
  }

  function text(str: string, x: number, y: number, col?: string, o?: UiTextOpts) {
    return UIX.text(U.ctx, str, x, y, U.s, col || COLR.tx, o);
  }
  const tw = (str: string) => UIX.measure(str) * U.s;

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
    const cv = document.getElementById('hud') as HTMLCanvasElement;
    U.ctx = cv.getContext('2d')!;
    U.ctx.imageSmoothingEnabled = true;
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
    U.spellMesh = mk(64, new THREE.Color(2.4, 0.9, 0.35));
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
      } else if (k === 'q' || k === 'Q') {
        toggleSpellAim('meteor');
        e.preventDefault();
      } else if (k === 'e' || k === 'E') {
        toggleSpellAim('reinforce');
        e.preventDefault();
      } else if (k === 'r' || k === 'R') {
        const t = (U.menu && U.menu.tower) || (U.hover && U.hover.tower);
        if (t && t.kind === 'guard') {
          startRallyAim(t);
          e.preventDefault();
        }
      } else if (k === 'h' || k === 'H') {
        toggleHeroMove();
        e.preventDefault();
      } else if (k === 'g' || k === 'G') {
        toggleStages();
        e.preventDefault();
      } else if (k === 'k' || k === 'K') {
        toggleUpgrades();
        e.preventDefault();
      } else if (k === 'o' || k === 'O') {
        toggleSettings();
        e.preventDefault();
      } else if (k === ' ' || k === 'Enter') {
        callWave();
        e.preventDefault();
      } else if (k === 'Escape') {
        if (U.rankOpen) U.rankOpen = false;
        else if (U.settingsOpen) U.settingsOpen = false;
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
        const nextMuted = !AU.muted;
        setMute(nextMuted);
        updateSetting({ muted: nextMuted });
      } else if (k === 'l' || k === 'L') {
        toggleRank();
      } else if (k === '+' || k === '=') {
        camZoomBy(1.4);
      } else if (k === '-' || k === '_') {
        camZoomBy(1 / 1.4);
      } else if ((k === 'c' || k === 'C') && HASH.ai) {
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
    if (AU.ready && U.sndArmed) {
      const nextMuted = !AU.muted;
      setMute(nextMuted);
      updateSetting({ muted: nextMuted });
    }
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
    return inRect(U.menuRect, x, y, 0) || inRect(U.rankRect, x, y, 0) || inRect(U.modalRect, x, y, 0);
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

  function doSpecialize(t: TowerEntity, branch: TowerBranch) {
    if (specializeTower(t, branch, true)) {
      sfx('buildDone', t.x, t.z, 0.9, 1);
      buzz(14);
      U.menu = null;
      return true;
    }
    deny();
    return false;
  }

  function toggleHeroMove() {
    touchInput();
    if (!G.hero || G.hero.dead || G.phase !== 'play') {
      deny();
      return;
    }
    U.heroMove = !U.heroMove;
    U.castSpell = null;
    U.rallyTower = null;
    U.armed = null;
    U.menu = null;
    sfx('uiHover', CAM.x, CAM.z, 0.75);
  }

  function toggleStages() {
    touchInput();
    U.stagesOpen = !U.stagesOpen;
    if (U.stagesOpen) {
      U.upgradesOpen = false;
      U.settingsOpen = false;
      U.rankOpen = false;
      U.menu = null;
    }
    sfx('uiClick', CAM.x, CAM.z, 0.6);
  }

  function toggleUpgrades() {
    touchInput();
    U.upgradesOpen = !U.upgradesOpen;
    if (U.upgradesOpen) {
      U.stagesOpen = false;
      U.settingsOpen = false;
      U.rankOpen = false;
      U.menu = null;
    }
    sfx('uiClick', CAM.x, CAM.z, 0.6);
  }

  function toggleSettings() {
    touchInput();
    U.settingsOpen = !U.settingsOpen;
    if (U.settingsOpen) {
      U.stagesOpen = false;
      U.upgradesOpen = false;
      U.rankOpen = false;
      U.menu = null;
    }
    sfx('uiClick', CAM.x, CAM.z, 0.6);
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

  function toggleSpellAim(id: SpellId) {
    touchInput();
    if (U.castSpell === id) {
      U.castSpell = null;
      return;
    }
    if (!canCastSpell(id)) {
      deny();
      return;
    }
    U.castSpell = id;
    U.rallyTower = null;
    U.armed = null;
    U.menu = null;
    sfx('uiHover', CAM.x, CAM.z, 0.75);
  }

  function startRallyAim(t: TowerEntity) {
    touchInput();
    U.rallyTower = t;
    U.castSpell = null;
    U.armed = null;
    U.menu = null;
    sfx('uiHover', t.x, t.z, 0.8);
  }

  function pickWorldGround(mx: number, my: number): { x: number; y: number; z: number } | null {
    if (!G.B || G.phase !== 'play') return null;
    const cam = R.cam;
    _o.set(mx / R.dw * 2 - 1, 1 - my / R.dh * 2, -1).unproject(cam);
    cam.getWorldDirection(_d);
    if (Math.abs(_d.y) < 1e-4) return null;
    const t0 = (1.0 - _o.y) / _d.y;
    let lo = t0 - 12;
    let hi = t0 + 16;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      const gx = _o.x + _d.x * mid;
      const gz = _o.z + _d.z * mid;
      const gy = _o.y + _d.y * mid;
      if (gy > G.B.heightAt(gx, gz)) lo = mid;
      else hi = mid;
    }
    const t = (lo + hi) * 0.5;
    const x = _o.x + _d.x * t;
    const z = _o.z + _d.z * t;
    return { x, y: G.B.heightAt(x, z), z };
  }

  function pickMonster(mx: number, my: number): Monster | null {
    if (!G.B || G.phase !== 'play') return null;
    let best: Monster | null = null;
    let bd = 1e9;
    const hitFloor = (U.touch ? 36 : 24) * (R.dpr || 1);
    for (const m of G.mons) {
      if (m.dead || m.dying > 0 || (!m.vis && !m.fly)) continue;
      const p = proj(m.x, m.y + m.hitH * 0.65, m.z);
      const d = Math.hypot(p.x - mx, p.y - my);
      const r = Math.max(hitFloor, m.rad * 40 * (R.dpr || 1));
      if (d <= r && d < bd) {
        bd = d;
        best = m;
      }
    }
    return best;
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
    if (inRect(U.menuRect, x, y, 0) || inRect(U.rankRect, x, y, 0) || inRect(U.modalRect, x, y, 0)) return;
    if (U.rankOpen || U.stagesOpen || U.upgradesOpen || U.settingsOpen) {
      U.rankOpen = false;
      U.stagesOpen = false;
      U.upgradesOpen = false;
      U.settingsOpen = false;
      return;
    }
    if (U.heroMove) {
      const pt = pickWorldGround(x, y);
      if (pt) commandHero(pt.x, pt.z);
      U.heroMove = false;
      touchInput();
      return;
    }
    if (U.castSpell) {
      const pt = pickWorldGround(x, y);
      if (pt) {
        const ok = U.castSpell === 'meteor' ? castMeteor(pt.x, pt.z) : castReinforce(pt.x, pt.z);
        if (!ok) deny();
      }
      U.castSpell = null;
      touchInput();
      return;
    }
    if (U.rallyTower) {
      const pt = pickWorldGround(x, y);
      if (pt && U.rallyTower.alive) {
        U.rallyTower.setRally?.(pt.x, pt.z);
      }
      U.rallyTower = null;
      touchInput();
      return;
    }
    const h = pickPad(x, y);
    if (h) {
      touchInput();
      U.lastTap.t = -9;
      G.selectedMonster = null;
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
    const mon = pickMonster(x, y);
    if (mon) {
      touchInput();
      U.menu = null;
      U.armed = null;
      G.selectedMonster = G.selectedMonster === mon ? null : mon;
      sfx('uiHover', mon.x, mon.z, 0.75);
      return;
    }
    if (U.menu || U.armed || G.selectedMonster) {
      U.menu = null;
      U.armed = null;
      G.selectedMonster = null;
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
      const iw = (n: string) => UIX.iconSize(n)[0];
      const m3 = UIX.measure('000');
      let sc = Math.max(2, Math.round(clamp(Math.min(R.cssH / 430, R.cssW / 225), 1.6, 4) * dpr));
      let st = 4;
      for (const [ic, v] of [['flame', G.lives], ['coin', Math.floor(U.goldShown)], ['skull', G.slain]] as Array<[string, number]>) {
        st += iw(ic) + 8 + Math.max(UIX.measure('' + v), m3);
      }
      const cm = HASH.ai
        ? Math.max(iw('helm') + 3 + UIX.measure(T.hud.aiCommander), UIX.measure(T.hud.cmdSubAi(U.touch))) + 12
        : iw('settings') + UIX.measure(T.settings.btnShort) + 18;
      const minS = Math.max(2, Math.ceil(1.3 * dpr));
      while (sc > minS && (st + cm + 47) * sc + R.safe[0] + R.safe[2] > R.dw) sc--;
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
      U.castSpell = null;
      U.rallyTower = null;
      U.heroMove = false;
    } else U.hover = U.inside && !U.touch && !U.hotBtn && !U.panning && !U.castSpell && !U.rallyTower && !U.heroMove ? pickPad(U.mx, U.my) : null;
    if (U.rallyTower && (!U.rallyTower.alive || G.phase !== 'play')) U.rallyTower = null;
    if (U.heroMove && (!G.hero || G.hero.dead || G.phase !== 'play')) U.heroMove = false;
    if (U.goldShown > G.gold) U.goldShown = G.gold;
    if (!U.coins.length && U.goldShown < G.gold) U.goldShown = Math.min(G.gold, U.goldShown + Math.max(1, (G.gold - U.goldShown) * 6 * dt));
    const tgt = U.menu ? U.menu : (U.rallyTower ? { pad: U.rallyTower.pad, tower: U.rallyTower } : (U.gp.active && U.gp.sel >= 0 && G.phase === 'play' ? { pad: G.B.pads[U.gp.sel], tower: G.B.pads[U.gp.sel].tower } : U.hover));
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
    if ((U.castSpell || U.rallyTower || U.heroMove) && G.B && G.phase === 'play' && U.inside && !U.touch) {
      const pt = pickWorldGround(U.mx, U.my);
      if (pt) {
        const rad = U.castSpell ? SPELL_DEF[U.castSpell].r : U.heroMove ? 1.25 : 1.0;
        setRing(U.spellMesh, pt.x, pt.z, rad, 0.09);
        if (U.castSpell === 'meteor') U.spellMesh.material.color.setRGB(2.4, 0.9, 0.35);
        else if (U.heroMove) U.spellMesh.material.color.setRGB(2.4, 1.85, 0.5);
        else U.spellMesh.material.color.setRGB(0.45, 1.45, 2.4);
        U.spellMesh.material.opacity = 0.48 + 0.16 * Math.sin(G.t * 7);
      } else U.spellMesh.visible = false;
    } else {
      U.spellMesh.visible = false;
    }
    R.canvas.style.cursor = U.panning ? 'grabbing' : (U.castSpell || U.rallyTower || U.heroMove) ? 'crosshair' : (U.hotBtn || U.hover || U.hudHot) ? 'pointer' : 'default';
  }

  function draw() {
    const c = U.ctx;
    const s = U.s;
    const W = R.dw;
    const H = R.dh;
    const dpr = R.dpr || 1;
    const edge = 9 * s;
    const padX = 8 * s;
    const padY = 6 * s;
    const g3 = 5 * s;
    const rowGap = 3 * s;
    const icGap = 3.5 * s;
    const statGap = 10 * s;
    const bgHot = 'rgba(28,33,48,0.88)';
    const LH = UIX.LINE * s;
    c.clearRect(0, 0, W, H);
    U.btns.length = 0;
    let hot: HudRect | null = null;
    const barUnit = Math.max(1.4, Math.min(s * 0.95, R.dw / 560));
    c.save();
    for (const b of G.hbars) {
      const p = proj(b.x, b.y, b.z);
      const w = (b.boss ? 38 : b.hero ? 18 : b.man ? 10 : 11.5) * barUnit;
      const h = (b.boss ? 2.8 : b.hero ? 2.2 : 1.7) * barUnit;
      const x = Math.round(p.x - w / 2);
      const y = Math.round(p.y);
      if (x < -w || x > W || y < 0 || y > H) continue;
      const rad = h * 0.5;
      c.globalAlpha = !b.hero && b.f >= 0.999 ? 0.5 : 0.96;
      c.fillStyle = 'rgba(8,10,16,0.85)';
      c.beginPath();
      c.roundRect(x - 1, y - 1, w + 2, h + 2, rad + 1);
      c.fill();
      const fw = Math.max(h, w * sat(b.f));
      c.fillStyle = b.hero ? '#ffd25c' : b.man ? '#66b2ff' : (b.f > 0.5 ? '#80dc62' : b.f > 0.25 ? '#f2a438' : '#ea4e3a');
      c.beginPath();
      c.roundRect(x, y, fw, h, rad);
      c.fill();
      c.globalAlpha = 1;
      if (b.hero && G.hero) {
        text(T.hero.levelLabel(G.hero.lvl), p.x, y - LH - barUnit, '#ffe280', { align: 'c', outline: COLR.dark, weight: 600 });
      }
      let px = x + w + Math.round(2 * barUnit);
      const py = y + h * 0.5;
      const pr = Math.max(2, Math.round(barUnit * 1.15));
      if (b.physArmor && b.physArmor >= 0.15) {
        c.fillStyle = '#0b0d14';
        c.beginPath();
        c.roundRect(px - 1, py - pr - 1, pr * 2 + 2, pr * 2 + 2, 2);
        c.fill();
        c.fillStyle = b.physArmor >= 0.45 ? '#dce3ee' : '#9ca7b8';
        c.beginPath();
        c.roundRect(px, py - pr, pr * 2, pr * 2, 1.5);
        c.fill();
        px += pr * 2 + Math.round(1.6 * barUnit);
      }
      if (b.magicRes && b.magicRes >= 0.15) {
        c.fillStyle = '#0b0d14';
        c.beginPath();
        c.moveTo(px + pr, py - pr - 1.5);
        c.lineTo(px + pr * 2 + 1.5, py);
        c.lineTo(px + pr, py + pr + 1.5);
        c.lineTo(px - 1.5, py);
        c.closePath();
        c.fill();
        c.fillStyle = b.magicRes >= 0.45 ? '#7ce2ff' : '#4fa8d8';
        c.beginPath();
        c.moveTo(px + pr, py - pr);
        c.lineTo(px + pr * 2, py);
        c.lineTo(px + pr, py + pr);
        c.lineTo(px, py);
        c.closePath();
        c.fill();
      }
      if (b.boss && b.monsterType) text(T.monsters[b.monsterType]?.name || b.monsterType, p.x, y - LH - 2 * barUnit, COLR.tx, { align: 'c', outline: COLR.dark, weight: 600 });
    }
    for (const fl of G.floats) {
      const p = proj(fl.x, fl.y, fl.z);
      if (p.x < -60 || p.x > W + 60 || p.y < -40 || p.y > H + 40) continue;
      const u = sat(fl.t / fl.dur);
      c.globalAlpha = sat(1 - u * u);
      const fs = Math.max(2, Math.round(s * 0.88 * (fl.scale || 1)));
      UIX.text(c, fl.text, p.x, p.y, fs, fl.color, { align: 'c', outline: COLR.dark, weight: 700 });
    }
    c.globalAlpha = 1;
    c.restore();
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
    for (const st of stats) wS += UIX.iconSize(st[0])[0] * s + icGap + Math.max(tw(st[1]), tw('000')) + statGap;
    wS += padX - statGap;
    const hS = Math.max(10 * s, LH) + padY * 2;
    const x0 = edge + iL;
    const y0 = edge + iT + U.insetTop;
    plate(x0, y0, wS, hS, U.hurt > 0 ? { bd: COLR.red } : {});
    let x = x0 + padX;
    const goldPos = { x: 0, y: 0 };
    stats.forEach((st, idx) => {
      const [iw, ih] = UIX.iconSize(st[0]);
      const iy = y0 + Math.round((hS - ih * s) / 2);
      UIX.icon(c, st[0], x, iy, s, st[0] === 'flame' ? 0.55 + 0.45 * (G.lives / G.maxLives) : 1);
      if (st[0] === 'coin') {
        goldPos.x = x + iw * s / 2;
        goldPos.y = iy + ih * s / 2;
      }
      x += iw * s + icGap;
      text(st[1], x, y0 + Math.round((hS - LH) / 2), st[2]);
      x += Math.max(tw(st[1]), tw('000')) + statGap;
      if (idx < stats.length - 1) {
        c.fillStyle = 'rgba(255,240,210,0.12)';
        c.fillRect(Math.round(x - statGap / 2), y0 + padY, Math.max(1, Math.round(0.5 * dpr)), hS - padY * 2);
      }
    });
    const wn = T.hud.waveLabel(Math.max(1, waveNumber()), G.mode === 'campaign' ? G.stageWaves : undefined);
    const callable = G.phase === 'play' && !G.spawning && !G.bossWave && G.nextIn > 0.4;
    let sub: string;
    let frac = -1;
    if (G.phase === 'play') {
      if (!G.spawning && !G.bossWave && G.nextIn > 0) {
        sub = callable && (tch || over(U.waveRect ? U.waveRect.x : -1, U.waveRect ? U.waveRect.y : -1, U.waveRect ? U.waveRect.w : 0, U.waveRect ? U.waveRect.h : 0))
          ? T.hud.callNow(Math.round(G.nextIn * 3.5), tch)
          : T.hud.nextWaveIn(Math.ceil(G.nextIn));
        frac = 1 - G.nextIn / 12;
      } else {
        const n = G.mons.length + G.queue.length;
        sub = T.hud.onTheRoad(n);
      }
    } else sub = G.phase === 'defeat' ? T.hud.phaseDefeat : G.phase === 'clear' ? T.hud.phaseClear : T.hud.phaseTransition;
    const bw = UIX.iconSize('banner')[0] * s;
    const wW = Math.max(bw + icGap + tw(wn), tw(sub), tw(T.hud.nextWaveIn(0)), tw(T.hud.callNow(10, true))) + padX * 2 + 6 * s;
    const hW = padY * 2 + LH * 2 + rowGap + 4 * s;
    const showAi = !!HASH.ai;
    const you = U.playerActive();
    const ct = you ? T.hud.youCommand : T.hud.aiCommander;
    const cs = you ? T.hud.cmdSubYou(tch) : T.hud.cmdSubAi(tch);
    const ic = you ? 'hand' : 'helm';
    const icw = UIX.iconSize(ic)[0] * s;
    const cW = showAi ? Math.max(icw + icGap + tw(ct), tw(cs)) + padX * 2 + 2 * s : 0;
    const [setIw, setIh] = UIX.iconSize('settings');
    const setW = tch ? hS : setIw * s + icGap + tw(T.settings.btnShort) + padX * 2;
    const xc = Wr - (showAi ? cW : setW) - edge;
    const xw = Math.round(W / 2 - wW / 2);
    let yc = y0;
    let yw = y0;
    if (xc < x0 + wS + g3) yc = y0 + hS + g3;
    if (xw < x0 + wS + g3 || (yc === y0 && xw + wW > xc - g3) || yc !== y0) yw = Math.max(y0 + hS, yc + (yc === y0 || xw + wW > xc - g3 ? (showAi ? hW : hS) : 0)) + g3;
    const topH = Math.max(y0 + hS, showAi ? yc + hW : yc + hS, yw + hW) - y0;
    R.hudTop = y0 + topH;
    U.hud.length = 0;
    U.hudHot = false;
    const hB = LH + padY * 2;
    const zb = tch ? Math.max(22 * s, Math.round(42 * dpr)) : hB;
    const yB = Hb - zb - edge;
    {
      const avail = availableStars(G.stageStars, G.upgrades);
      const stLbl = T.hud.stagesShort;
      const upLbl = T.hud.upgradesShort(avail);
      const stW = tw(stLbl) + padX * 2;
      const upW = UIX.iconSize('star')[0] * s + icGap + tw(upLbl) + padX * 2;
      const pillY = y0 + hS + g3;
      const pillH = Math.max(hB, LH + padY * 1.6);
      const hotSt = over(x0, pillY, stW, pillH);
      const hotUp = over(x0 + stW + g3, pillY, upW, pillH);
      U.hud.push({ id: 'stagesBtn', x: x0, y: pillY, w: stW, h: pillH, hot: hotSt, fn: toggleStages, hud: true });
      U.hud.push({ id: 'upgradesBtn', x: x0 + stW + g3, y: pillY, w: upW, h: pillH, hot: hotUp, fn: toggleUpgrades, hud: true });
      if (hotSt || hotUp) U.hudHot = true;
      plate(x0, pillY, stW, pillH, hotSt || U.stagesOpen ? { bd: COLR.bdHi, bg: bgHot } : {});
      text(stLbl, x0 + padX, pillY + Math.round((pillH - LH) / 2), U.stagesOpen ? COLR.amber : COLR.tx);
      const ux = x0 + stW + g3;
      plate(ux, pillY, upW, pillH, hotUp || U.upgradesOpen ? { bd: COLR.bdHi, bg: bgHot } : avail > 0 ? { bd: COLR.amber } : {});
      const [siw, sih] = UIX.iconSize('star');
      UIX.icon(c, 'star', ux + padX, pillY + Math.round((pillH - sih * s) / 2), s, avail > 0 ? 1 : 0.65);
      text(upLbl, ux + padX + siw * s + icGap, pillY + Math.round((pillH - LH) / 2), avail > 0 ? COLR.amber : COLR.tx);
      R.hudTop = Math.max(R.hudTop, pillY + pillH);
    }
    const hotW = callable && over(xw, yw, wW, hW);
    U.waveRect = callable ? { id: 'wave', x: xw, y: yw, w: wW, h: hW, hot: hotW, fn: callWave, hud: true } : null;
    if (callable && U.waveRect) U.hud.push(U.waveRect);
    if (hotW) U.hudHot = true;
    plate(xw, yw, wW, hW, hotW ? { bd: COLR.bdHi, bg: bgHot } : callable && tch ? { bd: '#8a6a3a' } : {});
    const tx0 = Math.round(W / 2 - (bw + icGap + tw(wn)) / 2);
    UIX.icon(c, 'banner', tx0, yw + padY, s);
    text(wn, tx0 + bw + icGap, yw + padY, COLR.amber);
    text(sub, W / 2, yw + padY + LH + rowGap, callable && (tch || hotW) ? COLR.tx : COLR.dim, { align: 'c' });
    if (frac >= 0) {
      const bxBar = xw + padX;
      const bwBar = wW - padX * 2;
      const byBar = yw + hW - Math.round(3.5 * s);
      const barH = Math.max(2, Math.round(1.2 * s));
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
    }
    if (callable && G.B) {
      const fp = proj(G.B.cave.x, G.B.cave.y + 2.35, G.B.cave.z);
      const fr = (tch ? 17 : 13.5) * s;
      const fcx = clamp(Math.round(fp.x), edge + iL + fr + 6 * s, Wr - edge - fr - 6 * s);
      const fcy = clamp(Math.round(fp.y), y0 + topH + g3 + fr + 4 * s, Hb - zb - edge - fr - 24 * s);
      const fx0 = Math.round(fcx - fr);
      const fy0 = Math.round(fcy - fr);
      const fw = Math.round(fr * 2);
      const hotF = over(fx0, fy0, fw, fw);
      const bonus = Math.round(G.nextIn * 3.5);
      U.waveFlagRect = { id: 'caveFlag', x: fx0, y: fy0, w: fw, h: fw, hot: hotF, fn: callWave, hud: true };
      U.hud.push(U.waveFlagRect);
      if (hotF) U.hudHot = true;
      const pulse = 0.65 + 0.35 * Math.sin(G.t * 5.2);
      c.save();
      c.fillStyle = hotF ? 'rgba(32,24,18,0.94)' : 'rgba(14,16,24,0.88)';
      c.beginPath();
      c.arc(fcx, fcy, fr, 0, TAU);
      c.fill();
      c.lineWidth = Math.max(2, Math.round(1.4 * s));
      c.strokeStyle = 'rgba(232,176,74,0.28)';
      c.beginPath();
      c.arc(fcx, fcy, fr - s, 0, TAU);
      c.stroke();
      const prog = sat(1 - G.nextIn / 12);
      c.strokeStyle = hotF ? '#ffd584' : `rgba(255,146,60,${(0.75 + 0.25 * pulse).toFixed(2)})`;
      c.beginPath();
      c.arc(fcx, fcy, fr - s, -Math.PI * 0.5, -Math.PI * 0.5 + prog * TAU);
      c.stroke();
      const [bwF, bhF] = UIX.iconSize('banner');
      UIX.icon(c, 'banner', Math.round(fcx - bwF * s * 0.5), Math.round(fcy - bhF * s * 0.5), s, 1);
      const tag = `+${bonus}`;
      const twTag = tw(tag) + 6 * s;
      const thTag = LH + 2 * s;
      plate(Math.round(fcx - twTag / 2), Math.round(fcy + fr - 2 * s), twTag, thTag, { bd: hotF ? COLR.bdHi : '#8a6a3a' });
      text(tag, fcx, Math.round(fcy + fr - s), COLR.amber, { align: 'c' });
      c.restore();
      if ((hotF || hotW) && G.nextQueue.length) {
        const items = summarizeWave(G.nextQueue).slice(0, 4);
        const rows = items.map(it => {
          const d = MON[it.type];
          const ml = T.monsters[it.type]?.name || it.type;
          const tags: string[] = [];
          if (d?.fly) tags.push(T.hud.flyTag);
          if (d?.physArmor >= 0.2) tags.push(T.hud.armorLabel(Math.round(d.physArmor * 100)));
          if (d?.magicRes >= 0.2) tags.push(T.hud.magicResLabel(Math.round(d.magicRes * 100)));
          return { left: `${ml} x${it.count}`, right: tags.join(' / ') || T.hud.armorNone };
        });
        const tipLine = T.hud.waveFlagTip(bonus);
        let pw = Math.max(tw(T.hud.waveIncoming), tw(tipLine));
        for (const row of rows) pw = Math.max(pw, tw(row.left) + (row.right ? tw(row.right) + 12 * s : 0));
        pw += padX * 2;
        const ph = padY * 2 + LH * (rows.length + 2) + rowGap * (rows.length + 1);
        const px = hotW
          ? clamp(Math.round(W / 2 - pw / 2), edge + iL, Wr - pw - edge)
          : clamp(Math.round(fcx - pw / 2), edge + iL, Wr - pw - edge);
        const py = hotW
          ? yw + hW + g3
          : clamp(Math.round(fcy + fr + thTag + 3 * s), y0 + topH + g3, Hb - zb - edge - ph);
        plate(px, py, pw, ph, { bd: COLR.bdHi });
        text(T.hud.waveIncoming, px + padX, py + padY, COLR.amber);
        rows.forEach((row, idx) => {
          const ry = py + padY + (idx + 1) * (LH + rowGap);
          text(row.left, px + padX, ry, COLR.tx);
          if (row.right) text(row.right, px + pw - padX, ry, COLR.dim, { align: 'r' });
        });
        text(tipLine, px + padX, py + padY + (rows.length + 1) * (LH + rowGap), COLR.ok);
      }
    } else {
      U.waveFlagRect = null;
    }
    if (showAi) {
      const hotC = over(xc, yc, cW, hW);
      U.cmdRect = { id: 'cmd', x: xc, y: yc, w: cW, h: hW, hot: hotC, fn: toggleCommand, hud: true };
      U.hud.push(U.cmdRect);
      if (hotC) U.hudHot = true;
      plate(xc, yc, cW, hW, hotC ? { bd: COLR.bdHi, bg: bgHot } : you ? { bd: COLR.bdHi } : {});
      const cmdTop = yc + Math.round((hW - (LH * 2 + rowGap)) / 2);
      UIX.icon(c, ic, xc + padX, cmdTop, s);
      text(ct, xc + padX + icw + icGap, cmdTop, you ? COLR.amber : COLR.tx);
      text(cs, xc + padX, cmdTop + LH + rowGap, COLR.dim);
    } else {
      U.cmdRect = null;
    }
    const setX = Wr - setW - edge;
    const setY = showAi ? yc + hW + g3 : yc;
    const setH = hS;
    const hotSet = over(setX, setY, setW, setH);
    U.hud.push({ id: 'settingsBtn', x: setX, y: setY, w: setW, h: setH, hot: hotSet, fn: toggleSettings, hud: true });
    if (hotSet) U.hudHot = true;
    plate(setX, setY, setW, setH, hotSet || U.settingsOpen ? { bd: COLR.bdHi, bg: bgHot } : {});
    if (tch) {
      UIX.icon(c, 'settings', setX + Math.round((setW - setIw * s) / 2), setY + Math.round((setH - setIh * s) / 2), s);
    } else {
      UIX.icon(c, 'settings', setX + padX, setY + Math.round((setH - setIh * s) / 2), s);
      text(T.settings.btnShort, setX + padX + setIw * s + icGap, setY + Math.round((setH - LH) / 2), U.settingsOpen ? COLR.amber : COLR.tx);
    }
    R.hudTop = Math.max(R.hudTop, setY + setH);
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
    };
    const label = (t: string, col: string) => (bx: number, by: number, _active?: boolean, bw2?: number) => {
      text(t, bx + (bw2 || zb) / 2, by + Math.round((zb - LH) / 2), col, { align: 'c' });
    };
    const bars = (bx: number, by: number) => {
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
    };
    const corners = (bx: number, by: number) => {
      const f = isFull();
      const q = zb * 0.26;
      const arm = zb * 0.16;
      c.save();
      c.strokeStyle = COLR.tx;
      c.lineWidth = Math.max(1.5, Math.round(s * 0.65));
      c.lineCap = 'round';
      for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx2 = bx + zb / 2 + ax * q;
        const cy2 = by + zb / 2 + ay * q;
        const dirX = f ? ax : -ax;
        const dirY = f ? ay : -ay;
        c.beginPath();
        c.moveTo(cx2, cy2);
        c.lineTo(cx2 + dirX * arm, cy2);
        c.moveTo(cx2, cy2);
        c.lineTo(cx2, cy2 + dirY * arm);
        c.stroke();
      }
      c.restore();
    };
    const play = G.phase === 'play' || G.phase === 'defeat';
    const nR = fullscreenOK() && tch ? 3 : 2;
    const rightW = nR * zb + (nR - 1) * g3;
    const speedW = Math.max(zb, tw('3x') + padX * 2);
    const rankW = Math.max(zb, tw(T.hud.rankShort) + padX * 2);
    let xl = edge + iL;
    sq('pause', xl, zb, togglePause, T.hud.pauseTip(G.paused), bars, G.paused);
    xl += zb + g3;
    sq('speed', xl, speedW, cycleSpeed, T.hud.speedTip, label(G.speed + 'x', G.speed > 1 ? COLR.amber : COLR.tx), G.speed > 1);
    xl += speedW + g3;
    {
      const on = AU.ready && !AU.muted;
      const icn = on ? 'sound' : 'mute';
      const k = Math.max(s, Math.floor(zb / 14));
      const [iw2, ih2] = UIX.iconSize(icn);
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
            UIX.icon(c, icn, bx + padX, by + Math.round((zb - ih2 * s) / 2), s, 0.85);
            text(lbl, bx + padX + iw2 * s + icGap, by + Math.round((zb - LH) / 2), COLR.tx);
          } else UIX.icon(c, icn, bx + Math.round((zb - iw2 * k) / 2), by + Math.round((zb - ih2 * k) / 2), k, AU.ready ? 1 : 0.8);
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
    let yUp = yB - Math.round(g3 * 1.4);
    const spellSz = tch ? Math.max(26 * s, Math.round(44 * dpr)) : Math.max(22 * s, Math.round(hB + 4 * s));
    const spellY = yB - spellSz - g3;
    let spellRightX = edge + iL;
    if (play) {
      const spellList: Array<{ id: SpellId; name: string; tip: string; col: string }> = [
        { id: 'meteor', name: T.hud.spellMeteor, tip: T.hud.spellMeteorTip, col: '#ff7c3a' },
        { id: 'reinforce', name: T.hud.spellReinforce, tip: T.hud.spellReinforceTip, col: '#6cbcff' },
      ];
      spellList.forEach((spDef, idx) => {
        const sx = edge + iL + idx * (spellSz + g3);
        const sp = G.spells[spDef.id];
        const ready = sp.cd <= 0 && !G.paused;
        const armedSp = U.castSpell === spDef.id;
        const hotSp = over(sx, spellY, spellSz, spellSz);
        const rSp: HudRect = { id: 'sp_' + spDef.id, x: sx, y: spellY, w: spellSz, h: spellSz, hot: hotSp, fn: () => toggleSpellAim(spDef.id), hud: true };
        U.hud.push(rSp);
        if (hotSp) {
          U.hudHot = true;
          tipB = { x: sx + spellSz / 2, tip: spDef.tip };
        }
        plate(sx, spellY, spellSz, spellSz, {
          bd: armedSp ? COLR.bdHi : hotSp ? spDef.col : ready ? '#8a6a3a' : '#3a342c',
          bg: armedSp || hotSp ? bgHot : COLR.bg,
          hi: armedSp ? 'rgba(232,176,74,0.22)' : null,
        });
        const [iwS, ihS] = UIX.iconSize(spDef.id);
        const kS = Math.max(s, Math.floor((spellSz * 0.56) / Math.max(iwS, ihS)));
        UIX.icon(c, spDef.id, Math.round(sx + (spellSz - iwS * kS) / 2), Math.round(spellY + (spellSz - ihS * kS) / 2), kS, ready ? 1 : 0.42);
        if (sp.cd > 0) {
          const fracCd = sat(sp.cd / Math.max(1, sp.maxCd));
          c.save();
          c.fillStyle = 'rgba(6,8,14,0.68)';
          const fillH = Math.round(spellSz * fracCd);
          c.fillRect(sx + 2, spellY + spellSz - fillH, spellSz - 4, fillH);
          c.restore();
          text('' + Math.ceil(sp.cd), sx + spellSz / 2, spellY + Math.round((spellSz - LH) / 2), COLR.tx, { align: 'c', outline: COLR.dark, weight: 700 });
        }
        if (!tch) {
          text(SPELL_DEF[spDef.id].key, sx + spellSz - 4 * s, spellY + spellSz - LH - 2 * s, ready ? spDef.col : COLR.dim, { align: 'r' });
        }
        spellRightX = sx + spellSz;
      });
      if (G.hero) {
        const h = G.hero;
        const hx = spellRightX + g3;
        const [hiw, hih] = UIX.iconSize('hero');
        const lvTxt = T.hero.levelLabel(h.lvl);
        const minHw = 5 * s + hiw * s + 3 * s + tw('Lv.10') + (tch ? 5 * s : tw('H') + 10 * s);
        const hw = Math.max(Math.round(spellSz * 1.85), minHw);
        const hotH = over(hx, spellY, hw, spellSz);
        U.hud.push({ id: 'heroBtn', x: hx, y: spellY, w: hw, h: spellSz, hot: hotH, fn: toggleHeroMove, hud: true });
        if (hotH) {
          U.hudHot = true;
          tipB = { x: hx + hw / 2, tip: T.hero.tip };
        }
        plate(hx, spellY, hw, spellSz, {
          bd: U.heroMove ? COLR.bdHi : hotH ? '#ffe280' : h.dead ? '#6d3028' : '#8a6a3a',
          bg: U.heroMove || hotH ? bgHot : COLR.bg,
          hi: U.heroMove ? 'rgba(232,176,74,0.22)' : null,
        });
        UIX.icon(c, 'hero', hx + 5 * s, spellY + 4 * s, s, h.dead ? 0.35 : 1);
        text(lvTxt, hx + 5 * s + hiw * s + 3 * s, spellY + 4 * s + Math.round((hih * s - LH) / 2), h.dead ? COLR.red : '#ffe280');
        if (h.dead) {
          text(T.hero.respawnIn(Math.ceil(h.respawnT)), hx + hw / 2, spellY + spellSz - LH - 4 * s, COLR.red, { align: 'c' });
        } else {
          const barW = hw - 10 * s;
          const barH = Math.max(2, Math.round(2.1 * s));
          const byHp = spellY + spellSz - 9 * s;
          c.save();
          c.fillStyle = 'rgba(0,0,0,0.6)';
          c.fillRect(hx + 5 * s, byHp, barW, barH);
          c.fillStyle = '#6fe064';
          c.fillRect(hx + 5 * s, byHp, Math.round(barW * sat(h.hp / h.maxHp)), barH);
          const byXp = byHp + barH + Math.max(1, Math.round(1.2 * s));
          c.fillStyle = 'rgba(0,0,0,0.6)';
          c.fillRect(hx + 5 * s, byXp, barW, Math.max(2, Math.round(barH * 0.7)));
          c.fillStyle = '#ffd25c';
          c.fillRect(hx + 5 * s, byXp, Math.round(barW * sat(h.xp / Math.max(1, h.nextXp))), Math.max(2, Math.round(barH * 0.7)));
          c.restore();
          if (!tch) text('H', hx + hw - 3 * s, spellY + 3 * s, COLR.dim, { align: 'r' });
        }
        spellRightX = hx + hw;
      }
    }
    if (CAM.man && play) {
      const lbl = T.hud.followFight;
      const w = tw(lbl) + padX * 2;
      const fits = xr - g3 - w >= xl;
      const xf2 = fits ? xr - g3 - w : Wr - w - edge;
      const yf = fits ? yB + Math.round((zb - hB) / 2) : yB - g3 - hB;
      const hotF = over(xf2, yf, w, hB);
      plate(xf2, yf, w, hB, hotF ? { bd: COLR.bdHi, bg: bgHot } : { bd: '#8a6a3a' });
      text(lbl, xf2 + padX, yf + Math.round((hB - LH) / 2), COLR.tx);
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
      text(tb.tip, tx + padX, ty2 + Math.round((hB - LH) / 2), COLR.tx);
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
      const bpX = Math.round(padX * 2.4);
      const bpY = Math.round(padY * 1.35);
      const w = UIX.measure(t1) * k + bpX * 2;
      const h = UIX.LINE * k + bpY * 2;
      plate(Math.round(W / 2 - w / 2), yUp - h, w, h, { bd: COLR.bdHi });
      UIX.text(c, t1, W / 2, yUp - h + bpY, k, COLR.amber, { align: 'c' });
      yUp -= h + g3;
    }
    if (play && G.selectedMonster && !G.selectedMonster.dead && G.selectedMonster.dying <= 0) {
      const m = G.selectedMonster;
      const d = m.def;
      const mName = T.monsters[m.type]?.name || m.type;
      const hpStr = `${Math.ceil(m.hp)} / ${Math.ceil(m.maxHp)}`;
      const effArm = Math.round((m.shredT > 0 ? m.def.physArmor * (1 - m.shredF) : m.def.physArmor) * 100);
      const effRes = Math.round(d.magicRes * 100);
      const parts = [
        effArm > 0 ? T.hud.armorLabel(effArm) : T.hud.armorNone,
        ...(effRes > 0 ? [T.hud.magicResLabel(effRes)] : []),
        ...(d.fly ? [T.hud.flyTag] : []),
      ];
      const statsStr = `${hpStr} · ${parts.join(' · ')}`;
      const iwInsp = Math.max(tw(mName) + 16 * s, tw(statsStr)) + padX * 2;
      const ihInsp = padY * 2 + LH * 2 + rowGap;
      const ixInsp = clamp(Math.round((iL + Wr - iwInsp) / 2), edge + iL, Wr - iwInsp - edge);
      const baseY = ixInsp < spellRightX + g3 ? Math.min(yUp, spellY - g3) : yUp;
      const iyInsp = baseY - ihInsp;
      plate(ixInsp, iyInsp, iwInsp, ihInsp, { bd: d.boss ? COLR.ember : COLR.bdHi });
      text(mName, ixInsp + padX, iyInsp + padY, d.boss ? COLR.ember : COLR.amber);
      text(statsStr, ixInsp + padX, iyInsp + padY + LH + rowGap, COLR.tx);
      yUp = iyInsp - g3;
    }
    if (U.tip && !U.menu) {
      const d = MON[U.tip.type];
      const ml = T.monsters[U.tip.type];
      const a = sat(Math.min(U.tip.t * 4, (5.2 - U.tip.t) * 2));
      const head = (d.boss ? T.hud.bossPrefix : T.hud.newPrefix) + (ml ? ml.name : U.tip.type);
      const tpX = Math.round(padX * 1.25);
      const tpY = padY;
      const lines = wrap(ml?.tip || '', Math.min(boxW - tpX * 2, 46 * 6 * s));
      let w = tw(head);
      for (const l of lines) w = Math.max(w, tw(l));
      w += tpX * 2;
      const h = tpY * 2 + LH * (lines.length + 1) + rowGap * lines.length;
      const tx = Math.round((iL + Wr - w) / 2);
      const ty = yUp - h;
      c.globalAlpha = a;
      plate(tx, ty, w, h, { bd: d.boss ? COLR.ember : '#8a6a3a' });
      text(head, tx + w / 2, ty + tpY, COLR.amber, { align: 'c' });
      lines.forEach((l, k) => text(l, tx + w / 2, ty + tpY + (k + 1) * (LH + rowGap), COLR.tx, { align: 'c' }));
      c.globalAlpha = 1;
      yUp = ty - g3;
    } else {
      const first = U.titleT < 16;
      const a = tch ? sat(Math.min(U.titleT - 7.2, first ? 1 : 3 - U.moved, U.manual && !first ? 0 : 1, 62 - U.titleT)) : sat(Math.min(U.titleT - 7.2, 3 - Math.min(U.moved, U.idle > 20 ? U.moved : 0) + (U.titleT < 18 ? 8 : 0)));
      if (a > 0.02 && !U.menu && !G.paused) {
        const parts = tch ? T.hud.hintsTouch : T.hud.hintsDesktop;
        const hpX = Math.round(padX * 1.25);
        const hpY = Math.round(padY * 0.85);
        let lines = [parts.join(' · ')];
        if (tw(lines[0]) + hpX * 2 > boxW) {
          lines = parts.length > 3 ? [parts.slice(0, 2).join(' · '), parts.slice(2).join(' · ')] : parts;
          if (lines.some(l => tw(l) + hpX * 2 > boxW)) lines = parts;
        }
        let w = 0;
        for (const l of lines) w = Math.max(w, tw(l));
        w += hpX * 2;
        const h = hpY * 2 + LH * lines.length + rowGap * Math.max(0, lines.length - 1);
        const hx = Math.round((iL + Wr - w) / 2);
        const hy = yUp - h;
        if (w <= boxW) {
          c.globalAlpha = a;
          plate(hx, hy, w, h, { bg: 'rgba(11,14,22,0.62)', bd: 'rgba(220,184,120,0.18)' });
          lines.forEach((l, k) => text(l, hx + w / 2, hy + hpY + k * (LH + rowGap), COLR.dim, { align: 'c' }));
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
      UIX.icon(c, 'coin', Math.round(px - 4 * s * 0.75), Math.round(py - 4 * s * 0.75), Math.max(2, s - 1), 1);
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
        const bpX = Math.round(padX * 2.4);
        const bpY = Math.round(padY * 1.35);
        while (sc > 2 && UIX.measure(m.text) * sc + bpX * 2 > Wr - iL - edge * 2) sc--;
        const w = UIX.measure(m.text) * sc + bpX * 2;
        const h = UIX.LINE * sc + bpY * 2;
        c.globalAlpha = a;
        const yb = Math.max(Math.round(H * 0.2), y0 + topH + g3 * 2);
        plate(Math.round(W / 2 - w / 2), yb, w, h, { bd: m.big ? COLR.ember : COLR.bdHi });
        UIX.text(c, m.text, W / 2, yb + bpY, sc, m.big ? '#ffd9a8' : COLR.tx, { align: 'c' });
        c.globalAlpha = 1;
      }
    }
    U.menuRect = null;
    if (U.menu && G.phase === 'play') {
      const m = U.menu;
      const p = proj(m.pad.x, m.pad.y + (m.tower ? Math.min(3.4, m.tower.mounts.top) * 0.55 : 0.8), m.pad.z);
      const a = sat(m.t * 8);
      const mp = 8 * s;
      const radRing = (tch ? 42 : 34) * s;
      const bRad = (tch ? 17 : 13.5) * s;
      const infoHGuess = mp * 2 + LH * 3 + rowGap * 2;
      const cxM = clamp(Math.round(p.x), edge + iL + radRing + bRad + 6 * s, Wr - edge - radRing - bRad - 6 * s);
      const cyM = clamp(Math.round(p.y), y0 + topH + g3 + radRing + bRad + 16 * s, Hb - zb - edge - radRing - bRad - infoHGuess - 12 * s);
      const radBtn = (bx: number, by: number, rad: number, id: string, enabled: boolean, fn: () => void, kind: TowerKind | undefined, on: boolean, ringCol?: string) => {
        const bw2 = Math.round(rad * 2);
        const rx2 = Math.round(bx - rad);
        const ry2 = Math.round(by - rad);
        const ov = over(rx2, ry2, bw2, bw2) && Math.hypot(U.mx - bx, U.my - by) <= rad + (tch ? 10 : 4) * s && !U.gp.active;
        const focused = U.gp.active && U.btns.length === m.focus;
        const b: HudRect = { id, fn, kind, x: rx2, y: ry2, w: bw2, h: bw2 };
        U.btns.push(b);
        if (ov) hot = b;
        const down = U.press === id;
        const lit = ov || focused || on || down;
        const drawR = lit ? rad * 1.07 : rad;
        c.save();
        c.fillStyle = lit ? bgHot : 'rgba(15,19,30,0.92)';
        c.beginPath();
        c.arc(bx, by + (down ? s : 0), drawR, 0, TAU);
        c.fill();
        c.lineWidth = Math.max(1.5, Math.round(s * (lit ? 1.15 : 0.75)));
        c.strokeStyle = lit ? COLR.bdHi : enabled ? (ringCol || COLR.bd) : '#3a342c';
        c.stroke();
        c.restore();
        return { lit, dy: down ? s : 0 };
      };
      c.globalAlpha = a;
      c.save();
      c.strokeStyle = 'rgba(232,176,74,0.28)';
      c.lineWidth = Math.max(1.5, Math.round(s * 0.85));
      c.beginPath();
      c.arc(cxM, cyM, radRing, 0, TAU);
      c.stroke();
      c.restore();
      if (!m.tower) {
        const angles = [-0.75 * Math.PI, -0.25 * Math.PI, 0.75 * Math.PI, 0.25 * Math.PI];
        let lit: TowerKind | null = null;
        const fk: TowerKind | null = U.gp.active ? TOWER_KINDS[m.focus % 4] : null;
        TOWER_KINDS.forEach((kind, i) => {
          const d = TOWER[kind];
          const c0 = towerCost(kind, 0);
          const can = G.gold >= c0;
          const bx = Math.round(cxM + Math.cos(angles[i]) * radRing);
          const by = Math.round(cyM + Math.sin(angles[i]) * radRing);
          const r = radBtn(
            bx,
            by,
            bRad,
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
          const [iw, ih] = UIX.iconSize(d.icon);
          UIX.icon(c, d.icon, Math.round(bx - (iw * s) / 2), Math.round(by - (ih * s) / 2 - 2 * s) + r.dy, s, can ? 1 : 0.42);
          if (!tch) text('' + (i + 1), Math.round(bx - bRad * 0.72), Math.round(by - bRad * 0.72) + r.dy, COLR.dim);
          const costStr = '' + c0;
          const cw2 = 8 * s + 2 * s + tw(costStr) + 6 * s;
          const ch2 = LH + 2 * s;
          const cxPill = Math.round(bx - cw2 / 2);
          const cyPill = Math.round(by + bRad - ch2 * 0.55) + r.dy;
          plate(cxPill, cyPill, cw2, ch2, { bd: can ? '#8a6a3a' : COLR.red });
          UIX.icon(c, 'coin', cxPill + 3 * s, cyPill + Math.round((ch2 - 8 * s) / 2), Math.max(2, Math.round(s * 0.85)), can ? 1 : 0.5);
          text(costStr, cxPill + 11 * s, cyPill + Math.round((ch2 - LH) / 2), can ? COLR.amber : COLR.red);
          if (r.lit) lit = kind;
        });
        const showKind = lit || fk;
        const ls = showKind ? [T.towers[showKind].name, ...T.towers[showKind].desc] : T.hud.chooseTower(tch);
        let textW = tw(T.hud.tapAgainToBuild);
        for (const l of ls) textW = Math.max(textW, tw(l));
        const wInfo = textW + mp * 2;
        const hInfo = mp * 2 + LH * ls.length + rowGap * Math.max(0, ls.length - 1) + (tch && m.sel ? LH + rowGap : 0);
        const ix = clamp(Math.round(cxM - wInfo / 2), edge + iL, Wr - wInfo - edge);
        const iy = clamp(Math.round(cyM + radRing + bRad + 8 * s), y0 + topH + g3, Hb - zb - edge - hInfo);
        plate(ix, iy, wInfo, hInfo);
        text(ls[0], ix + wInfo / 2, iy + mp, showKind ? COLR.amber : COLR.tx, { align: 'c' });
        text(ls[1], ix + wInfo / 2, iy + mp + LH + rowGap, COLR.dim, { align: 'c' });
        if (ls[2]) text(ls[2], ix + wInfo / 2, iy + mp + (LH + rowGap) * 2, COLR.dim, { align: 'c' });
        if (tch && m.sel) {
          const can = G.gold >= TOWER[m.sel].cost[0];
          text(can ? T.hud.tapAgainToBuild : T.hud.notEnoughGold, ix + wInfo / 2, iy + mp + (LH + rowGap) * 3, can ? COLR.amber : COLR.red, { align: 'c' });
        }
        U.menuRect = { x: Math.min(cxM - radRing - bRad, ix), y: cyM - radRing - bRad, w: Math.max((radRing + bRad) * 2, wInfo), h: iy + hInfo - (cyM - radRing - bRad) };
      } else {
        const t = m.tower;
        const d = t.def;
        const br = t.branch;
        const bdef = br ? BRANCH_DEF[br] : null;
        const titleName = br ? T.branches[br].name : T.towers[t.kind].name;
        const atTier4Choice = t.lvl === 2 && !br && t.state === 'active';
        const isTier4 = t.lvl >= 3 && !!br;
        const upc = t.lvl < 2 ? towerCost(t.kind, t.lvl + 1) : 0;
        const can = t.lvl < 2 && G.gold >= upc && t.state === 'active';
        const refund = Math.round(t.spent * 0.6);
        const L1 = Math.min(2, t.lvl + 1);
        const ul = isTier4 ? T.hud.maxLevel : '' + upc;
        const sl = m.sellArm ? T.hud.confirmSell(refund) : `+${refund}`;
        const curLvl = Math.min(2, t.lvl);
        const st = bdef
          ? (bdef.hp ? T.hud.guardStats(bdef.n || 3, bdef.hp) : T.hud.towerStats(bdef.range.toFixed(1), bdef.dmg))
          : (t.kind === 'guard' ? T.hud.guardStats(d.n![curLvl], d.hp![curLvl]) : T.hud.towerStats(d.range[curLvl].toFixed(1), d.dmg[curLvl]));
        let nx = (isTier4 || atTier4Choice)
          ? (atTier4Choice ? T.hud.specializeTitle : T.hud.killsCount(t.kills))
          : (t.kind === 'guard' ? T.hud.nextGuardStats(d.n![L1], d.hp![L1]) : T.hud.nextTowerStats(d.range[L1].toFixed(1), d.dmg[L1]));
        let extraDesc: string | null = bdef ? T.branches[br!].desc.join(' ') : null;
        const upX = cxM;
        const upY = Math.round(cyM - radRing);
        let topY = upY;

        if (atTier4Choice) {
          const branches = TOWER_BRANCHES[t.kind];
          const bAngles = [-0.68 * Math.PI, -0.32 * Math.PI];
          let hoveredBr: TowerBranch | null = null;
          for (let bi = 0; bi < branches.length; bi++) {
            const bId = branches[bi];
            const bInfo = BRANCH_DEF[bId];
            const canBr = G.gold >= bInfo.cost;
            const bx = Math.round(cxM + Math.cos(bAngles[bi]) * radRing);
            const by = Math.round(cyM + Math.sin(bAngles[bi]) * radRing);
            topY = Math.min(topY, by);
            const rBr = radBtn(bx, by, bRad, 'br_' + bId, canBr, () => doSpecialize(t, bId), undefined, false, '#ffd584');
            const [iwB, ihB] = UIX.iconSize(bInfo.icon);
            UIX.icon(c, bInfo.icon, Math.round(bx - (iwB * s) / 2), Math.round(by - (ihB * s) / 2 - 2 * s) + rBr.dy, s, canBr ? 1 : 0.42);
            const cStr = '' + bInfo.cost;
            const cwB = tw(cStr) + 10 * s;
            const chB = LH + 2 * s;
            plate(Math.round(bx - cwB / 2), Math.round(by + bRad - chB * 0.5) + rBr.dy, cwB, chB, { bd: canBr ? COLR.bdHi : COLR.red });
            text(cStr, bx, Math.round(by + bRad - chB * 0.5 + (chB - LH) / 2) + rBr.dy, canBr ? COLR.amber : COLR.red, { align: 'c' });
            if (rBr.lit) hoveredBr = bId;
          }
          if (hoveredBr) {
            const hb = BRANCH_DEF[hoveredBr];
            nx = `${T.branches[hoveredBr].name} (${hb.cost})`;
            extraDesc = T.branches[hoveredBr].desc.join(' ');
          }
        } else {
          const rUp = radBtn(upX, upY, bRad, 'up', can, () => doUpgrade(t), undefined, false);
          const [iwU, ihU] = UIX.iconSize('upgrade');
          UIX.icon(c, 'upgrade', Math.round(upX - (iwU * s) / 2), Math.round(upY - (ihU * s) / 2 - 2 * s) + rUp.dy, s, can ? 1 : 0.4);
          const upW = tw(ul) + 10 * s;
          const upH = LH + 2 * s;
          plate(Math.round(upX - upW / 2), Math.round(upY + bRad - upH * 0.5) + rUp.dy, upW, upH, { bd: can ? '#8a6a3a' : '#3a342c' });
          text(ul, upX, Math.round(upY + bRad - upH * 0.5 + (upH - LH) / 2) + rUp.dy, can ? COLR.amber : (isTier4 ? COLR.dim : COLR.red), { align: 'c' });
        }

        const seX = cxM;
        const seY = Math.round(cyM + radRing);
        const rSe = radBtn(
          seX,
          seY,
          bRad,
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
        const [iwS, ihS] = UIX.iconSize('sell');
        UIX.icon(c, 'sell', Math.round(seX - (iwS * s) / 2), Math.round(seY - (ihS * s) / 2 - 2 * s) + rSe.dy, s, 1);
        const seW = tw(sl) + 10 * s;
        const seH = LH + 2 * s;
        plate(Math.round(seX - seW / 2), Math.round(seY + bRad - seH * 0.5) + rSe.dy, seW, seH, { bd: m.sellArm ? COLR.ember : '#8a6a3a' });
        text(sl, seX, Math.round(seY + bRad - seH * 0.5 + (seH - LH) / 2) + rSe.dy, m.sellArm ? COLR.ember : COLR.tx, { align: 'c' });

        if (t.kind === 'guard') {
          const raX = Math.round(cxM + radRing);
          const raY = cyM;
          const rRa = radBtn(raX, raY, bRad, 'rally', true, () => startRallyAim(t), undefined, false, '#6cbcff');
          const [iwR, ihR] = UIX.iconSize('rally');
          UIX.icon(c, 'rally', Math.round(raX - (iwR * s) / 2), Math.round(raY - (ihR * s) / 2 - 2 * s) + rRa.dy, s, 1);
          const raW = tw(T.hud.rallyLabel) + 10 * s;
          const raH = LH + 2 * s;
          plate(Math.round(raX - raW / 2), Math.round(raY + bRad - raH * 0.5) + rRa.dy, raW, raH, { bd: '#6cbcff' });
          text(T.hud.rallyLabel, raX, Math.round(raY + bRad - raH * 0.5 + (raH - LH) / 2) + rRa.dy, COLR.cold, { align: 'c' });
        }

        const starsN = 4;
        const wInfo = Math.max(tw(titleName) + (starsN * 7 + 8) * s, tw(st), tw(nx), extraDesc ? tw(extraDesc) : 0) + mp * 2;
        const linesN = extraDesc ? 4 : 3;
        const hInfo = mp * 2 + LH * linesN + rowGap * (linesN - 1);
        const ix = clamp(Math.round(cxM - wInfo / 2), edge + iL, Wr - wInfo - edge);
        const iy = clamp(Math.round(seY + bRad + 12 * s), y0 + topH + g3, Hb - zb - edge - hInfo);
        plate(ix, iy, wInfo, hInfo);
        text(titleName, ix + mp, iy + mp, COLR.amber);
        for (let i = 0; i < starsN; i++) UIX.icon(c, i <= t.lvl ? 'star' : 'starEmpty', ix + wInfo - mp - (starsN - i) * 7 * s, iy + mp + Math.round((LH - 6 * s) / 2), s);
        text(st, ix + mp, iy + mp + LH + rowGap, COLR.tx);
        text(nx, ix + mp, iy + mp + (LH + rowGap) * 2, isTier4 ? COLR.dim : COLR.ok);
        if (extraDesc) text(extraDesc, ix + mp, iy + mp + (LH + rowGap) * 3, COLR.dim);
        U.menuRect = { x: Math.min(cxM - radRing - bRad, ix), y: topY - bRad, w: Math.max((radRing + bRad) * 2, wInfo), h: iy + hInfo - (topY - bRad) };
      }
      c.globalAlpha = 1;
    }
    U.rankRect = null;
    if (U.rankOpen) {
      c.fillStyle = 'rgba(5,7,12,0.45)';
      c.fillRect(0, 0, W, H);
      const mp = 10 * s;
      const items = (U.rankData?.items || []).slice(0, 8);
      const rowsN = Math.max(1, items.length);
      const rowH = LH + 7 * s;
      const btnH = (tch ? 24 : 19) * s;
      const btnGap = 5 * s;
      const hdrGap = 7 * s;
      const footGap = 8 * s;
      const bLabels = [T.hud.rankRefresh, T.hud.rankShare, T.hud.rankClose];
      let btnMinW = 0;
      for (const bl of bLabels) btnMinW = Math.max(btnMinW, tw(bl) + 14 * s);
      const minRowW = btnMinW * 3 + btnGap * 2;
      const titleW = tw(T.hud.rankTitle) + (U.rankData?.isMock ? tw(T.hud.rankMockTag) + 14 * s : 0);
      const myInfo = U.rankData?.myRank
        ? T.hud.rankMine(U.rankData.myRank.rank, Math.max(U.rankData.myRank.score, G.best))
        : T.hud.rankUnranked(G.best);
      let wR = Math.max(minRowW, titleW, tw(myInfo), tw(T.hud.rankRateLimited), 172 * s) + mp * 2;
      wR = Math.min(wR, Wr - iL - edge * 2);
      const hasMsg = !!U.rankMsg;
      const hR = mp * 2 + LH + hdrGap + rowsN * rowH + footGap + LH + (hasMsg ? LH + 5 * s : 0) + footGap + btnH;
      const rx = Math.round(W / 2 - wR / 2);
      const ry = clamp(Math.round(H / 2 - hR / 2), y0 + topH + g3, Hb - hR - zb - edge * 2);
      U.rankRect = { x: rx, y: ry, w: wR, h: hR };
      plate(rx, ry, wR, hR, { bd: COLR.bdHi, bg: 'rgba(12,15,24,0.92)' });
      text(T.hud.rankTitle, rx + mp, ry + mp, COLR.amber);
      if (U.rankData?.isMock) text(T.hud.rankMockTag, rx + wR - mp, ry + mp, COLR.dim, { align: 'r' });
      const listY = ry + mp + LH + hdrGap;
      if (U.rankLoading && !items.length) {
        text(T.hud.rankLoading, rx + wR / 2, listY + Math.round((rowH - LH) / 2), COLR.dim, { align: 'c' });
      } else if (!items.length) {
        text(T.hud.rankEmpty, rx + wR / 2, listY + Math.round((rowH - LH) / 2), COLR.dim, { align: 'c' });
      } else {
        items.forEach((it, idx) => {
          const yRow = listY + idx * rowH;
          const rty = yRow + Math.round((rowH - LH) / 2);
          const isMe = !!(it.isMe || (toyBridge.user && it.nickname === toyBridge.user.nickname));
          if (idx % 2 === 0) {
            c.fillStyle = 'rgba(255,255,255,0.035)';
            c.save();
            c.beginPath();
            c.roundRect(rx + mp, yRow, wR - mp * 2, rowH - 2 * s, 2 * s);
            c.fill();
            c.restore();
          }
          text(`#${it.rank}`, rx + mp + 4 * s, rty, idx === 0 ? COLR.amber : isMe ? COLR.ok : COLR.dim);
          const nickMax = wR - mp * 2 - tw('#00  ') - tw(T.hud.rankWave(999)) - 12 * s;
          let nick = it.nickname || '---';
          while (nick.length > 1 && tw(nick) > nickMax) nick = nick.slice(0, -1);
          text(nick, rx + mp + tw('#00 ') + 4 * s, rty, isMe ? COLR.ok : COLR.tx);
          text(T.hud.rankWave(it.score), rx + wR - mp - 4 * s, rty, COLR.amber, { align: 'r' });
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
          bg: lit ? bgHot : 'rgba(20,24,36,0.85)',
          bd: lit ? COLR.bdHi : COLR.bd,
        });
        text(lbl, bx + bW / 2, bY + bBy0 + (down ? s : 0), lit ? COLR.amber : COLR.tx, { align: 'c' });
      };
      addModalBtn(0, 'rkRefresh', T.hud.rankRefresh, () => refreshRank(true));
      addModalBtn(1, 'rkShare', T.hud.rankShare, shareBattle, true);
      addModalBtn(2, 'rkClose', T.hud.rankClose, () => { U.rankOpen = false; });
    }
    U.modalRect = null;
    const outcomeOpen = !U.stagesOpen && !U.upgradesOpen && !U.settingsOpen && !U.rankOpen && (G.phase === 'victory' || (G.phase === 'defeat' && U.manual));
    if (U.settingsOpen) {
      c.fillStyle = 'rgba(5,7,12,0.55)';
      c.fillRect(0, 0, W, H);
      const mp = 10 * s;
      const btnH = (tch ? 24 : 18) * s;
      const hdrH = LH + 9 * s;
      const availH = Math.max(160, Hb - y0 - 16 * s - mp * 2 - hdrH - btnH - 10 * s);
      const rowGapS = Math.max(2 * s, Math.round(3.5 * s));
      const rowH = clamp(Math.floor((availH - 6 * rowGapS) / 7), LH + 6 * s, tch ? 22 * s : 17 * s);
      const wM = Math.min(Wr - iL - edge * 2, 268 * s);
      const hM = mp * 2 + hdrH + 7 * rowH + 6 * rowGapS + 8 * s + btnH;
      const mx = Math.round(W / 2 - wM / 2);
      const my = clamp(Math.round(H / 2 - hM / 2), y0 + 6 * s, Hb - hM - 6 * s);
      U.modalRect = { x: mx, y: my, w: wM, h: hM };
      plate(mx, my, wM, hM, { bd: COLR.bdHi, bg: 'rgba(12,15,24,0.95)' });
      text(T.settings.title, mx + mp, my + mp, COLR.amber);

      type SegOpt = { lbl: string; on: boolean; fn: () => void };
      const drawRow = (idx: number, labelStr: string, opts: SegOpt[]) => {
        const ry = my + mp + hdrH + idx * (rowH + rowGapS);
        plate(mx + mp, ry, wM - mp * 2, rowH, { bd: COLR.bd, bg: 'rgba(20,24,36,0.82)' });
        text(labelStr, mx + mp + 7 * s, ry + Math.round((rowH - LH) / 2), COLR.tx);
        const segGap = 3 * s;
        const segH = rowH - 6 * s;
        const segY = ry + 3 * s;
        const maxRightW = Math.round((wM - mp * 2) * 0.56);
        const segW = Math.floor((maxRightW - (opts.length - 1) * segGap) / opts.length);
        let sx = mx + wM - mp - 5 * s - opts.length * segW - (opts.length - 1) * segGap;
        opts.forEach((opt, oi) => {
          const id = `set_${idx}_${oi}`;
          const ov = over(sx, segY, segW, segH);
          const rSeg: HudRect = { id, x: sx, y: segY, w: segW, h: segH, fn: () => { opt.fn(); sfx('uiClick', CAM.x, CAM.z, 0.7); }, hud: true };
          U.btns.push(rSeg);
          if (ov) hot = rSeg;
          plate(sx, segY, segW, segH, {
            bd: opt.on || ov ? COLR.bdHi : '#3a342c',
            bg: opt.on ? 'rgba(148,104,32,0.52)' : ov ? bgHot : 'rgba(12,15,22,0.88)',
          });
          text(opt.lbl, sx + segW / 2, segY + Math.round((segH - LH) / 2), opt.on || ov ? COLR.amber : COLR.dim, { align: 'c' });
          sx += segW + segGap;
        });
      };

      const qOpts: QualityPreset[] = ['low', 'medium', 'high'];
      const qLabels = [T.settings.qualityLow, T.settings.qualityMed, T.settings.qualityHigh];
      drawRow(0, T.settings.quality, qOpts.map((qv, i) => ({
        lbl: qLabels[i],
        on: SETTINGS.quality === qv,
        fn: () => updateSetting({ quality: qv }),
      })));
      drawRow(1, T.settings.tiltShift, [
        { lbl: T.settings.on, on: SETTINGS.tiltShift, fn: () => updateSetting({ tiltShift: true }) },
        { lbl: T.settings.off, on: !SETTINGS.tiltShift, fn: () => updateSetting({ tiltShift: false }) },
      ]);
      const lOpts: LocaleCode[] = ['zh-CN', 'en'];
      const lLabels = [T.settings.langZh, T.settings.langEn];
      drawRow(2, T.settings.language, lOpts.map((lv, i) => ({
        lbl: lLabels[i],
        on: SETTINGS.lang === lv,
        fn: () => updateSetting({ lang: lv }),
      })));
      drawRow(3, T.settings.autoCamera, [
        { lbl: T.settings.on, on: SETTINGS.autoCamera, fn: () => updateSetting({ autoCamera: true }) },
        { lbl: T.settings.off, on: !SETTINGS.autoCamera, fn: () => updateSetting({ autoCamera: false }) },
      ]);
      const shOpts: ShakeLevel[] = ['full', 'low', 'off'];
      const shLabels = [T.settings.shakeFull, T.settings.shakeLow, T.settings.shakeOff];
      drawRow(4, T.settings.shake, shOpts.map((sv, i) => ({
        lbl: shLabels[i],
        on: SETTINGS.shake === sv,
        fn: () => updateSetting({ shake: sv }),
      })));
      drawRow(5, T.settings.audio, [
        { lbl: T.settings.on, on: !SETTINGS.muted, fn: () => updateSetting({ muted: false }) },
        { lbl: T.settings.off, on: SETTINGS.muted, fn: () => updateSetting({ muted: true }) },
      ]);
      drawRow(6, T.settings.showFps, [
        { lbl: T.settings.on, on: SETTINGS.showFps, fn: () => updateSetting({ showFps: true }) },
        { lbl: T.settings.off, on: !SETTINGS.showFps, fn: () => updateSetting({ showFps: false }) },
      ]);

      const bW = Math.floor((wM - mp * 2 - 6 * s) / 2);
      const bY = my + hM - mp - btnH;
      const ovRst = over(mx + mp, bY, bW, btnH);
      const rRst: HudRect = { id: 'set_reset', x: mx + mp, y: bY, w: bW, h: btnH, fn: () => { resetAllSettings(); sfx('uiClick', CAM.x, CAM.z, 0.7); }, hud: true };
      U.btns.push(rRst);
      if (ovRst) hot = rRst;
      plate(rRst.x, bY, bW, btnH, { bd: ovRst ? COLR.ember : COLR.bd, bg: ovRst ? bgHot : 'rgba(20,24,36,0.9)' });
      text(T.settings.reset, rRst.x + bW / 2, bY + Math.round((btnH - LH) / 2), ovRst ? COLR.ember : COLR.tx, { align: 'c' });
      const ovCls = over(mx + mp + bW + 6 * s, bY, bW, btnH);
      const rCls: HudRect = { id: 'set_close', x: mx + mp + bW + 6 * s, y: bY, w: bW, h: btnH, fn: () => { U.settingsOpen = false; }, hud: true };
      U.btns.push(rCls);
      if (ovCls) hot = rCls;
      plate(rCls.x, bY, bW, btnH, { bd: ovCls ? COLR.bdHi : COLR.bd, bg: ovCls ? bgHot : 'rgba(20,24,36,0.9)' });
      text(T.settings.close, rCls.x + bW / 2, bY + Math.round((btnH - LH) / 2), ovCls ? COLR.amber : COLR.tx, { align: 'c' });
    } else if (U.stagesOpen) {
      c.fillStyle = 'rgba(5,7,12,0.55)';
      c.fillRect(0, 0, W, H);
      const mp = 10 * s;
      const rowH = LH * 2 + rowGap + 10 * s;
      const btnH = (tch ? 24 : 18) * s;
      const hdrH = LH + 8 * s;
      const wM = Math.min(Wr - iL - edge * 2, Math.max(210 * s, tw(T.campaign.endlessDesc) + mp * 2));
      const hM = mp * 2 + hdrH + CAMPAIGN_STAGES.length * (rowH + 4 * s) + rowH + 6 * s + btnH;
      const mx = Math.round(W / 2 - wM / 2);
      const my = clamp(Math.round(H / 2 - hM / 2), y0 + 6 * s, Hb - hM - 6 * s);
      U.modalRect = { x: mx, y: my, w: wM, h: hM };
      plate(mx, my, wM, hM, { bd: COLR.bdHi, bg: 'rgba(12,15,24,0.94)' });
      text(T.campaign.title, mx + mp, my + mp, COLR.amber);
      let cyRow = my + mp + hdrH;
      for (const st of CAMPAIGN_STAGES) {
        const curSt = G.mode === 'campaign' && G.stageIdx === st.idx;
        const ov = over(mx + mp, cyRow, wM - mp * 2, rowH);
        const r: HudRect = { id: 'stg_' + st.idx, x: mx + mp, y: cyRow, w: wM - mp * 2, h: rowH, fn: () => { U.stagesOpen = false; startStage(st.idx, 'campaign'); }, hud: true };
        U.btns.push(r);
        if (ov) hot = r;
        plate(r.x, r.y, r.w, r.h, { bd: ov || curSt ? COLR.bdHi : COLR.bd, bg: ov ? bgHot : 'rgba(20,24,36,0.85)' });
        text(T.campaign.stageName(st.idx, T.biomes[st.biomeKey]), r.x + 8 * s, r.y + 4 * s, curSt ? COLR.amber : COLR.tx);
        text(T.campaign.wavesCount(st.waves), r.x + 8 * s, r.y + 4 * s + LH + rowGap, COLR.dim);
        const stars = G.stageStars[st.idx] || 0;
        for (let k = 0; k < 3; k++) {
          UIX.icon(c, k < stars ? 'star' : 'starEmpty', r.x + r.w - 8 * s - (3 - k) * 9 * s, r.y + Math.round((rowH - 7 * s) / 2), s * 1.15);
        }
        cyRow += rowH + 4 * s;
      }
      const ovEnd = G.endlessUnlocked && over(mx + mp, cyRow, wM - mp * 2, rowH);
      const rEnd: HudRect = {
        id: 'stg_endless',
        x: mx + mp,
        y: cyRow,
        w: wM - mp * 2,
        h: rowH,
        fn: () => {
          if (!G.endlessUnlocked) { deny(); return; }
          U.stagesOpen = false;
          startStage(4, 'endless');
        },
        hud: true,
      };
      U.btns.push(rEnd);
      if (ovEnd) hot = rEnd;
      plate(rEnd.x, rEnd.y, rEnd.w, rEnd.h, { bd: ovEnd ? COLR.bdHi : G.endlessUnlocked ? '#8a6a3a' : '#3a342c', bg: ovEnd ? bgHot : 'rgba(20,24,36,0.8)' });
      text(T.campaign.endlessTitle, rEnd.x + 8 * s, rEnd.y + 4 * s, G.endlessUnlocked ? COLR.ember : COLR.dim);
      text(G.endlessUnlocked ? T.campaign.endlessDesc : T.campaign.endlessLocked, rEnd.x + 8 * s, rEnd.y + 4 * s + LH + rowGap, COLR.dim);
      const cW2 = tw(T.upgradeTree.close) + 20 * s;
      const cxBtn = Math.round(mx + wM / 2 - cW2 / 2);
      const cyBtn = my + hM - mp - btnH;
      const ovC = over(cxBtn, cyBtn, cW2, btnH);
      const rC: HudRect = { id: 'stg_close', x: cxBtn, y: cyBtn, w: cW2, h: btnH, fn: () => { U.stagesOpen = false; }, hud: true };
      U.btns.push(rC);
      if (ovC) hot = rC;
      plate(cxBtn, cyBtn, cW2, btnH, { bd: ovC ? COLR.bdHi : COLR.bd, bg: ovC ? bgHot : 'rgba(20,24,36,0.9)' });
      text(T.upgradeTree.close, cxBtn + cW2 / 2, cyBtn + Math.round((btnH - LH) / 2), ovC ? COLR.amber : COLR.tx, { align: 'c' });
    } else if (U.upgradesOpen) {
      c.fillStyle = 'rgba(5,7,12,0.55)';
      c.fillRect(0, 0, W, H);
      const mp = 10 * s;
      const avail = availableStars(G.stageStars, G.upgrades);
      const rowH = LH * 2 + rowGap + 10 * s;
      const btnH = (tch ? 24 : 18) * s;
      const hdrH = LH + 9 * s;
      const wM = Math.min(Wr - iL - edge * 2, 260 * s);
      const hM = mp * 2 + hdrH + UPGRADE_CATEGORIES.length * (rowH + 4 * s) + 6 * s + btnH;
      const mx = Math.round(W / 2 - wM / 2);
      const my = clamp(Math.round(H / 2 - hM / 2), y0 + 6 * s, Hb - hM - 6 * s);
      U.modalRect = { x: mx, y: my, w: wM, h: hM };
      plate(mx, my, wM, hM, { bd: COLR.bdHi, bg: 'rgba(12,15,24,0.94)' });
      text(T.upgradeTree.title, mx + mp, my + mp, COLR.amber);
      text(T.upgradeTree.availableStars(avail), mx + wM - mp, my + mp, avail > 0 ? COLR.ok : COLR.dim, { align: 'r' });
      let cyRow = my + mp + hdrH;
      const pipSz = Math.max(16 * s, Math.round(rowH - 8 * s));
      for (const cat of UPGRADE_CATEGORIES) {
        const curLvl = G.upgrades[cat] || 0;
        const catInfo = T.upgradeTree.cats[cat];
        plate(mx + mp, cyRow, wM - mp * 2, rowH, { bd: COLR.bd, bg: 'rgba(20,24,36,0.82)' });
        text(`${catInfo.name} · ${T.upgradeTree.tierLabel(curLvl)}`, mx + mp + 7 * s, cyRow + 4 * s, curLvl >= 3 ? COLR.amber : COLR.tx);
        const descLine = curLvl >= 3 ? catInfo.tiers[2] : catInfo.tiers[curLvl];
        text(descLine, mx + mp + 7 * s, cyRow + 4 * s + LH + rowGap, COLR.dim);
        for (let tier = 0; tier < 3; tier++) {
          const pxPip = mx + wM - mp - 6 * s - (3 - tier) * (pipSz + 3 * s);
          const pyPip = cyRow + Math.round((rowH - pipSz) / 2);
          const owned = tier < curLvl;
          const isNext = tier === curLvl && canBuyUpgrade(G.stageStars, G.upgrades, cat);
          const ovPip = isNext && over(pxPip, pyPip, pipSz, pipSz);
          if (tier === curLvl) {
            const rPip: HudRect = {
              id: `up_${cat}_${tier}`,
              x: pxPip,
              y: pyPip,
              w: pipSz,
              h: pipSz,
              fn: () => {
                if (buyUpgrade(G.stageStars, G.upgrades, cat)) {
                  saveCampaignProgress({ stageStars: G.stageStars, upgrades: G.upgrades, endlessUnlocked: G.endlessUnlocked });
                  sfx('buildDone', CAM.x, CAM.z, 0.85, 1);
                } else deny();
              },
              hud: true,
            };
            U.btns.push(rPip);
            if (ovPip) hot = rPip;
          }
          plate(pxPip, pyPip, pipSz, pipSz, {
            bd: owned ? COLR.amber : ovPip ? COLR.bdHi : isNext ? COLR.ok : '#3a342c',
            bg: owned ? 'rgba(130,90,28,0.48)' : ovPip ? bgHot : 'rgba(12,15,22,0.85)',
          });
          text(`${UPGRADE_COSTS[tier]}`, pxPip + pipSz / 2, pyPip + Math.round((pipSz - LH) / 2), owned ? COLR.amber : isNext ? COLR.ok : COLR.dim, { align: 'c' });
        }
        cyRow += rowH + 4 * s;
      }
      const rBtnW = Math.floor((wM - mp * 2 - 6 * s) / 2);
      const byModal = my + hM - mp - btnH;
      const ovRst = over(mx + mp, byModal, rBtnW, btnH);
      const rRst: HudRect = {
        id: 'upg_reset',
        x: mx + mp,
        y: byModal,
        w: rBtnW,
        h: btnH,
        fn: () => {
          resetUpgrades(G.upgrades);
          saveCampaignProgress({ stageStars: G.stageStars, upgrades: G.upgrades, endlessUnlocked: G.endlessUnlocked });
          sfx('uiClick', CAM.x, CAM.z, 0.7);
        },
        hud: true,
      };
      U.btns.push(rRst);
      if (ovRst) hot = rRst;
      plate(rRst.x, rRst.y, rRst.w, rRst.h, { bd: ovRst ? COLR.ember : COLR.bd, bg: ovRst ? bgHot : 'rgba(20,24,36,0.9)' });
      text(T.upgradeTree.reset, rRst.x + rRst.w / 2, byModal + Math.round((btnH - LH) / 2), ovRst ? COLR.ember : COLR.tx, { align: 'c' });
      const ovCls = over(mx + mp + rBtnW + 6 * s, byModal, rBtnW, btnH);
      const rCls: HudRect = { id: 'upg_close', x: mx + mp + rBtnW + 6 * s, y: byModal, w: rBtnW, h: btnH, fn: () => { U.upgradesOpen = false; }, hud: true };
      U.btns.push(rCls);
      if (ovCls) hot = rCls;
      plate(rCls.x, rCls.y, rCls.w, rCls.h, { bd: ovCls ? COLR.bdHi : COLR.bd, bg: ovCls ? bgHot : 'rgba(20,24,36,0.9)' });
      text(T.upgradeTree.close, rCls.x + rCls.w / 2, byModal + Math.round((btnH - LH) / 2), ovCls ? COLR.amber : COLR.tx, { align: 'c' });
    } else if (outcomeOpen) {
      c.fillStyle = 'rgba(5,7,12,0.55)';
      c.fillRect(0, 0, W, H);
      const isWin = G.phase === 'victory';
      const mp = 12 * s;
      const btnH = (tch ? 24 : 19) * s;
      const wO = Math.min(Wr - iL - edge * 2, 220 * s);
      const hO = mp * 2 + LH * 3 + rowGap * 2 + (isWin ? 20 * s : 8 * s) + btnH;
      const ox = Math.round(W / 2 - wO / 2);
      const oy = Math.round(H / 2 - hO / 2);
      U.modalRect = { x: ox, y: oy, w: wO, h: hO };
      plate(ox, oy, wO, hO, { bd: isWin ? COLR.amber : COLR.ember, bg: 'rgba(12,15,24,0.95)' });
      text(isWin ? T.campaign.victoryTitle : T.campaign.defeatTitle, ox + wO / 2, oy + mp, isWin ? COLR.amber : COLR.red, { align: 'c' });
      text(T.campaign.stageName(G.stageIdx, T.biomes[G.B.bio.key]), ox + wO / 2, oy + mp + LH + rowGap, COLR.tx, { align: 'c' });
      text(T.campaign.livesLeft(G.lives), ox + wO / 2, oy + mp + (LH + rowGap) * 2, COLR.dim, { align: 'c' });
      if (isWin) {
        const starSc = s * 1.9;
        const [swStar] = UIX.iconSize('star');
        const totW = 3 * swStar * starSc + 12 * s;
        const sx0 = Math.round(ox + wO / 2 - totW / 2);
        const sy0 = oy + mp + LH * 3 + rowGap * 2 + 4 * s;
        for (let i = 0; i < 3; i++) {
          UIX.icon(c, i < G.victoryStars ? 'star' : 'starEmpty', sx0 + i * (swStar * starSc + 6 * s), sy0, starSc);
        }
      }
      const bY = oy + hO - mp - btnH;
      const actCols = 3;
      const bGap = 5 * s;
      const bW = Math.floor((wO - mp * 2 - bGap * (actCols - 1)) / actCols);
      const acts: Array<{ id: string; lbl: string; fn: () => void; hi?: boolean }> = isWin
        ? [
            G.stageIdx < 4
              ? { id: 'out_next', lbl: T.campaign.nextStage, fn: () => startStage(G.stageIdx + 1, 'campaign'), hi: true }
              : { id: 'out_end', lbl: T.campaign.enterEndless, fn: () => startStage(4, 'endless'), hi: true },
            { id: 'out_upg', lbl: T.campaign.openUpgrades, fn: () => { U.upgradesOpen = true; } },
            { id: 'out_stg', lbl: T.campaign.openStages, fn: () => { U.stagesOpen = true; } },
          ]
        : [
            { id: 'out_ret', lbl: T.campaign.retryStage, fn: () => startStage(G.stageIdx, G.mode), hi: true },
            { id: 'out_upg', lbl: T.campaign.openUpgrades, fn: () => { U.upgradesOpen = true; } },
            { id: 'out_stg', lbl: T.campaign.openStages, fn: () => { U.stagesOpen = true; } },
          ];
      acts.forEach((act, idx) => {
        const bx = ox + mp + idx * (bW + bGap);
        const ov = over(bx, bY, bW, btnH);
        const r: HudRect = { id: act.id, x: bx, y: bY, w: bW, h: btnH, fn: act.fn, hud: true };
        U.btns.push(r);
        if (ov) hot = r;
        plate(bx, bY, bW, btnH, { bd: ov || act.hi ? COLR.bdHi : COLR.bd, bg: ov ? bgHot : 'rgba(20,24,36,0.9)' });
        text(act.lbl, bx + bW / 2, bY + Math.round((btnH - LH) / 2), ov || act.hi ? COLR.amber : COLR.tx, { align: 'c' });
      });
    }
    if (hot !== U.hotBtn && hot) sfx('uiHover', CAM.x, CAM.z, 0.5);
    U.hotBtn = hot;
    if ((U.castSpell || U.rallyTower || U.heroMove || U.armed) && mouse && G.phase === 'play') {
      const l = U.castSpell
        ? T.hud.spellCastHint(U.castSpell === 'meteor' ? T.hud.spellMeteor : T.hud.spellReinforce)
        : U.rallyTower
          ? T.hud.rallyHint
          : U.heroMove
            ? T.hero.moveHint
            : T.hud.armedHint(T.towers[U.armed!].name);
      const w = tw(l) + padX * 2;
      const xx = clamp(U.mx + 10 * s, edge, W - w - edge);
      const yy = clamp(U.my + 10 * s, edge, H - hB - edge);
      plate(xx, yy, w, hB, { bd: U.rallyTower ? COLR.cold : U.heroMove ? '#ffe280' : COLR.bdHi });
      text(l, xx + padX, yy + Math.round((hB - LH) / 2), COLR.tx);
    }
    if (U.titleT < 7 && !U.menu && !U.modalRect && !U.rankOpen) {
      const a = sat(Math.min((U.titleT - 0.4) * 1.5, (6.6 - U.titleT) * 1.2));
      if (a > 0) {
        const sc = s * 2;
        const t1 = T.meta.title.split(' · ')[0];
        const bioName = T.biomes[G.B.bio.key];
        const full = T.hud.introSubtitle(bioName);
        const ipX = Math.round(padX * 2.4);
        const ipY = Math.round(padY * 1.4);
        const t2 = tw(full) + ipX * 2 > Wr - iL - edge * 2 ? T.hud.introFallbackLines(bioName) : [full];
        if (G.best > 5) t2.push(T.hud.bestRun(G.best));
        let w = UIX.measure(t1) * sc;
        for (const l of t2) w = Math.max(w, tw(l));
        w += ipX * 2;
        const subGap = rowGap * 2;
        const h = UIX.LINE * sc + subGap + LH * t2.length + rowGap * Math.max(0, t2.length - 1) + ipY * 2;
        const introBottom = play ? spellY - g3 : yB - g3;
        const yy = introBottom - h - 4 * s;
        c.globalAlpha = a;
        plate(Math.round(W / 2 - w / 2), yy, w, h);
        UIX.text(c, t1, W / 2, yy + ipY, sc, '#ffd9a8', { align: 'c', weight: 600 });
        t2.forEach((l, k) => text(l, W / 2, yy + ipY + UIX.LINE * sc + subGap + k * (LH + rowGap), k === 0 && t2.length > 1 ? COLR.tx : COLR.dim, { align: 'c' }));
        c.globalAlpha = 1;
      }
    }
    if (HASH.fps || SETTINGS.showFps) text(R.fpsText || '', Wr - edge, setY + setH + 4 * s, COLR.ok, { align: 'r', outline: COLR.dark });
  }

  U.init = initUI;
  U.update = update;
  U.draw = draw;
  return U;
})();
