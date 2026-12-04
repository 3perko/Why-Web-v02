// Where does rain come from, level 2, second part: two exhibits that look up into the sky.
//   "column" — a small piece of country with a measuring staff that reaches 3.5 km up. Warm air rises from the ground, the
//              staff shows how cold it is at each height, a cloud with a flat base stands where the vapour starts to condense,
//              and a magnifying glass shows droplets gathering on specks of dust (step `cloud`).
//   "storm"  — a staff of 12 km and a cloud cut open: droplets and raindrops below the 0 °C level, ice crystals and
//              snowflakes above it. A slider for the temperature at the ground decides what arrives there, and a choice
//              swaps the rain cloud for a thundercloud in which a hailstone rides the rising air (step `falling`, a Simulation).
// No text lives here: Labels and control names come from the content file by key.
import * as THREE from 'three';
import { mesh, group, anchor } from '../../assets/shared/shapes.js';
import { clamp, lerp, smooth } from '../../assets/shared/util.js';
import { airColumn, thermal, dropletView, cutCloud, precipitation, hailRide, hailSection, RAIN_CLOUD, THUNDER_CLOUD } from '../../assets/l2/sky-column.js';
import { cloud, vapour, flowArrow, magnifier } from '../../assets/l2/weather.js';
import { framing } from './l2-view.js';

