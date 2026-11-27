import * as THREE from 'three';
import type {
  ColorTuple,
  DamageType,
  FlameInstance,
  Footman,
  Monster,
  Pad,
  Rng,
  TowerBranch,
  TowerDef,
  TowerEmitter,
  TowerEntity,
  TowerKind,
  TowerMounts,
  Vec3Tuple,
} from '@/core/types';
import { G } from '@/core/state';
import { HPI, PI, TAU, angDamp, angDiff, clamp, damp, dist2, easeOut, easeOutBack, lerp, mixC, mulC, rnd, rr, sat, smooth, swapRemove, C } from '@/core/util';
import { sfx } from '@/audio/sfx';
import { COL, L_METAL, L_MASON, L_PLAIN, L_ROCK, L_SLATE, L_THATCH, L_WOOD, Soup, gOct, getSoupRng } from '@/render/gfx';
import { R } from '@/render/post';
import { FX, LT, addFlame, fxBolt, fxDust, fxEmbers, fxExplosion, fxPart, fxSmoke, fxSparks, fxTimed, lightFlash, removeFlame } from '@/render/fx';
import { MAT, pathAt, pathNear } from '@/world/terrain';
import { PROP, clothPanel } from '@/world/props';
import { KIT, SPEC, addDebris, rigHuman } from '@/entities/rig';
import { getUpgradeBonuses } from '@/gameplay/campaign';
import { DATA } from '@/data';
import type { BranchDefData } from '@/data';
import { hitMonster, slowMonster, spawnFootman } from './monsters';

export type BranchDef = BranchDefData;

export const TOWER_BRANCHES: Record<TowerKind, [TowerBranch, TowerBranch]> = DATA.towers.branchesByKind;

export const BRANCH_DEF: Record<TowerBranch, BranchDefData> = DATA.towers.branches;

export const TOWER: Record<TowerKind, TowerDef> = DATA.towers.base;

export function towerCost(kind: TowerKind, lvl: number): number {
  const base = TOWER[kind].cost[Math.min(2, Math.max(0, lvl))];
  if (kind === 'bombard') return Math.round(base * getUpgradeBonuses(G.upgrades).artilleryCostMul);
  return base;
}

export const TOWER_KINDS: TowerKind[] = DATA.towers.kinds;

interface BlueprintPiece {
  id: string;
  order: number;
  y: number;
  soup: Soup;
}

interface TowerBlueprint {
  pieces: BlueprintPiece[];
  mounts: TowerMounts;
}

interface BuildPiece {
  mesh: THREE.Mesh;
  y: number;
  t0: number;
  landed: boolean;
  soup: Soup;
}

interface ArcherMount {
  l: Vec3Tuple;
  yaw: number;
  draw: number;
  cool: number;
  e: {
    scale: number;
    ph: number;
    mv: number;
    atk: number;
    bow: boolean;
    draw: number;
    pitch: number;
    tint: ColorTuple;
    x: number;
    y: number;
    z: number;
    yaw: number;
    flash: number;
  };
}

