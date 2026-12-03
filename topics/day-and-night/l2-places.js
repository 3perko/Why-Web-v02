// Day and night, level 2, part B: two places away from the model of the Sun and the globe.
//   "garden" — a sundial garden on a round base. The Sun rides its arc from east to west while the real shadow of an
//              upright stick swings round and changes length (step `sky`).
//   "map"    — a flat map of the world. Daylight and night slide across it and six cities show their own time
//              (step `world`, a Simulation: a slider for the universal time and a toggle that lets time run).
// No text lives here: Labels and control names come from the content file by key.
import * as THREE from 'three';
import { C, lerp, smooth, RAD } from '../../assets/shared/util.js';
import { garden as makeGarden } from '../../assets/l2/garden.js';
import { worldMap } from '../../assets/l2/worldmap.js';

// City, latitude, longitude, hours ahead of universal time. These are the zones' standard offsets all year round:
// daylight-saving ("summer") time is deliberately ignored.
// `roomy` and `tight` say where the city's Label sits when the map is large on the screen and when it is small: [row, side].
//   row:  the Labels stand in tidy rows that belong to the board, so they keep their places at every screen size.
//         roomy: 'top' / 'bottom' = just inside the upper / lower edge of the map, near the pins;
//         tight: 'above' = over the Sun's rail, 'below' and 'below2' = two rows under the board, so that the small map stays free.
//   side: −1 = to the left of the pin, 0 = centred on it, 1 = to the right. Chosen so that no two Labels ever touch.
const CITIES = [
  { key: 'cityNewYork', lat: 40.71, lon: -74.01, offset: -5, roomy: ['top', 0], tight: ['above', -1] },
  { key: 'citySaoPaulo', lat: -23.55, lon: -46.63, offset: -3, roomy: ['bottom', -1], tight: ['below', -1] },
  { key: 'cityLagos', lat: 6.52, lon: 3.38, offset: 1, roomy: ['bottom', 1], tight: ['below2', 0] },
  { key: 'cityDelhi', lat: 28.61, lon: 77.21, offset: 5.5, roomy: ['top', -1], tight: ['above', -1] },
  { key: 'cityTokyo', lat: 35.68, lon: 139.69, offset: 9, roomy: ['top', 0], tight: ['above', 1] },
  { key: 'citySydney', lat: -33.87, lon: 151.21, offset: 10, roomy: ['bottom', 0], tight: ['below', 1] },
];

