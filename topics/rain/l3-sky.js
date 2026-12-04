// Rain, level 3 (ages 16 and up), part A: the large scenes.
//   budget     the photographic Earth with the yearly fluxes of the water cycle
//   lifting    Simulation: a parcel of air is lifted, cools, and reaches its condensation level
//   engine     a cumulonimbus: latent heat as the engine of a storm
//   measuring  Simulation: a rain gauge, the drops of a given rain rate, a radar and its reflectivity
//   open       the whole Earth turning; a calm view of it is also the scene behind the quiz
// Units: the Earth scenes use Earth radii; the weather scenes kilometres (x = downwind, y = height above sea level,
// the camera looks along −Z); the foreground of "measuring" is in metres and its far layer is drawn at 40 m per km.
// A place is built when it is first shown. No text lives here: Labels, control names and read-outs are content keys.
import * as THREE from 'three';
import { group, anchor, mesh } from '../../assets/shared/shapes.js';
import { RAD, TAU, clamp, lerp, smooth, latLon } from '../../assets/shared/util.js';
import { fontReady } from '../../core/content.js';
import { earth, earthMedia } from '../../assets/l3/earth.js';
import { stars } from '../../assets/l3/sky.js';
import { line, circle, dot } from '../../assets/l3/lines.js';
import { cloud, cumulusField, cumulonimbusField, layerField } from '../../assets/l3/weather-clouds.js';
import { landscape, plainsHeight, ridgeHeight, heightScale, flowArrow, curve, meadow } from '../../assets/l3/weather-land.js';
import { rainGauge, rainStreaks, radarScan, dbzOf, mpSlope, shareAbove, DBZ_COLOURS } from '../../assets/l3/weather-radar.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const orbitCam = (d, az, el, look = [0, 0, 0]) => [look[0] + d * Math.sin(az * RAD) * Math.cos(el * RAD), look[1] + d * Math.sin(el * RAD), look[2] + d * Math.cos(az * RAD) * Math.cos(el * RAD)];
const unit = (a) => V(a[0], a[1], a[2]).normalize();
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, parent, style) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (style) e.style.cssText = style; parent && parent.append(e); return e; };

// lifting: the physics of a rising parcel
const DRY = 9.8, DEW = 1.8, MOIST = 6;           // °C per km: dry adiabat, fall of the dew point in unsaturated rising air, saturated adiabat (a mean value)
const ESPY = 1 / (DRY - DEW);                    // km of lift per degree between temperature and dew point: 125 m
const saturation = (t) => 6.112 * Math.exp(17.62 * t / (243.12 + t));       // hPa over water (Magnus)
// measuring
const HOUR = 12;                                 // seconds in which the gauge shows one hour of rain
const BIG = 2;                                   // mm: "big drops" of the read-outs

