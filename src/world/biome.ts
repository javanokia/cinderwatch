import * as THREE from 'three';
import { C } from '@/core/util';
import type { BiomeConfig, ColorTuple } from '@/core/types';
import { COL, SH } from '@/render/gfx';
import { R } from '@/render/post';
import { FX, LT } from '@/render/fx';
import { WX, setWeather } from '@/render/weather';
import { DATA } from '@/data';
import { MAT } from './terrain';

const COL0: Record<string, ColorTuple> = Object.assign({}, COL);

export const BIOMES: BiomeConfig[] = [
  {
    key: 'ashen',
    col: {
      grass: 0x629644,
      grassD: 0x497634,
      moss: 0x56863c,
      tuftA: 0x689a44,
      tuftB: 0xa4bc58,
      leaf: 0x447434,
      leafL: 0x72a246,
    },
    strata: [0xa69884, 0x585c68, 0x827060, 0x9096a4, 0x886852, 0x646876, 0xb2a694, 0x6e5e50],
    hemi: [0xb4dcff, 0x5c6d44, 1.55],
    moon: [0xfff2d6, 2.2],
    fill: [0x7eb4ea, 0.52],
    moonPos: [16, 44, -32],
    clear: [0.09, 0.145, 0.22],
    mistAmb: [0.35, 0.48, 0.62],
    mist: [-1.2, 0.45, 0.32, 0.22],
    sky: [0.1, 0.19, 0.34],
    lift: [0.018, 0.024, 0.032],
    sat: 1.08,
    expo: 0.92,
    sprAmb: [0.22, 0.26, 0.3],
    cover: [0, 0.55, 0.3, 0.5],
    coverCol: [1, 1, 1],
    coverP: [0.7, 0.6, 0, 0],
    wat: [0, 1, 1, 0],
    watA: [0.06, 0.2, 0.3],
    watB: [0.34, 0.56, 0.72],
    fall: [0, 1, 1, 0],
    fallA: [0.09, 0.22, 0.34],
    fallB: [0.45, 0.65, 0.8],
    spray: 'water',
    relief: [1.7, 0.5, 1, 0],
    puddles: 9,
    ponds: 1,
    sway: 1,
    wind: 1,
    beacon: 0.35,
    wx: {
      n: [0.04, 0],
      velA: [0.35, -0.1, 0.18],
      swayA: [0.5, 0.5],
      sizeA: [0.03, 0.05],
      colA: [0.88, 0.92, 0.78, 1],
      alA: [0.45, 0, 0],
      yA: [-1, 9],
      velB: [0, 0, 0],
      swayB: [0, 0],
      sizeB: [0.05, 0.05],
      colB: [1, 1, 1, 1],
      alB: [0, 0, 0],
      yB: [0, 1],
      amb: [0.28, 0.34, 0.4],
    },
    ...DATA.waves.biomeSpawns.ashen,
    tints: { wisp: [0.75, 0.6, 1.3] },
    wispHex: 0xb090ff,
    trees: [['tree', 13, 2.6, 4.6]],
    stumps: 6,
    rocks: 70,
    tufts: 320,
    webs: 4,
  },
  {
    key: 'frost',
    col: {
      stone: 0x6f7b90,
      stoneD: 0x454e60,
      stoneL: 0x9aa7b8,
      earth: 0x4b4a50,
      earthD: 0x2f3038,
      grass: 0x5a6068,
      grassD: 0x40454e,
      moss: 0x55606a,
      road: 0x7a808c,
      roadD: 0x555a66,
      mud: 0x3a3e48,
      bark: 0x2e2a2a,
      tuftA: 0x6f7a80,
      tuftB: 0xa9b4bc,
      leaf: 0x1d382f,
      leafL: 0x2c4f42,
    },
    strata: [0x8d9ab0, 0x4b5468, 0x6f7a90, 0xafc2d8, 0x5c667c, 0x7a8aa4, 0xc4d4e4, 0x586274],
    hemi: [0xd0eaff, 0x6c809c, 1.5],
    moon: [0xfffaf0, 2.0],
    fill: [0x88b4e4, 0.48],
    moonPos: [16, 42, -34],
    clear: [0.11, 0.17, 0.26],
    mistAmb: [0.38, 0.48, 0.62],
    mist: [-1.1, 0.5, 0.36, 0.24],
    sky: [0.2, 0.32, 0.5],
    lift: [0.02, 0.026, 0.04],
    sat: 1.04,
    expo: 0.86,
    sprAmb: [0.26, 0.32, 0.4],
    cover: [1, 0.5, 0.34, 0.8],
    coverCol: [0.58, 0.65, 0.76],
    coverP: [0.74, 0.85, 0.32, 0],
    wat: [1, 0, 0.3, 0.35],
    watA: [0.09, 0.22, 0.34],
    watB: [0.54, 0.68, 0.8],
    fall: [1, 0, 0.96, 0],
    fallA: [0.18, 0.3, 0.44],
    fallB: [0.58, 0.72, 0.86],
    spray: 'none',
    relief: [1.5, 0.4, 1.15, 0],
    puddles: 8,
    ponds: 2,
    sway: 0.8,
    wind: 1.25,
    beacon: 0.35,
    wx: {
      n: [0.68, 0.16],
      velA: [0.55, -1.5, 0.3],
      swayA: [0.28, 1.1],
      sizeA: [0.055, 0.1],
      colA: [1, 1.05, 1.15, 1],
      alA: [0.95, 0, 0.12],
      yA: [-3, 15],
      velB: [2.6, -1.1, 1.3],
      swayB: [0.5, 1.6],
      sizeB: [0.035, 0.06],
      colB: [0.95, 1, 1.1, 1],
      alB: [0.6, 0, 0.5],
      yB: [-2, 9],
      amb: [0.4, 0.48, 0.62],
    },
    ...DATA.waves.biomeSpawns.frost,
    tints: {
      wolf: [1.9, 2.0, 2.2],
      golem: [0.8, 1.05, 1.5],
      wisp: [0.5, 0.9, 1.5],
      gargoyle: [0.9, 1.1, 1.4],
      toad: [0.8, 1.1, 1.4],
      brute: [1.3, 1.25, 3.0],
    },
    wispHex: 0x80c0ff,
    trees: [
      ['pine', 17, 2.8, 5.4],
      ['tree', 4, 2.6, 4.2],
    ],
    stumps: 4,
    rocks: 52,
    tufts: 110,
    webs: 0,
  },
  {
    key: 'fen',
    col: {
      stone: 0x5c6858,
      stoneD: 0x384234,
      stoneL: 0x84907a,
      earth: 0x3b3a28,
      earthD: 0x24261a,
      grass: 0x40582c,
      grassD: 0x2c3e22,
      moss: 0x4c682e,
      road: 0x6c6a56,
      roadD: 0x48483a,
      mud: 0x2a281c,
      bark: 0x2c2820,
      tuftA: 0x486a30,
      tuftB: 0x7a8a40,
      leaf: 0x2a4626,
      leafL: 0x4c6c34,
    },
    strata: [0x6e7256, 0x424b3a, 0x625642, 0x7e8a70, 0x524634, 0x5a6a4c, 0x8e9270, 0x464e3c],
    hemi: [0xa8e6c8, 0x425c36, 1.48],
    moon: [0xf4ffd8, 1.95],
    fill: [0x66b89c, 0.46],
    moonPos: [10, 46, -32],
    clear: [0.065, 0.13, 0.11],
    mistAmb: [0.22, 0.38, 0.3],
    mist: [-0.8, 0.6, 0.48, 0.22],
    sky: [0.12, 0.28, 0.22],
    lift: [0.014, 0.026, 0.02],
    sat: 1.06,
    expo: 0.94,
    sprAmb: [0.18, 0.28, 0.22],
    cover: [0.85, 0.8, 1.1, 0.55],
    coverCol: [0.14, 0.22, 0.09],
    coverP: [0.92, 0.3, 0.4, 0],
    wat: [3, 0.3, 0.55, 0],
    watA: [0.04, 0.12, 0.06],
    watB: [0.18, 0.34, 0.12],
    fall: [0, 0.8, 0.9, 0],
    fallA: [0.06, 0.16, 0.1],
    fallB: [0.26, 0.42, 0.3],
    spray: 'water',
    relief: [1.0, 0.3, 0.7, 0],
    puddles: 15,
    ponds: 4,
    sway: 0.6,
    wind: 0.7,
    beacon: 0.35,
    wx: {
      n: [0.045, 0.09],
      velA: [0.12, 0.02, 0.08],
      swayA: [1.3, 0.45],
      sizeA: [0.05, 0.085],
      colA: [1.3, 1.9, 0.4, 0],
      alA: [1, 1.3, 0],
      yA: [0.3, 3.4],
      velB: [0.2, -0.07, 0.12],
      swayB: [0.6, 0.4],
      sizeB: [0.03, 0.05],
      colB: [0.7, 0.95, 0.7, 1],
      alB: [0.5, 0, 0],
      yB: [-1, 7],
      amb: [0.09, 0.2, 0.15],
    },
    ...DATA.waves.biomeSpawns.fen,
    tints: {
      golem: [0.75, 1.0, 0.6],
      wisp: [0.5, 1.4, 0.7],
      wolf: [0.7, 0.75, 0.6],
      gargoyle: [0.8, 1, 0.8],
    },
    wispHex: 0x70ffa0,
    trees: [
      ['willow', 9, 3.0, 4.6],
      ['tree', 5, 2.6, 4.4],
    ],
    stumps: 8,
    rocks: 42,
    tufts: 420,
    webs: 3,
  },
  {
    key: 'ember',
    col: {
      stone: 0x403c42,
      stoneD: 0x242228,
      stoneL: 0x5e5a62,
      earth: 0x2e2728,
      earthD: 0x1c1819,
      grass: 0x3a2f2c,
      grassD: 0x261e1c,
      moss: 0x3a3230,
      road: 0x5e5652,
      roadD: 0x3c3634,
      mud: 0x1e1716,
      bark: 0x15110f,
      tuftA: 0x3a2c24,
      tuftB: 0x6a4a30,
    },
    strata: [0x504a52, 0x2c2932, 0x743c30, 0x3c3640, 0x8a4c32, 0x36323a, 0x605a68, 0x462824],
    hemi: [0xa68cb8, 0x522a1e, 1.45],
    moon: [0xffd2a8, 1.85],
    fill: [0xe07040, 0.38],
    moonPos: [18, 40, -32],
    clear: [0.11, 0.055, 0.06],
    mistAmb: [0.24, 0.14, 0.12],
    mist: [-1.0, 0.5, 0.45, 0.18],
    sky: [0.14, 0.05, 0.04],
    lift: [0.026, 0.015, 0.016],
    sat: 1.08,
    expo: 0.96,
    sprAmb: [0.22, 0.14, 0.12],
    cover: [0.8, 0.74, 1.0, 0.6],
    coverCol: [0.16, 0.14, 0.15],
    coverP: [0.97, 0.4, 0.4, 0],
    wat: [2, 1, 1.5, 0.5],
    watA: [0.28, 0.04, 0.005],
    watB: [0.05, 0.04, 0.045],
    fall: [2, 0.45, 1.2, 0],
    fallA: [2.1, 0.56, 0.07],
    fallB: [0.2, 0.02, 0.008],
    spray: 'lava',
    relief: [1.9, 0.7, 1.1, 0],
    puddles: 0,
    ponds: 2,
    sway: 0.7,
    wind: 0.9,
    beacon: 0.45,
    bankGlow: 1,
    vein: 1,
    wx: {
      n: [0.26, 0.12],
      velA: [0.3, -0.42, 0.16],
      swayA: [0.5, 0.7],
      sizeA: [0.035, 0.07],
      colA: [0.3, 0.28, 0.3, 1],
      alA: [0.85, 0, 0],
      yA: [-3, 14],
      velB: [0.2, 0.85, 0.12],
      swayB: [0.7, 0.9],
      sizeB: [0.03, 0.05],
      colB: [2.6, 0.9, 0.14, 0],
      alB: [1, 2.2, 0.3],
      yB: [-2, 10],
      amb: [0.5, 0.3, 0.26],
    },
    ...DATA.waves.biomeSpawns.ember,
    tints: {
      golem: [1.5, 0.5, 0.26],
      wolf: [0.75, 0.45, 0.4],
      wisp: [1.5, 0.6, 0.2],
      gargoyle: [1.2, 0.7, 0.6],
      toad: [1.2, 0.7, 0.5],
    },
    wispHex: 0xff8030,
    trees: [['charred', 11, 2.6, 4.4]],
    stumps: 4,
    rocks: 80,
    tufts: 40,
    webs: 0,
  },
  {
    key: 'dunes',
    col: {
      stone: 0xb08e6c,
      stoneD: 0x7a5c48,
      stoneL: 0xd4b48c,
      earth: 0xa88c66,
      earthD: 0x7c6448,
      grass: 0xbca27a,
      grassD: 0x927856,
      moss: 0x7a7444,
      road: 0xa89478,
      roadD: 0x786652,
      mud: 0x64503a,
      bark: 0x4c3a28,
      tuftA: 0x8a8048,
      tuftB: 0xc0a860,
      leaf: 0x38582e,
      leafL: 0x66863e,
    },
    strata: [0xc6946c, 0x9c6a4e, 0xe0bc8c, 0x845844, 0xd4a674, 0xaa7858, 0xecd4a8, 0x90644c],
    hemi: [0xc2dfff, 0x94724a, 1.55],
    moon: [0xfff0c8, 2.15],
    fill: [0x6cb8c4, 0.48],
    moonPos: [26, 28, -34],
    clear: [0.14, 0.12, 0.16],
    mistAmb: [0.36, 0.32, 0.3],
    mist: [-1.1, 0.4, 0.25, 0.2],
    sky: [0.22, 0.24, 0.34],
    lift: [0.02, 0.018, 0.026],
    sat: 1.08,
    expo: 0.86,
    sprAmb: [0.28, 0.24, 0.22],
    cover: [0.9, 0.76, 0.9, 0.6],
    coverCol: [0.54, 0.44, 0.3],
    coverP: [0.95, 0.5, 0.25, 0.05],
    wat: [0, 1, 1, 0],
    watA: [0.05, 0.22, 0.24],
    watB: [0.42, 0.64, 0.66],
    fall: [0, 1, 1, 0],
    fallA: [0.08, 0.26, 0.3],
    fallB: [0.38, 0.6, 0.64],
    spray: 'water',
    relief: [1.4, 0.25, 0.8, 0.55],
    puddles: 0,
    ponds: 2,
    sway: 1.3,
    wind: 1.2,
    beacon: 0.35,
    wx: {
      n: [0.1, 0.22],
      velA: [0.5, -0.05, 0.25],
      swayA: [0.6, 0.5],
      sizeA: [0.03, 0.05],
      colA: [0.95, 0.78, 0.6, 1],
      alA: [0.5, 0, 0],
      yA: [-1, 8],
      velB: [4.2, -0.1, 1.9],
      swayB: [0.25, 1.2],
      sizeB: [0.025, 0.045],
      colB: [0.9, 0.72, 0.55, 1],
      alB: [0.42, 0, 0.9],
      yB: [-0.5, 4.5],
      amb: [0.3, 0.22, 0.3],
    },
    ...DATA.waves.biomeSpawns.dunes,
    tints: {
      golem: [1.5, 1.1, 0.72],
      wolf: [1.5, 1.2, 0.8],
      wisp: [1.4, 1.0, 0.4],
      gargoyle: [1.5, 1.2, 0.9],
      toad: [1.3, 1.1, 0.7],
    },
    wispHex: 0xffc060,
    trees: [
      ['palm', 9, 3.0, 4.6],
      ['tree', 2, 2.4, 3.4],
    ],
    stumps: 2,
    rocks: 44,
    tufts: 150,
    webs: 0,
  },
];

