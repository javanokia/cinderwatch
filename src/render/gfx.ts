import * as THREE from 'three';
import { C, HPI, TAU, clamp, lerp, makeRng, smooth, vnoise } from '@/core/util';
import type { ColorTuple, Rng, Vec3Tuple } from '@/core/types';

export const L_DIRT = 0;
export const L_ROCK = 1;
export const L_MASON = 2;
export const L_WOOD = 3;
export const L_COBBLE = 4;
export const L_METAL = 5;
export const L_SLATE = 6;
export const L_CLOTH = 7;
export const L_PLAIN = 8;
export const L_BONE = 9;
export const L_THATCH = 10;
export const TEX_LAYERS = 11;

THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace(
  'max( pow( lightDistance, decayExponent ), 0.01 )',
  '( pow( lightDistance, decayExponent ) + 1.6 )'
);
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin
  .split('RE_Direct( directLight,')
  .join('if ( directLight.visible ) RE_Direct( directLight,');

export const SH = {
  uTime: { value: 0 },
  uTexA: { value: null as THREE.DataArrayTexture | null },
  uTexN: { value: null as THREE.DataArrayTexture | null },
  uBump: { value: 0.95 },
  uSky: { value: new THREE.Color(0.18, 0.30, 0.48) },
  uWind: { value: 1 },
  uCover: { value: new THREE.Vector4(0, 0.55, 0.3, 0.5) },
  uCoverCol: { value: new THREE.Vector3(1, 1, 1) },
  uCoverP: { value: new THREE.Vector4(0.7, 0.6, 0.0, 0.0) },
  uWat: { value: new THREE.Vector4(0, 1, 1, 0) },
  uWatA: { value: new THREE.Vector3(0.06, 0.20, 0.30) },
  uWatB: { value: new THREE.Vector3(0.45, 0.68, 0.80) },
};