export default function part(L, places) {
  const F = framing(L);
  /** A thin line from a to b ([x, y, z]), for joining a magnifying glass to the spot it looks at. */
  const link = (parent, a, b, color = '#ffffff') => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
    const m = mesh(new THREE.CylinderGeometry(.012, .012, len, 8), L.mat('glow', { color }), { parent, cast: false, receive: false });
    m.position.copy(va).lerp(vb, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize());
    return m;
  };
  const ring = (parent, at, r, color = '#ffffff') => { const m = mesh(new THREE.TorusGeometry(r, .016, 8, 40), L.mat('glow', { color }), { parent, pos: at, cast: false, receive: false }); L.anim(m, () => m.quaternion.copy(L.camera.quaternion)); return m; };

  /* ------------------------------------------------------------ column: how a cloud is born */
  const column = places.add('column', group(L.scene)); column.name = 'column';
  const GROUND = 20, LAPSE = 6, BASE_KM = 2;                    // °C at the ground, °C colder per kilometre, where the cloud begins
  const air = airColumn(L, { r: 2, km: 3.5, unit: 1.5, ground: GROUND, lapse: LAPSE }); column.add(air);
  const baseY = air.y(BASE_KM);
  const cumulus = cloud(L, { seed: 4, w: 3.2, h: 1.55, d: 1.7, puffs: 12 }); cumulus.position.set(.15, baseY, -.1); column.add(cumulus);
  // the level where the vapour starts to condense: a faint sheet with a rim
  const sheet = group(column, [0, baseY, 0]);
  mesh(new THREE.CircleGeometry(2.3, 64).rotateX(-Math.PI / 2), L.mat('glow', { color: '#ffffff', opacity: .2, side: THREE.DoubleSide }), { parent: sheet, cast: false, receive: false }).renderOrder = 2;
  mesh(new THREE.TorusGeometry(2.3, .012, 6, 96).rotateX(Math.PI / 2), L.mat('glow', { color: '#ffffff' }), { parent: sheet, cast: false, receive: false });
  // warm air rising: two bubbles, one after the other, and the vapour they carry (shown as dots)
  const bubbles = [thermal(L, { r: .34 }), thermal(L, { r: .3, dots: 7 })];
  for (const b of bubbles) column.add(b);
  const steam = vapour(L, { count: 60, rise: baseY - air.ground - .1, size: .03, sources: [{ x: .2, z: .35, rx: .7, rz: .5, y: air.ground + .05 }] }); steam.rate = .55; column.add(steam);
  const RISE = 8;                                               // seconds for a bubble to climb to the cloud
  const lift = (t) => {
    bubbles.forEach((b, i) => {
      const u = ((t / RISE + .42 + i * .5) % 1 + 1) % 1, y = lerp(air.ground + .42, baseY + .28, u);
      b.position.set(.25 + Math.sin(u * 5 + i * 2) * .1 - i * .32, y, .5 - i * .35);
      b.setSize(smooth(0, .1, u) * (1 - smooth(.9, 1, u)) * lerp(1, 1.38, u));       // rising air spreads out
    });
    const lead = bubbles[0], u = clamp((lead.position.y - air.ground) / (baseY - air.ground));
    air.setPointer(u * BASE_KM);
  };
  const upArrow = flowArrow(L, { points: [[1.2, air.y(.35), .7], [1.32, air.y(.95), .7], [1.2, air.y(1.55), .7]], color: '#f08a2e', r: .04 }); column.add(upArrow);
  // the magnifying glass and what it shows
  const LENS = [3.55, baseY + .95, .5], SPOT = [1.05, baseY + .62, .95];
  const lens = magnifier(L, { r: 1.08 }); lens.position.set(...LENS); column.add(lens);
  const close = dropletView(L, { r: 1.08 }); lens.inside.add(close);
  ring(column, SPOT, .17); link(column, [SPOT[0] + .17, SPOT[1] + .03, SPOT[2]], [LENS[0] - 1.1, LENS[1] - .1, LENS[2]]);

  const heightLabel = (km) => L.label(air.mark(km), km ? 'heightTemp' : 'groundTemp', { params: { km: L.num(km), temp: L.num(GROUND - LAPSE * km) } });
  const colLab = {
    h0: heightLabel(0), h1: heightLabel(1), h2: heightLabel(2), h3: heightLabel(3),
    risingAir: L.label(upArrow.at.mid, 'risingAir'),
    cloudBase: L.label(anchor(column, [-1.2, baseY, 1.6]), 'cloudBase'),
    cloudIs: L.label(cumulus.top, 'cloudIs'),
    dust: L.label(close.at.dust, 'dust'),
    droplet: L.label(close.at.droplet, 'droplet'),
    vapourDots: L.label(close.at.vapour, 'vapourDots'),
  };
  const colShow = (name, x, y, z) => F.put(colLab[name], new THREE.Vector3(x, y, z));

  /* ------------------------------------------------------------ storm: what falls from a cloud */
  const storm = places.add('storm', group(L.scene)); storm.name = 'storm';
  const UNIT = .5;
  const sky = airColumn(L, { r: 2.6, km: 12, unit: UNIT, ground: 12, lapse: LAPSE, staffX: -2.95, decor: .36 }); storm.add(sky);
  const G = sky.ground;
  const frame = group(storm, [0, G, 0]);                        // heights in this frame: 0.5 for every kilometre above the ground
  const kinds = {};
  for (const [name, shape, shades] of [['rain', RAIN_CLOUD, ['#8497c0', '#aebfe0', '#c6d6ef']], ['thunder', THUNDER_CLOUD, ['#62739f', '#9fb2d8', '#c6d6ef']]]) {
    const g = group(frame), c = cutCloud(L, { shape, shades }); g.add(c);
    const fall = precipitation(L, { cloud: c, ground: 0, specks: name === 'rain' ? 150 : 260, count: name === 'rain' ? 56 : 70 }); g.add(fall);
    kinds[name] = { g, cloud: c, fall, shape };
  }
  // in the thundercloud: air that rushes upwards, and a hailstone that rides it
  const T = kinds.thunder;
  const updraft = [flowArrow(L, { points: [[-.5, .75, .22], [-.62, 2.0, .22], [-.5, 3.4, .22]], color: '#f08a2e', r: .05 }), flowArrow(L, { points: [[.5, .85, .22], [.42, 1.6, .22], [.46, 2.5, .22]], color: '#f08a2e', r: .05 })];
  const hail = hailRide(L, { ground: 0, z: .2 });
  T.g.add(...updraft, hail);
  const HAIL_LENS = [2.68, 3.62, .4];
  const hailLens = magnifier(L, { r: .8, tint: '#dcecf8', handle: false }); hailLens.position.set(...HAIL_LENS); T.g.add(hailLens);
  const section = hailSection(L, { r: .58, rings: hail.trips }); hailLens.inside.add(section);
  link(T.g, [1.2, 3.2, .3], [HAIL_LENS[0] - .8, HAIL_LENS[1] - .12, HAIL_LENS[2]]);
  // the level where it is 0 °C: a faint sheet, and a blue line across the cut face
  const zero = group(frame);
  mesh(new THREE.CircleGeometry(3.0, 64).rotateX(-Math.PI / 2), L.mat('glow', { color: '#bfe2ff', opacity: .26, side: THREE.DoubleSide }), { parent: zero, cast: false, receive: false }).renderOrder = 2;
  mesh(new THREE.BoxGeometry(5.6, .022, .022), L.mat('glow', { color: '#2f7fe0' }), { parent: zero, pos: [-.15, 0, .09], cast: false, receive: false });
  const zeroMark = anchor(zero, [2.65, 0, .09]);
  const stormLab = {
    ground: L.label(sky.mark(0), 'groundIs', { params: { temp: '' } }),
    zero: L.label(zeroMark, 'zeroLevel'),
    crystals: L.label(anchor(frame, [1.05, 1.75, .1]), 'crystals'),
    droplets: L.label(anchor(frame, [1.25, .72, .1]), 'droplets'),
    asRain: L.label(anchor(frame, [.9, .22, .1]), 'asRain'), asSleet: L.label(anchor(frame, [.9, .22, .1]), 'asSleet'), asSnow: L.label(anchor(frame, [.9, .22, .1]), 'asSnow'),
    updraft: L.label(updraft[0].at.mid, 'updraft'),
    hail: L.label(hail.stone, 'hailstone'),
    layers: L.label(section.at.rim, 'hailLayers'),
    cloudTop: L.label(T.cloud.at.top, 'cloudTop'),
    crystalsHigh: L.label(anchor(frame, [-.55, 4.2, .1]), 'crystals'),
  };
  const stormShow = (name, x, y, z, params) => F.put(stormLab[name], new THREE.Vector3(x, G + y, z), params);

  const STORM_VIEW = {
    rain: F.cam({ look: [.45, G + 1.1, 0], box: F.box(8.0, 4.7, [0, .1, 1]) }, { look: [.42, G + 1.15, 0], box: F.box(7.5, 4.6, [0, .12, 1]) }),
    thunder: F.cam({ look: [.6, G + 2.6, 0], box: F.box(8.0, 7.6, [0, .06, 1]) }, { look: [.45, G + 2.65, 0], box: F.box(7.7, 7.5, [0, .08, 1]) }),
  };

  const sunlight = () => { L.env('day', { dur: 0, fogD: 0, glowAmt: 0, gnd: '#e2ddea' }); L.sunFrom(-.5, .8, .45, 0); };
  const steps = [
    { id: 'cloud', cam: F.cam({ look: [.75, 2.75, 0], box: F.box(9.6, 7.8, [.04, .12, 1]) }, { look: [.72, 2.85, 0], box: F.box(8.7, 7.6, [.04, .14, 1]) }),
      enter() { places.show('column', () => {
        sunlight(); L.shadowCenter.set(0, 2, 0); L.shadowSize = 5;
        F.clear(); L.loop(F.arrange);
        lift(0); L.loop((t) => lift(t * (.4 + .6 * L.motion)));
        const narrow = F.tight();
        lens.handle.rotation.z = Math.PI * (narrow ? .1 : .27);     // on a slim screen the handle would leave the picture
        colShow('h0', -3.35, air.y(0) + .02, 0); colShow('h1', -3.35, air.y(1), 0); colShow('h2', -3.35, air.y(2), 0); colShow('h3', -3.35, air.y(3), 0);
        colShow('droplet', 4.4, baseY + 2.45, .5); colShow('dust', narrow ? 2.85 : 3.6, baseY - .55, .5);
        if (narrow) return;
        colShow('risingAir', 2.55, air.y(.95), .7); colShow('cloudBase', -1.0, baseY - .42, 1.6); colShow('cloudIs', .2, baseY + 2.2, 0); colShow('vapourDots', 2.4, baseY + 2.45, .5);
      }); } },

    { id: 'falling', cam: STORM_VIEW.rain,
      enter() { places.show('storm', () => {
        sunlight(); L.shadowCenter.set(0, 2.5, 0); L.shadowSize = 7;
        L.loop(F.arrange);
        const sim = { kind: 'rain', temp: 12 };
        const reaches = L.readout({ label: 'reachesGround' }), level = L.readout({ label: 'zeroLevelAt' }), stone = L.readout({ label: 'hailReadout' });
        const degrees = (t) => (t < 0 ? L.t('degreesBelow', { t: L.num(-t) }) : L.t('degrees', { t: L.num(t) }));
        let told = '';
        const apply = () => {
          const { kind, temp } = sim, thunder = kind === 'thunder', K = kinds[kind];
          const km = temp / LAPSE, y = km * UNIT;                       // the 0 °C level, in kilometres and in the frame's units
          for (const k in kinds) kinds[k].g.visible = k === kind;
          sky.setGround(temp);
          const sleet = temp > 0 && temp < 3 ? 1 - temp / 3 : 0;
          K.fall.setZero(temp <= 0 ? -Infinity : y, sleet);
          zero.visible = temp > 0; zero.position.y = Math.max(y, 0);
          const what = temp <= 0 ? 'snow' : temp < 3 ? 'sleet' : 'rain';
          const plain = what === 'rain' ? L.t('fallsRain') : what === 'sleet' ? L.t('fallsSleet') : L.t('fallsSnow');
          const withHail = what === 'rain' ? L.t('fallsHailRain') : what === 'sleet' ? L.t('fallsHailSleet') : L.t('fallsHailSnow');
          reaches.set(thunder ? withHail : plain);
          level.set(temp > 0 ? L.t('kmUp', { km: L.num(km, 1) }) : L.t('frostAllTheWay'));
          if (!thunder) stone.set(L.t('noHail'));
          // Labels
          F.clear(); for (const l of Object.values(stormLab)) l.hide();
          const narrow = F.tight(), top = K.shape.top * UNIT;
          // every caption has a place of its own: the ground and what arrives there on the face of the stand, the 0 °C level
          // at the right end of its line, the rest beside the cloud on the right (or, in the thundercloud, on the left)
          stormShow('ground', -1.9, -.62, 0, { temp: degrees(temp) });
          if (temp > 0 && y < top + .6) stormShow('zero', 3.2, y, .09);
          stormShow({ rain: 'asRain', sleet: 'asSleet', snow: 'asSnow' }[what], 1.75, -.62, .1);
          if (thunder) {
            stormShow('hail', -2.25, 3.3, .2);
            if (!narrow) { stormShow('updraft', -2.3, 2.0, .22); stormShow('layers', 2.5, 2.52, .4); stormShow('cloudTop', -1.9, top + .5, 0); }
          } else if (!narrow) {
            if (y < top - .5) stormShow('crystals', 3.4, Math.max(2.05, y + .78), .1);
            if (y > .8) stormShow('droplets', 3.6, Math.min(.95, y - .72), .1);
          }
          if (told !== kind) { told = kind; L.goCam(STORM_VIEW[kind], L.instant ? 0 : 1.4); }
        };
        L.control({ id: 'cloud-kind', kind: 'choice', label: 'cloudKind', value: 'rain', options: [{ value: 'rain', label: 'rainCloud' }, { value: 'thunder', label: 'thunderCloud' }],
          onInput: (v) => { L.instant = false; sim.kind = v; apply(); } });
        L.control({ id: 'ground-temperature', kind: 'range', label: 'groundTemperature', min: -10, max: 30, step: 1, value: sim.temp, show: degrees,
          onInput: (v) => { L.instant = false; sim.temp = v; apply(); } });
        apply();
        // the hailstone's readout and its cut-open twin follow the ride
        let shown = '';
        L.loop(() => {
          if (sim.kind !== 'thunder') { shown = ''; return; }
          const rings = hail.falling ? hail.trips : hail.trip - 1 + (hail.grown * hail.trips - (hail.trip - 1) > .7 ? 1 : 0);
          const key = hail.trip + '/' + rings + (hail.falling ? 'f' : '');
          if (key === shown) return;
          shown = key; section.setRings(rings);
          stone.set(L.t(hail.falling ? 'hailFalls' : 'hailTrip', { n: hail.trip, mm: L.num(Math.round(lerp(4, 40, hail.grown) / 2) * 2) }));
        });
      }); } },
  ];
  return { steps };
}
