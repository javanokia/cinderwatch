precision highp float; varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc; uniform float uTime;
#include "../common/sprNoise.glsl"
void main(){
  float seed = vMisc.y, age = vMisc.z; vec2 p = vUv; float r = length(p);
  float n = noise(p * 1.7 + seed * 9.0 + vec2(0.0, -age * 0.6)) * 0.65 + noise(p * 3.9 + seed * 5.0) * 0.35;
  float a = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.85);
  gl_FragColor = vec4(vCol.rgb * (0.72 + 0.45 * n), a * vCol.a);
}