export function litMaterial(
  kind: 'world' | 'inst' | 'water',
  params: THREE.MeshStandardMaterialParameters = {}
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(
    Object.assign({ vertexColors: kind !== 'water', roughness: 1, metalness: 0 }, params)
  );
  const inst = kind === 'inst';
  const water = kind === 'water';
  const world = !inst && !water;
  mat.customProgramCacheKey = () => 'cw-hd-' + kind;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = SH.uTime;
    sh.uniforms.uTexA = SH.uTexA;
    sh.uniforms.uTexN = SH.uTexN;
    sh.uniforms.uBump = SH.uBump;
    sh.uniforms.uSky = SH.uSky;
    sh.uniforms.uWind = SH.uWind;
    sh.uniforms.uCover = SH.uCover;
    sh.uniforms.uCoverCol = SH.uCoverCol;
    sh.uniforms.uCoverP = SH.uCoverP;
    sh.uniforms.uWat = SH.uWat;
    sh.uniforms.uWatA = SH.uWatA;
    sh.uniforms.uWatB = SH.uWatB;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aSurf; varying vec4 vSurf; varying vec2 vTuv; uniform float uTime; uniform float uWind;
${world ? 'varying vec3 vWpos;' : ''}
${inst ? 'attribute float aFlash; varying float vFlash;' : ''}`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
${world ? 'vWpos = (modelMatrix * vec4(transformed, 1.0)).xyz;' : ''}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vSurf = aSurf; vTuv = uv;
${inst ? 'vFlash = aFlash;' : ''}
${
  world
    ? `if (aSurf.z > 0.0) {
  float ph = uTime * 1.6 + position.x * 0.9 + position.z * 0.7;
  float g = sin(ph) * 0.6 + sin(ph * 2.3 + 1.7) * 0.4;
  transformed.x += g * 0.07 * aSurf.z * uWind; transformed.z += cos(ph * 0.8) * 0.05 * aSurf.z * uWind; transformed.y += sin(ph * 1.9) * 0.02 * aSurf.z * uWind;
}`
    : ''
}`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uTexA; uniform sampler2DArray uTexN; uniform float uBump; uniform float uTime; uniform vec3 uSky;
uniform vec4 uCover; uniform vec3 uCoverCol; uniform vec4 uCoverP; uniform vec4 uWat; uniform vec3 uWatA; uniform vec3 uWatB;
varying vec4 vSurf; varying vec2 vTuv;
${world ? 'varying vec3 vWpos;' : ''}
${inst ? 'varying float vFlash;' : ''}
vec3 cwBump(vec3 P, vec3 N, float dBx, float dBy, float sc) {
  vec3 dPdx = dFdx(P), dPdy = dFdy(P);
  vec3 R1 = cross(dPdy, N), R2 = cross(N, dPdx);
  float det = dot(dPdx, R1);
  vec3 grad = sign(det) * (dBx * R1 + dBy * R2);
  return normalize(abs(det) * N - sc * grad);
}
vec3 cwPerturbNormal(vec3 eye_pos, vec3 surf_norm, vec2 uv, vec2 nXY, float sc) {
  vec3 q0 = dFdx(eye_pos), q1 = dFdy(eye_pos);
  vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  float det = st0.x * st1.y - st1.x * st0.y;
  if (abs(det) < 1e-8) return surf_norm;
  vec3 S = normalize((q0 * st1.y - q1 * st0.y) * sign(det));
  vec3 T = normalize((-q0 * st1.x + q1 * st0.x) * sign(det));
  vec3 N = normalize(surf_norm);
  vec3 mapN = vec3((nXY * 2.0 - 1.0) * sc, 1.0);
  mapN.z = sqrt(max(0.05, 1.0 - clamp(dot(mapN.xy, mapN.xy), 0.0, 0.95)));
  return normalize(mat3(S, T, N) * mapN);
}
float cwH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float cwN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cwH(i), cwH(i + vec2(1.0, 0.0)), f.x), mix(cwH(i + vec2(0.0, 1.0)), cwH(i + vec2(1.0, 1.0)), f.x), f.y); }
float cwRipple(vec2 p, float t, float flow) {
  float a = cwN(vec2(p.x * 2.6, p.y * 1.3 - t * flow * 1.0));
  float b = cwN(vec2(p.x * 5.2 + 3.7, p.y * 2.6 - t * (0.15 + flow * 1.4)));
  float c = cwN(vec2(p.x * 13.0 - t * 0.12, p.y * 9.0 - t * (0.2 + flow * 2.1)));
  return a * 1.0 + b * 0.9 + c * 0.15;
}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float cwL = floor(vSurf.x + 0.5);
${
  water
    ? `vec4 cwT = vec4(0.5); vec4 cwN0 = vec4(0.5, 0.5, 1.0, 0.0);
float wMask = 0.0, wHeat = 0.0, wFlow = uTime * uWat.y;
float wn1 = cwN(vTuv * vec2(1.6, 0.8) + 3.0), wn2 = cwN(vTuv * vec2(5.0, 2.6) + 11.0);
diffuseColor.rgb = uWatA;
if (uWat.x > 0.5 && uWat.x < 1.5) {
  float frost = smoothstep(0.4, 0.74, wn1 * 0.65 + wn2 * 0.35);
  float ck = smoothstep(0.035, 0.0, abs(cwN(vTuv * vec2(2.3, 1.2) + 40.0) - 0.5)) + smoothstep(0.03, 0.0, abs(cwN(vTuv * vec2(1.2, 2.7) + 71.0) - 0.48));
  wMask = clamp(frost * 0.85 + ck * 0.7, 0.0, 1.0);
  diffuseColor.rgb = mix(uWatA * (0.7 + 0.6 * wn2), uWatB, wMask);
} else if (uWat.x > 1.5 && uWat.x < 2.5) {
  float t = wFlow * (0.16 + 0.34 * min(vSurf.z, 1.0));
  float c1 = cwN(vec2(vTuv.x * 2.1, vTuv.y * 1.1 - t)), c2 = cwN(vec2(vTuv.x * 4.6 + 7.0, vTuv.y * 2.4 - t * 1.7)), c3 = cwN(vec2(vTuv.x * 9.0 - 3.0, vTuv.y * 5.0 - t * 2.3));
  float ra = 1.0 - abs(2.0 * c1 - 1.0), rb = 1.0 - abs(2.0 * c2 - 1.0);
  float crack = max(pow(ra, 3.2), pow(rb, 4.4) * 0.8), pool = smoothstep(0.56, 0.74, c1 * 0.55 + c3 * 0.45);
  wHeat = clamp(crack * 0.85 + pool, 0.0, 1.0); wMask = 1.0 - smoothstep(0.38, 0.7, wHeat);
  diffuseColor.rgb = mix(uWatA, uWatB * (0.6 + 0.8 * c3), wMask);
} else if (uWat.x > 2.5) {
  wMask = smoothstep(0.56, 0.68, wn1 * 0.55 + wn2 * 0.45 + 0.12 * (1.0 - min(vSurf.z, 1.0))) * step(0.01, vSurf.z);
  diffuseColor.rgb = mix(uWatA, uWatB * (0.75 + 0.5 * wn2), wMask);
}`
    : `vec4 cwT = texture(uTexA, vec3(vTuv, cwL));
vec4 cwN0 = texture(uTexN, vec3(vTuv, cwL));
diffuseColor.rgb *= cwT.rgb * 2.0 * mix(0.76, 1.06, cwN0.b);`
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(vSurf.y * mix(0.68, 1.24, cwT.a), 0.06, 1.0);
${
  water
    ? `if (uWat.x > 0.5 && uWat.x < 1.5) roughnessFactor = mix(0.09, 0.62, wMask);
else if (uWat.x > 1.5 && uWat.x < 2.5) roughnessFactor = mix(0.55, 0.96, wMask);
else if (uWat.x > 2.5) roughnessFactor = mix(roughnessFactor, 0.9, wMask);`
    : ''
}`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
${water ? '' : 'metalnessFactor = clamp(metalnessFactor + cwN0.a * 0.72, 0.0, 0.88);'}`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
${
  water
    ? `{
  float h0 = cwRipple(vTuv, wFlow, vSurf.z) + wMask * uWat.w;
  normal = cwBump(-vViewPosition, normal, dFdx(h0), dFdy(h0), (0.03 + 0.11 * min(vSurf.z, 1.0)) * uWat.z);
}`
    : `{
  normal = cwPerturbNormal(-vViewPosition, normal, vTuv, cwN0.rg, uBump);
}
${
  world
    ? `if (uCover.x > 0.001) {
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  float n1 = cwN(vWpos.xz * 0.8 + 17.0), n2 = cwN(vWpos.xz * 3.4 + vWpos.y * 1.3), nn = n1 * 0.62 + n2 * 0.38;
  float cv = smoothstep(uCover.y, uCover.y + 0.2, wn.y + (nn - 0.5) * uCover.z);
  if (cwL > 3.5 && cwL < 4.5) cv *= uCover.w * smoothstep(0.85, 0.45, cwN0.b - (n1 - 0.5) * 0.55);
  cv *= uCover.x * (1.0 - clamp(vSurf.w * 40.0, 0.0, 1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, uCoverCol * (0.9 + 0.2 * n1), cv);
  roughnessFactor = mix(roughnessFactor, uCoverP.x, cv);
  normal = normalize(mix(normal, nonPerturbedNormal, cv * uCoverP.y));
  float ch = nn * uCoverP.z + sin(dot(vWpos.xz, vec2(5.1, 3.3)) + n1 * 7.0) * uCoverP.w;
  normal = cwBump(-vViewPosition, normal, dFdx(ch), dFdy(ch), cv);
}`
    : ''
}`
}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vSurf.w * 6.0;
${water ? 'if (uWat.x > 1.5 && uWat.x < 2.5) totalEmissiveRadiance += mix(vec3(0.7, 0.07, 0.008), vec3(1.45, 0.42, 0.05), wHeat * wHeat) * (1.0 - wMask) + vec3(0.1, 0.012, 0.0) * wMask * (0.3 + wn2);' : ''}
${inst ? 'totalEmissiveRadiance += vec3(1.0, 0.8, 0.55) * vFlash * 0.55;' : ''}`
      )
      .replace(
        '#include <opaque_fragment>',
        `${water ? 'outgoingLight += uSky * (0.4 + 4.0 * pow(1.0 - clamp(normal.z, 0.0, 1.0), 2.0)) * (1.5 - 0.6 * min(vSurf.z, 1.0)) * (1.0 - wMask * 0.8);' : ''}
#include <opaque_fragment>`
      );
  };
  return mat;
}

