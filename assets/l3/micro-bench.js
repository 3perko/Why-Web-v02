// Level 3 Assets of the bench on which the small-scale exhibits stand: a scale bar, the sealed glass vessel of the
// saturation experiment on its temperature-controlled base, the dark floor around it, and out-of-focus lights for
// the background of a macro photograph.
// Units: the vessel is built in decimetres (inner radius 1 = a jar 20 cm across that holds about 8 litres), standing
// on y = 0 with its axis on the Y axis. scaleBar() and bokeh() work in the units of their parent.
import * as THREE from 'three';
import { C, TAU, clamp, lerp, rng, cached, canvasTex, glowTex } from '../shared/util.js';
import { group, mesh, rcyl, lathe, ball, anchor } from '../shared/shapes.js';
import { line } from './lines.js';
import { water, wet, thinFilm } from './drop.js';

/* ------------------------------------------------------------------ scale bar */
/**
 * A horizontal bar with end ticks that states the scale of a scene: its length is in the units of the parent, so a
 * Label attached to .mid can honestly say what that length stands for. .set(length) changes it; centre at the origin.
 */
export function scaleBar(L, { length = 1, color = '#e6ecfa', tick = .07, width = 1.6 } = {}) {
  const g = group(); g.name = 'scale-bar';
  const bar = line(L, [[-.5, 0, 0], [.5, 0, 0]], { color, width, opacity: .95 });
  const ends = [-1, 1].map(() => line(L, [[0, -tick, 0], [0, tick, 0]], { color, width, opacity: .95 }));
  g.add(bar, ...ends);
  g.mid = anchor(g, [0, 0, 0]);
  g.length = NaN;
  g.set = (len) => {
    if (len === g.length) return g;
    g.length = len;
    bar.setPoints([[-len / 2, 0, 0], [len / 2, 0, 0]]);
    ends[0].position.x = -len / 2; ends[1].position.x = len / 2;
    return g;
  };
  return g.set(length);
}

/* ------------------------------------------------------------------ the sealed vessel */
/**
 * A sealed bell jar on a base whose plate can be cooled and heated: the saturation experiment.
 * Inside there is room for a gas of molecules (see vapour() in micro-air.js): .inner = { radius, floor, top }.
 *   .setLiquid(k)       0…1: how much liquid water lies on the plate (0 = dry); .surface = height of what the gas stands on
 *   .setFog(k)          0…1: fog in the air of the jar
 *   .setDew(k)          0…1: dew on the inside of the glass
 *   .setTemperature(k)  0 (coldest) … 1 (warmest): the colour of the ring of light around the plate
 * Anchors: .at = { air, liquid, wall, top, plate }.
 */
