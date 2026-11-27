import * as THREE from 'three';
import type { ColorTuple, Rng } from './types';

export const PI = Math.PI;
export const TAU = Math.PI * 2;
export const HPI = Math.PI / 2;

export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (a: number, b: number, l: number, dt: number): number =>
  b + (a - b) * Math.exp(-l * dt);
export const easeOut = (t: number): number => 1 - Math.pow(1 - sat(t), 3);
export const easeIn = (t: number): number => {
  t = sat(t);
  return t * t * t;
};
export const easeInOut = (t: number): number => {
  t = sat(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeOutBack = (t: number): number => {
  t = sat(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export function angDiff(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > PI) d -= TAU;
  if (d < -PI) d += TAU;
  return d;
}

export function angDamp(a: number, b: number, l: number, dt: number): number {
  return a + angDiff(a, b) * (1 - Math.exp(-l * dt));
}

export function makeRng(seed: number): Rng {
  let s = seed >>> 0 || 1;
  const f = (() => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Rng;
  f.range = (a: number, b: number) => a + (b - a) * f();
  f.int = (a: number, b: number) => Math.floor(a + (b - a + 1) * f());
  f.pick = <T>(arr: readonly T[]) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  f.chance = (p: number) => f() < p;
  return f;
}

export const rnd = makeRng(0xc1de5);
export const rr = (a: number, b: number): number => a + (b - a) * rnd();

export function h2(x: number, y: number, s: number): number {
  let h =
    (Math.imul(x | 0, 0x27d4eb2d) ^
      Math.imul(y | 0, 0x165667b1) ^
      Math.imul(s | 0, 0x9e3779b1)) |
    0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function vnoise(x: number, y: number, s = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s);
  const b = h2(xi + 1, yi, s);
  const c = h2(xi, yi + 1, s);
  const d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, s = 0, oct = 4): number {
  let a = 0.5;
  let f = 1;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * vnoise(x * f, y * f, s + i * 17);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return sum / n;
}

export function pnoise(x: number, y: number, per: number, s = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const m = (k: number) => ((k % per) + per) % per;
  const a = h2(m(xi), m(yi), s);
  const b = h2(m(xi + 1), m(yi), s);
  const c = h2(m(xi), m(yi + 1), s);
  const d = h2(m(xi + 1), m(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function pfbm(x: number, y: number, per: number, s = 0, oct = 3): number {
  let a = 0.5;
  let f = 1;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * pnoise(x * f, y * f, per * f, s + i * 31);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return sum / n;
}

export function n1(t: number, s = 0): number {
  return vnoise(t, s * 7.31, 91) * 2 - 1;
}

const _tc = new THREE.Color();
export function C(hex: number, mul = 1): ColorTuple {
  _tc.set(hex);
  return [_tc.r * mul, _tc.g * mul, _tc.b * mul];
}

export function mixC(a: ColorTuple, b: ColorTuple, t: number): ColorTuple {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function mulC(a: ColorTuple, k: number): ColorTuple {
  return [a[0] * k, a[1] * k, a[2] * k];
}

export function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

export function swapRemove<T>(arr: T[], i: number): void {
  const last = arr.pop();
  if (i < arr.length && last !== undefined) arr[i] = last;
}

export const HASH: Record<string, string> = (() => {
  const o: Record<string, string> = {};
  try {
    const hashStr = typeof location !== 'undefined' ? location.hash : '';
    for (const kv of hashStr.replace(/^#/, '').split('&')) {
      if (!kv) continue;
      const [k, v] = kv.split('=');
      o[k] = v === undefined ? '1' : decodeURIComponent(v);
    }
  } catch (_e) {}
  return o;
})();