export const ZERO3: Vec3Tuple = [0, 0, 0];
export const WHITE: ColorTuple = [1, 1, 1];

export interface BaseGeoEntry {
  pos: THREE.TypedArray;
  nrm: THREE.TypedArray;
}

const GEO_CACHE: Record<string, BaseGeoEntry> = {};
export function baseGeo(key: string, make: () => THREE.BufferGeometry): BaseGeoEntry {
  let e = GEO_CACHE[key];
  if (!e) {
    let g = make();
    if (g.index) g = g.toNonIndexed();
    e = GEO_CACHE[key] = {
      pos: g.attributes.position.array,
      nrm: g.attributes.normal.array,
    };
  }
  return e;
}

export const gBox = (): BaseGeoEntry => baseGeo('box', () => new THREE.BoxGeometry(1, 1, 1));
export const gCyl = (n = 8, rt = 1, open = false): BaseGeoEntry =>
  baseGeo(
    'cyl' + n + '_' + rt + (open ? 'o' : ''),
    () => new THREE.CylinderGeometry(rt, 1, 1, n, 1, open)
  );
export const gIco = (d = 1): BaseGeoEntry =>
  baseGeo('ico' + d, () => new THREE.IcosahedronGeometry(1, d));
export const gSph = (w = 8, h = 6): BaseGeoEntry =>
  baseGeo('sph' + w + '_' + h, () => new THREE.SphereGeometry(1, w, h));
