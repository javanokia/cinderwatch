import * as THREE from 'three';
import fullscreenVert from '@/shaders/post/fullscreen.vert.glsl';
import pbrBakeFrag from '@/shaders/bake/pbrBake.frag.glsl';
import { TEX_LAYERS } from './gfx';

export const HD_TEX_N = 512;

export interface HDTextureSet {
  albedo: THREE.DataArrayTexture;
  normalAO: THREE.DataArrayTexture;
  dispose: () => void;
}

export function bakeHDTextures(renderer: THREE.WebGLRenderer): HDTextureSet {
  const N = HD_TEX_N;
  const totalBytes = N * N * 4 * TEX_LAYERS;
  const albedoBuf = new Uint8Array(new ArrayBuffer(totalBytes));
  const normalBuf = new Uint8Array(new ArrayBuffer(totalBytes));

  const rt = new THREE.WebGLRenderTarget(N, N, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));

  const mat = new THREE.ShaderMaterial({
    vertexShader: fullscreenVert,
    fragmentShader: pbrBakeFrag,
    uniforms: {
      uLayer: { value: 0 },
      uPass: { value: 0 },
      uRes: { value: N },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(geo, mat);
  quad.frustumCulled = false;
  scene.add(quad);

  const prevTarget = renderer.getRenderTarget();
  const layerSliceSize = N * N * 4;

  for (let layer = 0; layer < TEX_LAYERS; layer++) {
    mat.uniforms.uLayer.value = layer;

    mat.uniforms.uPass.value = 0;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    const dstA = albedoBuf.subarray(layer * layerSliceSize, (layer + 1) * layerSliceSize);
    renderer.readRenderTargetPixels(rt, 0, 0, N, N, dstA);

    mat.uniforms.uPass.value = 1;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    const dstN = normalBuf.subarray(layer * layerSliceSize, (layer + 1) * layerSliceSize);
    renderer.readRenderTargetPixels(rt, 0, 0, N, N, dstN);
  }

  renderer.setRenderTarget(prevTarget);
  rt.dispose();
  geo.dispose();
  mat.dispose();

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  const makeArrayTex = (buf: Uint8Array<ArrayBuffer>) => {
    const tex = new THREE.DataArrayTexture(buf, N, N, TEX_LAYERS);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = aniso;
    tex.generateMipmaps = true;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const albedo = makeArrayTex(albedoBuf);
  const normalAO = makeArrayTex(normalBuf);

  return {
    albedo,
    normalAO,
    dispose: () => {
      albedo.dispose();
      normalAO.dispose();
    },
  };
}
