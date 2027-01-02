/* Impacts as real volumes in 3D, seen from where you stand: x east, y north, z up, kilometres.
 *
 * Three steps, all lit by the same Sun, sky and fireball as the landscape:
 *   trail  - the smoke a bolide leaves: a tube of turbulent cloud along its path, marched in steps;
 *   cloud  - a fireball turning into a rolling dust or mushroom cloud, marched the same way;
 *   front  - at full sharpness: the burning head, its fragments, and ejecta falling back from space.
 * Trail and cloud are drawn at reduced size and laid over the sky picture. impacts.js supplies `state`.
 */
function createImpactPass(renderer, sky, SKY_LIB) {
  const VS = `
in vec3 position;
void main() { gl_Position = vec4(position, 1.0); }`;

  const COMMON = `
float fbm(vec3 p) {
  float v = n3(p) * 0.52; p = p.yzx * 2.03 + 1.7;
  v += n3(p) * 0.27; p = p.yzx * 2.11 + 4.1;
  v += n3(p) * 0.14; p = p.zxy * 2.07 + 2.3;
  return v + n3(p) * 0.07;
}
// Heaps of rounded lumps with sharp creases between them, like boiling smoke.
float heaps(vec3 p) {
  float v = abs(2.0 * n3(p) - 1.0) * 0.50; p = p.yzx * 2.07 + 1.3;
  v += abs(2.0 * n3(p) - 1.0) * 0.27; p = p.zxy * 2.13 + 3.1;
  v += abs(2.0 * n3(p) - 1.0) * 0.15; p = p.yzx * 2.09 + 5.7;
  v += abs(2.0 * n3(p) - 1.0) * 0.08; p = p.zxy * 2.11 + 1.1;
  return v + abs(2.0 * n3(p) - 1.0) * 0.05;
}
// The colour of something glowing, t = 0 (dark red) .. 1 (white hot), as light.
vec3 glowing(float t) {
  t = max(t, 0.0);
  return vec3(1.0, 0.92 * smoothstep(0.02, 1.05, t), 0.80 * smoothstep(0.35, 1.45, t)) * t * t;
}
// Sunlight at height h (km): up there the air has not yet reddened it, and it lasts after sunset below.
vec3 sunAt(float h, float hs) {
  float shadow = 6371.0 * hs * hs * 0.5 * step(hs, 0.0);        // km: top of the Earth's shadow here
  float up = 1.0 - exp(-max(h, 0.0) / 9.0);
  vec3 high = mix(vec3(1.0, 0.62, 0.34), vec3(1.0, 0.95, 0.88), smoothstep(-0.02, 0.16, hs + 0.05 * up)) * 2.1;
  return mix(sunLight(), high, up) * mix(1.0, smoothstep(shadow * 0.7, shadow * 1.3 + 4.0, h), step(hs, 0.0));
}
float jitter() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
// Dust and haze between here and there take the contrast out of what is far away.
vec3 throughAir(vec3 c, float a, vec3 d, float km) {
  float k = (1.0 - exp(-km / 230.0)) * exp(-max(d.z, 0.0) * 3.0);
  return mix(c, atmosphere(normalize(vec3(d.xy, max(d.z, 0.02)))) * a, k * 0.75);
}
`;

  const TRAIL = `
uniform vec3 uA, uB;            // where the path starts and ends
uniform float uGo;              // how far the head is along it, 0..1
uniform float uAge, uSpan;      // seconds since the start, seconds the whole path takes
uniform float uSag;             // km the middle of the path dips below the straight line
uniform float uStart;           // where along the path it starts to smoke
uniform vec2 uPeak;             // where it burns hardest, and over how much of the path
uniform vec4 uTrail;            // width (km), two rolls 0/1, thickness, seconds it stays hot
uniform vec3 uSmoke;            // its colour in white light
uniform vec3 uHeadPos, uHeadLight;
uniform float uSteps;

float burnt(float s) {
  float x = (s - uPeak.x) / uPeak.y;
  return smoothstep(uStart, uStart + 0.22, s) * (0.16 + 0.35 * s) * (1.0 - smoothstep(uPeak.x, 1.0, s) * 0.85)
    + exp(-x * x * (x > 0.0 ? 5.0 : 1.0)) + 0.45 * exp(-pow((s - uPeak.x + uPeak.y * 1.5) / (uPeak.y * 0.4), 2.0));
}
float radius(float age, float b) { return uTrail.x * (0.20 + 0.42 * pow(max(age, 0.0), 0.62)) * (0.45 + 0.75 * sqrt(b)); }

void main() {
  outColor = vec4(0.0);
  float outside;
  vec3 d = sightLine((gl_FragCoord.xy - 0.5 * uRes) / uFocal, outside);
  vec3 ax = uB - uA; float L = length(ax); ax /= L;
  float b = dot(d, ax), den = max(1.0 - b * b, 1e-4);
  vec3 w0 = -uA;
  float s = clamp((dot(ax, w0) - b * dot(d, w0)) / den / L, 0.0, uGo);
  for (int i = 0; i < 2; i++) {   // the sag bends the line a little: look again from the bent place
    w0 = -(uA - vec3(0.0, 0.0, uSag * 4.0 * s * (1.0 - s)));
    s = clamp((dot(ax, w0) - b * dot(d, w0)) / den / L, 0.0, uGo);
  }
  vec3 q0 = -w0 + ax * s * L;
  float tr = dot(q0, d);
  if (tr <= 0.0) return;
  float rad = radius(uAge - s * uSpan, burnt(s)), reach = rad * 2.7;
  float gap = length(q0 - d * tr);
  if (gap > reach) return;
  float halfway = sqrt(reach * reach - gap * gap) / max(sqrt(den), 0.14);
  int N = int(26.0 * uSteps);
  float dt = 2.0 * halfway / float(N), t = tr - halfway + dt * jitter();
  vec3 e1 = normalize(cross(ax, vec3(0.0, 0.0, 1.0))), e2 = cross(e1, ax);
  float hs = asin(clamp(uSunDir.z, -1.0, 1.0));
  vec3 moon = uMoonCol * 14.0, amb = (uZen * 0.7 + uHor * 0.6) * 1.05 + vec3(0.0004);
  float cs = dot(d, uSunDir), phase = 0.62 + 0.30 * cs * cs + 1.3 * pow(max(cs, 0.0), 14.0);
  vec2 sunX = vec2(dot(uSunDir, e1), dot(uSunDir, e2));
  float T = 1.0; vec3 C = vec3(0.0);
  for (int i = 0; i < N; i++, t += dt) {
    vec3 p = d * t + vec3(0.0, 0.0, 0.0);
    float along = dot(p - uA, ax), sp = along / L, age = uAge - sp * uSpan;
    if (sp < 0.0 || sp > uGo || age < 0.0 || t < 0.0) continue;
    float br = burnt(sp), R = radius(age, br);
    vec3 c = uA + ax * along - vec3(0.0, 0.0, uSag * 4.0 * sp * (1.0 - sp));
    // winds at different heights push it about: slow kinks along the trail
    float km = along / uTrail.x;
    vec2 kink = (vec2(n2(vec2(km * 0.09, 3.0)), n2(vec2(km * 0.09, 8.0))) - 0.5) * 1.5 + (vec2(n2(vec2(km * 0.31, 5.0)), n2(vec2(km * 0.31, 1.0))) - 0.5) * 0.9;
    vec2 u = vec2(dot(p - c, e1), dot(p - c, e2)) / R - kink * min(1.0, age * 0.10);
    // hot smoke rises in the middle and sinks outside: the trail splits into two rolls
    float split = uTrail.y * smoothstep(0.4, 4.0, age) * 0.80;
    vec2 v = vec2(abs(u.x) - split, u.y);
    float slim = mix(1.0, 0.66, uTrail.y * smoothstep(0.4, 4.0, age));
    float r = length(v) / slim;
    if (r > 1.75) continue;
    float roll = age * 0.22 * (u.x > 0.0 ? 1.0 : -1.0), cr = cos(roll), sr = sin(roll);
    vec3 np = vec3(mat2(cr, sr, -sr, cr) * v * 1.35 + (u.x > 0.0 ? 7.0 : 0.0), km * 0.62);
    float f = heaps(np * 1.15);
    float dens = clamp((1.02 - r + (f - 0.36) * 1.5) * 1.7, 0.0, 1.0);
    if (dens <= 0.001) continue;
    dens *= min(1.6, br) * uTrail.z * smoothstep(0.0, 0.25, age) * (0.35 + 0.65 / (1.0 + age * 0.045));
    float sr2 = length(v + sunX * 0.55) / slim;
    float shade = exp(-max(0.0, 1.15 - sr2 + (f - 0.36) * 0.9) * 2.1 * min(1.5, br) * uTrail.z);
    vec3 toHead = uHeadPos - p; float dh = dot(toHead, toHead);
    vec3 light = (sunAt(p.z, hs) + moon) * shade * phase * (0.55 + 0.6 * f) + amb * (0.62 + 0.28 * v.y) + uHeadLight / (1.0 + dh / (R * R * 14.0));
    float hot = exp(-age / uTrail.w) * min(1.2, br) * (0.65 + 0.5 * f) * smoothstep(1.2, 0.2, r);
    vec3 col = uSmoke * light + glowing(hot * 1.5) * 26.0;
    float a = 1.0 - exp(-dens * dt / R * 2.6);
    C += T * a * col; T *= 1.0 - a;
    if (T < 0.015) break;
  }
  float a = 1.0 - T;
  outColor = vec4(throughAir(C, a, d, tr), a);
}`;

  const CLOUD = `
uniform vec3 uG, uUp;           // the point on the ground below it and which way is up there
uniform vec4 uCap;              // height of the cap, its radius, radius of the stem, radius of the surge along the ground
uniform vec4 uBlast;            // heat 0..1.., thickness, height and radius of the curtain of thrown-out rock
uniform vec4 uForm;             // how flat the cap is, clock, size of the lumps (km), fade 0..1
uniform vec3 uDust;
uniform float uSteps;

float shape(vec3 p, out vec2 k, out float y) {
  vec3 q = p - uG; y = dot(q, uUp);
  float r = length(q - uUp * y);
  k = vec2(r / uCap.y, (y - uCap.x) / (uCap.y * uForm.x));
  float cap = 1.0 - length(k);
  cap -= 0.42 * smoothstep(0.0, -0.75, k.y) * (1.0 - smoothstep(0.25, 0.75, k.x));     // hollow below, where the stem feeds it
  float h = clamp(y / max(uCap.x, 0.001), 0.0, 1.0);
  float w = uCap.z * (0.80 + 0.9 * (1.0 - smoothstep(0.0, 0.22, h)) + 0.75 * smoothstep(0.6, 1.0, h));
  float stem = (1.0 - r / max(w, 0.001)) * 0.85 - 4.0 * max(h - 0.98, 0.0) * 20.0;
  float surge = 1.0 - length(vec2(max(r - uCap.w * 0.62, 0.0) / (uCap.w * 0.38), y / (uCap.w * 0.12)));
  float s = max(max(cap, stem), surge * 0.9);
  if (uBlast.z > 0.01 * uCap.y && y < uBlast.z) {
    float up = y / uBlast.z, rc = uBlast.w * (0.5 + 0.62 * up);
    float ang = atan(q.y, q.x);
    float rays = 0.55 + 0.9 * n2(vec2(ang * 9.0, 2.0)) * n2(vec2(ang * 31.0, up * 2.0 - uForm.y * 0.1));
    s = max(s, (1.0 - abs(r - rc) / (uBlast.w * 0.10)) * rays * (1.0 - up * up) - 0.15);
  }
  return y < 0.0 ? -1.0 : s;
}
float thick(vec3 p, float s, vec2 k, bool fine) {
  // the cap turns over like a smoke ring: up through the middle, down round the outside
  float turn = mix(1.0, -0.7, smoothstep(0.30, 0.85, k.x));
  vec3 n = (p - uG) / uForm.z - uUp * uForm.y * turn * 0.34;
  float f = fine ? heaps(n) : abs(2.0 * n3(n) - 1.0) * 0.62 + 0.16;
  return clamp(s * 3.4 + (f - 0.37) * 3.0, 0.0, 1.0);
}
void main() {
  outColor = vec4(0.0);
  float outside;
  vec3 d = sightLine((gl_FragCoord.xy - 0.5 * uRes) / uFocal, outside);
  float tall = uCap.x + uCap.y * uForm.x;
  float wide = max(max(uCap.y, uCap.w), uBlast.z > 0.0 ? uBlast.w * 1.2 : 0.0) * 1.18;
  vec3 mid = uG + uUp * max(tall, uBlast.z) * 0.5;
  // an upright ellipsoid round the whole thing
  float hy = max(tall, uBlast.z) * 0.62 + 0.15 * wide, hx = wide * 1.12;
  vec3 e = vec3(1.0 / hx);
  vec3 od = d * e.x + uUp * dot(d, uUp) * (1.0 / hy - e.x), oo = -mid * e.x - uUp * dot(mid, uUp) * (1.0 / hy - e.x);
  float A = dot(od, od), B = dot(od, oo), Cc = dot(oo, oo) - 1.0, q = B * B - A * Cc;
  if (q <= 0.0) return;
  q = sqrt(q);
  float t0 = max((-B - q) / A, 0.0), t1 = (-B + q) / A;
  if (t1 <= t0) return;
  int N = int(46.0 * uSteps);
  float dt = (t1 - t0) / float(N), t = t0 + dt * jitter();
  vec3 moon = uMoonCol * 14.0;
  float hs = asin(clamp(dot(uSunDir, uUp), -1.0, 1.0));
  vec3 amb = (uZen * 0.7 + uHor * 0.6) * 1.05 + vec3(0.0004);
  float cs = dot(d, uSunDir), phase = 0.60 + 0.25 * cs * cs + 1.0 * pow(max(cs, 0.0), 10.0);
  float T = 1.0; vec3 C = vec3(0.0); float dist = 0.0, seen = 0.0;
  float unit = uCap.y * 0.30;
  for (int i = 0; i < N; i++, t += dt) {
    vec3 p = d * t; vec2 k; float y;
    float s = shape(p, k, y);
    if (s < -0.42) continue;
    float dens = thick(p, s, k, true);
    if (dens <= 0.002) continue;
    dens *= uBlast.y;
    vec2 k2; float y2, tau = 0.0;
    vec3 ps = p + uSunDir * unit;
    float s2 = shape(ps, k2, y2);
    if (s2 > -0.4) tau += thick(ps, s2, k2, false);
    ps += uSunDir * unit * 1.7;
    s2 = shape(ps, k2, y2);
    if (s2 > -0.4) tau += thick(ps, s2, k2, false) * 1.5;
    vec3 lightHere = sunAt(y, hs) + moon;
    // Fire shows deep inside and in the cracks between the lumps; the outside has already cooled to soot.
    vec3 ph = (p - uG) / uForm.z;
    float crack = 1.0 - heaps(ph * 0.9 - uUp * uForm.y * 0.3);
    float heat = uBlast.x * (0.22 + 0.55 * smoothstep(-0.1, 0.7, s) + 1.0 * pow(clamp(crack * 1.15, 0.0, 1.0), 4.0)) * (1.0 - 0.5 * smoothstep(0.2, 1.1, k.x));
    vec3 soot = mix(uDust, uDust * vec3(0.34, 0.26, 0.22), clamp(uBlast.x * 0.8, 0.0, 0.8));
    float belly = 0.45 + 0.55 * smoothstep(0.0, tall, y);
    vec3 col = soot * (lightHere * exp(-tau * 1.35 * uBlast.y) * phase * (0.5 + 0.7 * dens) + amb * belly
      + glowing(uBlast.x) * 0.8 * (1.0 - smoothstep(0.0, 1.0, abs(k.y)))) + glowing(heat) * 9.0;
    float a = 1.0 - exp(-dens * dt / unit * 2.8);
    dist += T * a * t; seen += T * a;
    C += T * a * col; T *= 1.0 - a;
    if (T < 0.015) break;
  }
  float a = 1.0 - T;
  C = throughAir(C, a, d, seen > 0.0 ? dist / seen : 1.0);
  outColor = vec4(C, a) * uForm.w;
}`;

  const FRONT = `
uniform sampler2D uVolume;
uniform vec4 uHead;             // brightness, half size (radians), tail brightness, flicker clock
uniform vec3 uHeadDir, uTailDir, uHeadCol, uTailCol;
uniform vec4 uBits[16];         // fragments: direction and brightness
uniform vec4 uBitTails[16];     // where their tails end, and half size (radians)
uniform vec4 uRain;             // ejecta falling back: amount, clock, 0, 0
uniform vec3 uRainDir;          // it streams out of this direction
uniform vec4 uFocus;            // direction and cosine: the head and every fragment lie within this cone
uniform vec3 uGlow;             // heat glow of the whole sky

// distance from d to the streak a..b, and how far along it (0 at a)
vec2 streak(vec3 d, vec3 a, vec3 b) {
  vec3 pa = d - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}
void main() {
  float outside;
  vec3 d = sightLine((gl_FragCoord.xy - 0.5 * uRes) / uFocal, outside);
  vec4 v = texture(uVolume, gl_FragCoord.xy / uRes);
  vec3 c = v.rgb;
  float px = 1.0 / uFocal;
  bool hot = dot(d, uFocus.xyz) > uFocus.w;
  if (!hot && uRain.x <= 0.0 && v.a <= 0.0) discard;
  if (hot && uHead.x > 0.0) {
    float size = max(uHead.y, 0.9 * px);
    vec2 s = streak(d, uHeadDir, uTailDir);
    float w = size * (1.0 - 0.72 * s.y);
    float flick = 0.75 + 0.5 * n2(vec2(s.y * 14.0 - uHead.w * 9.0, uHead.w * 3.0));
    c += uTailCol * uHead.z * exp(-s.x * s.x / (w * w)) * pow(1.0 - s.y, 2.2) * flick;
    float r = length(d - uHeadDir) / size;
    c += uHeadCol * uHead.x * (exp(-r * r * 0.9) + 0.012 / (1.0 + r * r * 0.35)) ;
  }
  if (hot) for (int i = 0; i < 16; i++) {
    if (uBits[i].w <= 0.0) continue;
    float size = max(uBitTails[i].w, 0.75 * px);
    vec2 s = streak(d, uBits[i].xyz, uBitTails[i].xyz);
    if (s.x > size * 5.0) continue;
    float w = size * (1.0 - 0.6 * s.y);
    c += mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 0.36, 0.10), smoothstep(0.0, 0.7, s.y)) * uBits[i].w * exp(-s.x * s.x / (w * w)) * pow(1.0 - s.y, 1.6);
  }
  if (uRain.x > 0.0) {
    // Parallel paths seen in perspective: they fan out from one point and speed up as they pass over.
    vec3 e1 = normalize(cross(uRainDir, vec3(0.0, 0.0, 1.0))), e2 = cross(e1, uRainDir);
    float th = acos(clamp(dot(d, uRainDir), -1.0, 1.0)), ph = atan(dot(d, e2), dot(d, e1));
    float rho = log(tan(clamp(th, 0.02, 3.0) * 0.5) + 1e-4);
    for (int L = 0; L < 4; L++) {
      float fl = float(L), n = 60.0 + 53.0 * fl;
      float col = floor(ph / 6.2831853 * n), fx = fract(ph / 6.2831853 * n) - 0.5;
      float lane = n2(vec2(col * 7.0 + 0.5, fl * 13.0 + 0.5));
      float run = rho * 0.9 - uRain.y * (0.20 + 0.22 * lane) + lane * 40.0;
      float cell = floor(run), f = fract(run);
      float die = n2(vec2(col * 3.0 + 0.5, cell * 5.0 + fl * 31.0 + 0.5));
      if (die > uRain.x * 0.55) continue;
      float across = fx - (fract(die * 91.0) - 0.5) * 0.6;
      float wide = max(0.0006 + 0.0011 * fract(die * 37.0), px * 0.7) / max(sin(th) * 6.2831853 / n, 1e-3);
      float len = 0.10 + 0.24 * fract(die * 53.0), back = (0.9 - f) / len;
      float tail = back > 0.0 && back < 1.0 ? pow(1.0 - back, 2.6) : 0.0;
      float tip = exp(-pow((0.9 - f) / 0.010, 2.0));
      c += (mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.62, 0.28), 1.0 - back) * tail * 1.5 + vec3(1.0, 0.85, 0.62) * tip * 3.5)
        * exp(-across * across / (wide * wide)) * (0.22 + 2.2 * pow(fract(die * 71.0), 5.0)) * smoothstep(-0.02, 0.06, d.z) * smoothstep(0.08, 0.45, th);
    }
    float heat = n2(d.xy * 3.0 + uRain.y * 0.05) * 0.5 + n2(d.xy * 9.0 - uRain.y * 0.04) * 0.5;
    c += uGlow * (0.85 + 0.3 * heat) * (0.55 + 0.9 * exp(-max(d.z, 0.0) * 3.0)) * (1.0 - v.a);
  }
  outColor = vec4(c, v.a);
}`;

  const kinds = {
    trail: { code: TRAIL, keys: ['A', 'B', 'go', 'age', 'span', 'sag', 'start', 'peak', 'trail', 'smoke', 'headPos', 'headLight'] },
    cloud: { code: CLOUD, keys: ['G', 'up', 'cap', 'blast', 'form', 'dust'] },
    front: { code: FRONT, keys: ['head', 'headDir', 'tailDir', 'headCol', 'tailCol', 'bits', 'bitTails', 'rain', 'rainDir', 'glow', 'focus'] },
  };
  const volume = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: 1016 /* half float */, minFilter: 1006, magFilter: 1006 });
  // Made when first needed: these are the longest shaders, and most visits never play an impact.
  function material(kind) {
    const k = kinds[kind];
    if (!k.material) {
      k.own = {};
      for (const key of k.keys) k.own['u' + key[0].toUpperCase() + key.slice(1)] = { value: null };
      if (kind !== 'front') k.own.uSteps = { value: 1 };
      if (kind === 'front') k.own.uVolume = { value: volume.texture };
      k.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: SKY_LIB + COMMON + k.code,
        uniforms: { ...sky, ...k.own }, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true });
    }
    return k;
  }
  function fill(k, state) {
    for (const key of k.keys) k.own['u' + key[0].toUpperCase() + key.slice(1)].value = state[key];
    return k.material;
  }
  return {
    // Draw onto `picture`; step(material, target) is the sky renderer's full-screen draw.
    // level: how finely to draw (see LEVELS in skygl.js); redraw: false keeps the clouds of the last frame
    render(state, picture, step, level, redraw) {
      const w = picture.width, h = picture.height, focal = sky.uFocal.value;
      const shrink = Math.min(level.cloud > 1e6 ? 1 : 0.6, Math.sqrt(level.cloud / (w * h)));
      const vw = Math.max(2, Math.round(w * shrink)), vh = Math.max(2, Math.round(h * shrink));
      if (redraw || volume.width !== vw || volume.height !== vh) {
        volume.setSize(vw, vh);
        renderer.setRenderTarget(volume);
        renderer.setClearAlpha(0);
        renderer.clear(true, false, false);
        sky.uRes.value.set(vw, vh); sky.uFocal.value = focal * vh / h;
        for (const kind of ['trail', 'cloud']) {
          if (kind === 'trail' ? !(state.trail && state.go > 0) : !state.cloud) continue;
          const mat = fill(material(kind), state);
          kinds[kind].own.uSteps.value = level.steps;
          step(mat, volume);
        }
        sky.uRes.value.set(w, h); sky.uFocal.value = focal;
      }
      step(fill(material('front'), state), picture);
    },
    reset() { volume.dispose(); },
  };
}