export const gDome = (w = 8, h = 4): BaseGeoEntry =>
  baseGeo('dome' + w + '_' + h, () => new THREE.SphereGeometry(1, w, h, 0, TAU, 0, HPI));
export const gOct = (): BaseGeoEntry => baseGeo('oct', () => new THREE.OctahedronGeometry(1, 0));
export const gTorus = (n = 10, t = 0.2, m = 5): BaseGeoEntry =>
  baseGeo('tor' + n + '_' + t + '_' + m, () => new THREE.TorusGeometry(1, t, m, n));

const _sv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const _sn = new THREE.Vector3();
const _snv = new THREE.Vector3();
const _sq = new THREE.Quaternion();
const _se = new THREE.Euler();
const _sa = new THREE.Vector3();
const _sb = new THREE.Vector3();
const _sp = new THREE.Vector3();
const _segq = new THREE.Quaternion();
const _segd = new THREE.Vector3();
const _upv = new THREE.Vector3(0, 1, 0);

let soupRng: Rng = makeRng(777);
export function getSoupRng(): Rng {
  return soupRng;
}
export function setSoupRng(rng: Rng): void {
  soupRng = rng;
}

export interface SoupAddOpts {
  s?: number | Vec3Tuple;
  q?: THREE.Quaternion;
  r?: Vec3Tuple;
  ro?: THREE.EulerOrder;
  p?: Vec3Tuple;
  c?: ColorTuple;
  jit?: number;
  l?: number;
  rough?: number;
  sway?: number;
  emis?: number;
  uvs?: number;
  smooth?: boolean;
  deform?: (v: THREE.Vector3) => void;
  grad?: [number, number, number];
  cf?: (v: THREE.Vector3) => number;
  swayf?: (v: THREE.Vector3) => number;
  c2?: [number, number, number, (v: THREE.Vector3) => number];
  dbl?: boolean;
  n?: number;
  rt?: number;
  open?: boolean;
  rz?: number;
  sc?: Vec3Tuple;
  d?: number;
  w?: number;
  h?: number;
  sq?: number;
}

