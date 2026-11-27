import * as THREE from 'three';
import { TAU, damp, dist2, lerp, n1, rnd, rr, swapRemove } from '@/core/util';
import { CAM } from '@/core/camera';
import type { ColorTuple, EnvLightSource, FlameInstance, TowerEmitter, Vec3Tuple } from '@/core/types';
import { SH } from './gfx';
import { R } from './post';
import spriteVert from '@/shaders/fx/sprite.vert.glsl';
import spriteAddFrag from '@/shaders/fx/spriteAdd.frag.glsl';
import spriteAlphaFrag from '@/shaders/fx/spriteAlpha.frag.glsl';
import segmentVert from '@/shaders/fx/segment.vert.glsl';
import segmentFrag from '@/shaders/fx/segment.frag.glsl';
import decalVert from '@/shaders/fx/decal.vert.glsl';
import decalFrag from '@/shaders/fx/decal.frag.glsl';

export interface SpotSlot {
  l: THREE.SpotLight;
  owner: TowerEmitter | null;
  fade: number;
  want: TowerEmitter | null;
}

export interface FlashLightSlot {
  l: THREE.PointLight;
  t: number;
  dur: number;
  i0: number;
}

export interface TorchOwner {
  alive: boolean;
  lx: number;
  ly: number;
  lz: number;
  lI: number;
  lCol?: number;
  lseed?: number;
  _ls?: number;
}

export interface TorchLightSlot {
  l: THREE.PointLight;
  owner: TorchOwner | null;
  cur: number;
  releasing?: boolean;
}

export const LT = {
  hemi: null as unknown as THREE.HemisphereLight,
  moon: null as unknown as THREE.DirectionalLight,
  fill: null as unknown as THREE.DirectionalLight,
  beacon: null as unknown as THREE.PointLight,
  beaconPos: null as { x: number; y: number; z: number } | null,
  spots: [] as SpotSlot[],
  towers: [] as THREE.PointLight[],
  flashes: [] as FlashLightSlot[],
  torches: [] as TorchLightSlot[],
  env: [] as THREE.PointLight[],
  envSrc: [] as EnvLightSource[],
  envK: 0,
  beaconBase: 420,
  beaconMul: 1,
  beaconLevel: 1,
  bp: new THREE.Vector3(),
  tick: 0,
  shadowsAt: -1,
  beaconGutter: 0,
  beaconOn: 1,
  cold: 0,
  emitters: [] as Array<TowerEmitter | null>,
  spotTimer: 0,
};

export function initLights(): void {
  const S = R.scene;
  LT.hemi = new THREE.HemisphereLight(0x6d83bd, 0x1c1f2a, 1.15);
  S.add(LT.hemi);
  const sm = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches ? 0.75 : 1;
  const moon = (LT.moon = new THREE.DirectionalLight(0xa9c0f6, 1.55));
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048 * sm, 2048 * sm);
  const sc = moon.shadow.camera;
  sc.left = -31;
  sc.right = 31;
  sc.top = 31;
  sc.bottom = -31;
  sc.near = 5;
  sc.far = 130;
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.06;
  S.add(moon);
  S.add(moon.target);
  LT.fill = new THREE.DirectionalLight(0x4a5f96, 0.3);
  LT.fill.position.set(30, 14, 34);
  S.add(LT.fill);
  const b = (LT.beacon = new THREE.PointLight(0xff8a3a, 0, 80, 2));
  b.castShadow = true;
  b.shadow.mapSize.set(1024 * sm, 1024 * sm);
  b.shadow.camera.near = 0.5;
  b.shadow.camera.far = 80;
  b.shadow.bias = -0.004;
  b.shadow.normalBias = 0.05;
  S.add(b);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.SpotLight(0xff9646, 0, 17, 1.12, 0.85, 2);
    s.castShadow = !R.mobile;
    s.shadow.mapSize.set(1024 * sm, 1024 * sm);
    s.shadow.camera.near = 0.4;
    s.shadow.camera.far = 18;
    s.shadow.bias = -0.0025;
    s.shadow.normalBias = 0.04;
    s.position.set(0, 4, 0);
    S.add(s);
    S.add(s.target);
    LT.spots.push({ l: s, owner: null, fade: 0, want: null });
  }
  for (let i = 0; i < 12; i++) {
    const l = new THREE.PointLight(0xff9646, 0, 11, 2);
    S.add(l);
    LT.towers.push(l);
  }
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xffc070, 0, 22, 2);
    S.add(l);
    LT.flashes.push({ l, t: 1, dur: 1, i0: 0 });
  }
  for (let i = 0; i < 5; i++) {
    const l = new THREE.PointLight(0xff9a50, 0, 7, 2);
    S.add(l);
    LT.torches.push({ l, owner: null, cur: 0 });
  }
  for (let i = 0; i < 3; i++) {
    const l = new THREE.PointLight(0xff5a1e, 0, 9, 2);
    S.add(l);
    LT.env.push(l);
  }
}

