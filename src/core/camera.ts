import * as THREE from 'three';
import { PI, clamp, damp, lerp, smooth } from './util';
import { G } from './state';
import type { CameraState } from './types';
import { R } from '@/render/post';
import { FX } from '@/render/fx';
import { BH } from '@/world/layout';

export const CAM: CameraState = {
  yaw: PI / 4,
  elev: (38 * PI) / 180,
  dist: 90,
  x: 0,
  y: 0,
  z: 0,
  zoom: 1,
  fx: 0,
  fz: 0,
  sx: 0,
  sz: 0,
  man: false,
  mx: 0,
  mz: 0,
  mzoom: 1,
  base: 27,
  aspect: 1.6,
  za: null,
};

const _cr = new THREE.Vector3();
const _cu = new THREE.Vector3();
const _cd = new THREE.Vector3();
const _ct = new THREE.Vector3();

export function applyCamera(): void {
  const cam = R.cam;
  const e = CAM.elev;
  const sy = Math.sin(CAM.yaw);
  const cy = Math.cos(CAM.yaw);
  _cd.set(Math.cos(e) * sy, Math.sin(e), Math.cos(e) * cy);
  _cr.set(cy, 0, -sy);
  _cu.set(-Math.sin(e) * sy, Math.cos(e), -Math.sin(e) * cy);
  const aspect = R.dw / R.dh;
  const base = Math.max(R.viewH, lerp(R.fitTall, R.fitW, smooth(0.62, 1.15, aspect)) / aspect);
  const vh = base / CAM.zoom;
  CAM.base = base;
  CAM.aspect = aspect;
  R.px = vh / R.ih;
  R.viewW = vh * aspect;
  R.dofScale = base / R.viewH / CAM.zoom;
  _ct
    .set(CAM.x, CAM.y, CAM.z)
    .addScaledVector(_cr, FX.shakeX)
    .addScaledVector(_cu, FX.shakeY - R.shiftY + ((R.hudTop || 0) / R.dh) * vh * 0.5);
  if (R.pixelMode) {
    const u = _ct.dot(_cr);
    const v = _ct.dot(_cu);
    const us = Math.round(u / R.px) * R.px;
    const vs = Math.round(v / R.px) * R.px;
    R.sub.set((u - us) / R.px, (v - vs) / R.px);
    R.ditherOfs.set(((Math.round(us / R.px) % 8) + 8) % 8, ((Math.round(vs / R.px) % 8) + 8) % 8);
    _ct.addScaledVector(_cr, us - u).addScaledVector(_cu, vs - v);
  } else {
    R.sub.set(0, 0);
  }
  cam.left = (-vh * aspect) / 2;
  cam.right = (vh * aspect) / 2;
  cam.top = vh / 2;
  cam.bottom = -vh / 2;
  cam.near = 1;
  cam.far = 210;
  cam.position.copy(_ct).addScaledVector(_cd, CAM.dist);
  cam.up.set(0, 1, 0);
  cam.lookAt(_ct);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  R.focusZ = CAM.dist;
  R.dofD = (BH - _ct.x) * _cd.x - _ct.y * _cd.y + (BH - _ct.z) * _cd.z;
}

