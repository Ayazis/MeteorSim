/* The planets: where they stand, how bright they are and how far away.
 *
 * Positions come from the approximate Keplerian elements of E. M. Standish (JPL Solar System
 * Dynamics, table 1, mean ecliptic and equinox of J2000), made for 1800-2050. Checked against
 * PyEphem they stay within about 10 arcminutes there (Saturn is worst, most are within one). They are J2000 like the star map, so planets sit right among the stars.
 * Magnitudes follow the Astronomical Almanac formulas in Meeus, Astronomical Algorithms, ch. 41.
 */
(() => {
  'use strict';
  const DEG = Math.PI / 180, TAU = Math.PI * 2;
  const EPS = 23.43928 * DEG, CE = Math.cos(EPS), SE = Math.sin(EPS);
  const LIGHT_DAYS = 0.0057755;   // days for light to cross 1 au
  const AU_KM = 149597870.7;

  // a (au), e, inclination, mean longitude, longitude of perihelion, longitude of the node (degrees),
  // each followed by its change per Julian century.
  const EL = {
    mercury: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
    venus:   [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
    earth:   [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
    mars:    [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
    jupiter: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
    saturn:  [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
    uranus:  [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589],
    neptune: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
  };

  // Heliocentric position in the J2000 ecliptic, au.
  function helio(id, jd) {
    const E = EL[id], T = (jd - 2451545) / 36525, v = i => E[i] + E[i + 1] * T;
    const a = v(0), e = v(2), inc = v(4) * DEG, L = v(6), peri = v(8), node = v(10) * DEG;
    const w = peri * DEG - node, M = (((L - peri) % 360) * DEG) % TAU;
    let K = M + e * Math.sin(M);
    for (let i = 0; i < 6; i++) K -= (K - e * Math.sin(K) - M) / (1 - e * Math.cos(K));
    const x = a * (Math.cos(K) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(K);
    const cw = Math.cos(w), sw = Math.sin(w), cn = Math.cos(node), sn = Math.sin(node), ci = Math.cos(inc), si = Math.sin(inc);
    return [(cw * cn - sw * sn * ci) * x + (-sw * cn - cw * sn * ci) * y,
            (cw * sn + sw * cn * ci) * x + (-sw * sn + cw * cn * ci) * y,
            sw * si * x + cw * si * y];
  }

  // Seen from Earth: the vector to where the planet was when its light left it (ecliptic, au).
  function geo(id, jd) {
    const E = helio('earth', jd);
    let P = helio(id, jd), G = [0, 0, 0], d = 0;
    for (let i = 0; i < 2; i++) {
      G = [P[0] - E[0], P[1] - E[1], P[2] - E[2]];
      d = Math.hypot(...G);
      if (!i) P = helio(id, jd - d * LIGHT_DAYS);
    }
    return { P, E, G, d };
  }
  const jdOf = ms => ms / 86400000 + 2440587.5;
  function radec(G) {
    const y = G[1] * CE - G[2] * SE, z = G[1] * SE + G[2] * CE;
    return [Math.atan2(y, G[0]), Math.atan2(z, Math.hypot(G[0], y))];
  }

  // Magnitude from distances (au) and phase angle (degrees).
  const MAG = {
    mercury: i => -0.42 + i * (0.0380 + i * (-0.000273 + i * 0.000002)),
    venus: i => -4.40 + i * (0.0009 + i * (0.000239 - i * 0.00000065)),
    mars: i => -1.52 + 0.016 * i,
    jupiter: i => -9.40 + 0.005 * i,
    saturn: () => -8.88,
    uranus: () => -7.19,
    neptune: () => -6.87,
  };

  // Everything about a planet at a moment: ra, dec (radians), distance (au), magnitude,
  // lit fraction and apparent diameter (degrees).
  function at(planet, ms) {
    const { P, E, G, d } = geo(planet.id, jdOf(ms));
    const r = Math.hypot(...P), R = Math.hypot(...E);
    const ci = Math.min(1, Math.max(-1, (r * r + d * d - R * R) / (2 * r * d)));
    let mag = MAG[planet.id](Math.acos(ci) / DEG) + 5 * Math.log10(r * d);
    if (planet.id === 'saturn') {   // the rings add light, more the wider open they stand
      const lam = Math.atan2(G[1], G[0]), bet = Math.asin(G[2] / d), i = 28.075 * DEG, n = 169.508 * DEG;
      const sB = Math.abs(Math.sin(i) * Math.cos(bet) * Math.sin(lam - n) - Math.cos(i) * Math.sin(bet));
      mag += -2.60 * sB + 1.25 * sB * sB;
      planet.ringTilt = sB;
    }
    const [ra, dec] = radec(G);
    return { ra, dec, dist: d, mag, lit: (1 + ci) / 2, diam: 2 * Math.atan(planet.km / 2 / (d * AU_KM)) / DEG };
  }
  // Just the direction, for drawing long tracks.
  const radecAt = (planet, ms) => radec(geo(planet.id, jdOf(ms)).G);

  // `rgb` is the colour of the light itself, `mark` a stronger one to tell dots and paths apart.
  // `track`: how many days before and after now the path among the stars covers.
  const LIST = [
    { id: 'mercury', n: 'Mercury', rgb: [214, 200, 184], mark: [186, 168, 154], km: 4879, track: 60,
      i: 'The innermost planet. It never strays more than 28° from the Sun, so it only shows low in the dusk or dawn.' },
    { id: 'venus', n: 'Venus', rgb: [255, 246, 214], mark: [255, 238, 150], km: 12104, track: 150,
      i: 'The brightest planet, wrapped in cloud. As the evening or morning star it can cast shadows at a dark site.' },
    { id: 'mars', n: 'Mars', rgb: [255, 150, 98], mark: [255, 104, 66], km: 6779, track: 210,
      i: 'Rust-coloured by iron oxide. About every 26 months Earth overtakes it, and it loops backwards among the stars.' },
    { id: 'jupiter', n: 'Jupiter', rgb: [255, 226, 186], mark: [255, 178, 112], km: 139822, track: 300,
      i: 'The largest planet, brighter than any star. It spends about a year in each zodiac constellation.' },
    { id: 'saturn', n: 'Saturn', rgb: [240, 214, 150], mark: [226, 194, 84], km: 116464, track: 365,
      i: 'A steady, yellowish light. Its rings show in a small telescope and add to its brightness when they are tilted open.' },
    { id: 'uranus', n: 'Uranus', rgb: [160, 226, 232], mark: [104, 222, 222], km: 50724, track: 365,
      i: 'Just visible to the naked eye under a dark sky, if you know where to look. Found in 1781 by William Herschel.' },
    { id: 'neptune', n: 'Neptune', rgb: [122, 160, 255], mark: [96, 134, 255], km: 49244, track: 365,
      i: 'Too faint for the naked eye. Its position was calculated from Uranus\'s motion before anyone saw it, in 1846.' },
  ];
  window.Planets = { list: LIST, at, radecAt };
})();
