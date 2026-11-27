import * as THREE from 'three';
import { HASH } from '@/core/util';
import { G } from '@/core/state';
import type { RendererState } from '@/core/types';
import { SH } from './gfx';
import { scheduleShadows } from './fx';
import fullscreenVert from '@/shaders/post/fullscreen.vert.glsl';
import atmoFrag from '@/shaders/post/atmo.frag.glsl';
import dofFrag from '@/shaders/post/dof.frag.glsl';
import brightFrag from '@/shaders/post/bright.frag.glsl';
import blurFrag from '@/shaders/post/blur.frag.glsl';
import compFrag from '@/shaders/post/comp.frag.glsl';
import upFrag from '@/shaders/post/up.frag.glsl';

export const R: RendererState = {
  renderer: null as unknown as THREE.WebGLRenderer,
  scene: null as unknown as THREE.Scene,
  cam: null as unknown as THREE.OrthographicCamera,
  canvas: null as unknown as HTMLCanvasElement,
  dw: 2,
  dh: 2,
  dpr: 1,
  iw: 2,
  ih: 2,
  maxIH: 620,
  maxPix: 690000,
  quality: 1,
  cssW: 2,
  cssH: 2,
  safe: [0, 0, 0, 0],
  lite: 0,
  opt: !HASH.noopt,
  viewH: 27,
  viewW: 40,
  fitW: 45,
  fitTall: 33,
  shiftY: 0,
  hudTop: 0,
  px: 0.04,
  frameDt: 1 / 60,
  fpsText: '',
  sub: new THREE.Vector2(),
  ditherOfs: new THREE.Vector2(),
  focusZ: 60,
  dofScale: 1,
  dofD: 20,
  fade: 0,
  exposure: 1.0,
  pixelMode: false,
  rt: {},
  mats: {},
  fsScene: null as unknown as THREE.Scene,
  fsCam: null as unknown as THREE.OrthographicCamera,
  fsMesh: null as unknown as THREE.Mesh,
  NL: 12,
  lightPos: [],
  lightCol: [],
};

function fsMat(
  frag: string,
  uniforms: Record<string, THREE.IUniform>,
  defines?: Record<string, number>
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: fullscreenVert,
    fragmentShader: frag,
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

function resolveInitialPixelMode(): boolean {
  if (HASH.pixel === '1' || HASH.pixel === 'true') return true;
  return false;
}

export function initRenderer(): void {
  R.pixelMode = resolveInitialPixelMode();
  const canvas = (R.canvas = document.getElementById('gl') as HTMLCanvasElement);
  const r = (R.renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance',
  }));
  r.setPixelRatio(1);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NoToneMapping;
  r.setClearColor(new THREE.Color(0.0035, 0.005, 0.011), 1);
  r.info.autoReset = false;
  R.scene = new THREE.Scene();
  R.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 220);
  R.scene.add(R.cam);
  for (let i = 0; i < R.NL; i++) {
    R.lightPos.push(new THREE.Vector3());
    R.lightCol.push(new THREE.Vector3());
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  R.fsScene = new THREE.Scene();
  R.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  R.fsMesh = new THREE.Mesh(g);
  R.fsMesh.frustumCulled = false;
  R.fsScene.add(R.fsMesh);

  const M = R.mats;
  M.atmo = fsMat(
    atmoFrag,
    {
      tColor: { value: null },
      tDepth: { value: null },
      uInvVP: { value: new THREE.Matrix4() },
      uCamDir: { value: new THREE.Vector3() },
      uPx: { value: new THREE.Vector2() },
      uTime: SH.uTime,
      uLightPos: { value: R.lightPos },
      uLightCol: { value: R.lightCol },
      uMistAmb: { value: new THREE.Vector3(0.05, 0.08, 0.14) },
      uMist: { value: new THREE.Vector4(-0.3, 0.42, 0.75, 0.1) },
      uAO: { value: new THREE.Vector3(1.0, 18, 0.7) },
      uDither: { value: R.ditherOfs },
      uWind: { value: new THREE.Vector2() },
    },
    { NL: R.NL }
  );

  M.dof = fsMat(dofFrag, {
    tColor: { value: null },
    tDepth: { value: null },
    uPx: { value: new THREE.Vector2() },
    uDof: { value: new THREE.Vector4(0.3, 0.02, 0.06, 9) },
    uNear: { value: new THREE.Vector4(0.05, 0.04, 0.5, 0.25) },
    uDither: { value: R.ditherOfs },
  });

  M.bright = fsMat(brightFrag, {
    tColor: { value: null },
    uPx: { value: new THREE.Vector2() },
    uThr: { value: new THREE.Vector2(1.1, 1.6) },
  });

  M.blur = fsMat(blurFrag, {
    tColor: { value: null },
    uDir: { value: new THREE.Vector2() },
  });

  M.comp = fsMat(compFrag, {
    tColor: { value: null },
    tBloomA: { value: null },
    tBloomB: { value: null },
    uGrade: { value: new THREE.Vector4(1.0, 0.92, 0.55, 1.0) },
    uBloom: { value: new THREE.Vector3(0.35, 0.5, 28) },
    uLift: { value: new THREE.Vector3(0.01, 0.016, 0.03) },
    uDither: { value: R.ditherOfs },
    uRes: { value: new THREE.Vector2() },
    uPixelMode: { value: 0 },
  });

  M.up = fsMat(upFrag, {
    tColor: { value: null },
    uTex: { value: new THREE.Vector2() },
    uOut: { value: new THREE.Vector2() },
    uSub: { value: R.sub },
    uGrain: { value: 0.035 },
    uSeed: { value: 0 },
  });
}

