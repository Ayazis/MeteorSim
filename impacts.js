// Famous impacts: replays of notable bolides and crater-forming impacts, from the ground.
//
// With WebGL each one plays in 3D at its own place, date and time of day: SCENES says where you stand,
// which way you look and how the body came in, and direct() turns the clock into what impact-pass.js
// draws (smoke trail, fireball, clouds, falling ejecta) and into the light on sky and land.
// Without WebGL a simpler 2D version plays on an overlay canvas (#impacts) over your own view.
(() => {
  'use strict';
  const DEG = Math.PI / 180;
  const C_SOUND = 0.32; // km/s, rough mean over the path from burst to ground

  // obsKm: where the replay puts you (horizontal distance to burst/impact point).
  // altKm: airburst / peak-brightness altitude (0 = ground impact). peakSun: peak brightness relative to the Sun.
  // dir: +1 enters from the left, -1 from the right. kind: 'air' | 'graze' | 'crater' | 'global'.
  const EVENTS = [
    {
      id: 'chelyabinsk', name: 'Chelyabinsk', when: '15 Feb 2013, 09:20 local', where: 'Chelyabinsk Oblast, Russia',
      kind: 'air', diam: '~19 m', mass: '~12,000 t', speed: '19.2 km/s', angle: 18, energy: '~500 kt TNT',
      outcome: 'Airburst at ~30 km altitude', effects: 'Shock wave shattered windows in ~7,200 buildings across six cities',
      toll: '~1,500 injured, mostly by flying glass; no deaths',
      note: 'The largest object known to have hit Earth since Tunguska, unseen until it arrived out of the dawn sky. For a moment it was about 30 times brighter than the Sun, and people walked to their windows to look, so the shock wave that came minutes later caught them there.',
      obsKm: 40, altKm: 30, peakSun: 30, dir: -1, dur: 6, frags: 9, shockS: 142, shake: 0.8,
    },
    {
      id: 'tunguska', name: 'Tunguska', when: '30 Jun 1908, ~07:17 local', where: 'Podkamennaya Tunguska, Siberia',
      kind: 'air', diam: '~50–60 m', mass: '~100,000 t', speed: '~15–30 km/s', angle: 35, energy: '~3–15 Mt TNT',
      outcome: 'Airburst at ~5–10 km altitude; no crater', effects: '~80 million trees flattened over 2,150 km²; seen and heard across Siberia',
      toll: 'Possibly 1–3 people; the area was almost uninhabited',
      note: 'The largest impact event in recorded history. At the trading post of Vanavara, 65 km away, a man was thrown from his porch and felt his shirt burning. Night skies over Europe glowed bright for days afterwards.',
      obsKm: 65, altKm: 8, peakSun: 300, dir: 1, dur: 5, frags: 4, shockS: 200, shake: 1,
    },
    {
      id: 'sikhote', name: 'Sikhote-Alin', when: '12 Feb 1947, 10:38 local', where: 'Primorsky Krai, Soviet Far East',
      kind: 'crater', diam: '~2–3 m (iron)', mass: '~70–100 t before entry; 23 t recovered', speed: '~14 km/s', angle: 41, energy: '~10 kt TNT (est.)',
      outcome: 'Broke up at ~5.6 km; a shower of iron', effects: 'Over 100 craters, the largest 26 m across, in a strewn field of 1.3 km²',
      toll: 'None',
      note: 'An iron meteorite that shattered in the air and rained down as thousands of pieces. A fireball brighter than the Sun was seen for 300 km and left a smoke trail that hung in the sky for hours. Many fragments still show the thumbprint-like scallops of ablation.',
      obsKm: 30, altKm: 5.6, peakSun: 3, dir: -1, dur: 5, frags: 14, shockS: 95, shake: 0.4,
    },
    {
      id: 'peekskill', name: 'Peekskill fireball', when: '9 Oct 1992, 19:48 local', where: 'Kentucky to New York, USA',
      kind: 'air', diam: '~1–2 m', mass: '~5–10 t before entry; 12.4 kg landed', speed: '14.7 km/s', angle: 3.4, energy: '~0.1–0.2 kt TNT (est.)',
      outcome: 'A 40 s, 700 km long fireball that broke into ~70 pieces', effects: 'One 12.4 kg stone hit a parked Chevrolet Malibu',
      toll: 'None — one dented car',
      note: 'Crossing several states on a Friday evening at a very shallow angle, it was filmed by at least 16 people at high-school football games: the first fireball recorded on video from so many sides. Its orbit was worked out from the footage.',
      obsKm: 120, altKm: 40, peakSun: 0.02, dir: 1, dur: 12, frags: 16, shockS: 0, shake: 0,
    },
    {
      id: 'carancas', name: 'Carancas', when: '15 Sep 2007, ~11:40 local', where: 'Near Lake Titicaca, Peru (3,800 m)',
      kind: 'crater', diam: '~1–2 m (stony)', mass: '~10 t before entry; ~3 t at impact', speed: '~12 km/s entry; ~3–6 km/s at impact', angle: 45, energy: '~1–3 t TNT at impact',
      outcome: 'Hit the ground intact: a 13.5 m crater', effects: 'Boiling groundwater filled the crater; locals reported nausea, likely from arsenic in the water vapour',
      toll: 'None',
      note: 'Stony meteorites this small normally break up and slow to free fall. Carancas survived nearly whole, perhaps helped by the thin air of the Altiplano, and blasted a crater that surprised meteoriticists.',
      obsKm: 1.5, altKm: 0, peakSun: 0.5, dir: 1, dur: 4, frags: 2, shockS: 5, shake: 0.35,
    },
    {
      id: 'graze', name: 'Great Daylight Fireball', when: '10 Aug 1972, 14:30 local', where: 'Utah, USA, to Alberta, Canada',
      kind: 'graze', diam: '~3–14 m', mass: '~1,000 t?', speed: '15 km/s', angle: 0, energy: 'Little deposited; it left again',
      outcome: 'Skimmed the atmosphere 57 km up, then went back to space', effects: 'Seen in daylight for ~100 s along 1,500 km; a sonic boom was heard',
      toll: 'None',
      note: 'An Earth-grazer: it dipped into the upper atmosphere over the Rockies and climbed back out, losing about a third of its mass. Had it come in a little steeper, it might have produced a Hiroshima-sized airburst.',
      obsKm: 200, altKm: 57, peakSun: 0.002, dir: 1, dur: 14, frags: 0, shockS: 0, shake: 0,
    },
    {
      id: 'barringer', name: 'Meteor Crater (Barringer)', when: '~50,000 years ago', where: 'Arizona, USA',
      kind: 'crater', diam: '~50 m (iron)', mass: '~300,000 t', speed: '~12–20 km/s', angle: 45, energy: '~10 Mt TNT',
      outcome: 'A crater 1.2 km wide and 170 m deep', effects: 'Winds of hundreds of km/h and fire within several km; ejecta blanket still visible',
      toll: 'Before people lived there; mammoths and ground sloths roamed the plain',
      note: 'The first crater proven to be from an impact, by Eugene Shoemaker in 1960, who found shocked minerals formed only at extreme pressures. Most of the iron vaporised or melted; fragments of the Canyon Diablo meteorite litter the surrounding desert.',
      obsKm: 25, altKm: 0, peakSun: 1000, dir: -1, dur: 3, frags: 3, shockS: 78, shake: 1, cloud: 1,
    },
    {
      id: 'popigai', name: 'Popigai', when: '~35.7 million years ago', where: 'Northern Siberia, Russia',
      kind: 'crater', diam: '~5–8 km', mass: '~10¹⁴ kg', speed: '~20 km/s', angle: 45, energy: '~10⁷ Mt TNT (est.)',
      outcome: 'A crater ~100 km wide', effects: 'Shock turned graphite in the target rocks into impact diamonds, now one of the largest diamond deposits known',
      toll: 'Regional devastation; no mass extinction',
      note: 'One of the largest craters on Earth, from the late Eocene. Its shock pressures were so high that graphite became diamond instantly across the impact zone. It happened around the same time as the Chesapeake Bay impact.',
      obsKm: 400, altKm: 0, peakSun: 1e5, dir: 1, dur: 2.5, frags: 0, shockS: 1250, shake: 1, cloud: 2, ejecta: 0.5,
    },
    {
      id: 'chicxulub', name: 'Chicxulub', when: '66.0 million years ago', where: 'Yucatán Peninsula, Mexico',
      kind: 'global', diam: '~10–15 km', mass: '~10¹⁵ kg', speed: '~20 km/s', angle: 60, energy: '~10⁸ Mt TNT (~4×10²³ J)',
      outcome: 'A crater ~180 km wide, now buried', effects: 'Global firestorms from re-entering ejecta, megatsunamis, years of darkness and cold',
      toll: '~75% of species, including all non-avian dinosaurs',
      note: 'An asteroid came in steeply from the northeast and hit shallow sea over sulphate-rich rock. Ejecta thrown above the atmosphere rained back worldwide within hours, heating the sky like an oven, and soot and sulphate aerosols then blocked sunlight for years.',
      obsKm: 1000, altKm: 0, peakSun: 1e6, dir: -1, dur: 2, frags: 0, shockS: 3100, shake: 1, cloud: 3, ejecta: 1,
    },
  ];

  // ---------------------------------------------------------------- the 3D scenes
  // Distances in km from where you stand: at(azimuth, distance, height).
  const at = (az, km, h) => [Math.sin(az * DEG) * km, Math.cos(az * DEG) * km, h];
  // Work back from the point of peak brightness P: the body flies toward `heading`, coming down at
  // `angle`. from/to: the heights where the drawn path begins and ends.
  function path(P, heading, angle, from, to) {
    const run = h => (h - P[2]) / Math.tan(angle * DEG), hx = Math.sin(heading * DEG), hy = Math.cos(heading * DEG);
    const p = h => [P[0] - hx * run(h), P[1] - hy * run(h), h];
    return { A: p(from), B: p(to), peak: (from - P[2]) / (from - to) };
  }
  // The ground (or a point `h` above it) at a distance: the Earth curves away below your horizon.
  function overHorizon(az, km, h = 0) {
    const R = 6371, a = km / R, p = at(az, (R + h) * Math.sin(a), (R + h) * Math.cos(a) - R);
    return { P: p, up: at(az, Math.sin(a), Math.cos(a)) };
  }
  // site; utc [y, m, d, h, min] or { day, sun: altitude, falling }; look: [azimuth, altitude, field of view];
  // near: what stands close by (kinds in land.js: 1 car, 2 cabin, 3 mud house, 4 mammoths, 5 sauropod), its direction,
  // distance in metres and heading; wood: single trees [azimuth, metres, height]; fells: the blast flattens the forest;
  // light: how hard it lights the scene at its peak (1 = like full daylight on the screen).
  const SCENES = {
    chelyabinsk: { site: { name: 'Chelyabinsk', lat: 55.16, lon: 61.40, tz: 6 }, utc: [2013, 2, 15, 3, 21], look: [172, 24, 96],
      near: { kind: 1, az: 188, m: 22, turn: 72, dry: 7, size: 10, paint: [0.20, 0.03, 0.025] }, wood: [[203, 38, 13], [150, 52, 16], [143, 60, 12], [222, 70, 17]], sound: { place: 'snow', effects: ['glass', 'alarm'], echoes: [[1.2, 0.5], [1.7, 0.35], [2.5, 0.3], [3.6, 0.2], [4.3, 0.22]] },
      ...path(at(181, 38, 30), 283, 18, 90, 15), light: 9, dur: 9, span: 0.05,
      trail: { w: 0.85, twin: 1, thick: 1.25, hot: 0.55, start: 0.18, spread: 0.13 }, land: { snow: 1, turn: 40 }, cirrus: 0.25,
      bits: { n: 9, from: 0.74, to: 0.86, lag: 0.55, drop: 5 } },
    tunguska: { site: { name: 'Vanavara, Siberia', lat: 60.34, lon: 102.28, tz: 7 }, utc: [1908, 6, 30, 0, 14], look: [350, 20, 100],
      near: { kind: 2, az: 9, m: 30, turn: 20, dry: 11, size: 12, paint: [0.20, 0.15, 0.11], lit: 0 }, wood: [[24, 42, 17], [318, 46, 19], [309, 60, 15], [33, 60, 20]], fells: true, sound: { place: 'forest', effects: ['trees'], echoes: [[1.4, 0.5], [2.3, 0.4], [3.8, 0.3]] },
      ...path(at(335, 65, 8.5), 300, 35, 88, 6), light: 24, dur: 6, span: 0.05,
      trail: { w: 0.75, twin: 0, thick: 1.1, hot: 0.5, start: 0.25, spread: 0.12 }, land: { turn: 225, mist: 0.6 }, cirrus: 0.45,
      bits: { n: 5, from: 0.86, to: 0.96, lag: 0.5, drop: 3 },
      cloud: { az: 335, km: 65, h0: 8.5, H: 21, R: 8.5, flat: 0.62, stem: 2.2, surge: 9, rise: 5.5, grow: 3.4, heat: 1.7, cool: 1.7, thick: 1.1, dust: [0.62, 0.58, 0.54] } },
    sikhote: { site: { name: 'Sikhote-Alin', lat: 46.16, lon: 134.30, tz: 10 }, utc: [1947, 2, 12, 0, 38], look: [62, 17, 96],
      near: { kind: 2, az: 83, m: 32, turn: 75, dry: 11, size: 12, paint: [0.19, 0.14, 0.10], lit: 0.15 }, wood: [[95, 44, 16], [36, 48, 18], [29, 62, 14], [101, 62, 19]], sound: { place: 'snow', effects: ['trees'], echoes: [[0.9, 0.5], [1.5, 0.45], [2.0, 0.4], [2.9, 0.35], [3.7, 0.3], [4.8, 0.25]] },
      ...path(at(80, 27, 5.8), 195, 41, 66, 0.5), light: 5, dur: 7, span: 0.05,
      trail: { w: 0.60, twin: 0, thick: 1.7, hot: 0.8, start: 0.10, spread: 0.22 }, smoke: [0.60, 0.53, 0.50], land: { snow: 1, turn: -55 }, cirrus: 0.15,
      bits: { n: 16, from: 0.72, to: 0.93, lag: 0.45, drop: 3.5 } },
    peekskill: { site: { name: 'Pennsylvania', lat: 41.6, lon: -76.5, tz: -4 }, utc: [1992, 10, 9, 23, 48], look: [178, 15, 104],
      near: { kind: 1, az: 195, m: 20, turn: 115, dry: 7, size: 10, paint: [0.24, 0.02, 0.02], lit: 0 }, wood: [[211, 40, 14], [148, 48, 16]], sound: { place: 'night' },
      A: [-250, -150, 52], B: [190, -70, 33], peak: 0.62, light: 0.75, dur: 15, tint: [0.75, 1.0, 0.80],
      trail: { w: 0.10, twin: 0, thick: 0.05, hot: 0.9, start: 0.1, spread: 0.5 }, land: { turn: 55, mist: 0.5 },
      bits: { n: 16, from: 0.30, to: 0.66, lag: 0.34, drop: 1.0, long: true } },
    carancas: { site: { name: 'Carancas, Altiplano', lat: -16.66, lon: -69.04, tz: -5 }, utc: [2007, 9, 15, 16, 40], look: [48, 23, 96],
      near: { kind: 3, az: 65, m: 27, turn: -30, dry: 9, size: 10, paint: [0.34, 0.22, 0.14], lit: 0 }, wood: [], sound: { place: 'desert', effects: ['sand'] },
      ...path(at(32, 1.5, 0), 262, 55, 55, 0), light: 3.5, dur: 5.5,
      trail: { w: 0.16, twin: 0, thick: 0.9, hot: 0.35, start: 0.2, spread: 0.3 }, land: { dry: 1, turn: 0 }, cirrus: 0.3,
      bits: { n: 2, from: 0.8, to: 0.9, lag: 0.4, drop: 1 },
      cloud: { az: 32, km: 1.5, H: 0.62, R: 0.21, flat: 0.95, stem: 0.10, surge: 0.42, rise: 4.0, grow: 5.0, heat: 0.75, cool: 0.35, thick: 0.95, curtain: [0.22, 0.17, 1.2], dust: [0.66, 0.53, 0.42] } },
    graze: { site: { name: 'Jackson Lake, Wyoming', lat: 43.86, lon: -110.68, tz: -6 }, utc: [1972, 8, 10, 20, 29], look: [272, 21, 104],
      near: { kind: 1, az: 289, m: 21, turn: 200, dry: 7, size: 10, paint: [0.06, 0.12, 0.17] }, wood: [[303, 40, 18], [238, 46, 20], [231, 58, 16]], sound: { place: 'forest' },
      A: [-70, -330, 70], B: [-95, 340, 66], sag: 11, peak: 0.52, light: 0.35, dur: 15, tint: [1.0, 0.97, 0.90],
      trail: { w: 0.34, twin: 0, thick: 0.42, hot: 0.5, start: 0.0, spread: 0.33 }, land: { turn: 135 }, cirrus: 0.2 },
    barringer: { site: { name: 'Arizona, 50,000 years ago', lat: 35.03, lon: -111.02, tz: -7 }, utc: { day: [2023, 10, 20], sun: 5, falling: true }, look: [316, 24, 100],
      near: { kind: 4, az: 336, m: 25, turn: 252, dry: 9, size: 12, paint: [0, 0, 0] }, wood: [], sound: { place: 'mammoths', effects: ['sand', 'beasts'], echoes: [[1.3, 0.6], [2.6, 0.5], [4.4, 0.35]], quake: 0.7 },
      ...path(at(300, 25, 0), 215, 45, 80, 0), light: 32, dur: 4.5, span: 0.04,
      trail: { w: 0.9, twin: 0, thick: 1.2, hot: 0.5, start: 0.3, spread: 0.3 }, land: { dry: 1, turn: 0 }, cirrus: 0.4,
      cloud: { az: 300, km: 25, H: 13.5, R: 7.6, flat: 0.62, stem: 2.0, surge: 9.5, rise: 6.5, grow: 5, heat: 2.1, cool: 2.8, thick: 1.15, curtain: [6.5, 5.5, 2.6], dust: [0.70, 0.53, 0.40] } },
    popigai: { site: { name: 'Siberia, 35.7 million years ago', lat: 68.2, lon: 108.5, tz: 7 }, utc: { day: [2023, 4, 20], sun: -5.5, falling: true }, look: [28, 17, 98],
      near: null, wood: [[46, 34, 21], [52, 46, 24], [350, 44, 22], [342, 56, 18], [59, 62, 20]], fells: true, sound: { place: 'beasts', effects: ['trees'], echoes: [[1.6, 0.6], [3.1, 0.5], [5, 0.4]], quake: 1 },
      ...path(overHorizon(20, 400).P, 110, 45, 170, 0), light: 42, dur: 4, span: 0.05,
      trail: { w: 9, twin: 0, thick: 1.0, hot: 0.7, start: 0.35, spread: 0.3 }, land: { turn: -95, mist: 0.4 }, cirrus: 0.3,
      cloud: { az: 20, km: 400, H: 118, R: 92, flat: 0.60, stem: 30, surge: 120, rise: 7, grow: 6, heat: 2.4, cool: 6, thick: 1.1, curtain: [90, 85, 4.5], dust: [0.58, 0.47, 0.40] } },
    chicxulub: { site: { name: 'North America, 66 million years ago', lat: 29.5, lon: -95.5, tz: -6 }, utc: { day: [2023, 4, 20], sun: -3, falling: false }, look: [137, 18, 102],
      near: { kind: 5, az: 155, m: 50, turn: 72, dry: 15, size: 19, paint: [0, 0, 0] }, wood: [[168, 50, 20], [103, 58, 22], [97, 70, 18]], fells: true, sound: { place: 'beasts', effects: ['trees', 'beasts'], echoes: [[1.8, 0.7], [3.4, 0.6], [5.5, 0.5]], quake: 1, fire: 1 },
      ...path(overHorizon(134, 1000).P, 225, 60, 420, -60), light: 60, dur: 3.2, span: 0.05,
      trail: { w: 22, twin: 0, thick: 0.9, hot: 0.9, start: 0.35, spread: 0.3 }, land: { turn: 8, mist: 0.4 }, cirrus: 0.35,
      cloud: { az: 134, km: 1000, H: 330, R: 270, flat: 0.62, stem: 100, surge: 330, rise: 8, grow: 7, heat: 2.7, cool: 9, thick: 1.0, curtain: [300, 260, 6], dust: [0.52, 0.42, 0.36] } },
  };

  const k3 = v => Math.hypot(v[0], v[1]) || 1;
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  // The close-by set as land.js wants it. On a tall phone screen it moves toward the middle, into view.
  function stage(sc, upright) {
    const n = sc.near, toward = az => { const [look] = sc.look, off = ((az - look + 540) % 360) - 180; return upright ? look + off * 0.62 : az; };
    const wood = new Float32Array(24);
    (sc.wood || []).slice(0, 6).forEach(([az, m, h], i) => { const p = at(toward(az), m, 0); wood.set([p[0], p[1], h, i * 1.37 + 0.31], i * 4); });
    const p = n ? at(toward(n.az), n.m, 0) : [0, 0];
    return { near: [p[0], p[1], n ? (90 - n.turn) * DEG : 0, n ? n.kind : 0], nearB: [n?.dry || 0, n?.size || 1, 0, n?.lit || 0],
      paint: n?.paint || [0, 0, 0], wood, wave: [0, 1, 1e4, 0], waveB: [0, 28], az: n ? toward(n.az) * DEG : 0 };
  }
  const clamp01 = x => Math.min(1, Math.max(0, x));
  const ramp = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  function sceneTime(sc) {
    if (Array.isArray(sc.utc)) { const [y, m, d, h, mi] = sc.utc; return Date.UTC(y, m - 1, d, h, mi); }
    const { day: [y, m, d], sun, falling } = sc.utc, start = Date.UTC(y, m - 1, d) - sc.site.tz * 3600e3 + (falling ? 12 : 0) * 3600e3;
    let best = start, err = 1e9;   // the moment that half of the day when the Sun stands at that height
    for (let i = 0; i <= 240; i++) {
      const ms = start + i * 180e3, e = Math.abs(MS().sunAltAt(ms, sc.site.lat, sc.site.lon) - sun);
      if (e < err) { err = e; best = ms; }
    }
    return best;
  }
  const MS = () => window.MeteorSim;

  // Everything impact-pass.js needs at time t, plus the light it throws.
  function direct(c) {
    const { e, sc, t } = c, D = sc.dur, crash = !e.altKm, go = clamp01(t / D), after = t - D * (crash ? 1 : sc.peak);
    const where = s => { const p = mix(sc.A, sc.B, s); p[2] -= (sc.sag || 0) * 4 * s * (1 - s); return p; };
    // How bright the body burns along its path: slowly at first, then a steep rise to the peak.
    const x = go - sc.peak, w = sc.trail.spread;
    let burn = e.kind === 'graze' || sc.bits?.long
      ? Math.exp(-((x / (w * 1.1)) ** 2)) * (0.8 + 0.2 * Math.sin(t * 9) * Math.sin(t * 5.3))
      : x < 0 ? 0.02 + 0.98 * Math.pow(go / sc.peak, 7) + 0.25 * Math.exp(-(((x + w * 1.5) / (w * 0.3)) ** 2)) : Math.exp(-x / 0.028) + 0.10 * Math.exp(-x / 0.12);
    burn *= t < D ? ramp(0, 0.06, go) * (1 - ramp(0.94, 1, go) * (crash ? 0 : 1)) : 0;
    let flash = 0;
    if (sc.cloud && after > 0) flash = 1.15 * Math.exp(-after / (0.35 + 0.30 * sc.cloud.cool));
    const calm = reduced.matches ? 0.12 : 1;   // no bright flashes for those who asked for less motion
    const level = sc.light * (burn + flash) * calm;
    const head = where(go), tint = sc.tint || [1, 0.93, 0.80], warm = [1, 0.72, 0.42];
    const g = sc.cloud && overHorizon(sc.cloud.az, sc.cloud.km, sc.cloud.h0 || 0);
    const src = unit(flash > burn ? [g.P[0], g.P[1], Math.max(g.P[2], 0) + (sc.cloud.H || 0) * 0.15] : head);
    src[2] = Math.max(src[2], 0.02);
    const col = (flash > burn ? mix(warm, tint, clamp01(flash)) : tint).map(v => v * level);
    // Film exposure: the lens closes against the glare and opens again when it has gone.
    const want = 1 / (1 + 0.30 * level);
    c.film += (want - c.film) * (want < c.film ? 0.35 : 0.035);

    const st = { trail: go > 0, cloud: false };
    Object.assign(st, { A: sc.A, B: sc.B, go, age: t, span: D, sag: sc.sag || 0, start: sc.trail.start,
      peak: [sc.peak, w], trail: [sc.trail.w, sc.trail.twin, sc.trail.thick, sc.trail.hot], smoke: sc.smoke || [0.86, 0.85, 0.84],
      headPos: head, headLight: col.map(v => v * 2.2) });
    if (g && after > 0) {
      const k = sc.cloud, u = after, up = 1 - Math.exp(-u / k.rise), wide = 1 - Math.exp(-u / k.grow), h0 = k.h0 || 0;
      const ground = overHorizon(k.az, k.km), R = k.R * (0.16 + 0.84 * wide);
      const cur = k.curtain && Math.max(0, 1 - Math.exp(-u / k.curtain[2]));
      Object.assign(st, { cloud: true, G: ground.P, up: ground.up,
        cap: [h0 + (k.H - h0) * up + (h0 ? 0 : R * 0.25), R, k.stem * (h0 ? 0.25 + 0.75 * ramp(2, 9, u) : 0.35 + 0.65 * wide), k.surge * (0.12 + 0.88 * (1 - Math.exp(-u / (k.grow * 0.8))))],
        blast: [k.heat * Math.exp(-u / k.cool) * calm ** 0.5, k.thick, k.curtain ? k.curtain[0] * cur * (1 - ramp(6, 16, u)) : 0, k.curtain ? k.curtain[1] * (0.3 + 0.7 * cur) : 1],
        form: [k.flat, u, k.R * 0.36, ramp(0, 0.12, u)], dust: k.dust });
    }
    // the burning head, at full sharpness
    const back = where(Math.max(0, go - (sc.bits?.long || e.kind === 'graze' ? 0.05 : 0.06)));
    const km = Math.hypot(...head), big = 0.0011 + 0.0042 * Math.sqrt(clamp01(burn)) * Math.min(1.6, Math.log10(2 + sc.light));
    const lum = burn > 0 && head[2] > -2 ? 5 + 26 * burn * Math.min(4, sc.light) * calm : 0;
    Object.assign(st, { head: [lum * ramp(0, 0.05, go), big, 3.2 * ramp(0, 0.1, go) * (0.25 + burn) * (sc.bits?.long ? 1.4 : 1), t],
      headDir: unit(head), tailDir: unit(back), headCol: tint, tailCol: sc.tint ? mix(sc.tint, warm, 0.55) : [1, 0.60, 0.26] });
    // Fragments leave the body along the way, fall behind and below it, and burn out one by one.
    const bits = c.bits.fill(0), tails = c.bitTails.fill(0);
    if (sc.bits) for (let i = 0; i < Math.min(16, sc.bits.n); i++) {
      const [h1, h2, h3, h4, h5] = c.dice[i], b = sc.bits, born = b.from + (b.to - b.from) * h1, raw = t / D - born;
      if (raw <= 0) continue;
      const slow = b.lag * (0.25 + h2), s = born + raw * (1 - slow * Math.min(1, raw * 5)), life = b.long ? 0.55 + 0.3 * h5 : 0.10 + 0.22 * h5;
      const glow = (1 - raw / life) * ramp(0, 0.02, raw);
      if (glow <= 0) continue;
      const p = where(s), q = where(Math.max(born, s - (b.long ? 0.022 + 0.02 * h4 : 0.022) * (0.4 + h4)));
      const fall = b.drop * raw * raw * (b.long ? 6 : 30) * (0.4 + h3), side = (h4 - 0.5) * raw * km * (b.long ? 0.02 : 0.16);
      const across = unit([sc.B[1] - sc.A[1], sc.A[0] - sc.B[0], 0]);
      for (const [v, f] of [[p, 1], [q, 0.8]]) { v[0] += across[0] * side * f; v[1] += across[1] * side * f; v[2] -= fall * f - (h3 - 0.5) * raw * km * 0.05 * f; }
      if (p[2] < 0) continue;
      bits.set([...unit(p), (b.long ? 5 : 9) * glow * (0.3 + h3) * calm ** 0.5], i * 4);
      tails.set([...unit(q), 0.0005 + 0.0011 * h2], i * 4);
    }
    const fallout = (e.ejecta || 0) * ramp(4, 11, after);
    // one cone round everything that burns, so the rest of the picture can skip it
    const lit = [st.headDir, st.tailDir];
    for (let i = 0; i < 16; i++) if (bits[i * 4 + 3] > 0) lit.push([...bits.subarray(i * 4, i * 4 + 3)], [...tails.subarray(i * 4, i * 4 + 3)]);
    const aim = unit(lit.reduce((a, v) => a.map((x, i) => x + v[i]), [0, 0, 0]));
    st.focus = [...aim, lum > 0 || lit.length > 2 ? Math.cos(Math.min(3, Math.acos(Math.min(...lit.map(v => v[0] * aim[0] + v[1] * aim[1] + v[2] * aim[2]), 1)) + 14 * big + 0.02)) : 2];
    Object.assign(st, { bits, bitTails: tails, rain: [fallout, t, 0, 0],
      rainDir: g ? unit([g.P[0] / k3(g.P) * 0.34, g.P[1] / k3(g.P) * 0.34, 1]) : [0, 0, 1], glow: [0.30, 0.055, 0.014].map(v => v * fallout * 0.6) });
    // The blast on the ground: it crosses the last 600 m in four seconds and then blows on past.
    const set = c.set, togo = c.shockAt ? (c.shockAt - t) * 150 : 1e4, src2 = unit([sc.cloud ? g.P[0] : where(sc.peak)[0], sc.cloud ? g.P[1] : where(sc.peak)[1], 0]);
    const blows = c.shockAt && togo < 620 && togo > -1800;
    set.wave = [src2[0], src2[1], togo, blows ? Math.max(0.25, e.shake) * (reduced.matches ? 0.35 : 1) : 0];
    set.waveB = [sc.fells && c.shockAt ? ramp(2.7, 5.5, t - c.shockAt) : 0, blows ? 85 : 32];
    set.nearB[2] = sc.sound.effects?.includes('alarm') && c.shockAt && t > c.shockAt + 0.7 && t < c.shockAt + 14 ? (Math.sin(t * 9) > 0 ? 1 : 0) : 0;
    c.rep.close = set;
    c.rep.impact = st;
    c.rep.light = { dir: src, col: col.map((v, i) => v + fallout * [0.9, 0.22, 0.06][i]) };
    if (fallout > level) c.rep.light.dir = unit([src[0] * 0.3, src[1] * 0.3, 1]);
    c.rep.film = c.film;
    c.rep.pall = Math.min(0.82, (e.ejecta || 0) * ramp(5, 18, after) * 0.9);
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = id => document.getElementById(id);

  const sound = createImpactSound();

  // ---------------------------------------------------------------- canvas
  const cv = document.createElement('canvas');
  cv.id = 'impacts'; cv.setAttribute('aria-hidden', 'true');
  const sky = $('sky');
  (sky && sky.parentNode ? sky.parentNode.insertBefore(cv, sky.nextSibling) : document.body.appendChild(cv));
  let ctx = null;
  function initRenderer() {   // the 2D version, for when there is no WebGL
    if (ctx) return;
    ctx = cv.getContext('2d');
    resize();
  }
  function clear() {
    ctx?.clearRect(0, 0, cv.width, cv.height);
  }
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx?.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize); resize();

  // A replay is authored on the tangent plane of its opening view. Map pixels
  // between that fixed plane and the live camera by rotating their sightlines.
  function viewBasis(view) {
    const { yaw, pitch } = view;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    return [[cy,-sy,0], [sy*sp,cy*sp,-cp], [sy*cp,cy*cp,sp]];
  }
  function pixelProjection(from, to) {
    const source = viewBasis(from), target = viewBasis(to);
    const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
    const columns = source.map(axis => {
      const z = dot(axis,target[2]);
      return [dot(axis,target[0])*to.focal + z*to.width/2,
              dot(axis,target[1])*to.focal + z*to.height/2, z];
    });
    for (let i=0; i<3; i++) {
      columns[0][i] /= from.focal;
      columns[1][i] /= from.focal;
      columns[2][i] -= columns[0][i]*from.width/2 + columns[1][i]*from.height/2;
    }
    return columns.flat();
  }

  function horizonY() {
    const s = window.meteorSim, cam = s && s.cam;
    if (!cam) return H * 0.78;
    const focal = (Math.max(W, H) / 2) / Math.tan(cam.fov / 2);
    return H / 2 + Math.tan(cam.pitch) * focal;
  }
  function focalPx() {
    const cam = window.meteorSim && window.meteorSim.cam;
    return (Math.max(W, H) / 2) / Math.tan((cam ? cam.fov : 100 * DEG) / 2);
  }

  // ---------------------------------------------------------------- card
  const card = document.createElement('div');
  card.id = 'impactCard'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
  document.body.appendChild(card);
  const caption = document.createElement('div');
  caption.id = 'impactCaption'; caption.setAttribute('aria-live', 'polite');
  document.body.appendChild(caption);

  function renderCard(e) {
    const rows = [
      ['Date', e.when], ['Location', e.where], ['Diameter', e.diam], ['Mass', e.mass], ['Speed', e.speed],
      ['Entry angle', e.kind === 'graze' ? 'Grazing, ~0°' : `~${e.angle}° from horizontal`], ['Energy', e.energy],
      [e.altKm > 0 && e.kind !== 'crater' ? 'Airburst' : 'Result', e.outcome], ['Effects', e.effects], ['Casualties', e.toll],
    ];
    card.innerHTML = `<div class="ic-head"><div><div class="ic-kicker">Famous impacts</div><h2>${e.name}</h2></div>
      <div class="ic-tools">${sound.available ? '<button type="button" class="icon-btn" data-a="sound"></button>' : ''}
      <button type="button" class="icon-btn" data-a="close" aria-label="Close">&times;</button></div></div>
      <dl class="stats">${rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>
      <p class="note">${e.note}</p>
      <p class="ic-view">Seen from ${e.obsKm < 10 ? e.obsKm + ' km' : '~' + e.obsKm + ' km'} away${e.peakSun >= 1 ? `, peaking ~${fmtSun(e.peakSun)} brighter than the Sun` : ''}.</p>
      <div class="ic-actions"><button type="button" class="chip ic-more" data-a="details">Details</button><button type="button" class="chip" data-a="replay">Replay</button>
      <button type="button" class="chip" data-a="close">Close</button></div>`;
    card.classList.remove('open');
    card.hidden = false;
    soundButton();
  }
  function soundButton() {
    const b = card.querySelector('[data-a="sound"]');
    if (!b) return;
    b.title = sound.muted ? 'Turn the sound on (M)' : 'Turn the sound off (M)';
    b.setAttribute('aria-label', b.title);
    b.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>${sound.muted ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 010 6M18.3 6.5a8 8 0 010 11"/>'}</svg>`;
  }
  function toggleSound() { sound.muted = !sound.muted; soundButton(); }
  function fmtSun(x) { return x >= 1000 ? `10${sup(Math.round(Math.log10(x)))}×` : `${Math.round(x)}×`; }
  function sup(n) { return String(n).split('').map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]).join(''); }
  card.addEventListener('click', ev => {
    const a = ev.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'sound') toggleSound();
    else if (a.dataset.a === 'details') { card.classList.toggle('open'); a.textContent = card.classList.contains('open') ? 'Less' : 'Details'; }
    else if (a.dataset.a === 'replay' && cur) play(cur.e); else stop();
  });
  window.addEventListener('keydown', ev => { if (ev.key === 'Escape' && cur) stop(); else if (ev.key.toLowerCase() === 'm' && cur && !ev.target.closest?.('input, select')) toggleSound(); });

  // ---------------------------------------------------------------- panel list
  function buildList() {
    const box = $('impactList'); if (!box) return;
    box.innerHTML = '';
    for (const e of EVENTS) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.id = e.id;
      b.innerHTML = `<span>${e.name}</span><small>${e.when.replace(/,.*$/, '')}</small>`;
      b.addEventListener('click', () => play(e));
      box.appendChild(b);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildList); else buildList();

  // ---------------------------------------------------------------- simulation
  let cur = null, raf = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function play(e) {
    stop(true);
    const sc = SCENES[e.id];
    if (sc && MS().realSky) {
      const upright = window.innerHeight > window.innerWidth, [az, alt, fov] = sc.look;
      const rep = MS().beginReplay({ site: sc.site, ms: sceneTime(sc), land: sc.land, cirrus: sc.cirrus || 0,
        view: { yaw: az * DEG, pitch: (upright ? alt + 6 : alt) * DEG, fov: (upright ? Math.min(118, fov + 16) : fov) * DEG } });
      const crash = !e.altKm, bang = crash ? sc.dur : sc.dur * sc.peak, shockAt = e.shockS ? bang + Math.min(e.shockS, 9) : 0;
      const dice = Array.from({ length: 16 }, (_, i) => [1, 2, 3, 4, 5].map(k => { const v = Math.sin((i + 1) * 127.1 * k + k * 311.7) * 43758.5453; return v - Math.floor(v); }));
      cur = { e, sc, rep, real: true, t: 0, last: performance.now(), film: 1, dice, bits: new Float32Array(64), bitTails: new Float32Array(64), set: stage(sc, upright), from: Math.atan2(...(sc.cloud ? overHorizon(sc.cloud.az, sc.cloud.km).P : mix(sc.A, sc.B, sc.peak))),
        bang, shockAt, realShock: e.shockS, end: Math.max(sc.dur + 20, shockAt + 9) + (e.ejecta ? 14 : 0) };
      sound.start(sc.sound.place);
      show(e);
      return;
    }
    sound.start('forest');
    initRenderer();
    window.MeteorSim.limitFov?.(100);   // the replay is drawn on a flat view, so leave the all-sky one
    const hy = horizonY(), f = focalPx();
    // where the burst / impact appears: elevation from altitude and distance
    const elev = Math.atan2(e.altKm, e.obsKm);
    let bx = W * (0.5 + 0.12 * e.dir), by = Math.min(hy - Math.tan(elev) * f, H * 0.92);
    if (e.altKm === 0) by = hy - 2;
    by = Math.max(by, H * 0.12);
    // incoming direction on screen: comes down at the entry angle, compressed a little by perspective
    const a = Math.max(e.angle, 2) * DEG, L = Math.max(W, H) * (e.kind === 'graze' ? 1.4 : 0.9);
    const ux = e.dir * Math.cos(a), uy = Math.sin(a);
    let sx = bx - ux * L, sy = by - uy * L;
    if (e.kind === 'graze') { sx = e.dir > 0 ? -80 : W + 80; sy = by + H * 0.05; bx = W - sx; }
    // real shock delay is often minutes: replay time is compressed so the cinematic stays watchable
    const realShock = e.shockS;
    const shockAt = realShock ? e.dur + Math.min(realShock, 9) : 0;
    cur = {
      anchor: window.MeteorSim.getView(), e, t: 0, last: performance.now(), sx, sy, bx, by, hy, shockAt, realShock, smoke: [], sparks: [], frags: [],
      end: Math.max(e.dur + 14, shockAt + 6) + (e.ejecta ? 10 : 0), shaken: false,
    };
    show(e);
  }
  function show(e) {
    document.body.classList.add('impact-on');
    window.MeteorSim.setPanel?.(false);   // get the panel out of the way of the replay
    renderCard(e);
    caption.textContent = ''; caption.classList.remove('show');
    document.querySelectorAll('#impactList button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === e.id));
    raf = requestAnimationFrame(frame);
  }

  function stop(keep) {
    cancelAnimationFrame(raf); raf = 0;
    sound.stop();
    clear();
    document.documentElement.style.removeProperty('--impact-shake');
    cv.style.transform = ''; shake('');
    caption.classList.remove('show');
    if (!keep) {
      MS()?.endReplay?.();
      window.MeteorSim.limitFov?.(null);
      cur = null; card.hidden = true; document.body.classList.remove('impact-on');
      document.querySelectorAll('#impactList button').forEach(b => b.setAttribute('aria-pressed', 'false'));
    }
  }

  // the picture and the canvas over it move together
  function shake(tr) {
    for (const el of [sky, document.getElementById('skygl')]) if (el) el.style.transform = tr;
  }
  function say(text) { caption.textContent = text; caption.classList.add('show'); clearTimeout(say.timer); say.timer = setTimeout(() => caption.classList.remove('show'), 7000); }

  function frame(now) {
    const c = cur; if (!c) return;
    const dt = Math.min(0.05, (now - c.last) / 1000); c.last = now; c.t += dt;
    if (c.real) return frame3d(c);
    const e = c.e, t = c.t, D = e.dur;
    const flash = flashCurve(e,t);
    const view = window.MeteorSim.getView();
    let transform = '';
    {
      const [a,b,g,d,f,h,x,y,z] = pixelProjection(c.anchor,view);
      cv.style.transformOrigin = '0 0';
      cv.style.width = c.anchor.width + 'px';
      cv.style.height = c.anchor.height + 'px';
      cv.width !== Math.round(c.anchor.width*DPR) && (cv.width = Math.round(c.anchor.width*DPR));
      cv.height !== Math.round(c.anchor.height*DPR) && (cv.height = Math.round(c.anchor.height*DPR));
      ctx.setTransform(DPR,0,0,DPR,0,0);
      transform = 'matrix3d('+[a,b,0,g,d,f,0,h,0,0,1,0,x,y,0,z].join(',')+')';
      drawCanvas(c,dt,e,t,D,c.anchor.width,c.anchor.height);
    }

    // captions and the shock wave
    if (t >= D - 0.3) sound.hush();
    if (t >= D && !c.said) {
      c.said = true;
      if (e.kind === 'graze') say('It climbs back out of the atmosphere and returns to space.');
      else if (c.realShock) say(`Silence. The shock wave arrives after ${fmtDelay(c.realShock)}${c.realShock > 9 ? ' (shortened here)' : ''}.`);
      else say('Too far and too high: no shock wave reaches you, only a distant rumble at most.');
    }
    if (c.shockAt && t >= c.shockAt && !c.shaken) {
      c.shaken = true;
      sound.shock({ power: e.shake, az: window.MeteorSim.getView().yaw });
      say(`Shock wave: ${fmtDelay(c.realShock)} after the flash.` + (e.kind === 'global' ? ' Then ejecta begins raining back across the sky.' : ''));
    }
    const sk = c.shockAt && t >= c.shockAt ? Math.max(0, 1 - (t - c.shockAt) / 2.2) * e.shake : 0;
    if (!reduced.matches && sk > 0) {
      const a = 14 * sk;
      const tr = `translate(${rnd(-a, a).toFixed(1)}px, ${rnd(-a, a).toFixed(1)}px)`;
      transform = tr + ' ' + transform; shake(tr);
    } else shake('');
    cv.style.transform = transform;
    if (reduced.matches && sk > 0.3) { ctx.fillStyle = `rgba(255,255,255,${0.06 * sk})`; ctx.fillRect(0, 0, W, H); }

    if (t > c.end) { window.MeteorSim.limitFov?.(null); caption.classList.remove('show'); clear(); cv.style.transform = ''; shake(''); raf = 0; return; }
    raf = requestAnimationFrame(frame);
  }

  // One moment of a 3D replay. The sky renderer draws it; here only the script: light, captions, shock.
  function frame3d(c) {
    const { e, t } = c;
    direct(c);
    const s = c.sc.sound;
    sound.look(MS().getView().yaw);
    if (t >= c.bang - 0.3) sound.hush();
    if (s.quake && t >= c.bang + 2.2 && !c.quaked) { c.quaked = true; sound.quake(s.quake, c.from); }
    if (s.fire && t >= c.bang + 5) sound.fire(s.fire);
    if (c.shockAt && t >= c.shockAt && !c.shaken) sound.shock({ power: e.shake, az: c.from, echoes: s.echoes, effects: s.effects, thing: c.set.az });
    if (t >= c.bang + 1.2 && !c.said) {
      c.said = true;
      if (e.kind === 'graze') say('It climbs back out of the atmosphere and returns to space.');
      else if (c.realShock) say(`Silence. The shock wave arrives after ${fmtDelay(c.realShock)}${c.realShock > 9 ? ' (shortened here)' : ''}.`);
      else say('Too far and too high: no shock wave reaches you, only a distant rumble at most.');
    }
    if (c.shockAt && t >= c.shockAt && !c.shaken) {
      c.shaken = true;
      say(`Shock wave: ${fmtDelay(c.realShock)} after the flash.` + (e.kind === 'global' ? ' Ejecta is raining back across the whole sky.' : ''));
    }
    const since = t - c.bang - 2.2;
    const k = (c.shockAt && t >= c.shockAt ? Math.exp(-(t - c.shockAt) * 1.1) * e.shake * 1.25 : 0)
      + (s.quake && since > 0 && since < 6 ? 0.16 * s.quake * Math.sin(since / 6 * Math.PI) : 0);
    if (!reduced.matches && k > 0.01) {
      const u = t * 38, a = 13 * k;
      shake(`translate(${(a * Math.sin(u) * Math.cos(u * 0.37)).toFixed(1)}px, ${(a * Math.cos(u * 1.21)).toFixed(1)}px) rotate(${(0.5 * k * Math.sin(u * 0.83)).toFixed(2)}deg) scale(${(1 + 0.05 * k).toFixed(3)})`);
    } else shake('');
    // The clouds stand still at the end; the scene stays until it is closed.
    if (t > c.end) { caption.classList.remove('show'); shake(''); raf = 0; return; }
    raf = requestAnimationFrame(frame);
  }

  function drawCanvas(c,dt,e,t,D,W,H) {
    ctx.clearRect(0, 0, W, H);

    // progress along the path: accelerating brightness, ending at burst/impact
    const p = Math.min(1, t / D);
    const ease = e.kind === 'graze' ? p : 1 - Math.pow(1 - p, 1.6);
    const hx = c.sx + (c.bx - c.sx) * ease;
    let hyy = c.sy + (c.by - c.sy) * ease;
    if (e.kind === 'graze') hyy = c.sy - Math.sin(p * Math.PI) * H * 0.12; // dips in and climbs out
    const alive = t < D;
    // brightness: magnitude grows exponentially toward the end (ablation rises as the air thickens)
    const peakLog = Math.log10(e.peakSun + 1e-4); // -4 .. 6
    const b = alive ? (e.kind === 'graze' ? Math.sin(p * Math.PI) : Math.pow(p, 3)) : 0;
    const headR = 3 + 10 * b * Math.max(0.3, (peakLog + 4) / 10);

    // smoke trail: deposited along the path, lingers, spreads and drifts with the wind
    if (alive) {
      for (let i = 0; i < 3; i++) c.smoke.push({ x: hx + rnd(-2, 2), y: hyy + rnd(-2, 2), r: 2 + b * 6, age: 0, hot: 1 });
      if (e.frags && p > 0.55 && Math.random() < e.frags * dt * 1.5) {
        c.frags.push({ x: hx, y: hyy, vx: (c.bx - c.sx) / D * rnd(0.6, 1.0) + rnd(-40, 40), vy: (c.by - c.sy) / D * rnd(0.6, 1.0) + rnd(-30, 30), life: rnd(0.4, 1.2), age: 0 });
      }
    }
    for (const s of c.smoke) { s.age += dt; s.r += dt * (4 + s.age * 0.6); s.x += dt * 6; s.y += dt * 1.5; s.hot = Math.max(0, 1 - s.age / 2.5); }
    while (c.smoke.length > 1400) c.smoke.shift();

    // the sky lightens with the fireball; the whole landscape lights up for the brightest
    const flashI = flashCurve(e, t);
    if (flashI > 0.001) {
      ctx.fillStyle = `rgba(255, 246, 225, ${Math.min(0.92, flashI)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // darkening and ejecta glow (Popigai, Chicxulub)
    if (e.ejecta && t > D) {
      const k = Math.min(1, (t - D - 2) / 8) * e.ejecta;
      if (k > 0) {
        const g = ctx.createLinearGradient(0, 0, 0, c.hy);
        g.addColorStop(0, `rgba(120, 25, 10, ${0.55 * k})`); g.addColorStop(1, `rgba(255, 90, 30, ${0.45 * k})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, c.hy + 4);
        // re-entering ejecta: countless short glowing streaks across the whole sky
        const n = Math.round(160 * k * dt * 60 / 4);
        for (let i = 0; i < n; i++) c.sparks.push({ x: rnd(-50, W + 50), y: rnd(-40, c.hy * 0.7), vx: rnd(-120, 120), vy: rnd(140, 320), age: 0, life: rnd(0.4, 1.1) });
      }
    }

    // smoke (drawn dark-lit by the fireball while young)
    for (const s of c.smoke) {
      const fade = Math.max(0, 1 - s.age / 26);
      if (fade <= 0) continue;
      ctx.fillStyle = s.hot > 0.05
        ? `rgba(255, ${170 + 60 * s.hot | 0}, ${120 * s.hot | 0}, ${0.25 * s.hot * fade})`
        : `rgba(205, 200, 195, ${0.05 * fade * (flashI > 0.1 ? 2 : 1)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }

    // fragments
    ctx.globalCompositeOperation = 'lighter';
    for (const fr of c.frags) {
      fr.age += dt; if (fr.age > fr.life) continue;
      fr.x += fr.vx * dt; fr.y += fr.vy * dt;
      const k = 1 - fr.age / fr.life;
      glow(fr.x, fr.y, 2 + 6 * k, `rgba(255, 220, 160, ${0.8 * k})`);
      c.smoke.push({ x: fr.x, y: fr.y, r: 1.5, age: 0, hot: 0.6 });
    }
    // the bolide itself: a hot head with a short blazing tail
    if (alive) {
      const tl = 40 + 160 * b;
      const dx = c.bx - c.sx, dy = c.by - c.sy, dl = Math.hypot(dx, dy) || 1;
      const g = ctx.createLinearGradient(hx, hyy, hx - dx / dl * tl, hyy - dy / dl * tl);
      g.addColorStop(0, `rgba(255, 250, 235, ${0.4 + 0.6 * b})`); g.addColorStop(1, 'rgba(255, 140, 60, 0)');
      ctx.strokeStyle = g; ctx.lineWidth = headR * 0.9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hyy); ctx.lineTo(hx - dx / dl * tl, hyy - dy / dl * tl); ctx.stroke();
      glow(hx, hyy, headR * (3 + 4 * b), `rgba(255, 235, 200, ${0.25 + 0.6 * b})`);
      glow(hx, hyy, headR, 'rgba(255,255,255,1)');
    }
    // terminal burst
    if (t >= D && t < D + 3 && e.kind !== 'graze') {
      const k = 1 - (t - D) / 3;
      glow(c.bx, c.by, 30 + 260 * Math.max(0.2, (peakLog + 2) / 8) * (1 - k * 0.5), `rgba(255, 240, 210, ${0.9 * k})`);
    }
    // sparks
    for (const s of c.sparks) {
      s.age += dt; if (s.age > s.life) continue;
      s.x += s.vx * dt; s.y += s.vy * dt; const k = 1 - s.age / s.life;
      ctx.strokeStyle = `rgba(255, ${150 + 80 * k | 0}, 90, ${0.7 * k})`; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05); ctx.stroke();
    }
    c.sparks = c.sparks.filter(s => s.age < s.life);
    ctx.globalCompositeOperation = 'source-over';

    // impact on the horizon: a fireball dome, then a rising mushroom / dust cloud
    if (e.cloud && t > D) {
      const u = t - D, sc = [0, 1, 2.4, 4][e.cloud];
      const hy = c.hy;
      const dome = Math.min(1, u / 1.5);
      const r = (20 + 40 * sc) * Math.sqrt(dome) * (1 + u * 0.08);
      const heat = Math.max(0, 1 - u / (6 + 4 * sc));
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, hy); ctx.clip();
      // stem and cap rise and cool
      const capY = hy - r * 0.6 - u * (6 + 8 * sc);
      const cg = ctx.createRadialGradient(c.bx, capY, 0, c.bx, capY, r * 1.4);
      cg.addColorStop(0, `rgba(255, ${190 * heat + 60 | 0}, ${100 * heat + 40 | 0}, ${0.55 + 0.3 * heat})`);
      cg.addColorStop(1, 'rgba(80, 60, 50, 0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(c.bx, capY, r * 1.4, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(${120 + 120 * heat | 0}, ${80 + 60 * heat | 0}, 60, ${0.35})`;
      ctx.fillRect(c.bx - r * 0.25, capY, r * 0.5, hy - capY);
      const dg = ctx.createRadialGradient(c.bx, hy, 0, c.bx, hy, r * 1.6);
      dg.addColorStop(0, `rgba(255, 250, 230, ${heat})`); dg.addColorStop(0.4, `rgba(255, 150, 60, ${0.6 * heat})`); dg.addColorStop(1, 'rgba(255, 80, 30, 0)');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(c.bx, hy, r * 1.6, Math.PI, 0); ctx.fill();
      ctx.restore();
    }

  }

  // whole-screen flash strength: log-scaled so a 30x-Sun Chelyabinsk nearly whites out the view,
  // a dim fireball barely tints it, and a Chicxulub-scale impact saturates for longer
  function flashCurve(e, t) {
    const D = e.dur, L = Math.log10(e.peakSun + 1e-4);
    const peak = Math.max(0, Math.min(1, (L + 2.5) / 4.2));
    if (e.kind === 'graze') { const p = t / D; return p < 1 ? 0.06 * peak * Math.sin(p * Math.PI) : 0; }
    if (t < D) return peak * Math.pow(t / D, 6) * 0.9;
    const hold = e.kind === 'global' ? 2.5 : e.cloud ? 1 : 0.25;
    const u = t - D;
    if (u < hold) return peak;
    return peak * Math.exp(-(u - hold) / (0.5 + (e.cloud || 0) * 0.8));
  }

  function fmtDelay(s) {
    if (s < 90) return `${Math.round(s)} s`;
    const m = Math.floor(s / 60), r = Math.round(s % 60);
    return r ? `${m} min ${r} s` : `${m} min`;
  }

  function glow(x, y, r, col) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(255, 200, 150, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  window.famousImpacts = { EVENTS, SCENES, sound,
    // jump the running replay to a moment (seconds) and hold it there; for looking at single frames
    hold(t) { if (!cur?.real) return; cancelAnimationFrame(raf); for (cur.t = Math.max(0, t - 2); cur.t < t; cur.t += 0.03) direct(cur); cur.t = t; direct(cur); },
    play: id => { const e = EVENTS.find(x => x.id === id); if (e) play(e); }, stop: () => stop() };
})();
