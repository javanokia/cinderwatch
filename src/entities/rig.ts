import * as THREE from 'three';
import {
  C,
  HPI,
  PI,
  TAU,
  easeIn,
  easeInOut,
  easeOut,
  lerp,
  makeRng,
  mixC,
  mulC,
  rr,
  smooth,
  swapRemove,
} from '@/core/util';
import type { ColorTuple, Vec3Tuple } from '@/core/types';
import { COL, L_BONE, L_CLOTH, L_METAL, L_PLAIN, L_WOOD, Soup, gDome, gTorus } from '@/render/gfx';
import { R } from '@/render/post';
import { MAT } from '@/world/terrain';
import { clothPanel } from '@/world/props';
import { initBestiary } from './bestiary';

let RIG_CAPTURE: ((batch: PartBatch, mat: THREE.Matrix4, tint: ColorTuple | null) => void) | null = null;

export class PartBatch {
  static all: PartBatch[] = [];
  cap: number;
  n = 0;
  mesh: THREE.InstancedMesh;
  flash: THREE.InstancedBufferAttribute;
  rad: number;

  constructor(build: (S: Soup) => void, cap: number, o: { shadow?: boolean; rad?: number } = {}) {
    const S = new Soup();
    build(S);
    const geo = S.build();
    this.cap = cap;
    const m = (this.mesh = new THREE.InstancedMesh(geo, MAT.inst, cap));
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.flash = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    this.flash.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFlash', this.flash);
    m.frustumCulled = false;
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    m.count = 0;
    this.rad = o.rad || 0.1;
    R.scene.add(m);
    PartBatch.all.push(this);
  }

  put(mat: THREE.Matrix4, flash = 0, tint: ColorTuple | null = null): void {
    if (RIG_CAPTURE) {
      RIG_CAPTURE(this, mat, tint);
      return;
    }
    if (this.n >= this.cap) return;
    const i = this.n++;
    mat.toArray(this.mesh.instanceMatrix.array, i * 16);
    const c = this.mesh.instanceColor!.array as Float32Array;
    if (tint) {
      c[i * 3] = tint[0];
      c[i * 3 + 1] = tint[1];
      c[i * 3 + 2] = tint[2];
    } else {
      c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = 1;
    }
    (this.flash.array as Float32Array)[i] = flash;
  }

