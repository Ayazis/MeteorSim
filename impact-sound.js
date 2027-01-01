/* The sound of an impact, made on the spot with Web Audio: no recordings.
 *
 * It follows the physics you would notice. Wind and birds before; the flash in silence, because sound
 * takes its time; then the double boom, echoes, a long rumble and what the blast does to things near
 * you. Everything comes from its own direction (headphones help) and turns as you look around.
 */
function createImpactSound(context) {
  let ac = context || null, out = null, buffers = null, run = null;
  let muted = false;
  try { muted = localStorage.getItem('impactSound') === 'off'; } catch { /* private window */ }

  function ready() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ac = new AC();
    }
    if (!out) {
      const limit = ac.createDynamicsCompressor();   // loud, but never past full scale
      limit.threshold.value = -9; limit.knee.value = 6; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.25;
      out = ac.createGain(); out.gain.value = muted ? 0 : 0.9;
      const ceiling = ac.createGain(); ceiling.gain.value = 0.8;
      out.connect(limit).connect(ceiling).connect(ac.destination);
    }
    if (!buffers) {
      const noise = (sec, fn) => {
        const b = ac.createBuffer(1, Math.round(sec * ac.sampleRate), ac.sampleRate), d = b.getChannelData(0);
        fn(d); return b;
      };
      const white = d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; };
      const brown = d => {
        let v = 0, top = 0;
        for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * 0.03) / 1.003; d[i] = v; top = Math.max(top, Math.abs(v)); }
        const n = Math.min(4000, d.length >> 2);
        for (let i = 0; i < d.length; i++) d[i] /= top;
        for (let i = 0; i < n; i++) d[d.length - n + i] = d[d.length - n + i] * (1 - i / n) + d[i] * (i / n);   // loops without a click
      };
      buffers = { white: noise(3, white), brown: noise(7, brown),
        open: noise(3.5, d => { for (let i = 0; i < d.length; i++) { const t = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.exp(-6 * t) * (i < 900 ? i / 900 : 1); } }) };
    }
    return true;
  }

  const now = () => ac.currentTime;
  const rnd = (a, b) => a + Math.random() * (b - a);
  // az in radians from north; the listener is turned with the view in look()
  function from(az, dest, up = 0.1) {
    const p = ac.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0;
    const v = [Math.sin(az), up, -Math.cos(az)];
    if (p.positionX) { p.positionX.value = v[0]; p.positionY.value = v[1]; p.positionZ.value = v[2]; } else p.setPosition(...v);
    p.connect(dest);
    return p;
  }
  function noise(kind, dest, { type = 'lowpass', freq = 400, q = 0.7, gain = 0, at = now(), stop = 0, rate = 1 } = {}) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buffers[kind]; s.loop = true; s.playbackRate.value = rate;
    f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    s.connect(f).connect(g).connect(dest);
    s.start(at, Math.random() * 2);
    if (stop) s.stop(stop);
    return { s, f: f.frequency, g: g.gain };
  }
  function tone(type, dest, at, sec) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; g.gain.value = 0; o.connect(g).connect(dest); o.start(at); o.stop(at + sec);
    return { f: o.frequency, g: g.gain };
  }
  // quick rise, exponential fall
  function hit(g, at, peak, attack, fall) {
    g.setValueAtTime(0.0001, at);
    g.exponentialRampToValueAtTime(peak, at + attack);
    g.exponentialRampToValueAtTime(0.0001, at + attack + fall);
  }

  // ---- before: where you are standing
  const CALLS = {
    birds(dest) { const t = now() + 0.05, n = 2 + Math.floor(Math.random() * 5), f = rnd(2600, 4800), d = from(rnd(0, 6.28), dest);
      for (let i = 0; i < n; i++) { const a = t + i * rnd(0.10, 0.16), o = tone('sine', d, a, 0.14); o.f.setValueAtTime(f * rnd(0.9, 1.1), a); o.f.exponentialRampToValueAtTime(f * rnd(0.75, 1.35), a + 0.09); hit(o.g, a, 0.05, 0.015, 0.09); } },
    crows(dest) { const t = now() + 0.05, d = from(rnd(0, 6.28), dest), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.4; f.connect(d);
      for (let i = 0; i < 3; i++) { const a = t + i * 0.42, o = tone('sawtooth', f, a, 0.3); o.f.setValueAtTime(560, a); o.f.linearRampToValueAtTime(430, a + 0.26); hit(o.g, a, 0.07, 0.03, 0.22); } },
    crickets(dest) { const t = now() + 0.02, d = from(rnd(0, 6.28), dest), f = rnd(4100, 4700);
      for (let i = 0; i < 4; i++) { const a = t + i * 0.055, o = tone('sine', d, a, 0.05); o.f.value = f; hit(o.g, a, 0.018, 0.008, 0.03); } },
    beasts(dest) { const t = now() + 0.05, d = from(rnd(0, 6.28), dest), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.connect(d);
      for (const k of [1, 1.51]) { const o = tone('sawtooth', f, t, 2.6); o.f.setValueAtTime(62 * k, t); o.f.linearRampToValueAtTime(92 * k, t + 0.9); o.f.linearRampToValueAtTime(54 * k, t + 2.4); o.g.setValueAtTime(0.0001, t); o.g.linearRampToValueAtTime(0.13, t + 0.7); o.g.linearRampToValueAtTime(0.0001, t + 2.5); } },
  };
  const PLACES = {
    snow: { wind: 0.11, pitch: 520, calls: [['crows', 5, 11]] },
    forest: { wind: 0.06, pitch: 330, calls: [['birds', 0.7, 2.2], ['birds', 1.5, 4]] },
    night: { wind: 0.04, pitch: 260, calls: [['crickets', 0.25, 0.5], ['crickets', 0.35, 0.8]] },
    desert: { wind: 0.13, pitch: 430, calls: [['birds', 5, 11]] },
    beasts: { wind: 0.05, pitch: 300, calls: [['crickets', 0.3, 0.7], ['birds', 2, 5], ['beasts', 3.5, 8]] },
    mammoths: { wind: 0.12, pitch: 400, calls: [['birds', 4, 9], ['beasts', 4, 9]] },
  };

  const later = (fn, sec) => { const r = run, id = setTimeout(() => { if (r === run && run) fn(); }, sec * 1000); r?.timers.push(id); };

  function start(place) {
    stop();
    if (!ready()) return;
    if (!context) ac.resume?.().catch(() => {});   // browsers start the sound only after a click
    const bus = ac.createGain(), calls = ac.createGain(), space = ac.createConvolver(), wet = ac.createGain();
    space.buffer = buffers.open; wet.gain.value = 0.35;
    bus.connect(out); space.connect(wet).connect(out); calls.connect(bus);
    run = { bus, calls, space, wet, timers: [] };
    const p = PLACES[place] || PLACES.forest;
    run.wind = [0, 2.1, 4.2].map((az, i) => {
      const w = noise('white', from(az, bus), { type: 'bandpass', freq: p.pitch * (1 + i * 0.35), q: 0.9 });
      const t = now();
      w.g.setValueAtTime(0.0001, t); w.g.linearRampToValueAtTime(p.wind * 0.5, t + 1.2);
      for (let k = 1; k < 40; k++) { w.g.linearRampToValueAtTime(p.wind * rnd(0.2, 0.9), t + 1.2 + k * 2.1); w.f.linearRampToValueAtTime(p.pitch * rnd(0.7, 1.6), t + 1.2 + k * 2.1); }
      return w;
    });
    for (const [name, a, b] of p.calls) { const again = () => { if (run.quiet) return; CALLS[name](calls); later(again, rnd(a, b)); }; later(again, rnd(0.2, a + 0.6)); }
  }
  // The flash: every animal falls silent.
  function hush() {
    if (!run || run.quiet) return;
    run.quiet = true;
    const g = run.calls.gain, t = now();
    g.setValueAtTime(1, t); g.linearRampToValueAtTime(0, t + 0.35);
  }

  function shaper(amount) {   // bends a deep thump so that small speakers can carry it too
    const s = ac.createWaveShaper(), c = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * amount);
    s.curve = c; return s;
  }
  function boom(at, power, az) {
    const d = from(az, run.bus, 0.3), wet = ac.createGain(); wet.gain.value = 0.7 * power; wet.connect(run.space);
    const bend = shaper(3.2), body = ac.createGain(); body.gain.value = 0.75; bend.connect(body); body.connect(d); body.connect(wet);
    const crack = noise('white', d, { type: 'highpass', freq: 900, at, stop: at + 0.5 }); hit(crack.g, at, 0.9 * power, 0.002, 0.11);
    const slap = noise('white', wet, { type: 'bandpass', freq: 1400, q: 0.5, at, stop: at + 0.6 }); hit(slap.g, at, 0.8 * power, 0.002, 0.16);
    const thump = tone('sine', bend, at, 1.8); thump.f.setValueAtTime(95, at); thump.f.exponentialRampToValueAtTime(24, at + 0.9); hit(thump.g, at, 1.1 * power, 0.004, 1.5);
    const roar = noise('brown', bend, { freq: 420, at, stop: at + 4 }); roar.f.setValueAtTime(900, at); roar.f.exponentialRampToValueAtTime(70, at + 2.6); hit(roar.g, at, 1.3 * power, 0.006, 3.2);
  }
  // power 0..1, az where it comes from, extra: later booms [[seconds, power]], effects by name
  function shock({ power, az, echoes = [], effects = [], thing = az }) {
    if (!run) return;
    const t = now() + 0.02, d = from(az, run.bus);
    boom(t, 0.55 + 0.45 * power, az); boom(t + 0.16, 0.45 + 0.45 * power, az);
    for (const [s, p] of echoes) boom(t + s, p, az + rnd(-0.5, 0.5));
    const long = noise('brown', d, { freq: 130, at: t, stop: t + 17 });
    long.g.setValueAtTime(0.0001, t); long.g.exponentialRampToValueAtTime(1.3 * power, t + 0.5);
    for (let k = 1; k < 14; k++) long.g.linearRampToValueAtTime(1.2 * power * Math.exp(-k / 5) * rnd(0.55, 1.1), t + 0.5 + k);
    long.g.linearRampToValueAtTime(0.0001, t + 16);
    const gust = noise('white', run.bus, { type: 'bandpass', freq: 300, q: 0.5, at: t, stop: t + 8 });
    gust.f.setValueAtTime(250, t); gust.f.exponentialRampToValueAtTime(1300, t + 0.35); gust.f.exponentialRampToValueAtTime(260, t + 6);
    hit(gust.g, t, 0.75 * power, 0.12, 6);
    for (const e of effects) EFFECTS[e]?.(t, power, thing);
  }
  const EFFECTS = {
    glass(t, power) {
      for (let i = 0; i < 34; i++) {
        const a = t + 0.10 + Math.pow(Math.random(), 1.8) * 1.9, d = from(rnd(0, 6.28), run.bus), f = rnd(2300, 7600), o = tone('sine', d, a, 0.5);
        o.f.value = f; hit(o.g, a, rnd(0.03, 0.10), 0.001, rnd(0.06, 0.34));
        if (i < 9) { const n = noise('white', d, { type: 'highpass', freq: 3600, at: a, stop: a + 0.3 }); hit(n.g, a, 0.16 * power, 0.001, rnd(0.05, 0.2)); }
      }
    },
    alarm(t, power, az) {
      const d = from(az, run.bus), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.6; f.connect(d);
      const o = tone('square', f, t + 0.7, 13.5);
      for (let k = 0; k < 24; k++) o.f.setValueAtTime(k % 2 ? 690 : 930, t + 0.7 + k * 0.5);
      o.g.setValueAtTime(0.0001, t + 0.7); o.g.linearRampToValueAtTime(0.05, t + 0.75); o.g.setValueAtTime(0.05, t + 11); o.g.linearRampToValueAtTime(0.0001, t + 13.5);
      const far = from(az + 2.4, run.bus), o2 = tone('sawtooth', far, t + 1.3, 12);
      for (let k = 0; k < 11; k++) { o2.f.setValueAtTime(500, t + 1.3 + k); o2.f.linearRampToValueAtTime(1150, t + 2.2 + k); }
      o2.g.setValueAtTime(0.0001, t + 1.3); o2.g.linearRampToValueAtTime(0.012, t + 1.5); o2.g.linearRampToValueAtTime(0.0001, t + 12.5);
    },
    trees(t, power) {
      for (let i = 0; i < 26; i++) {
        const a = t + 0.15 + Math.pow(Math.random(), 1.4) * 4.5, d = from(rnd(0, 6.28), run.bus), n = noise('white', d, { type: 'bandpass', freq: rnd(500, 2100), q: 2.5, at: a, stop: a + 0.3 });
        hit(n.g, a, rnd(0.2, 0.7) * power, 0.001, rnd(0.02, 0.09));
        if (i % 4 === 0) { const g = noise('brown', d, { freq: 150, at: a + 0.5, stop: a + 1.6 }); hit(g.g, a + 0.5, 0.9 * power, 0.01, 0.7); }
      }
    },
    sand(t, power) { const n = noise('white', run.bus, { type: 'highpass', freq: 3000, at: t, stop: t + 7 }); hit(n.g, t + 0.1, 0.16 * power, 0.25, 5.5); },
    beasts(t) { for (const s of [0.9, 2.2, 3.4]) later(() => CALLS.beasts(run.bus), s); },
  };
  // Through the ground the jolt travels about fifteen times faster than through the air.
  function quake(power, az) {
    if (!run) return;
    const t = now() + 0.02, d = from(az, run.bus, -0.4), n = noise('brown', shaperTo(d), { freq: 75, at: t, stop: t + 7 });
    n.g.setValueAtTime(0.0001, t); n.g.linearRampToValueAtTime(0.9 * power, t + 1.2); n.g.linearRampToValueAtTime(0.45 * power, t + 3.5); n.g.linearRampToValueAtTime(0.0001, t + 6.5);
  }
  function shaperTo(dest) { const s = shaper(2.2); s.connect(dest); return s; }
  // Ejecta falling back: the whole sky crackles and roars.
  function fire(power) {
    if (!run || run.fire) return;
    const t = now(), n = noise('brown', run.bus, { freq: 520 }), h = noise('white', run.bus, { type: 'bandpass', freq: 2400, q: 0.4 });
    n.g.setValueAtTime(0.0001, t); n.g.linearRampToValueAtTime(0.5 * power, t + 7);
    h.g.setValueAtTime(0.0001, t); h.g.linearRampToValueAtTime(0.035 * power, t + 7);
    run.fire = true;
    const spit = () => { const a = now() + 0.02, d = from(rnd(0, 6.28), run.bus, rnd(0.2, 1)), c = noise('white', d, { type: 'bandpass', freq: rnd(700, 3200), q: 1.5, at: a, stop: a + 0.3 }); hit(c.g, a, rnd(0.05, 0.3) * power, 0.002, rnd(0.02, 0.14)); later(spit, rnd(0.04, 0.28)); };
    later(spit, 2.5);
  }

  function look(yaw) {
    if (!run || !ac) return;
    const l = ac.listener, f = [Math.sin(yaw), 0, -Math.cos(yaw)];
    if (l.forwardX) { l.forwardX.value = f[0]; l.forwardY.value = 0; l.forwardZ.value = f[2]; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    else l.setOrientation?.(f[0], 0, f[2], 0, 1, 0);
  }
  function stop() {
    if (!run) return;
    const r = run, t = now(); run = null;
    r.timers.forEach(clearTimeout);
    for (const g of [r.bus.gain, r.wet.gain]) { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.35); }
    setTimeout(() => { r.wind.forEach(w => { try { w.s.stop(); } catch { /* already stopped */ } }); r.bus.disconnect(); r.wet.disconnect(); }, 500);
  }
  document.addEventListener('visibilitychange', () => { if (!ac || context) return; if (document.hidden) ac.suspend?.(); else if (run) ac.resume?.().catch(() => {}); });

  return {
    start, hush, shock, quake, fire, look, stop,
    get available() { return !!(context || window.AudioContext || window.webkitAudioContext); },
    get muted() { return muted; },
    set muted(m) {
      muted = m;
      try { localStorage.setItem('impactSound', m ? 'off' : 'on'); } catch { /* private window */ }
      if (out) out.gain.setTargetAtTime(m ? 0 : 0.9, now(), 0.05);
    },
    get context() { return ac; },
    get output() { return out; },
  };
}
