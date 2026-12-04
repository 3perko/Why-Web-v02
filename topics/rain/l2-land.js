// Where does rain come from, level 2, first part: the block of land. One place, "land": a block cut out of the Earth
// on a white plinth under a calm sky, with the sea on the left, a plain with a lake and a river, a mountain range and dry
// land behind it. Steps: cycle, evaporation (a Simulation), mountains (a Simulation), ground, remember; and the calm
// scene behind the quiz. No text lives here: Labels and control names come from the content file by key.
// Positions are block coordinates (see assets/l2/water-cycle.js): the sea's surface is y = 0, x = −3.6 … 3.6.
import * as THREE from 'three';
import { ball, mesh, group, anchor } from '../../assets/shared/shapes.js';
import { clamp, lerp, smooth } from '../../assets/shared/util.js';
import { landBlock } from '../../assets/l2/water-cycle.js';
import { cloud, vapour, rain, flowArrow, airStream } from '../../assets/l2/weather.js';
import { sunBall } from '../../assets/l2/garden-sun.js';
import { framing } from './l2-view.js';

/** Saturation vapour pressure of water in hPa at a temperature in °C (the Magnus formula). */
const vapourPressure = (t) => 6.112 * Math.exp(17.62 * t / (243.12 + t));
/**
 * Evaporation from open water in millimetres a day, as an example: a light wind (2 m/s) and fairly moist air (65 %),
 * by the classic rule that evaporation grows with the difference between the vapour the air could hold and the vapour it has.
 */
const evaporationPerDay = (t) => .26 * (1 + .54 * 2) * (1 - .65) * vapourPressure(t);

