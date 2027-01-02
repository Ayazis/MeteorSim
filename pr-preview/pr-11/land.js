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
// For the famous impacts: what stands close by and the blast that crosses the land. All in metres.
#if CLOSE_BY
uniform vec4 uNear;             // x, y, heading, kind: 0 nothing, 1 car, 2 cabin, 3 mud house, 4 mammoths, 5 sauropod
uniform vec4 uNearB;            // radius of dry ground under it, radius of the group, alarm lights, lamplight
uniform vec3 uPaint;
uniform vec4 uWood[6];          // trees: x, y, height, seed
uniform vec4 uWave;             // direction it comes from, metres still to go (below 0: past), strength
uniform vec2 uWaveB;            // 0..1 how far the forest has been flattened, highest altitude anything reaches (degrees)
#endif
uniform float uRipple;          // samples per reflection
const float D = 57.2957795, D57 = 57.2957795;
float gSunVis = 1.0, gFlashVis = 1.0;
float gEye = 2.4;               // height of the eye; below the ground for the view mirrored in the lake

vec3 gSun, gMoon, gAmb, gFog, gH, gSide;
float gPx;

vec3 lit(vec3 albedo, vec3 n, float open) {
  return albedo * (gAmb * (0.6 + 0.4 * n.z) * open
    + gSun * max(dot(n, uSunDir), 0.0) * open * gSunVis
    + gMoon * max(dot(n, uMoonDir), 0.0) * open
    + uFlashCol * (max(dot(n, uFlashDir), 0.0) * gFlashVis + 0.10 * open));
}
// Azimuth in the land's own frame, degrees. It wraps behind you as you face the lake, out of the way.
float landAzimuth(float az) { return mod(az * D - uScene.z + 60.0, 360.0) - 60.0; }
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

#if CLOSE_BY
float lean(float id, float metres);   // below: how a tree gives to the blast
#endif

