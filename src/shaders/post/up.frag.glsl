precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uTex;

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
  vec2 px = 1.0 / max(uTex, vec2(1.0));
  vec3 rgbM = texture2D(tColor, vUv).rgb;
  float lM = luma(rgbM);
  float lNW = luma(texture2D(tColor, vUv + vec2(-px.x, -px.y)).rgb);
  float lNE = luma(texture2D(tColor, vUv + vec2(px.x, -px.y)).rgb);
  float lSW = luma(texture2D(tColor, vUv + vec2(-px.x, px.y)).rgb);
  float lSE = luma(texture2D(tColor, vUv + vec2(px.x, px.y)).rgb);

  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  float range = lMax - lMin;
  if (range < max(0.04, lMax * 0.1)) {
    gl_FragColor = vec4(rgbM, 1.0);
    return;
  }

  vec2 dir;
  dir.x = -((lNW + lNE) - (lSW + lSE));
  dir.y = ((lNW + lSW) - (lNE + lSE));
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-6.0), vec2(6.0)) * px;

  vec3 rgbA = 0.5 * (
    texture2D(tColor, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
    texture2D(tColor, vUv + dir * (2.0 / 3.0 - 0.5)).rgb
  );
  vec3 rgbB = rgbA * 0.5 + 0.25 * (
    texture2D(tColor, vUv + dir * -0.5).rgb +
    texture2D(tColor, vUv + dir * 0.5).rgb
  );
  float lB = luma(rgbB);
  vec3 outCol = (lB < lMin || lB > lMax) ? rgbA : rgbB;
  gl_FragColor = vec4(outCol, 1.0);
}