export class Soup {
  P: number[] = [];
  N: number[] = [];
  K: number[] = [];
  U: number[] = [];
  S: number[] = [];

  get verts(): number {
    return this.P.length / 3;
  }

  clear(): this {
    this.P.length = this.N.length = this.K.length = this.U.length = this.S.length = 0;
    return this;
  }

  v(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
    u: number,
    w: number,
    layer: number,
    rough: number,
    sway = 0,
    emis = 0
  ): void {
    this.P.push(x, y, z);
    this.N.push(nx, ny, nz);
    this.K.push(r, g, b);
    this.U.push(u, w);
    this.S.push(layer, rough, sway, emis);
  }

  tri(
    a: readonly number[],
    b: readonly number[],
    c: readonly number[],
    col: ColorTuple,
    layer: number,
    rough: number,
    o?: { sway?: number; emis?: number; uvs?: number }
  ): void {
    _sa.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _sb.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _sn.crossVectors(_sa, _sb);
    const len = _sn.length();
    if (len < 1e-10) return;
    _sn.multiplyScalar(1 / len);
    const ax = Math.abs(_sn.x);
    const ay = Math.abs(_sn.y);
    const az = Math.abs(_sn.z);
    const mode = ay >= ax && ay >= az ? 0 : ax >= az ? 1 : 2;
    const sw = (o && o.sway) || 0;
    const em = (o && o.emis) || 0;
    const uvs = (o && o.uvs) || 0.25;
    for (const p of [a, b, c]) {
      const u = mode === 0 ? p[0] : mode === 1 ? p[2] : p[0];
      const w = mode === 0 ? p[2] : p[1];
      const cc = p.length > 3 ? (p as unknown as [number, number, number, ColorTuple])[3] : col;
      this.v(
        p[0],
        p[1],
        p[2],
        _sn.x,
        _sn.y,
        _sn.z,
        cc[0],
        cc[1],
        cc[2],
        u * uvs,
        w * uvs,
        layer,
        rough,
        sw,
        em
      );
    }
  }

  quad(
    a: readonly number[],
    b: readonly number[],
    c: readonly number[],
    d: readonly number[],
    col: ColorTuple,
    layer: number,
    rough: number,
    o?: { sway?: number; emis?: number; uvs?: number }
  ): void {
    this.tri(a, b, c, col, layer, rough, o);
    this.tri(a, c, d, col, layer, rough, o);
  }

