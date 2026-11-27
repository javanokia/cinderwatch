precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uPx;
uniform vec4 uDof;
uniform vec4 uNear;

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
float cocAt(float d) {
  float z = d - uDof.x;
  return z > 0.0
    ? clamp((z - uDof.y) / uDof.z, 0.0, 1.0) * uDof.w
    : clamp((-z - uNear.x) / uNear.y, 0.0, 1.0) * uDof.w * uNear.z;
}
void main() {
  float dc = texture2D(tDepth, vUv).x, cc = cocAt(dc);
  vec3 col = texture2D(tColor, vUv).rgb;
  float tot = 1.0;
  if (cc < uNear.w) {
    float near = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      vec2 o = vec2(cos(a), sin(a)) * uPx * uDof.w * (mod(float(i), 2.0) < 0.5 ? 0.95 : 0.5);
      float sd = texture2D(tDepth, vUv + o).x;
      if (sd < dc) near = max(near, cocAt(sd));
    }
    if (near < 0.5) {
      gl_FragColor = vec4(col, 1.0);
      return;
    }
  }
  float rad = 0.75, ang = ign(gl_FragCoord.xy) * 6.2831853;
  for (int i = 0; i < 40; i++) {
    ang += 2.39996323;
    vec2 tc = vUv + vec2(cos(ang), sin(ang)) * uPx * rad;
    float sd = texture2D(tDepth, tc).x, sc = cocAt(sd);
    if (sd > dc) sc = clamp(sc, 0.0, cc * 2.0);
    float m = smoothstep(rad - 0.5, rad + 0.5, sc);
    col += mix(col / tot, texture2D(tColor, tc).rgb, m);
    tot += 1.0;
    rad += 1.35 / rad;
    if (rad > uDof.w) break;
  }
  gl_FragColor = vec4(col / tot, 1.0);
}