export function blueprint(kind: TowerKind, lvl: number): TowerBlueprint {
  const pieces: BlueprintPiece[] = [];
  const mounts: TowerMounts = { top: 2 };
  const piece = (id: string, order: number, fn: (S: Soup) => void) => {
    const S = new Soup();
    fn(S);
    if (!S.verts) return;
    let minY = 1e9;
    for (let i = 1; i < S.P.length; i += 3) minY = Math.min(minY, S.P[i]);
    for (let i = 1; i < S.P.length; i += 3) S.P[i] -= minY;
    pieces.push({ id, order, y: minY, soup: S });
  };
  const w = COL.wood;
  const wd = COL.woodD;
  const wl = COL.woodL;
  const st = COL.stone;
  const sdk = COL.stoneD;
  const sl = COL.stoneL;
  const iron = COL.iron;
  const rng: Rng = getSoupRng();
  const corners: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const brazier = (S: Soup, x: number, y: number, z: number, bs: number) => {
    for (let k = 0; k < 3; k++) {
      const a = k * TAU / 3 + 0.5;
      S.seg([x + Math.cos(a) * bs * 0.42, y, z + Math.sin(a) * bs * 0.42], [x + Math.cos(a) * bs * 0.2, y + bs * 0.5, z + Math.sin(a) * bs * 0.2], 0.028, 0.028, iron, { l: L_METAL, n: 4 });
    }
    S.cyl(bs * 0.3, bs * 0.22, x, y + bs * 0.56, z, iron, { n: 8, l: L_METAL, rt: 1.5, rough: 0.6 });
    S.cyl(bs * 0.4, 0.04, x, y + bs * 0.68, z, COL.ember, { n: 8, emis: 0.55, jit: 0 });
  };
  if (kind === 'archer') {
    const bH = [0.25, 1.0, 1.9][lvl];
    const H = [2.0, 2.7, 3.35][lvl];
    const W = [0.75, 0.85, 0.93][lvl];
    const bs = [0.5, 0.62, 0.8][lvl];
    piece('base', 0, S => {
      if (lvl === 0) {
        S.box(1.6, 0.25, 1.6, 0, 0.125, 0, sdk, { l: L_MASON });
        for (const [a, b] of corners) S.box(0.3, 0.32, 0.3, a * 0.66, 0.16, b * 0.66, sl, { l: L_MASON });
      } else {
        S.box(1.8, 0.3, 1.8, 0, 0.15, 0, sdk, { l: L_MASON });
        S.cyl(1.02, bH - 0.3, 0, 0.3 + (bH - 0.3) / 2, 0, st, { n: 4, l: L_MASON, rt: 0.9, r: [0, PI / 4, 0] });
        S.box(1.42, 0.14, 1.42, 0, bH - 0.04, 0, sl, { l: L_MASON });
        S.box(0.3, 0.5, 0.06, 0, 0.56, 0.71, COL.black, { jit: 0 });
        if (lvl === 2) {
          for (const [a, b] of corners) for (let q = 0; q < 3; q++) S.box(0.22, 0.2, 0.22, a * (0.7 - q * 0.025), 0.5 + q * 0.5, b * (0.7 - q * 0.025), sl, { l: L_MASON });
          for (const sg of [-1, 1]) S.box(0.06, 0.5, 0.12, sg * 0.7, 1.1, 0, COL.black, { jit: 0 });
        }
      }
    });
    piece('posts', 1, S => {
      for (const [a, b] of corners) S.seg([a * 0.62, bH, b * 0.62], [a * (W - 0.1), H, b * (W - 0.1)], 0.085, 0.075, wd, { l: L_WOOD });
      const ym = (bH + H) / 2;
      const r = lerp(0.62, W - 0.1, 0.5);
      for (let k = 0; k < 4; k++) {
        const [a, b] = corners[k];
        const [c, d] = corners[(k + 1) % 4];
        S.seg([a * r, ym, b * r], [c * r, ym, d * r], 0.05, 0.05, w, { l: L_WOOD, n: 4 });
      }
    });
    piece('brace', 2, S => {
      for (let k = 0; k < 4; k++) {
        const [a, b] = corners[k];
        const [c, d] = corners[(k + 1) % 4];
        S.seg([a * 0.62, bH + 0.1, b * 0.62], [c * (W - 0.12), H - 0.15, d * (W - 0.12)], 0.035, 0.035, w, { l: L_WOOD, n: 4 });
        S.seg([c * 0.62, bH + 0.1, d * 0.62], [a * (W - 0.12), H - 0.15, b * (W - 0.12)], 0.035, 0.035, wl, { l: L_WOOD, n: 4 });
      }
    });
    piece('deck', 3, S => {
      S.box(W * 2 + 0.16, 0.1, W * 2 + 0.16, 0, H + 0.05, 0, w, { l: L_WOOD });
      for (const sg of [-1, 1]) S.box(W * 2 + 0.3, 0.09, 0.1, 0, H - 0.04, sg * (W - 0.1), wd, { l: L_WOOD });
      for (const sg of [-1, 1]) S.box(0.1, 0.09, W * 2 + 0.3, sg * (W - 0.1), H - 0.04, 0, wd, { l: L_WOOD });
      if (lvl >= 1) for (const [a, b] of corners) S.seg([a * (W - 0.1), H - 0.55, b * (W - 0.1)], [a * (W + 0.06), H - 0.02, b * (W + 0.06)], 0.04, 0.04, wd, { l: L_WOOD, n: 4 });
    });
    piece('rail', 4, S => {
      const y0 = H + 0.1;
      for (let k = 0; k < 4; k++) {
        const ang = k * HPI;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        for (let j = 0; j < 5; j++) {
          if (k === 2 && (j === 1 || j === 2)) continue;
          const u = (j - 2) * W * 0.42;
          const hh = (j & 1) ? 0.34 : 0.5;
          const x = u * cs + (W + 0.02) * sn;
          const z = -u * sn + (W + 0.02) * cs;
          S.box(W * 0.4, hh, 0.06, x, y0 + hh / 2, z, (j & 1) ? w : wl, { l: L_WOOD, r: [0, ang, 0] });
        }
      }
      for (const [a, b] of corners) S.box(0.1, 0.66, 0.1, a * (W + 0.02), y0 + 0.33, b * (W + 0.02), wd, { l: L_WOOD });
      if (lvl >= 1) {
        for (const u of lvl === 2 ? [-0.5, 0, 0.5] : [-0.35, 0.35]) {
          S.cyl(0.2, 0.04, u, y0 + 0.22, W + 0.08, lvl === 2 ? COL.ironL : COL.clothB, { n: 8, r: [HPI, 0, 0], l: lvl === 2 ? L_METAL : L_WOOD });
          S.sph(0.05, u, y0 + 0.22, W + 0.11, COL.ironL, { l: L_METAL, w: 5, h: 3, smooth: false });
        }
      }
      if (lvl === 2) for (const sg of [-1, 1]) S.cyl(0.2, 0.04, sg * (W + 0.08), y0 + 0.22, 0.1, COL.clothR, { n: 8, r: [0, 0, HPI], l: L_WOOD });
    });
    piece('ladder', 5, S => {
      for (const sg of [-1, 1]) S.seg([sg * 0.17, 0, -W - 0.5], [sg * 0.17, H + 0.15, -W - 0.06], 0.035, 0.035, wd, { l: L_WOOD, n: 4 });
      for (let y = 0.3; y < H; y += 0.34) {
        const u = y / (H + 0.15);
        S.box(0.36, 0.04, 0.05, 0, y, lerp(-W - 0.5, -W - 0.06, u), wl, { l: L_WOOD });
      }
    });
    const bx = -W + 0.34;
    const bz = -W + 0.36;
    const by = H + 0.1 + (lvl === 2 ? 0.35 : 0);
    piece('brazier', 6, S => {
      if (lvl === 2) S.cyl(0.2, 0.38, bx, H + 0.29, bz, sdk, { n: 6, l: L_MASON });
      brazier(S, bx, by, bz, bs);
    });
    if (lvl >= 1) {
      piece('flag', 7, S => {
        S.seg([W - 0.08, H + 0.1, -W + 0.08], [W - 0.08, H + 1.75, -W + 0.08], 0.035, 0.025, wd, { l: L_WOOD, n: 4 });
        const T = new Soup();
        clothPanel(T, { x0: 0, x1: 0.62, yTop: 0, len: 0.36, z: 0, col: COL.clothR, rng, nx: 3, ny: 2, rag: 0, sway: 1.2 });
        S.merge(T, { p: [W - 0.06, H + 1.7, -W + 0.08], ao: null });
      });
    }
    mounts.flame = [bx, by + bs * 0.7, bz];
    mounts.flameSize = bs;
    mounts.top = H + 1.7;
    const archerSpots: Vec3Tuple[][] = [
      [[0.12, H + 0.1, 0.28]],
      [[-0.3, H + 0.1, 0.42], [0.42, H + 0.1, 0.1]],
      [[-0.35, H + 0.1, 0.5], [0.5, H + 0.1, 0.3], [0.25, H + 0.1, -0.4]],
    ];
    mounts.archers = archerSpots[lvl];
  } else if (kind === 'bombard') {
    const Rr = [1.0, 1.08, 1.15][lvl];
    const H = [1.1, 1.5, 1.9][lvl];
    piece('plinth', 0, S => {
      S.cyl(Rr + 0.22, 0.26, 0, 0.13, 0, sdk, { n: 10, l: L_MASON });
      if (lvl === 2) S.cyl(Rr + 0.12, 0.2, 0, 0.36, 0, st, { n: 10, l: L_MASON });
    });
    piece('drum', 1, S => {
      S.cyl(Rr, H, 0, H / 2, 0, st, { n: 10, l: L_MASON, rt: 0.93, jit: 0.03 });
      for (let c = 0; c < 2 + lvl; c++) S.cyl(Rr * (1 - 0.05 * (0.5 + c) / (2 + lvl)) + 0.012, 0.16, 0, 0.35 + c * (H - 0.5) / (1.5 + lvl), 0, mixC(sdk, sl, rng()), { n: 10, l: L_MASON });
      S.box(0.34, 0.55, 0.1, 0, 0.3, Rr * 0.97, COL.black, { jit: 0 });
    });
    if (lvl >= 1) {
      piece('butt', 2, S => {
        for (let k = 0; k < 4; k++) {
          const a = k * HPI + PI / 4;
          S.box(0.36, H * 0.8, 0.5, Math.cos(a) * (Rr + 0.06), H * 0.36, Math.sin(a) * (Rr + 0.06), sdk, { l: L_MASON, r: [0, -a + HPI, 0] });
          S.box(0.4, 0.12, 0.56, Math.cos(a) * (Rr + 0.06), H * 0.78, Math.sin(a) * (Rr + 0.06), sl, { l: L_MASON, r: [0, -a + HPI, 0] });
        }
      });
    }
    if (lvl >= 1) {
      piece('bands', 3, S => {
        for (const y of lvl === 2 ? [H * 0.45, H * 0.8] : [H * 0.65]) S.cyl(Rr * 0.965 + 0.02, 0.07, 0, y, 0, iron, { n: 10, l: L_METAL, rough: 0.55 });
      });
    }
    piece('deck', 4, S => {
      S.cyl(Rr * 0.93 + 0.14, 0.16, 0, H + 0.02, 0, sl, { n: 10, l: L_MASON });
      S.cyl(Rr * 0.8, 0.06, 0, H + 0.12, 0, w, { n: 10, l: L_WOOD });
    });
    piece('rim', 5, S => {
      for (let k = 0; k < 10; k++) {
        if (k % 5 === 0) continue;
        const a = (k + 0.5) / 10 * TAU + HPI;
        S.box(0.46, 0.34, 0.22, Math.cos(a) * Rr * 0.96, H + 0.27, Math.sin(a) * Rr * 0.96, lvl === 2 && (k & 1) ? iron : mixC(sdk, sl, rng()), { l: lvl === 2 && (k & 1) ? L_METAL : L_MASON, r: [0, -a + HPI, 0] });
      }
    });
    piece('ammo', 6, S => {
      for (const [x, z] of [[-0.42, -0.5], [-0.24, -0.52], [-0.33, -0.36]]) S.sph(0.09, x, H + 0.22, z, mulC(iron, 0.8), { l: L_METAL, w: 6, h: 4, smooth: false });
      S.sph(0.09, -0.33, H + 0.36, -0.46, mulC(iron, 0.8), { l: L_METAL, w: 6, h: 4, smooth: false });
      PROP.barrel(S, 0.45, H + 0.13, -0.5, 0.75, rng);
    });
    const lx = -Rr * 0.78;
    const lz = 0.2;
    const lh = H + 1.25 + lvl * 0.12;
    piece('lantern', 7, S => {
      for (const sg of lvl === 2 ? [-1, 1] : [1]) {
        const x = lx * sg;
        S.seg([x, H + 0.1, lz], [x, lh, lz], 0.04, 0.035, iron, { l: L_METAL, n: 4 });
        S.seg([x, lh, lz], [x - sg * -0.0, lh, lz + 0.32], 0.03, 0.03, iron, { l: L_METAL, n: 4 });
        S.box(0.2, 0.05, 0.2, x, lh - 0.08, lz + 0.32, iron, { l: L_METAL });
        S.box(0.16, 0.2, 0.16, x, lh - 0.22, lz + 0.32, COL.ember, { emis: 0.8, jit: 0 });
        S.box(0.2, 0.04, 0.2, x, lh - 0.34, lz + 0.32, iron, { l: L_METAL });
        for (const [a, b] of corners) S.box(0.025, 0.22, 0.025, x + a * 0.09, lh - 0.22, lz + 0.32 + b * 0.09, iron, { l: L_METAL });
      }
    });
    mounts.flame = [lx, lh - 0.3, lz + 0.32];
    mounts.flameSize = 0.26 + lvl * 0.05;
    mounts.flame2 = lvl === 2 ? [-lx, lh - 0.3, lz + 0.32] : null;
    mounts.top = H + 1.6;
    mounts.gun = [0, H + 0.15, 0.05];
    mounts.gunLen = [0.95, 1.12, 1.25][lvl];
    mounts.gunR = [0.15, 0.18, 0.215][lvl];
  } else if (kind === 'spire') {
    const H = [2.7, 3.4, 4.1][lvl];
    const bas = COL.basalt;
    const basL = COL.basaltL;
    const cu = C(0x8a5a3a);
    piece('plinth', 0, S => {
      S.box(1.55, 0.22, 1.55, 0, 0.11, 0, basL, { l: L_ROCK });
      S.box(1.18, 0.2, 1.18, 0, 0.32, 0, bas, { l: L_ROCK });
      if (lvl >= 1) for (const [a, b] of corners) S.cone(0.16, 0.5, a * 0.62, 0.5, b * 0.62, basL, { n: 4, l: L_ROCK });
    });
    piece('shaft', 1, S => {
      S.cyl(0.62, H - 0.42, 0, 0.42 + (H - 0.42) / 2, 0, bas, { n: 4, l: L_ROCK, rt: 0.52, r: [0, PI / 4, 0], jit: 0.03 });
      for (let k = 0; k < 4; k++) {
        const a = k * HPI;
        const n = 3 + lvl;
        for (let j = 0; j < n; j++) {
          const u = (j + 0.7) / (n + 0.6);
          const y = 0.42 + u * (H - 0.42);
          const rr2 = lerp(0.62, 0.32, u) * 0.7072 + 0.012;
          S.box(0.07, 0.2, 0.02, Math.sin(a) * rr2, y, Math.cos(a) * rr2, COL.crystal, { emis: 0.5, jit: 0, r: [-0.12, a, 0], ro: 'YXZ' });
        }
      }
    });
    if (lvl >= 1) {
      piece('bands', 2, S => {
        for (const u of lvl === 2 ? [0.3, 0.58, 0.82] : [0.4, 0.75]) S.cyl(lerp(0.62, 0.32, u) + 0.03, 0.09, 0, 0.42 + u * (H - 0.42), 0, cu, { n: 4, l: L_METAL, r: [0, PI / 4, 0], rough: 0.45 });
      });
    }
    piece('claws', 3, S => {
      for (let k = 0; k < 4; k++) {
        const a = k * HPI + PI / 4;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        S.seg([cs * 0.22, H - 0.12, sn * 0.22], [cs * 0.46, H + 0.26, sn * 0.46], 0.06, 0.045, basL, { l: L_ROCK, n: 4 });
        S.seg([cs * 0.46, H + 0.26, sn * 0.46], [cs * 0.26, H + 0.74, sn * 0.26], 0.045, 0.012, lvl ? cu : basL, { l: lvl ? L_METAL : L_ROCK, n: 4 });
      }
      S.cyl(0.34, 0.12, 0, H - 0.02, 0, basL, { n: 4, l: L_ROCK, r: [0, PI / 4, 0] });
    });
    mounts.crystal = [0, H + 0.42, 0];
    mounts.crystalS = [0.2, 0.24, 0.29][lvl];
    mounts.shards = [0, 2, 4][lvl];
    mounts.rings = lvl === 2;
    mounts.top = H + 1.2;
    mounts.flame = null;
    mounts.lightAt = [0, H + 0.45, 0];
  } else {
    const W = [1.5, 1.7, 1.9][lvl];
    const D = [1.3, 1.4, 1.5][lvl];
    const wh = [1.05, 1.25, 1.5][lvl];
    const stoneWalls = lvl === 2;
    piece('floor', 0, S => {
      S.box(W + 0.5, 0.16, D + 0.7, 0, 0.08, 0.1, sdk, { l: L_MASON });
      S.box(0.7, 0.1, 0.4, 0, 0.05, D / 2 + 0.55, st, { l: L_MASON });
    });
    piece('walls', 1, S => {
      const wc = stoneWalls ? st : C(0x8f8468);
      const wlay = stoneWalls ? L_MASON : L_PLAIN;
      if (lvl === 1) S.box(W + 0.04, 0.5, D + 0.04, 0, 0.41, 0, st, { l: L_MASON });
      S.box(W, wh, D, 0, 0.16 + wh / 2, 0, wc, { l: wlay, jit: 0.03 });
      if (!stoneWalls) {
        for (const [a, b] of corners) S.box(0.12, wh + 0.04, 0.12, a * W / 2, 0.16 + wh / 2, b * D / 2, wd, { l: L_WOOD });
        for (const sg of [-1, 1]) {
          S.box(W, 0.1, 0.08, 0, 0.16 + wh * 0.55, sg * D / 2, wd, { l: L_WOOD });
          S.seg([sg * W * 0.5, 0.2, D / 2 + 0.01], [sg * W * 0.22, 0.16 + wh, D / 2 + 0.01], 0.04, 0.04, wd, { l: L_WOOD, n: 4 });
        }
        S.box(0.08, 0.1, D, W / 2, 0.16 + wh * 0.55, 0, wd, { l: L_WOOD });
        S.box(0.08, 0.1, D, -W / 2, 0.16 + wh * 0.55, 0, wd, { l: L_WOOD });
      }
      S.box(0.5, 0.82, 0.12, 0, 0.57, D / 2, COL.black, { jit: 0 });
      S.box(0.66, 0.1, 0.16, 0, 1.02, D / 2 + 0.02, wd, { l: L_WOOD });
      for (const sg of [-1, 1]) S.box(0.09, 0.86, 0.16, sg * 0.29, 0.59, D / 2 + 0.02, wd, { l: L_WOOD });
      S.box(0.24, 0.24, 0.08, W * 0.32, 0.16 + wh * 0.62, D / 2 + 0.01, COL.black, { jit: 0 });
      S.box(0.08, 0.3, 0.3, W / 2 + 0.01, 0.16 + wh * 0.6, 0, COL.black, { jit: 0 });
    });
    piece('roof', 2, S => {
      const rl = lvl === 0 ? L_THATCH : L_SLATE;
      const rc = lvl === 0 ? COL.thatch : COL.slate;
      const y0 = 0.16 + wh;
      const rh = [0.75, 0.85, 0.9][lvl];
      const sl2 = Math.atan2(rh, D / 2 + 0.2);
      const len = Math.hypot(rh, D / 2 + 0.2) + 0.12;
      for (const sg of [-1, 1]) S.box(W + 0.36, 0.09, len, 0, y0 + rh / 2 - 0.02, sg * (D / 4 + 0.1), rc, { l: rl, r: [sg * sl2, 0, 0] });
      for (const sg of [-1, 1]) {
        const T: [Vec3Tuple, Vec3Tuple, Vec3Tuple] = [[sg * W / 2, y0, -D / 2], [sg * W / 2, y0, D / 2], [sg * W / 2, y0 + rh, 0]];
        const gc = stoneWalls ? st : C(0x8f8468);
        if (sg > 0) S.tri(T[0], T[2], T[1], gc, stoneWalls ? L_MASON : L_PLAIN, 0.95);
        else S.tri(T[0], T[1], T[2], gc, stoneWalls ? L_MASON : L_PLAIN, 0.95);
      }
      S.box(W + 0.44, 0.1, 0.14, 0, y0 + rh + 0.02, 0, wd, { l: L_WOOD });
      S.box(0.26, 0.5, 0.26, -W * 0.3, y0 + rh * 0.7 + 0.1, -D * 0.2, sdk, { l: L_MASON });
    });
    piece('rack', 3, S => {
      const x = -W / 2 - 0.28;
      S.box(0.06, 0.7, 0.06, x, 0.5, -0.3, wd, { l: L_WOOD });
      S.box(0.06, 0.7, 0.06, x, 0.5, 0.3, wd, { l: L_WOOD });
      S.box(0.05, 0.05, 0.7, x, 0.78, 0, w, { l: L_WOOD });
      for (const z of [-0.2, 0, 0.2]) {
        S.seg([x + 0.06, 0.12, z], [x - 0.04, 1.5, z], 0.018, 0.018, wl, { l: L_WOOD, n: 4 });
        S.cone(0.035, 0.14, x - 0.045, 1.56, z, COL.steel, { n: 4, l: L_METAL });
      }
      if (lvl >= 1) S.cyl(0.2, 0.04, W / 2 + 0.03, 0.75, -0.25, COL.clothB, { n: 8, r: [0, 0, HPI], l: L_WOOD });
    });
    if (lvl === 2) {
      piece('turret', 4, S => {
        const x = W / 2 - 0.2;
        const z = -D / 2 + 0.2;
        const th = 2.7;
        S.box(0.8, th, 0.8, x, th / 2 + 0.16, z, st, { l: L_MASON });
        S.box(0.94, 0.16, 0.94, x, th + 0.2, z, sl, { l: L_MASON });
        for (const [a, b] of corners) S.box(0.24, 0.26, 0.24, x + a * 0.35, th + 0.4, z + b * 0.35, mixC(sdk, sl, rng()), { l: L_MASON });
        S.box(0.1, 0.4, 0.06, x, th * 0.7, z + 0.41, COL.black, { jit: 0 });
      });
    }
    const fx = W / 2 + 0.12;
    const fz = D / 2 + 0.5;
    const bs = [0.34, 0.46, 0.6][lvl];
    piece('fire', 5, S => {
      if (lvl === 0) {
        S.seg([fx, 0, fz], [fx, 1.05, fz], 0.04, 0.035, wd, { l: L_WOOD, n: 4 });
        S.cyl(0.07, 0.12, fx, 1.1, fz, iron, { n: 6, l: L_METAL, rt: 1.4 });
      } else brazier(S, fx, 0.08, fz, bs + 0.1);
    });
    piece('flag', 6, S => {
      const x = lvl === 2 ? W / 2 - 0.2 : -W / 2 + 0.1;
      const z = lvl === 2 ? -D / 2 + 0.2 : -D / 2 + 0.1;
      const y0 = lvl === 2 ? 3.1 : 0.2;
      const y1 = lvl === 2 ? 4.5 : 2.9;
      S.seg([x, y0, z], [x, y1, z], 0.04, 0.028, wd, { l: L_WOOD, n: 4 });
      const T = new Soup();
      clothPanel(T, { x0: 0, x1: 0.7, yTop: 0, len: 0.46, z: 0, col: COL.clothB, col2: mulC(COL.gold, 0.6), rng, nx: 4, ny: 3, rag: 0.2, sway: 1.1 });
      S.merge(T, { p: [x + 0.03, y1 - 0.06, z], ao: null });
    });
    mounts.flame = lvl === 0 ? [fx, 1.2, fz] : [fx, 0.08 + (bs + 0.1) * 0.72, fz];
    mounts.flameSize = bs;
    mounts.door = [0, 0, D / 2 + 0.45];
    mounts.top = lvl === 2 ? 3.4 : 2.2;
  }
  pieces.sort((a, b) => a.order - b.order);
  return { pieces, mounts };
}