  add(src: BaseGeoEntry, o: SoupAddOpts): this {
    const sp = src.pos;
    const sn = src.nrm;
    const n = sp.length;
    let sx = 1;
    let sy = 1;
    let sz = 1;
    const s = o.s;
    if (s !== undefined) {
      if (typeof s === 'number') sx = sy = sz = s;
      else {
        sx = s[0];
        sy = s[1];
        sz = s[2];
      }
    }
    const q = _sq;
    if (o.q) q.copy(o.q);
    else if (o.r) q.setFromEuler(_se.set(o.r[0], o.r[1], o.r[2], o.ro || 'XYZ'));
    else q.identity();
    const p = o.p || ZERO3;
    const px = p[0];
    const py = p[1];
    const pz = p[2];
    const c = o.c || WHITE;
    const jit = o.jit === undefined ? 0.07 : o.jit;
    const k = 1 + (soupRng() * 2 - 1) * jit;
    const cr = c[0] * k;
    const cg = c[1] * k;
    const cb = c[2] * k;
    const layer = o.l === undefined ? L_PLAIN : o.l;
    const rough = o.rough === undefined ? 0.92 : o.rough;
    const sway = o.sway || 0;
    const emis = o.emis || 0;
    const uvs = o.uvs === undefined ? 0.25 : o.uvs;
    const uo = Math.floor(soupRng() * 64) / 16;
    const vo = Math.floor(soupRng() * 64) / 16;
    const smoothN = !!o.smooth;
    const deform = o.deform;
    const grad = o.grad;
    const cf = o.cf;
    const swayf = o.swayf;
    const c2 = o.c2;
    const P = this.P;
    const N = this.N;
    const K = this.K;
    const U = this.U;
    const S = this.S;
    const start = P.length;
    for (let i = 0; i < n; i += 9) {
      for (let j = 0; j < 3; j++) {
        const v = _sv[j];
        v.set(sp[i + j * 3] * sx, sp[i + j * 3 + 1] * sy, sp[i + j * 3 + 2] * sz);
        if (deform) deform(v);
      }
      _sa.subVectors(_sv[1], _sv[0]);
      _sb.subVectors(_sv[2], _sv[0]);
      _sn.crossVectors(_sa, _sb);
      const len = _sn.length();
      if (len < 1e-12) continue;
      _sn.multiplyScalar(1 / len);
      const ax = Math.abs(_sn.x);
      const ay = Math.abs(_sn.y);
      const az = Math.abs(_sn.z);
      const mode = ay >= ax && ay >= az ? 0 : ax >= az ? 1 : 2;
      for (let j = 0; j < 3; j++) {
        const v = _sv[j];
        const u = mode === 0 ? v.x : mode === 1 ? v.z : v.x;
        const w = mode === 0 ? v.z : v.y;
        U.push(u * uvs + uo, w * uvs + vo);
        let g = 1;
        if (grad) g = lerp(grad[2], 1, smooth(grad[0], grad[1], v.y));
        if (cf) g *= cf(v);
        if (c2) {
          const t = c2[3](v);
          K.push(lerp(cr, c2[0], t) * g, lerp(cg, c2[1], t) * g, lerp(cb, c2[2], t) * g);
        } else {
          K.push(cr * g, cg * g, cb * g);
        }
        S.push(layer, rough, swayf ? swayf(v) : sway, emis);
        if (smoothN) {
          _snv
            .set(sn[i + j * 3] / sx, sn[i + j * 3 + 1] / sy, sn[i + j * 3 + 2] / sz)
            .normalize()
            .applyQuaternion(q);
        } else {
          _snv.copy(_sn).applyQuaternion(q);
        }
        N.push(_snv.x, _snv.y, _snv.z);
        v.applyQuaternion(q);
        P.push(v.x + px, v.y + py, v.z + pz);
      }
    }
    if (o.dbl) this._double(start);
    return this;
  }

  private _double(start: number): void {
    const P = this.P;
    const N = this.N;
    const K = this.K;
    const U = this.U;
    const S = this.S;
    const end = P.length;
    for (let i = start; i < end; i += 9) {
      for (const j of [0, 2, 1]) {
        const a = i + j * 3;
        const vi = a / 3;
        P.push(P[a], P[a + 1], P[a + 2]);
        N.push(-N[a], -N[a + 1], -N[a + 2]);
        K.push(K[a], K[a + 1], K[a + 2]);
        U.push(U[vi * 2], U[vi * 2 + 1]);
        S.push(S[vi * 4], S[vi * 4 + 1], S[vi * 4 + 2], S[vi * 4 + 3]);
      }
    }
  }

