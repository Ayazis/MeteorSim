/* The landscape: a lake with a wooded far shore, hills and a mountain range.
 *
 * The shapes (ridge heights, every single tree) are made here once and used twice: as textures for
 * the WebGL landscape below, which lights them, and as a plain skyline for hiding things behind the
 * land and for the fallback without WebGL. Azimuths are in degrees, heights in degrees above the horizon.
 */
(() => {
  'use strict';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const TN = 7200;            // skyline samples per full circle (every 0.05 degrees)
  const CELLS = 1440, ROWS = 3;   // tree slots per row (every 0.25 degrees); rows from back to front
  let seed = 7411;
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Smooth noise that closes on itself after `n` steps round the circle.
  const loop = n => {
    const v = Array.from({ length: n }, rnd);
    return a => {
      const x = (a / TAU) * n, i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      return v[((i % n) + n) % n] * (1 - u) + v[(((i + 1) % n) + n) % n] * u;
    };
  };
  const make = () => new Float32Array(TN);
  const far = make(), mid = make(), base = make(), near = make(), terr = make();
  const mesa = make(), flat = make(), terrDry = make();
  const MOUNTAINS = 158 * DEG;   // the range lies to the south-east, to the right of the lake
  const o = [loop(17), loop(37), loop(83), loop(190), loop(430), loop(1100)];
  const m = [loop(11), loop(23), loop(61), loop(170)];
  const plateau = loop(26), edge = loop(300);
  for (let i = 0; i < TN; i++) {
    const a = (i / TN) * TAU;
    const range = smooth(0.12, 0.88, 0.5 + 0.5 * Math.cos(a - MOUNTAINS));
    let r = 0, amp = 1, sum = 0;
    for (const f of o) { r += amp * (1 - Math.abs(2 * f(a) - 1)); sum += amp; amp *= 0.47; }
    r /= sum;
    far[i] = 0.35 + (0.6 + 14 * Math.max(0, r - 0.3) ** 1.4) * range + 0.25 * o[2](a);
    mid[i] = 0.35 + 1.0 * m[0](a) + 0.55 * m[1](a) + 0.22 * m[2](a) + 0.07 * m[3](a);
    base[i] = 0.1 + mid[i] * 0.16 + 0.04 * m[2](a);
    // the dry country for desert scenes: table mountains and an almost level plain
    mesa[i] = 0.3 + 3.4 * smooth(0.6, 0.635, plateau(a)) + 1.1 * smooth(0.38, 0.45, plateau(a)) + (0.12 + 0.35 * smooth(0.55, 0.6, plateau(a))) * edge(a);
    flat[i] = 0.08 + 0.1 * m[1](a);
  }
  // Trees: [place within the slot 0..1, height, half width, kind (below 0.86 a conifer) and seed].
  const trees = new Float32Array(CELLS * ROWS * 4);
  const patch = loop(19), gap = loop(120);
  for (let row = 0; row < ROWS; row++) {
    for (let c = 0; c < CELLS; c++) {
      const a = ((c + 0.5) / CELLS) * TAU, wood = patch(a) * 0.75 + gap(a) * 0.45;
      const chance = [smooth(0.28, 0.5, wood), smooth(0.36, 0.62, wood) * 0.9, 0.07 * smooth(0.3, 0.6, wood) + 0.004][row];
      const place = rnd(), size = rnd(), kind = rnd(), girth = rnd(), on = rnd() < chance;
      if (!on) continue;
      const h = [0.65 + 0.75 * size, 0.7 + 1.15 * size, 1.5 + 1.7 * size][row] * (0.75 + 0.5 * gap(a));
      const w = kind < 0.86 ? h * (0.13 + 0.07 * girth) : h * (0.3 + 0.14 * girth);
      trees.set([place, h, w, kind], (row * CELLS + c) * 4);
    }
  }
  near.set(base);
  for (let row = 0; row < ROWS; row++) for (let c = 0; c < CELLS; c++) {
    const [place, h, w, kind] = trees.subarray((row * CELLS + c) * 4);
    if (!h) continue;
    const x = (c + place) * 5, hw = w * 20, b = base[Math.round(x) % TN];   // in skyline samples
    for (let j = Math.ceil(x - hw); j <= x + hw; j++) {
      const f = 1 - Math.abs(j - x) / hw, i = ((j % TN) + TN) % TN;
      const y = b + h * (kind < 0.86 ? 0.94 * f : 0.95 * Math.sqrt(1 - (1 - f) ** 2));
      if (y > near[i]) near[i] = y;
    }
  }
  for (let i = 0; i < TN; i++) { terr[i] = Math.max(far[i], mid[i], near[i]); terrDry[i] = Math.max(mesa[i], flat[i]); }

  // Ridge heights as a texture: far, middle, near ground; row 0 the lake country, row 1 the dry one.
  const GW = TN / 2, ground = new Float32Array(GW * 2 * 4);
  for (let i = 0; i < GW; i++) {
    ground.set([far[i * 2], mid[i * 2], base[i * 2], 0], i * 4);
    ground.set([mesa[i * 2], flat[i * 2] + 0.12, flat[i * 2], 0], (GW + i) * 4);
  }

  // Needs SKY_LIB (skygl.js) in front of it: the lens, the noise and the sky's own light.
  const FRAGMENT = `
uniform sampler2D uGroundTex, uTreeTex;
uniform sampler2D uMirror;      // the finished sky at half size, for the lake to reflect
uniform vec4 uScene;            // snow 0..1, dry 0..1, turn of the land (degrees), mist 0..1
const float D = 57.2957795;

vec3 gSun, gMoon, gAmb, gFog, gH, gSide;
float gPx;

vec3 lit(vec3 albedo, vec3 n, float open) {
  return albedo * (gAmb * (0.6 + 0.4 * n.z) * open
    + gSun * max(dot(n, uSunDir), 0.0) * open
    + gMoon * max(dot(n, uMoonDir), 0.0) * open
    + uFlashCol * (max(dot(n, uFlashDir), 0.0) + 0.10 * open));
}
vec4 ridge(float x) {
  float f = fract(x / 360.0) * 3600.0;
  int i = int(f), row = int(uScene.y + 0.5);
  return mix(texelFetch(uGroundTex, ivec2(i % 3600, row), 0), texelFetch(uGroundTex, ivec2((i + 1) % 3600, row), 0), fract(f));
}

float ribs(vec2 p) {   // ridged noise: sharp crests, smooth gullies
  float v = 0.0, amp = 0.55;
  for (int i = 0; i < 4; i++) { v += amp * (1.0 - abs(2.0 * n2(p) - 1.0)); p = mat2(1.7, 1.1, -1.1, 1.7) * p + 5.3; amp *= 0.5; }
  return v;
}

// One tree: how much of the pixel it covers. dx in half widths, v its height 0..1.
// shade: x how open to the sky this bit is, y which way it faces (-1 left .. 1 right).
float tree(vec4 t, float dx, float v, float px, float id, out vec2 shade) {
  float k = fract(id * 0.7548), soft = px / t.z;
  shade = vec2(0.0);
  if (v > 1.03) return 0.0;
  if (t.w < 0.86) {
    // conifer: whorls of drooping branches, wide at their lower edge, ragged with twigs
    float whorls = 9.0 + floor(k * 8.0);
    float y = v * whorls + abs(dx) * (0.9 + k) + 0.5 * n2(vec2(dx * 3.0 + id * 9.1, v * whorls));
    float s = fract(y);
    float twig = n2(vec2(dx * 26.0 + id * 31.0, v * whorls * 7.0));
    float w = pow(max(1.0 - v, 0.0), 0.92) * (0.58 + 0.46 * (1.0 - s)) + 0.02;
    w *= 0.78 + 0.44 * twig;
    w = max(w, 0.035 * step(v, 1.0));
    float cover = 1.0 - smoothstep(w - soft, w + soft, abs(dx));
    cover *= 1.0 - 0.55 * smoothstep(0.62, 0.9, s) * smoothstep(0.25, 1.0, abs(dx) / w) * (1.0 - smoothstep(0.0, 0.25, soft));
    shade = vec2((0.25 + 0.75 * (1.0 - s)) * (0.35 + 0.65 * v) * (0.6 + 0.8 * twig), clamp(dx / w, -1.0, 1.0));
    return cover;
  }
  // broadleaf: a trunk under a lumpy crown
  vec2 q = vec2(dx, (v - 0.6) / 0.42);
  float lumps = n2(q * 3.2 + id * 17.0) * 0.55 + n2(q * 9.0 + id * 5.0) * 0.3 + n2(q * 24.0) * 0.15;
  float r = length(q) + 0.62 * (lumps - 0.5);
  float cover = 1.0 - smoothstep(0.9 - soft, 0.9 + soft, r);
  cover = max(cover, (1.0 - smoothstep(0.05, 0.05 + soft, abs(dx))) * step(v, 0.4));
  shade = vec2(0.3 + 0.7 * clamp(0.5 + 0.5 * q.y + (lumps - 0.5) * 1.4, 0.0, 1.0), clamp(dx * 0.9, -1.0, 1.0));
  return cover;
}

// Everything that stands above the shore, as seen at azimuth x, altitude a (degrees): colour, cover.
vec4 scenery(float x, float a) {
  vec4 g = ridge(x), acc = vec4(0.0);
  float snow = uScene.x, dry = uScene.y;
  vec3 up = vec3(0.0, 0.0, 1.0);
  if (dry < 0.5 && a < g.z + 3.8) {
    for (int row = 2; row >= 0; row--) {
      float haze = row == 2 ? 0.05 : row == 1 ? 0.13 : 0.24;
      float cell = floor(fract(x / 360.0) * 1440.0);
      for (int j = -3; j <= 3; j++) {
        int c = int(mod(cell + float(j), 1440.0));
        vec4 t = texelFetch(uTreeTex, ivec2(c, row), 0);
        if (t.y <= 0.0) continue;
        float at = (float(c) + t.x) * 0.25;
        float off = mod(x - at + 540.0, 360.0) - 180.0;
        if (abs(off) > t.z * 1.35) continue;
        vec2 sh;
        float id = float(c) + 1440.0 * float(row);
        float cover = tree(t, off / t.z, (a - g.z + 0.03) / t.y, gPx, id, sh) * step(g.z - 0.05, a);
        if (cover <= 0.003) continue;
        vec3 n = normalize(-gH * 0.65 + gSide * sh.y * 0.85 + up * (0.15 + 0.5 * sh.x));
        float hue = n2(vec2(id * 3.7, 1.5));
        vec3 leaf = t.w < 0.86 ? mix(vec3(0.028, 0.050, 0.024), vec3(0.050, 0.068, 0.030), hue)
                               : mix(vec3(0.055, 0.085, 0.026), vec3(0.120, 0.095, 0.030), hue * hue);
        leaf = mix(leaf, vec3(0.62, 0.67, 0.74), snow * smoothstep(0.45, 0.85, sh.x) * 0.75);
        vec3 col = mix(lit(leaf, n, 0.25 + 0.95 * sh.x), gFog, haze);
        acc += vec4(col, 1.0) * cover * (1.0 - acc.a);
        if (acc.a > 0.985) return vec4(acc.rgb / acc.a, 1.0);
      }
    }
  }
  if (a < g.z) {   // the far bank, sloping up from the water to the trees
    float n = n2(vec2(x * 14.0, a * 60.0)) * 0.6 + n2(vec2(x * 47.0, a * 160.0)) * 0.4;
    vec3 bank = mix(mix(vec3(0.030, 0.040, 0.018), vec3(0.085, 0.080, 0.040), n * n), vec3(0.30, 0.20, 0.13) * (0.7 + 0.5 * n), dry);
    bank = mix(bank, vec3(0.50, 0.55, 0.62), snow * (0.75 + 0.25 * n));
    vec3 col = mix(lit(bank, normalize(-gH * 0.4 + up), 0.8), gFog, 0.12);
    acc += vec4(col, 1.0) * (1.0 - acc.a);
    return vec4(acc.rgb, 1.0);
  }
  // wooded hills
  float hill = g.y + (dry > 0.5 ? 0.0 : 0.07 * n2(vec2(x * 22.0, 3.0)) + 0.05 * n2(vec2(x * 61.0, 9.0)));
  float cov = 1.0 - smoothstep(hill - gPx, hill + gPx, a);
  if (cov > 0.0) {
    vec2 p = vec2(x * 9.0, a * 20.0);
    float n = n2(p) * 0.5 + n2(p * 2.7) * 0.3 + n2(p * 6.1) * 0.2, slope = n2(vec2(x * 1.3, a * 2.0 + 4.0)) - 0.5;
    vec3 wood = mix(mix(vec3(0.020, 0.034, 0.018), vec3(0.052, 0.066, 0.030), n), vec3(0.27, 0.17, 0.11) * (0.7 + 0.6 * n), dry);
    wood = mix(wood, vec3(0.60, 0.65, 0.72), snow * smoothstep(0.42, 0.7, n) * 0.6);
    vec3 col = mix(lit(wood, normalize(-gH * 0.6 + gSide * slope * 1.6 + up * 0.6), 0.5 + 0.8 * n), gFog, 0.30);
    acc += vec4(col, 1.0) * cov * (1.0 - acc.a);
  }
  // mountains: ribs and gullies from ridged noise, snow where it is high and not too steep
  float crest = g.x + 0.10 * (n2(vec2(x * 31.0, 5.0)) - 0.5) + 0.05 * (n2(vec2(x * 90.0, 2.0)) - 0.5);
  cov = 1.0 - smoothstep(crest - gPx, crest + gPx, a);
  if (cov > 0.0 && acc.a < 0.99) {
    float drop = g.x - a;
    vec2 p = vec2(x * 0.95 + 0.35 * n2(vec2(x * 1.7, a * 2.2)), a * 0.75 + x * 0.06);
    vec2 e = vec2(0.045, 0.0);
    float h0 = ribs(p), hx = ribs(p + e.xy), hy = ribs(p + e.yx);
    vec3 n = normalize(-gH * 0.62 + up * (0.55 - (hy - h0) * 7.0) - gSide * (hx - h0) * 9.0);
    float grain = n2(p * 60.0);
    vec3 rock = mix(vec3(0.13, 0.12, 0.115), vec3(0.23, 0.21, 0.19), h0 * 0.6 + grain * 0.4);
    if (dry > 0.5) {   // banded sandstone
      float band = n2(vec2(a * 26.0 + n2(vec2(x * 2.0, 1.0)), 7.0));
      rock = mix(vec3(0.30, 0.14, 0.08), vec3(0.47, 0.29, 0.18), band) * (0.85 + 0.3 * grain);
    } else {
      rock = mix(vec3(0.030, 0.044, 0.026), rock, smoothstep(1.4, 3.0, a + (h0 - 0.5) * 2.0));
      float white = smoothstep(-0.25, 0.35, (a - 4.2) * 0.8 + 3.4 * snow + (h0 - 0.5) * 2.4 - 0.6 * abs(hx - h0) * 9.0);
      rock = mix(rock, vec3(0.78, 0.82, 0.88), white * (0.82 + 0.18 * grain));
    }
    float far = dry > 0.5 ? 0.32 : 0.36;
    vec3 col = mix(lit(rock, n, 0.55 + 0.6 * h0), gFog, clamp(far + 0.18 * smoothstep(1.6, 0.0, a), 0.0, 0.8));
    acc += vec4(col, 1.0) * cov * (1.0 - acc.a);
  }
  return acc;
}

// The sky mirrored in the lake: the picture itself where the lens shows it, the computed sky elsewhere.
vec3 mirrored(vec3 d) {
  vec3 plain = atmosphere(d);
  vec2 uv = toScreen(d);
  vec2 m = min(uv, 1.0 - uv);
  float w = smoothstep(0.0, 0.06, min(m.x, m.y));
  return w > 0.0 ? mix(plain, min(textureLod(uMirror, uv, 0.0).rgb, vec3(24.0)), w) : plain;
}

void main() {
  float outside;
  vec3 d = sightLine((gl_FragCoord.xy - 0.5 * uRes) / uFocal, outside);
  float a = asin(clamp(d.z, -1.0, 1.0)) * D;
  if (a > 14.0) discard;
  float az = atan(d.x, d.y), x = az * D - uScene.z;
  float snow = uScene.x, dry = uScene.y;
  gH = vec3(sin(az), cos(az), 0.0); gSide = vec3(cos(az), -sin(az), 0.0);
  gPx = 0.75 * D / uFocal;
  gSun = sunLight(); gMoon = uMoonCol * 14.0 * smoothstep(-0.02, 0.12, uMoonDir.z);
  vec3 amb = uZen * 0.75 + uHor * 0.55;
  gAmb = mix(vec3(dot(amb, vec3(0.3, 0.5, 0.2))), amb, 0.7) * 1.25 + vec3(0.0020, 0.0026, 0.0038);
  gFog = atmosphere(normalize(gH + vec3(0.0, 0.0, 0.022)));

  vec4 s = a > -0.1 ? scenery(x, a) : vec4(0.0);
  if (a > 0.0) { if (s.a <= 0.0) discard; outColor = s; return; }

  // The ground plane, seen from 2.4 m up.
  float r = 2.4 / max(tan(-a / D), 0.0035);
  vec2 p = vec2(sin(x / D), cos(x / D)) * r;                    // metres, in the land's own frame
  float foot = r * r / 2.4 / uFocal + r / uFocal;               // metres of ground per pixel
  vec2 lakeward = vec2(sin(2.1), cos(2.1));
  float shore = dot(p, lakeward) - 8.5 - 3.5 * n2(p * 0.16 + 3.0) - 0.8 * n2(p * 0.9);
  float bank = -0.42 - 0.16 * n2(vec2(x * 1.7, 4.0)) - 0.05 * n2(vec2(x * 12.0, 1.0));   // the far shore, degrees
  float water = dry > 0.5 ? 0.0 : smoothstep(-0.12, 0.12, shore) * (1.0 - smoothstep(bank - 0.02, bank + 0.02, a));

  vec3 col = vec3(0.0);
  if (water < 1.0) {
    float f1 = 1.0 - smoothstep(0.3, 2.0, foot * 0.35), f2 = 1.0 - smoothstep(0.3, 2.0, foot * 1.6), f3 = 1.0 - smoothstep(0.3, 2.0, foot * 7.0);
    float n = mix(0.5, n2(p * 0.35), f1) * 0.45 + mix(0.5, n2(p * 1.6), f2) * 0.3 + mix(0.5, n2(p * vec2(7.0, 7.0)), f3) * 0.25;
    float big = n2(p * 0.05 + 7.0);
    // tufts: blades run up the picture, so stretch the grain along the line of sight
    float blade = mix(0.5, n2(vec2(x * 26.0, r * 1.4)), 1.0 - smoothstep(18.0, 60.0, r));
    vec3 grass = mix(vec3(0.045, 0.060, 0.022), vec3(0.135, 0.125, 0.055), clamp(big * 0.6 + n * 0.7 - 0.15, 0.0, 1.0)) * (0.45 + 0.8 * blade);
    vec3 pebble = mix(vec3(0.06, 0.057, 0.052), vec3(0.19, 0.18, 0.165), n) * (0.6 + 0.6 * mix(0.5, n2(p * 18.0), f3));
    vec3 soil = mix(grass, pebble, dry > 0.5 ? 0.0 : smoothstep(-3.0, -0.6, shore) * step(a, bank));
    vec3 sand = mix(vec3(0.30, 0.19, 0.12), vec3(0.44, 0.31, 0.20), n);
    // sage: clumps standing up from the plain, so they are laid out by direction and distance in rows
    float ring = floor(log(max(r, 1.0)) * 7.0), slot = x * r * 0.022 + ring * 3.7, inRing = fract(log(max(r, 1.0)) * 7.0);
    float who = n2(vec2(floor(slot) * 5.0 + 0.5, ring * 7.0 + 0.5)), dx = (fract(slot) - 0.5) * 2.0;
    float bush = step(0.66, who) * (1.0 - smoothstep(0.55, 0.9, length(vec2(dx, (1.0 - inRing) * 1.9 - 0.2)) + 0.5 * (n2(vec2(slot * 14.0, inRing * 9.0)) - 0.4)));
    float close = 1.0 - smoothstep(22.0, 60.0, r);
    sand *= 0.72 + 0.5 * n2(vec2(x * 1.3, log(r) * 9.0)) * n2(p * 0.12);
    sand = mix(sand, vec3(0.135, 0.130, 0.080) * (0.55 + 0.9 * n2(vec2(slot * 22.0, inRing * 14.0))) * (1.25 - 0.5 * inRing), bush * close * 0.9);
    sand = mix(sand, vec3(0.17, 0.14, 0.09), 0.55 * (1.0 - close) * smoothstep(0.35, 0.8, n2(vec2(x * 3.1, log(r) * 11.0))));
    soil = mix(soil, sand, dry);
    soil = mix(soil, vec3(0.50, 0.55, 0.62) * (0.86 + 0.2 * n), snow);
    float ex = mix(0.0, (n2(p * 1.6 + vec2(0.3, 0.0)) - n2(p * 1.6)), f2), ey = mix(0.0, (n2(p * 1.6 + vec2(0.0, 0.3)) - n2(p * 1.6)), f2);
    vec3 nn = normalize(vec3(-ex, -ey, 1.0) * vec3(0.9, 0.9, 1.0));
    col = lit(soil, nn, 0.75 + 0.35 * n);
  }
  if (water > 0.0) {
    float calm = 1.0 - smoothstep(0.02, 0.6, foot);
    float t = uTime * 0.35;
    vec2 q = p * 0.9;
    float w1 = n2(q + t) - n2(q + vec2(0.35, 0.1) + t), w2 = n2(q * 2.7 - t * 1.6) - n2(q * 2.7 + vec2(0.35, 0.1) - t * 1.6);
    float breeze = 0.35 + 1.1 * smoothstep(0.4, 0.75, n2(p * 0.014 + uTime * 0.01));   // patches of ruffled water
    vec3 n = normalize(vec3((w1 + 0.6 * w2) * 0.030 * calm * breeze, (w1 - 0.7 * w2) * 0.030 * calm * breeze, 1.0));
    vec3 rd = reflect(d, n);
    rd.z = max(rd.z, 0.0006);
    rd = normalize(rd);
    float spread = 0.006 * breeze * (1.0 - 0.7 * calm) + 0.0012;   // waves too small to see blur it up and down
    vec3 ref = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      vec3 e = normalize(rd + vec3(0.0, 0.0, spread * (float(i) - 0.4)));
      ref += mirrored(vec3(e.xy, max(e.z, 0.0005)));
    }
    ref /= 3.0;
    float ra = asin(clamp(rd.z, -1.0, 1.0)) * D;
    if (ra < 13.0) {
      float px = gPx; gPx = px + spread * D * 0.7;
      vec4 up = scenery(atan(rd.x, rd.y) * D - uScene.z, ra);
      gPx = px;
      ref = mix(ref, up.a > 0.0 ? up.rgb / max(up.a, 0.001) : vec3(0.0), up.a);
    }
    float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(-d, n), 0.0, 1.0), 5.0);
    vec3 deep = (gAmb * 0.7 + gSun * 0.12 * max(uSunDir.z, 0.0) + uFlashCol * 0.02) * vec3(0.012, 0.030, 0.034);
    vec3 lake = mix(deep, ref, fres);
    // frozen and snowed over in winter
    float g1 = 1.0 - smoothstep(0.3, 2.0, foot * 0.9), g2 = 1.0 - smoothstep(0.3, 2.0, foot * 4.0);
    vec2 wind = mat2(0.8, 0.6, -0.6, 0.8) * p * vec2(0.35, 1.0);   // ridges the wind has cut
    float d1 = n2(wind * 0.5) - n2(wind * 0.5 + 0.2), d2 = (n2(wind * 1.7) - n2(wind * 1.7 + 0.2)) * g1, d3 = (n2(wind * 6.0) - n2(wind * 6.0 + 0.2)) * g2;
    vec3 ice = lit(vec3(0.44, 0.50, 0.58) * (0.80 + 0.22 * n2(p * 0.05) + 0.12 * g1 * n2(wind * 1.7)), normalize(vec3((0.5 * d1 + d2 + 0.8 * d3) * 0.45, (0.5 * d1 - d2 + 0.6 * d3) * 0.45, 1.0)), 1.0);
    col = mix(col, mix(lake, ice, snow), water);
  }
  col = mix(col, gFog, (1.0 - exp(-r / 2600.0)) * 0.75);
  // a thin bank of mist over the water
  float mist = uScene.w * exp(-abs(a + 0.15) / 0.5) * (0.35 + 0.65 * n2(vec2(x * 0.5 + uTime * 0.01, a * 2.0)));
  col = mix(col, gFog * 1.15 + uFlashCol * 0.03, clamp(mist, 0.0, 0.7));
  if (s.a > 0.0) col = mix(col, s.rgb / max(s.a, 0.001), s.a * smoothstep(-0.1, 0.0, a));
  outColor = vec4(col, 1.0);
}`;

  window.Land = { TN, far, mid, near, terr, mesa, flat, terrDry, trees, CELLS, ROWS, ground, GW, FRAGMENT };
})();