export function scaffoldGeo(w: number, h: number): THREE.BufferGeometry {
  const S = new Soup();
  const c = mulC(COL.woodL, 0.9);
  const c2 = COL.wood;
  const q: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [a, b] of q) S.seg([a * w, 0, b * w], [a * w, h, b * w], 0.04, 0.035, c, { l: L_WOOD, n: 4 });
  for (let y = 0.9; y < h; y += 1.05) {
    for (let k = 0; k < 4; k++) {
      const [a, b] = q[k];
      const [cc, d] = q[(k + 1) % 4];
      S.seg([a * w, y, b * w], [cc * w, y, d * w], 0.03, 0.03, c2, { l: L_WOOD, n: 4 });
      if (k & 1) S.seg([a * w, y - 0.9, b * w], [cc * w, y, d * w], 0.022, 0.022, c, { l: L_WOOD, n: 3 });
    }
  }
  S.box(w * 1.2, 0.05, 0.34, 0, Math.min(h - 0.2, 1.95), w + 0.12, c2, { l: L_WOOD });
  S.box(0.34, 0.05, w * 1.2, -w - 0.12, Math.min(h - 0.25, 0.95), 0, c, { l: L_WOOD });
  return S.build();
}

let TOWER_STUN = false;

export function findTarget(x: number, z: number, range: number, air: boolean, ground: boolean, minRange = 0): Monster | null {
  if (G.phase !== 'play' || TOWER_STUN) return null;
  let best: Monster | null = null;
  let bp = -1;
  const r2 = range * range;
  const m2 = minRange * minRange;
  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || !m.vis) continue;
    if (m.fly ? !air : !ground) continue;
    const d = dist2(x, z, m.x, m.z);
    if (d > r2 || d < m2) continue;
    const sc = m.prog + (m.fly ? 2 : 0) + (m.def.boss ? -0.0 : 0);
    if (sc > bp) {
      bp = sc;
      best = m;
    }
  }
  return best;
}