// One tree: how much of the pixel it covers. dx in half widths, v its height 0..1.
// shade: x how open to the sky this bit is, y which way it faces (-1 left .. 1 right).
float tree(vec4 t, float dx, float v, float px, float id, out vec2 shade) {
  float k = fract(id * 0.7548), soft = px / t.z;
  shade = vec2(0.0);
  if (v > 1.03) return 0.0;
  if (t.w < 0.86) {
    // conifer: whorls of drooping branches, wide at their lower edge, ragged with twigs
    float closer = 1.0 - smoothstep(0.02, 0.07, soft);      // seen from near by: more, finer and less even branches
    float whorls = (9.0 + floor(k * 8.0)) * (1.0 + 1.1 * closer);
    float y = v * whorls + abs(dx) * (0.9 + k) * (1.0 + closer) + (0.5 + 1.1 * closer) * n2(vec2(dx * 3.0 + id * 9.1, v * whorls * (1.0 - 0.45 * closer)));
    float s = fract(y);
    float twig = n2(vec2(dx * 26.0 + id * 31.0, v * whorls * 7.0));
    float w = pow(max(1.0 - v, 0.0), 0.92) * (0.58 + 0.46 * (1.0 - s)) + 0.02;
    w *= 0.78 + 0.44 * twig - closer * (0.20 * n2(vec2(sign(dx) * 7.0 + id, v * 9.0)) + 0.30 * (n2(vec2(dx * 60.0 + id, v * whorls * 11.0)) - 0.4));
    w = max(w, 0.035 * step(v, 1.0));
    float cover = 1.0 - smoothstep(w - soft, w + soft, abs(dx));
    cover *= 1.0 - (0.55 + 0.4 * closer) * smoothstep(0.62, 0.9, s) * smoothstep(0.25, 1.0, abs(dx) / w) * (1.0 - smoothstep(0.0, 0.25, soft));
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
  if (a > max(max(g.x + 0.12, g.y + 0.16), dry > 0.5 ? 0.0 : g.z + 3.8)) return acc;   // above it all
  vec3 up = vec3(0.0, 0.0, 1.0);
  if (dry < 0.5 && a < g.z + 3.8) {
    for (int row = 2; row >= 0; row--) {
      if (a - g.z > (row == 2 ? 3.8 : row == 1 ? 2.35 : 1.8)) continue;   // no tree of this row is that tall
      float haze = row == 2 ? 0.05 : row == 1 ? 0.13 : 0.24;
      float cell = floor(fract(x / 360.0) * 1440.0);
      for (int j = -3; j <= 3; j++) {
        int c = int(mod(cell + float(j), 1440.0));
        vec4 t = texelFetch(uTreeTex, ivec2(c, row), 0);
        if (t.y <= 0.0) continue;
#if CLOSE_BY
        float who = fract(float(c) * 0.618 + float(row) * 0.37);
        t.y *= 1.0 - uWaveB.x * (0.55 + 0.4 * who) * smoothstep(who * 0.6, who * 0.6 + 0.4, uWaveB.x);
#endif
        float at = (float(c) + t.x) * 0.25;
        float off = mod(x - at + 540.0, 360.0) - 180.0;
#if CLOSE_BY
        if (uWave.w > 0.0) off += (a - g.z) * (lean(float(c), 400.0) * (0.35 * sin(uTime * 11.0 + who * 40.0) + 0.6 * dot(-uWave.xy, gSide.xy)) + uWaveB.x * (who - 0.5) * 2.2);
#endif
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


float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
vec4 over(vec4 front, vec4 back) { return front + back * (1.0 - front.a); }
#if CLOSE_BY
// ---- things close by, for scale: a car, a cabin, animals. Metres, x y on the ground, z up from it.
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}
float egg(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.0) / max(length(p / (r * r)), 1e-4); }
vec2 nearer(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

vec2 car(vec3 p) {   // 1 paint, 2 glass, 3 tyre, 4 trim, 5 lamp, 6 tail lamp
  vec3 q = p - vec3(0.0, 0.0, 0.66);
  q.y *= 1.0 + 0.07 * q.x * q.x * 0.2;
  float body = box(q, vec3(2.18, 0.86, 0.33), 0.17);
  vec3 c = p - vec3(-0.18, 0.0, 1.10);
  c.x *= 1.0 + 0.55 * (c.z + 0.25); c.y *= 1.0 + 0.22 * (c.z + 0.3);
  float top = box(c, vec3(1.32, 0.78, 0.34), 0.15) * 0.8;
  float d = melt(body, top, 0.12);
  vec2 w = vec2(abs(p.x + 0.02) - 1.34, p.z - 0.33);
  d = max(d, -(max(length(w) - 0.40, 0.62 - abs(p.y))));
  float glass = step(1.02, p.z) * step(p.z, 1.34) * step(top, body + 0.02);
  float post = max(step(abs(abs(p.x + 0.20) - 0.02), 0.045), step(1.30, abs(p.x + 0.2) + 0.55 * (p.z - 1.0)) * step(0.60, abs(p.y)));
  float m = glass > 0.5 && post < 0.5 ? 2.0 : 1.0;
  if (abs(p.x) > 2.05 && abs(p.z - 0.72) < 0.085 && abs(p.y) > 0.42) m = p.x > 0.0 ? 5.0 : 6.0;
  if (p.z < 0.42 && abs(p.x) > 1.9) m = 4.0;
  vec2 r = vec2(d, m);
  float tyre = max(length(w) - 0.325, abs(abs(p.y) - 0.76) - 0.11);
  r = nearer(r, vec2(tyre - 0.01, length(w) < 0.19 ? 4.0 : 3.0));
  // a power pole with its cross-arm and a street lamp
  vec3 k = p - vec3(-3.6, 4.2, 0.0);
  float pole = limb(k, vec3(0.0), vec3(0.0, 0.0, 8.4), 0.13, 0.09);
  pole = min(pole, box(k - vec3(0.0, 0.0, 7.8), vec3(0.06, 1.1, 0.07), 0.02));
  pole = min(pole, limb(k, vec3(0.0, 0.0, 6.5), vec3(0.0, -1.7, 7.1), 0.045, 0.04));
  pole = min(pole, box(k - vec3(0.0, -1.9, 7.08), vec3(0.13, 0.30, 0.06), 0.04));
  return nearer(r, vec2(pole, 7.0));
}
float fence(vec3 p, float n) {
  float i = clamp(floor(p.x / 2.4 + 0.5), -n, n);
  vec3 q = vec3(p.x - i * 2.4, p.y, p.z);
  q.x += 0.05 * sin(i * 7.0) * q.z;
  float d = limb(q, vec3(0.0), vec3(0.0, 0.0, 1.15 + 0.08 * sin(i * 5.3)), 0.06, 0.05);
  float along = abs(p.x) - n * 2.4;
  d = min(d, max(length(vec2(p.y - 0.05, p.z - 0.92)) - 0.04, along));
  return min(d, max(length(vec2(p.y - 0.05, p.z - 0.50)) - 0.04, along));
}
vec2 cabin(vec3 p, bool mud) {   // 8 wall, 9 roof, 10 window, 7 wood
  float d, m = 8.0;
  if (mud) {
    d = box(p - vec3(0.0, 0.0, 1.25), vec3(3.3, 2.1, 1.28), 0.14) - 0.03 * n3(p * 1.7);
    vec3 q = p - vec3(3.9, -0.4, 0.55);
    d = min(d, box(q, vec3(1.0, 1.5, 0.55), 0.12) - 0.05 * n3(p * 3.0));
  } else {
    d = box(p - vec3(0.0, 0.0, 1.35), vec3(3.4, 2.5, 1.36), 0.05) - 0.035 * abs(sin(p.z * 13.0));
    d = min(d, max(max(abs(p.x) - 3.36, p.z + 0.78 * abs(p.y) - 4.55), 2.2 - p.z));
  }
  bool win = (abs(abs(p.x) - 1.55) < 0.42 && abs(p.z - 1.55) < 0.40 && abs(p.y) > 1.9) || (abs(p.y) < 0.45 && abs(p.z - 1.55) < 0.40 && abs(p.x) > 3.1);
  if (win) m = 10.0;
  vec2 r = vec2(d, m);
  if (!mud) {
    float slope = (p.z + 0.78 * abs(p.y) - 4.72) * 0.79;
    r = nearer(r, vec2(max(max(abs(slope) - 0.10, abs(p.x) - 3.9), abs(p.y) - 3.1), 9.0));
    r = nearer(r, vec2(box(p - vec3(1.7, 0.9, 4.5), vec3(0.34, 0.34, 0.95), 0.03), 8.0));
  }
  return nearer(r, vec2(fence(p - vec3(-7.0, -3.6, 0.0), 4.0), 7.0));
}
float mammoth(vec3 p) {
  vec3 s = vec3(p.x, abs(p.y), p.z);
  float sway = 0.12 * sin(uTime * 0.7 + p.x * 0.3);
  float d = egg(p - vec3(-0.35, 0.0, 2.05), vec3(1.75, 0.98, 1.10));
  d = melt(d, length(p - vec3(0.85, 0.0, 2.75)) - 0.72, 0.9);
  d = melt(d, length(p - vec3(1.95, 0.0, 2.75)) - 0.58, 0.5);
  d = melt(d, length(p - vec3(1.95, 0.0, 3.25)) - 0.36, 0.5);
  d = melt(d, limb(p, vec3(2.35, 0.0, 2.55), vec3(2.85, sway, 1.45), 0.30, 0.19), 0.3);
  d = melt(d, limb(p, vec3(2.85, sway, 1.45), vec3(2.70, sway * 2.0, 0.55), 0.19, 0.10), 0.15);
  d = melt(d, limb(s, vec3(0.95, 0.52, 1.7), vec3(0.98, 0.52, 0.16), 0.42, 0.29), 0.4);
  d = melt(d, limb(s, vec3(-1.45, 0.52, 1.6), vec3(-1.50, 0.52, 0.16), 0.46, 0.29), 0.4);
  d = melt(d, limb(p, vec3(-2.0, 0.0, 2.1), vec3(-2.25, 0.0, 1.1), 0.10, 0.05), 0.2);
  d = melt(d, egg(s - vec3(1.75, 0.60, 2.75), vec3(0.30, 0.10, 0.38)), 0.1);
  return d - 0.10 * (n3(vec3(p.xy * 5.0, p.z * 1.6)) - 0.3);      // shaggy
}
float tusks(vec3 p) {
  vec3 s = vec3(p.x, abs(p.y), p.z);
  float d = limb(s, vec3(2.35, 0.30, 2.25), vec3(3.05, 0.55, 1.45), 0.11, 0.095);
  d = min(d, limb(s, vec3(3.05, 0.55, 1.45), vec3(3.75, 0.48, 1.50), 0.095, 0.075));
  return min(d, limb(s, vec3(3.75, 0.48, 1.50), vec3(4.10, 0.22, 2.10), 0.075, 0.035));
}
float sauropod(vec3 p) {
  float t = uTime * 0.35, nod = sin(t) * 0.5, side = sin(t * 0.7) * 0.8;
  vec3 s = vec3(p.x, abs(p.y), p.z);
  float d = egg(p - vec3(-0.1, 0.0, 3.9), vec3(3.3, 1.45, 1.65));
  d = melt(d, limb(p, vec3(2.4, 0.0, 4.5), vec3(5.6, side * 0.3, 7.2), 1.05, 0.58), 1.4);
  d = melt(d, limb(p, vec3(5.6, side * 0.3, 7.2), vec3(8.3, side * 0.8, 10.2 + nod), 0.58, 0.36), 0.5);
  d = melt(d, limb(p, vec3(8.2, side * 0.8, 10.3 + nod), vec3(9.3, side, 10.0 + nod), 0.38, 0.22), 0.3);
  d = melt(d, limb(p, vec3(-2.6, 0.0, 4.1), vec3(-7.0, side * -0.4, 3.0), 1.05, 0.44), 1.4);
  d = melt(d, limb(p, vec3(-7.0, side * -0.4, 3.0), vec3(-13.0, side * -1.6, 2.3), 0.44, 0.05), 0.4);
  d = melt(d, limb(s, vec3(1.9, 0.92, 3.3), vec3(2.0, 0.92, 0.3), 0.66, 0.44), 0.6);
  d = melt(d, limb(s, vec3(-1.9, 0.98, 3.3), vec3(-1.9, 0.98, 0.3), 0.76, 0.48), 0.6);
  return d - 0.03 * n3(p * 4.0);
}
vec2 thing(vec3 w) {
  float c = cos(uNear.z), s = sin(uNear.z);
  vec3 p = vec3(w.xy - uNear.xy, w.z); p.xy = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  float k = uNear.w;
  if (k < 1.5) return car(p);
  if (k < 2.5) return cabin(p, false);
  if (k < 3.5) return cabin(p, true);
  if (k < 4.5) {   // a cow and her calf
    vec3 q = (p - vec3(-5.2, -1.2, 0.0)) / 0.58;
    float calf = mammoth(q) * 0.58;
    vec2 r = vec2(min(mammoth(p), calf), 11.0);
    return nearer(r, vec2(tusks(p), 12.0));
  }
  return vec2(sauropod(p), 13.0);
}
float groupSize() { return uNearB.y; }   // radius of a ball round the whole group, resting on the ground
bool intoBall(vec3 o, vec3 d, out vec2 t) {
  vec3 c = o - vec3(uNear.xy, groupSize() * 0.42);
  float b = dot(c, d), h = b * b - dot(c, c) + groupSize() * groupSize();
  if (h <= 0.0) return false;
  h = sqrt(h); t = vec2(max(-b - h, 0.0), -b + h);
  return t.y > 0.0;
}
// How a tree gives to the blast: a lean in metres per metre of height.
float lean(float id, float metres) {
  float since = (metres - uWave.z) / 150.0;
  if (uWave.w <= 0.0 || since < 0.0) return 0.0;
  float push = uWave.w * exp(-since * 0.55) * (0.75 + 0.25 * sin(since * 7.0 + id));
  return push * 0.75 * smoothstep(0.0, 0.18, since);
}
// How much direct light from L reaches point p past the things and trees close by.
float lightAt(vec3 p, vec3 L, float foot) {
  float vis = 1.0; vec2 t;
  if (L.z < 0.012) return 1.0;
  if (uNear.w > 0.5 && intoBall(p, L, t)) {
    float x = t.x + 0.05;
    for (int i = 0; i < 34; i++) {
      float d = thing(p + L * x).x;
      vis = min(vis, 0.5 + 0.5 * d / (0.016 * x + 0.7 * foot + 0.03));
      x += clamp(d, 0.06, 4.0);
      if (vis < 0.02 || x > t.y) break;
    }
    vis = clamp(vis, 0.0, 1.0); vis *= vis * (3.0 - 2.0 * vis);
  }
  float flat2 = dot(L.xy, L.xy);
  for (int i = 0; i < 6; i++) {
    vec4 w = uWood[i];
    if (w.z <= 0.0) continue;
    vec2 to = w.xy - p.xy;
    float s = dot(to, L.xy) / flat2;
    if (s <= 0.0) continue;
    float z = p.z + L.z * s, wide = w.z * mix(0.34, 0.17, step(fract(w.w), 0.86));
    if (z > w.z) continue;
    float dx = (L.x * to.y - L.y * to.x) / sqrt(flat2);
    vec2 sh;
    vis *= 1.0 - 0.94 * tree(vec4(0.0, w.z, wide, fract(w.w)), dx / wide, z / w.z, 0.010 * s + foot * 0.6, w.w * 31.0, sh);
  }
  return vis;
}

// The things and trees close by: colour and cover; far: how many metres away.
vec4 closeBy(vec3 d, float a, out float away) {
  vec4 acc = vec4(0.0); away = 1e5;
  vec3 eye = vec3(0.0, 0.0, gEye), up = vec3(0.0, 0.0, 1.0);
  float snow = uScene.x, flat1 = max(length(d.xy), 1e-4);
  vec2 t;
  if (uNear.w > 0.5 && intoBall(eye, d, t)) {
    if (gEye < 0.0) t.x = max(t.x, -gEye / max(d.z, 1e-4));
    float x = t.x + 0.02, best = 1e3, hit = -1.0, px = 1.0 / uFocal;
    vec2 m = vec2(0.0);
    for (int i = 0; i < 64; i++) {
      m = thing(eye + d * x);
      best = min(best, m.x / (x * px));
      if (m.x < 0.25 * x * px) { hit = x; break; }
      x += m.x * 0.9;
      if (x > t.y) break;
    }
    if (hit > 0.0) {
      vec3 p = eye + d * hit;
      vec2 e = vec2(max(0.012, hit * px * 0.7), 0.0);
      vec3 n = normalize(vec3(thing(p + e.xyy).x - thing(p - e.xyy).x, thing(p + e.yxy).x - thing(p - e.yxy).x, thing(p + e.yyx).x - thing(p - e.yyx).x));
      float id = m.y, grain = n3(p * vec3(5.0, 5.0, 14.0)), shine = 0.0;
      vec3 c = vec3(0.30), lamp = vec3(0.0);
      if (id < 1.5) { c = uPaint; shine = 0.55; }
      else if (id < 2.5) { c = vec3(0.012, 0.015, 0.018); shine = 1.0; }
      else if (id < 3.5) c = vec3(0.022);
      else if (id < 4.5) { c = vec3(0.10); shine = 0.2; }
      else if (id < 5.5) { c = vec3(0.45); shine = 0.6; lamp = vec3(1.0, 0.42, 0.05) * 5.0 * uNearB.z; }
      else if (id < 6.5) { c = vec3(0.25, 0.015, 0.01); shine = 0.4; lamp = vec3(1.0, 0.16, 0.02) * 4.0 * uNearB.z; }
      else if (id < 7.5) c = vec3(0.17, 0.13, 0.10) * (0.6 + 0.7 * grain);
      else if (id < 8.5) c = uPaint * (0.55 + 0.75 * grain);
      else if (id < 9.5) c = vec3(0.13, 0.10, 0.08) * (0.6 + 0.7 * grain);
      else if (id < 10.5) { c = vec3(0.02); shine = 0.8; lamp = vec3(1.0, 0.55, 0.20) * 0.9 * uNearB.w; }
      else if (id < 11.5) c = vec3(0.105, 0.060, 0.036) * (0.45 + 1.0 * grain);
      else if (id < 12.5) c = vec3(0.62, 0.55, 0.42);
      else c = mix(vec3(0.17, 0.15, 0.12), vec3(0.30, 0.25, 0.18), smoothstep(0.2, -0.6, n.z)) * (0.7 + 0.5 * n3(p * 2.2));
      float top = snow * smoothstep(0.45, 0.8, n.z + 0.15 * (grain - 0.5));
      c = mix(c, vec3(0.50, 0.55, 0.62), top); shine *= 1.0 - top;
      float open = clamp(0.35 + 0.65 * thing(p + n * 0.5).x / 0.5, 0.3, 1.0) * (0.7 + 0.3 * clamp(p.z, 0.0, 1.0));
      vec3 o = p + n * (0.04 + e.x);
      gSunVis = dot(n, uSunDir) > 0.0 && uSunDir.z > -0.02 ? lightAt(o, uSunDir, 0.01) : 1.0;
      gFlashVis = dot(n, uFlashDir) > 0.0 && dot(uFlashCol, vec3(1.0)) > 0.01 ? lightAt(o, uFlashDir, 0.01) : 1.0;
      vec3 col = lit(c, n, open);
      if (shine > 0.0) {
        vec3 r = reflect(d, n); float f = 0.04 + 0.96 * pow(1.0 - max(dot(-d, n), 0.0), 5.0);
        vec3 env = r.z > 0.0 ? atmosphere(r) : gAmb * 0.15;
        float spark = pow(max(dot(r, uFlashDir), 0.0), 500.0) * gFlashVis;
        col += shine * (f * env + uFlashCol * spark * 1.5 + gSun * pow(max(dot(r, uSunDir), 0.0), 600.0) * gSunVis * 6.0);
      }
      gSunVis = gFlashVis = 1.0;
      away = hit * flat1;
      acc = vec4(col + lamp, 1.0);
    } else if (best < 1.0) {   // grazing: part of the pixel, so edges stay smooth
      acc = vec4(gAmb * 0.05, 1.0) * (1.0 - best) * 0.8;
      away = length(uNear.xy);
    }
  }
  for (int i = 0; i < 6; i++) {
    vec4 w = uWood[i];
    if (w.z <= 0.0) continue;
    float D0 = length(w.xy), ahead = dot(w.xy, gH.xy);
    if (ahead <= 0.0) continue;
    float z = gEye + D0 * d.z / flat1, wide = w.z * mix(0.34, 0.17, step(fract(w.w), 0.86));
    if (z < 0.0 || z > w.z * 1.03) continue;
    float id = w.w * 31.0, bend = lean(id, D0) * z * z / w.z;
    float dx = -(gH.x * w.y - gH.y * w.x) - bend * dot(-uWave.xy, gSide.xy) - bend * 0.25 * sin(uTime * 13.0 + id);
    vec2 sh;
    float cover = tree(vec4(0.0, w.z, wide, fract(w.w)), dx / wide, z / w.z * (1.0 + 0.3 * lean(id, D0)), gPx / D57 * D0, id, sh);
    if (cover <= 0.003) continue;
    vec3 n = normalize(-gH * 0.6 + gSide * sh.y * 0.9 + up * (0.15 + 0.5 * sh.x));
    float fine = n2(vec2(dx * 9.0 + id, z * 11.0)) * 0.6 + n2(vec2(dx * 31.0, z * 27.0)) * 0.4;
    vec3 leaf = mix(vec3(0.022, 0.040, 0.020), vec3(0.058, 0.076, 0.034), fine);
    leaf = mix(leaf, vec3(0.48, 0.53, 0.60), snow * smoothstep(0.45, 0.85, sh.x + 0.5 * (fine - 0.5)) * 0.8 * (1.0 - smoothstep(0.0, 0.3, lean(id, D0))));
    vec4 c = vec4(lit(leaf, n, 0.25 + 0.95 * sh.x), 1.0) * cover;
    if (D0 < away) { acc = over(c, acc); if (cover > 0.5) away = D0; } else acc = over(acc, c);
  }
  return acc;
}
#endif

// The sky mirrored in the lake: the picture itself where the lens shows it, the computed sky elsewhere.
vec3 mirrored(vec3 d) {
  vec2 uv = toScreen(d);
  vec2 m = min(uv, 1.0 - uv);
  float w = smoothstep(0.0, 0.06, min(m.x, m.y));
  vec3 shown = w > 0.0 ? min(textureLod(uMirror, uv, 0.0).rgb, vec3(24.0)) : vec3(0.0);
  return w < 1.0 ? mix(atmosphere(d), shown, w) : shown;
}

void main() {
  float outside;
  vec3 d = sightLine((gl_FragCoord.xy - 0.5 * uRes) / uFocal, outside);
  float a = asin(clamp(d.z, -1.0, 1.0)) * D;
#if CLOSE_BY
  if (a > max(14.0, uWaveB.y)) discard;
#else
  if (a > 9.5) discard;
#endif
  float az = atan(d.x, d.y), x = landAzimuth(az);
  float snow = uScene.x, dry = uScene.y;
  gH = vec3(sin(az), cos(az), 0.0); gSide = vec3(cos(az), -sin(az), 0.0);
  gPx = 0.75 * D / uFocal;
  gSun = sunLight(); gMoon = uMoonCol * 14.0 * smoothstep(-0.02, 0.12, uMoonDir.z);
  vec3 amb = uZen * 0.75 + uHor * 0.55;
  gAmb = mix(vec3(dot(amb, vec3(0.3, 0.5, 0.2))), amb, 0.7) * 1.25 + vec3(0.0020, 0.0026, 0.0038);
  gFog = atmosphere(normalize(gH + vec3(0.0, 0.0, 0.022)));

#if CLOSE_BY
  // The blast front: a wall of dust, snow or spray racing in, seen from the side it comes from.
  vec4 wall = vec4(0.0); float wallAt = 1e5;
  float facing = dot(gH.xy, uWave.xy);
  if (uWave.w > 0.0 && uWave.z > 1.5 && facing > 0.06) {
    wallAt = uWave.z / facing;
    float roll = uTime * 3.0;
    float across = wallAt * tan(acos(clamp(facing, 0.0, 1.0))) * sign(dot(gSide.xy, uWave.xy));
    float z = 2.4 + wallAt * tan(a / D);
    float lumps = n2(vec2(across * 0.045, 3.0)) * 0.6 + n2(vec2(across * 0.16, roll * 0.5)) * 0.4;
    float tall = uWave.w * (5.0 + 17.0 * lumps) * smoothstep(620.0, 380.0, uWave.z);
    vec2 q = vec2(across * 0.11, z * 0.14 - roll);
    float billow = abs(2.0 * n2(q) - 1.0) * 0.5 + abs(2.0 * n2(q * 2.3 + 4.0) - 1.0) * 0.3 + abs(2.0 * n2(q * 5.1) - 1.0) * 0.2;
    float thickness = clamp((1.0 - z / max(tall, 0.01)) * 2.2 + (billow - 0.45) * 2.2, 0.0, 1.0) * smoothstep(-0.3, 0.6, z);
    vec3 dust = mix(mix(vec3(0.15, 0.14, 0.12), vec3(0.40, 0.29, 0.20), dry), vec3(0.50, 0.55, 0.62), snow);
    wall = vec4(mix(lit(dust, normalize(vec3(-uWave.xy * 0.5, 0.8)), 0.5 + 0.7 * billow), gFog, (1.0 - exp(-wallAt / 900.0))), 1.0) * thickness * min(1.0, uWave.w * 1.4);
  }
  // ... and once it has hit: everything streams past for a few seconds.
  vec4 veil = vec4(0.0);
  if (uWave.w > 0.0 && uWave.z < 12.0) {
    float since = max(-uWave.z / 150.0, 0.0);
    float off = atan(dot(gSide.xy, uWave.xy), facing) * D;       // degrees from where it came
    vec2 run = vec2(off * 0.16 + dot(-uWave.xy, gSide.xy) * uTime * 5.0, a * 0.16 + since * 0.8);
    float gust = n2(run) * 0.5 + n2(run * vec2(2.1, 3.0) + 7.0) * 0.3 + n2(run * vec2(4.0, 9.0) + 3.0) * 0.2;
    vec3 dust = mix(mix(vec3(0.15, 0.14, 0.12), vec3(0.40, 0.29, 0.20), dry), vec3(0.50, 0.55, 0.62), snow);
    float k = uWave.w * smoothstep(12.0, -12.0, uWave.z) * exp(-since / 1.9) * (0.35 + 0.95 * gust) * (1.0 - smoothstep(25.0, 75.0, a));
    k = clamp(k * 1.25, 0.0, 0.95);
    veil = vec4(dust * (gAmb * 1.3 + gSun * 0.45 + uFlashCol * 0.2), 1.0) * k;
  }
  float away;
  vec4 close = closeBy(d, a, away);
#endif

  vec4 s = a > -0.1 && a < 14.0 ? scenery(x, a) : vec4(0.0);
  if (a > 0.0) {
#if CLOSE_BY
    vec4 o = over(wall, s);
    o = away < wallAt ? over(close, o) : over(wall, over(close, s));
    o = over(veil, o);
#else
    vec4 o = s;
#endif
    if (o.a <= 0.0) discard;
    outColor = o; return;
  }

  // The ground plane, seen from 2.4 m up.
  float r = 2.4 / max(tan(-a / D), 0.0035);
  vec2 p = vec2(sin(x / D), cos(x / D)) * r;                    // metres, in the land's own frame
  float foot = r * r / 2.4 / uFocal + r / uFocal;               // metres of ground per pixel
  vec2 lakeward = vec2(sin(2.1), cos(2.1));
  float shore = dot(p, lakeward) - 8.5 - 3.5 * n2(p * 0.16 + 3.0) - 0.8 * n2(p * 0.9);
  vec3 ground = vec3(gH.xy * r, 0.0);                           // the same point, turned to the compass
  float under = 1.0;
#if CLOSE_BY
  float spit = 1e4;                                             // what stands close by stands on a spit of land
  if (uNear.w > 0.5) spit = length(ground.xy - uNear.xy) - uNearB.x - 4.0 * n2(p * 0.13);
  for (int i = 0; i < 6; i++) if (uWood[i].z > 0.0) spit = melt(spit, length(ground.xy - uWood[i].xy) - 7.5 - 4.0 * n2(p * 0.17 + 5.0), 26.0);
  shore = melt(shore, spit, 9.0);
  if (r < 260.0) {
    if (uSunDir.z > 0.0) gSunVis = lightAt(ground, uSunDir, foot);
    if (dot(uFlashCol, vec3(1.0)) > 0.02) gFlashVis = lightAt(ground, uFlashDir, foot);
  }
  under = uNear.w > 0.5 && length(ground.xy - uNear.xy) < groupSize() ? clamp(0.25 + 0.75 * thing(ground + vec3(0.0, 0.0, 0.25)).x / 0.9, 0.3, 1.0) : 1.0;
#endif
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
    col = lit(soil, nn, (0.75 + 0.35 * n) * under);
  }
  if (water > 0.0) {
    float calm = 1.0 - smoothstep(0.02, 0.6, foot);
    float t = uTime * 0.35;
    vec2 q = p * 0.9;
    float w1 = n2(q + t) - n2(q + vec2(0.35, 0.1) + t), w2 = n2(q * 2.7 - t * 1.6) - n2(q * 2.7 + vec2(0.35, 0.1) - t * 1.6);
#if CLOSE_BY
    float blown = uWave.w * smoothstep(0.0, 30.0, dot(ground.xy, uWave.xy) - uWave.z) * exp(min(uWave.z, 0.0) / 150.0 / 2.5);
#else
    const float blown = 0.0;
#endif
    float breeze = 2.5 * blown + 0.35 + 1.1 * smoothstep(0.4, 0.75, n2(p * 0.014 + uTime * 0.01));   // patches of ruffled water
    vec3 n = normalize(vec3((w1 + 0.6 * w2) * 0.030 * calm * breeze, (w1 - 0.7 * w2) * 0.030 * calm * breeze, 1.0));
    vec3 rd = reflect(d, n);
    rd.z = max(rd.z, 0.0006);
    rd = normalize(rd);
    float spread = 0.006 * breeze * (1.0 - 0.7 * calm) + 0.0012;   // waves too small to see blur it up and down
    vec3 ref = vec3(0.0);
    int waves = int(uRipple);
    for (int i = 0; i < waves; i++) {
      vec3 e = normalize(rd + vec3(0.0, 0.0, spread * ((float(i) + 0.5) / uRipple * 3.0 - 0.9)));
      ref += mirrored(vec3(e.xy, max(e.z, 0.0005)));
    }
    ref /= uRipple;
    float ra = asin(clamp(rd.z, -1.0, 1.0)) * D;
    if (ra < 13.0) {
      float px = gPx; gPx = px + spread * D * 0.7;
      vec4 up = scenery(landAzimuth(atan(rd.x, rd.y)), ra);
      gPx = px;
      ref = mix(ref, up.a > 0.0 ? up.rgb / max(up.a, 0.001) : vec3(0.0), up.a);
    }
#if CLOSE_BY
    if (snow < 0.5 && (uWood[0].z > 0.0 || uNear.w > 0.5)) {
      float far2, sv = gSunVis, fv = gFlashVis; gEye = -2.4;
      vec4 mine = closeBy(rd, ra, far2);
      gEye = 2.4; gSunVis = sv; gFlashVis = fv;
      if (far2 > r) ref = mine.rgb + ref * (1.0 - mine.a);
    }
#endif
    float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(-d, n), 0.0, 1.0), 5.0);
    vec3 deep = (gAmb * 0.7 + gSun * 0.12 * max(uSunDir.z, 0.0) + uFlashCol * 0.02) * vec3(0.012, 0.030, 0.034);
    vec3 lake = mix(deep, ref, fres);
#if CLOSE_BY
    float foam = blown * smoothstep(0.52, 0.78, n2(p * vec2(0.5, 0.5) + uTime) * 0.6 + n2(p * 1.9 - uTime * 2.0) * 0.4);
    lake = mix(lake, lit(vec3(0.55), vec3(0.0, 0.0, 1.0), 1.0), foam * 0.7);
#endif
    // frozen and snowed over in winter
    float g1 = 1.0 - smoothstep(0.3, 2.0, foot * 0.9), g2 = 1.0 - smoothstep(0.3, 2.0, foot * 4.0);
    vec2 wind = mat2(0.8, 0.6, -0.6, 0.8) * p * vec2(0.35, 1.0);   // ridges the wind has cut
    float d1 = n2(wind * 0.5) - n2(wind * 0.5 + 0.2), d2 = (n2(wind * 1.7) - n2(wind * 1.7 + 0.2)) * g1, d3 = (n2(wind * 6.0) - n2(wind * 6.0 + 0.2)) * g2;
    vec3 ice = lit(vec3(0.44, 0.50, 0.58) * (0.80 + 0.22 * n2(p * 0.05) + 0.12 * g1 * n2(wind * 1.7)), normalize(vec3((0.5 * d1 + d2 + 0.8 * d3) * 0.45, (0.5 * d1 - d2 + 0.6 * d3) * 0.45, 1.0)), under);
    col = mix(col, mix(lake, ice, snow), water);
  }
  col = mix(col, gFog, (1.0 - exp(-r / 2600.0)) * 0.75);
  // a thin bank of mist over the water
  float mist = uScene.w * exp(-abs(a + 0.15) / 0.5) * (0.35 + 0.65 * n2(vec2(x * 0.5 + uTime * 0.01, a * 2.0)));
  col = mix(col, gFog * 1.15 + uFlashCol * 0.03, clamp(mist, 0.0, 0.7));
  gSunVis = gFlashVis = 1.0;
  if (s.a > 0.0) col = mix(col, s.rgb / max(s.a, 0.001), s.a * smoothstep(-0.1, 0.0, a));
  vec4 o = vec4(col, 1.0);
#if CLOSE_BY
  if (r > wallAt) o = over(wall, o);
  o = over(close, o);
  if (away > wallAt) o = over(wall, o);
  o = over(veil, o);
#endif
  outColor = o;
}`;

  window.Land = { TN, far, mid, near, terr, mesa, flat, terrDry, trees, CELLS, ROWS, ground, GW, FRAGMENT };
})();