export const BIOME = { start: 0 };

export function biomeFor(index: number): BiomeConfig {
  return BIOMES[(((BIOME.start + index) % BIOMES.length) + BIOMES.length) % BIOMES.length];
}

export function applyBiomePalette(b: BiomeConfig): void {
  Object.assign(COL, COL0);
  for (const k in b.col) COL[k] = C(b.col[k]);
}

interface LookValues {
  hs: ColorTuple;
  hg: ColorTuple;
  hi: [number];
  mc: ColorTuple;
  mi: [number];
  fc: ColorTuple;
  fi: [number];
  clear: ColorTuple;
  mAmb: ColorTuple;
  mist: [number, number, number, number];
  sky: ColorTuple;
  lift: ColorTuple;
  grade: [number, number];
  amb: ColorTuple;
  wamb: ColorTuple;
}

const LOOK: { cur: LookValues | null; to: LookValues | null; bio: BiomeConfig | null } = {
  cur: null,
  to: null,
  bio: null,
};

function lookOf(b: BiomeConfig): LookValues {
  return {
    hs: C(b.hemi[0]),
    hg: C(b.hemi[1]),
    hi: [b.hemi[2]],
    mc: C(b.moon[0]),
    mi: [b.moon[1]],
    fc: C(b.fill[0]),
    fi: [b.fill[1]],
    clear: b.clear.slice() as ColorTuple,
    mAmb: b.mistAmb.slice() as ColorTuple,
    mist: b.mist.slice() as [number, number, number, number],
    sky: b.sky.slice() as ColorTuple,
    lift: b.lift.slice() as ColorTuple,
    grade: [b.sat, b.expo],
    amb: b.sprAmb.slice() as ColorTuple,
    wamb: b.wx.amb.slice() as ColorTuple,
  };
}