export function aimPoint(m: Monster, dt: number, out: { x: number; y: number; z: number; tx: number; tz: number }) {
  if (m.fly) {
    out.x = m.x + m.vx * dt;
    out.y = m.y;
    out.z = m.z + m.vz * dt;
    return out;
  }
  const B = G.B;
  const adv = m.spdNow * dt;
  const s2 = Math.min(B.L - 0.1, m.s + adv);
  pathAt(B, s2, out);
  out.x += -out.tz * m.lat;
  out.z += out.tx * m.lat;
  out.y += m.hitH;
  return out;
}

const _tv = new THREE.Vector3();
const _tq = new THREE.Quaternion();
const _tm = new THREE.Matrix4();
const _tz = new THREE.Vector3(0, 0, 1);
const _ts = new THREE.Vector3(1, 1, 1);
const _ap = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
const _ap2 = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };

export class Tower implements TowerEntity {
  pad: Pad;
  kind: TowerKind;
  idx: number;
  lvl = 0;
  def: TowerDef;
  x: number;
  y: number;
  z: number;
  yaw: number;
  cs: number;
  sn: number;
  spent: number;
  state: 'build' | 'upgrade' | 'active' | 'gone' = 'build';
  bt = 0;
  cool: number;
  kills = 0;
  dealt = 0;
  alive = true;
  recent = 0;
  group: THREE.Group;
  pieces: BuildPiece[] = [];
  staticMesh: THREE.Mesh | null = null;
  scaf: THREE.Mesh | null = null;
  carriage: THREE.Mesh | null = null;
  barrel: THREE.Mesh | null = null;
  crystal: THREE.Group | null = null;
  core: THREE.Mesh | null = null;
  shards: THREE.Mesh[] | null = null;
  ringG: THREE.Mesh | null = null;
  cmat: THREE.MeshBasicMaterial | null = null;
  flame: FlameInstance | null = null;
  flame2: FlameInstance | null = null;
  archers: ArcherMount[] = [];
  men: Footman[] = [];
  respawn = 0;
  em: TowerEmitter;
  bp!: TowerBlueprint;
  mounts!: TowerMounts;
  tEnd = 0;
  gunYaw = 0;
  recoil = 0;
  charge = 0;
  spin: number;
  hover = 0;
  appear = 0;
  stun?: number;
  rallyX = 0;
  rallyZ = 0;
  rallyS = 0;
  branch: TowerBranch | null = null;
  crest: THREE.Mesh | null = null;

  constructor(pad: Pad, kind: TowerKind, idx: number) {
    this.pad = pad;
    this.kind = kind;
    this.idx = idx;
    this.def = TOWER[kind];
    this.x = pad.x;
    this.y = pad.y;
    this.z = pad.z;
    this.yaw = pad.face;
    this.cs = Math.cos(this.yaw);
    this.sn = Math.sin(this.yaw);
    this.rallyS = pad.s;
    const rp = pathAt(G.B, pad.s, _ap);
    this.rallyX = rp.x;
    this.rallyZ = rp.z;
    this.spent = this.def.cost[0];
    this.cool = rr(0.2, 0.8);
    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
    R.scene.add(this.group);
    this.em = {
      x: this.x,
      y: this.y + 3,
      z: this.z,
      r: 1,
      g: 0.56,
      b: 0.26,
      I: 0,
      range: 13,
      on: 0,
      alive: true,
      seed: rnd() * 50,
      spot: kind !== 'spire',
      dx: this.sn,
      dz: this.cs,
      fl: 1,
      _spot: 0,
    };
    LT.emitters[idx] = this.em;
    pad.tower = this;
    this.spin = rnd() * 6;
    this.begin();
  }

  get range(): number {
    const base = this.branch ? BRANCH_DEF[this.branch].range : this.def.range[Math.min(2, this.lvl)];
    return base + (this.kind === 'archer' ? getUpgradeBonuses(G.upgrades).archerRangeBonus : 0);
  }

  w(l: Vec3Tuple, out: { x?: number; y?: number; z?: number }): { x: number; y: number; z: number } {
    const x = this.x + l[0] * this.cs + l[2] * this.sn;
    const y = this.y + l[1];
    const z = this.z - l[0] * this.sn + l[2] * this.cs;
    out.x = x;
    out.y = y;
    out.z = z;
    return out as { x: number; y: number; z: number };
  }

  begin(): void {
    const bp = blueprint(this.kind, this.lvl);
    this.bp = bp;
    this.mounts = bp.mounts;
    this.bt = 0;
    this.state = this.lvl ? 'upgrade' : 'build';
    this.clearModel(true);
    const n = bp.pieces.length;
    const gap = Math.min(0.2, 1.45 / n);
    bp.pieces.forEach((p, i) => {
      const mesh = new THREE.Mesh(p.soup.build(), MAT.world);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.position.y = p.y + 2.4;
      this.group.add(mesh);
      this.pieces.push({ mesh, y: p.y, t0: 0.32 + i * gap, landed: false, soup: p.soup });
    });
    this.tEnd = 0.32 + n * gap + 0.3;
    this.scaf = new THREE.Mesh(scaffoldGeo(1.25, Math.min(4.4, bp.mounts.top + 0.3)), MAT.world);
    this.scaf.castShadow = true;
    this.scaf.scale.set(1, 0.01, 1);
    this.group.add(this.scaf);
    fxDust(this.x, this.y + 0.1, this.z, 7, 1.0, { speed: 1.6 });
    sfx('hammer', this.x, this.z, 0.8, 0.3);
  }

  clearModel(keepLights: boolean): void {
    for (const p of this.pieces) {
      this.group.remove(p.mesh);
      p.mesh.geometry.dispose();
    }
    this.pieces.length = 0;
    const roots = [this.staticMesh, this.scaf, this.carriage, this.crystal];
    for (const obj of roots) {
      if (!obj) continue;
      this.group.remove(obj);
      obj.traverse(o => {
        if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose();
      });
    }
    this.staticMesh = null;
    this.scaf = null;
    this.carriage = null;
    this.crystal = null;
    this.barrel = null;
    this.shards = null;
    this.ringG = null;
    removeFlame(this.flame);
    removeFlame(this.flame2);
    this.flame = null;
    this.flame2 = null;
    this.em.on = keepLights ? this.em.on * 0.4 : 0;
    this.archers.length = 0;
  }

  finish(): void {
    const M = new Soup();
    for (const p of this.pieces) M.merge(p.soup, { p: [0, p.y, 0], ao: [0, 1.0, 0.72] });
    for (const p of this.pieces) {
      this.group.remove(p.mesh);
      p.mesh.geometry.dispose();
    }
    this.pieces.length = 0;
    this.staticMesh = new THREE.Mesh(M.build(), MAT.world);
    this.staticMesh.castShadow = this.staticMesh.receiveShadow = true;
    this.group.add(this.staticMesh);
    if (this.scaf) {
      this.group.remove(this.scaf);
      this.scaf.geometry.dispose();
      this.scaf = null;
    }
    const mt = this.mounts;
    const lvl = this.lvl;
    const d = this.def;
    if (mt.flame) {
      const p = this.w(mt.flame, {});
      this.flame = addFlame({ x: p.x, y: p.y, z: p.z, size: mt.flameSize, on: 0, layers: (mt.flameSize || 0) > 0.7 ? 2 : 1, glow: 1 });
      this.em.x = p.x;
      this.em.y = p.y + 0.25;
      this.em.z = p.z;
      this.em.r = 1;
      this.em.g = 0.56;
      this.em.b = 0.26;
    }
    if (mt.flame2) {
      const p = this.w(mt.flame2, {});
      this.flame2 = addFlame({ x: p.x, y: p.y, z: p.z, size: mt.flameSize, on: 0 });
    }
    if (mt.lightAt) {
      const p = this.w(mt.lightAt, {});
      this.em.x = p.x;
      this.em.y = p.y;
      this.em.z = p.z;
      this.em.r = 0.45;
      this.em.g = 0.72;
      this.em.b = 1;
    }
    this.em.I = d.light[lvl];
    this.em.range = this.kind === 'archer' ? 12 : 10.5;
    if (this.kind === 'archer' && mt.archers) {
      mt.archers.forEach((a, i) =>
        this.archers.push({
          l: a,
          yaw: this.yaw,
          draw: 0,
          cool: 0.4 + i * 0.3,
          e: { scale: 0.82, ph: 0, mv: 0, atk: -1, bow: true, draw: 0, pitch: 0, tint: [1, 0.9, 0.7], x: 0, y: 0, z: 0, yaw: 0, flash: 0 },
        })
      );
    }
    if (this.kind === 'bombard') this.makeGun();
    if (this.kind === 'spire') this.makeCrystal();
    if (this.kind === 'guard') this.respawn = 0.2;
    this.state = 'active';
    this.appear = 0;
    fxDust(this.x, this.y + 0.2, this.z, 10, 1.3, { speed: 2.2 });
    sfx('buildDone', this.x, this.z, 1);
    if (this.flame) fxEmbers(this.flame.x, this.flame.y, this.flame.z, 10, 0.2);
  }

