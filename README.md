# MeteorSim

A real-time meteor shower and storm simulator, seen from the ground the way a dark-adapted eye would see it. It opens on **44 meteors per second**, a storm on the scale of the 1966 Leonids, and lets you compare that with ordinary nights, yearly showers and historic outbursts.

## Live site

Every push to `main` is published to the `gh-pages` branch by `.github/workflows/gh-pages.yml` and served at <https://ayazis.github.io/MeteorSim/>. One-time setup: in the repository's Settings → Pages, set the source to **Deploy from a branch**, branch `gh-pages`, folder `/ (root)`.

Each pull request is also built by `.github/workflows/pr-preview.yml` and served at `https://ayazis.github.io/MeteorSim/pr-preview/pr-<number>/`; a bot comment on the PR links to it, and the preview is removed when the PR closes.

## Run it

The star map is loaded with WebGL, which browsers block for pages opened straight from disk, so serve the folder:

```
python -m http.server 8765
```

Then open <http://localhost:8765>. Opened from disk, it still works, but with a generated sky in place of the real star map.

**Controls:** pick a place on Earth (presets, latitude/longitude or your own location), a date and time of day, and a speed from pause to 3600×. Drag to look around, scroll or pinch to zoom (all the way out for the whole sky), shift-click the sky to move the radiant, Space to pause, H to hide the panel, C to toggle the comet, A for the all-sky view, G to turn the landscape off, P to mark the planets, O or a two-finger tap to switch their paths, F for fullscreen.

## What's modelled

- **The sky:** a real all-sky star map, turned to the horizon of the chosen site using the local sidereal time from the real UTC date and the longitude. It turns with the Earth, faster when you fast-forward. A compass shows where you are looking.
- **Sun, Moon and twilight:** low-precision ephemerides place the Sun and Moon. The sky brightens through astronomical, nautical and civil twilight into a blue day, and moonlight washes it out; stars and meteors fade with the brighter sky. The Moon is drawn with its phase.
- **Planets:** Mercury to Neptune stand at their real positions, with their brightness, phase and, for Saturn, ring tilt. Each can be marked with a coloured dot, looked up and followed, and so can the Sun: tonight's arc across the sky with the hours along it, or its wander among the stars with the months along it, retrograde loops included. The "5 nights / s" speed jumps from night to night at the same hour, so you can watch them move.
- **All-sky view:** up to 100° wide the view is an ordinary perspective. Zoomed out further it bends into a fisheye that fits the whole dome. With the landscape off you can look below the horizon too and zoom out to the full 360° sphere; meteors then fall over all of it.
- **Radiants:** each shower's radiant is at its real RA/Dec, so where it stands depends on place and time. The rate scales with the sine of its altitude, as the ZHR does. Scenarios jump to the shower's peak date at the best pre-dawn (or evening) hour for your site. Toward the horizon, stars dim, redden and twinkle more. Faint light loses its colour, as it does for night vision.
- **Meteors:** each one burns up about 100 km high. Its speed and length on the sky come from the shower's speed, its distance from you and its angle from the radiant. Brightness follows the shower's population index, and fast, bright meteors leave drifting trains. Fireballs shed fragments and light up the landscape.
- **Light pollution:** a Bortle-class slider (1–9, with an SQM readout) brightens the sky, adds a town's light dome and hides faint stars and meteors, which can bring a storm down to a trickle.
- **The picture:** the sky, meteors, clouds and land are drawn in light (HDR) and then "developed": bright things bloom and burn out to white, and the exposure closes against a glare. A fireball lights the sky, the land and the lake, which mirrors whatever is above it. How richly all this is drawn follows the measured frame rate, in seven steps: a phone starts light, a fast PC works up to finer smoke and edges than its screen needs. The line under the compass shows the step and the frame rate.
- **Famous impacts:** each replay moves you to the real place, date and light (for the prehistoric ones, a plausible one), with the path, height, distance and direction from the reports, as volumes of smoke and dust in 3D. You can look around while it plays; closing it brings back your own place, time and view. The growth of clouds and the wait for the shock wave are sped up. Things close by (a car, a cabin, mammoths, a sauropod) give the scale and throw shadows that swing round as the fireball passes; then the blast front crosses the land and hits. The sound is synthesised and keeps to the physics: the flash is silent, the ground shakes first, the double boom comes with the shock wave (M or the button on the card turns it off). The things close by and the flattened forest are staged, not taken from the reports. The land around you is the invented one below, with snow or desert where that fits.
- **Invented:** the comet and the landscape.

## Add-on API

`sim.js` exposes `window.MeteorSim` for other modules: `getObserver()` (lat, lon, date, local sidereal time, Sun and Moon positions), `getPollution()` (Bortle, SQM, limiting magnitude now), `getView()`, `eqToHor`/`horToEq`, `dir`, `azAlt`, `project`/`projectAzAlt`/`unproject`, `terrainAlt`, `setLocation`, `setTime` and `addLayer(fn)`, which draws `fn(ctx, dt, MeteorSim)` every frame over the sky and behind the meteors and landscape. See the comment above `const API` in `sim.js`. A `meteorsim-ready` event fires when it exists.

## Files

- `index.html`, `style.css`: the page and the controls.
- `sim.js`: the simulation (meteors, comet, controls) and a generated-sky fallback.
- `planets.js`: where the planets are, how bright and how far (JPL approximate elements, 1800–2050).
- `skygl.js`: the WebGL2 renderer: the real sky, the HDR picture, bloom and film.
- `land.js`: the landscape's shapes and its shader (lake, trees, mountains, snow, desert).
- `meteor-pass.js`: meteors and their trains.
- `impact-pass.js`, `impacts.js`, `impact-sound.js`: the volumes, the script and the sound of the famous impacts.
- `assets/starmap_8k.jpg`, `assets/starmap_4k.jpg`: the star map. The 8K version loads on large screens.
- `assets/sky32k/`, `assets/sky64k/`: the 32K and 64K star maps cut into 512 and 2048 tiles. Only the tiles in view load, once zoomed in past what the coarser map can show; 32K tiles fill in first, then 64K on top. Made with `tools/slice_starmap.py` from NASA's `starmap_2020_32k.exr` and `starmap_2020_64k.exr`.

## Credits

Star map: NASA/Goddard Space Flight Center Scientific Visualization Studio, [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/). Gaia DR2: ESA/Gaia/DPAC. Converted from the 8K, 32K and 64K OpenEXR originals to sRGB JPEG.