const _lc = new THREE.Color();
function applyLook(L: LookValues): void {
  LT.hemi.color.setRGB(L.hs[0], L.hs[1], L.hs[2]);
  LT.hemi.groundColor.setRGB(L.hg[0], L.hg[1], L.hg[2]);
  LT.hemi.intensity = L.hi[0];
  LT.moon.color.setRGB(L.mc[0], L.mc[1], L.mc[2]);
  LT.moon.intensity = L.mi[0];
  LT.fill.color.setRGB(L.fc[0], L.fc[1], L.fc[2]);
  LT.fill.intensity = L.fi[0];
  R.renderer.setClearColor(_lc.setRGB(L.clear[0], L.clear[1], L.clear[2]), 1);
  const a = R.mats.atmo.uniforms;
  const c = R.mats.comp.uniforms;
  a.uMistAmb.value.set(L.mAmb[0], L.mAmb[1], L.mAmb[2]);
  a.uMist.value.set(L.mist[0], L.mist[1], L.mist[2], L.mist[3]);
  SH.uSky.value.setRGB(L.sky[0], L.sky[1], L.sky[2]);
  c.uLift.value.set(L.lift[0], L.lift[1], L.lift[2]);
  c.uGrade.value.y = L.grade[0];
  R.exposure = L.grade[1];
  (FX.alpha.mesh.material as THREE.ShaderMaterial).uniforms.uAmb.value.set(
    L.amb[0],
    L.amb[1],
    L.amb[2]
  );
  WX.u.uAmb.value.set(L.wamb[0], L.wamb[1], L.wamb[2]);
}