export function scheduleShadows(busy: boolean): void {
  const f = (LT.tick = (LT.tick + 1) % 3);
  const all = LT.shadowsAt < 0 || !R.opt;
  LT.shadowsAt = 0;
  const set = (l: THREE.Light, on: boolean) => {
    l.shadow!.autoUpdate = false;
    l.shadow!.needsUpdate = (on || all) && l.intensity > 0;
  };
  set(LT.moon, busy || f === 0);
  if (f === 1 || all) LT.beacon.position.copy(LT.bp);
  set(LT.beacon, f === 1);
  set(LT.spots[0].l, f === 0);
  set(LT.spots[1].l, f === 2);
  set(LT.spots[2].l, f === 2);
}

export function lightFlash(
  x: number,
  y: number,
  z: number,
  color: number,
  intensity: number,
  dur: number,
  range = 24
): void {
  let best = LT.flashes[0];
  if (!best) return;
  for (const f of LT.flashes) {
    if (f.t >= 1) {
      best = f;
      break;
    }
    if (f.l.intensity < best.l.intensity) best = f;
  }
  best.l.position.set(x, y, z);
  best.l.color.set(color);
  best.l.distance = range;
  best.i0 = intensity;
  best.t = 0;
  best.dur = dur;
  best.l.intensity = intensity;
}

export function applyLightQuality(cfg: {
  moonShadow: number;
  beaconShadow: number;
  spotShadows: boolean;
}): void {
  if (LT.moon && (LT.moon.shadow.mapSize.x !== cfg.moonShadow || LT.moon.shadow.mapSize.y !== cfg.moonShadow)) {
    LT.moon.shadow.mapSize.set(cfg.moonShadow, cfg.moonShadow);
    if (LT.moon.shadow.map) {
      LT.moon.shadow.map.dispose();
      LT.moon.shadow.map = null;
    }
  }
  if (LT.beacon && (LT.beacon.shadow.mapSize.x !== cfg.beaconShadow || LT.beacon.shadow.mapSize.y !== cfg.beaconShadow)) {
    LT.beacon.shadow.mapSize.set(cfg.beaconShadow, cfg.beaconShadow);
    if (LT.beacon.shadow.map) {
      LT.beacon.shadow.map.dispose();
      LT.beacon.shadow.map = null;
    }
  }
  for (const slot of LT.spots) {
    slot.l.castShadow = cfg.spotShadows;
  }
  LT.shadowsAt = -1;
}

export function updateLights(dt: number, t: number, focusX: number, focusZ: number): void {
  LT.beaconGutter = Math.max(0, LT.beaconGutter - dt * 1.6);
  const flick = 0.86 + 0.1 * n1(t * 6.3, 1) + 0.06 * n1(t * 17, 2);
  const lvl =
    LT.beaconLevel * LT.beaconOn * (1 - 0.55 * LT.beaconGutter * (0.6 + 0.4 * Math.sin(t * 40)));
  LT.beacon.intensity =
    LT.beaconBase * LT.beaconMul * (0.35 + 0.65 * lvl) * (lvl > 0.001 ? 1 : 0) * flick * LT.beaconOn;
  if (LT.beaconPos) {
    LT.bp.set(
      LT.beaconPos.x + n1(t * 5, 3) * 0.1,
      LT.beaconPos.y + 0.5 + n1(t * 4, 4) * 0.08,
      LT.beaconPos.z + n1(t * 5, 5) * 0.1
    );
  }
  for (const f of LT.flashes) {
    if (f.t < 1) {
      f.t += dt / f.dur;
      const k = Math.max(0, 1 - f.t);
      f.l.intensity = f.i0 * k * k;
    } else f.l.intensity = 0;
  }
  LT.spotTimer -= dt;
  if (LT.spotTimer <= 0) {
    LT.spotTimer = 0.4;
    const lit = LT.emitters.filter((e): e is TowerEmitter => !!e && e.alive && e.on > 0.5 && e.spot);
    const key = (e: TowerEmitter) => dist2(e.x, e.z, focusX, focusZ) - (e._spot > 0.2 ? 12 : 0);
    lit.sort((a, b) => key(a) - key(b));
    const want = lit.slice(0, 3);
    for (const s of LT.spots) s.want = s.owner && want.includes(s.owner) ? s.owner : null;
    for (const e of want) {
      if (!LT.spots.some((s) => s.want === e)) {
        const s = LT.spots.find((s) => !s.want);
        if (s) s.want = e;
      }
    }
  }
  for (const e of LT.emitters) if (e) e._spot = 0;
  for (const s of LT.spots) {
    if (s.owner && (!s.owner.alive || s.owner.on < 0.05)) {
      if (s.want === s.owner) s.want = null;
    }
    if (s.owner !== s.want) {
      s.fade = Math.max(0, s.fade - dt * 4);
      if (s.fade <= 0) s.owner = s.want;
    } else if (s.owner) s.fade = Math.min(1, s.fade + dt * 3);
    const e = s.owner;
    if (e) {
      e._spot = s.fade;
      s.l.position.set(e.x, e.y + 0.25, e.z);
      s.l.target.position.set(e.x + (e.dx || 0) * 1.2, e.y - 3, e.z + (e.dz || 0) * 1.2);
      s.l.color.setRGB(e.r, e.g, e.b);
      s.l.intensity = e.I * e.on * (e.fl || 1) * s.fade * 1.25;
    } else s.l.intensity = 0;
  }
  for (let i = 0; i < LT.env.length; i++) {
    const l = LT.env[i];
    const e = LT.envSrc[i];
    if (e && LT.envK > 0.01) {
      l.position.set(e.x, e.y, e.z);
      l.color.setHex(e.c);
      l.distance = e.d;
      l.intensity =
        e.I * LT.envK * (e.flick ? 0.82 + 0.18 * n1(t * 1.7 + i * 5, i + 11) : 1);
    } else l.intensity = 0;
  }
  for (let i = 0; i < LT.towers.length; i++) {
    const l = LT.towers[i];
    const e = LT.emitters[i];
    if (e && e.alive) {
      e.fl = 0.86 + 0.1 * n1(t * 7 + e.seed, e.seed) + 0.05 * n1(t * 19 + e.seed, e.seed + 1);
      l.position.set(e.x, e.y, e.z);
      l.color.setRGB(e.r, e.g, e.b);
      l.distance = e.range;
      l.intensity = e.I * e.on * e.fl * (1 - 0.68 * (e._spot || 0));
    } else l.intensity = 0;
  }
}