export function vessel(L, { radius = 1, height = 2.55, seed = 8 } = {}) {
  const g = group(); g.name = 'vessel';
  const BASE = .44, PLATE = BASE + .05, wall = radius + .03;
  // the base: dark stone, a steel plate let into it, a brass collar that holds the glass
  mesh(rcyl(1.62, 1.55, BASE, .04, 72), L.mat('stone', { color: '#26272c', rough: .46, rep: 3 }), { parent: g });
  mesh(rcyl(1.2, 1.2, .05, .012, 72), L.mat('steel', { color: '#7f858e', rough: .34 }), { parent: g, pos: [0, BASE, 0] });
  mesh(cached('l3-vessel-collar', () => lathe([[wall - .05, BASE], [wall + .09, BASE], [wall + .1, BASE + .025], [wall + .05, BASE + .07], [wall + .012, BASE + .09], [wall + .012, BASE + .11], [wall - .05, BASE + .11]], 72, 30)),
    L.mat('brass', { rough: .42 }), { parent: g });
  // a ring of light around the foot shows whether the plate is being cooled or heated
  const ringMat = L.mat('glow', { color: '#ffffff', power: 1 }).clone();
  mesh(cached('l3-vessel-ring', () => new THREE.TorusGeometry(1.4, .012, 8, 128).rotateX(Math.PI / 2)), ringMat, { parent: g, pos: [0, BASE + .012, 0], cast: false, receive: false });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(1.6), color: '#ffffff', transparent: true, opacity: .05, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(5.6, 1.1, 1); halo.position.set(0, BASE + .1, 0); halo.renderOrder = 1; g.add(halo);
  const COLD = C('#4f9dff'), MILD = C('#cfd6e6'), WARM = C('#ff8a3c'), col = new THREE.Color();
  g.setTemperature = (k) => {
    k = clamp(k);
    if (k < .5) col.lerpColors(COLD, MILD, k * 2); else col.lerpColors(MILD, WARM, k * 2 - 1);
    ringMat.color.copy(col).multiplyScalar(.95); halo.material.color.copy(col); halo.material.opacity = .012 + .05 * Math.abs(k - .5) * 2;
    return g;
  };

  // the jar: a cylinder with a shallow dome and a knob, sealed onto the plate
  const top = PLATE + height, glass = thinFilm();
  const jar = mesh(cached(`l3-vessel-jar-${radius}-${height}`, () => {
    const pts = [[wall, PLATE]], H = top - .34;
    pts.push([wall, H]);
    for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push([wall * Math.cos(a) * .995 + .0001, H + .34 * Math.sin(a)]); }
    return new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 96);
  }), glass, { parent: g, cast: false, receive: false });
  jar.renderOrder = 8;
  const knob = mesh(cached('l3-vessel-knob', () => lathe([[.001, 0], [.07, .005], [.08, .05], [.12, .1], [.14, .16], [.1, .22], [.001, .24]], 40, 40)), thinFilm({ body: .12, edge: .5 }), { parent: g, pos: [0, top - .005, 0], cast: false, receive: false });
  knob.renderOrder = 8;
  g.inner = { radius: radius - .02, floor: PLATE, top: top - .36 };

  // liquid water on the plate
  const pool = wet(L, mesh(rcyl(radius - .012, radius - .012, 1, .04, 72), undefined, { parent: g, pos: [0, PLATE, 0] }), water(L, { tint: '#7fc0f2', depth: .5 }));
  g.surface = PLATE;
  g.setLiquid = (k) => {
    k = clamp(k);
    const h = k > 0 ? .1 + .3 * k : 0;
    pool.visible = k > 0; pool.scale.y = Math.max(h, .001);
    g.surface = PLATE + h; g.at.liquid.position.y = g.surface;
    return g;
  };

  // fog: soft lit patches that fill the jar
  const q = rng(seed), fog = [], fogTex = glowTex(1.3);
  for (let i = 0; i < 20; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fogTex, color: '#cfe0f4', transparent: true, opacity: 0, depthWrite: false }));
    const a = q() * TAU, r = Math.sqrt(q()) * .5, y = PLATE + .45 + q() * (height - 1.1), size = .85 + q() * .6;
    s.position.set(Math.cos(a) * r, y, Math.sin(a) * r); s.scale.set(size, size * (.8 + q() * .4), 1); s.renderOrder = 4;
    fog.push({ s, a, r, y, w: .2 + q() * .3, p: q() * TAU, k: .6 + q() * .8 }); g.add(s);
  }
  let fogAmount = 0;
  g.setFog = (k) => { fogAmount = clamp(k); for (const f of fog) { f.s.material.opacity = .15 * Math.pow(fogAmount, .7) * f.k; f.s.visible = fogAmount > .002; } return g; };
  L.anim(g, (t) => {
    if (fogAmount <= .002) return;
    for (const f of fog) { const a = f.a + Math.sin(t * f.w * .5 + f.p) * .5 * L.motion; f.s.position.set(Math.cos(a) * f.r, f.y + Math.sin(t * f.w + f.p) * .08 * L.motion, Math.sin(a) * f.r); }
  });

  // dew: beads of water on the inside of the glass, the largest low down
  const BEADS = L.stage.lowFx ? 220 : 420, spots = [], o = new THREE.Object3D();
  const beads = new THREE.InstancedMesh(ball(12), L.mat('water', { color: '#9fbcd8', rough: .12, emissive: '#5f7f9f', emissiveIntensity: .3 }), BEADS);
  beads.castShadow = false; beads.receiveShadow = false; beads.frustumCulled = false; g.add(beads);
  for (let i = 0; i < BEADS; i++) spots.push({ a: q() * TAU, y: PLATE + .1 + Math.pow(q(), 1.25) * (height - .52), r: .012 + .034 * q() * q(), at: q() });
  spots.sort((a, b) => a.at - b.at);
  g.setDew = (k) => {
    k = clamp(k);
    for (let i = 0; i < BEADS; i++) {
      const s = spots[i], on = clamp((k * 1.35 - s.at) * 6), r = s.r * on * (.55 + .7 * k) * (1.25 - .45 * (s.y - PLATE) / height);
      o.position.set(Math.cos(s.a) * (radius - r * .35), s.y, Math.sin(s.a) * (radius - r * .35));
      o.rotation.set(0, -s.a, 0); o.scale.set(r * .55, r * 1.08, r);       // flattened against the wall, a little longer downwards
      o.updateMatrix(); beads.setMatrixAt(i, o.matrix);
    }
    beads.visible = k > .001; beads.instanceMatrix.needsUpdate = true;
    return g;
  };

  g.at = { air: anchor(g, [.25, PLATE + height * .62, .3]), liquid: anchor(g, [.45, PLATE, .75]), wall: anchor(g, [-radius * .78, PLATE + height * .4, radius * .62]),
    top: anchor(g, [0, top + .24, 0]), plate: anchor(g, [1.4, BASE, 0]) };
  g.height = top;
  return g.setLiquid(0).setFog(0).setDew(0).setTemperature(.5);
}