export function setBiomeLook(
  B: { bio: BiomeConfig; mirrored: boolean },
  instant: boolean
): void {
  const b = B.bio;
  LOOK.bio = b;
  LOOK.to = lookOf(b);
  if (instant || !LOOK.cur) LOOK.cur = lookOf(b);
  SH.uCover.value.fromArray(b.cover);
  SH.uCoverCol.value.fromArray(b.coverCol);
  SH.uCoverP.value.fromArray(b.coverP);
  SH.uWat.value.fromArray(b.wat);
  SH.uWatA.value.fromArray(b.watA);
  SH.uWatB.value.fromArray(b.watB);
  SH.uWind.value = b.sway;
  const f = (MAT.fall as THREE.ShaderMaterial).uniforms;
  f.uFP.value.fromArray(b.fall);
  f.uFA.value.fromArray(b.fallA);
  f.uFB.value.fromArray(b.fallB);
  setWeather(b.wx, instant);
  const m = B.mirrored;
  const p = b.moonPos;
  LT.moon.position.set(m ? p[2] : p[0], p[1], m ? p[0] : p[2]);
  LT.moon.target.position.set(0, 0, 0);
  applyLook(LOOK.cur);
}

export function updateBiomeLook(dt: number): void {
  if (!LOOK.cur || !LOOK.to) return;
  const k = 1 - Math.exp(-dt * 1.6);
  const a = LOOK.cur;
  const b = LOOK.to;
  for (const key of Object.keys(a) as Array<keyof LookValues>) {
    const x = a[key] as number[];
    const y = b[key] as number[];
    for (let i = 0; i < x.length; i++) x[i] += (y[i] - x[i]) * k;
  }
  applyLook(a);
  WX.fade = Math.min(1, WX.fade + dt * 0.5);
  WX.u.uFade.value = WX.fade;
}