  end(): void {
    const m = this.mesh;
    m.count = this.n;
    m.visible = this.n > 0;
    if (this.n) {
      for (const a of [m.instanceMatrix, m.instanceColor!, this.flash]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }
}

export function beginParts(): void {
  for (const b of PartBatch.all) b.n = 0;
}
export function endParts(): void {
  for (const b of PartBatch.all) b.end();
}

const _rq = new THREE.Quaternion();
const _re = new THREE.Euler();
const _rv = new THREE.Vector3();
const _rs = new THREE.Vector3();
const _rm = new THREE.Matrix4();
export const _M: THREE.Matrix4[] = [];
for (let i = 0; i < 28; i++) _M.push(new THREE.Matrix4());

export function xf(
  out: THREE.Matrix4,
  parent: THREE.Matrix4 | null,
  px: number,
  py: number,
  pz: number,
  rx: number,
  ry: number,
  rz: number,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.Matrix4 {
  _rq.setFromEuler(_re.set(rx, ry, rz, 'XYZ'));
  _rm.compose(_rv.set(px, py, pz), _rq, _rs.set(sx, sy, sz));
  if (parent) out.multiplyMatrices(parent, _rm);
  else out.copy(_rm);
  return out;
}

export interface HumanKit {
  pelvis: PartBatch;
  torso: PartBatch;
  head: PartBatch;
  uArm: PartBatch;
  lArm: PartBatch;
  uLeg: PartBatch;
  lLeg: PartBatch;
}

export interface KitRegistry {
  skel: HumanKit;
  foot: HumanKit;
  giant: HumanKit;
  ogre: HumanKit;
  golem: HumanKit;
  item: Record<string, PartBatch>;
  rat: { body: PartBatch; leg: PartBatch; tail: PartBatch };
  slime: { body: PartBatch };
  bat: { body: PartBatch; wing: PartBatch };
  arrow: PartBatch;
  shell: PartBatch;
  coin: PartBatch;
  goo: PartBatch;
  rubble: PartBatch;
  plank: PartBatch;
  marker: PartBatch;
  spider: { body: PartBatch; leg: PartBatch };
  wolf: { body: PartBatch; leg: PartBatch; tail: PartBatch };
  wraith: { body: PartBatch; arm: PartBatch };
  garg: { body: PartBatch; wing: PartBatch };
  wisp: { core: PartBatch };
  toad: { body: PartBatch; legR: PartBatch; legL: PartBatch };
}

export const KIT = {} as KitRegistry;

export function humanKit(style: 'skel' | 'giant' | 'foot' | 'ogre', cap: number): HumanKit {
  const k = {} as HumanKit;
  const limb = cap * 2;
  if (style === 'skel' || style === 'giant') {
    const G = style === 'giant';
    const bone = G ? mulC(COL.bone, 0.82) : COL.bone;
    const bd = G ? mulC(COL.boneD, 0.8) : COL.boneD;
    const o = () => ({ l: L_BONE, jit: 0.05 });
    k.pelvis = new PartBatch(
      (S) => {
        S.box(0.27, 0.1, 0.15, 0, 0, 0, bd, o());
        S.box(0.08, 0.13, 0.08, 0, 0.09, -0.01, bone, o());
        if (G) {
          for (const s of [-1, 1]) S.box(0.1, 0.16, 0.17, s * 0.14, -0.02, 0, bone, o());
          clothPanel(S, {
            x0: -0.13,
            x1: 0.13,
            yTop: -0.03,
            len: 0.3,
            z: 0.09,
            col: mulC(COL.clothD, 1.4),
            rng: makeRng(5),
            sway: 0,
            nx: 3,
            ny: 4,
          });
        }
      },
      cap,
      { rad: 0.1 }
    );
    k.torso = new PartBatch(
      (S) => {
        S.box(0.07, 0.43, 0.07, 0, 0.21, -0.03, bd, o());
        const ribs = G ? [0.1, 0.16, 0.22, 0.28, 0.34] : [0.15, 0.24, 0.33];
        for (const y of ribs) {
          S.box(0.31 - (0.34 - y) * 0.25, G ? 0.04 : 0.055, 0.21, 0, y, 0.01, bone, o());
        }
        S.box(0.39, 0.07, 0.12, 0, 0.43, 0, bone, o());
        S.box(0.06, 0.25, 0.03, 0, 0.25, 0.11, bone, o());
        if (G) {
          for (const s of [-1, 1]) {
            S.cone(0.05, 0.16, s * 0.2, 0.52, 0, bone, { n: 4, l: L_BONE });
            S.cone(0.04, 0.12, s * 0.13, 0.5, -0.04, bd, { n: 4, l: L_BONE });
          }
          for (let v = 0; v < 4; v++) S.box(0.05, 0.03, 0.06, 0, 0.1 + v * 0.09, -0.08, bone, o());
        }
      },
      cap,
      { rad: 0.16 }
    );
    k.head = new PartBatch(
      (S) => {
        S.sph(0.15, 0, 0.17, 0, bone, { sc: [1, 0.95, 1.08], l: L_BONE, w: 7, h: 5, smooth: false });
        S.box(0.17, 0.08, 0.14, 0, 0.04, 0.035, bd, o());
        for (const s of [-1, 1]) S.box(0.066, 0.062, 0.05, s * 0.058, 0.185, 0.132, COL.black, { jit: 0 });
        S.box(0.03, 0.04, 0.04, 0, 0.12, 0.152, COL.black, { jit: 0 });
        if (G) {
          for (const s of [-1, 1]) {
            S.seg([s * 0.12, 0.24, 0], [s * 0.27, 0.36, 0.03], 0.05, 0.035, bd, { l: L_BONE, n: 5 });
            S.seg([s * 0.27, 0.36, 0.03], [s * 0.3, 0.52, 0.1], 0.035, 0.008, bone, { l: L_BONE, n: 5 });
          }
          for (let t = -2; t <= 2; t++) S.box(0.022, 0.04, 0.02, t * 0.032, 0.005, 0.1, bone, { jit: 0 });
        }
      },
      cap,
      { rad: 0.15 }
    );
    k.uArm = new PartBatch(
      (S) => {
        S.box(0.062, 0.25, 0.062, 0, -0.125, 0, bone, o());
        S.box(0.085, 0.06, 0.085, 0, -0.26, 0, bd, o());
      },
      limb,
      { rad: 0.06, shadow: false }
    );
    k.lArm = new PartBatch(
      (S) => {
        S.box(0.052, 0.25, 0.052, 0, -0.125, 0, bone, o());
        S.box(0.08, 0.08, 0.08, 0, -0.28, 0, bd, o());
      },
      limb,
      { rad: 0.06, shadow: false }
    );
    k.uLeg = new PartBatch(
      (S) => {
        S.box(0.076, 0.27, 0.076, 0, -0.135, 0, bone, o());
        S.box(0.09, 0.06, 0.09, 0, -0.28, 0, bd, o());
      },
      limb,
      { rad: 0.07, shadow: false }
    );
    k.lLeg = new PartBatch(
      (S) => {
        S.box(0.062, 0.28, 0.062, 0, -0.14, 0, bone, o());
        S.box(0.09, 0.05, 0.19, 0, -0.295, 0.05, bd, o());
      },
      limb,
      { rad: 0.07, shadow: false }
    );
  } else if (style === 'foot') {
    const mail = COL.steel;
    const cloth = mulC(COL.clothB, 1.75);
    const lea = COL.leather;
    k.pelvis = new PartBatch(
      (S) => {
        S.box(0.28, 0.14, 0.19, 0, 0, 0, mulC(COL.clothD, 1.6), { l: L_CLOTH });
        S.box(0.3, 0.05, 0.2, 0, 0.06, 0, lea, {});
      },
      cap,
      { rad: 0.12 }
    );
    k.torso = new PartBatch(
      (S) => {
        S.box(0.34, 0.4, 0.22, 0, 0.21, 0, cloth, { l: L_CLOTH, jit: 0 });
        S.box(0.12, 0.34, 0.23, 0, 0.2, 0, mulC(cloth, 0.62), { l: L_CLOTH, jit: 0 });
        S.box(0.42, 0.1, 0.25, 0, 0.4, 0, mail, { l: L_METAL, rough: 0.5 });
        S.box(0.16, 0.08, 0.16, 0, 0.45, 0, COL.skin, {});
      },
      cap,
      { rad: 0.17 }
    );
    k.head = new PartBatch(
      (S) => {
        S.box(0.19, 0.2, 0.19, 0, 0.12, 0.0, COL.skin, { jit: 0.04 });
        S.box(0.2, 0.08, 0.1, 0, 0.06, -0.06, mulC(COL.leather, 0.7), {});
        S.add(gDome(8, 3), { s: [0.155, 0.13, 0.155], p: [0, 0.19, 0], c: mail, l: L_METAL, rough: 0.42 });
        S.cyl(0.21, 0.03, 0, 0.19, 0, mulC(mail, 0.85), { n: 8, l: L_METAL, rough: 0.42 });
        for (const s of [-1, 1]) S.box(0.03, 0.03, 0.02, s * 0.05, 0.14, 0.098, COL.black, { jit: 0 });
      },
      cap,
      { rad: 0.14 }
    );
    k.uArm = new PartBatch(
      (S) => {
        S.box(0.1, 0.26, 0.1, 0, -0.13, 0, mail, { l: L_METAL, rough: 0.5 });
        S.box(0.13, 0.09, 0.13, 0, -0.03, 0, mulC(mail, 1.1), { l: L_METAL, rough: 0.45 });
      },
      limb,
      { rad: 0.07, shadow: false }
    );
    k.lArm = new PartBatch(
      (S) => {
        S.box(0.085, 0.24, 0.085, 0, -0.12, 0, lea, {});
        S.box(0.09, 0.08, 0.09, 0, -0.27, 0, COL.skin, {});
      },
      limb,
      { rad: 0.07, shadow: false }
    );
    k.uLeg = new PartBatch(
      (S) => {
        S.box(0.115, 0.28, 0.115, 0, -0.14, 0, mulC(COL.clothD, 1.5), { l: L_CLOTH });
      },
      limb,
      { rad: 0.08, shadow: false }
    );
    k.lLeg = new PartBatch(
      (S) => {
        S.box(0.1, 0.28, 0.1, 0, -0.14, 0, mulC(lea, 0.7), {});
        S.box(0.11, 0.06, 0.2, 0, -0.29, 0.045, mulC(lea, 0.6), {});
      },
      limb,
      { rad: 0.08, shadow: false }
    );
  } else {
    const sk = COL.ogre;
    const sdk = COL.ogreD;
    const o = () => ({ jit: 0.06, d: 1 });
    k.pelvis = new PartBatch(
      (S) => {
        S.ico(0.2, 0, 0, 0, sdk, { sc: [1.15, 0.6, 0.95], d: 1 });
        clothPanel(S, {
          x0: -0.15,
          x1: 0.15,
          yTop: 0.02,
          len: 0.3,
          z: 0.17,
          col: COL.leather,
          rng: makeRng(3),
          sway: 0,
          nx: 3,
          ny: 4,
        });
        clothPanel(S, {
          x0: -0.14,
          x1: 0.14,
          yTop: 0.02,
          len: 0.24,
          z: -0.17,
          col: mulC(COL.leather, 0.7),
          rng: makeRng(4),
          sway: 0,
          nx: 3,
          ny: 3,
        });
        S.box(0.44, 0.05, 0.36, 0, 0.03, 0, mulC(COL.leather, 0.6), {});
      },
      cap,
      { rad: 0.2 }
    );
    k.torso = new PartBatch(
      (S) => {
        S.ico(0.27, 0, 0.17, 0.04, sk, { sc: [1.1, 0.9, 1.05], d: 1 });
        S.ico(0.25, 0, 0.37, -0.01, sk, { sc: [1.2, 0.75, 0.85], d: 1 });
        for (const s of [-1, 1]) S.ico(0.11, s * 0.27, 0.45, 0, sdk, { d: 1 });
        S.sph(0.1, -0.27, 0.5, 0, COL.iron, { l: L_METAL, w: 6, h: 4, smooth: false });
        for (let a = 0; a < 3; a++) {
          S.cone(0.03, 0.1, -0.27 + Math.cos(a * 2.1) * 0.08, 0.6, Math.sin(a * 2.1) * 0.08, COL.ironL, {
            n: 4,
            l: L_METAL,
          });
        }
        S.box(0.07, 0.5, 0.03, 0.08, 0.25, 0.29, mulC(COL.leather, 0.7), { r: [0, 0, 0.5] });
      },
      cap,
      { rad: 0.28 }
    );
    k.head = new PartBatch(
      (S) => {
        S.ico(0.13, 0, 0.1, 0.02, sk, { sc: [1.05, 0.95, 1.0], d: 1 });
        S.box(0.19, 0.07, 0.13, 0, 0.03, 0.08, sdk, { jit: 0 });
        S.box(0.22, 0.04, 0.08, 0, 0.15, 0.09, sdk, { jit: 0 });
        for (const s of [-1, 1]) {
          S.cone(0.022, 0.09, s * 0.07, 0.08, 0.15, COL.bone, { n: 4, l: L_BONE });
          S.box(0.045, 0.03, 0.03, s * 0.055, 0.125, 0.125, COL.black, { jit: 0 });
          S.box(0.04, 0.09, 0.03, s * 0.15, 0.12, 0, sdk, { r: [0, 0, s * -0.4] });
        }
      },
      cap,
      { rad: 0.13 }
    );
    k.uArm = new PartBatch((S) => { S.ico(0.1, 0, -0.12, 0, sk, { sc: [1, 1.5, 1], d: 1 }); }, limb, {
      rad: 0.1,
      shadow: false,
    });
    k.lArm = new PartBatch(
      (S) => {
        S.ico(0.09, 0, -0.12, 0, sk, { sc: [1, 1.5, 1], d: 1 });
        S.ico(0.085, 0, -0.27, 0, sdk, { d: 1 });
        S.box(0.2, 0.06, 0.2, 0, -0.18, 0, COL.leather, {});
      },
      limb,
      { rad: 0.1, shadow: false }
    );
    k.uLeg = new PartBatch((S) => { S.ico(0.11, 0, -0.1, 0, sk, { sc: [1, 1.35, 1.05], d: 1 }); }, limb, {
      rad: 0.1,
      shadow: false,
    });
    k.lLeg = new PartBatch(
      (S) => {
        S.ico(0.095, 0, -0.1, 0, sk, { sc: [1, 1.3, 1], d: 1 });
        S.box(0.17, 0.07, 0.26, 0, -0.21, 0.05, sdk, {});
      },
      limb,
      { rad: 0.1, shadow: false }
    );
    void o;
  }
  return k;
}

export function initKits(): void {
  const iron = COL.iron;
  const rust = mixC(COL.ironL, C(0x7a4a2a), 0.45);
  KIT.skel = humanKit('skel', 96);
  KIT.foot = humanKit('foot', 40);
  KIT.giant = humanKit('giant', 2);
  KIT.ogre = humanKit('ogre', 30);
  for (const k of ['uArm', 'lArm', 'uLeg', 'lLeg'] as const) KIT.giant[k].mesh.castShadow = true;
  const E: Record<string, PartBatch> = (KIT.item = {});
  E.sword = new PartBatch(
    (S) => {
      S.box(0.035, 0.13, 0.035, 0, 0, 0, COL.woodD, {});
      S.box(0.17, 0.03, 0.05, 0, 0.075, 0, iron, { l: L_METAL });
      S.box(0.055, 0.5, 0.018, 0, 0.34, 0, rust, { l: L_METAL, rough: 0.5 });
      S.cone(0.03, 0.08, 0, 0.63, 0, rust, { n: 4, l: L_METAL, rough: 0.5, rz: 0.012 });
    },
    100,
    { rad: 0.05, shadow: false }
  );
  E.blade = new PartBatch(
    (S) => {
      S.box(0.04, 0.13, 0.04, 0, 0, 0, COL.leather, {});
      S.box(0.2, 0.035, 0.055, 0, 0.075, 0, COL.brass, { l: L_METAL, rough: 0.4 });
      S.box(0.06, 0.52, 0.02, 0, 0.35, 0, mulC(COL.steel, 1.15), { l: L_METAL, rough: 0.3 });
      S.cone(0.032, 0.09, 0, 0.655, 0, mulC(COL.steel, 1.15), { n: 4, l: L_METAL, rough: 0.3 });
    },
    40,
    { rad: 0.05, shadow: false }
  );
  E.torch = new PartBatch(
    (S) => {
      S.box(0.04, 0.42, 0.04, 0, 0.1, 0, COL.woodD, { l: L_WOOD });
      S.cyl(0.06, 0.1, 0, 0.34, 0, mulC(COL.black, 3), { n: 6 });
      S.cyl(0.05, 0.03, 0, 0.4, 0, COL.ember, { n: 6, emis: 0.5, jit: 0 });
    },
    80,
    { rad: 0.05, shadow: false }
  );
  E.shieldR = new PartBatch(
    (S) => {
      S.cyl(0.27, 0.05, 0, 0, 0, COL.woodD, { n: 8, r: [HPI, 0, 0], l: L_WOOD });
      S.add(gTorus(8, 0.13, 4), { s: 0.25, p: [0, 0, 0.01], c: iron, l: L_METAL });
      S.sph(0.075, 0, 0, 0.04, COL.ironL, { l: L_METAL, w: 6, h: 4, smooth: false });
      for (let a = 0; a < 4; a++) S.box(0.03, 0.42, 0.012, 0, 0, 0.03, iron, { l: L_METAL, r: [0, 0, (a * PI) / 4] });
    },
    60,
    { rad: 0.2, shadow: false }
  );
  E.shieldH = new PartBatch(
    (S) => {
      const sc = mulC(COL.clothB, 1.6);
      S.box(0.36, 0.3, 0.045, 0, 0.08, 0, sc, { l: L_WOOD, jit: 0 });
      S.box(0.26, 0.12, 0.045, 0, -0.12, 0, sc, { l: L_WOOD, jit: 0 });
      S.box(0.14, 0.1, 0.045, 0, -0.22, 0, sc, { l: L_WOOD, jit: 0 });
      S.box(0.07, 0.5, 0.05, 0, -0.02, 0.004, mulC(COL.gold, 0.8), { l: L_METAL, rough: 0.45, jit: 0 });
      S.box(0.36, 0.06, 0.05, 0, 0.1, 0.004, mulC(COL.gold, 0.8), { l: L_METAL, rough: 0.45, jit: 0 });
    },
    40,
    { rad: 0.2, shadow: false }
  );
  E.helm = new PartBatch(
    (S) => {
      S.add(gDome(8, 3), { s: [0.18, 0.175, 0.195], p: [0, 0.16, 0], c: iron, l: L_METAL, rough: 0.5 });
      S.box(0.035, 0.13, 0.03, 0, 0.15, 0.185, COL.ironL, { l: L_METAL });
      for (const s of [-1, 1]) S.box(0.03, 0.14, 0.13, s * 0.165, 0.1, 0.03, iron, { l: L_METAL });
      S.cone(0.03, 0.16, 0, 0.4, 0, COL.ironL, { n: 4, l: L_METAL });
    },
    60,
    { rad: 0.16, shadow: false }
  );
  E.plate = new PartBatch(
    (S) => {
      S.box(0.35, 0.31, 0.25, 0, 0.27, 0, iron, { l: L_METAL, rough: 0.5 });
      S.box(0.2, 0.2, 0.26, 0, 0.29, 0.005, COL.ironL, { l: L_METAL, rough: 0.45 });
      for (const s of [-1, 1]) S.sph(0.1, s * 0.21, 0.44, 0, COL.ironL, { l: L_METAL, w: 6, h: 4, smooth: false, sc: [1, 0.8, 1.1] });
    },
    60,
    { rad: 0.2, shadow: false }
  );
  E.bow = new PartBatch(
    (S) => {
      let p = [0, -0.36, 0];
      for (let i = 1; i <= 6; i++) {
        const t = (i / 6) * 2 - 1;
        const q = [0, t * 0.36, (1 - t * t) * 0.12];
        S.seg(p, q, 0.016, 0.016, COL.woodL, { n: 4, l: L_WOOD });
        p = q;
      }
      S.seg([0, -0.36, 0], [0, 0.36, 0], 0.005, 0.005, COL.bone, { n: 3, jit: 0 });
    },
    40,
    { rad: 0.1, shadow: false }
  );
  E.club = new PartBatch(
    (S) => {
      S.seg([0, -0.12, 0], [0, 0.62, 0], 0.045, 0.11, COL.wood, { l: L_WOOD, n: 6 });
      S.cyl(0.12, 0.1, 0, 0.6, 0, iron, { n: 6, l: L_METAL });
      for (let a = 0; a < 6; a++) {
        S.cone(0.03, 0.12, Math.cos(a * 1.05) * 0.13, 0.45 + (a % 2) * 0.14, Math.sin(a * 1.05) * 0.13, COL.ironL, {
          n: 4,
          l: L_METAL,
          r: [Math.sin(a * 1.05) * 1.57, 0, -Math.cos(a * 1.05) * 1.57],
        });
      }
    },
    10,
    { rad: 0.1 }
  );
  E.greatsword = new PartBatch(
    (S) => {
      const steel = mulC(mixC(COL.steel, C(0x7a4a2a), 0.22), 1.15);
      const dark = mulC(iron, 0.85);
      const fl = mulC(steel, 0.6);
      S.box(0.05, 0.24, 0.05, 0, -0.02, 0, COL.leather, {});
      S.ico(0.055, 0, -0.17, 0, COL.bone, { l: L_BONE, d: 1 });
      S.box(0.36, 0.05, 0.08, 0, 0.12, 0, dark, { l: L_METAL });
      for (const sg of [-1, 1]) S.box(0.05, 0.1, 0.08, sg * 0.17, 0.08, 0, dark, { l: L_METAL });
      S.box(0.12, 0.82, 0.026, 0, 0.555, 0, steel, { l: L_METAL, rough: 0.45 });
      S.box(0.035, 0.7, 0.034, 0, 0.52, 0, fl, { l: L_METAL, rough: 0.5 });
      for (const z of [0.013, -0.013]) {
        const a = [-0.06, 0.965, z];
        const b = [0.06, 0.965, z];
        const c = [0, 1.14, 0];
        if (z > 0) S.tri(a, b, c, steel, L_METAL, 0.45);
        else S.tri(a, c, b, steel, L_METAL, 0.45);
      }
      for (const [y, sg] of [
        [0.42, 1],
        [0.7, -1],
        [0.86, 1],
      ]) {
        S.box(0.03, 0.05, 0.034, sg * 0.058, y, 0, COL.black, { jit: 0 });
      }
    },
    2,
    { rad: 0.1 }
  );
  const fur = COL.rat;
  const furD = COL.ratD;
  KIT.rat = {
    body: new PartBatch(
      (S) => {
        S.ico(0.2, 0, 0.02, 0, fur, { sc: [0.75, 0.7, 1.45], d: 1 });
        S.ico(0.12, 0, 0.0, 0.3, furD, { sc: [0.8, 0.75, 1.3], d: 1 });
        S.cone(0.045, 0.13, 0, -0.03, 0.47, C(0x8a6a62), { n: 5, r: [HPI, 0, 0] });
        for (const s of [-1, 1]) {
          S.box(0.07, 0.08, 0.02, s * 0.075, 0.11, 0.24, C(0x7a5a55), { r: [0, s * 0.4, 0] });
          S.box(0.025, 0.025, 0.02, s * 0.05, 0.03, 0.4, COL.black, { jit: 0 });
        }
      },
      90,
      { rad: 0.15 }
    ),
    leg: new PartBatch(
      (S) => {
        S.box(0.05, 0.14, 0.05, 0, -0.07, 0, furD, {});
        S.box(0.05, 0.03, 0.1, 0, -0.14, 0.03, C(0x8a6a62), {});
      },
      360,
      { rad: 0.05, shadow: false }
    ),
    tail: new PartBatch((S) => { S.seg([0, 0, 0], [0, 0, -0.24], 0.028, 0.014, C(0x8a6a62), { n: 4 }); }, 180, {
      rad: 0.04,
      shadow: false,
    }),
  };
  KIT.slime = {
    body: new PartBatch(
      (S) => {
        S.add(gDome(10, 5), {
          s: [0.5, 0.46, 0.5],
          p: [0, 0, 0],
          c: COL.slime,
          smooth: true,
          rough: 0.32,
          jit: 0,
          emis: 0.006,
          c2: [COL.slimeD[0], COL.slimeD[1], COL.slimeD[2], (v) => smooth(0.3, 0.0, v.y)],
        });
        S.cyl(0.5, 0.05, 0, 0.0, 0, COL.slimeD, { n: 10, rough: 0.32, rt: 0.96 });
        S.ico(0.17, 0.04, 0.16, -0.02, mulC(COL.slimeD, 0.6), { d: 1, rough: 0.4, sc: [1, 0.8, 1] });
        for (const s of [-1, 1]) S.box(0.07, 0.09, 0.03, s * 0.13, 0.2, 0.42, COL.black, { jit: 0, r: [-0.35, 0, 0] });
      },
      80,
      { rad: 0.3 }
    ),
  };
  KIT.bat = {
    body: new PartBatch(
      (S) => {
        S.ico(0.11, 0, 0, 0, COL.bat, { sc: [0.9, 0.9, 1.4], d: 1 });
        for (const s of [-1, 1]) {
          S.cone(0.03, 0.1, s * 0.05, 0.1, 0.1, COL.bat, { n: 4 });
          S.box(0.02, 0.02, 0.02, s * 0.04, 0.03, 0.15, COL.black, { jit: 0 });
        }
      },
      50,
      { rad: 0.1 }
    ),
    wing: new PartBatch(
      (S) => {
        const c = mulC(COL.bat, 1.25);
        const c2 = mulC(COL.bat, 0.8);
        const pts = [
          [0, 0, 0.1],
          [0.2, 0.03, 0.14],
          [0.46, 0.02, 0.06],
          [0.4, 0, -0.06],
          [0.27, 0, -0.02],
          [0.2, 0, -0.14],
          [0.1, 0, -0.06],
          [0, 0, -0.12],
        ];
        for (let i = 1; i < pts.length - 1; i++) {
          S.tri(pts[0], pts[i + 1], pts[i], i & 1 ? c : c2, L_PLAIN, 0.9);
          S.tri(pts[0], pts[i], pts[i + 1], i & 1 ? c : c2, L_PLAIN, 0.9);
        }
        S.seg([0, 0, 0.1], [0.46, 0.02, 0.06], 0.014, 0.008, c2, { n: 3 });
      },
      100,
      { rad: 0.1 }
    ),
  };
  KIT.arrow = new PartBatch(
    (S) => {
      S.box(0.022, 0.022, 0.5, 0, 0, 0, COL.woodL, { jit: 0 });
      S.cone(0.035, 0.09, 0, 0, 0.29, COL.ember, { n: 4, r: [HPI, 0, 0], emis: 0.9, jit: 0 });
      for (const r of [0, HPI]) S.box(0.07, 0.006, 0.1, 0, 0, -0.2, COL.bone, { r: [0, 0, r], jit: 0 });
    },
    120,
    { shadow: false }
  );
  KIT.shell = new PartBatch(
    (S) => {
      S.sph(0.12, 0, 0, 0, mulC(COL.iron, 0.8), { l: L_METAL, w: 7, h: 5, smooth: false, rough: 0.5 });
      S.box(0.04, 0.04, 0.04, 0, 0.12, 0, COL.ember, { emis: 1, jit: 0 });
    },
    24,
    {}
  );
  KIT.coin = new PartBatch(
    (S) => {
      S.cyl(0.075, 0.022, 0, 0, 0, COL.gold, { n: 8, l: L_METAL, rough: 0.35, emis: 0.16, jit: 0 });
      S.cyl(0.05, 0.026, 0, 0, 0, mulC(COL.gold, 1.3), { n: 8, l: L_METAL, rough: 0.3, emis: 0.2, jit: 0 });
    },
    160,
    { shadow: false, rad: 0.05 }
  );
  KIT.goo = new PartBatch((S) => { S.ico(0.08, 0, 0, 0, COL.slime, { d: 1, rough: 0.3, emis: 0.08 }); }, 200, {
    shadow: false,
    rad: 0.06,
  });
  KIT.rubble = new PartBatch((S) => { S.rock(0.14, 0, 0, 0, COL.stone, {}); }, 160, { rad: 0.1 });
  KIT.plank = new PartBatch((S) => { S.box(0.12, 0.6, 0.05, 0, 0, 0, COL.wood, { l: L_WOOD }); }, 100, { rad: 0.08 });
  initBestiary();
}

export interface RigSpec {
  hip: number;
  pelvisH: number;
  torsoH: number;
  shX: number;
  shY: number;
  uArm: number;
  lArm: number;
  hipX: number;
  uLeg: number;
  lLeg: number;
  stride: number;
  lean: number;
  stoop: number;
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  top: number;
}

export const SPEC: Record<'skel' | 'foot' | 'ogre' | 'golem', RigSpec> = {
  skel: {
    hip: 0.6,
    pelvisH: 0.12,
    torsoH: 0.46,
    shX: 0.21,
    shY: 0.42,
    uArm: 0.27,
    lArm: 0.29,
    hipX: 0.085,
    uLeg: 0.29,
    lLeg: 0.3,
    stride: 0.62,
    lean: 0.12,
    stoop: 0.1,
    eyeX: 0.058,
    eyeY: 0.185,
    eyeZ: 0.15,
    top: 1.42,
  },
  foot: {
    hip: 0.59,
    pelvisH: 0.1,
    torsoH: 0.46,
    shX: 0.23,
    shY: 0.4,
    uArm: 0.27,
    lArm: 0.27,
    hipX: 0.09,
    uLeg: 0.29,
    lLeg: 0.29,
    stride: 0.55,
    lean: 0.06,
    stoop: 0,
    eyeX: 0,
    eyeY: 0,
    eyeZ: 0,
    top: 1.4,
  },
  ogre: {
    hip: 0.43,
    pelvisH: 0.08,
    torsoH: 0.5,
    shX: 0.3,
    shY: 0.43,
    uArm: 0.25,
    lArm: 0.3,
    hipX: 0.12,
    uLeg: 0.21,
    lLeg: 0.21,
    stride: 0.5,
    lean: 0.1,
    stoop: 0.14,
    eyeX: 0.055,
    eyeY: 0.125,
    eyeZ: 0.15,
    top: 1.2,
  },
  golem: {
    hip: 0.5,
    pelvisH: 0.1,
    torsoH: 0.56,
    shX: 0.36,
    shY: 0.44,
    uArm: 0.26,
    lArm: 0.38,
    hipX: 0.15,
    uLeg: 0.22,
    lLeg: 0.24,
    stride: 0.42,
    lean: 0.1,
    stoop: 0.16,
    eyeX: 0.04,
    eyeY: 0.1,
    eyeZ: 0.16,
    top: 1.35,
  },
};

export const RIGOUT = {
  headM: _M[3],
  handR: new THREE.Vector3(),
  handL: new THREE.Vector3(),
  tip: new THREE.Vector3(),
  torch: new THREE.Vector3(),
};

export interface RigEntity {
  x: number;
  y: number;
  z: number;
  yaw: number;
  ph: number;
  mv: number;
  atk: number;
  scale?: number;
  flash?: number;
  tint?: ColorTuple | null;
  flinch?: number;
  shamble?: boolean;
  shield?: PartBatch | null;
  shieldTint?: ColorTuple | null;
  torch?: boolean;
  heavy?: boolean;
  claw?: boolean;
  staff?: boolean;
  cast?: number;
  drum?: boolean;
  beat?: number;
  bow?: boolean;
  draw?: number;
  pitch?: number;
  weapon?: PartBatch | null;
  wScale?: number;
  helm?: boolean;
  plate?: boolean;
  hood?: boolean;
  robe?: boolean;
  standard?: boolean;
  keg?: boolean;
  wraps?: boolean;
  crown?: boolean;
  hop?: number;
}

export function rigHuman(kit: HumanKit, sp: RigSpec, e: RigEntity): THREE.Matrix4 {
  const s = e.scale || 1;
  const mv = e.mv;
  const ph = e.ph;
  const fl = e.flash || 0;
  const tint = e.tint || null;
  const fz = e.flinch || 0;
  const sw = Math.sin(ph) * sp.stride * mv;
  const cw = Math.cos(ph);
  let twist = Math.sin(ph) * 0.12 * mv;
  let lean = sp.lean * mv + sp.stoop;
  let lunge = 0;
  let dip = 0;
  let shR = 0.25 * sw - 0.15;
  let elR = -0.35;
  let bladeA = 0.55;
  let shL = -0.7 * sw - 0.1;
  let elL = -0.3;
  const rzR = -0.1;
  let rzL = 0.1;
  if (e.shamble) {
    shR = -1.0 + 0.12 * Math.sin(ph);
    elR = -0.7;
    shL = -0.75 + 0.2 * Math.sin(ph + 1);
    elL = -0.5;
    bladeA = 0.2;
  }
  if (e.shield) {
    shL = -0.55;
    elL = -1.25;
    rzL = 0.2;
  }
  if (e.torch) {
    shL = -1.25 + 0.06 * Math.sin(ph * 2);
    elL = -0.5;
  }
  if (e.heavy) {
    shR = -0.3 + 0.3 * sw;
    elR = -0.5;
    bladeA = 1.9;
    shL = -0.2 - 0.5 * sw;
    elL = -0.6;
  }
  if (e.claw) {
    shR = -1.25 + 0.45 * sw;
    elR = -0.55;
    shL = -1.25 - 0.45 * sw;
    elL = -0.55;
  }
  if (e.staff) {
    shR = -0.75;
    elR = -0.95;
    bladeA = 0.12;
  }
  if (e.cast && e.cast > 0) {
    const u = easeInOut(Math.min(1, e.cast * 1.6));
    shR = lerp(shR, -2.7, u);
    elR = lerp(elR, -0.25, u);
    shL = lerp(shL, -2.3, u);
    elL = lerp(elL, -0.4, u);
  }
  if (e.drum) {
    const b = Math.sin(e.beat || 0);
    shR = -0.95 - 0.5 * Math.max(0, b);
    elR = -1.15;
    shL = -0.95 - 0.5 * Math.max(0, -b);
    elL = -1.15;
    bladeA = 0.9;
  }
  let atk = e.atk;
  if (e.bow) {
    const d = e.draw || 0;
    shL = -HPI + (e.pitch || 0);
    elL = -0.05;
    rzL = 0.05;
    shR = -HPI + (e.pitch || 0) + 0.1;
    elR = -0.2 - d * 1.9;
    twist = 0.2 + d * 0.25;
    atk = -1;
  }
  if (atk >= 0) {
    const t = atk;
    if (t < 0.38) {
      const u = easeInOut(t / 0.38);
      shR = lerp(shR, -3.35, u);
      elR = lerp(elR, -0.95, u);
      bladeA = lerp(bladeA, -2.95, u);
      twist = lerp(twist, -0.42, u);
      lean = lerp(lean, -0.12, u);
    } else if (t < 0.52) {
      const u = easeIn((t - 0.38) / 0.14);
      shR = lerp(-3.35, -0.85, u);
      elR = lerp(-0.95, -0.12, u);
      bladeA = lerp(-2.95, 1.75, u);
      twist = lerp(-0.42, 0.42, u);
      lean = lerp(-0.12, 0.26, u);
      lunge = 0.14 * u;
      dip = 0.05 * u;
    } else {
      const u = easeOut((t - 0.52) / 0.48);
      shR = lerp(-0.85, shR, u);
      elR = lerp(-0.12, elR, u);
      bladeA = lerp(1.75, bladeA, u);
      twist = lerp(0.42, twist, u);
      lean = lerp(0.26, lean, u);
      lunge = 0.14 * (1 - u);
      dip = 0.05 * (1 - u);
    }
  }
  const bob =
    -sp.uLeg * (1 - Math.cos(sw)) -
    dip +
    (e.heavy ? Math.abs(Math.sin(ph)) * 0.035 * mv : Math.abs(Math.sin(ph)) * 0.02 * mv);
  const M0 = xf(_M[0], null, e.x, e.y, e.z, 0, e.yaw, 0, s, s, s);
  const M1 = xf(
    _M[1],
    M0,
    0,
    sp.hip + bob,
    lunge - fz * 0.06,
    lean * 0.4 - fz * 0.18,
    twist * 0.5,
    e.shamble ? Math.sin(ph) * 0.05 * mv : 0
  );
  kit.pelvis.put(M1, fl, tint);
  const M2 = xf(_M[2], M1, 0, sp.pelvisH, 0, lean * 0.6 - fz * 0.4, twist, 0);
  kit.torso.put(M2, fl, tint);
  const M3 = xf(
    _M[3],
    M2,
    0,
    sp.torsoH,
    0,
    -lean * 0.6 - fz * 0.35 + (e.shamble ? Math.sin(ph * 2) * 0.05 : 0),
    -twist * 0.8,
    e.shamble ? Math.sin(ph) * 0.1 * mv : 0
  );
  kit.head.put(M3, fl, tint);
  const M4 = xf(_M[4], M2, sp.shX, sp.shY, 0, shL + fz * 0.5, 0, rzL + fz * 0.3);
  const M5 = xf(_M[5], M4, 0, -sp.uArm, 0, elL, 0, 0);
  kit.uArm.put(M4, fl, tint);
  kit.lArm.put(M5, fl, tint);
  const M6 = xf(_M[6], M2, -sp.shX, sp.shY, 0, shR + fz * 0.4, 0, rzR - fz * 0.3);
  const M7 = xf(_M[7], M6, 0, -sp.uArm, 0, elR, 0, 0);
  kit.uArm.put(M6, fl, tint);
  kit.lArm.put(M7, fl, tint);
  RIGOUT.handR.set(0, -sp.lArm, 0).applyMatrix4(M7);
  RIGOUT.handL.set(0, -sp.lArm, 0).applyMatrix4(M5);
  const I = KIT.item;
  const psiR = shR + elR + fz * 0.4;
  const psiL = shL + elL + fz * 0.5;
  if (e.weapon) {
    const M8 = xf(
      _M[8],
      M7,
      0,
      -sp.lArm,
      0,
      bladeA - psiR,
      0,
      0,
      e.wScale || 1,
      e.wScale || 1,
      e.wScale || 1
    );
    e.weapon.put(M8, fl, null);
    RIGOUT.tip.set(0, 0.6, 0).applyMatrix4(M8);
  }
  if (e.shield) {
    const M9 = xf(_M[9], M5, 0.04, -sp.lArm * 0.6, 0.06, -psiL + 0.05, 0.25, 0);
    e.shield.put(M9, fl, e.shieldTint || null);
  }
  if (e.torch) {
    const M9 = xf(_M[9], M5, 0, -sp.lArm, 0, 0.25 - psiL, 0, 0);
    I.torch.put(M9, 0, null);
    RIGOUT.torch.set(0, 0.46, 0).applyMatrix4(M9);
  }
  if (e.bow) {
    const M9 = xf(_M[9], M5, 0, -sp.lArm, 0, HPI, 0, 0);
    I.bow.put(M9, fl, null);
  }
  if (e.helm) I.helm.put(M3, fl, null);
  if (e.plate) I.plate.put(M2, fl, null);
  if (e.hood) I.hood.put(M3, fl, null);
  if (e.robe) I.robe.put(M2, fl, null);
  if (e.drum) I.drum.put(M2, fl, null);
  if (e.standard) I.standard.put(M2, 0, null);
  if (e.keg) I.keg.put(M2, fl, null);
  if (e.wraps) {
    I.wraps.put(M2, fl, null);
    I.wrapHead.put(M3, fl, null);
  }
  if (e.crown) I.crown.put(M3, fl, null);
  const kL = Math.max(0, cw) * 1.0 * mv;
  const kR = Math.max(0, -cw) * 1.0 * mv;
  const M10 = xf(_M[10], M1, sp.hipX, 0, 0, -sw - kL * 0.25, 0, 0);
  const M11 = xf(_M[11], M10, 0, -sp.uLeg, 0, kL, 0, 0);
  const M12 = xf(_M[12], M1, -sp.hipX, 0, 0, sw - kR * 0.25, 0, 0);
  const M13 = xf(_M[13], M12, 0, -sp.uLeg, 0, kR, 0, 0);
  kit.uLeg.put(M10, fl, tint);
  kit.lLeg.put(M11, fl, tint);
  kit.uLeg.put(M12, fl, tint);
  kit.lLeg.put(M13, fl, tint);
  return M3;
}

export function rigRat(e: RigEntity): THREE.Matrix4 {
  const K = KIT.rat;
  const ph = e.ph;
  const s = e.scale || 1;
  const fl = e.flash || 0;
  const mv = e.mv;
  const M0 = xf(
    _M[0],
    null,
    e.x,
    e.y + (0.2 + Math.abs(Math.sin(ph * 2)) * 0.035 * mv) * s,
    e.z,
    Math.sin(ph * 2) * 0.07 * mv - (e.flinch || 0) * 0.5,
    e.yaw,
    0,
    s,
    s,
    s
  );
  K.body.put(M0, fl, e.tint);
  for (let i = 0; i < 4; i++) {
    const fr = i < 2;
    const sd = i & 1 ? -1 : 1;
    const a = Math.sin(ph * 2 + (fr === sd > 0 ? 0 : PI)) * 0.9 * mv;
    K.leg.put(xf(_M[4 + i], M0, sd * 0.12, -0.04, fr ? 0.16 : -0.16, a, 0, sd * 0.15), fl, e.tint);
  }
  const T1 = xf(_M[8], M0, 0, 0.03, -0.26, 0.25, Math.sin(ph + 1) * 0.4, 0);
  K.tail.put(T1, fl, e.tint);
  K.tail.put(xf(_M[9], T1, 0, 0, -0.24, -0.2, Math.sin(ph + 2.2) * 0.6, 0, 0.8, 0.8, 1), fl, e.tint);
  return M0;
}

export function rigSlime(e: RigEntity): THREE.Matrix4 {
  const s = e.scale || 1;
  const h = e.hop || 0;
  const fl = e.flash || 0;
  let sy = 1;
  let y = 0;
  if (h < 0.22) sy = 1 - 0.3 * easeOut(h / 0.22);
  else if (h < 0.6) {
    const u = (h - 0.22) / 0.38;
    sy = 0.7 + 0.62 * Math.sin(Math.min(1, u * 1.6) * HPI) - 0.12 * u;
    y = Math.sin(u * PI) * 0.34;
  } else if (h < 0.76) {
    const u = (h - 0.6) / 0.16;
    sy = 1.2 - 0.5 * Math.sin(u * PI) - 0.2 * u;
  } else sy = 1 + 0.04 * Math.sin(((h - 0.76) / 0.24) * TAU);
  sy *= 1 - (e.flinch || 0) * 0.25;
  const sx = 1 / Math.sqrt(Math.max(0.4, sy));
  const M0 = xf(_M[0], null, e.x, e.y + y * s, e.z, 0, e.yaw, 0, s * sx, s * sy, s * sx);
  KIT.slime.body.put(M0, fl, e.tint);
  return M0;
}

export function rigBat(
  e: RigEntity,
  K: { body: PartBatch; wing: PartBatch } = KIT.bat,
  wx = 0.06,
  wy = 0.02
): THREE.Matrix4 {
  const s = e.scale || 1;
  const fl = e.flash || 0;
  const f = Math.sin(e.ph);
  const tint = e.tint || null;
  const M0 = xf(
    _M[0],
    null,
    e.x,
    e.y + Math.sin(e.ph * 0.5) * 0.08,
    e.z,
    -0.25 + (e.flinch || 0) * 0.8,
    e.yaw,
    Math.sin(e.ph * 0.25) * 0.15,
    s,
    s,
    s
  );
  K.body.put(M0, fl, tint);
  K.wing.put(xf(_M[1], M0, wx, wy, 0, 0, 0, f * 0.85 + 0.15), fl, tint);
  K.wing.put(xf(_M[2], M0, -wx, wy, 0, 0, 0, -(f * 0.85 + 0.15), -1, 1, 1), fl, tint);
  return M0;
}

export interface DebrisPiece {
  batch: PartBatch;
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s: THREE.Vector3;
  vx: number;
  vy: number;
  vz: number;
  w: THREE.Vector3;
  ws: number;
  life: number;
  max: number;
  tint: ColorTuple | null;
  rad: number;
  rest: boolean;
  coin: number;
  bounce: number;
  flash: number;
  goo: number;
  hold: number;
  value?: number;
}

export const DEB: DebrisPiece[] = [];
const _dq = new THREE.Quaternion();
const _ds = new THREE.Vector3();
const _dm = new THREE.Matrix4();

export function addDebris(
  batch: PartBatch,
  mat: THREE.Matrix4,
  tint: ColorTuple | null,
  vx: number,
  vy: number,
  vz: number,
  spin: number,
  life: number,
  o: { rad?: number; coin?: number; bounce?: number; flash?: number; goo?: number; hold?: number } = {}
): DebrisPiece | null {
  if (DEB.length > 520) return null;
  const d: DebrisPiece = {
    batch,
    p: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    s: new THREE.Vector3(),
    vx,
    vy,
    vz,
    w: new THREE.Vector3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(),
    ws: spin,
    life,
    max: life,
    tint: tint ? (tint.slice() as ColorTuple) : null,
    rad: o.rad || batch.rad,
    rest: false,
    coin: o.coin || 0,
    bounce: o.bounce === undefined ? 0.32 : o.bounce,
    flash: o.flash || 0,
    goo: o.goo || 0,
    hold: o.hold || 0,
  };
  mat.decompose(d.p, d.q, d.s);
  d.rad *= Math.max(d.s.x, d.s.y);
  DEB.push(d);
  return d;
}

export function shatter<T>(
  rigFn: (e: T) => void,
  e: T,
  impulse: Vec3Tuple,
  o: { spread?: number; up?: number; life?: number; hold?: number } = {}
): void {
  const ix = impulse[0];
  const iy = impulse[1];
  const iz = impulse[2];
  const spread = o.spread === undefined ? 1.6 : o.spread;
  RIG_CAPTURE = (batch, mat, tint) => {
    addDebris(
      batch,
      mat,
      tint,
      ix + rr(-spread, spread),
      iy + rr(0.4, 2.2) * (o.up || 1),
      iz + rr(-spread, spread),
      rr(3, 11),
      rr(3.2, 5.5) * (o.life || 1),
      { hold: o.hold ? rr(0, o.hold) : 0 }
    );
  };
  try {
    rigFn(e);
  } finally {
    RIG_CAPTURE = null;
  }
}

export function updateDebris(
  dt: number,
  groundAt: (x: number, z: number) => number,
  onCoin: (d: DebrisPiece) => void
): void {
  for (let i = DEB.length - 1; i >= 0; i--) {
    const d = DEB[i];
    d.life -= dt;
    if (d.life <= 0) {
      swapRemove(DEB, i);
      continue;
    }
    if (d.hold > 0) {
      d.hold -= dt;
    } else if (!d.rest) {
      d.vy -= 13 * dt;
      d.p.x += d.vx * dt;
      d.p.y += d.vy * dt;
      d.p.z += d.vz * dt;
      _dq.setFromAxisAngle(d.w, d.ws * dt);
      d.q.premultiply(_dq);
      const gy = groundAt(d.p.x, d.p.z) + d.rad;
      if (d.p.y < gy) {
        d.p.y = gy;
        if (d.goo) {
          d.life = 0;
          continue;
        }
        if (Math.abs(d.vy) < 1.2) {
          d.rest = true;
          d.vy = 0;
        } else {
          d.vy = -d.vy * d.bounce;
        }
        d.vx *= 0.55;
        d.vz *= 0.55;
        d.ws *= 0.5;
      }
    } else if (d.life < 0.9 && !d.coin) {
      d.p.y -= dt * 0.22;
    }
    if (d.coin && d.max - d.life > d.coin) {
      onCoin(d);
      swapRemove(DEB, i);
      continue;
    }
    let sc = 1;
    if (!d.coin && d.life < 0.5) sc = Math.max(0.01, d.life / 0.5);
    _dm.compose(d.p, d.q, _ds.copy(d.s).multiplyScalar(sc));
    d.batch.put(_dm, d.flash, d.tint);
  }
}

export function clearDebris(): void {
  DEB.length = 0;
}
