import * as THREE from 'three';
import { makeRng } from '@/core/util';
import type { WeatherConfig } from '@/core/types';
import { SH } from './gfx';
import { R } from './post';
import weatherVert from '@/shaders/fx/weather.vert.glsl';
import weatherFrag from '@/shaders/fx/weather.frag.glsl';

export const WX = {
  mesh: null as unknown as THREE.Mesh,
  u: null as unknown as Record<string, THREE.IUniform>,
  fade: 1,
};

export function initWeather(): void {
  const N = 2600;
  const g = new THREE.InstancedBufferGeometry();
  const rng = makeRng(4242);
  const seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    seed[i * 4] = rng();
    seed[i * 4 + 1] = rng();
    seed[i * 4 + 2] = rng();
    seed[i * 4 + 3] = (i + 0.5) / N;
  }
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = N;
  const v2 = () => ({ value: new THREE.Vector2() });
  const v3 = () => ({ value: new THREE.Vector3() });
  const v4 = () => ({ value: new THREE.Vector4() });
  const u = (WX.u = {
    uTime: SH.uTime,
    uLightPos: { value: R.lightPos },
    uLightCol: { value: R.lightCol },
    uAmb: v3(),
    uFade: { value: 1 },
    uN: v2(),
    uVelA: v3(),
    uVelB: v3(),
    uSwayA: v2(),
    uSwayB: v2(),
    uSizeA: v2(),
    uSizeB: v2(),
    uColA: v4(),
    uColB: v4(),
    uAlA: v3(),
    uAlB: v3(),
    uYA: v2(),
    uYB: v2(),
  });
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquation: THREE.AddEquation,
    vertexShader: weatherVert,
    fragmentShader: weatherFrag,
  });
  WX.mesh = new THREE.Mesh(g, m);
  WX.mesh.frustumCulled = false;
  WX.mesh.renderOrder = 4;
  R.scene.add(WX.mesh);
}

export function setWeather(w: WeatherConfig, instant: boolean): void {
  const u = WX.u;
  u.uN.value.fromArray(w.n);
  u.uVelA.value.fromArray(w.velA);
  u.uVelB.value.fromArray(w.velB);
  u.uSwayA.value.fromArray(w.swayA);
  u.uSwayB.value.fromArray(w.swayB);
  u.uSizeA.value.fromArray(w.sizeA);
  u.uSizeB.value.fromArray(w.sizeB);
  u.uColA.value.fromArray(w.colA);
  u.uColB.value.fromArray(w.colB);
  u.uAlA.value.fromArray(w.alA);
  u.uAlB.value.fromArray(w.alB);
  u.uYA.value.fromArray(w.yA);
  u.uYB.value.fromArray(w.yB);
  WX.fade = instant ? 1 : 0;
  u.uFade.value = WX.fade;
}

export function setWeatherDensity(count: number): void {
  if (!WX.mesh) return;
  const n = Math.max(0, Math.min(2600, Math.round(count)));
  (WX.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
  WX.mesh.visible = n > 0;
}