/** The dark floor of the bench: polished stone, lit where the exhibit stands and lost in the dark further out. */
export function benchFloor(L, { reach = 60 } = {}) {
  const floor = L.mat('floor', { color: '#3a3632', rough: .36, rep: 14, bump: .25 });
  floor.vertexColors = true;
  const m = mesh(cached(`l3-bench-floor-${reach}`, () => {
    const rings = new THREE.RingGeometry(.01, reach, 96, 24).rotateX(-Math.PI / 2);
    const p = rings.attributes.position, tint = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const r0 = Math.hypot(p.getX(i), p.getZ(i)), r = reach * Math.pow(r0 / reach, 2.6), k = r0 > 0 ? r / r0 : 0;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
      tint.fill(.16 + .84 * Math.exp(-((r / 5.5) ** 2)), i * 3, i * 3 + 3);
    }
    rings.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    return rings;
  }), floor, { cast: false });
  m.name = 'bench-floor';
  return m;
}

/* ------------------------------------------------------------------ out-of-focus lights */
/**
 * Dim discs of light far out of focus, as behind the subject of a macro photograph (in a cloud: other droplets).
 * They fill a box of `size` [x, y, z] around the origin of the group and drift slowly along .drift (units per second,
 * wrapping around). opts: count, size, scale [smallest, largest disc], color, opacity.
 */
export function bokeh(L, { count = 34, size = [14, 8, 4], scale = [.25, .9], color = '#8fb8e8', opacity = .1, seed = 21 } = {}) {
  const g = group(); g.name = 'bokeh';
  const disc = cached('l3-bokeh-disc', () => canvasTex(128, 128, (c) => {
    const im = c.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const d = Math.hypot(x - 63.5, y - 63.5) / 63.5, i = (y * 128 + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
      im.data[i + 3] = 255 * clamp((.9 - d) / .12) * (.62 + .38 * clamp((d - .55) / .35));        // a flat disc with a slightly brighter rim
    }
    c.putImageData(im, 0, 0);
  }));
  const q = rng(seed), n = L.stage.lowFx ? Math.round(count * .6) : count, list = [];
  for (let i = 0; i < n; i++) {
    const k = q(), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: disc, color: C(color).multiplyScalar(.6 + .7 * q()), transparent: true, opacity: opacity * (.35 + .65 * q()) * (1.15 - .6 * k), depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(lerp(scale[0], scale[1], k * k)); s.renderOrder = -5;
    s.position.set((q() - .5) * size[0], (q() - .5) * size[1], (q() - .5) * size[2]);
    list.push(s); g.add(s);
  }
  g.drift = new THREE.Vector3(0, 0, 0);
  const wrap = (x, span) => (x > span / 2 ? x - span : x < -span / 2 ? x + span : x);
  L.anim(g, (t, dt) => {
    if (g.drift.lengthSq() === 0) return;
    for (const s of list) {
      const p = s.position.addScaledVector(g.drift, dt * L.motion * (1.2 - s.scale.x));
      p.set(wrap(p.x, size[0]), wrap(p.y, size[1]), wrap(p.z, size[2]));
    }
  });
  return g;
}