export function updateTorchLights(
  dt: number,
  cands: TorchOwner[],
  focusX: number,
  focusZ: number
): void {
  for (const c of cands) c._ls = c.lI / (1 + dist2(c.lx, c.lz, focusX, focusZ) * 0.03);
  cands.sort((a, b) => (b._ls || 0) - (a._ls || 0));
  const top = cands.slice(0, 9);
  for (const s of LT.torches) {
    if (s.owner && (!s.owner.alive || !top.includes(s.owner))) s.releasing = true;
  }
  for (let i = 0; i < Math.min(5, top.length); i++) {
    const c = top[i];
    if (LT.torches.some((s) => s.owner === c)) continue;
    const s = LT.torches.find((s) => !s.owner);
    if (s) {
      s.owner = c;
      s.releasing = false;
      s.cur = 0;
    }
  }
  for (const s of LT.torches) {
    const o = s.owner;
    if (!o) {
      s.l.intensity = 0;
      continue;
    }
    s.cur = damp(s.cur, s.releasing ? 0 : o.lI, s.releasing ? 20 : 12, dt);
    if (s.releasing && s.cur < 0.5) {
      s.owner = null;
      s.cur = 0;
      s.l.intensity = 0;
      continue;
    }
    if (o.alive) {
      s.l.position.set(o.lx, o.ly, o.lz);
      s.l.color.setHex(o.lCol || 0xff9a50);
    }
    s.l.intensity = s.cur * (0.85 + 0.15 * n1(SH.uTime.value * 9, o.lseed || 0));
  }
}

export function collectMistLights(): void {
  let k = 0;
  const put = (l: THREE.Light, gain: number) => {
    if (k >= R.NL) return;
    R.lightPos[k].copy(l.position);
    R.lightCol[k].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * gain);
    k++;
  };
  put(LT.beacon, 0.05);
  for (const f of LT.flashes) put(f.l, 0.06);
  const tw = LT.towers.filter((l) => l.intensity > 0).sort((a, b) => b.intensity - a.intensity);
  for (const l of tw) put(l, 0.16);
  for (const l of LT.env) if (l.intensity > 0) put(l, 0.1);
  for (; k < R.NL; k++) R.lightCol[k].set(0, 0, 0);
}

export class SpriteBatch {
  cap: number;
  n = 0;
  aPos: THREE.InstancedBufferAttribute;
  aSize: THREE.InstancedBufferAttribute;
  aCol: THREE.InstancedBufferAttribute;
  aMisc: THREE.InstancedBufferAttribute;
  mesh: THREE.Mesh;
  geo: THREE.InstancedBufferGeometry;