export function updateCamera(dt: number): void {
  let wx = 0;
  let wz = 0;
  let ws = 7;
  let boss = false;
  if (G.phase === 'play' || G.phase === 'defeat') {
    for (const m of G.mons) {
      if (m.dead || (!m.vis && !m.fly)) continue;
      let w = 1 + 2.5 * m.prog;
      if (m.foe) w *= 2.4;
      if (m.flash > 0) w *= 1.5;
      if (m.def.boss) {
        w *= 16;
        boss = true;
      }
      wx += m.x * w;
      wz += m.z * w;
      ws += w;
    }
    for (const t of G.towers) {
      if (t.recent > 5) {
        const w = Math.min(4, t.recent / 20);
        wx += t.x * w;
        wz += t.z * w;
        ws += w;
      }
    }
  }
  let tx = wx / ws;
  let tz = wz / ws;
  const l = Math.hypot(tx, tz);
  const lim = lerp(10.5, 6.5, smooth(0.62, 1.15, CAM.aspect));
  if (l > lim) {
    tx *= lim / l;
    tz *= lim / l;
  }
  const away = G.phase === 'clear' || G.phase === 'crumble' || G.phase === 'rise';
  if (away) {
    tx = 0;
    tz = 0;
  }
  CAM.fx = damp(CAM.fx, tx, 0.9, dt);
  CAM.fz = damp(CAM.fz, tz, 0.9, dt);
  CAM.sx = damp(CAM.sx, CAM.fx, 0.8, dt);
  CAM.sz = damp(CAM.sz, CAM.fz, 0.8, dt);
  if (away) {
    CAM.man = false;
    CAM.za = null;
  }
  if (CAM.za) {
    const a = CAM.za;
    const z0 = CAM.man ? CAM.mzoom : CAM.zoom;
    const r = a.to / z0;
    camZoomAt(Math.pow(r, 1 - Math.exp(-dt * (a.rate || 9))), a.px, a.py);
    if (Math.abs(Math.log(a.to / CAM.mzoom)) < 0.012 || Math.abs(CAM.mzoom - z0) < 1e-5) {
      CAM.za = null;
    }
  }
  if (CAM.man) {
    CAM.x = CAM.sx = CAM.mx;
    CAM.z = CAM.sz = CAM.mz;
    CAM.zoom = CAM.mzoom;
  } else {
    CAM.x = CAM.sx;
    CAM.z = CAM.sz;
    const zt = away ? 0.62 : G.phase === 'defeat' ? 0.92 : boss ? 1.14 : 1;
    CAM.zoom = damp(CAM.zoom, zt, zt < CAM.zoom ? 1.1 : 0.7, dt);
  }
  CAM.y = damp(CAM.y, away ? -2.2 : 0.4, 1, dt);
  const lk = window.__cw && window.__cw.lock;
  if (lk) {
    CAM.x = lk[0];
    CAM.z = lk[1];
    CAM.zoom = lk[2] || 1;
  }
}

export function camGrab(): void {
  if (!CAM.man) {
    CAM.man = true;
    CAM.mx = CAM.x;
    CAM.mz = CAM.z;
    CAM.mzoom = CAM.zoom;
  }
}

export function camZoomMin(): number {
  return Math.min(1, (CAM.base * CAM.aspect) / 56, CAM.base / 46);
}

export function camPan(dx: number, dy: number): void {
  if (G.phase === 'crumble' || G.phase === 'rise' || G.phase === 'clear') return;
  camGrab();
  const upp = (CAM.base * CAM.aspect) / CAM.mzoom / R.dw;
  const se = Math.sin(CAM.elev);
  const sy = Math.sin(CAM.yaw);
  const cy = Math.cos(CAM.yaw);
  const du = dx * upp;
  const dv = -dy * upp;
  CAM.mx = clamp(CAM.mx - cy * du + (sy * dv) / se, -17, 17);
  CAM.mz = clamp(CAM.mz + sy * du + (cy * dv) / se, -17, 17);
}

export function camZoomAt(f: number, px: number, py: number): void {
  if (G.phase === 'crumble' || G.phase === 'rise' || G.phase === 'clear') return;
  camGrab();
  const z0 = CAM.mzoom;
  const z1 = clamp(z0 * f, camZoomMin(), 3);
  const k = 1 - z0 / z1;
  const upp = (CAM.base * CAM.aspect) / z0 / R.dw;
  const a = (px - R.dw / 2) * upp * k;
  const b = (-(py - R.dh / 2) * upp * k) / Math.sin(CAM.elev);
  const sy = Math.sin(CAM.yaw);
  const cy = Math.cos(CAM.yaw);
  CAM.mx = clamp(CAM.mx + cy * a - sy * b, -17, 17);
  CAM.mz = clamp(CAM.mz - sy * a - cy * b, -17, 17);
  CAM.mzoom = z1;
}

export function camReset(): void {
  CAM.man = false;
  CAM.za = null;
}

export function camZoomTo(z: number, px?: number, py?: number, rate?: number): void {
  CAM.za = {
    to: clamp(z, camZoomMin(), 3),
    px: px === undefined ? R.dw / 2 : px,
    py: py === undefined ? R.dh / 2 : py,
    rate,
  };
}

export function camZoomNow(): number {
  return CAM.za ? CAM.za.to : CAM.man ? CAM.mzoom : CAM.zoom;
}

export function camZoomBy(f: number): void {
  camZoomTo(camZoomNow() * f);
}
