precision highp float;
varying vec2 vUv;
uniform float uLayer;
uniform float uPass;
uniform float uRes;

float h2(vec2 p, float s) {
  vec3 p3 = fract(vec3(p.xyx + s * 17.31) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float pnoise(vec2 uv, vec2 per, float s) {
  vec2 p = uv * per;
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 i0 = mod(i, per);
  vec2 i1 = mod(i + 1.0, per);
  float a = h2(i0, s);
  float b = h2(vec2(i1.x, i0.y), s);
  float c = h2(vec2(i0.x, i1.y), s);
  float d = h2(i1, s);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float pfbm(vec2 uv, float basePer, float s) {
  float v = 0.0;
  float a = 0.5;
  float norm = 0.0;
  float per = basePer;
  for (int i = 0; i < 5; i++) {
    v += a * pnoise(uv, vec2(per), s + float(i) * 19.0);
    norm += a;
    per *= 2.0;
    a *= 0.5;
  }
  return v / norm;
}

vec4 pvoronoi(vec2 uv, float cells, float s) {
  vec2 p = uv * cells;
  vec2 ip = floor(p);
  vec2 fp = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  float id1 = 0.0;
  float id2 = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 cell = mod(ip + g + cells, cells);
      vec2 rnd = vec2(h2(cell, s), h2(cell, s + 3.7));
      vec2 r = g + (0.18 + 0.64 * rnd) - fp;
      float d = length(vec2(r.x * 0.92, r.y * 1.08));
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id1 = h2(cell, s + 11.3);
        id2 = h2(cell, s + 23.1);
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return vec4(d1, d2 - d1, id1, id2);
}

void evalLayer(vec2 uv, int layer, out vec3 col, out float h, out float rough, out float metal) {
  col = vec3(1.0);
  h = 0.5;
  rough = 0.9;
  metal = 0.0;

  if (layer == 0) {
    // L_DIRT: organic soil, fine pebbles, micro grass blades
    float n1 = pfbm(uv, 8.0, 1.0);
    float n2 = pfbm(uv, 24.0, 7.0);
    float peb = smoothstep(0.78, 0.9, pnoise(uv, vec2(64.0), 13.0));
    float tuft = pnoise(vec2(uv.x * 48.0, uv.y * 12.0), vec2(48.0, 12.0), 17.0);
    float m = 0.82 + 0.28 * (n1 - 0.5) + 0.14 * (n2 - 0.5) + peb * 0.14 + (tuft - 0.5) * 0.08;
    h = 0.35 + 0.35 * n1 + 0.15 * n2 + peb * 0.28;
    col = vec3(m * 1.02, m, m * 0.96);
    rough = mix(0.95, 0.72, peb);
  } else if (layer == 1) {
    // L_ROCK: stratified cliff stone + sharp geological fissures
    float n1 = pfbm(uv, 8.0, 21.0);
    float n2 = pfbm(uv, 16.0, 23.0);
    float n3 = pfbm(uv + 0.23, 16.0, 29.0);
    float f1 = smoothstep(0.032, 0.004, abs(n2 - 0.5));
    float f2 = smoothstep(0.024, 0.003, abs(n3 - 0.52));
    float crack = clamp(f1 + f2 * 0.85, 0.0, 1.0);
    float strata = sin((uv.y * 4.0 + n2 * 1.6) * 6.2831853) * 0.05;
    float spec = (pnoise(uv, vec2(64.0), 31.0) - 0.5) * 0.1;
    float m = 0.80 + 0.34 * (n1 - 0.5) + strata - crack * 0.28 + spec;
    h = 0.38 + 0.45 * n1 + strata * 1.4 - crack * 0.36;
    col = vec3(m, m, m * 1.02);
    rough = mix(0.88, 0.98, crack);
  } else if (layer == 2) {
    // L_MASON: dressed medieval stone blocks with beveled chamfers & mortar
    vec2 g = vec2(uv.x * 4.0, uv.y * 8.0);
    float row = floor(g.y);
    g.x += mod(row, 2.0) * 0.5;
    vec2 bi = mod(floor(g), vec2(4.0, 8.0));
    vec2 bf = fract(g);
    float id = h2(bi, 31.0);
    float id2 = h2(bi, 37.0);
    vec2 edgeD = min(bf, 1.0 - bf);
    float ex = edgeD.x;
    float ey = edgeD.y * 0.55;
    float dEdge = min(ex, ey);
    float mortar = smoothstep(0.055, 0.015, dEdge);
    float bev = smoothstep(0.04, 0.14, dEdge);
    float n = pfbm(uv, 16.0, 39.0) - 0.5;
    float pit = smoothstep(0.86, 0.96, pnoise(uv, vec2(48.0), 43.0));
    float m = (0.86 + 0.26 * id + n * 0.18 - pit * 0.12) * mix(0.55, 1.04, bev);
    vec3 stoneC = vec3(m * (1.0 + (id2 - 0.5) * 0.08), m, m * (1.0 - (id2 - 0.5) * 0.09));
    vec3 mortC = vec3(0.52 + n * 0.12);
    col = mix(stoneC, mortC, mortar);
    h = mix(0.10, 0.42 + 0.42 * bev + id2 * 0.1 + n * 0.12 - pit * 0.18, 1.0 - mortar);
    rough = mix(0.82, 0.98, mortar);
  } else if (layer == 3) {
    // L_WOOD: oak planks with beveled seams, fine grain, knots & iron nails
    float px = uv.x * 8.0;
    float pl = mod(floor(px), 8.0);
    float lx = fract(px);
    float id = h2(vec2(pl, 0.0), 41.0);
    float jointY = fract(uv.y - (0.12 + id * 0.72));
    float seamX = smoothstep(0.045, 0.01, min(lx, 1.0 - lx));
    float seamY = smoothstep(0.018, 0.004, min(jointY, 1.0 - jointY));
    float seam = clamp(seamX + seamY, 0.0, 1.0);
    float grain = pfbm(vec2(uv.x * 6.0 + id * 3.0, uv.y * 1.2), 16.0, 45.0 + pl);
    float ring = sin((grain * 24.0 + lx * 3.2) * 3.1415926) * 0.06;
    float bev = smoothstep(0.03, 0.12, min(lx, 1.0 - lx));
    float dyN1 = min(abs(jointY - 0.045), abs(jointY - 0.955));
    float nail = clamp(
      smoothstep(0.11, 0.04, length(vec2((lx - 0.22), dyN1 * 4.0))) +
      smoothstep(0.11, 0.04, length(vec2((lx - 0.78), dyN1 * 4.0))),
      0.0,
      1.0
    );
    float m = (0.86 + 0.22 * (id - 0.5) + (grain - 0.5) * 0.26 + ring) * mix(0.6, 1.03, bev);
    vec3 woodC = vec3(m * 1.04, m * 0.99, m * 0.93);
    woodC = mix(woodC, vec3(0.42), seam * 0.85);
    woodC = mix(woodC, vec3(0.48, 0.5, 0.54), nail);
    col = woodC;
    h = mix(0.45 + grain * 0.24 + bev * 0.18, 0.12, seam);
    h = mix(h, 0.88, nail);
    rough = mix(0.84, 0.45, nail);
    metal = nail * 0.85;
  } else if (layer == 4) {
    // L_COBBLE: plump domed toroidal Voronoi cobblestones
    vec4 v = pvoronoi(uv, 8.0, 51.0);
    float dome = smoothstep(0.025, 0.28, v.y);
    float gap = 1.0 - smoothstep(0.018, 0.065, v.y);
    float n = pfbm(uv, 24.0, 55.0) - 0.5;
    float warm = (v.w - 0.5) * 0.14;
    float m = 0.74 + 0.38 * v.z + n * 0.14 + dome * 0.12;
    vec3 cob = vec3(m * (1.0 + warm), m, m * (1.0 - warm));
    vec3 mossC = vec3(0.44 + n * 0.1, 0.47 + n * 0.1, 0.40 + n * 0.08);
    col = mix(cob, mossC, gap);
    h = mix(0.24 + 0.68 * dome + n * 0.08, 0.05, gap);
    rough = mix(0.68, 0.95, gap);
  } else if (layer == 5) {
    // L_METAL: brushed forged iron with rivets & light patina
    float brush = pnoise(vec2(uv.x * 16.0, uv.y * 96.0), vec2(16.0, 96.0), 61.0) - 0.5;
    float rust = pfbm(uv, 8.0, 65.0);
    vec2 rf = fract(uv * 4.0);
    float dRiv = min(min(length(rf - vec2(0.14, 0.14)), length(rf - vec2(0.86, 0.14))),
                     min(length(rf - vec2(0.14, 0.86)), length(rf - vec2(0.86, 0.86))));
    float riv = smoothstep(0.09, 0.035, dRiv);
    float rk = smoothstep(0.62, 0.78, rust);
    float m = 0.96 + brush * 0.16 + riv * 0.22;
    vec3 baseM = vec3(m, m, m * 1.04);
    vec3 rustM = vec3(m * 0.98, m * 0.68, m * 0.50);
    col = mix(baseM, rustM, rk * 0.75);
    h = 0.48 + brush * 0.08 - rk * 0.08 + riv * 0.45;
    rough = mix(0.28, 0.72, rk);
    metal = mix(0.88, 0.35, rk);
  } else if (layer == 6) {
    // L_SLATE: overlapping beveled roof slate shingles
    vec2 g = vec2(uv.x * 8.0, uv.y * 8.0);
    float row = floor(g.y);
    g.x += mod(row, 2.0) * 0.5;
    vec2 bi = mod(floor(g), vec2(8.0));
    vec2 bf = fract(g);
    float id = h2(bi, 71.0);
    float n = pfbm(uv, 24.0, 75.0) - 0.5;
    float gapX = smoothstep(0.06, 0.015, min(bf.x, 1.0 - bf.x));
    float lap = smoothstep(0.0, 0.14, bf.y);
    float lip = smoothstep(0.12, 0.0, abs(bf.y - 0.06));
    float m = 0.82 + 0.28 * id + n * 0.14 - gapX * 0.22 - lip * 0.16;
    col = vec3(m * 0.97, m, m * 1.05);
    h = mix(0.08, 0.26 + 0.62 * (1.0 - bf.y) + id * 0.08, lap) * (1.0 - gapX * 0.65);
    rough = 0.72;
  } else if (layer == 7) {
    // L_CLOTH: fine linen weave + soft macro drapery folds
    float wx = sin(uv.x * 192.0 * 6.2831853);
    float wy = sin(uv.y * 192.0 * 6.2831853);
    float weave = 0.04 * (wx + wy);
    float fold = pfbm(uv, 6.0, 81.0);
    float m = 0.92 + (fold - 0.5) * 0.22 + weave;
    col = vec3(m);
    h = 0.45 + fold * 0.3 + weave * 0.8;
    rough = 0.9;
  } else if (layer == 8) {
    // L_PLAIN: medieval lime-plaster stucco
    float n = pfbm(uv, 16.0, 91.0) - 0.5;
    float fine = (pnoise(uv, vec2(48.0), 93.0) - 0.5) * 0.06;
    float m = 1.0 + n * 0.12 + fine;
    col = vec3(m);
    h = 0.5 + n * 0.22 + fine;
    rough = 0.88;
  } else if (layer == 9) {
    // L_BONE: ivory striations & fine pores
    float st = pnoise(vec2(uv.x * 28.0, uv.y * 6.0), vec2(28.0, 6.0), 95.0) - 0.5;
    float pore = smoothstep(0.88, 0.96, pnoise(uv, vec2(48.0), 97.0));
    float m = 0.98 + st * 0.16 - pore * 0.18;
    col = vec3(m * 1.02, m, m * 0.94);
    h = 0.54 + st * 0.22 - pore * 0.24;
    rough = 0.66;
  } else {
    // L_THATCH: bundled straw tiers
    float st = pnoise(vec2(uv.x * 64.0, uv.y * 10.0), vec2(64.0, 10.0), 101.0);
    float tier = fract(uv.y * 6.0);
    float lip = smoothstep(0.0, 0.18, tier);
    float m = (0.78 + 0.40 * st) * mix(0.68, 1.06, lip);
    col = vec3(m * 1.04, m, m * 0.86);
    h = (0.25 + 0.55 * st) * mix(0.3, 1.0, 1.0 - tier * 0.55);
    rough = 0.92;
  }
}

void main() {
  int layer = int(uLayer + 0.5);
  vec3 col;
  float h;
  float rough;
  float metal;
  evalLayer(vUv, layer, col, h, rough, metal);

  if (uPass < 0.5) {
    gl_FragColor = vec4(clamp(col * 0.5, 0.0, 1.0), clamp(rough, 0.0, 1.0));
    return;
  }

  float px = 1.0 / max(uRes, 64.0);
  vec3 dc;
  float hr;
  float hl;
  float hu;
  float hd;
  float dr;
  float dm;
  evalLayer(fract(vUv + vec2(px, 0.0)), layer, dc, hr, dr, dm);
  evalLayer(fract(vUv - vec2(px, 0.0)), layer, dc, hl, dr, dm);
  evalLayer(fract(vUv + vec2(0.0, px)), layer, dc, hu, dr, dm);
  evalLayer(fract(vUv - vec2(0.0, px)), layer, dc, hd, dr, dm);

  float strength = (layer == 7 || layer == 8) ? 2.2 : (layer == 5 ? 3.2 : 5.5);
  vec2 grad = clamp(vec2(hl - hr, hd - hu) * strength, -0.95, 0.95);
  vec2 nxy = grad * 0.5 + 0.5;
  float ao = clamp(0.62 + 0.42 * h, 0.3, 1.0);
  gl_FragColor = vec4(nxy, ao, clamp(metal, 0.0, 1.0));
}