export default function part(L, places) {
  /* ------------------------------------------------------------ cameras that fit the exhibit to the screen */
  // Both exhibits are wide. A camera at a fixed distance would either leave them small on a desktop or cut them off on a
  // tall tablet, so these cameras work out their own distance: a box of w × h world units around `look`, seen from the
  // direction `from`, fills the part of the screen that the panel leaves free. The stage asks for `pos` again whenever it refits.
  const box = (w, h, from) => ({ w, h, dir: new THREE.Vector3(...from).normalize() });
  const perUnit = (b) => { const st = L.stage, f = st.free || st; return Math.max(Math.min((f.w - 24) / b.w, (f.h - 28) / b.h), 1); };   // pixels per world unit
  const view = (look, pick) => {
    const pos = [0, 0, 0];
    return { look, get pos() {
      const b = pick(), d = L.stage.h / (2 * Math.tan(L.camera.fov * RAD / 2) * perUnit(b)) / Math.max(1, L.stage.fit);   // the stage multiplies by `fit` afterwards
      pos[0] = look[0] + b.dir.x * d; pos[1] = look[1] + b.dir.y * d; pos[2] = look[2] + b.dir.z * d;
      return pos;
    } };
  };
  // the stage refits by itself when the free part changes size; this also catches a change of its shape alone
  let framed = 0;
  const keepFramed = () => { const f = L.stage.free, k = f ? f.w * 8192 + f.h : 0; if (k !== framed) { framed = k; L.refit(); } };

  /* ------------------------------------------------------------ garden: the Sun's path and the sundial */
  const garden = makeGarden(L); L.scene.add(garden); places.add('garden', garden);
  const GARDEN_BOX = box(11.2, 7.4, [0, .27, 1]);
  const gardenLabels = {
    east: L.label(garden.at.east, 'east', { dx: -26, dy: 58 }),
    west: L.label(garden.at.west, 'west', { dx: 26, dy: 58 }),
    midday: L.label(garden.at.midday, 'midday', { dx: 54, dy: -44 }),
    shadow: L.label(garden.at.tip, 'shadow', { dx: 0, dy: 64 }),
  };
  // Sky and light: [at midday, with the Sun low, with the Sun gone]. The loop blends between them without creating anything per frame.
  const SKY = { top: [C('#4f9fe6'), C('#6aa6e4'), C('#7f9fd2')], hor: [C('#d8ecfb'), C('#fbe6cf'), C('#f1dccf')], bot: [C('#c9e2f5'), C('#e6dfe2'), C('#dcd8e2')],
    sun: [C('#fff4e0'), C('#ffc994'), C('#ffc994')], sky: [C('#d6e6ff'), C('#dfe2f6'), C('#c2cdee')] };
  const sky = { top: C('#000'), hor: C('#000'), bot: C('#000'), sun: C('#000'), sky: C('#000'), sunI: 0, hemiI: 0 };
  const SKY_KEYS = Object.keys(SKY);
  const DAY = 15, FIRST_HOUR = 5.6, HOURS = 12.8, START_HOUR = 9.6;   // one run of the Sun takes DAY seconds; the step opens in mid-morning
  const gardenAt = (hour) => {
    garden.setHour(hour);
    const s = garden.sunDir, up = garden.sunUp, low = 1 - smooth(.04, .34, s.y);
    L.sunDir.set(s.x, Math.max(s.y, .04), s.z).normalize();           // the scene's light comes from the model Sun: a real shadow
    for (const k of SKY_KEYS) sky[k].lerpColors(SKY[k][0], SKY[k][1], low).lerp(SKY[k][2], 1 - up);
    sky.sunI = 3.1 * up; sky.hemiI = lerp(1.5, 1.35, up);
    L.envSet(sky);
    if (garden.tipOnLawn) gardenLabels.shadow.show(); else gardenLabels.shadow.hide();
  };

  /* ------------------------------------------------------------ map: daylight sliding over the world */
  const map = worldMap(L, { cities: CITIES.map((c) => [c.lat, c.lon]) }); L.scene.add(map); places.add('map', map);
  // Large on the screen, the map keeps its Labels inside; when it would be narrower than ROOMY pixels, the camera frames
  // the bare board instead and leaves room above and below it for the Labels.
  const ROOMY = 620, ROOMY_BOX = box(12.9, 6.4, [0, .16, 1]), TIGHT_BOX = box(10.9, 8.6, [0, .19, 1]);
  const mapBox = () => (perUnit(ROOMY_BOX) * map.size.w >= ROOMY ? ROOMY_BOX : TIGHT_BOX);
  const cityName = CITIES.map((c) => L.t(c.key));
  const cityLabels = CITIES.map((c, i) => {
    const lab = L.label(map.pins[i].head, 'cityTime', { params: { city: cityName[i], time: L.clock(12 + c.offset) } });
    lab.dot.hidden = true;                                            // the head of the pin is the Label's dot: it shows day or night
    lab.line.style.filter = 'drop-shadow(0 0 1.2px rgba(255, 255, 255, .9))';   // a pale edge keeps the leader visible over the night side
    return lab;
  });
  const QUARTER = .25, RUN = 48;                                      // clocks tick in quarters of an hour; a whole day runs past in RUN seconds
  const world = { utc: 10, shown: -1, playing: true };
  const showTime = (timeCtl) => {
    const q = Math.floor(world.utc / QUARTER + 1e-6) * QUARTER;
    if (q === world.shown) return;
    world.shown = q;
    for (let i = 0; i < CITIES.length; i++) cityLabels[i].set({ city: cityName[i], time: L.clock(q + CITIES[i].offset) });
    if (timeCtl && timeCtl.value !== q) timeCtl.set(q);
  };
  // rows of Labels, as heights on the board (its frame: y = 0 in the middle of the map)
  const H = map.size.h, ROWS = { top: H / 2 - .34, bottom: -H / 2 + .34, above: H / 2 + 1.72, below: -H / 2 - .78, below2: -H / 2 - 1.6 };
  const pinAt = new THREE.Vector3(), rowAt = new THREE.Vector3();
  const toScreen = (v) => { v.project(L.camera); v.y = (-v.y * .5 + .5) * L.stage.h; return v; };
  const placeLabels = () => {
    const tight = mapBox() === TIGHT_BOX, k = L.stage.portrait ? .55 : 1;   // the stage shortens Label offsets on narrow screens by this factor
    L.camera.updateMatrixWorld();
    for (let i = 0; i < CITIES.length; i++) {
      const lab = cityLabels[i], pin = map.pins[i], at = tight ? CITIES[i].tight : CITIES[i].roomy;
      toScreen(pin.head.getWorldPosition(pinAt));
      toScreen(map.board.localToWorld(rowAt.set(pin.position.x, ROWS[at[0]], pin.position.z)));
      lab.dy = (rowAt.y - pinAt.y) / k; lab.dx = at[1] * 2 / k;
    }
  };

  const steps = [
    { id: 'sky', cam: view([0, 1.25, -.3], () => GARDEN_BOX),
      enter() { places.show('garden', () => {
        L.env('day', { dur: 0, fogD: 0, glowAmt: 0, gnd: '#e2ddea' });
        L.shadowCenter.set(0, 0, 0); L.shadowSize = 5.6;
        gardenLabels.east.show(); gardenLabels.west.show(); gardenLabels.midday.show();
        const speed = HOURS / DAY * (L.motion < 1 ? .5 : 1), p0 = START_HOUR - FIRST_HOUR;
        const run = (t) => { gardenAt(FIRST_HOUR + (p0 + t * speed) % HOURS); keepFramed(); };
        run(0); L.loop(run);
      }); } },
    { id: 'world', cam: view([0, 2.3, 0], mapBox),
      enter() { places.show('map', () => {
        L.env('lab', { dur: 0 }); L.sunFrom(-.42, .78, .62, 0);
        L.shadowCenter.set(0, 2.2, 0); L.shadowSize = 7.5;
        world.utc = 10; world.shown = -1; world.playing = true;
        const play = (on) => { world.playing = on; playCtl.set(on); };
        const timeCtl = L.control({ id: 'worldTime', kind: 'range', label: 'worldTime', min: 0, max: 24, step: QUARTER, value: world.utc, show: (v) => L.clock(v),
          onInput: (v) => { world.utc = v % 24; play(false); map.setTime(world.utc); showTime(); } });   // moving the slider by hand stops the clock
        const playCtl = L.control({ id: 'play', kind: 'toggle', label: 'play', icon: 'play', value: true, onInput: (on) => play(on) });
        for (const l of cityLabels) l.show();
        const run = (t, dt) => {
          if (world.playing) world.utc = (world.utc + dt * 24 / RUN * (L.motion < 1 ? .5 : 1)) % 24;
          map.setTime(world.utc); showTime(world.playing ? timeCtl : null); placeLabels(); keepFramed();
        };
        run(0, 0); L.loop(run);
      }); } },
  ];
  return { steps };
}