  makeGun(): void {
    const mt = this.mounts;
    const L = mt.gunLen!;
    const r = mt.gunR!;
    const S = new Soup();
    const br = this.lvl === 2 ? COL.iron : COL.bronze;
    S.cyl(0.42, 0.12, 0, 0.06, 0, COL.woodD, { n: 8, l: L_WOOD });
    for (const sg of [-1, 1]) {
      S.box(0.09, 0.34, 0.62, sg * (r + 0.07), 0.26, 0, COL.wood, { l: L_WOOD });
      S.cyl(0.17, 0.07, sg * (r + 0.16), 0.17, -0.12, COL.woodD, { n: 8, r: [0, 0, HPI], l: L_WOOD });
    }
    this.carriage = new THREE.Mesh(S.build(), MAT.world);
    this.carriage.castShadow = this.carriage.receiveShadow = true;
    this.carriage.position.set(mt.gun![0], mt.gun![1], mt.gun![2]);
    this.group.add(this.carriage);
    const Bq = new Soup();
    const o = () => ({ n: 8, l: L_METAL, r: [HPI, 0, 0] as Vec3Tuple, rough: 0.42 });
    Bq.cyl(r, L, 0, 0, L / 2 - 0.28, br, Object.assign(o(), { rt: 0.8 }));
    Bq.cyl(r * 1.16, 0.12, 0, 0, L - 0.3, br, o());
    Bq.cyl(r * 0.62, 0.03, 0, 0, L - 0.235, COL.black, Object.assign(o(), { jit: 0 }));
    for (const z of [-0.2, L * 0.25, L * 0.55]) Bq.cyl(r * 1.1 - z * 0.03, 0.07, 0, 0, z, mulC(br, 0.8), o());
    Bq.sph(r * 0.9, 0, 0, -0.3, br, { l: L_METAL, w: 6, h: 4, smooth: false, rough: 0.42 });
    Bq.sph(r * 0.32, 0, 0, -0.3 - r * 0.9, mulC(br, 0.8), { l: L_METAL, w: 5, h: 3, smooth: false });
    this.barrel = new THREE.Mesh(Bq.build(), MAT.world);
    this.barrel.castShadow = this.barrel.receiveShadow = true;
    this.barrel.position.set(0, 0.4, 0);
    this.barrel.rotation.x = -0.42;
    this.carriage.add(this.barrel);
    this.gunYaw = this.yaw;
  }

