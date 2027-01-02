/* Meteors and the glowing trains they leave, drawn as light into the sky renderer's HDR picture.
 * Coordinates are CSS pixels, so apparent widths stay the same across display densities and zoom. */
function createMeteorPass(renderer, camera, shared) {
  const viewport = new THREE.Vector2();
  const ADD = { blending: 2 /* THREE.AdditiveBlending */, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false };

  // ---- meteors: one quad each
  const scene = new THREE.Scene();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 0,1,0, 1,0,0, 1,0,0, 0,1,0, 1,1,0], 3));
  geometry.computeBoundingSphere();
  const ribbons = [];
  let count = 0;
  const vertexShader = `
    precision highp float;
    in vec3 position;
    uniform vec2 head, tail, viewport;
    uniform float width;
    out vec2 local;
    void main() {
      vec2 delta = head - tail;
      float len = max(length(delta), 0.001);
      vec2 axis = delta / len;
      vec2 normal = vec2(-axis.y, axis.x);
      local = vec2(mix(-len - width, width, position.x), (position.y - 0.5) * 2.0 * width);
      vec2 pixel = head + axis * local.x + normal * local.y;
      gl_Position = vec4(pixel / viewport * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
    }`;
  const fragmentShader = `
    precision highp float;
    out vec4 color;
    uniform vec2 head, tail;
    uniform vec3 headColor, trailColor;
    uniform float power, core, width, fire, phase;
    in vec2 local;
    float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
    float wave(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
    void main() {
      float len = max(distance(head, tail), 0.001);
      float u = clamp(1. + local.x / len, 0., 1.);          // 0 at the tail, 1 at the head
      float ahead = max(local.x, 0.);
      // The streak: a needle, thinning to nothing at the back, blunt in front.
      float w = core * (0.10 + 0.90 * pow(u, 1.4));
      float across = exp(-local.y * local.y / (w * w));
      float lump = 1. + 0.35 * (wave(u * len * 0.11 + phase * 0.13) - 0.5) * (1. + fire);   // it burns unevenly
      float streak = pow(u, 3.0) * across * exp(-ahead * ahead / (core * core * 0.6)) * lump;
      // The wake: oxygen glowing green a moment longer than the meteor itself, wider and dimmer.
      float ww = core * (0.35 + 1.35 * u);
      float wake = smoothstep(0., .3, u) * pow(u, 0.9) * (1. - 0.75 * u) * exp(-local.y * local.y / (ww * ww)) * step(local.x, 0.);
      // The head: a drop of light, plus the glow of its shocked air.
      vec2 q = vec2(local.x > 0. ? local.x * 1.25 : local.x * 0.45, local.y) / core;
      float drop = exp(-dot(q, q) * 1.1);
      float halo = exp(-length(local) / (core * 1.5)) * 0.10;
      vec3 light = mix(trailColor, headColor, smoothstep(0.35, 0.95, u)) * streak * 0.9;
      light += trailColor * wake * 0.30;
      light *= min(power, 5.) / power;                       // the trail never burns out as the head does
      light += mix(headColor, vec3(1.), 0.55) * drop * 1.6 + headColor * halo;
      if (fire > 0.) {      // a fireball sheds glowing drops that fall behind
        for (int i = 1; i <= 6; i++) {
          float n = float(i), f = fract(n * 0.17 + phase * 0.021 + hash(n + floor(phase * 0.021 + n * 0.17)) * 0.3);
          vec2 d = (local - vec2(-len * f * 0.62, (hash(n * 3.7) - 0.5) * core * (1. + 5. * f))) / (core * (0.55 - 0.3 * f));
          light += mix(vec3(1., .72, .36), trailColor, 0.35) * exp(-dot(d, d * vec2(0.18, 1.))) * fire * (1. - f) * 0.9;
        }
      }
      float edge = 1. - smoothstep(width * 0.75, width, max(abs(local.y), local.x));
      color = vec4(light * power * edge, 0.);
    }`;

  // power: how bright the head is in units of screen white. The film step turns the excess into glow.
  function add(hx, hy, tx, ty, w, opacity, magnitude, meteor) {
    let mesh = ribbons[count++];
    if (!mesh) {
      const uniforms = {};
      for (const key of ['width', 'power', 'core', 'fire', 'phase']) uniforms[key] = { value: 0 };
      for (const key of ['head', 'tail']) uniforms[key] = { value: new THREE.Vector2() };
      for (const key of ['headColor', 'trailColor']) uniforms[key] = { value: new Float32Array(3) };
      uniforms.viewport = { value: viewport };
      const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader, fragmentShader, ...ADD });
      mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      ribbons.push(mesh);
      scene.add(mesh);
    }
    mesh.visible = true;
    const u = mesh.material.uniforms;
    u.head.value.set(hx, hy);
    u.tail.value.set(tx, ty);
    u.core.value = Math.max(0.85, w * 0.52);
    u.width.value = u.core.value * 7;
    u.power.value = opacity * Math.min(45, Math.max(0.7, 1.3 * Math.pow(10, -0.4 * 0.8 * (magnitude - 2.5))));
    u.fire.value = Math.min(1, Math.max(0, (-0.5 - magnitude) / 2));
    u.phase.value = meteor.seed + meteor.age * 60;
    for (let i = 0; i < 3; i++) {
      u.headColor.value[i] = Math.pow(meteor.head[i] / 255, 2.0);
      u.trailColor.value[i] = Math.pow(meteor.trail[i] / 255, 1.8);
    }
  }

  // ---- trains: strips that the high winds bend and fray
  const trainScene = new THREE.Scene();
  const MAX = 6000;   // vertices
  const place = new Float32Array(MAX * 4), look = new Float32Array(MAX * 4), tint = new Float32Array(MAX * 4);
  let used = 0;
  const strips = new THREE.BufferGeometry();
  const attribute = data => new THREE.Float32BufferAttribute(data, 4);
  const attrs = { position: attribute(place), look: attribute(look), tint: attribute(tint) };
  for (const [name, a] of Object.entries(attrs)) strips.setAttribute(name, a);
  const trainMaterial = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, ...ADD,
    uniforms: { viewport: { value: viewport }, uNoise: shared.uNoise },
    vertexShader: `
      precision highp float;
      in vec4 position, look, tint;
      uniform vec2 viewport;
      out vec4 vLook, vTint;
      void main() { vLook = look; vTint = tint; gl_Position = vec4(position.xy / viewport * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`,
    fragmentShader: `
      precision highp float;
      in vec4 vLook, vTint;   // along (px), across -1..1, age (s), seed
      uniform sampler2D uNoise;
      out vec4 color;
      float n2(vec2 x) { vec2 p = floor(x), f = fract(x); f = f*f*(3.-2.*f); return textureLod(uNoise, (p + f + .5) / 256., 0.).g; }
      void main() {
        float v = vLook.y, age = vLook.z;
        vec2 q = vec2(vLook.x * 0.035 + vLook.w * 17., v * 1.3 + vLook.w * 5.);
        float n = n2(q + vec2(0., age * 0.25)) * 0.6 + n2(q * 2.7 - vec2(age * 0.3, 0.)) * 0.4;
        float bend = v + (n - 0.5) * min(1.1, 0.25 + age * 0.22);
        // young: a bright thread; older: a hollow tube with two bright edges, breaking up
        float thread = exp(-bend * bend * 9.), tube = exp(-pow((abs(bend) - 0.42) * 4.2, 2.));
        float a = mix(thread, tube * 0.8 + thread * 0.25, smoothstep(0.6, 3., age));
        a *= mix(1., smoothstep(0.25, 0.7, n) * 1.5, smoothstep(0.4, 3.5, age));
        color = vec4(vTint.rgb * vTint.a * a * (1. - smoothstep(0.8, 1., abs(v))), 0.);
      }` });
  strips.boundingSphere = geometry.boundingSphere;   // never culled, but the renderer wants one
  const trainMesh = new THREE.Mesh(strips, trainMaterial);
  trainMesh.frustumCulled = false;
  trainScene.add(trainMesh);

  // points: [[x, y], ...] in CSS pixels; width: half width in pixels; rgb linear; power as above
  function addTrain(points, width, rgb, power, age, seed) {
    let along = 0;
    const side = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l * width, dx / l * width];
    });
    for (let i = 1; i < points.length; i++) {
      if (used + 6 > MAX) return;
      const a = points[i - 1], b = points[i], sa = side[i - 1], sb = side[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ends = k => Math.min(1, k * 3 / points.length, (points.length - 1 - k) * 4 / points.length);
      for (const [p, s, v, l, k] of [[a, sa, -1, along, i - 1], [a, sa, 1, along, i - 1], [b, sb, -1, along + len, i],
        [b, sb, -1, along + len, i], [a, sa, 1, along, i - 1], [b, sb, 1, along + len, i]]) {
        const o = used * 4;
        place[o] = p[0] + s[0] * v; place[o + 1] = p[1] + s[1] * v;
        look[o] = l; look[o + 1] = v; look[o + 2] = age; look[o + 3] = seed;
        tint[o] = rgb[0]; tint[o + 1] = rgb[1]; tint[o + 2] = rgb[2]; tint[o + 3] = power * ends(k);
        used++;
      }
      along += len;
    }
  }

  function render(width, height) {
    viewport.set(width, height);
    if (used) {
      for (const [name, data] of [['position', place], ['look', look], ['tint', tint]]) {
        attrs[name].array.set(data.subarray(0, used * 4)); attrs[name].needsUpdate = true;
      }
      strips.setDrawRange(0, used);
      renderer.render(trainScene, camera);
      used = 0;
    }
    for (let i = count; i < ribbons.length; i++) ribbons[i].visible = false;
    if (count) renderer.render(scene, camera);
    count = 0;
  }
  return { add, addTrain, render };
}