export default async function part(L, places) {
  await fontReady('l3', 600);                    // the numerals of the scales are drawn in the language's font
  const media = await earthMedia(L, { moon: false, sharpNight: false });
  if (L.stage.shot) await media.sharp;           // screenshots show the final maps
  const P = {};
  for (const name of ['budget', 'lifting', 'engine', 'measuring', 'open', 'quiz']) P[name] = places.add('sky-' + name, group(L.scene));
  const FOV = L.camera.fov;
  /** What every place sets first: environment, Sun, bloom, shadows, lens. */
  function stage({ env = 'space', over = {}, sun, bloom = [.5, .55, 1], shadow = [0, 0, 0, 14] }) {
    L.env(env, { ...over, dur: 0 }); L.sunFrom(sun.x, sun.y, sun.z, 0);
    if (L.bloom) { L.bloom.strength = bloom[0]; L.bloom.radius = bloom[1]; L.bloom.threshold = bloom[2]; }
    L.shadowCenter.set(shadow[0], shadow[1], shadow[2]); L.shadowSize = shadow[3];
    if (L.camera.fov !== FOV) { L.camera.fov = FOV; L.camera.updateProjectionMatrix(); }
  }
  const once = (make) => { let made = null; return () => made || (made = make()); };
  // Labels that need another place for their caption on narrow screens: tune(label, dx, dy) in pixels
  const tuned = [];
  const tune = (lab, dx, dy) => { tuned.push({ lab, wide: [lab.dx, lab.dy], narrow: [dx / .55, dy / .55] }); return lab; };      // the stage shortens leaders by 0.55 there
  L.anim(L.scene, () => { for (const t of tuned) { const o = L.stage.portrait ? t.narrow : t.wide; t.lab.dx = o[0]; t.lab.dy = o[1]; } });
  /** A wide screen shows all these Labels at once; a narrow one shows the groups in turns of six seconds. */
  const inTurns = (...groups) => {
    const turn = (n) => { const all = !L.stage.portrait; groups.forEach((labels, i) => { for (const l of labels) { if (all || i === n) l.show(); else l.hide(); } }); };
    turn(0); L.loop((t) => turn(Math.floor(t / 6) % groups.length));
  };
  const note = (key, params) => { const p = document.createElement('p'); p.className = 'sim-note'; p.textContent = L.t(key, params); L.widget(p); return p; };
  const signed = (x, digits = 0) => { const r = Math.abs(x) < .5 * 10 ** -digits ? 0 : x; return (r < 0 ? '−' : '') + L.num(Math.abs(r), digits); };
  const celsius = (x, digits = 0) => L.t('celsius', { t: signed(x, digits) });

  /* ------------------------------------------------------------ the Earth of budget, open and the quiz */
  const world = earth(L, { media }), sky = stars(L);
  const overlays = [];
  /** Complete state of the shared Earth; the three places that show it call it first. */
  function globe({ place, sun, axis, face, speed = 0, lights = 1, drift = .0003, show = [] }) {
    stage({ env: 'space', sun });
    P[place].add(world, sky);
    world.sun.copy(sun); world.setAxis(axis); world.face(face[0], face[1]); world.speed = speed; world.lights = lights; world.drift = drift;
    for (const o of overlays) o.visible = show.includes(o);
  }

  /* ------------------------------------------------------------ budget: the yearly fluxes */
  const B = { cam: orbitCam(4.75, 0, 9), sun: V(-.52, .34, .78).normalize(), axis: V(.16, .97, .13).normalize(), lon: -40 };
  B.c = unit(B.cam);
  const fluxes = group(world.spin); overlays.push(fluxes);
  const labB = {};
  {
    // a path over the globe from [lat, lon] to [lat, lon]: h(t) gives its height above the ground along the way
    const over = (a, b, h, n = 40) => {
      const A = latLon(a[0], a[1]), Bv = latLon(b[0], b[1]), angle = A.angleTo(Bv), pts = [];
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push(A.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(Bv, Math.sin(t * angle)).normalize().multiplyScalar(1 + h(t))); }
      return pts;
    };
    const AIR = .2, rise = (top) => (t) => .004 + top * Math.sin(t * Math.PI / 2), fall = (top) => (t) => .004 + top * Math.cos(t * Math.PI / 2);
    const WARM = '#ffb648', COOL = '#6cc4ff', PALE = '#eef3ff', RIVER = '#59e0c8';
    // widths in proportion to the fluxes (thousands of km³ a year)
    const flux = (pts, amount, color) => fluxes.add(flowArrow(L, pts, { color, width: 1.4 + 4.2 * amount / 434, head: .05 + .05 * Math.sqrt(amount / 434), dash: [.03, .016], flow: .035 }));
    flux(over([25, -19], [14, -44], rise(AIR)), 434, WARM);                       // evaporation from the ocean, carried west by the trade winds
    flux(over([17, -23], [0, -16], fall(AIR)), 398, COOL);                        // most of it rains back into the ocean
    flux(over([13, -46], [3, -59], () => AIR + .004), 36, PALE);                  // the rest crosses the coast as vapour
    flux(over([2, -60], [-9, -68], fall(AIR)), 107, COOL);                      // rain and snow over land
    flux(over([-20, -46], [-10, -57], rise(AIR * .72)), 71, WARM);                // evaporation and transpiration from land
    flux([[-6, -64], [-4, -60], [-2.6, -56], [-1.2, -52], [.6, -49], [3, -45]].map(([la, lo]) => latLon(la, lo, 1.006)), 36, RIVER);       // the Amazon carries the difference back
    const at = (lat, lon, h = .006) => anchor(world.spin, latLon(lat, lon, 1 + h).toArray());
    const hide = { obj: world, r: 1 };
    labB.evapOcean = L.label(at(20.5, -30, AIR * .58), 'evapOcean', { dx: 70, dy: -74, occluder: hide });
    labB.rainOcean = L.label(at(8, -19.5, AIR * .62), 'rainOcean', { dx: 84, dy: 30, occluder: hide });
    labB.transport = L.label(at(8, -52.5, AIR), 'transport', { dx: -40, dy: -92, occluder: hide });
    labB.rainLand = L.label(at(-4, -64.5, AIR * .6), 'rainLand', { dx: -84, dy: -30, occluder: hide });
    labB.evapLand = L.label(at(-15.5, -51, AIR * .42), 'evapLand', { dx: -70, dy: 78, occluder: hide });
    labB.runoff = L.label(at(1.2, -47.5), 'runoff', { dx: 76, dy: 96, occluder: hide });
    labB.air = L.label(V(-.2, 1.03, .12), 'inTheAir', { dx: 60, dy: -34 });
    tune(labB.evapOcean, 30, -70); tune(labB.rainOcean, 46, 30); tune(labB.transport, -10, -92); tune(labB.rainLand, -40, -34); tune(labB.evapLand, -30, 80); tune(labB.runoff, 30, 96); tune(labB.air, 20, -30);
  }

  /* ------------------------------------------------------------ open and the quiz */
  const O = { cam: orbitCam(5.6, -6, 18), sun: V(.5, .22, .84).normalize(), axis: V(-.2, .93, .3).normalize() };
  O.c = unit(O.cam);
  const labO = {
    vapour: L.label(O.c.clone().multiplyScalar(.62).addScaledVector(V(.62, .5, 0), 1).normalize().multiplyScalar(1.012), 'moreVapour', { dx: 70, dy: -60, occluder: { obj: world, r: .98 } }),
    clouds: L.label(O.c.clone().multiplyScalar(.8).addScaledVector(V(-.5, -.36, 0), 1).normalize().multiplyScalar(1.005), 'aerosols', { dx: -60, dy: 84, occluder: { obj: world, r: .98 } }),
  };
  tune(labO.vapour, 20, -70); tune(labO.clouds, -10, 84);
  const Q = { cam: orbitCam(7.4, 8, 12), sun: V(-.6, .2, .77).normalize(), axis: V(.25, .94, .2).normalize() };

  /* ------------------------------------------------------------ lifting: the Simulation */
  const LIFT = { T: 24, Td: 12, mech: 'convection', sun: V(-.5, .62, .6).normalize(), land: [-8, 6], centre: { convection: -17, mountain: 1, front: -17 },
    top: { convection: 3 }, nose: -19.2, fov: 12 };
  // a long lens from low above the plain: little perspective, so that heights can be read against the scale, and the clouds stand against the sky
  const liftCam = (mech) => { const cx = LIFT.centre[mech]; return { pos: [cx + 1.4, .75, 39], look: [cx, 2.85, 0] }; };
  /** Height of the frontal surface: the blunt nose of the cold air and its rise behind it (far steeper than a real front). */
  const frontAt = (x) => { const u = x - LIFT.nose; return u <= 0 ? 0 : 2.6 * (1 - Math.exp(-u / 1.6)) + .22 * u; };
  const lifting = once(() => {
    const g = P.lifting, A = LIFT, [LX, LZ] = A.land, ridge = ridgeHeight({ at: 1.6, crest: 2.6, windward: 4.6, lee: 3.6 }), plain = plainsHeight(25, .05);
    // the ridge ends before the camera: we look along it at its cross-section
    const relief = (x, z) => lerp(plain(x, z), ridge(x, z), 1 - smooth(-2, 7, z));
    const land = landscape(L, { size: [72, 84], seg: [300, 280], height: (x, z) => relief(x + LX, z + LZ), dark: [[A.centre.convection - LX, .6 - LZ, 1.5]], towns: [[-23.5 - LX, -6 - LZ, 1.3], [-12 - LX, -13 - LZ, .9]], seed: 4 });
    land.position.set(LX, 0, LZ); g.add(land);
    const ground = (x, z) => land.height(x - LX, z - LZ);

    // the scale of heights and the level of condensation
    const marks = []; for (let k = 1; k <= 6; k++) marks.push([k, L.t('km', { n: L.num(k) })]);
    const scale = A.scale = heightScale(L, { top: 6.3, marks, size: .24, tick: .15, side: 1 }); g.add(scale);
    const level = A.level = group(g);
    level.add(line(L, [[-3, 0, 0], [3.2, 0, 0]], { color: '#ffffff', width: 1.5, opacity: .85, dash: [.16, .1] }));
    A.levelAt = anchor(level, [-1.9, 0, 0]);

    // the parcel: a ring that swells as the pressure around it falls, and the path it takes
    const parcel = A.parcel = group(g);
    const ring = circle(L, .17, { color: '#ffd9a0', width: 2.2 }); ring.rotation.x = Math.PI / 2; parcel.add(ring);
    const core = dot(L, { color: '#ffe9c4', size: 2.2 }); parcel.add(core);        // sized for the long lens
    A.ring = ring; A.core = core;
    A.path = line(L, [[0, 0, 0], [0, 1, 0]], { color: '#ffe2b8', width: 1.3, opacity: .55, dash: [.11, .09] }); g.add(A.path);
    const upslope = [];
    for (let x = -2.7; x <= 1.75; x += .15) { let y = 0; for (const z of [0, .35, .7, 1.05, 1.4]) y = Math.max(y, ground(x, z)); upslope.push([x, y + .16, .7]); }
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < upslope.length - 1; i++) upslope[i][1] = Math.max(upslope[i][1], (upslope[i - 1][1] + upslope[i][1] * 2 + upslope[i + 1][1]) / 4);
    const glide = [[A.centre.front - 3.2, .14, 0], [A.nose - .5, .14, 0]];
    for (let x = A.nose - .1; x <= A.centre.front + 2.9; x += .15) glide.push([x, frontAt(x) + .16 + .1 * smooth(A.nose - .1, A.nose + .6, x), 0]);
    A.paths = { convection: [[A.centre.convection, .14, .6], [A.centre.convection, 6.2, .6]], mountain: upslope, front: glide };
    A.top.mountain = upslope[upslope.length - 1][1] - .16; A.top.front = glide[glide.length - 1][1] - .26;
    // the wind above the parcel: over the ridge and down its lee side, or up over the cold air
    const stream = (cx, rise) => [0, 1].map((i) => { const pts = []; for (let x = cx - 3.2; x <= cx + 3.45; x += .35) pts.push([x, .95 + i * .85 + rise(x) * (1 - .12 * i), .3]); return curve(pts, 40); });
    A.streams = { mountain: stream(A.centre.mountain, (x) => .8 * ridge.profile(x)), front: stream(A.centre.front, (x) => frontAt(x)) };

    // convection: cumulus over the plain, their bases all at the one level
    const main = cumulusField({ width: 3.3, depth: 2.6, height: 2.1, seed: 5, turrets: 11 }), side = cumulusField({ width: 2.7, depth: 2.2, height: 1.5, seed: 12, turrets: 7 });
    const look = { voxel: .07, band: .3, sun: A.sun, sigma: 15, erode: .6, freq: .6, soft: .32, shade: 2.3 };
    const c0 = cloud(L, { field: main, size: [4.5, 2.8, 3.7], lift: .13, ...look, name: 'cumulus' }), c1 = cloud(L, { field: side, size: [3.8, 2.2, 3.3], lift: .13, ...look, name: 'cumulus' });
    const c2 = cloud(L, { from: c0, ...look }), c3 = cloud(L, { from: c1, ...look }), c4 = cloud(L, { from: c1, ...look });
    const cx = A.centre.convection;
    // all at nearly the distance of the scale, so that every base can be read against it
    A.cumuli = [[c0, cx, .2, 1], [c1, cx + 5.4, -2.2, .95], [c2, cx - 5.7, -1.5, .8], [c3, cx + 10.6, 1, 1.1], [c4, cx - 11.2, -2.5, 1.2]];
    for (const [c, x, z, s] of A.cumuli) { c.position.set(x, 0, z); c.userData.size = s; g.add(c); }
    // thermals: faint columns of rising air beside the one that carries the parcel
    A.thermals = [[cx - .9, .4], [cx + .95, .9]].map(([x, z]) => { const f = flowArrow(L, [[x, .2, z], [x, 1, z]], { color: '#ffd9a0', width: 1.3, opacity: .5, head: .16, dash: [.12, .1], flow: .5 }); f.userData.at = [x, z]; g.add(f); return f; });

    // the mountain and the front build their cloud when they are first chosen
    A.cap = once(() => {
      // the air is lifted long before it touches the slope: the cloud begins upwind of the mountain, heaps up over the crest and dissolves in the sinking air behind it
      const at = [.6, -5], crown = (x) => 3.4 * Math.exp(-(((x - 1.2) / (x < 1.2 ? 3 : 1.5)) ** 2));
      const c = cloud(L, { field: layerField({ lower: (x, z) => ground(x + at[0], z + at[1]) - .04, upper: (x) => crown(x + at[0]), e: .7, lumps: .12, seed: 4, domes: { count: 46, r: [.3, .75], x: [-2.6, 2.4], z: [-10, 10] } }),
        size: [9.6, 4.8, 22], voxel: .13, band: .24, sun: A.sun, sigma: 13, erode: .62, freq: .55, soft: .4, shade: 2.2, shadow: false, name: 'cap-cloud' });
      c.position.set(at[0], 0, at[1]); g.add(c);
      return c;
    });
    A.frontCloud = once(() => {
      const at = [A.centre.front + .9, -5], thick = (x) => (x < A.nose + .25 ? -1 : .45 + 1.5 * smooth(A.nose, A.nose + 4.5, x));
      const c = cloud(L, { field: layerField({ lower: (x) => frontAt(x + at[0]) + .07, upper: (x) => frontAt(x + at[0]) + thick(x + at[0]), e: .6, lumps: .15, seed: 8, domes: { count: 40, r: [.45, 1.05], x: [-3.4, 3.8], z: [-10, 10] } }),
        size: [8.6, 6.9, 22], voxel: .14, band: .3, sun: A.sun, sigma: 11, erode: .62, freq: .5, soft: .4, shade: 1.9, shadow: false, name: 'front-cloud' });
      c.position.set(at[0], 0, at[1]); g.add(c);
      return c;
    });
    // the cold air: its upper surface as a sheet of blue glass, and its outline in the plane of the parcel
    const wedge = A.wedge = group(g);
    {
      const N = 60, x1 = A.nose + 19, pos = [], idx = [];
      for (let i = 0; i <= N; i++) { const x = A.nose + (x1 - A.nose) * (i / N) ** 1.6; for (const z of [-30, 9]) pos.push(x, frontAt(x) + .01, z); }
      for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(idx); geo.computeVertexNormals();
      const glass = L.mat('glow', { color: '#3f7fe0', opacity: .16, power: 1, side: THREE.DoubleSide }); glass.depthWrite = false;      // this material belongs to the wedge alone
      const sheet = mesh(geo, glass, { parent: wedge, cast: false, receive: false }); sheet.renderOrder = 1;
      const outline = []; for (let i = 0; i <= 80; i++) { const x = A.nose + (x1 - A.nose) * (i / 80) ** 1.5; outline.push([x, frontAt(x) + .02, 0]); }
      wedge.add(line(L, outline, { color: '#8fc0ff', width: 1.8, opacity: .95, fade: [0, .3] }));
      // the cold air in the plane of the parcel, as a faint blue curtain
      const cp = [], ci = []; outline.forEach(([x, y], i) => { cp.push(x, 0, 0, x, y, 0); if (i) { const a = i * 2 - 2; ci.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cp), 3)); cg.setIndex(ci); cg.computeVertexNormals();
      mesh(cg, glass, { parent: wedge, cast: false, receive: false }).renderOrder = 1;
      wedge.add(flowArrow(L, [[A.nose + 3.6, .5, .5], [A.nose + .9, .5, .5]], { color: '#8fc0ff', width: 1.8, head: .22 }));
      A.coldAt = anchor(wedge, [A.nose + 2.6, .95, .5]);
    }
    A.wind = [0, 1].map(() => { const f = flowArrow(L, [[0, 0, 0], [1, 0, 0]], { color: '#dfe8ff', width: 1.3, opacity: .55, head: .16, dash: [.14, .1], flow: .6 }); g.add(f); return f; });

    const lab = A.lab = {
      base: L.label(A.levelAt, 'cloudBase', { dx: -30, dy: -46, params: { h: '', t: '' } }),
      fog: L.label(A.levelAt, 'fogBase', { dx: -30, dy: -46 }),
      level: L.label(A.levelAt, 'levelOnly', { dx: -30, dy: -46, params: { h: '' } }),
      dry: L.label(parcel, 'parcelDry', { dx: 46, dy: 26, params: { t: '', td: '' } }),
      wet: L.label(parcel, 'parcelWet', { dx: 46, dy: 26, params: { t: '' } }),
      none: L.label(parcel, 'parcelNoCloud', { dx: 46, dy: 26, params: { t: '', td: '' } }),
      heated: L.label([cx, .05, .6], 'heatedGround', { dx: 56, dy: 44 }),
      slope: L.label(upslope[Math.round(upslope.length * .14)], 'windwardSlope', { dx: -20, dy: 84 }),
      cold: L.label(A.coldAt, 'coldAir', { dx: 40, dy: 62 }),
    };
    tune(lab.base, -6, -40); tune(lab.fog, -6, -40); tune(lab.level, -6, -40); tune(lab.heated, 20, 40); tune(lab.slope, -10, 50); tune(lab.cold, 10, 50);
    return A;
  });
  /** The parcel at height z (km): temperature, dew point and whether it is saturated. */
  const parcelAt = (z) => { const lcl = ESPY * (LIFT.T - LIFT.Td); return z < lcl ? { t: LIFT.T - DRY * z, td: LIFT.Td - DEW * z, wet: false } : { t: LIFT.T - DRY * lcl - MOIST * (z - lcl), td: LIFT.T - DRY * lcl - MOIST * (z - lcl), wet: true }; };
  L.anim(P.lifting, () => { if (Math.abs(L.camera.fov - LIFT.fov) > .01) { L.camera.fov = LIFT.fov; L.camera.updateProjectionMatrix(); } });
  let liftPanel = null;
  /** Everything that follows from temperature, dew point and the way of lifting. dur = seconds for clouds to form or dissolve. */
  function lift(dur = .7) {
    const A = lifting(), { T, Td, mech } = A, lcl = ESPY * (T - Td), tBase = T - DRY * lcl, cx = A.centre[mech], cloudy = lcl <= A.top[mech];
    A.lcl = lcl; A.cloudy = cloudy;
    A.scale.position.set(cx - 3, 0, 0); A.level.position.set(cx, lcl, 0);
    // convection
    const deep = clamp(.95 + .055 * Td, .75, 2.5);                    // moister air carries more latent heat: the turrets grow taller
    for (const [c, , , s] of A.cumuli) { c.position.y = lcl - .13 * s; c.scale.set(s, s * deep / 2.1, s); L.tween(c, { amount: mech === 'convection' && cloudy ? 1 : 0 }, { dur }); }
    for (const f of A.thermals) { const [x, z] = f.userData.at; f.visible = mech === 'convection'; f.setPoints([[x, .25, z], [x, Math.max(.6, Math.min(lcl, A.top.convection) - .15), z]]); }
    // the mountain and the front
    if (mech === 'mountain' || A.capMade) { const c = A.cap(); if (!A.capMade) { A.capMade = true; c.amount = 0; } c.clip = lcl; L.tween(c, { amount: mech === 'mountain' && cloudy ? 1 : 0 }, { dur }); }
    if (mech === 'front' || A.frontMade) { const c = A.frontCloud(); if (!A.frontMade) { A.frontMade = true; c.amount = 0; } c.clip = lcl; L.tween(c, { amount: mech === 'front' && cloudy ? 1 : 0 }, { dur }); }
    A.wedge.visible = mech === 'front';
    A.wind.forEach((f, i) => {
      f.visible = mech !== 'convection';
      if (mech !== 'convection') f.setPoints(A.streams[mech][i]);
    });
    // the path of the parcel ends where the lifting does
    const pts = A.paths[mech];
    A.travel = mech === 'convection' ? [pts[0], [pts[0][0], Math.max(cloudy ? Math.min(lcl + deep * .7, 6.2) : A.top.convection, .5), pts[0][2]]] : pts;
    A.path.setPoints(A.travel);
    // Labels and the panel
    const fog = lcl < .02;
    const metres = L.num(Math.round(lcl * 100) * 10), at = fog ? 'fog' : cloudy ? 'base' : 'level';
    for (const name of ['fog', 'base', 'level']) { if (name === at) A.lab[name].show({ h: metres, t: celsius(tBase, 1) }); else A.lab[name].hide(); }
    const room = !L.stage.portrait;                                   // a narrow screen keeps to the Labels that carry numbers
    for (const [name, on] of [['heated', mech === 'convection'], ['slope', mech === 'mountain'], ['cold', mech === 'front']]) { if (on && room) A.lab[name].show(); else A.lab[name].hide(); }
    if (!liftPanel) return;
    liftPanel.base.set(fog ? L.t('atGround') : L.t('metres', { n: L.num(Math.round(lcl * 100) * 10) }));
    liftPanel.temp.set(celsius(tBase, 1));
    liftPanel.humidity.set(L.t('percent', { n: L.num(Math.min(100, saturation(Td) / saturation(T) * 100), 0) }));
    liftPanel.status.textContent = L.t(fog ? 'statusFog' : cloudy ? 'statusCloud' : 'statusNone', { h: L.num(Math.round(A.top[mech] * 10) * 100) });
    liftPanel.exaggerated.hidden = mech !== 'front';
    liftPanel.chart.update(T, Td, lcl);
  }
  /** Moves the parcel to the fraction u of its way and writes its Label. */
  const parcelPoint = V();
  function parcelTo(u) {
    const A = LIFT, pts = A.travel, f = clamp(u) * (pts.length - 1), i = Math.min(Math.floor(f), pts.length - 2), k = f - i;
    parcelPoint.set(lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k), lerp(pts[i][2], pts[i + 1][2], k));
    A.parcel.position.copy(parcelPoint);
    const z = Math.max(parcelPoint.y - .15, 0), p = parcelAt(z);
    A.ring.scale.setScalar(Math.exp(z / 24) * (1 + .04 * Math.sin(L.time * 3) * L.motion));          // the air expands: about a quarter wider at 5 km
    A.ring.uniforms.uColor.value.set(p.wet ? '#dfeaff' : '#ffd9a0'); A.core.material.color.set(p.wet ? '#ffffff' : '#ffe9c4');
    const show = p.wet ? 'wet' : A.cloudy ? 'dry' : 'none';
    for (const name of ['dry', 'wet', 'none']) { if (name === show) A.lab[name].show({ t: celsius(p.t), td: celsius(p.td) }); else A.lab[name].hide(); }
  }
  /** The chart of the panel: temperature and dew point of the parcel against height, with the level where they meet. */
  function liftChart() {
    const W = 340, H = 196, x0 = 40, x1 = W - 10, y0 = 12, y1 = H - 26, TOP = 6, X = (t) => x0 + (x1 - x0) * (t + 40) / 80, Y = (z) => y1 - (y1 - y0) * z / TOP;
    const fig = document.createElement('figure'); fig.style.cssText = 'margin:0;display:grid;gap:6px';
    const cap = document.createElement('figcaption'); cap.textContent = L.t('chartTitle'); cap.style.cssText = 'font-weight:700;font-size:13.5px;color:var(--muted)';
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L.t('chartTitle') }, null, 'display:block;width:100%;height:auto;overflow:visible');
    // the key: a solid line for the temperature, a dashed one for the dew point
    const key = document.createElement('div'); key.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12.5px;color:var(--muted)';
    for (const [name, dash, colour] of [[L.t('chartTemperature'), '', 'var(--primary)'], [L.t('chartDewPoint'), '5 4', 'var(--ink)']]) {
      const item = document.createElement('span'); item.style.cssText = 'display:inline-flex;align-items:center;gap:6px';
      const sample = svg('svg', { viewBox: '0 0 26 8', width: 26, height: 8, 'aria-hidden': 'true' }, item); svg('line', { x1: 1, x2: 25, y1: 4, y2: 4 }, sample, `stroke:${colour};stroke-width:2.4;stroke-dasharray:${dash || 'none'}`);
      item.append(name); key.append(item);
    }
    fig.append(cap, key, root);
    svg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 5 }, root, 'fill:var(--soft)');
    const cloudy = svg('rect', { x: x0, y: y0, width: x1 - x0, height: 0 }, root, 'fill:var(--soft-2)');
    const small = 'font-size:10.5px;fill:var(--muted);font-variant-numeric:tabular-nums', halo = ';paint-order:stroke;stroke:var(--panel-solid);stroke-width:3px;stroke-linejoin:round';
    const text = (x, y, str, at, style = small) => { const t = svg('text', { x, y, 'text-anchor': at }, root, style); t.textContent = str; return t; };
    for (const t of [-20, 0, 20]) { svg('line', { x1: X(t), x2: X(t), y1: y0, y2: y1 }, root, 'stroke:var(--soft-2);stroke-width:1'); text(X(t), H - 9, celsius(t), 'middle'); }
    for (const z of [0, 2, 4, 6]) { if (z % 6) svg('line', { x1: x0, x2: x1, y1: Y(z), y2: Y(z) }, root, 'stroke:var(--soft-2);stroke-width:1;stroke-dasharray:2 4'); text(x0 - 6, Y(z) + 3.5, L.t('km', { n: L.num(z) }), 'end'); }
    const inCloud = text(x1 - 6, y0 + 14, L.t('chartCloud'), 'end');
    const level = svg('line', { x1: x0, x2: x1 }, root, 'stroke:var(--ink);stroke-width:1.2;stroke-dasharray:4 3;opacity:.8');
    const dew = svg('path', {}, root, 'fill:none;stroke:var(--ink);stroke-width:1.8;stroke-dasharray:5 4;stroke-linejoin:round;opacity:.85');
    const temp = svg('path', {}, root, 'fill:none;stroke:var(--primary);stroke-width:2.4;stroke-linejoin:round');
    const meet = svg('circle', { r: 3.6 }, root, 'fill:var(--panel-solid);stroke:var(--primary);stroke-width:2');
    const value = text(0, 0, '', 'start', 'font-size:12px;font-weight:700;fill:var(--ink);font-variant-numeric:tabular-nums' + halo);
    return {
      el: fig,
      update(T, Td, lcl) {
        const tb = T - DRY * lcl, tt = tb - MOIST * (TOP - lcl), f = (n) => n.toFixed(1);
        temp.setAttribute('d', `M${f(X(T))} ${f(Y(0))}L${f(X(tb))} ${f(Y(lcl))}L${f(X(tt))} ${f(Y(TOP))}`);
        dew.setAttribute('d', `M${f(X(Td))} ${f(Y(0))}L${f(X(tb))} ${f(Y(lcl))}`);
        level.setAttribute('y1', Y(lcl)); level.setAttribute('y2', Y(lcl));
        cloudy.setAttribute('height', Math.max(Y(lcl) - y0, 0));
        meet.setAttribute('cx', X(tb)); meet.setAttribute('cy', Y(lcl));
        value.textContent = L.t('metres', { n: L.num(Math.round(lcl * 100) * 10) });
        const right = X(tb) < x1 - 92; value.setAttribute('text-anchor', right ? 'start' : 'end'); value.setAttribute('x', X(tb) + (right ? 9 : -9)); value.setAttribute('y', Math.max(Y(lcl) - 7, y0 + 12));
        inCloud.style.display = Y(lcl) - y0 > 34 && (right || Y(lcl) - y0 > 52) ? '' : 'none';
      },
    };
  }

  /* ------------------------------------------------------------ engine: the cumulonimbus */
  const ENGINE = { sun: V(-.62, .4, .68).normalize(), base: 1.2, top: 11 };
  const engine = once(() => {
    const g = P.engine, E = ENGINE;
    const land = landscape(L, { size: [80, 84], seg: [160, 168], height: plainsHeight(8, .12), towns: [[-9, 0, 1.6], [12, -9, 1.1]], seed: 12 });
    land.position.set(2, 0, 14); g.add(land);
    const cb = E.cb = cloud(L, { field: cumulonimbusField({ top: E.top, reach: 17, back: 7 }), size: [40, 14.6, 26], lift: E.base, voxel: .36, band: 1, sun: E.sun, sigma: 7, erode: .62, freq: .17, soft: .3, shade: 1.5, name: 'cumulonimbus' });
    cb.flashAt.set(.41, .36, .52);
    g.add(cb);
    // the scale of heights, and the tropopause that stops the cloud
    const marks = [4, 8, 12].map((k) => [k, L.t('km', { n: L.num(k) })]);
    const scale = heightScale(L, { top: 13.4, step: 1, major: 4, marks, size: .62, tick: .4 }); scale.position.set(18.4, 0, 0); g.add(scale);
    g.add(line(L, [[-15, E.base + E.top + .1, 0], [18.4, E.base + E.top + .1, 0]], { color: '#dfe8ff', width: 1.2, opacity: .6, dash: [.5, .4], fade: [.25, 0] }));
    // warm, moist air flows in low, rises through the tower and spreads under the tropopause
    const up = { color: '#ffb648', width: 2.2, head: .62, dash: [.55, .32], flow: 1.5 }, down = { color: '#6cc4ff', width: 2, head: .56, dash: [.5, .32], flow: 1.1 };
    g.add(flowArrow(L, curve([[-13, .3, 3], [-8.4, .5, 2], [-5.6, 1.7, 1], [-4.7, 4.6, .5], [-4.2, 8, 0], [-3.1, 10.5, 0], [0, 11.5, 0], [5.6, 11.75, 0]], 60), up));
    g.add(flowArrow(L, curve([[-11, .3, -1], [-7, .7, -.5], [-3.8, 2.6, 0], [-3.3, 6.4, 0], [-4, 9.7, 0], [-6.4, 11.2, 0], [-9.4, 11.5, 0]], 60), up));
    // rain drags air down with it and chills it as it evaporates; at the ground the cold air spreads out
    g.add(flowArrow(L, curve([[-.9, 6.4, 1.5], [.1, 3.6, 1.5], [.4, 1.3, 1.5], [1.3, .34, 1.5], [5.4, .2, 1.5]], 40), down));
    g.add(flowArrow(L, curve([[-2.1, 5.2, 1.5], [-2.3, 2.4, 1.5], [-3, .7, 1.5], [-5.2, .24, 1.5], [-9.2, .2, 1.5]], 40), down));
    E.lab = {
      top: L.label([4.5, E.base + E.top + .1, 0], 'tropopause', { dx: 60, dy: -50 }),
      updraft: L.label([-4.25, 7.6, 0], 'updraft', { dx: 150, dy: -16 }),
      heat: L.label([-4.6, 4.2, .5], 'latentHeat', { dx: 168, dy: 34 }),
      rain: L.label([-.6, .6, 1.5], 'rainEnergy', { dx: 120, dy: 74 }),
      downdraft: L.label([-6.6, .22, 1.5], 'downdraft', { dx: -30, dy: 70 }),
    };
    tune(E.lab.top, 10, -50); tune(E.lab.updraft, 60, -60); tune(E.lab.heat, 70, 10); tune(E.lab.rain, 40, 70); tune(E.lab.downdraft, -30, 110);
    return E;
  });

  /* ------------------------------------------------------------ measuring: gauge and radar */
  const MEAS = { rate: 8, sun: V(-.35, .8, .48).normalize(), far: 40, away: -2160, radar: -12.4, core: -2.9, cam: { pos: [-.06, 1.43, 2.15], look: [-.13, 1.63, 0], fit: .01 } };
  const measuring = once(() => {
    const g = P.measuring, M = MEAS;
    g.add(meadow(L, { radius: 7, count: 8000, color: '#6f8a45', ground: '#55683a' }));
    const gauge = M.gauge = rainGauge(L, { capacity: 30 }); gauge.position.set(.2, 0, 0); g.add(gauge);
    const rain = M.rain = rainStreaks(L, { box: [7, 4.4, 9] }); rain.position.set(0, 0, -2.2); g.add(rain);
    // the far layer: a storm some fifty kilometres away and the radar that watches it, drawn at 40 m to the kilometre
    const far = group(g, [0, 0, M.away]); far.scale.setScalar(M.far);
    const storm = M.storm = cloud(L, { field: cumulonimbusField({ top: 10.9, reach: 15, back: 6, seed: 9 }), size: [36, 14.4, 24], lift: 1, voxel: .45, band: 1, sun: M.sun, sigma: 6, erode: .6, freq: .17, soft: .34, shade: 1.3, shadow: false, name: 'storm' });
    storm.position.set(M.core + 4, 0, 0); storm.rain = .6; storm.haze = .5; far.add(storm);
    const scan = M.scan = radarScan(L, { near: 2.5, far: 31, top: 13.4, core: M.core - M.radar, width: 4.3, echoTop: 11.7, anvil: 3.5, gate: .45, beam: 1.5, low: .5, high: 52, period: 8 });
    scan.position.set(M.radar, 0, 0); far.add(scan);
    M.dish = dot(L, { color: '#bfe8ff', size: 12 }); M.dish.position.set(M.radar * M.far, .03 * M.far, M.away); g.add(M.dish);       // not inside the scaled layer: a dot keeps its size in pixels
    M.lab = {
      gauge: L.label(gauge.surface, 'gaugeLevel', { dx: 64, dy: -6, params: { mm: '', min: '' } }),
      radar: L.label(scan.dish, 'radar', { dx: 10, dy: 64 }),
      echo: L.label(scan.core, 'echo', { dx: -70, dy: -150, params: { dbz: '' } }),
    };
    tune(M.lab.gauge, 30, 60); tune(M.lab.radar, 0, 44); tune(M.lab.echo, -30, -150);
    return M;
  });
  // While the meadow is shown the lens is wide: the smaller side of the free part of the screen spans 30° of the
  // far view on every screen, so that the radar, the storm and the gauge keep their places beside each other.
  L.anim(P.measuring, () => {
    const st = L.stage, f = st.free || { w: st.w, h: st.h }, fov = Math.min(74, 2 * Math.atan(Math.tan(15 * RAD) * st.h / Math.max(Math.min(f.w, f.h), 1)) / RAD);
    if (Math.abs(L.camera.fov - fov) > .01) { L.camera.fov = fov; L.camera.updateProjectionMatrix(); }
  });
  let measPanel = null;
  function measure() {
    const M = measuring(), R = M.rate, dbz = dbzOf(R);
    M.rain.rate = R; M.scan.rate = R;
    M.storm.rain = .25 + .5 * smooth(-1, 2.2, Math.log10(R));
    M.lab.echo.show({ dbz: L.num(dbz, 0) });
    if (!measPanel) return;
    measPanel.dbz.set(L.t('dbz', { n: L.num(dbz, 0) }));
    measPanel.water.set(L.t('litres', { n: L.num(R, R < 10 ? 1 : 0) }));
    measPanel.drop.set(L.t('millimetres', { n: L.num(3.67 / mpSlope(R), 1) }));
    const share = (moment) => { const s = shareAbove(R, BIG, moment) * 100; return L.t('percent', { n: s < .095 ? L.num(s, 2) : s < 9.95 ? L.num(s, 1) : L.num(s, 0) }); };
    measPanel.count.set(share(0)); measPanel.volume.set(share(3)); measPanel.echo.set(share(6));
    measPanel.scale.update(dbz);
  }
  /** The colour scale of radar maps with a pointer at the present reflectivity. */
  function dbzScale() {
    const W = 340, H = 62, x0 = 8, x1 = W - 8, X = (d) => x0 + (x1 - x0) * (d - 5) / 70;
    const fig = document.createElement('figure'); fig.style.cssText = 'margin:0;display:grid;gap:6px';
    const cap = document.createElement('figcaption'); cap.textContent = L.t('scaleTitle'); cap.style.cssText = 'font-weight:700;font-size:13.5px;color:var(--muted)';
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L.t('scaleTitle') }, null, 'display:block;width:100%;height:auto;overflow:visible');
    fig.append(cap, root);
    DBZ_COLOURS.forEach((c, i) => svg('rect', { x: X(5 + i * 5), y: 22, width: X(10) - X(5) + .5, height: 16 }, root, `fill:${c}`));
    svg('rect', { x: x0, y: 22, width: x1 - x0, height: 16, rx: 3 }, root, 'fill:none;stroke:var(--panel-solid);stroke-width:1.5');
    for (let d = 10; d <= 70; d += 10) { const t = svg('text', { x: X(d), y: 54, 'text-anchor': 'middle' }, root, 'font-size:10.5px;fill:var(--muted);font-variant-numeric:tabular-nums'); t.textContent = L.num(d); svg('line', { x1: X(d), x2: X(d), y1: 38, y2: 42 }, root, 'stroke:var(--muted);stroke-width:1'); }
    const pointer = svg('path', { d: 'M0 20L-6 9H6Z' }, root, 'fill:var(--ink)');
    return { el: fig, update(dbz) { pointer.setAttribute('transform', `translate(${X(clamp(dbz, 5, 75)).toFixed(1)} 0)`); } };
  }

  /* ------------------------------------------------------------ steps */
  const steps = [
    { id: 'budget', cam: { pos: B.cam, look: [0, 0, 0], narrow: { pos: orbitCam(5.3, 0, 9), look: [0, 0, 0] } },
      enter() { places.show('sky-budget', () => {
        globe({ place: 'budget', sun: B.sun, axis: B.axis, face: [B.lon, B.c], drift: .0006, show: [fluxes] });
        inTurns([labB.evapOcean, labB.rainOcean, labB.air], [labB.transport, labB.rainLand], [labB.evapLand, labB.runoff]);
      }); } },
    { id: 'lifting', cam: liftCam('convection'),
      enter() { places.show('sky-lifting', () => {
        const A = lifting();
        stage({ env: 'day', over: { fogD: .0055 }, sun: A.sun, bloom: [.2, .5, 1], shadow: [-8, 0, -4, 30] });
        A.T = 24; A.Td = 12; A.mech = 'convection';
        L.control({ id: 'lift-way', kind: 'choice', label: 'liftWay', value: A.mech,
          options: [{ value: 'convection', label: 'wayConvection' }, { value: 'mountain', label: 'wayMountain' }, { value: 'front', label: 'wayFront' }],
          onInput: (v) => { A.mech = v; lift(1); L.goCam(liftCam(v), 1.8); } });
        L.control({ id: 'lift-temperature', kind: 'range', label: 'surfaceTemperature', min: 0, max: 35, step: 1, value: A.T, show: (v) => celsius(v),
          onInput: (v) => { A.T = v; if (A.Td > v) { A.Td = v; dew.set(v); } lift(); } });
        const dew = L.control({ id: 'lift-dew-point', kind: 'range', label: 'surfaceDewPoint', min: -10, max: 30, step: 1, value: A.Td, show: (v) => celsius(v),
          onInput: (v) => { if (v > A.T) { v = A.T; dew.set(v); } A.Td = v; lift(); } });
        liftPanel = { base: L.readout({ label: 'baseHeight' }), temp: L.readout({ label: 'baseTemperature' }), humidity: L.readout({ label: 'groundHumidity' }) };
        liftPanel.status = note('statusCloud', { h: '' });
        liftPanel.exaggerated = note('frontExaggerated');
        liftPanel.chart = liftChart(); L.widget(liftPanel.chart.el);
        lift(0);
        // the parcel rises again and again; a still picture shows it most of the way to the cloud base
        const RISE = 9, REST = 1.6;
        parcelTo(.4);
        L.loop((t) => { const u = ((t * L.motion + RISE * .4) % (RISE + REST)) / RISE; A.parcel.visible = u <= 1.08; parcelTo(Math.min(u, 1)); });
      }); } },
    { id: 'engine', cam: { pos: [4.6, .6, 51], look: [2.6, 6.6, 0], narrow: { pos: [1.6, .6, 52], look: [.4, 6.6, 0] } },
      enter() { places.show('sky-engine', () => {
        const E = engine();
        stage({ env: 'day', over: { fogD: .012, sun: '#ffe6c4', top: '#0a2a6e' }, sun: E.sun, bloom: [.22, .5, 1], shadow: [6, 0, -6, 34] });
        E.cb.rain = .45; E.cb.flash = 0;
        inTurns([E.lab.top, E.lab.updraft, E.lab.heat], [E.lab.rain, E.lab.downdraft]);
        // sheet lightning inside the tower: a soft double glow now and then (never under "reduce motion")
        if (L.motion >= 1) L.loop((t) => { const u = (t + 2.5) % 7.5, pulse = (a, w) => Math.exp(-(((u - a) / w) ** 2)); E.cb.flash = Math.min(1, pulse(5, .16) + .7 * pulse(5.55, .22)) * 1.6; });
      }); } },
    { id: 'measuring', cam: MEAS.cam,
      enter() { places.show('sky-measuring', () => {
        const M = measuring();
        stage({ env: 'overcast', over: { fogD: .00042, hemiI: 2.1, top: '#465160', hor: '#8b98a5', bot: '#8b98a5', fog: '#8b98a5' }, sun: M.sun, bloom: [.25, .5, 1], shadow: [0, 1, 0, 3] });
        M.rate = 8;
        let minutes = 40;                          // of the hour the gauge has been standing in this rain
        const slider = (rate) => Math.round(Math.log10(rate) * 20), rateOf = (v) => { const r = 10 ** (v / 20); return r < 1 ? Math.round(r * 10) / 10 : r < 20 ? Math.round(r) : Math.min(150, Math.round(r / 5) * 5); };
        const PRESETS = [[.3, 'rateDrizzle'], [4, 'rateModerate'], [30, 'rateDownpour'], [100, 'rateCloudburst']];
        const range = L.control({ id: 'rain-rate', kind: 'range', label: 'rainRate', min: -20, max: 44, step: 1, value: slider(M.rate), show: (v) => L.t('mmPerHour', { n: L.num(rateOf(v), rateOf(v) < 1 ? 1 : 0) }),
          onInput: (v) => { M.rate = rateOf(v); chips.set(PRESETS.some(([r]) => r === M.rate) ? M.rate : NaN); minutes = 0; measure(); } });
        const chips = L.control({ id: 'rain-kind', kind: 'choice', value: NaN, options: PRESETS.map(([value, label]) => ({ value, label })),
          onInput: (v) => { M.rate = v; range.set(slider(v)); minutes = 0; measure(); } });
        measPanel = { dbz: L.readout({ label: 'reflectivity' }), water: L.readout({ label: 'waterPerHour' }), drop: L.readout({ label: 'typicalDrop' }),
          count: L.readout({ label: 'bigDropsCount' }), volume: L.readout({ label: 'bigDropsWater' }), echo: L.readout({ label: 'bigDropsEcho' }) };
        measPanel.scale = dbzScale(); L.widget(measPanel.scale.el);
        note('marshallPalmer'); note('gaugeSpeed', { n: L.num(3600 / HOUR) });
        measure(); M.lab.radar.show();
        // the gauge fills for an hour of rain (or until it is full), is read, emptied, and starts again; a new rain rate starts a new hour
        let rest = 0, shown = '';
        const fill = () => {
          const end = Math.min(60, M.gauge.capacity / M.rate * 60), mm = M.rate * Math.min(minutes, end) / 60, whole = Math.floor(Math.min(minutes, end) + 1e-6);
          M.gauge.setLevel(mm);
          const text = `${Math.round(mm * 10)}|${whole}`;
          if (text !== shown) { shown = text; M.lab.gauge.show({ mm: L.num(mm, mm < 9.95 ? 1 : 0), min: L.num(whole) }); }
          return minutes >= end;
        };
        fill();
        L.loop((t, dt) => {
          if (fill()) { rest += dt; if (rest > 2.6) { rest = 0; minutes = 0; } } else { rest = 0; minutes += dt * 60 / HOUR * L.motion; }
        });
      }); } },
    { id: 'open', cam: { pos: O.cam, look: [0, 0, 0], narrow: { pos: orbitCam(6, -6, 18), look: [0, 0, 0] } },
      enter() { places.show('sky-open', () => {
        globe({ place: 'open', sun: O.sun, axis: O.axis, face: [78, O.c], speed: TAU / 260, drift: .0005 });
        labO.vapour.show(); labO.clouds.show();
      }); } },
  ];
  const quizScene = { cam: { pos: Q.cam, look: [0, 0, 0], narrow: { pos: orbitCam(7, 8, 12), look: [0, 0, 0] } },
    enter() { places.show('sky-quiz', () => { globe({ place: 'quiz', sun: Q.sun, axis: Q.axis, face: [-150, unit(Q.cam)], speed: TAU / 300, lights: .9 }); }); } };

  return { steps, quizScene };
}