  box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    c: ColorTuple,
    o: SoupAddOpts = {}
  ): this {
    o.s = [w, h, d];
    o.p = [x, y, z];
    o.c = c;
    return this.add(gBox(), o);
  }

  cyl(
    r: number,
    h: number,
    x: number,
    y: number,
    z: number,
    c: ColorTuple,
    o: SoupAddOpts = {}
  ): this {
    o.s = [r, h, o.rz === undefined ? r : o.rz];
    o.p = [x, y, z];
    o.c = c;
    return this.add(gCyl(o.n || 8, o.rt === undefined ? 1 : o.rt, o.open), o);
  }

  cone(
    r: number,
    h: number,
    x: number,
    y: number,
    z: number,
    c: ColorTuple,
    o: SoupAddOpts = {}
  ): this {
    o.s = [r, h, r];
    o.p = [x, y, z];
    o.c = c;
    return this.add(gCyl(o.n || 6, 0), o);
  }

  ico(r: number, x: number, y: number, z: number, c: ColorTuple, o: SoupAddOpts = {}): this {
    o.s = o.sc ? [r * o.sc[0], r * o.sc[1], r * o.sc[2]] : r;
    o.p = [x, y, z];
    o.c = c;
    return this.add(gIco(o.d === undefined ? 1 : o.d), o);
  }

  sph(r: number, x: number, y: number, z: number, c: ColorTuple, o: SoupAddOpts = {}): this {
    o.s = o.sc ? [r * o.sc[0], r * o.sc[1], r * o.sc[2]] : r;
    o.p = [x, y, z];
    o.c = c;
    if (o.smooth === undefined) o.smooth = true;
    return this.add(gSph(o.w || 8, o.h || 6), o);
  }

  rock(r: number, x: number, y: number, z: number, c: ColorTuple, o: SoupAddOpts = {}): this {
    const sd = soupRng() * 100;
    const f = 1.5 / r;
    const sq = o.sq === undefined ? 0.75 : o.sq;
    o.deform = (v) => {
      const k = 0.72 + 0.56 * vnoise(v.x * f + v.y * f * 0.7 + sd, v.z * f - v.y * f * 0.6 + sd, 7);
      v.multiplyScalar(k);
      v.y *= sq;
    };
    if (o.l === undefined) o.l = L_ROCK;
    if (o.r === undefined) o.r = [soupRng() * 0.5, soupRng() * TAU, soupRng() * 0.5];
    o.s = r;
    o.p = [x, y, z];
    o.c = c;
    return this.add(gIco(o.d === undefined ? 1 : o.d), o);
  }

  seg(
    a: readonly number[],
    b: readonly number[],
    r0: number,
    r1: number,
    c: ColorTuple,
    o: SoupAddOpts = {}
  ): this {
    _segd.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _segd.length();
    if (len < 1e-5) return this;
    _segd.multiplyScalar(1 / len);
    _segq.setFromUnitVectors(_upv, _segd);
    o.q = _segq;
    o.s = [r0, len, r0];
    o.p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    o.c = c;
    return this.add(gCyl(o.n || 6, Math.round(clamp(r1 / r0, 0, 2.5) * 10) / 10), o);
  }

  merge(
    o2: Soup,
    opt: {
      p?: Vec3Tuple;
      s?: number;
      q?: THREE.Quaternion;
      r?: Vec3Tuple;
      ry?: number;
      tint?: ColorTuple;
      ao?: Vec3Tuple | null;
    } = {}
  ): this {
    const p = opt.p || ZERO3;
    const s = opt.s === undefined ? 1 : opt.s;
    const q = _sq;
    if (opt.q) q.copy(opt.q);
    else if (opt.r) q.setFromEuler(_se.set(opt.r[0], opt.r[1], opt.r[2]));
    else q.setFromEuler(_se.set(0, opt.ry || 0, 0));
    const tint = opt.tint;
    const ao = opt.ao;
    const nv = o2.P.length;
    const P = this.P;
    const N = this.N;
    const K = this.K;
    for (let i = 0; i < nv; i += 3) {
      const ly = o2.P[i + 1];
      _sp.set(o2.P[i] * s, ly * s, o2.P[i + 2] * s).applyQuaternion(q);
      P.push(_sp.x + p[0], _sp.y + p[1], _sp.z + p[2]);
      _sp.set(o2.N[i], o2.N[i + 1], o2.N[i + 2]).applyQuaternion(q);
      N.push(_sp.x, _sp.y, _sp.z);
      let g = 1;
      if (ao) g = lerp(ao[2], 1, smooth(ao[0], ao[1], ly));
      if (tint) {
        K.push(o2.K[i] * tint[0] * g, o2.K[i + 1] * tint[1] * g, o2.K[i + 2] * tint[2] * g);
      } else {
        K.push(o2.K[i] * g, o2.K[i + 1] * g, o2.K[i + 2] * g);
      }
    }
    for (let i = 0; i < o2.U.length; i++) this.U.push(o2.U[i]);
    for (let i = 0; i < o2.S.length; i++) this.S.push(o2.S[i]);
    return this;
  }

  mirrorXZ(): this {
    const P = this.P;
    const N = this.N;
    const K = this.K;
    const U = this.U;
    const S = this.S;
    for (let i = 0; i < P.length; i += 3) {
      let t = P[i];
      P[i] = P[i + 2];
      P[i + 2] = t;
      t = N[i];
      N[i] = N[i + 2];
      N[i + 2] = t;
    }
    const sw = (arr: number[], a: number, b: number, n: number) => {
      for (let k = 0; k < n; k++) {
        const t = arr[a + k];
        arr[a + k] = arr[b + k];
        arr[b + k] = t;
      }
    };
    for (let v = 0; v < P.length / 3; v += 3) {
      sw(P, (v + 1) * 3, (v + 2) * 3, 3);
      sw(N, (v + 1) * 3, (v + 2) * 3, 3);
      sw(K, (v + 1) * 3, (v + 2) * 3, 3);
      sw(U, (v + 1) * 2, (v + 2) * 2, 2);
      sw(S, (v + 1) * 4, (v + 2) * 4, 4);
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.P), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.N), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.K), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.U), 2));
    g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(this.S), 4));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export const COL: Record<string, ColorTuple> = {
  stone: C(0x9ea5b2),
  stoneD: C(0x6e7584),
  stoneL: C(0xc2c8d4),
  basalt: C(0x444854),
  basaltL: C(0x5d6272),
  earth: C(0x7c6248),
  earthD: C(0x524030),
  grass: C(0x5d8d40),
  grassD: C(0x467030),
  moss: C(0x52803a),
  road: C(0xc4b59a),
  roadD: C(0x9c8d74),
  mud: C(0x66503c),
  wood: C(0x9a734a),
  woodD: C(0x664a2e),
  woodL: C(0xba9062),
  bark: C(0x4a382c),
  rope: C(0xa68e66),
  iron: C(0x4e5562),
  ironL: C(0x7c8696),
  steel: C(0xa4b0c2),
  brass: C(0xba9244),
  bronze: C(0x966e3c),
  gold: C(0xf0b844),
  bone: C(0xece4ce),
  boneD: C(0xb4aa92),
  clothR: C(0xb43830),
  clothB: C(0x3664a8),
  clothD: C(0x3a342e),
  clothT: C(0xa69a7e),
  slate: C(0x526074),
  thatch: C(0xb89c52),
  black: C(0x101318),
  ember: C(0xff8432),
  crystal: C(0x7fc4ff),
  tuftA: C(0x649242),
  tuftB: C(0x9cb454),
  snow: C(0xeaf2fc),
  ice: C(0x9fcfee),
  leaf: C(0x406c32),
  leafL: C(0x689844),
  sand: C(0xc9a774),
  ash: C(0x625e62),
  slime: C(0x568646),
  slimeD: C(0x345434),
  rat: C(0x66564a),
  ratD: C(0x463a32),
  bat: C(0x3c3648),
  ogre: C(0x9aae7c),
  ogreD: C(0x6e8056),
  leather: C(0x6e4e3a),
  skin: C(0xc69878),
};
