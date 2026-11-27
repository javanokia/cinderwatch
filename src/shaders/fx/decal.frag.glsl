precision highp float; varying vec4 vCol; varying vec2 vUv;
#include "../common/sprNoise.glsl"
void main(){
  float r = length(vUv); float sd = floor(vCol.a); float al = fract(vCol.a) * 1.02;
  float n = noise(vUv * 3.0 + sd * 3.7) * 0.6 + noise(vUv * 7.0 + sd) * 0.4;
  float a = smoothstep(1.0, 0.35, r + (n - 0.5) * 0.8); float th = atan(vUv.y, vUv.x);
  a *= 0.75 + 0.25 * noise(vec2(th * 3.0, sd));
  gl_FragColor = vec4(vCol.rgb, a * al);
}