  makeCrystal(): void {
    const mt = this.mounts;
    const mk = (sx: number, sy: number) => {
      const S = new Soup();
      S.add(gOct(), { s: [sx, sy, sx], c: [1, 1, 1], jit: 0, cf: v => 0.55 + 0.45 * smooth(-sy, sy, v.y) + (v.x > 0 ? 0.12 : 0) });
      return S.build();
    };
    this.cmat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0.3, 0.6, 1) });
    this.crystal = new THREE.Group();
    this.crystal.position.set(mt.crystal![0], mt.crystal![1], mt.crystal![2]);
    const c = new THREE.Mesh(mk(mt.crystalS!, mt.crystalS! * 1.9), this.cmat);
    c.castShadow = true;
    this.crystal.add(c);
    this.core = c;
    this.shards = [];
    for (let i = 0; i < (mt.shards || 0); i++) {
      const s = new THREE.Mesh(mk(0.07, 0.16), this.cmat);
      this.crystal.add(s);
      this.shards.push(s);
    }
    if (mt.rings) {
      const S = new Soup();
      for (let k = 0; k < 7; k++) {
        if (k === 3) continue;
        const a = k / 7 * TAU;
        S.box(0.5, 0.16, 0.2, Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0, COL.basaltL, { l: L_ROCK, r: [0, -a + HPI, 0] });
      }
      this.ringG = new THREE.Mesh(S.build(), MAT.world);
      this.ringG.castShadow = true;
      this.ringG.position.y = -1.25;
      this.crystal.add(this.ringG);
    }
    this.group.add(this.crystal);
  }

  upgrade(): boolean {
    if (this.lvl >= 2 || this.state !== 'active') return false;
    this.lvl++;
    this.spent += this.def.cost[this.lvl];
    for (const m of this.men) m.lvlUp = true;
    this.begin();
    return true;
  }

  specialize(branch: TowerBranch): boolean {
    if (this.lvl !== 2 || this.branch || this.state !== 'active') return false;
    const bdef = BRANCH_DEF[branch];
    if (!bdef || bdef.base !== this.kind) return false;
    this.lvl = 3;
    this.branch = branch;
    this.spent += bdef.cost;
    for (const m of this.men) m.lvlUp = true;
    if (this.crest) {
      this.group.remove(this.crest);
      this.crest.geometry.dispose();
    }
    const geo = new THREE.OctahedronGeometry(0.32, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: bdef.tint,
      emissive: bdef.tint,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.65,
    });
    const crest = new THREE.Mesh(geo, mat);
    crest.position.set(0, (this.mounts?.top || 2.8) + 0.45, 0);
    crest.castShadow = true;
    this.group.add(crest);
    this.crest = crest;
    fxEmbers(this.x, this.y + 2.2, this.z, 24, 1.0);
    lightFlash(this.x, this.y + 2.6, this.z, bdef.tint, 280, 0.42, 12);
    sfx('buildDone', this.x, this.z, 1, 1);
    return true;
  }

  sell(): void {
    this.alive = false;
    this.em.alive = false;
    this.em.on = 0;
    LT.emitters[this.idx] = null;
    this.pad.tower = null;
    for (let i = 0; i < 14; i++) {
      _tm.compose(_tv.set(this.x + rr(-0.7, 0.7), this.y + rr(0.3, 2.4), this.z + rr(-0.7, 0.7)), _tq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize(), _ts.set(1, 1, 1));
      addDebris(this.kind === 'archer' || this.kind === 'guard' ? KIT.plank : KIT.rubble, _tm, null, rr(-2, 2), rr(1, 4), rr(-2, 2), rr(3, 9), rr(2, 3.5));
    }
    fxDust(this.x, this.y + 0.4, this.z, 16, 1.6, { speed: 2.6 });
    sfx('sell', this.x, this.z, 1);
    for (const m of this.men) m.leave = true;
    this.clearModel(false);
    R.scene.remove(this.group);
  }

  update(dt: number): void {
    const d = this.def;
    const lvl = this.lvl;
    this.recent = Math.max(0, this.recent - dt * 0.25);
    if (this.state !== 'active') {
      this.bt += dt;
      const bt = this.bt;
      if (this.scaf) this.scaf.scale.y = bt < this.tEnd - 0.25 ? easeOutBack(bt / 0.3) : Math.max(0.01, 1 - (bt - (this.tEnd - 0.25)) / 0.25);
      for (const p of this.pieces) {
        const u = (bt - p.t0) / 0.24;
        if (u < 0) continue;
        p.mesh.visible = true;
        if (u < 1) p.mesh.position.y = p.y + (1 - u * u) * 2.2;
        else {
          p.mesh.position.y = p.y;
          const sq = clamp((u - 1) / 0.5, 0, 1);
          p.mesh.scale.y = 1 - 0.1 * Math.sin(sq * PI) * (1 - sq);
          if (!p.landed) {
            p.landed = true;
            fxDust(this.x + rr(-0.5, 0.5), this.y + p.y + 0.1, this.z + rr(-0.5, 0.5), 3, 0.55, { speed: 1.2, a: 0.4 });
            sfx('hammer', this.x, this.z, 0.7, rnd());
          }
        }
      }
      this.em.on = damp(this.em.on, 0, 4, dt);
      if (bt >= this.tEnd) this.finish();
      return;
    }
    this.appear = Math.min(1, this.appear + dt * 2.2);
    TOWER_STUN = (this.stun ?? 0) > 0;
    if (TOWER_STUN && this.stun !== undefined) {
      this.stun -= dt;
      const k = Math.min(1, this.stun * 2);
      FX.add.push(this.x, this.y + 1.7, this.z, 4.2, 5.6, 0, 0, 0.2, 0.5, 1.2, 0.3 * k, 2, 0, 0, 0);
      if (rnd() < dt * 5) {
        const a = rnd() * TAU;
        const h = rr(0.6, 3);
        fxBolt([this.x + Math.cos(a) * 0.8, this.y + h, this.z + Math.sin(a) * 0.8], [this.x + Math.cos(a + 1.2) * 0.8, this.y + h + rr(-0.5, 0.5), this.z + Math.sin(a + 1.2) * 0.8], 0.12, [0.5, 0.85, 1.5], 0.03);
      }
      if (rnd() < dt * 18) fxPart(this.x + rr(-0.7, 0.7), this.y + rr(0.4, 3.2), this.z + rr(-0.7, 0.7), 0, rr(-0.5, 0.1), 0, rr(0.4, 0.9), rr(0.05, 0.08), 0.6, 1.1, 2.0, { drag: 0.5 });
    }
    this.em.on = damp(this.em.on, TOWER_STUN ? 0.12 : 1, TOWER_STUN ? 8 : 3, dt);
    if (this.flame) this.flame.on = this.em.on;
    if (this.flame2) this.flame2.on = this.em.on;
    this.cool -= dt;
    if (this.crest) {
      this.crest.rotation.y += dt * 1.6;
      this.crest.position.y = (this.mounts?.top || 2.8) + 0.45 + Math.sin(G.t * 2.6 + this.idx) * 0.08;
    }
    if (this.branch === 'tesla') this.updTesla(dt);
    else if (this.kind === 'archer') this.updArcher(dt, d, lvl);
    else if (this.kind === 'bombard') this.updBombard(dt, d, lvl);
    else if (this.kind === 'spire') this.updSpire(dt, d, lvl);
    else this.updGuard(dt, d, lvl);
    TOWER_STUN = false;
  }

  updArcher(dt: number, d: TowerDef, lvl: number): void {
    const up = getUpgradeBonuses(G.upgrades);
    const bdef = this.branch ? BRANCH_DEF[this.branch] : null;
    const baseTr = DATA.towers.baseTraits.archer;
    const rng = (bdef ? bdef.range : d.range[Math.min(2, lvl)]) + up.archerRangeBonus;
    const dmgBase = (bdef ? bdef.dmg : d.dmg[Math.min(2, lvl)]) * up.archerDmgMul;
    const rateBase = bdef ? bdef.rate : d.rate[Math.min(2, lvl)];
    const critChance = (bdef?.traits.critChance ?? baseTr.critChance) + up.archerCritBonus;
    const critMul = bdef?.traits.critMul ?? baseTr.critMul;
    const pierce = bdef?.traits.pierce ?? 0;
    const dmgType: DamageType = bdef?.traits.dmgType ?? 'physical';
    const tgt = findTarget(this.x, this.z, rng, true, true);
    for (const a of this.archers) {
      const p = this.w(a.l, _ap);
      const e = a.e;
      e.x = p.x;
      e.y = p.y - (1 - easeOut(this.appear)) * 0.5;
      e.z = p.z;
      e.scale = 0.82 * (0.3 + 0.7 * this.appear);
      a.cool -= dt;
      if (tgt) {
        const T = clamp(Math.hypot(tgt.x - p.x, tgt.z - p.z) / 14, 0.22, 0.62);
        const q = aimPoint(tgt, T, _ap2);
        a.yaw = angDamp(a.yaw, Math.atan2(q.x - p.x, q.z - p.z), 12, dt);
        e.pitch = clamp(Math.atan2(q.y - (p.y + 1), Math.hypot(q.x - p.x, q.z - p.z)) * 0.7 + 0.2, -0.5, 0.6);
        a.draw = a.cool < 0.34 ? Math.min(1, a.draw + dt * 3.6) : Math.max(0, a.draw - dt * 6);
        if (a.cool <= 0 && a.draw > 0.95) {
          a.cool = rateBase * rr(0.9, 1.12);
          a.draw = 0;
          const crit = rnd() < critChance;
          shootArrow(
            p.x + Math.sin(a.yaw) * 0.3,
            p.y + 1.0,
            p.z + Math.cos(a.yaw) * 0.3,
            tgt,
            dmgBase * (crit ? critMul : 1),
            this,
            { dmgType, pierce, crit }
          );
          sfx('bow', p.x, p.z, 0.6, rnd());
        }
      } else {
        a.draw = Math.max(0, a.draw - dt * 3);
        a.yaw = angDamp(a.yaw, this.yaw + Math.sin(G.t * 0.5 + a.l[0] * 3) * 0.5, 2, dt);
        e.pitch = damp(e.pitch, 0, 4, dt);
        if (a.cool < 0.3) a.cool = 0.3;
      }
      e.yaw = a.yaw;
      e.draw = a.draw;
      rigHuman(KIT.foot, SPEC.foot, e);
    }
  }

  updBombard(dt: number, d: TowerDef, lvl: number): void {
    const up = getUpgradeBonuses(G.upgrades);
    const bdef = this.branch ? BRANCH_DEF[this.branch] : null;
    const rng = bdef ? bdef.range : d.range[Math.min(2, lvl)];
    const dmgVal = (bdef ? bdef.dmg : d.dmg[Math.min(2, lvl)]) * up.artilleryDmgMul;
    const splashVal = (bdef?.splash ?? d.splash![Math.min(2, lvl)]) * up.artillerySplashMul;
    const rateVal = bdef ? bdef.rate : d.rate[Math.min(2, lvl)];
    const tgt = findTarget(this.x, this.z, rng, false, true, d.minRange);
    this.recoil = Math.max(0, this.recoil - dt * 1.6);
    if (tgt && this.carriage && this.barrel) {
      const dist = Math.hypot(tgt.x - this.x, tgt.z - this.z);
      const T = clamp(dist / 7.2, 0.75, 1.45);
      const q = aimPoint(tgt, T, _ap2);
      const want = Math.atan2(q.x - this.x, q.z - this.z);
      this.gunYaw = angDamp(this.gunYaw, want, 5, dt);
      const aligned = Math.abs(angDiff(this.gunYaw, want)) < 0.12;
      if (aligned && this.cool <= 0) {
        this.cool = rateVal * rr(0.95, 1.08);
        this.recoil = 1;
        this.carriage.updateMatrixWorld(true);
        const mz = _tv.set(0, 0, this.mounts.gunLen! - 0.2).applyMatrix4(this.barrel.matrixWorld);
        const gy = G.B.heightAt(q.x, q.z);
        G.shells.push({ x0: mz.x, y0: mz.y, z0: mz.z, tx: q.x, ty: Math.max(gy, q.y - tgt.hitH) + 0.05, tz: q.z, t: 0, T, dmg: dmgVal, splash: splashVal, tower: this, x: mz.x, y: mz.y, z: mz.z, sm: 0, arc: 1.5 + dist * 0.2 });
        const dx = Math.sin(this.gunYaw);
        const dz = Math.cos(this.gunYaw);
        lightFlash(mz.x, mz.y + 0.2, mz.z, 0xffc880, 420, 0.16, 15);
        fxTimed(5, mz.x + dx * 0.2, mz.y + 0.1, mz.z + dz * 0.2, 1.9, 1.9, 4, 3, 1.6, 1, 0.1);
        fxTimed(3, mz.x + dx * 0.3, mz.y + 0.12, mz.z + dz * 0.3, 0.9, 0.9, 4, 3.2, 2.2, 1, 0.2, { grow: 0.8 });
        for (let i = 0; i < 6; i++) fxSmoke(mz.x + dx * 0.3, mz.y + 0.1, mz.z + dz * 0.3, dx * rr(1, 3.4) + rr(-0.5, 0.5), rr(0.3, 1.2), dz * rr(1, 3.4) + rr(-0.5, 0.5), rr(1.2, 2.4), rr(0.35, 0.6), 0.9, 0.3, 0.29, 0.28, 0.5, { drag: 2.2, rise: 0.2 });
        fxSparks(mz.x + dx * 0.2, mz.y, mz.z + dz * 0.2, 8, 5, 3, 1.8, 0.6, { lo: 0, hi: 0.6 });
        sfx('cannon', this.x, this.z, 1, lvl / 2);
        FX.shake = Math.min(1, FX.shake + 0.12);
      }
    } else this.gunYaw = angDamp(this.gunYaw, this.yaw + Math.sin(G.t * 0.3 + this.idx) * 0.7, 1.2, dt);
    if (this.carriage && this.barrel) {
      this.carriage.rotation.y = this.gunYaw - this.yaw;
      const k = this.recoil;
      this.barrel.position.z = -0.3 * k * k;
      this.barrel.rotation.x = -0.42 - 0.1 * k * k;
      if (this.cool > 0 && this.cool < 1.2 && rnd() < dt * 5) {
        this.carriage.updateMatrixWorld(true);
        const mz = _tv.set(0, 0, this.mounts.gunLen! - 0.2).applyMatrix4(this.barrel.matrixWorld);
        fxSmoke(mz.x, mz.y, mz.z, rr(-0.1, 0.1), rr(0.3, 0.6), rr(-0.1, 0.1), 1.2, 0.18, 0.35, 0.3, 0.3, 0.3, 0.22, { drag: 1 });
      }
    }
  }

  updSpire(dt: number, d: TowerDef, lvl: number): void {
    const up = getUpgradeBonuses(G.upgrades);
    const bdef = this.branch ? BRANCH_DEF[this.branch] : null;
    const spireTr = DATA.towers.baseTraits.spire;
    const rng = bdef ? bdef.range : d.range[Math.min(2, lvl)];
    const rateVal = bdef ? bdef.rate : d.rate[Math.min(2, lvl)];
    const jumpsVal = bdef?.jumps ?? d.jumps![Math.min(2, lvl)];
    const slowVal = (bdef?.traits.slow ?? d.slow![Math.min(2, lvl)]) + up.mageSlowBonus;
    const shredVal = bdef?.traits.minShred !== undefined ? Math.max(bdef.traits.minShred, up.mageShred) : up.mageShred;
    const chainDecay = bdef?.traits.chainDecay ?? spireTr.chainDecay;
    const jumpRadius = bdef?.traits.jumpRadius ?? spireTr.jumpRadius;
    const tgt = findTarget(this.x, this.z, rng, true, true);
    const was = this.charge;
    this.charge = tgt ? Math.min(1, this.charge + dt / rateVal) : Math.max(0, this.charge - dt * 0.25);
    if (was < 0.68 && this.charge >= 0.68 && tgt) sfx('charge', this.x, this.z, 0.5);
    const c = this.charge;
    const pulse = 0.85 + 0.15 * Math.sin(G.t * (6 + c * 20));
    this.spin += dt * (0.8 + c * 5);
    if (this.core) {
      this.core.rotation.y = this.spin;
      this.core.position.y = Math.sin(G.t * 1.6 + this.idx) * 0.05;
    }
    if (this.shards) {
      this.shards.forEach((s, i) => {
        const a = this.spin * 0.7 + i * TAU / this.shards!.length;
        s.position.set(Math.cos(a) * 0.58, Math.sin(a * 1.3) * 0.14 - 0.05, Math.sin(a) * 0.58);
        s.rotation.y = -a * 2;
      });
    }
    if (this.ringG) this.ringG.rotation.y = -this.spin * 0.25;
    const k = (0.9 + 4.5 * c * c) * pulse * this.appear;
    if (this.cmat) this.cmat.color.setRGB(0.28 * k, 0.62 * k, 1.15 * k);
    this.em.I = (d.light[Math.min(2, lvl)] + 70 * c * c) * pulse;
    const cp = this.w(this.mounts.crystal!, _ap);
    FX.add.push(cp.x, cp.y, cp.z, 1.5 + c, 1.5 + c, 0, 0, 0.25, 0.55, 1.0, (0.1 + 0.22 * c) * pulse, 2, 0, 0, 0);
    if (c > 0.5 && rnd() < dt * 14 * c) {
      const a = rnd() * TAU;
      fxBolt([cp.x, cp.y, cp.z], [cp.x + Math.cos(a) * 0.7, cp.y + rr(-0.5, 0.5), cp.z + Math.sin(a) * 0.7], 0.1, [0.45, 0.7, 1.4], 0.035);
    }
    if (c >= 1 && tgt) {
      this.charge = 0;
      let from: Vec3Tuple = [cp.x, cp.y, cp.z];
      let cur: Monster | null = tgt;
      let dmg = (bdef ? bdef.dmg : d.dmg[Math.min(2, lvl)]) * up.mageDmgMul;
      const hit: Monster[] = [];
      for (let j = 0; j < jumpsVal && cur; j++) {
        hit.push(cur);
        const to: Vec3Tuple = [cur.x, cur.y + cur.hitH, cur.z];
        const boltCol: Vec3Tuple = this.branch === 'sorcerer' ? [1.1, 0.55, 1.7] : [0.5, 0.78, 1.6];
        fxBolt(from, to, 0.26 - j * 0.015, boltCol, 0.1 - j * 0.008);
        fxSparks(to[0], to[1], to[2], 5, 3.5, 1.2, 2, 4, { grav: 3, size: 0.06 });
        fxTimed(2, to[0], to[1], to[2], 1.6, 1.6, 0.5, 0.9, 2, 0.7, 0.16);
        const cx = cur.x;
        const cz = cur.z;
        slowMonster(cur, slowVal, d.slowT![Math.min(2, lvl)]);
        const arcTr = bdef?.traits;
        if (this.branch === 'arcane' && arcTr?.teleportChance && !cur.def.boss && !cur.fly && rnd() < arcTr.teleportChance) {
          cur.s = Math.max(G.B.cave.s + 2.0, cur.s - (arcTr.teleportBack ?? 5.5));
          fxTimed(4, cx, cur.y + 0.15, cz, 2.2, 2.2, 0.6, 1.2, 2.5, 0.85, 0.4, { ground: true });
        }
        hitMonster(cur, dmg, 'bolt', 0, 0, this, { dmgType: 'magic', shred: shredVal });
        dmg *= chainDecay;
        from = to;
        let nb: Monster | null = null;
        let nd = jumpRadius * jumpRadius;
        for (const m of G.mons) {
          if (m.dead || m.hp <= 0 || !m.vis || hit.includes(m)) continue;
          const dd = dist2(cx, cz, m.x, m.z);
          if (dd < nd) {
            nd = dd;
            nb = m;
          }
        }
        cur = nb;
      }
      lightFlash(tgt.x, tgt.y + 1.2, tgt.z, 0x9fd0ff, 520, 0.22, 16);
      lightFlash(cp.x, cp.y, cp.z, 0x9fd0ff, 300, 0.18, 12);
      sfx('zap', this.x, this.z, 1, Math.min(2, lvl) / 2);
      FX.shake = Math.min(1, FX.shake + 0.08);
    }
  }

  updTesla(_dt: number): void {
    const up = getUpgradeBonuses(G.upgrades);
    const bdef = BRANCH_DEF.tesla;
    const chainDecay = bdef.traits.chainDecay ?? 0.82;
    const jumpRadius = bdef.traits.jumpRadius ?? 3.6;
    const tgt = findTarget(this.x, this.z, bdef.range, true, true);
    if (this.cool <= 0 && tgt) {
      this.cool = bdef.rate * rr(0.92, 1.08);
      const cpY = this.y + 2.7;
      let from: Vec3Tuple = [this.x, cpY, this.z];
      let cur: Monster | null = tgt;
      let dmg = bdef.dmg * up.artilleryDmgMul;
      const hit: Monster[] = [];
      for (let j = 0; j < (bdef.jumps || 5) && cur; j++) {
        hit.push(cur);
        const to: Vec3Tuple = [cur.x, cur.y + cur.hitH, cur.z];
        fxBolt(from, to, 0.28, [0.45, 1.35, 2.1], 0.1);
        fxSparks(to[0], to[1], to[2], 6, 4.0, 0.9, 2.0, 3.0, { grav: 3, size: 0.065 });
        const cx = cur.x;
        const cz = cur.z;
        hitMonster(cur, dmg, 'zap', 0, 0, this, { dmgType: 'magic' });
        dmg *= chainDecay;
        from = to;
        let nb: Monster | null = null;
        let nd = jumpRadius * jumpRadius;
        for (const m of G.mons) {
          if (m.dead || m.hp <= 0 || !m.vis || hit.includes(m)) continue;
          const dd = dist2(cx, cz, m.x, m.z);
          if (dd < nd) {
            nd = dd;
            nb = m;
          }
        }
        cur = nb;
      }
      lightFlash(this.x, cpY, this.z, 0x6ce8ff, 380, 0.24, 15);
      sfx('zap', this.x, this.z, 1.05, 0.8);
      FX.shake = Math.min(1, FX.shake + 0.1);
    }
  }

  updGuard(dt: number, d: TowerDef, lvl: number): void {
    const up = getUpgradeBonuses(G.upgrades);
    const bdef = this.branch ? BRANCH_DEF[this.branch] : null;
    for (let i = this.men.length - 1; i >= 0; i--) if (this.men[i].gone) this.men.splice(i, 1);
    const maxMen = bdef?.n ?? d.n![Math.min(2, lvl)];
    if (this.men.length < maxMen) {
      this.respawn -= dt;
      if (this.respawn <= 0) {
        const fm = DATA.combat.footman;
        this.respawn = (this.men.length === 0 && G.t < fm.respawnEarlyT ? fm.respawnEarlyCd : d.rate[Math.min(2, lvl)]) * up.barracksRespawnMul;
        spawnFootman(this);
      }
    }
  }

  setRally(wx: number, wz: number): void {
    const B = G.B;
    const step = B.L / Math.max(1, B.n - 1);
    let bestS = this.rallyS;
    let bestD2 = Infinity;
    const r2 = this.range * this.range;
    for (let i = 0; i < B.n; i++) {
      const px = B.px[i];
      const pz = B.pz[i];
      if (dist2(px, pz, this.x, this.z) > r2) continue;
      const d2 = dist2(px, pz, wx, wz);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestS = i * step;
      }
    }
    if (bestD2 === Infinity) {
      const near = pathNear(B, wx, wz, this.rallyS, B.n);
      bestS = near.s;
    }
    this.rallyS = clamp(bestS, B.cave.s + 1.2, B.L - 1.2);
    const rp = pathAt(B, this.rallyS, _ap);
    this.rallyX = rp.x;
    this.rallyZ = rp.z;
    for (const f of this.men) {
      f.rallyS = this.rallyS;
      if (f.target && Math.abs(f.target.s - this.rallyS) > 3.2) {
        if (f.target.foe === f) f.target.foe = null;
        f.target.men = Math.max(0, f.target.men - 1);
        f.target = null;
      }
    }
    fxTimed(4, rp.x, rp.y + 0.12, rp.z, 1.6, 1.6, 0.45, 1.35, 2.2, 0.8, 0.45, { ground: true });
    sfx('buildDone', rp.x, rp.z, 0.78, 0.7);
  }

  dispose(): void {
    this.alive = false;
    this.em.alive = false;
    LT.emitters[this.idx] = null;
    this.clearModel(false);
    R.scene.remove(this.group);
    this.pad.tower = null;
  }
}