  constructor(cap: number, lit: boolean) {
    this.cap = cap;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.aMisc = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [this.aPos, this.aSize, this.aCol, this.aMisc]) {
      a.setUsage(THREE.DynamicDrawUsage);
    }
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iSize', this.aSize);
    g.setAttribute('iCol', this.aCol);
    g.setAttribute('iMisc', this.aMisc);
    const uniforms: Record<string, THREE.IUniform> = { uTime: SH.uTime };
    if (lit) {
      uniforms.uLightPos = { value: R.lightPos };
      uniforms.uLightCol = { value: R.lightCol };
      uniforms.uAmb = { value: new THREE.Vector3(0.05, 0.065, 0.1) };
    }
    const m = new THREE.ShaderMaterial({
      vertexShader: spriteVert,
      fragmentShader: lit ? spriteAlphaFrag : spriteAddFrag,
      uniforms,
      defines: lit ? { LIT: 1 } : {},
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: lit ? THREE.NormalBlending : THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquation: THREE.AddEquation,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = lit ? 3 : 4;
    this.geo = g;
  }

  begin(): void {
    this.n = 0;
  }

  push(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rot: number,
    anchor: number,
    r: number,
    g: number,
    b: number,
    a: number,
    type: number,
    seed: number,
    age: number,
    ground: number
  ): void {
    if (this.n >= this.cap) return;
    const i = this.n++;
    const P = this.aPos.array as Float32Array;
    const S = this.aSize.array as Float32Array;
    const C = this.aCol.array as Float32Array;
    const M = this.aMisc.array as Float32Array;
    P[i * 3] = x;
    P[i * 3 + 1] = y;
    P[i * 3 + 2] = z;
    S[i * 4] = w;
    S[i * 4 + 1] = h;
    S[i * 4 + 2] = rot;
    S[i * 4 + 3] = anchor;
    C[i * 4] = r;
    C[i * 4 + 1] = g;
    C[i * 4 + 2] = b;
    C[i * 4 + 3] = a;
    M[i * 4] = type;
    M[i * 4 + 1] = seed;
    M[i * 4 + 2] = age;
    M[i * 4 + 3] = ground;
  }

  end(): void {
    this.geo.instanceCount = this.n;
    for (const a of [this.aPos, this.aSize, this.aCol, this.aMisc]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

export class SegBatch {
  cap: number;
  n = 0;
  aA: THREE.InstancedBufferAttribute;
  aB: THREE.InstancedBufferAttribute;
  aCol: THREE.InstancedBufferAttribute;
  mesh: THREE.Mesh;
  geo: THREE.InstancedBufferGeometry;

  constructor(cap: number) {
    this.cap = cap;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.aB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [this.aA, this.aB, this.aCol]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.aA);
    g.setAttribute('iB', this.aB);
    g.setAttribute('iCol', this.aCol);
    const m = new THREE.ShaderMaterial({
      vertexShader: segmentVert,
      fragmentShader: segmentFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.geo = g;
  }

  begin(): void {
    this.n = 0;
  }

  push(
    ax: number,
    ay: number,
    az: number,
    aw: number,
    bx: number,
    by: number,
    bz: number,
    bw: number,
    r: number,
    g: number,
    b: number,
    a: number
  ): void {
    if (this.n >= this.cap) return;
    const i = this.n++ * 4;
    const A = this.aA.array as Float32Array;
    const Bq = this.aB.array as Float32Array;
    const C = this.aCol.array as Float32Array;
    A[i] = ax;
    A[i + 1] = ay;
    A[i + 2] = az;
    A[i + 3] = aw;
    Bq[i] = bx;
    Bq[i + 1] = by;
    Bq[i + 2] = bz;
    Bq[i + 3] = bw;
    C[i] = r;
    C[i + 1] = g;
    C[i + 2] = b;
    C[i + 3] = a;
  }

  end(): void {
    this.geo.instanceCount = this.n;
    for (const a of [this.aA, this.aB, this.aCol]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
  }
}

interface DecalSlot {
  life: number;
  max: number;
  a: number;
  seed: number;
  r: number;
  g: number;
  b: number;
  dead?: boolean;
}

export class DecalBatch {
  cap: number;
  G = 4;
  next = 0;
  slots: DecalSlot[] = [];
  pos: THREE.BufferAttribute;
  uv: THREE.BufferAttribute;
  col: THREE.BufferAttribute;
  mesh: THREE.Mesh;
  vps: number;

  constructor(cap: number) {
    this.cap = cap;
    const vps = (this.G + 1) * (this.G + 1);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(cap * vps * 3), 3);
    this.uv = new THREE.BufferAttribute(new Float32Array(cap * vps * 2), 2);
    this.col = new THREE.BufferAttribute(new Float32Array(cap * vps * 4), 4);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.col.setUsage(THREE.DynamicDrawUsage);
    const idx: number[] = [];
    for (let s = 0; s < cap; s++) {
      this.slots.push({ life: 0, max: 1, a: 0, seed: 0, r: 0, g: 0, b: 0 });
      for (let j = 0; j <= this.G; j++) {
        for (let i = 0; i <= this.G; i++) {
          const o = s * vps + j * (this.G + 1) + i;
          (this.uv.array as Float32Array)[o * 2] = (i / this.G) * 2 - 1;
          (this.uv.array as Float32Array)[o * 2 + 1] = (j / this.G) * 2 - 1;
        }
      }
      for (let j = 0; j < this.G; j++) {
        for (let i = 0; i < this.G; i++) {
          const a = s * vps + j * (this.G + 1) + i;
          const b = a + 1;
          const c = a + this.G + 2;
          const d = a + this.G + 1;
          idx.push(a, d, c, a, c, b);
        }
      }
    }
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
    g.setAttribute('aCol', this.col);
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      vertexShader: decalVert,
      fragmentShader: decalFrag,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.vps = vps;
  }

  add(
    heightAt: (x: number, z: number) => number,
    x: number,
    z: number,
    size: number,
    r: number,
    g: number,
    b: number,
    alpha: number,
    life: number
  ): void {
    const s = this.next;
    this.next = (this.next + 1) % this.cap;
    const sl = this.slots[s];
    sl.life = life;
    sl.max = life;
    sl.a = alpha;
    sl.seed = Math.floor(rnd() * 90) + 1;
    sl.r = r;
    sl.g = g;
    sl.b = b;
    const P = this.pos.array as Float32Array;
    const rot = rnd() * TAU;
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    for (let j = 0; j <= this.G; j++) {
      for (let i = 0; i <= this.G; i++) {
        const o = (s * this.vps + j * (this.G + 1) + i) * 3;
        const lx = ((i / this.G) * 2 - 1) * size;
        const lz = ((j / this.G) * 2 - 1) * size;
        const wx = x + lx * cs - lz * sn;
        const wz = z + lx * sn + lz * cs;
        P[o] = wx;
        P[o + 1] = heightAt(wx, wz) + 0.05;
        P[o + 2] = wz;
      }
    }
    this.pos.needsUpdate = true;
  }

  update(dt: number): void {
    const C = this.col.array as Float32Array;
    for (let s = 0; s < this.cap; s++) {
      const sl = this.slots[s];
      if (sl.life <= 0 && sl.dead) continue;
      sl.life -= dt;
      const k = sl.life <= 0 ? 0 : Math.min(1, sl.life / (sl.max * 0.25)) * sl.a;
      sl.dead = sl.life <= 0;
      for (let v = 0; v < this.vps; v++) {
        const o = (s * this.vps + v) * 4;
        C[o] = sl.r;
        C[o + 1] = sl.g;
        C[o + 2] = sl.b;
        C[o + 3] = sl.seed + Math.min(0.97, k);
      }
    }
    this.col.needsUpdate = true;
  }

  clear(): void {
    for (const sl of this.slots) sl.life = 0;
  }
}

interface FxPart {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  r: number;
  g: number;
  b: number;
  grav: number;
  drag: number;
  streak: number;
  rise: number;
  bounce: number;
  seed: number;
  wob: number;
}

interface FxSmoke {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  r: number;
  g: number;
  b: number;
  a: number;
  drag: number;
  seed: number;
  rise: number;
}

interface FxTimed {
  type: number;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  r: number;
  g: number;
  b: number;
  a: number;
  life: number;
  max: number;
  rot: number;
  ground: number;
  grow: number;
  seed: number;
  anchor: number;
}

interface FxBolt {
  a: Vec3Tuple;
  b: Vec3Tuple;
  life: number;
  max: number;
  col: ColorTuple;
  width: number;
  seed: number;
  re: number;
  pts: Vec3Tuple[] | null;
  fork?: number;
  fd?: Vec3Tuple;
}

export const FX = {
  add: null as unknown as SpriteBatch,
  alpha: null as unknown as SpriteBatch,
  segs: null as unknown as SegBatch,
  decals: null as unknown as DecalBatch,
  parts: [] as FxPart[],
  smokes: [] as FxSmoke[],
  flames: [] as FlameInstance[],
  timed: [] as FxTimed[],
  bolts: [] as FxBolt[],
  shake: 0,
  shakeK: 1,
  shakeX: 0,
  shakeY: 0,
  groundAt: (_x: number, _z: number): number => 0,
};

export function initFX(): void {
  FX.add = new SpriteBatch(2600, false);
  FX.alpha = new SpriteBatch(700, true);
  FX.segs = new SegBatch(600);
  FX.decals = new DecalBatch(40);
  R.scene.add(FX.add.mesh, FX.alpha.mesh, FX.segs.mesh, FX.decals.mesh);
}

export function fxPart(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  life: number,
  size: number,
  r: number,
  g: number,
  b: number,
  o?: { grav?: number; drag?: number; streak?: number; rise?: number; bounce?: number; wob?: number }
): void {
  if (FX.parts.length > 1700) return;
  FX.parts.push({
    x,
    y,
    z,
    vx,
    vy,
    vz,
    life,
    max: life,
    size,
    r,
    g,
    b,
    grav: (o && o.grav) || 0,
    drag: (o && o.drag) || 0,
    streak: (o && o.streak) || 0,
    rise: (o && o.rise) || 0,
    bounce: (o && o.bounce) || 0,
    seed: rnd() * 100,
    wob: (o && o.wob) || 0,
  });
}

export function fxSmoke(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  life: number,
  size: number,
  grow: number,
  r: number,
  g: number,
  b: number,
  a: number,
  o?: { drag?: number; rise?: number }
): void {
  if (FX.smokes.length > 640) return;
  FX.smokes.push({
    x,
    y,
    z,
    vx,
    vy,
    vz,
    life,
    max: life,
    size,
    grow,
    r,
    g,
    b,
    a,
    drag: o && o.drag !== undefined ? o.drag : 1.2,
    seed: rnd() * 100,
    rise: (o && o.rise) || 0,
  });
}

export function fxSparks(
  x: number,
  y: number,
  z: number,
  n: number,
  speed: number,
  r: number,
  g: number,
  b: number,
  o: { lo?: number; hi?: number; life?: number; size?: number; grav?: number } = {}
): void {
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const e = rr(o.lo === undefined ? 0.1 : o.lo, o.hi === undefined ? 1.3 : o.hi);
    const s = speed * rr(0.4, 1);
    fxPart(
      x,
      y,
      z,
      Math.cos(a) * Math.cos(e) * s,
      Math.sin(e) * s,
      Math.sin(a) * Math.cos(e) * s,
      rr(0.25, 0.6) * (o.life || 1),
      o.size || 0.07,
      r,
      g,
      b,
      { grav: o.grav === undefined ? 9 : o.grav, drag: 0.6, streak: 1, bounce: 0.35 }
    );
  }
}

export function fxEmbers(
  x: number,
  y: number,
  z: number,
  n: number,
  spread: number,
  r = 1,
  g = 0.5,
  b = 0.12
): void {
  for (let i = 0; i < n; i++) {
    fxPart(
      x + rr(-spread, spread),
      y + rr(0, spread),
      z + rr(-spread, spread),
      rr(-0.25, 0.25),
      rr(0.7, 1.9),
      rr(-0.25, 0.25),
      rr(0.9, 2.2),
      rr(0.05, 0.09),
      r * rr(1.6, 3),
      g * rr(1.2, 2.4),
      b * 2,
      { drag: 0.3, wob: 1, rise: 0.25 }
    );
  }
}

export function fxDust(
  x: number,
  y: number,
  z: number,
  n: number,
  size: number,
  o: { c?: ColorTuple; speed?: number; up?: number; life?: number; a?: number } = {}
): void {
  const c = o.c || [0.34, 0.3, 0.27];
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const s = rr(0.3, 1) * (o.speed || 1.3);
    fxSmoke(
      x + Math.cos(a) * size * 0.3,
      y + rr(0, 0.15),
      z + Math.sin(a) * size * 0.3,
      Math.cos(a) * s,
      rr(0.2, 0.7) * (o.up || 1),
      Math.sin(a) * s,
      rr(0.5, 1.1) * (o.life || 1),
      size * rr(0.5, 0.9),
      size * 1.2,
      c[0],
      c[1],
      c[2],
      o.a || 0.5,
      { drag: 2.4 }
    );
  }
}

export function fxTimed(
  type: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
  a: number,
  life: number,
  o: { rot?: number; ground?: boolean; grow?: number; anchor?: number } = {}
): void {
  FX.timed.push({
    type,
    x,
    y,
    z,
    w,
    h,
    r,
    g,
    b,
    a,
    life,
    max: life,
    rot: o.rot || 0,
    ground: o.ground ? 1 : 0,
    grow: o.grow || 0,
    seed: rnd() * 50,
    anchor: o.anchor || 0,
  });
}

export function fxExplosion(x: number, y: number, z: number, sc = 1): void {
  lightFlash(x, y + 1.1, z, 0xffb060, 520 * sc * sc, 0.4, 20 + sc * 6);
  fxTimed(3, x, y + 0.45 * sc, z, 2.6 * sc, 2.6 * sc, 5.0, 4.2, 3.2, 1, 0.42, { grow: 1.3 });
  fxTimed(5, x, y + 0.4 * sc, z, 4.2 * sc, 4.2 * sc, 3.5, 2.4, 1.2, 1, 0.12);
  fxTimed(4, x, y + 0.08, z, 5.4 * sc, 5.4 * sc, 1.6, 1.0, 0.5, 0.55, 0.4, { ground: true });
  fxSparks(x, y + 0.2, z, Math.round(22 * sc), 7.5 * sc, 3.2, 1.7, 0.5, { size: 0.08 });
  for (let i = 0; i < 9 * sc; i++) {
    const a = rnd() * TAU;
    const s = rr(0.4, 1.6) * sc;
    fxSmoke(
      x + Math.cos(a) * 0.3,
      y + rr(0.2, 0.7),
      z + Math.sin(a) * 0.3,
      Math.cos(a) * s,
      rr(0.6, 1.7),
      Math.sin(a) * s,
      rr(1.6, 3.4),
      rr(0.7, 1.1) * sc,
      1.5 * sc,
      0.2,
      0.19,
      0.19,
      0.62,
      { drag: 1.5, rise: 0.25 }
    );
  }
  fxDust(x, y, z, 6, 0.9 * sc, { speed: 2.6 });
  FX.shake = Math.min(1.2, FX.shake + 0.32 * sc);
}

export function fxBolt(
  a: Vec3Tuple,
  b: Vec3Tuple,
  life = 0.22,
  col: ColorTuple = [0.55, 0.8, 1.6],
  width = 0.09
): void {
  FX.bolts.push({
    a: a.slice() as Vec3Tuple,
    b: b.slice() as Vec3Tuple,
    life,
    max: life,
    col,
    width,
    seed: Math.floor(rnd() * 1000),
    re: 0,
    pts: null,
  });
}

export function addFlame(o: Partial<FlameInstance> & { x: number; y: number; z: number }): FlameInstance {
  const f: FlameInstance = Object.assign(
    {
      size: 1,
      r: 1,
      g: 1,
      b: 1,
      embers: 1,
      glow: 1,
      on: 1,
      seed: rnd() * 10,
      acc: rnd(),
      layers: 1,
      alive: true,
      smoke: 0,
    },
    o
  );
  FX.flames.push(f);
  return f;
}

export function removeFlame(f: FlameInstance | null | undefined): void {
  if (!f) return;
  f.alive = false;
  const i = FX.flames.indexOf(f);
  if (i >= 0) swapRemove(FX.flames, i);
}

export function updateFX(dt: number, t: number): void {
  const A = FX.add;
  const AL = FX.alpha;
  const SG = FX.segs;
  const groundAt = FX.groundAt;
  A.begin();
  AL.begin();
  SG.begin();
  const rx = Math.cos(CAM.yaw);
  const rz = -Math.sin(CAM.yaw);
  const se = Math.sin(CAM.elev);
  const ce = Math.cos(CAM.elev);
  const ux = -se * Math.sin(CAM.yaw);
  const uy = ce;
  const uz = -se * Math.cos(CAM.yaw);
  for (const f of FX.flames) {
    const on = f.on;
    if (on <= 0.01) continue;
    const s = f.size * (0.9 + 0.1 * on);
    const fl = 0.88 + 0.12 * n1(t * 8 + f.seed * 3, f.seed);
    for (let k = 0; k < f.layers; k++) {
      const kk = k / Math.max(1, f.layers);
      const w = s * (1 - kk * 0.28) * (0.92 + 0.08 * fl);
      const h = s * (1.55 - kk * 0.2) * (0.75 + 0.25 * on);
      A.push(
        f.x + (k ? Math.sin(f.seed * 9 + k * 2.1) * s * 0.16 : 0),
        f.y - s * 0.08,
        f.z + (k ? Math.cos(f.seed * 5 + k * 1.7) * s * 0.16 : 0),
        w,
        h,
        0,
        1,
        f.r * 3.3,
        f.g * 3.3,
        f.b * 3.3,
        on,
        1,
        f.seed + k * 3.7,
        0,
        0
      );
    }
    if (f.glow > 0) {
      A.push(
        f.x,
        f.y + s * 0.5,
        f.z,
        s * 4.2,
        s * 4.2,
        0,
        0,
        f.r * 1.0,
        f.g * 0.5,
        f.b * 0.16,
        0.2 * f.glow * on * fl,
        2,
        0,
        0,
        0
      );
    }
    f.acc += dt * (2.2 + 5 * s) * f.embers * on;
    while (f.acc >= 1) {
      f.acc -= 1;
      fxPart(
        f.x + rr(-0.25, 0.25) * s,
        f.y + s * rr(0.3, 1.1),
        f.z + rr(-0.25, 0.25) * s,
        rr(-0.3, 0.3),
        rr(0.8, 2.0) * (0.7 + s * 0.3),
        rr(-0.3, 0.3),
        rr(0.8, 2.0) * (0.7 + s * 0.35),
        rr(0.045, 0.085),
        f.r * rr(1.8, 3.2),
        f.g * rr(0.7, 1.4),
        f.b * 0.25,
        { drag: 0.25, wob: 1, rise: 0.3 }
      );
    }
    if (f.smoke > 0) {
      f.sacc = (f.sacc || 0) + dt * f.smoke * on;
      while (f.sacc >= 1) {
        f.sacc -= 1;
        fxSmoke(
          f.x + rr(-0.2, 0.2) * s,
          f.y + s * 1.3,
          f.z + rr(-0.2, 0.2) * s,
          rr(-0.15, 0.15),
          rr(0.9, 1.5),
          rr(-0.15, 0.15),
          rr(2.5, 4.5),
          s * 0.7,
          s * 1.6,
          0.16,
          0.15,
          0.16,
          0.22,
          { drag: 0.25, rise: 0.1 }
        );
      }
    }
  }
  const P = FX.parts;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i];
    p.life -= dt;
    if (p.life <= 0) {
      swapRemove(P, i);
      continue;
    }
    p.vy += (p.rise - p.grav) * dt;
    const dr = Math.exp(-p.drag * dt);
    p.vx *= dr;
    p.vy *= dr;
    p.vz *= dr;
    if (p.wob) {
      p.vx += n1(t * 1.7 + p.seed, p.seed) * dt * 1.4;
      p.vz += n1(t * 1.3 + p.seed * 2, p.seed + 3) * dt * 1.4;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.bounce) {
      const gy = groundAt(p.x, p.z) + 0.03;
      if (p.y < gy) {
        p.y = gy;
        p.vy = -p.vy * p.bounce;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
    }
    const k = p.life / p.max;
    const fade = Math.min(1, k * 2.5) * (p.wob ? 0.7 + 0.3 * Math.sin(t * 30 + p.seed) : 1);
    if (p.streak) {
      const sx = p.vx * rx + p.vz * rz;
      const sy = p.vx * ux + p.vy * uy + p.vz * uz;
      const sp = Math.hypot(sx, sy);
      A.push(
        p.x,
        p.y,
        p.z,
        p.size * (1 + sp * 0.22),
        p.size * 0.8,
        Math.atan2(sy, sx),
        0,
        p.r,
        p.g * (0.4 + 0.6 * k),
        p.b * k,
        fade,
        6,
        0,
        0,
        0
      );
    } else {
      A.push(
        p.x,
        p.y,
        p.z,
        p.size,
        p.size,
        0,
        0,
        p.r,
        p.g * (0.35 + 0.65 * k),
        p.b * k,
        fade,
        0,
        0,
        0,
        0
      );
    }
  }
  const Sm = FX.smokes;
  for (let i = Sm.length - 1; i >= 0; i--) {
    const p = Sm[i];
    p.life -= dt;
    if (p.life <= 0) {
      swapRemove(Sm, i);
      continue;
    }
    const dr = Math.exp(-p.drag * dt);
    p.vx *= dr;
    p.vy = p.vy * dr + p.rise * dt;
    p.vz *= dr;
    p.x += (p.vx + 0.12) * dt;
    p.y += p.vy * dt;
    p.z += (p.vz + 0.05) * dt;
    const k = 1 - p.life / p.max;
    const sz = p.size + p.grow * (1 - Math.exp(-k * 3));
    AL.push(
      p.x,
      p.y,
      p.z,
      sz,
      sz,
      p.seed,
      0,
      p.r,
      p.g,
      p.b,
      p.a * Math.min(1, k * 8) * (1 - k) * (1 - k * 0.3),
      0,
      p.seed,
      k,
      0
    );
  }
  const Tm = FX.timed;
  for (let i = Tm.length - 1; i >= 0; i--) {
    const s = Tm[i];
    s.life -= dt;
    if (s.life <= 0) {
      swapRemove(Tm, i);
      continue;
    }
    const k = 1 - s.life / s.max;
    const g = 1 + s.grow * (1 - Math.exp(-k * 4));
    A.push(
      s.x,
      s.y,
      s.z,
      s.w * g,
      s.h * g,
      s.rot,
      s.anchor,
      s.r,
      s.g,
      s.b,
      s.a,
      s.type,
      s.seed,
      k,
      s.ground
    );
  }
  const Bo = FX.bolts;
  for (let i = Bo.length - 1; i >= 0; i--) {
    const b = Bo[i];
    b.life -= dt;
    if (b.life <= 0) {
      swapRemove(Bo, i);
      continue;
    }
    b.re -= dt;
    if (!b.pts || b.re <= 0) {
      b.re = 0.045;
      const n = Math.max(
        3,
        Math.round(Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1], b.b[2] - b.a[2]) / 0.45)
      );
      const pts: Vec3Tuple[] = [];
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        const j = Math.sin(u * Math.PI) * 0.34;
        pts.push([
          lerp(b.a[0], b.b[0], u) + rr(-j, j),
          lerp(b.a[1], b.b[1], u) + rr(-j, j),
          lerp(b.a[2], b.b[2], u) + rr(-j, j),
        ]);
      }
      b.pts = pts;
      b.fork = rnd() < 0.7 ? Math.floor(rr(1, n - 1)) : -1;
      b.fd = [rr(-1, 1), rr(-0.2, 0.8), rr(-1, 1)];
    }
    const k = b.life / b.max;
    const c = b.col;
    const w = b.width * (0.5 + 0.5 * k);
    for (let j = 0; j < b.pts.length - 1; j++) {
      const p = b.pts[j];
      const q = b.pts[j + 1];
      SG.push(p[0], p[1], p[2], w, q[0], q[1], q[2], w, c[0] * 4, c[1] * 4, c[2] * 4, k);
      SG.push(
        p[0],
        p[1],
        p[2],
        w * 3.5,
        q[0],
        q[1],
        q[2],
        w * 3.5,
        c[0],
        c[1],
        c[2],
        k * 0.35
      );
    }
    if (b.fork && b.fork > 0 && b.fd) {
      const p = b.pts[b.fork];
      SG.push(
        p[0],
        p[1],
        p[2],
        w * 0.7,
        p[0] + b.fd[0] * 0.7,
        p[1] + b.fd[1] * 0.7,
        p[2] + b.fd[2] * 0.7,
        w * 0.2,
        c[0] * 3,
        c[1] * 3,
        c[2] * 3,
        k
      );
    }
  }
  FX.decals.update(dt);
  FX.shake = Math.max(0, FX.shake - dt * 2.6);
  const sh = FX.shake * FX.shake * FX.shakeK;
  FX.shakeX = n1(t * 31, 7) * sh * 0.22;
  FX.shakeY = n1(t * 37, 9) * sh * 0.22;
}

export function endFX(): void {
  FX.add.end();
  FX.alpha.end();
  FX.segs.end();
}

export function clearFX(): void {
  FX.parts.length = 0;
  FX.smokes.length = 0;
  FX.timed.length = 0;
  FX.bolts.length = 0;
  FX.decals.clear();
}