export function resizeRenderer(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const dw = Math.max(8, Math.floor(window.innerWidth * dpr));
  const dh = Math.max(8, Math.floor(window.innerHeight * dpr));
  R.dw = dw;
  R.dh = dh;
  R.dpr = dpr;
  R.cssW = dw / dpr;
  R.cssH = dh / dpr;
  {
    const el = document.getElementById('safe');
    const cs = el ? getComputedStyle(el) : null;
    const v = (k: 'paddingLeft' | 'paddingTop' | 'paddingRight' | 'paddingBottom') =>
      cs ? Math.round((parseFloat(cs[k]) || 0) * dpr) : 0;
    R.safe = [v('paddingLeft'), v('paddingTop'), v('paddingRight'), v('paddingBottom')];
  }
  R.renderer.setSize(dw, dh, false);
  let ih: number;
  let iw: number;
  if (R.pixelMode) {
    const texel = Math.max(2, Math.sqrt((dw * dh) / R.maxPix), Math.min(dw, dh) / R.maxIH);
    ih = Math.round((dh / texel) * R.quality);
    ih = Math.max(ih, Math.min(dh, 240));
    iw = Math.max(8, Math.round((dw * ih) / dh));
    if (iw > 1500) {
      ih = Math.round((ih * 1500) / iw);
      iw = 1500;
    }
  } else {
    ih = Math.max(8, Math.round(dh * R.quality));
    iw = Math.max(8, Math.round(dw * R.quality));
    if (iw > 1920) {
      ih = Math.round((ih * 1920) / iw);
      iw = 1920;
    }
  }
  R.iw = iw;
  R.ih = ih;
  for (const k in R.rt) {
    R.rt[k].dispose();
    if (R.rt[k].depthTexture) R.rt[k].depthTexture!.dispose();
  }
  const mk = (
    w: number,
    h: number,
    type: THREE.TextureDataType,
    filter: THREE.MagnificationTextureFilter,
    depth: boolean
  ) => {
    const t = new THREE.WebGLRenderTarget(w, h, {
      type,
      format: THREE.RGBAFormat,
      minFilter: filter,
      magFilter: filter,
      depthBuffer: !!depth,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    if (depth) {
      t.depthTexture = new THREE.DepthTexture(w, h);
      t.depthTexture.type = THREE.UnsignedIntType;
    }
    return t;
  };
  const HF = THREE.HalfFloatType;
  const NE = THREE.NearestFilter;
  const LI = THREE.LinearFilter;
  R.rt.scene = mk(iw, ih, HF, NE, true);
  R.rt.atmo = mk(iw, ih, HF, NE, false);
  R.rt.dof = mk(iw, ih, HF, LI, false);
  const bw = Math.max(4, iw >> 1);
  const bh = Math.max(4, ih >> 1);
  const cw = Math.max(2, iw >> 2);
  const ch = Math.max(2, ih >> 2);
  R.rt.bA = mk(bw, bh, HF, LI, false);
  R.rt.bA2 = mk(bw, bh, HF, LI, false);
  R.rt.bB = mk(cw, ch, HF, LI, false);
  R.rt.bB2 = mk(cw, ch, HF, LI, false);
  R.rt.final = mk(iw, ih, THREE.UnsignedByteType, LI, false);
  const hud = document.getElementById('hud') as HTMLCanvasElement;
  hud.width = dw;
  hud.height = dh;
}

function fsPass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
  R.fsMesh.material = mat;
  R.renderer.setRenderTarget(target);
  R.renderer.render(R.fsScene, R.fsCam);
}

const _ivp = new THREE.Matrix4();
export function renderFrame(): void {
  const r = R.renderer;
  const M = R.mats;
  const T = R.rt;
  const cam = R.cam;
  r.info.reset();
  scheduleShadows(G.phase === 'crumble' || G.phase === 'rise');
  r.setRenderTarget(T.scene);
  r.render(R.scene, cam);
  const px = M.atmo.uniforms.uPx.value.set(1 / R.iw, 1 / R.ih);
  let u = M.atmo.uniforms;
  u.tColor.value = T.scene.texture;
  u.tDepth.value = T.scene.depthTexture;
  _ivp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
  u.uInvVP.value.copy(_ivp);
  cam.getWorldDirection(u.uCamDir.value);
  u.uAO.value.y = 0.85 / R.px;
  u.uWind.value.set(SH.uTime.value * 0.05, SH.uTime.value * 0.021);
  fsPass(M.atmo, T.atmo);
  u = M.dof.uniforms;
  u.tColor.value = T.atmo.texture;
  u.tDepth.value = T.scene.depthTexture;
  u.uPx.value.copy(px);
  const zr = cam.far - cam.near;
  const dsc = R.dofScale || 1;
  u.uDof.value.set(
    (R.focusZ - cam.near) / zr,
    (3.2 * dsc) / zr,
    (11.5 * dsc) / zr,
    HASH.nodof || R.lite ? 0.6 : Math.max(2, Math.min(R.ih, R.iw * 1.6) * 0.0145)
  );
  const nd = R.dofD || 20;
  u.uNear.value.set(
    Math.max(4 * dsc, 0.55 * nd) / zr,
    Math.max(6, nd) / zr,
    0.6,
    R.opt ? 0.25 : -1
  );
  fsPass(M.dof, T.dof);
  u = M.bright.uniforms;
  u.tColor.value = T.dof.texture;
  u.uPx.value.copy(px);
  fsPass(M.bright, T.bA);
  u = M.blur.uniforms;
  u.tColor.value = T.bA.texture;
  u.uDir.value.set(1 / T.bA.width, 0);
  fsPass(M.blur, T.bA2);
  u.tColor.value = T.bA2.texture;
  u.uDir.value.set(0, 1 / T.bA.height);
  fsPass(M.blur, T.bA);
  u.tColor.value = T.bA.texture;
  u.uDir.value.set(1 / T.bB.width, 0);
  fsPass(M.blur, T.bB2);
  u.tColor.value = T.bB2.texture;
  u.uDir.value.set(0, 1 / T.bB.height);
  fsPass(M.blur, T.bB);
  u.tColor.value = T.bB.texture;
  u.uDir.value.set(1.6 / T.bB.width, 0);
  fsPass(M.blur, T.bB2);
  u.tColor.value = T.bB2.texture;
  u.uDir.value.set(0, 1.6 / T.bB.height);
  fsPass(M.blur, T.bB);
  u = M.comp.uniforms;
  u.tColor.value = T.dof.texture;
  u.tBloomA.value = T.bA.texture;
  u.tBloomB.value = T.bB.texture;
  u.uGrade.value.x = R.exposure;
  u.uGrade.value.w = R.fade;
  u.uRes.value.set(R.iw, R.ih);
  u.uPixelMode.value = R.pixelMode ? 1 : 0;
  fsPass(M.comp, T.final);
  u = M.up.uniforms;
  u.tColor.value = T.final.texture;
  u.uTex.value.set(R.iw, R.ih);
  u.uOut.value.set(R.dw, R.dh);
  u.uSeed.value = ((SH.uTime.value * 60) % 1000) * 7.13;
  fsPass(M.up, null);
}