export function shootArrow(
  x: number,
  y: number,
  z: number,
  m: Monster,
  dmg: number,
  tower: TowerEntity,
  opts?: { dmgType?: DamageType; pierce?: number; shred?: number; crit?: boolean }
): void {
  const dist = Math.hypot(m.x - x, m.z - z);
  const T = clamp(dist / 14, 0.22, 0.62);
  const q = aimPoint(m, T, _ap2);
  G.arrows.push({
    x0: x,
    y0: y,
    z0: z,
    tx: q.x,
    ty: q.y,
    tz: q.z,
    t: 0,
    T,
    m,
    dmg,
    tower,
    x,
    y,
    z,
    dx: 0,
    dy: 0,
    dz: 1,
    arc: 0.25 + dist * 0.07,
    dmgType: opts?.dmgType,
    pierce: opts?.pierce,
    shred: opts?.shred,
    crit: opts?.crit,
    alive: true,
    lI: 22,
    lCol: 0xff9040,
    lx: x,
    ly: y,
    lz: z,
    lseed: rnd() * 9,
    ember: 0,
  });
}

export function arrowMatrix(x: number, y: number, z: number, dx: number, dy: number, dz: number): THREE.Matrix4 {
  _tq.setFromUnitVectors(_tz, _tv.set(dx, dy, dz).normalize());
  return _tm.compose(_tv.set(x, y, z), _tq, _ts.set(1, 1, 1));
}