export default function part(L, places) {
  const land = landBlock(L); L.scene.add(land); places.add('land', land);
  const world = land.world, SEA = land.size.base;

  /* ------------------------------------------------------------ the Sun, clouds and rain */
  const sun = sunBall(L, { r: .4, halo: 3.3, rays: 14 }); sun.position.set(-3.05, 4.3, -.4); world.add(sun);
  L.anim(sun, () => sun.quaternion.copy(L.camera.quaternion));
  const sunTop = anchor(sun, [.38, .3, 0]);

  // [cloud, home position, group]: fair clouds over the sea, rain clouds on the side of the sea, rain clouds on the side of the land
  const clouds = [];
  const addCloud = (set, x, y, z, opts) => { const c = cloud(L, opts); c.position.set(x, y, z); world.add(c); clouds.push({ c, x, set, k: clouds.length }); return c; };
  const fairA = addCloud('fair', -2.55, 2.8, -1.0, { seed: 3, w: 1.15, h: .5, d: .6, puffs: 6 });
  const fairB = addCloud('fair', -1.2, 3.0, .25, { seed: 5, w: 1.45, h: .62, d: .7, puffs: 7 });
  addCloud('sea', .1, 2.62, 1.0, { seed: 7, w: 1.7, h: .8, d: .9, puffs: 8 });
  const seaB = addCloud('sea', .62, 2.78, -.75, { seed: 9, w: 2.0, h: .95, d: 1.0, puffs: 9 });
  addCloud('sea', 1.05, 2.92, .2, { seed: 11, w: 1.5, h: .78, d: .85, puffs: 7 });
  addCloud('land', 2.55, 2.62, 1.0, { seed: 13, w: 1.5, h: .7, d: .85, puffs: 7 });
  const landB = addCloud('land', 2.15, 2.8, -.7, { seed: 15, w: 1.7, h: .82, d: .95, puffs: 8 });
  addCloud('land', 1.75, 2.92, .25, { seed: 17, w: 1.3, h: .68, d: .8, puffs: 6 });
  L.anim(world, (t) => { for (const { c, x, k } of clouds) c.position.x = x + Math.sin(t * .11 + k * 1.7) * .1 * L.motion; });

  const floorAt = (ox, oy, oz) => (x, z) => Math.max(land.heightAt(clamp(x + ox, -3.5, 3.5), clamp(z + oz, -2.4, 2.4)), 0) - oy;
  const rainSea = rain(L, { count: 150, w: 1.9, d: 3.2, floor: floorAt(.5, 2.62, .1), slant: .1 }); rainSea.position.set(.5, 2.62, .1); world.add(rainSea);
  const rainLand = rain(L, { count: 110, w: 1.6, d: 3.0, floor: floorAt(2.25, 2.62, .1), slant: -.1 }); rainLand.position.set(2.25, 2.62, .1); world.add(rainLand);
  // a shower over the front of the plain, for the step that follows the water into the ground
  const shower = addCloud('front', -.55, 2.0, 1.75, { seed: 21, w: 1.7, h: .66, d: .85, puffs: 7 });
  const rainFront = rain(L, { count: 60, w: 1.5, d: .8, floor: floorAt(-.55, 2.0, 1.75), slant: .06 }); rainFront.position.set(-.55, 2.0, 1.75); world.add(rainFront);

  /* ------------------------------------------------------------ water vapour (shown as dots) */
  const steam = vapour(L, { count: 170, rise: 2.3, sources: [
    { x: -2.7, z: 0, rx: .7, rz: 2.2, y: .02, share: 5 },
    { x: -.55, z: -.85, rx: .34, rz: .26, y: .35, share: 1.1, rise: 1.5 },
    { x: -.8, z: 1.85, rx: .42, rz: .3, y: (x, z) => land.heightAt(x, z) + .24, share: 1.2, rise: 1.4 },
    { x: .45, z: -1.75, rx: .45, rz: .4, y: (x, z) => land.heightAt(x, z) + .26, share: 1, rise: 1.3 },
  ] });
  world.add(steam);

  /* ------------------------------------------------------------ the four arrows of the cycle, and one drop that goes round */
  const WARM = '#f08a2e', COOL = '#2f7fe0', AIR = '#7d8fc9';
  const arrows = group(world); arrows.name = 'cycle-arrows';
  const up = flowArrow(L, { points: [[-2.8, .2, 1.15], [-2.95, 1.15, 1.1], [-2.6, 2.15, .95]], color: WARM });
  const across = flowArrow(L, { points: [[-1.95, 3.95, .6], [-.95, 4.28, .6], [-.05, 4.1, .6]], color: AIR });
  const down = flowArrow(L, { points: [[.12, 2.3, 1.75], [.06, 1.65, 1.75], [-.06, 1.02, 1.75]], color: COOL });
  const back = flowArrow(L, { points: [[-.5, .62, 1.9], [-1.2, .5, 1.75], [-1.95, .3, 1.6]], color: COOL });
  arrows.add(up, across, down, back);
  const drop = mesh(ball(20), L.mat('glow', { color: '#ffffff' }), { parent: arrows, scale: .075, cast: false, receive: false });
  mesh(ball(20), L.mat('glow', { color: COOL }), { parent: drop, scale: .62, pos: [0, 0, .5], cast: false, receive: false });
  const legs = [up, across, down, back], hop = new THREE.Vector3();
  const dropAt = (t) => {
    const u = (t / 16 + .06) % 1 * 4, i = Math.floor(u), e = u - i;
    legs[i].curve.getPointAt(smooth(0, 1, clamp(e * 1.25)), drop.position);
    // between two arrows the drop slips across to the start of the next one
    if (e > .8) drop.position.lerp(legs[(i + 1) % 4].curve.getPointAt(0, hop), smooth(.8, 1, e));
  };
  dropAt(0);
  L.anim(arrows, (t) => dropAt(t * (.4 + .6 * L.motion)));

  /* ------------------------------------------------------------ wind over the mountains */
  // three lines of air that follow the land: over the sea, up the slope, across the crest and down again
  const windLine = (z, lift) => {
    const pts = [];
    for (let x = -3.45; x <= 3.46; x += .46) {
      let h = 0, n = 0;
      for (let dx = -.5; dx <= .5; dx += .25) for (let dz = -.3; dz <= .3; dz += .3) { h += Math.max(land.heightAt(clamp(x + dx, -3.6, 3.6), clamp(z + dz, -2.5, 2.5)), 0); n++; }
      pts.push([x, h / n * 1.06 + lift, z]);
    }
    return pts;
  };
  const wind = airStream(L, { lines: [windLine(1.9, .62), windLine(.35, .5), windLine(-1.3, .78)], perLine: 7, color: '#5f77c4', size: 1.15 });
  world.add(wind);

  /* ------------------------------------------------------------ Labels */
  const F = framing(L);
  const at = (x, y, z) => anchor(world, [x, y, z]);
  const lab = {
    sun: L.label(sunTop, 'sun'),
    evaporation: L.label(up.at.mid, 'evaporation'),
    condensation: L.label(fairB.top, 'condensation'),
    precipitation: L.label(at(1.0, 2.0, 1.3), 'precipitation'),
    runoff: L.label(back.at.mid, 'runoff'),
    sea: L.label(land.at.seaFace, 'sea'),
    groundwater: L.label(land.at.groundwater, 'groundwater'),
    // evaporation
    vapour: L.label(at(-2.75, 1.45, .2), 'vapour'),
    fromSea: L.label(land.at.sea, 'fromSea'),
    fromLake: L.label(at(-.55, .7, -.85), 'fromLake'),
    fromLeaves: L.label(at(-.8, .78, 1.85), 'fromLeaves'),
    sunHeat: L.label(sunTop, 'sunHeat'),
    // mountains
    moistAir: L.label(at(-2.45, .7, 1.9), 'moistAir'),
    dryAir: L.label(at(3.0, 1.18, 1.9), 'dryAir'),
    wetSea: L.label(at(.2, .95, 1.9), 'wetSide', { params: { mm: '' } }),
    dryLand: L.label(land.at.plateau, 'rainShadow', { params: { mm: '' } }),
    wetLand: L.label(land.at.plateau, 'wetSide', { params: { mm: '' } }),
    drySea: L.label(at(-.95, .2, 2.1), 'rainShadow', { params: { mm: '' } }),
    // ground
    rainfall: L.label(at(-.9, 1.45, 1.75), 'rainfall'),
    overland: L.label(land.at.stream, 'overland'),
    soil: L.label(land.at.soil, 'soil'),
    waterTable: L.label(land.at.groundwater, 'waterTable'),
    spring: L.label(land.at.spring, 'spring'),
    well: L.label(land.at.well, 'well'),
    solidRock: L.label(land.at.bedrock, 'solidRock'),
    toSea: L.label(land.at.toSea, 'toSea'),
  };
  /** Shows a Label with the middle of its caption at a point of the block: show('sea', x, y, z). */
  const show = (name, x, y, z, params) => F.put(lab[name], world.localToWorld(new THREE.Vector3(x, y, z)), params);
  const narrow = () => F.tight();
  const FRONT = 3.25, BELOW = -2.0;                           // captions in a row under the plinth stand here (z and y)

  /* ------------------------------------------------------------ the complete state of the place */
  const sky = { climate: 0 };
  const amount = (c, k, dur) => L.tween(c, { amount: k }, { dur, onUpdate: () => c.setAmount(c.amount) });
  const shade = (c, k, dur) => L.tween(c, { shade: k }, { dur, onUpdate: () => c.setShade(c.shade) });
  /** Clouds and rain for a wind from the sea (fromLand = false) or from the land, of a strength 0…1. */
  const weather = (fromLand, strength, dur = 1.4, front = false) => {
    const wetSea = fromLand ? 0 : lerp(.62, 1.1, strength), wetLand = fromLand ? lerp(.5, .86, strength) : 0;
    for (const { c, set } of clouds) {
      if (set === 'fair') amount(c, fromLand ? .55 : 1, dur);
      else if (set === 'front') { amount(c, front ? 1 : 0, dur); shade(c, .45, 0); }
      else { amount(c, set === 'sea' ? wetSea : wetLand, dur); shade(c, fromLand ? lerp(.08, .4, strength) : lerp(.14, .7, strength), dur); }
    }
    L.tween(rainSea, { amount: fromLand ? 0 : lerp(.25, 1, strength) }, { dur });
    L.tween(rainLand, { amount: fromLand ? lerp(.12, .5, strength) : 0 }, { dur });
    L.tween(rainFront, { amount: front ? 1 : 0 }, { dur });
    L.tween(sky, { climate: fromLand ? 1 : 0 }, { dur: dur * 1.6, onUpdate: () => land.setClimate(sky.climate) });
  };
  const state = ({ fromLand = false, strength = .5, steamRate = .42, cycle = false, windOn = false, seep = false, sunSize = 1 } = {}) => {
    L.env('day', { dur: 0, fogD: 0, glowAmt: 0, gnd: '#e2ddea' }); L.sunFrom(-.46, .8, .4, 0);
    L.shadowCenter.set(0, SEA + .6, 0); L.shadowSize = 6.4;
    weather(fromLand, strength, 1.2, seep);
    L.tween(steam, { rate: steamRate }, { dur: 1 }); steam.drift = 0;
    L.tween(sun.scale, { x: sunSize, y: sunSize, z: sunSize }, { dur: .8 });
    L.toggle(arrows, cycle); L.toggle(wind, windOn);
    land.setSeep(seep);
    F.clear(); L.loop(F.arrange);
  };
  const here = (fn) => places.show('land', fn);

  // views: boxes in world units around a point of the exhibit (y = 0 is the top of the plinth, sea level is at SEA)
  const whole = (from) => F.cam({ look: [-.35, SEA + 1.2, 0], box: F.box(10.6, 8.6, from) }, { look: [0, SEA + 1.5, 0], box: F.box(9.8, 8.6, from) });
  const cycleLabels = () => {
    if (narrow()) { show('evaporation', -2.1, BELOW, FRONT); show('condensation', 1.9, 4.75, .25); show('precipitation', 2.6, 2.3, 1.3); show('runoff', 2.0, BELOW, FRONT); return; }
    show('evaporation', -4.4, 1.45, 1.1); show('condensation', 1.75, 4.7, .25); show('precipitation', 3.5, 2.75, 1.3); show('runoff', -.1, BELOW, FRONT);
  };
  const steps = [
    { id: 'cycle', cam: whole([-.1, .2, 1]),
      enter() { here(() => {
        state({ cycle: true });
        cycleLabels();
        if (!narrow()) { show('sun', -1.55, 5.05, -.4); show('sea', -3.0, BELOW, FRONT); show('groundwater', 2.4, BELOW, FRONT); }
      }); } },

    { id: 'evaporation', cam: F.cam({ look: [-.15, SEA + 1.2, 0], box: F.box(8.1, 7.9, [-.08, .22, 1]) }, { look: [0, SEA + 1.0, 0], box: F.box(9.3, 8.6, [-.06, .42, 1]) }, { look: [-1.45, SEA + 1.4, 0], box: F.box(5.6, 6.6, [-.16, .24, 1]) }),
      enter() { here(() => {
        state({ steamRate: .5 });
        const rate = L.readout({ label: 'evaporationRate' }), puddle = L.readout({ label: 'puddleGone' });
        const set = (t) => {
          const mm = evaporationPerDay(t), k = clamp(mm / evaporationPerDay(35));
          L.tween(steam, { rate: Math.pow(k, .75) }, { dur: .5 });
          const s = lerp(.82, 1.22, smooth(0, 35, t)); L.tween(sun.scale, { x: s, y: s, z: s }, { dur: .5 });
          rate.set(L.t('mmPerDay', { mm: L.num(mm, 1) }));
          puddle.set(L.t('aboutDays', { n: Math.max(1, Math.round(10 / mm)) }));
        };
        L.control({ id: 'air-temperature', kind: 'range', label: 'airTemperature', min: 0, max: 35, step: 1, value: 20, show: (v) => L.t('degrees', { t: L.num(v) }), onInput: (v) => { L.instant = false; set(v); } });
        set(20);
        show('vapour', -1.45, 2.3, .2);
        if (narrow()) { show('fromLake', -.6, BELOW + .3, FRONT); return; }
        show('sunHeat', -1.9, 5.0, -.4); show('fromSea', -2.9, BELOW, FRONT); show('fromLake', -.9, BELOW, FRONT); show('fromLeaves', -.2, 1.5, 1.85);
      }); } },

    { id: 'mountains', cam: F.cam({ look: [0, SEA + 1.1, 0], box: F.box(8.8, 8.3, [0, .22, 1]) }, { look: [0, SEA + 1.0, 0], box: F.box(9.3, 8.6, [0, .42, 1]) }, { look: [0, SEA + 1.2, 0], box: F.box(8.5, 7.6, [0, .26, 1]) }),
      enter() { here(() => {
        state({ windOn: true, strength: .4 });
        const sim = { fromLand: false, speed: 30 };
        const seaSide = L.readout({ label: 'rainSeaSide' }), farSide = L.readout({ label: 'rainFarSide' });
        const round = (mm) => L.num(Math.round(mm / 50) * 50);
        const apply = () => {
          const v = sim.speed, k = (v - 10) / 50, from = sim.fromLand;
          // example rainfall in millimetres a year: more wind pushes more air up the slope; air from the land carries less water
          const wet = from ? 300 + 9 * v : 500 + 30 * v, dry = from ? 300 - 3 * v : 500 - 5 * v;
          weather(from, k, 1.3);
          wind.speed = (from ? -1 : 1) * lerp(.035, .16, k); wind.amount = lerp(.45, 1, k); wind.refresh();
          rainSea.slant = lerp(.04, .2, k); rainLand.slant = -lerp(.04, .2, k);
          seaSide.set(L.t('mmPerYear', { mm: round(from ? dry : wet) })); farSide.set(L.t('mmPerYear', { mm: round(from ? wet : dry) }));
          F.clear();
          for (const l of [lab.wetSea, lab.wetLand, lab.drySea, lab.dryLand, lab.moistAir, lab.dryAir]) l.hide();
          show(from ? 'drySea' : 'wetSea', -1.9, BELOW, FRONT, { mm: round(from ? dry : wet) });
          show(from ? 'wetLand' : 'dryLand', 2.1, BELOW, FRONT, { mm: round(from ? wet : dry) });
          if (narrow()) return;
          if (from) show('dryAir', 2.4, 2.05, 1.9); else show('moistAir', -2.2, 1.75, 1.9);
        };
        L.control({ id: 'wind-from', kind: 'choice', label: 'windFrom', value: 'sea', options: [{ value: 'sea', label: 'windFromSea' }, { value: 'land', label: 'windFromLand' }],
          onInput: (v) => { L.instant = false; sim.fromLand = v === 'land'; apply(); } });
        L.control({ id: 'wind-strength', kind: 'range', label: 'windStrength', min: 10, max: 60, step: 5, value: sim.speed, show: (v) => L.t('kmPerHour', { v: L.num(v) }),
          onInput: (v) => { L.instant = false; sim.speed = v; apply(); } });
        L.readout({ label: 'exampleNote' }).set(L.t('exampleOnly'));
        apply();
      }); } },

    { id: 'ground', cam: F.cam({ look: [-.8, SEA - .1, 2.5], box: F.box(6.2, 4.9, [-.06, .2, 1]) }, { look: [-.8, SEA, 2.5], box: F.box(5.0, 4.6, [-.06, .22, 1]) }),
      enter() { here(() => {
        state({ seep: true, strength: .6, steamRate: .2 });
        show('overland', -2.55, .95, 1.8); show('waterTable', -.5, -.84, 2.6);
        if (narrow()) { show('well', -.5, 1.05, 2.3); show('spring', .95, .95, 2.2); return; }
        show('rainfall', -1.9, 1.6, 1.75); show('soil', -2.7, -.22, 2.6); show('toSea', -2.75, -.78, 2.6); show('well', -.1, 1.1, 2.3); show('spring', 1.1, .98, 2.2); show('solidRock', 1.55, -.85, 2.6);
      }); } },

    { id: 'remember', cam: whole([.2, .22, 1]),
      enter() { here(() => { state({ cycle: true }); cycleLabels(); }); } },
  ];

  const quizScene = { cam: whole([-.04, .26, 1]), enter() { here(() => { state({}); }); } };
  return { steps, quizScene };
}
