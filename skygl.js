/* Real night sky in Three.js.
 *
 * Draws an all-sky star map (NASA/GSFC Scientific Visualization Studio "Deep Star Maps 2020",
 * Gaia DR2: ESA/Gaia/DPAC) as seen from the ground: the equirectangular map in RA/Dec is
 * turned to the observer's horizon, then dimmed and reddened by the air, washed out by light
 * pollution, drained of colour the way night vision is, and made to twinkle.
 *
 * Map layout (from NASA): plate carrée, RA 0h at the centre, RA increasing to the left, north up.
 */
(() => {
  'use strict';

  const SIGHT_LINE = `
// Screen offset (in focal lengths) -> sight line, for the "general fisheye" r = tan(k*theta)/k:
// k = 1 is the ordinary rectilinear view, 0.5 stereographic, 0 equidistant. Beyond 180 degrees from
// the centre there is no sky: outside > 0 there. Mirrors project() / unproject() in sim.js.
vec3 sightLine(vec2 s, out float outside) {
  outside = -1.0;
  if (uCurve > 0.9999) return normalize(uF + uR * s.x + uU * s.y);
  float r = length(s);
  float theta = uCurve > 0.0001 ? atan(uCurve * r) / uCurve : r;
  outside = theta - 3.14159265;
  theta = min(theta, 3.14159);
  return normalize(uF * cos(theta) + (uR * s.x + uU * s.y) * (sin(theta) / max(r, 1e-6)));
}
// The way back: where direction d lands on the screen, 0..1 across; far outside if the lens can't show it.
vec2 toScreen(vec3 d) {
  float c = dot(d, uF);
  vec2 q = vec2(dot(d, uR), dot(d, uU));
  if (uCurve > 0.9999) { if (c < 0.05) return vec2(9.0); q /= c; }
  else {
    float th = atan(length(q), c);
    if (uCurve * th > 1.5) return vec2(9.0);
    q *= (uCurve > 0.0001 ? tan(uCurve * th) / uCurve : th) / max(length(q), 1e-6);
  }
  return q * uFocal / uRes + 0.5;
}
`;

  const VS = `
in vec3 position;
void main() { gl_Position = vec4(position, 1.0); }`;

  const auroraFragment = `
precision highp float;
uniform vec3 uF, uR, uU;
uniform vec2 uRes, uPassSize;
uniform float uCurve, uFocal, uAuroraTime, uLat, uActivity;
uniform float uFoldDepth, uRayContrast, uCurtainHeight, uUpperRed, uPinkFringe, uPinkGlow, uPurpleGlow, uTealTint, uGreenHeight, uRedHeight, uPinkHeight, uPurpleHeight, uFringeHeight;
out vec4 outColor;
${SIGHT_LINE}
float noise1(float x) {
  float i = floor(x), f = fract(x);
  vec2 seed = fract(vec2(i, i + 1.0) * 0.1031);
  seed *= seed + 33.33;
  return mix(fract(seed.x * (seed.x + seed.x)), fract(seed.y * (seed.y + seed.y)), f*f*(3.0-2.0*f));
}

void main() {
  vec2 pixel = (gl_FragCoord.xy / uPassSize - 0.5) * uRes;
  float outside;
  vec3 ray = sightLine(pixel / uFocal, outside);
  ray.y *= uLat < 0.0 ? -1.0 : 1.0;
  float az = atan(ray.x, ray.y);
  float elevation = asin(clamp(ray.z, -1.0, 1.0));
  float t = uAuroraTime * 0.12;
  vec3 light = vec3(0.0);
  // Evaluate continuous ribbon profiles in angular space. Fixed altitude
  // slices can resolve into parallel stripes when viewed at a shallow angle.
  for (int i = 0; i < 3; ++i) {
    float layer = float(i);
    float x = az + 2.37*layer;
    float flow = x + 0.14*sin(1.8*x - t) + 0.08*sin(4.1*x + 0.73*t);
    float fold = noise1(4.2*flow - 0.48*t) - 0.5;
    float base = mix(0.12, 0.39, uActivity) + 0.095*layer - 0.095*az*az
               + uFoldDepth*(0.21*fold + 0.065*sin(2.9*x + t + 1.8*fold));
    float h = elevation - base;
    // Rays follow the magnetic field lines, which are close to vertical: the filament depends on
    // azimuth only, so each ray is a vertical line that converges toward the zenith in perspective.
    float filament = flow + 0.04*sin(2.0*x + t);
    float rays = mix(0.25, 1.0, noise1(65.0*filament - 1.6*t))
               * mix(0.55, 1.0, noise1(22.0*filament + 0.8*t));
    rays = clamp(0.55 + uRayContrast*(rays - 0.55), 0.0, 1.0);
    float envelope = noise1(2.8*flow + 0.65*t + 9.0);
    float height = uCurtainHeight*(0.10 + 0.16*envelope + 0.065*uActivity);
    float hem = smoothstep(-0.035, 0.018, h);
    float above = max(h, 0.0)/height;
    // Display approximations in linear RGB, ordered by emission altitude.
    vec3 oxygenGreen = mix(vec3(0.19, 0.78, 0.016), vec3(0.016, 0.86, 0.45), uTealTint)*exp(-4.8*abs(above-uGreenHeight));
    float redCap = 0.4*exp(-4.2*abs(above-uRedHeight));
    vec3 oxygenRed = vec3(0.42, 0.012, 0.004)*redCap*uActivity*uUpperRed;
    float activeRay = smoothstep(0.60, 0.93, uActivity)*smoothstep(0.32, 0.72, rays);
    vec3 nitrogenFringe = vec3(0.72, 0.045, 0.29)*exp(-110.0*(above-uFringeHeight)*(above-uFringeHeight))*activeRay*uPinkFringe;
    vec3 pinkGlow = vec3(0.76, 0.035, 0.30)*0.58*exp(-3.6*abs(above-uPinkHeight))*uPinkGlow;
    vec3 purpleGlow = vec3(0.28, 0.025, 0.76)*0.5*exp(-3.2*abs(above-uPurpleHeight))*uPurpleGlow;
    float extent = 1.0 - smoothstep(0.88, 1.85, abs(az + 0.15*sin(t + layer)));
    vec3 lowerCurtain = (oxygenGreen + nitrogenFringe)*rays;
    float veil = mix(0.48, rays, 0.48)*mix(0.38, 1.0, noise1(flow*2.2 + layer - t*0.34));
    vec3 upperCurtain = (oxygenRed + pinkGlow + purpleGlow)*veil;
    light += (lowerCurtain + upperCurtain)*hem*extent*(0.22+0.78*envelope)/(1.0+layer);
  }
  light *= smoothstep(0.015, 0.13, elevation);
  // Square-root encoding retains faint detail in the 8-bit intermediate texture.
  outColor = vec4(sqrt(clamp(light, 0.0, 1.0)), 1.0);
}`;

  // Shared by everything drawn with the sky's light: the lens, the noise, the air.
  const SKY_LIB = `
precision highp float;
uniform vec2 uRes;
uniform vec3 uF, uR, uU;
uniform float uCurve, uFocal, uLat, uLst, uTime;
uniform float uLand;      // 1 = standing on the ground; 0 = no landscape: the bare celestial sphere, no horizon
uniform float uPollution, uDomeAz;
uniform vec3 uZen, uHor, uDome, uGround;
uniform vec3 uSunDir, uSunCol, uMoonDir, uMoonCol, uEclPole;
uniform float uNatural;   // glow around the Sun (twilight, day) and the Moon
uniform vec3 uFlashDir, uFlashCol;   // the brightest passing light: a fireball or an impact
uniform float uPall;                 // 0..1: dust and soot high up, shutting out the sky
uniform sampler2D uNoise;            // 256 x 256 random values; green is red one layer of 3D noise further on
out vec4 outColor;
${SIGHT_LINE}
const float PI = 3.14159265359;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float airmass(float alt) {
  float a = max(alt, -0.0087);
  return 1.0 / (sin(a) + 0.50572 * pow(degrees(a) + 6.07995, -1.6364));
}
float n2(vec2 x) {
  vec2 p = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return textureLod(uNoise, (p + f + 0.5) / 256.0, 0.0).g;
}
float n3(vec3 x) {
  vec3 p = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 rg = textureLod(uNoise, (p.xy + vec2(37.0, 239.0) * p.z + f.xy + 0.5) / 256.0, 0.0).yx;
  return mix(rg.x, rg.y, f.z);
}
// Direct sunlight at the ground: reddened when low, gone below the horizon.
vec3 sunLight() {
  float h = asin(clamp(uSunDir.z, -1.0, 1.0));
  return exp(-vec3(0.30, 0.62, 1.30) * 0.085 * min(airmass(h), 38.0)) * 1.8 * smoothstep(-0.018, 0.09, h);
}

// The light of the air itself in direction d, everything but the stars and what drifts in it.
vec3 air(vec3 d) {
  // Without the landscape there is no horizon to haze over: every direction is seen as if high up.
  float alt = uLand > 0.5 ? asin(clamp(d.z, -1.0, 1.0)) : 1.2;
  float az = atan(d.x, d.y);
  float altd = degrees(alt);
  // The sky itself. Brightness grows with the column of air looked through, so blend by
  // optical path (airmass) rather than by angle: a smooth gradient that brightens fast near the horizon.
  float altc = max(alt, 0.0);
  float amv = airmass(altc);
  float path = clamp((amv - 1.0) / 11.0, 0.0, 1.0);
  vec3 sky = mix(uZen, uHor, smoothstep(0.0, 1.0, pow(path, 0.7)));
  float dark = (1.0 - uPollution) * uNatural;
  float ext = exp(-0.25 * (amv - 1.0) * 0.92);   // extinction of the high glows on their way down
  // Airglow: oxygen at ~95 km glows green, at ~250 km red. Seen edge-on the layers brighten toward the
  // horizon (van Rhijn) into a band ~10 degrees up, crossed by slow gravity-wave ripples.
  {
    float rip = 0.7 + 0.3 * sin(az * 9.0 + altd * 0.35 + uTime * 0.02) * sin(az * 4.0 - altd * 0.2 - uTime * 0.013);
    float band = exp(-pow((altd - 10.0) / 8.0, 2.0)) * rip + 0.25 * exp(-altd / 30.0);
    float redBand = exp(-pow((altd - 6.0) / 7.0, 2.0)) * (0.8 + 0.2 * sin(az * 3.0 + 1.7));
    sky += (vec3(0.0016, 0.0065, 0.0026) * band + vec3(0.0040, 0.0008, 0.0005) * redBand) * dark * ext * uLand;
  }
  // Zodiacal light: sunlight scattered by interplanetary dust in the plane of the planets. A tilted
  // cone along the ecliptic rising from where the Sun has set, fading with distance from the Sun,
  // with the faint gegenschein opposite it.
  if (dark > 0.001) {
    float beta = asin(clamp(dot(d, uEclPole), -1.0, 1.0));
    vec3 dp = normalize(d - uEclPole * dot(d, uEclPole) + 1e-6);
    vec3 sp = normalize(uSunDir - uEclPole * dot(uSunDir, uEclPole) + 1e-6);
    float el = acos(clamp(dot(dp, sp), -1.0, 1.0));          // ecliptic longitude from the Sun
    float w = 0.10 + 0.22 * el / PI;                          // the cone widens away from the Sun
    float cone = exp(-abs(beta) / w) * pow(0.35 / (el + 0.12), 1.6);
    float gegen = exp(-pow((PI - el) / 0.16, 2.0) - pow(beta / 0.12, 2.0)) * 0.09;
    float band = exp(-abs(beta) / 0.2) * 0.05;               // the faint zodiacal band joining them
    sky += vec3(0.030, 0.027, 0.021) * (cone + gegen + band) * dark * ext * step(0.0, alt);
  }
  // A town's light dome in one direction, plus general glow all round.
  float toward = 0.5 + 0.5 * cos(az - uDomeAz);
  sky += uLand * uDome * uPollution * exp(-max(altd, 0.0) / 13.0) * (0.3 + 0.7 * toward * toward);

  // Sunlight scattered in the air. Rayleigh (blue, broad, symmetric) plus Mie from aerosols
  // (white, strongly forward: the aureole). The light reaching each patch of sky has crossed a
  // column set by the Sun's altitude, so it reddens as the Sun sinks; light from near the
  // horizon has also crossed a long view path, which bleaches it toward white haze.
  const vec3 betaR = vec3(0.30, 0.62, 1.30);          // relative Rayleigh optical depth, ~1/lambda^4
  float cs = dot(d, uSunDir);
  float sunAlt = asin(clamp(uSunDir.z, -1.0, 1.0));
  float amSun = airmass(sunAlt);
  vec3 sunTrans = exp(-betaR * 0.11 * min(amSun, 40.0));
  vec3 viewTrans = exp(-betaR * 0.11 * min(amv, 40.0));
  float phR = 0.75 * (1.0 + cs * cs);
  float g = 0.76, g2 = g * g;
  float phM = (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * cs, 1.5) * 0.08;
  // Rayleigh: deep blue overhead, saturating toward the horizon. It is lit from high in the
  // atmosphere, so it keeps the Sun's own colour; the aureole and horizon glow are reddened.
  vec3 rayleigh = phR * (1.0 - viewTrans) / (1.0 - exp(-betaR.b * 0.11)) * vec3(0.30, 0.45, 0.80) * 0.12;
  float aureole = phM * (0.25 + 0.75 * path);
  float low = uLand * exp(-altd / 9.0);
  vec3 tint = uSunCol * mix(vec3(1.0), sunTrans / max(max(sunTrans.r, sunTrans.g), 1e-3), 0.65);
  sky += uSunCol * rayleigh * smoothstep(-0.10, 0.0, sunAlt);
  sky += tint * (0.9 * exp((cs - 1.0) * 25.0) + aureole * 0.45 + 0.3 * pow(max(cs, 0.0), 5.0)
               + low * (0.2 + 0.8 * pow(0.5 + 0.5 * cs, 3.0)));

  // Twilight on the far side: Earth's shadow rises as a blue-grey band above the antisolar
  // horizon, topped by the pink Belt of Venus.
  float tw = smoothstep(-0.12, -0.01, sunAlt) * (1.0 - smoothstep(0.02, 0.10, sunAlt));
  if (tw > 0.0 && uLand > 0.5) {
    float anti = pow(max(-cs, 0.0), 2.0);
    float shadowTop = clamp(-sunAlt, 0.0, 0.2) * 57.3 + 1.5;   // degrees
    float belt = exp(-pow((altd - shadowTop - 3.5) / 3.5, 2.0));
    float shade = 1.0 - smoothstep(shadowTop - 1.0, shadowTop + 1.0, altd);
    float lum = max(max(uSunCol.r, uSunCol.g), uSunCol.b);
    sky += vec3(0.85, 0.42, 0.48) * lum * 0.9 * belt * anti * tw;
    sky = mix(sky, sky * vec3(0.55, 0.62, 0.82), shade * anti * tw * 0.6);
  }

  // Moonlight: a halo round the Moon, with the same aerosol aureole.
  float cm = dot(d, uMoonDir);
  float phMm = (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * cm, 1.5) * 0.02;
  sky += uMoonCol * (2.5 * exp((cm - 1.0) * 60.0) + 0.6 * pow(max(cm, 0.0), 6.0) + phMm * (0.3 + 0.7 * path));

  // A fireball lights the air: blue-white all over, a bright haze close round it.
  float cf = dot(d, uFlashDir);
  sky += uFlashCol * (vec3(0.010, 0.013, 0.020) * (1.0 + cf * cf) * (0.6 + 1.6 * path)
       + 0.022 * exp((cf - 1.0) * 14.0) + 0.05 * exp((cf - 1.0) * 260.0));
  // Dust: the light goes out of the sky, what is left turns brown.
  sky *= mix(vec3(1.0), vec3(0.20, 0.13, 0.09), uPall);
  // Extinction of whatever lies behind the haze near the horizon: a little dimmer and warmer.
  sky *= mix(vec3(1.0), vec3(1.0, 0.93, 0.82), (1.0 - smoothstep(0.0, 6.0, altd)) * 0.5);
  return sky;
}
// The same from a small map of the whole sky, drawn once per frame: it is smooth, so nothing is lost,
// and looking it up costs a fraction. Across: azimuth; up: altitude, finest at the horizon.
uniform sampler2D uAir;
vec3 atmosphere(vec3 d) {
  float h = asin(clamp(d.z, -1.0, 1.0)) / 1.5707963;
  return textureLod(uAir, vec2(atan(d.x, d.y) / 6.2831853, 0.5 + 0.5 * sign(h) * sqrt(abs(h))), 0.0).rgb;
}
`;

  const FS = `${SKY_LIB}
uniform sampler2D uSky;
uniform sampler2D uTiles;      // atlas of high-resolution tiles (slots of uTileAtlas.y px, each with a 1 px border)
uniform sampler2D uTileMap0;   // per map tile of each level: 0 = not loaded, else 1 + atlas slot
uniform sampler2D uTileMap1;
uniform vec4 uTileGrid0;       // level 0 (e.g. 32K): cols, rows, map width in px, 0 = off
uniform vec4 uTileGrid1;       // level 1 (e.g. 64K), finer
uniform vec4 uTileAtlas;       // slots across, slots down, slot size, tile size (px)
uniform sampler2D uAurora;
uniform float uAuroraVisibility;
uniform float uExposure, uThresh, uStarBoost, uHasTex, uCirrus;

// One tile level: its colour at uv (rgb) and how much it should count (a). The tiles have no
// mipmaps, so they fade in only once one tile pixel covers about a screen pixel or more.
vec4 tileLevel(sampler2D map, vec4 grid, vec2 uv, float span) {
  if (grid.w < 0.5) return vec4(0.0);
  float w = 1.0 - smoothstep(1.0, 2.0, span * grid.z);   // span * width: tile pixels per screen pixel
  if (w <= 0.0) return vec4(0.0);
  ivec2 cell = ivec2(min(uv * grid.xy, grid.xy - 1.0));
  float slot = texelFetch(map, cell, 0).r * 255.0 - 1.0;
  if (slot < -0.5) return vec4(0.0);
  vec2 local = uv * grid.xy - vec2(cell);
  vec2 sxy = vec2(mod(slot, uTileAtlas.x), floor(slot / uTileAtlas.x));
  vec2 auv = (sxy * uTileAtlas.z + 1.0 + local * uTileAtlas.w) / (uTileAtlas.xy * uTileAtlas.z);
  return vec4(textureLod(uTiles, auv, 0.0).rgb, w);
}

void main() {
  float outside;
  vec3 d = sightLine((gl_FragCoord.xy - 0.5 * uRes) / uFocal, outside);   // x east, y north, z up
  float alt = uLand > 0.5 ? asin(clamp(d.z, -1.0, 1.0)) : 1.2;
  float altd = degrees(alt);

  if (uLand > 0.5 && altd < -0.7) { outColor = vec4(uGround, 1.0); return; }   // the land covers this
  vec3 star = vec3(0.0);
  if (uHasTex > 0.5 && uThresh < 1.5) {   // by day not one star gets through
    // horizon -> equator
    float sl = sin(uLat), cl = cos(uLat);
    float dec = asin(clamp(sl * d.z + cl * d.y, -1.0, 1.0));
    float ha = atan(-d.x, cl * d.z - sl * d.y);
    float ra = uLst - ha;
    vec2 uv = vec2(fract(0.5 - ra / (2.0 * PI)), 0.5 - dec / PI);

    // Gradients that don't jump at the map's wrap-around seam.
    float u2 = fract(uv.x + 0.5);
    vec2 gx = vec2(dFdx(uv.x), dFdx(uv.y)), gy = vec2(dFdy(uv.x), dFdy(uv.y));
    float gx2 = dFdx(u2), gy2 = dFdy(u2);
    if (abs(gx2) < abs(gx.x)) gx.x = gx2;
    if (abs(gy2) < abs(gy.x)) gy.x = gy2;

    vec3 base = textureGrad(uSky, uv, gx, gy).rgb;
    // Stars are points: when the map is shrunk they get averaged away. A sharper sample
    // brings back what stands out from the smooth Milky Way without brightening the Milky Way.
    vec3 sharp = textureGrad(uSky, uv, gx * 0.35, gy * 0.35).rgb;

    // Zoomed in far enough, the high-resolution tiles take over where they have loaded,
    // the finer level over the coarser one.
    float span = max(length(gx), length(gy));   // map widths per screen pixel
    for (int level = 0; level < 2; level++) {
      vec4 t = level == 0 ? tileLevel(uTileMap0, uTileGrid0, uv, span) : tileLevel(uTileMap1, uTileGrid1, uv, span);
      base = mix(base, t.rgb, t.a);
      sharp = mix(sharp, t.rgb, t.a);
    }
    vec3 pts = max(sharp - base, 0.0);

    // Scintillation: every star flickers on its own, more so low in the sky.
    float am = airmass(alt);
    float tw = 1.0; vec3 chroma = vec3(1.0);
    if (max(pts.r, max(pts.g, pts.b)) > 0.004) {              // only where there is a star to twinkle
    vec2 cell = floor(uv * vec2(2048.0, 1024.0));
    float low = clamp((am - 1.0) / 5.0, 0.0, 1.0);
    float amp = 0.1 + 0.45 * low;
    float fq = 6.0 + 9.0 * hash(cell + 7.3), ph = 6.2831 * hash(cell);
    tw = 1.0 + amp * 0.6 * (sin(uTime * fq + ph) + 0.6 * sin(uTime * fq * 1.73 + ph * 2.0));
    // Low down, each colour scintillates on its own, so bright stars flash red, green and blue.
    chroma = 1.0 + low * 0.5 * vec3(sin(uTime * fq * 2.1 + ph * 3.0), sin(uTime * fq * 2.6 + ph * 5.0), sin(uTime * fq * 3.1 + ph * 7.0));
    }
    star = base + pts * uStarBoost * tw * chroma;

    // Light pollution: the faint end sinks into the bright sky.
    star = max(star - uThresh, 0.0);

    // Night vision is colour-blind for faint light and shifts it toward blue.
    float L = dot(star, vec3(0.2126, 0.7152, 0.0722));
    float sat = smoothstep(0.02, 0.35, L);
    star = mix(L * vec3(0.84, 0.95, 1.14), star, 0.2 + 0.8 * sat);

    // Extinction: dimmer and redder through more air.
    star *= pow(vec3(10.0), -0.4 * vec3(0.13, 0.2, 0.34) * (am - 1.0));
    star *= uExposure;
  }

  vec3 sky = atmosphere(d);

  if (uAuroraVisibility > 0.0 && d.z > 0.0) {
    vec3 emission = texture(uAurora, gl_FragCoord.xy / uRes).rgb;
    emission *= emission * uAuroraVisibility;
    float luminance = dot(emission, vec3(0.2126, 0.7152, 0.0722));
    sky += mix(vec3(luminance), emission, smoothstep(0.0003, 0.014, luminance));
  }
  // The Sun's disc, far brighter than the screen can show; the bloom and the film do the rest.
  float cs = dot(d, uSunDir), size = max(0.00466, 0.9 / uFocal);
  float off = acos(clamp(cs, -1.0, 1.0));
  vec3 sunDisc = exp(-vec3(0.30, 0.62, 1.30) * 0.085 * (uLand > 0.5 ? min(airmass(alt), 38.0) : 1.0)) * 60.0;
  sky += sunDisc * (1.0 - smoothstep(size * 0.92, size * 1.06, off)) * (1.0 - uPall) * (uLand > 0.5 || uSunDir.z > 0.0 ? 1.0 : 0.25);
  // High ice cloud: thin combed streaks, lit through from behind.
  if (uCirrus > 0.0 && d.z > 0.015) {
    vec2 q = d.xy / (d.z + 0.06);
    vec2 w = mat2(0.62, 0.78, -0.78, 0.62) * q + 0.9 * vec2(n2(q * 0.8), n2(q * 0.8 + 9.0)) + 0.3 * vec2(n2(q * 2.3 + 2.0), n2(q * 2.3 + 5.0));
    float n = n2(w * vec2(0.7, 1.1)) * 0.40 + n2(w * vec2(1.6, 2.9) + 3.0) * 0.24 + n2(w * vec2(3.6, 7.4) + 8.0) * 0.17
      + n2(w * vec2(8.0, 18.0)) * 0.11 + n2(w * vec2(19.0, 41.0)) * 0.08;
    float c = smoothstep(0.44, 0.92, n) * (0.4 + 0.6 * n2(q * 0.9 + 4.0)) * uCirrus * smoothstep(0.02, 0.16, d.z) * 0.8;
    vec3 glow = sunLight() * (0.20 + 0.10 * cs * cs + 0.55 * pow(max(cs, 0.0), 24.0)) + (uZen + uHor) * 0.42
      + uFlashCol * (0.03 + 0.10 * pow(max(dot(d, uFlashDir), 0.0), 6.0));
    sky = mix(sky, glow, c * (1.0 - uPall));
    star *= 1.0 - c;
  }
  star *= 1.0 - uPall;
  // Soft horizon: haze thickens into the ground over a fraction of a degree instead of a hard edge.
  vec3 hazeEdge = mix(uGround, sky, 0.45);
  float edge = smoothstep(-0.6, 0.35, altd);
  vec3 col = altd < -0.6 ? uGround : mix(hazeEdge, sky + star, edge);
  col *= 1.0 - smoothstep(-1.0, 0.5, outside * uFocal);   // the rim of the full sphere
  outColor = vec4(col, 1.0);
}`;


  const AIR = `${SKY_LIB}
uniform vec2 uAirSize;
void main() {
  vec2 p = gl_FragCoord.xy / uAirSize;
  float az = p.x * 6.2831853, v = p.y * 2.0 - 1.0, h = sign(v) * v * v * 1.5707963;
  outColor = vec4(air(vec3(sin(az) * cos(h), cos(az) * cos(h), sin(h))), 1.0);
}`;
  const LAY = `
precision highp float;
uniform sampler2D uFrom; uniform vec2 uInto;
out vec4 outColor;
void main() { outColor = texture(uFrom, gl_FragCoord.xy * uInto); }`;
  // Quarter size in one go: four soft taps cover the 4 x 4 pixels.
  const QUARTER = `
precision highp float;
uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst;
out vec4 outColor;
vec3 tap(vec2 o) { return min(texture(uFrom, gl_FragCoord.xy * 4.0 * uStep + o * uStep).rgb, vec3(400.0)); }
void main() { outColor = vec4((tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * 0.25, 1.0); }`;

  // ---- the "film": what the bright picture becomes on screen
  const COPY = `
precision highp float;
uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst;
out vec4 outColor;
vec3 tap(vec2 o) { return min(texture(uFrom, gl_FragCoord.xy * 2.0 * uStep + o * uStep).rgb, vec3(400.0)); }
void main() {   // half size, 13 taps in five overlapping boxes: no flicker from tiny bright points
  vec3 a = tap(vec2(-2,-2)), b = tap(vec2(0,-2)), c = tap(vec2(2,-2)), d = tap(vec2(-2,0)), e = tap(vec2(0)), f = tap(vec2(2,0)),
       g = tap(vec2(-2,2)), h = tap(vec2(0,2)), i = tap(vec2(2,2)), j = tap(vec2(-1,-1)), k = tap(vec2(1,-1)), l = tap(vec2(-1,1)), m = tap(vec2(1,1));
  outColor = vec4((j + k + l + m) * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + e * 0.125, 1.0);
}`;
  const SPREAD = `
precision highp float;
uniform sampler2D uFrom; uniform vec2 uStep; uniform float uGain;
uniform vec2 uInto;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy * uInto;
  vec3 s = texture(uFrom, uv).rgb * 4.0;
  for (int i = -1; i <= 1; i += 2) {
    s += (texture(uFrom, uv + vec2(float(i), 0.0) * uStep).rgb + texture(uFrom, uv + vec2(0.0, float(i)) * uStep).rgb) * 2.0;
    s += texture(uFrom, uv + vec2(float(i), 1.0) * uStep).rgb + texture(uFrom, uv + vec2(float(i), -1.0) * uStep).rgb;
  }
  outColor = vec4(s / 16.0 * uGain, 1.0);
}`;
  const FILM = `
precision highp float;
uniform sampler2D uFrom, uBloom;
uniform vec2 uInto;
uniform float uTime, uBloomGain, uFilm, uGrain;
out vec4 outColor;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 uv = gl_FragCoord.xy * uInto;
  vec3 c = texture(uFrom, uv).rgb + texture(uBloom, uv).rgb * uBloomGain;
  c *= uFilm;
  // Below 0.6 the picture is left as it is; above, it rolls off softly, and light too bright for one
  // colour spills into the others, so it burns out to white.
  float top = max(c.r, max(c.g, c.b));
  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) + 0.25 * c, 0.75 * smoothstep(1.2, 9.0, top));
  c = mix(c, 0.6 + 0.4 * (1.0 - exp(-(c - 0.6) / 0.4)), step(0.6, c));
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  vec2 g = gl_FragCoord.xy + fract(uTime * 0.37) * 311.0;
  float n = hash(g) + hash(g + 71.7) - 1.0;
  c += n / 255.0 + n * uGrain * (0.25 + sqrt(max(c, 0.0))) * (1.0 - c);   // dither away banding, plus sensor noise
  outColor = vec4(c, 1.0);
}`;

  async function fetchMap(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res.blob();
  }

  async function decode(url) {
    let blob;
    try {
      blob = await fetchMap(url);
    } catch {
      await new Promise(resolve => setTimeout(resolve, 750));
      blob = await fetchMap(url);
    }
    if (window.createImageBitmap) {
      try {
        return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      } catch (e) { /* fall through to <img> */ }
    }
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    await img.decode();
    return img;
  }

  window.SkyGL = function (canvas) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    } catch (error) {
      console.warn('Three.js sky unavailable, using the generated sky.', error);
      return null;
    }

    const uniforms = { uSky: { value: null }, uRes: { value: new THREE.Vector2() }, uHasTex: { value: 0 } };
    const inputs = ['F', 'R', 'U', 'focal', 'curve', 'land', 'lat', 'lst', 'time', 'exposure', 'thresh', 'starBoost',
      'pollution', 'domeAz', 'zen', 'hor', 'dome', 'ground', 'sunDir', 'sunCol', 'moonDir', 'moonCol', 'eclPole', 'natural',
      'flashDir', 'flashCol', 'pall', 'cirrus', 'scene',
      'near', 'nearB', 'paint', 'wood', 'wave', 'waveB',
      'activity', 'auroraTime', 'auroraVisibility', 'foldDepth', 'rayContrast', 'curtainHeight', 'upperRed', 'pinkFringe', 'pinkGlow', 'purpleGlow', 'tealTint', 'greenHeight', 'redHeight', 'pinkHeight', 'purpleHeight', 'fringeHeight'];
    const bindings = inputs.map(key => {
      const uniform = { value: null };
      uniforms['u' + key[0].toUpperCase() + key.slice(1)] = uniform;
      return { key, uniform };
    });
    const material = new THREE.RawShaderMaterial({
      uniforms, vertexShader: VS, fragmentShader: FS, glslVersion: THREE.GLSL3,
      depthTest: false, depthWrite: false
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    const camera = new THREE.Camera();
    const auroraTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    uniforms.uAurora = { value: auroraTarget.texture };
    uniforms.uRipple = { value: 3 };
    uniforms.uPassSize = { value: new THREE.Vector2() };
    const auroraMaterial = new THREE.RawShaderMaterial({
      uniforms, vertexShader: VS, fragmentShader: auroraFragment, glslVersion: THREE.GLSL3,
      depthTest: false, depthWrite: false
    });

    // The picture is built in light, not in screen colours: values far above 1 for the Sun or a
    // fireball. Steps: sky -> impact clouds -> meteors -> (half-size copy for the lake) -> landscape
    // -> bloom -> film (exposure, roll-off, grain).
    const deep = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const HALF_FLOAT = 1016, UBYTE = 1009, LINEAR = 1006;
    const target = (w = 1, h = 1) => {
      const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: deep ? HALF_FLOAT : UBYTE, minFilter: LINEAR, magFilter: LINEAR });
      if (!deep) t.texture.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const picture = target(), mirror = target(), blooms = Array.from({ length: 6 }, () => target()), landLayer = target(), airMap = target(384, 192);
    airMap.texture.wrapS = THREE.RepeatWrapping;
    const filter = (fragmentShader, uniforms, extra) => new THREE.RawShaderMaterial({ uniforms, vertexShader: VS, fragmentShader,
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, ...extra });
    const v2 = () => ({ value: new THREE.Vector2() });
    const halve = filter(COPY, { uFrom: { value: null }, uStep: v2(), uFirst: { value: 0 } });
    const quarter = filter(QUARTER, { uFrom: { value: null }, uStep: v2(), uFirst: { value: 0 } });
    const lay = filter(LAY, { uFrom: { value: null }, uInto: v2() }, { transparent: true, premultipliedAlpha: true });
    const spread = filter(SPREAD, { uFrom: { value: null }, uStep: v2(), uInto: v2(), uGain: { value: 1 } }, { transparent: true, blending: 2 });
    const film = filter(FILM, { uFrom: { value: null }, uBloom: { value: null }, uInto: v2(), uTime: { value: 0 },
      uBloomGain: { value: 1 }, uFilm: { value: 1 }, uGrain: { value: 0 } });
    uniforms.uNoise = { value: new THREE.Texture() };
    uniforms.uGroundTex = { value: new THREE.Texture() };
    uniforms.uTreeTex = { value: new THREE.Texture() };
    uniforms.uMirror = { value: mirror.texture };
    uniforms.uAir = { value: airMap.texture };
    const airMaterial = filter(AIR, { ...uniforms, uAirSize: { value: new THREE.Vector2(384, 192) } });
    // Two builds of the landscape: the plain one leaves out everything only an impact needs, which
    // keeps it small; the second one is made when the first impact plays.
    const landMaterials = [];
    const landMaterial = close => landMaterials[close] ||= new THREE.RawShaderMaterial({ uniforms, vertexShader: VS,
      fragmentShader: `#define CLOSE_BY ${close}\n` + SKY_LIB + Land.FRAGMENT,
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true });
    let dataReady = false;
    function makeData() {   // the noise and the shape of the land; made again when a lost context comes back
      dataReady = true;
      const N = 256, v = new Uint8Array(N * N), px = new Uint8Array(N * N * 4);
      let h = 1234567;
      for (let i = 0; i < v.length; i++) { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9E3779B9 | 0; v[i] = (h ^ (h >>> 13)) >>> 24; }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        px[(y * N + x) * 4] = v[((y + 239) & 255) * N + ((x + 37) & 255)];
        px[(y * N + x) * 4 + 1] = v[y * N + x];
      }
      const put = (holder, w, hh, internal, type, data, f, wrap) => {
        renderer.properties.remove(holder);
        const tex = rawTexture(holder, w, hh, internal, f);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
        unpackPlain();
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, hh, gl.RGBA, type, data);
        return tex;
      };
      put(uniforms.uNoise.value, N, N, gl.RGBA8, gl.UNSIGNED_BYTE, px, gl.LINEAR, gl.REPEAT);
      put(uniforms.uGroundTex.value, Land.GW, 2, gl.RGBA32F, gl.FLOAT, Land.ground, gl.NEAREST, gl.CLAMP_TO_EDGE);
      put(uniforms.uTreeTex.value, Land.CELLS, Land.ROWS, gl.RGBA32F, gl.FLOAT, Land.trees, gl.NEAREST, gl.CLAMP_TO_EDGE);
    }

    // Phones drop the WebGL context when memory runs short (or the tab sits in the background).
    // Ask for it back, keep the decoded map, and upload it again once the context returns.
    let lost = false;
    const listeners = { lost: [], restored: [], tile: [] };
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();   // allows the browser to restore the context
      lost = true;
      listeners.lost.forEach(fn => fn());
    });
    canvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      const texture = uniforms.uSky.value;
      if (texture) texture.needsUpdate = true;
      auroraTarget.dispose();
      for (const t of [picture, mirror, landLayer, airMap, ...blooms]) t.dispose();
      fresh = 0;
      dataReady = false;
      impact.reset();
      // the old GL objects are gone: start empty; tiles are fetched again (from the cache) as needed
      if (tiles?.gpu) { tiles.gpu = false; tiles.entries.clear(); tiles.uploads = []; for (let i = 0; i < MAX_LEVELS; i++) uniforms['uTileGrid' + i].value[3] = 0; }
      listeners.restored.forEach(fn => fn());
    });

    async function load(url) {
      const img = await decode(url);
      const texture = new THREE.Texture(img);
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.anisotropy = Math.min(phone ? 3 : 8, renderer.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
      try {
        renderer.initTexture(texture);
        const gl = renderer.getContext();
        const error = gl.getError();
        if (error !== gl.NO_ERROR) throw new Error(`Sky texture upload failed (${error})`);
      } catch (error) {
        texture.dispose();
        img.close?.();
        throw error;
      }
      const previous = uniforms.uSky.value;
      uniforms.uSky.value = texture;
      uniforms.uHasTex.value = 1;
      previous?.dispose();
      previous?.image.close?.();
    }

    // ---- High-resolution tiles ("supermax"): maps too big for one texture (32K, 64K), cut into
    // tiles by tools/slice_starmap.py. Only the tiles in view are fetched, once zoomed in far
    // enough to need them, into one fixed atlas of slots shared by all levels; the least recently
    // seen give way. The atlas and the slot lookups are raw WebGL textures handed to three.js.
    const MAX_LEVELS = 2;
    uniforms.uTiles = { value: new THREE.Texture() };
    uniforms.uTileAtlas = { value: [1, 1, 1, 1] };   // plain arrays: this three.js build has no Vector4
    for (let i = 0; i < MAX_LEVELS; i++) {
      uniforms['uTileMap' + i] = { value: new THREE.Texture() };
      uniforms['uTileGrid' + i] = { value: [1, 1, 1, 0] };
    }
    let tiles = null;   // { levels, slotPx, tile, maxGrid, grid, slots, gpu, entries, free, uploads, inflight, atlasTex, wanted }
    let tileGen = 0;
    const gl = renderer.getContext();
    const LEVEL_KEY = 1 << 20;   // entry key = level * LEVEL_KEY + row * cols + col

    function rawTexture(holder, width, height, format, filter) {
      const tex = gl.createTexture();
      renderer.state.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const props = renderer.properties.get(holder);
      props.__webglTexture = tex;
      props.__webglInit = true;
      return tex;
    }
    function unpackPlain() {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    }
    // Slots for the tiles that can be in view on this canvas. Tiles fade in only once a tile pixel
    // covers half a screen pixel or more, so a tile spans at least tile/2 screen pixels: a screen
    // W wide holds at most ceil(W / span) + 1 of them across. A quarter more for the coarser level
    // (its tiles cover four times the sky) that stands in while the finer one loads.
    function gridFor(w, h) {
      const span = tiles.tile / 2;
      let need = (Math.ceil(w / span) + 1) * (Math.ceil(h / span) + 1);
      if (tiles.levels.length > 1) need = Math.ceil(need * 1.25);
      need = Math.min(need, 255, tiles.maxGrid * tiles.maxGrid);   // the lookup stores 1 + slot in a byte
      const across = Math.min(tiles.maxGrid, Math.ceil(Math.sqrt(need)));
      return { across, down: Math.ceil(need / across) };
    }
    // Create the GPU side for a grid of slots; all slots start empty. Run the first time tiles
    // are needed, when the canvas grows past what the atlas holds, and after the context comes back.
    function initTileGL(grid) {
      releaseTileGL();
      tileGen++;
      tiles.grid = grid;
      tiles.slots = grid.across * grid.down;
      tiles.atlasTex = rawTexture(uniforms.uTiles.value, grid.across * tiles.slotPx, grid.down * tiles.slotPx, gl.SRGB8_ALPHA8, gl.LINEAR);
      tiles.levels.forEach((lv, i) => {
        lv.mapTex = rawTexture(uniforms['uTileMap' + i].value, lv.cols, lv.rows, gl.R8, gl.NEAREST);
        lv.map.fill(0);
        lv.mapDirty = true;
        uniforms['uTileGrid' + i].value = [lv.cols, lv.rows, lv.width, 1];
      });
      uniforms.uTileAtlas.value = [grid.across, grid.down, tiles.slotPx, tiles.tile];
      tiles.entries.clear();
      tiles.free = Array.from({ length: tiles.slots }, (_, i) => tiles.slots - 1 - i);
      tiles.uploads = [];
      tiles.inflight = 0;
      tiles.gpu = true;
    }
    // Free the GPU side (if any); the tile set stays configured and can create it again.
    function releaseTileGL() {
      if (!tiles || !tiles.gpu) return;
      if (!lost && !gl.isContextLost()) {
        gl.deleteTexture(tiles.atlasTex);
        tiles.levels.forEach(lv => gl.deleteTexture(lv.mapTex));
      }
      for (const name of ['uTiles', ...Array.from({ length: MAX_LEVELS }, (_, i) => 'uTileMap' + i)]) {
        renderer.properties.remove(uniforms[name].value);
        uniforms[name].value = new THREE.Texture();
      }
      for (let i = 0; i < MAX_LEVELS; i++) uniforms['uTileGrid' + i].value[3] = 0;
      for (const t of tiles.uploads) t.img.close?.();
      tiles.uploads = [];
      tiles.entries.clear();
      tiles.gpu = false;
      tileGen++;
    }
    function dropTileGL() {
      releaseTileGL();
      tiles = null;
      tileGen++;
    }

    // bases: folders made by slice_starmap.py (each with tiles.json), coarse to fine, all with the
    // same tile size; empty or null turns tiles off. Levels that fail to load are left out.
    // Nothing goes to the GPU until the view is zoomed in far enough to need a tile.
    async function setTiles(bases) {
      dropTileGL();
      bases = (bases || []).slice(0, MAX_LEVELS);
      const infos = (await Promise.all(bases.map(base => fetch(base + '/tiles.json')
        .then(r => r.ok ? r.json() : null).then(info => info && { base, ...info }).catch(() => null)))).filter(Boolean);
      if (!infos.length) return false;
      const slotPx = infos[0].tile + 2 * infos[0].pad;
      const levels = infos.filter(info => info.tile + 2 * info.pad === slotPx && info.cols * info.rows < LEVEL_KEY);
      const maxGrid = Math.min(15, Math.floor(renderer.capabilities.maxTextureSize / slotPx));
      if (maxGrid < 3) return false;
      dropTileGL();   // in case two calls overlapped
      tiles = { levels: levels.map(lv => ({ ...lv, map: new Uint8Array(lv.cols * lv.rows) })),
        slotPx, tile: levels[0].tile, maxGrid, grid: null, slots: 0, gpu: false,
        entries: new Map(), uploads: [], free: [], inflight: 0, wanted: [] };
      return true;
    }

    // Which tiles of each level cover the screen: coarse levels first (they fill in quickly and
    // stand in while finer tiles load), and within a level nearest the centre first.
    // Mirrors the shader's mapping.
    function visibleTiles(u) {
      const w = canvas.width, h = canvas.height;
      const sl = Math.sin(u.lat), cl = Math.cos(u.lat);
      const nx = 24, ny = Math.max(6, Math.round(24 * h / w));
      const cells = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const sx = (i / nx - 0.5) * w / u.focal, sy = (j / ny - 0.5) * h / u.focal;
        const r = Math.hypot(sx, sy), theta = u.curve > 1e-4 ? Math.atan(u.curve * r) / u.curve : r;
        if (theta > Math.PI) continue;
        const c = Math.cos(theta), q = r > 1e-9 ? Math.sin(theta) / r : 1;
        const [dx, dy, dz] = [0, 1, 2].map(i => u.F[i] * c + (u.R[i] * sx + u.U[i] * sy) * q);
        if (u.land && dz < -0.02) continue;   // below the horizon: the ground covers it
        const dec = Math.asin(Math.max(-1, Math.min(1, sl * dz + cl * dy)));
        const ra = u.lst - Math.atan2(-dx, cl * dz - sl * dy);
        let mu = 0.5 - ra / (2 * Math.PI); mu -= Math.floor(mu);
        cells.push([mu, 0.5 - dec / Math.PI, Math.hypot(sx, sy)]);
      }
      const out = [];
      tiles.levels.forEach((lv, level) => {
        // map pixels per screen pixel along the celestial equator; the shader fades tiles in below 2
        if (lv.width / (2 * Math.PI * u.focal) >= 2) return;
        const found = new Map();
        for (const [mu, mv, dist] of cells) {
          const col = Math.min(lv.cols - 1, Math.floor(mu * lv.cols));
          const row = Math.min(lv.rows - 1, Math.max(0, Math.floor(mv * lv.rows)));
          const key = level * LEVEL_KEY + row * lv.cols + col;
          if (!found.has(key) || found.get(key) > dist) found.set(key, dist);
        }
        out.push(...[...found].sort((a, b) => a[1] - b[1]).map(e => e[0]));
      });
      return out;
    }

    function fetchTile(key, now, wanted) {
      let slot = tiles.free.pop();
      if (slot === undefined) {   // evict the least recently seen tile that is not in view
        let oldest = null;
        for (const [k, e] of tiles.entries) if (e.ready && !wanted.has(k) && (!oldest || e.seen < oldest[1].seen)) oldest = [k, e];
        if (!oldest) return false;
        setSlot(oldest[0], 0);
        tiles.entries.delete(oldest[0]);
        slot = oldest[1].slot;
      }
      const entry = { slot, ready: false, seen: now };
      tiles.entries.set(key, entry);
      tiles.inflight++;
      const lv = tiles.levels[Math.floor(key / LEVEL_KEY)], cell = key % LEVEL_KEY;
      const gen = tileGen, row = Math.floor(cell / lv.cols), col = cell % lv.cols;
      decode(`${lv.base}/${row}_${col}.jpg`).then(img => {
        if (gen !== tileGen) { img.close?.(); return; }
        tiles.inflight--;
        tiles.uploads.push({ key, entry, img });
        listeners.tile.forEach(fn => fn());
      }, err => {
        if (gen !== tileGen) return;
        tiles.inflight--;
        tiles.entries.delete(key);
        tiles.free.push(slot);
        console.warn('Star map tile unavailable', err);
      });
      return true;
    }
    function setSlot(key, value) {
      const lv = tiles.levels[Math.floor(key / LEVEL_KEY)];
      lv.map[key % LEVEL_KEY] = value;
      lv.mapDirty = true;
    }

    function updateTiles(u) {
      if (!tiles) return;
      let list = visibleTiles(u);
      const now = performance.now();
      if (!list.length) {
        // Not zoomed in: no GPU memory used. After zooming back out, the atlas is kept for a
        // while (zooming in again is instant), then freed.
        tiles.wanted = [];
        if (!tiles.gpu) return;
        tiles.idleSince ||= now;
        if (now - tiles.idleSince > 30000) { releaseTileGL(); return; }
      } else tiles.idleSince = 0;
      const grid = gridFor(canvas.width, canvas.height);
      if (!tiles.gpu || grid.across * grid.down > tiles.slots) initTileGL(grid);   // first deep zoom, or a bigger canvas
      list = list.slice(0, tiles.slots);
      // upload a couple of finished tiles per frame, so a burst of arrivals doesn't stall one frame
      for (let n = 0; n < 2 && tiles.uploads.length; n++) {
        const { key, entry, img } = tiles.uploads.shift();
        if (tiles.entries.get(key) !== entry) { img.close?.(); continue; }
        const sx = entry.slot % tiles.grid.across, sy = Math.floor(entry.slot / tiles.grid.across);
        renderer.state.bindTexture(gl.TEXTURE_2D, tiles.atlasTex);
        unpackPlain();
        gl.texSubImage2D(gl.TEXTURE_2D, 0, sx * tiles.slotPx, sy * tiles.slotPx, gl.RGBA, gl.UNSIGNED_BYTE, img);
        img.close?.();
        entry.ready = true;
        setSlot(key, entry.slot + 1);
      }
      if (tiles.uploads.length) listeners.tile.forEach(fn => fn());
      tiles.wanted = list;
      const wanted = new Set(list);
      for (const key of list) {
        const e = tiles.entries.get(key);
        if (e) { e.seen = now; continue; }
        if (tiles.inflight >= 6 || !fetchTile(key, now, wanted)) break;
      }
      for (const lv of tiles.levels) {
        if (!lv.mapDirty) continue;
        renderer.state.bindTexture(gl.TEXTURE_2D, lv.mapTex);
        unpackPlain();
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, lv.cols, lv.rows, gl.RED, gl.UNSIGNED_BYTE, lv.map);
        lv.mapDirty = false;
      }
    }

    // Draw one full-screen step into a target (null = the screen), over what is there or in its place.
    function step(mat, into) {
      renderer.setRenderTarget(into);
      mesh.material = mat;
      renderer.render(scene, camera);
      mesh.material = material;
    }
    // How much to spend, from the lightest to the richest. size: scale of the picture; cloud: pixels for
    // smoke and dust; steps: how finely those are sampled; every: the land and the clouds are redrawn
    // once in so many frames while you hold still (the sky, meteors and fireball always are); ripple:
    // samples per reflection; halo: whether the bloom starts at half size (else at a quarter).
    const phone = matchMedia('(pointer: coarse)').matches;
    const LEVELS = [
      { size: 0.50, cloud: 60e3, steps: 0.55, every: 3, ripple: 1, halo: false },
      { size: 0.62, cloud: 110e3, steps: 0.7, every: 2, ripple: 1, halo: false },
      { size: 0.80, cloud: 180e3, steps: 0.8, every: 2, ripple: 2, halo: false },
      { size: 1, cloud: 300e3, steps: 1, every: 2, ripple: 2, halo: false },
      { size: 1, cloud: 640e3, steps: 1, every: 1, ripple: 3, halo: true },
      { size: 1, cloud: 1.5e6, steps: 1.7, every: 1, ripple: 5, halo: true },
      { size: 1.5, cloud: 2.4e6, steps: 2, every: 1, ripple: 5, halo: true },   // finer than the screen, for clean edges
    ];
    // The level follows the measured frame rate: down when frames come late, up again when there is
    // room. Plain skies and impacts each keep their own.
    const ceiling = () => phone ? 4 : (window.devicePixelRatio || 1) < 1.5 ? 6 : 5;
    const gear = { plain: { level: phone ? 3 : 4, top: 9 }, impact: { level: phone ? 2 : 4, top: 9 } };
    let pace = 16.7, auto = true, lastFrame = 0, times = [], calm = 0, tried = null, mode = 'plain', rest = 0;
    function watchSpeed(impactOn) {
      const t = performance.now(), ms = t - lastFrame, was = mode;
      if (ms < 1000) pace += (ms - pace) * 0.05;
      lastFrame = t; mode = impactOn ? 'impact' : 'plain';
      if (mode !== was) { times = []; calm = 0; tried = null; rest = 12; }   // the first frames also build shaders
      if (!auto || document.hidden || ms > 1000) return;
      if (rest > 0) { rest--; return; }
      times.push(ms);
      const late = times.length >= 8 && times.reduce((a, b) => a + b) > 900;    // really slow: don't wait for a full count
      if (times.length < 30 && !late) return;
      const typical = times.slice().sort((a, b) => a - b)[times.length >> 1], g = gear[mode];
      times = [];
      const go = (level, why) => { tried = { from: g.level, ms: typical, why }; g.level = level; rest = 6; calm = 0; };
      if (tried?.why === 'down' && tried.ms > 21 && typical > tried.ms * 0.93) {
        // Lighter but no faster: something else sets the pace (a battery saver, say). Take it back and stay.
        g.level = tried.from; g.still = true; tried = null; return;
      }
      if (typical > 22 && !g.still) {
        if (tried?.why === 'up') g.top = tried.from;          // that was too much; don't try it again
        if (g.level > 0) go(Math.max(0, g.level - (typical > 45 ? 2 : 1)), 'down');
        return;
      }
      tried = null;
      if (typical < 18.5 && ++calm >= 5 && g.level < Math.min(ceiling(), g.top)) go(g.level + 1, 'up');
    }
    let fresh = 0, seenView = '';   // frames the land layer is still good for
    function render(u) {
      if (lost) return;
      watchSpeed(!!u.impact);
      const now = LEVELS[Math.min(gear[mode].level, LEVELS.length - 1)];
      if (!dataReady) makeData();
      updateTiles(u);
      if (screen.x !== canvas.width || screen.y !== canvas.height) {
        screen.set(canvas.width, canvas.height);
        renderer.setSize(screen.x, screen.y, false);
      }
      const big = now.size > 1 ? Math.min(now.size, Math.sqrt(7e6 / (screen.x * screen.y))) : now.size, size1 = Math.max(Math.min(1, now.size), big);
      const w = Math.max(2, Math.round(screen.x * size1)), h = Math.max(2, Math.round(screen.y * size1));
      const size = uniforms.uRes.value.set(w, h), scale = h / screen.y;
      picture.setSize(w, h);
      for (const { key, uniform } of bindings) uniform.value = u[key];
      uniforms.uFocal.value = u.focal * scale;
      uniforms.uRipple.value = now.ripple;
      renderer.autoClear = false;
      // While you look around everything is redrawn; holding still, the slow parts may take turns.
      const view = [w, h, u.focal, u.curve, u.land, u.scene, ...u.F].join();
      const held = view === seenView;
      seenView = view;
      if (!held || fresh <= 0) fresh = now.every;
      fresh--;
      const redraw = now.every === 1 || !held || fresh === now.every - 1;

      step(airMaterial, airMap);
      if (u.auroraVisibility > 0) {
        const passSize = uniforms.uPassSize.value;
        passSize.set(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
        auroraTarget.setSize(passSize.x, passSize.y);
        step(auroraMaterial, auroraTarget);
      }
      step(material, picture);
      // the clouds go in the frames between those of the land
      if (u.impact) impact.render(u.impact, picture, step, now, now.every === 1 || !held || fresh === 0);
      renderer.setRenderTarget(picture);
      meteors.render(u.width, u.height);

      const shrink = (from, fw, fh, into, mat = halve, by = 1) => {
        into.setSize(Math.max(1, fw >> by), Math.max(1, fh >> by));
        mat.uniforms.uFrom.value = from.texture;
        mat.uniforms.uStep.value.set(1 / fw, 1 / fh);
        step(mat, into);
      };
      if (u.land) {
        if (redraw && !u.scene[0] && !u.scene[1]) {          // ice and desert mirror nothing
          if (now.halo) shrink(picture, w, h, mirror); else shrink(picture, w, h, mirror, quarter, 2);
        }
        const mat = landMaterial(u.near[3] > 0 || u.wood[2] > 0 || u.wave[3] > 0 ? 1 : 0);
        if (now.every === 1) step(mat, picture);
        else {
          if (redraw) {
            landLayer.setSize(w, h);
            renderer.setRenderTarget(landLayer);
            renderer.setClearAlpha(0);
            renderer.clear(true, false, false);
            step(mat, landLayer);
          }
          lay.uniforms.uFrom.value = landLayer.texture;
          lay.uniforms.uInto.value.set(1 / w, 1 / h);
          step(lay, picture);
        }
      }
      let from = picture, fw = w, fh = h;
      const glows = now.halo ? blooms : blooms.slice(1);
      for (const b of glows) {
        const by = b === blooms[1] && !now.halo ? 2 : 1;
        shrink(from, fw, fh, b, by === 2 ? quarter : halve, by);
        from = b; fw = Math.max(1, fw >> by); fh = Math.max(1, fh >> by);
      }
      for (let i = glows.length - 1; i > 0; i--) {
        const a = glows[i], b = glows[i - 1];
        spread.uniforms.uFrom.value = a.texture;
        spread.uniforms.uStep.value.set(1 / a.width, 1 / a.height);
        spread.uniforms.uInto.value.set(1 / b.width, 1 / b.height);
        step(spread, b);
      }
      const f = film.uniforms;
      f.uFrom.value = picture.texture; f.uBloom.value = glows[0].texture;
      f.uInto.value.set(1 / screen.x, 1 / screen.y);
      f.uTime.value = performance.now() / 1000;
      f.uBloomGain.value = now.halo ? 0.035 : 0.042; f.uFilm.value = u.film; f.uGrain.value = u.grain;
      step(film, null);
    }
    const screen = new THREE.Vector2();
    const meteors = createMeteorPass(renderer, camera, uniforms);
    const impact = createImpactPass(renderer, uniforms, SKY_LIB);

    return {
      maxTexture: renderer.capabilities.maxTextureSize,
      load, render, setTiles, meteors,
      // how richly it is drawn now, 0 (lightest) to 6; setting it stops the automatic choice
      get fps() { return Math.round(1000 / pace); },
      get quality() { return gear[mode].level; },
      set quality(q) { gear.plain.level = gear.impact.level = q; auto = false; },
      // high-resolution tiles: map width (0 = off), tiles in view and how many of them have loaded
      get tileInfo() {
        if (!tiles) return { width: 0, wanted: 0, ready: 0 };
        // the finest level in view, and how many of all the tiles in view have loaded
        const top = tiles.wanted.length ? Math.floor(Math.max(...tiles.wanted) / LEVEL_KEY) : 0;
        return { width: tiles.levels[top].width, wanted: tiles.wanted.length,
          ready: tiles.wanted.filter(k => tiles.entries.get(k)?.ready).length };
      },
      // also catch a context that died without an event (seen after app switches on phones)
      get lost() { return lost || renderer.getContext().isContextLost(); },
      dispose() { try { renderer.dispose(); } catch (e) { /* context already gone */ } },
      on(event, fn) { listeners[event]?.push(fn); },
      get textureSize() { return uniforms.uSky.value?.image.width || 0; }
    };
  };
})();