export function updateProjectiles(dt: number): void {
  const A = G.arrows;
  const B = G.B;
  for (let i = A.length - 1; i >= 0; i--) {
    const a = A[i];
    a.t += dt;
    const u = Math.min(1, a.t / a.T);
    const m = a.m;
    if (m && !m.dead && m.hp > 0) {
      const q = aimPoint(m, Math.max(0, a.T - a.t), _ap2);
      const k = Math.min(1, dt * 9);
      a.tx = lerp(a.tx, q.x, k);
      a.ty = lerp(a.ty, q.y, k);
      a.tz = lerp(a.tz, q.z, k);
    }
    const px = a.x;
    const py = a.y;
    const pz = a.z;
    a.x = lerp(a.x0, a.tx, u);
    a.z = lerp(a.z0, a.tz, u);
    a.y = lerp(a.y0, a.ty, u) + a.arc * 4 * u * (1 - u);
    const dx = a.x - px;
    const dy = a.y - py;
    const dz = a.z - pz;
    const l = Math.hypot(dx, dy, dz) || 1;
    a.dx = dx / l;
    a.dy = dy / l;
    a.dz = dz / l;
    a.lx = a.x;
    a.ly = a.y;
    a.lz = a.z;
    KIT.arrow.put(arrowMatrix(a.x, a.y, a.z, a.dx, a.dy, a.dz), 0, null);
    const hx = a.x + a.dx * 0.25;
    const hy = a.y + a.dy * 0.25;
    const hz = a.z + a.dz * 0.25;
    FX.segs.push(hx, hy, hz, 0.055, hx - a.dx * 0.95, hy - a.dy * 0.95, hz - a.dz * 0.95, 0.0, 2.6, 1.05, 0.25, 0.85);
    FX.add.push(hx, hy, hz, 0.3, 0.3, 0, 0, 3.6, 1.9, 0.5, 1, 0, 0, 0, 0);
    FX.add.push(hx, hy, hz, 1.0, 1.0, 0, 0, 1, 0.45, 0.12, 0.22, 2, 0, 0, 0);
    a.ember += dt * 26;
    while (a.ember > 1) {
      a.ember -= 1;
      fxPart(hx, hy, hz, rr(-0.4, 0.4), rr(-0.1, 0.6), rr(-0.4, 0.4), rr(0.25, 0.6), 0.05, 2.6, 1.1, 0.2, { drag: 1.5, rise: 0.6 });
    }
    if (u >= 1) {
      a.alive = false;
      swapRemove(A, i);
      if (m && !m.dead && m.hp > 0 && dist2(a.tx, a.tz, m.x, m.z) < 1.0) {
        fxSparks(a.x, a.y, a.z, 5, 3, 3, 1.5, 0.4, { size: 0.055, grav: 6 });
        fxTimed(2, a.x, a.y, a.z, 0.9, 0.9, 1.6, 0.8, 0.25, 0.8, 0.12);
        sfx('arrowHit', a.x, a.z, 0.55, rnd());
        hitMonster(m, a.dmg, 'arrow', a.dx, a.dz, a.tower, {
          dmgType: a.dmgType ?? 'physical',
          pierce: a.pierce,
          shred: a.shred,
          crit: a.crit,
        });
        if (a.tower && 'branch' in a.tower && a.tower.branch === 'ranger') {
          const rt = BRANCH_DEF.ranger.traits;
          m.poisonT = Math.max(m.poisonT, rt.poisonDur ?? 3.2);
          m.poisonDps = Math.max(m.poisonDps, rt.poisonDps ?? 9);
          if (!m.def.boss && rnd() < (rt.rootChance ?? 0.18)) m.rootT = Math.max(m.rootT, rt.rootDur ?? 1.6);
        }
      } else if (!m || !m.fly) {
        const gy = B.heightAt(a.x, a.z);
        G.stuck.push({ x: a.x, y: gy + 0.12, z: a.z, dx: a.dx, dy: Math.min(-0.5, a.dy), dz: a.dz, life: 3.2 });
        fxSparks(a.x, gy + 0.1, a.z, 3, 2, 3, 1.5, 0.4, { size: 0.05 });
      }
    }
  }
  const St = G.stuck;
  for (let i = St.length - 1; i >= 0; i--) {
    const s = St[i];
    s.life -= dt;
    if (s.life <= 0) {
      swapRemove(St, i);
      continue;
    }
    KIT.arrow.put(arrowMatrix(s.x, s.y - Math.max(0, 0.5 - s.life) * 0.5, s.z, s.dx, s.dy, s.dz), 0, null);
    if (s.life > 1.4) {
      FX.add.push(s.x - s.dx * 0.25, s.y - s.dy * 0.25 + 0.04, s.z - s.dz * 0.25, 0.2, 0.2, 0, 0, 3, 1.4, 0.3, Math.min(1, s.life - 1.4), 0, 0, 0, 0);
      if (rnd() < dt * 5) fxPart(s.x, s.y + 0.1, s.z, rr(-0.1, 0.1), rr(0.4, 0.9), rr(-0.1, 0.1), 0.6, 0.045, 2.4, 1, 0.2, { drag: 0.5, wob: 1 });
    }
  }
  const Sh = G.shells;
  for (let i = Sh.length - 1; i >= 0; i--) {
    const s = Sh[i];
    s.t += dt;
    const u = Math.min(1, s.t / s.T);
    s.x = lerp(s.x0, s.tx, u);
    s.z = lerp(s.z0, s.tz, u);
    s.y = lerp(s.y0, s.ty, u) + s.arc * 4 * u * (1 - u);
    _tm.compose(_tv.set(s.x, s.y, s.z), _tq.setFromAxisAngle(_tz, s.t * 9), _ts.set(1, 1, 1));
    KIT.shell.put(_tm, 0, null);
    FX.add.push(s.x, s.y + 0.1, s.z, 0.3, 0.3, 0, 0, 3.2, 1.5, 0.3, 1, 0, 0, 0, 0);
    s.sm += dt * 30;
    while (s.sm > 1) {
      s.sm -= 1;
      fxSmoke(s.x, s.y, s.z, rr(-0.1, 0.1), rr(0, 0.2), rr(-0.1, 0.1), rr(0.5, 0.9), 0.16, 0.3, 0.26, 0.25, 0.25, 0.32, { drag: 1 });
      if (rnd() < 0.5) fxPart(s.x, s.y, s.z, rr(-0.5, 0.5), rr(-0.2, 0.5), rr(-0.5, 0.5), 0.4, 0.05, 2.5, 1.1, 0.2, { grav: 2 });
    }
    if (u >= 1) {
      swapRemove(Sh, i);
      explodeAt(s.tx, s.ty, s.tz, s.dmg, s.splash, s.tower);
    }
  }
}

export function explodeAt(x: number, y: number, z: number, dmg: number, splash: number, tower: TowerEntity): void {
  const sc = splash / 1.7;
  fxExplosion(x, y, z, sc);
  FX.decals?.add(G.B.heightAt, x, z, splash * 1.2, 0.016, 0.013, 0.011, 0.85, 45);
  sfx('explode', x, z, 1, clamp(sc - 0.6, 0, 1));
  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || m.fly || !m.vis) continue;
    const d = Math.hypot(m.x - x, m.z - z);
    if (d > splash + m.rad) continue;
    const k = lerp(1, DATA.combat.explosionMinFalloff, sat(d / splash));
    const l = d || 1;
    hitMonster(m, dmg * k, 'blast', (m.x - x) / l, (m.z - z) / l, tower, { dmgType: 'physical' });
  }
  for (let i = 0; i < 5; i++) {
    _tm.compose(_tv.set(x + rr(-0.3, 0.3), y + 0.2, z + rr(-0.3, 0.3)), _tq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize(), _ts.set(0.6, 0.6, 0.6));
    addDebris(KIT.rubble, _tm, [0.5, 0.45, 0.4], rr(-3, 3), rr(3, 6), rr(-3, 3), rr(4, 10), rr(1.6, 2.6));
  }
  if (tower && 'branch' in tower && tower.branch === 'bertha') {
    const bt = BRANCH_DEF.bertha.traits;
    const clusterCount = bt.clusterCount ?? 3;
    const clusterOffset = bt.clusterOffset ?? 1.9;
    const clusterRadiusSq = bt.clusterRadiusSq ?? 2.4;
    const clusterDmgMul = bt.clusterDmgMul ?? 0.35;
    for (let c = 0; c < clusterCount; c++) {
      const a = (c / clusterCount) * TAU + rr(-0.3, 0.3);
      const bx = x + Math.cos(a) * clusterOffset;
      const bz = z + Math.sin(a) * clusterOffset;
      const by = G.B.heightAt(bx, bz);
      fxExplosion(bx, by + 0.2, bz, 0.72);
      for (const m of G.mons) {
        if (m.dead || m.hp <= 0 || m.fly || !m.vis) continue;
        if (dist2(m.x, m.z, bx, bz) <= clusterRadiusSq) {
          hitMonster(m, dmg * clusterDmgMul, 'blast', (m.x - bx) * 0.5, (m.z - bz) * 0.5, tower, { dmgType: 'physical' });
        }
      }
    }
  }
}
