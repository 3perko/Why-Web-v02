// Level 1 characters of the water's journey: the little drop and the cloud, each with a face, and the small things
// that travel between them (twinkles for water that has become too tiny to see, droplets, falling rain).
// Units: the round part of a drop and the middle puff of the cloud have radius 1 (scale the group). Origin = centre of
// that round part. Both look along +Z and turn their faces to the reader by themselves.
import * as THREE from 'three';
import { ball, lathe, mesh, group, anchor } from '../shared/shapes.js';
import { cached, clamp, lerp, glowTex, rng, RAD, TAU } from '../shared/util.js';
import { face } from './face.js';

// a ball up to 36° above the middle (the face needs a true sphere there), then a soft point
const dropGeo = () => cached('l1-drop', () => {
  const pts = [], top = 36 * RAD;
  for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 + (top + Math.PI / 2) * i / 14; pts.push([Math.max(Math.cos(a), 0), Math.sin(a)]); }
  pts.push([.62, .86], [.42, 1.13], [.25, 1.4], [.11, 1.61], [0, 1.7]);
  return lathe(pts, 48, 108);
});
const EASE_BACK = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const v = new THREE.Vector3();

/**
 * The little drop of water. opts: color, mood, arms (two mitten hands), bow (colour or false: how the reader
 * recognises the heroine among her friends), seed.
 * Methods: setMood(name), wave(on), cheer() (a few happy hops). Live properties: .lean (roll in radians),
 * .stretch (−1 squashed … 1 stretched), .faceCamera (false = keep looking along +Z). Anchors: .top.
 */
export function drop(L, { color = '#8adcff', mood = 'smile', arms = true, bow = false, seed = 1 } = {}) {
  const g = group(); g.name = 'drop';
  const turn = group(g), body = group(turn);
  const skin = L.mat('water', { color });
  mesh(dropGeo(), skin, { parent: body });
  g.face = face(L, { r: 1, size: 1.14, spread: .42, eyeY: .07, mouthY: -.31, cheek: '#ff9fbe', mood, seed: seed + 40 }); body.add(g.face);
  // a glossy window of light on the forehead
  const shine = group(body); shine.rotation.order = 'YXZ'; shine.rotation.set(-.6, -.78, 0);
  mesh(ball(14), L.mat('glow', { color: '#ffffff', outline: false }), { parent: shine, pos: [0, 0, .985], rot: [0, 0, .5], scale: [.1, .17, .03], cast: false, receive: false });
  mesh(ball(10), L.mat('glow', { color: '#ffffff', outline: false }), { parent: shine, pos: [.17, -.2, .985], scale: [.045, .045, .02], cast: false, receive: false });
  const hands = arms ? [-1, 1].map((side) => {
    const pivot = group(body); pivot.position.z = .3;
    mesh(ball(18), skin, { parent: pivot, pos: [side * 1.0, -.36, .26], scale: [.19, .21, .17], cast: false, receive: false });
    return pivot;
  }) : null;
  if (bow) {                                                 // tied round the tip, a little to one side
    const b = group(body, [.1, 1.17, .4]); b.rotation.set(-.6, 0, -.16);
    const ribbon = L.mat('cloth', { color: bow });
    for (const s of [-1, 1]) mesh(ball(16), ribbon, { parent: b, pos: [s * .2, .02, 0], rot: [0, 0, s * .28], scale: [.2, .15, .085], cast: false });
    mesh(ball(12), ribbon, { parent: b, scale: [.085, .095, .095], pos: [0, 0, .03], cast: false });
  }
  g.top = anchor(g, [0, 1.95, 0]);
  g.lean = 0; g.stretch = 0; g.faceCamera = true;
  let waving = 0, wave = 0, cheer = 0;
  g.setMood = (m) => { g.face.setMood(m); return g; };
  g.wave = (on = true) => { waving = on ? 1 : 0; return g; };
  g.cheer = () => { cheer = 1; return g; };
  L.anim(g, (t, dt) => {
    if (g.faceCamera) turn.lookAt(L.camera.position); else turn.rotation.set(0, 0, 0);
    wave += (waving - wave) * Math.min(1, dt * 5);
    cheer = Math.max(0, cheer - dt * .8);
    const m = L.motion, hop = Math.abs(Math.sin(cheer * Math.PI * 3)) * .34 * Math.min(1, cheer * 3) * m;
    const s = clamp(g.stretch, -1, 1) * .22 + Math.sin(t * 2.3 + seed * 1.7) * .028 * m + hop * .25;
    body.scale.set(1 - s * .5, 1 + s, 1 - s * .5);
    body.position.y = hop + body.scale.y - 1;                 // squashing keeps the bottom where it is
    body.rotation.z = g.lean + Math.sin(t * 1.3 + seed) * .035 * m;
    if (hands) {
      hands[1].rotation.z = wave * (1.45 + Math.sin(t * 9) * .3 * m) + hop * 1.6;
      hands[0].rotation.z = -hop * 1.6 - Math.min(1, cheer * 2) * .8;
    }
  });
  return g;
}

const PUFFS = [                                              // x, y, z, radius; the first one carries the face
  [0, 0, 0, 1], [-1.0, -.16, -.04, .86], [1.02, -.18, -.04, .82], [-.58, .58, -.22, .74], [.52, .64, -.26, .7],
  [-1.82, -.4, -.08, .5], [1.84, -.42, -.08, .48], [0, .3, -.6, 1.0], [0, -.28, -.45, .92],
];
// fluffy white … grey and heavy; `edge` is the colour the outline is derived from
const SHADES = [{ color: '#fffaf2' }, { color: '#e4e6f2', edge: '#aab2de', emissive: '#44465a' }, { color: '#c2c7da', edge: '#8a93cc', emissive: '#3a3d50' }, { color: '#a0a6bf', edge: '#6d77b8', emissive: '#30334a' }];

/**
 * The cloud: puffs around a round middle with a face. About 4.5 wide and 2 tall at scale 1.
 * .setFill(k): 0 = light, small and white … 1 = full: big, grey and heavy (four shades; each shade has its own
 * meshes, because materials are shared). .form (0…1): the puffs pop up one after another. .shake (0…1): it trembles.
 * .setMood(name). Anchors: .top, .bottom (where the rain leaves it). .size = the scale it has grown to.
 */
export function cloudFriend(L, { mood = 'happy', seed = 1 } = {}) {
  const g = group(); g.name = 'cloud-friend';
  const body = group(g);
  const sets = SHADES.map((c, i) => {
    const s = group(body), m = L.mat('cloud', c);
    s.userData.puffs = PUFFS.map(([x, y, z, r], k) => mesh(ball(k ? 28 : 40), m, { parent: s, pos: [x, y, z], scale: k ? [r, r * .9, r * .86] : r, cast: false, receive: false }));
    s.visible = i === 0; return s;
  });
  const look = group(body);
  g.face = face(L, { r: 1.005, size: .98, spread: .37, eyeY: .08, mouthY: -.3, cheek: '#ffa9c0', mood, keyline: '#f6f2ff', seed: seed + 60 }); look.add(g.face);
  g.top = anchor(g, [0, 1.5, 0]); g.bottom = anchor(g, [0, -1, 0]);
  g.form = 1; g.shake = 0; g.fill = 0; g.size = 1;
  let shade = 0;
  g.setFill = (k) => { g.fill = clamp(k); if (L.instant) g.size = 1 + g.fill * .42; return g; };
  g.setMood = (m) => { g.face.setMood(m); return g; };
  L.anim(g, (t, dt) => {
    const m = L.motion, k = g.fill, want = k < .17 ? 0 : k < .5 ? 1 : k < .84 ? 2 : 3;
    if (want !== shade) { shade = want; sets.forEach((s, i) => { s.visible = i === shade; }); }
    g.size += (1 + k * .42 - g.size) * Math.min(1, dt * 5);
    const puffs = sets[shade].userData.puffs, n = PUFFS.length;
    for (let i = 0; i < n; i++) {
      const p = PUFFS[i], f = EASE_BACK(clamp(g.form * (1 + n * .16) - i * .16)), w = i ? 1 + Math.sin(t * 1.1 + i * 2.1 + seed) * .035 * m : 1, r = p[3] * f * w;
      if (i) puffs[i].scale.set(r, r * .9, r * .86); else puffs[i].scale.setScalar(Math.max(r, 1e-4));
      puffs[i].visible = f > .01;
    }
    look.scale.setScalar(Math.max(EASE_BACK(clamp(g.form * 2.2)), 1e-4)); look.visible = g.form > .02;
    // the face turns a little towards the reader
    g.getWorldPosition(v).sub(L.camera.position).negate();
    look.rotation.set(clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -.3, .3) * .8, clamp(Math.atan2(v.x, v.z), -.45, .45) * .8, 0);
    const heavy = k * k, tremble = g.shake * m;
    body.scale.set(g.size * (1 + heavy * .05), g.size * (1 - heavy * .07 + Math.sin(t * 1.7 + seed) * .012 * m), g.size);
    body.position.set(Math.sin(t * 31) * .035 * tremble, Math.sin(t * .8 + seed) * .07 * m - heavy * .12, 0);
    body.rotation.z = Math.sin(t * 23) * .025 * tremble;
    g.bottom.position.y = -1 * g.size;
  });
  return g;
}

/* ------------------------------------------------------------------ small things, drawn as instances */
const twinkleGeo = () => cached('l1-twinkle', () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 2, r = i % 2 ? .3 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: .08, bevelEnabled: true, bevelSize: .09, bevelThickness: .06, bevelSegments: 2 });
  geo.translate(0, 0, -.04); return geo;
});
const dropletGeo = () => cached('l1-droplet', () => { const geo = dropGeo().clone(); geo.translate(0, -.3, 0); geo.scale(.1, .1, .1); return geo; });

/** A pool of `count` instances at world positions: put(i, x, y, z, size) (size 0 hides one), clear(). */
function pool(L, g, count, meshes, each) {
  const p = new Float32Array(count * 4);
  for (const m of meshes) { m.frustumCulled = false; m.castShadow = m.receiveShadow = false; g.add(m); }
  g.count = count;
  g.put = (i, x, y, z, s) => { const k = i * 4; p[k] = x; p[k + 1] = y; p[k + 2] = z; p[k + 3] = s; };
  g.clear = () => { p.fill(0); return g; };
  const o = new THREE.Object3D();
  L.anim(g, (t) => {
    for (let i = 0; i < count; i++) {
      const k = i * 4, s = p[k + 3];
      o.position.set(p[k], p[k + 1], p[k + 2]);
      for (let j = 0; j < meshes.length; j++) {
        if (s > 0) each(o, i, s, t, j); else o.scale.setScalar(0);    // an unseen instance needs a scale of exactly 0
        o.updateMatrix(); meshes[j].setMatrixAt(i, o.matrix);
      }
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
  });
  return g;
}

/**
 * Twinkles: four-pointed sparks with a soft halo, for water that is too tiny to see. They face the reader and flicker.
 * Add the group to the scene itself: positions are world positions. size 1 ≈ 0.4 across.
 */
export function twinkles(L, { count = 40, color = '#ffffff' } = {}) {
  const g = group(); g.name = 'twinkles';
  const stars = new THREE.InstancedMesh(twinkleGeo(), L.mat('glow', { color, outline: false }), count);
  const halo = new THREE.InstancedMesh(cached('l1-halo-plane', () => new THREE.PlaneGeometry(1, 1)),
    new THREE.MeshBasicMaterial({ map: glowTex(2.2), color, transparent: true, opacity: .6, depthWrite: false, fog: false }), count);
  halo.renderOrder = 2;
  return pool(L, g, count, [stars, halo], (o, i, s, t, j) => {
    const f = s * (.8 + .2 * Math.sin(t * 6.5 + i * 2.4) * L.motion);
    o.quaternion.copy(L.camera.quaternion);
    if (j === 0) { o.rotateZ(Math.sin(t * 1.4 + i) * .5 * L.motion + i); o.scale.setScalar(f * .19); } else o.scale.setScalar(f * .75);
  });
}

/** Droplets: tiny chubby drops (0.2 across at size 1), for mist that gathers into a cloud. World positions, as twinkles. */
export function droplets(L, { count = 30, color = '#9be2ff' } = {}) {
  const g = group(); g.name = 'droplets';
  const im = new THREE.InstancedMesh(dropletGeo(), L.mat('water', { color }), count);
  return pool(L, g, count, [im], (o, i, s, t) => { o.rotation.set(0, 0, Math.sin(t * 3 + i * 1.9) * .25 * L.motion); o.scale.setScalar(s); });
}

/**
 * Rain: chubby drops that fall from a cloud and make a little splash where they land.
 * Add it to the scene itself and tell it where the cloud is: .cx, .cz (centre), .rx, .rz (half-size of the wet patch),
 * .top (height the drops start from), .ground = (x, z) => height they land on. .rate (0…1) = how hard it rains;
 * .set(rate) sets it and, when the step is entered without animation, fills the air with drops at once.
 */
export function rainfall(L, { count = 44, splashes = 22, color = '#86d6ff', seed = 3 } = {}) {
  const g = group(); g.name = 'rain';
  const drops = new THREE.InstancedMesh(dropletGeo(), L.mat('water', { color }), count);
  const rings = new THREE.InstancedMesh(cached('l1-splash', () => { const geo = new THREE.TorusGeometry(1, .26, 8, 20); geo.rotateX(Math.PI / 2); return geo; }),
    L.mat('glow', { color: '#f2fbff', outline: false }), splashes);
  for (const m of [drops, rings]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = false; g.add(m); }
  Object.assign(g, { rate: 0, cx: 0, cz: 0, rx: 1.7, rz: .9, top: 5, speed: 4.6, ground: () => 0 });
  const rand = rng(seed), o = new THREE.Object3D();
  const list = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, gy: 0, s: 1, live: false, wait: rand() * .9 }));
  const marks = Array.from({ length: splashes }, () => ({ x: 0, y: 0, z: 0, t: 1 }));
  let nextMark = 0;
  const start = (d, anywhere) => {
    const a = rand() * TAU, r = Math.sqrt(rand());
    d.x = g.cx + Math.cos(a) * r * g.rx; d.z = g.cz + Math.sin(a) * r * g.rz;
    d.gy = g.ground(d.x, d.z); d.y = anywhere ? lerp(d.gy, g.top, rand()) : g.top; d.s = .85 + rand() * .5; d.live = true;
  };
  g.set = (rate) => {
    g.rate = rate;
    if (L.instant) list.forEach((d, i) => { d.live = false; d.wait = rand() * .5; if (i < rate * count) start(d, true); });
    return g;
  };
  L.anim(g, (t, dt) => {
    for (let i = 0; i < count; i++) {
      const d = list[i];
      if (d.live) {
        d.y -= g.speed * (.85 + .3 * (i % 5) / 4) * dt;
        if (d.y <= d.gy) { d.live = false; d.wait = .05 + rand() * .5; const m = marks[nextMark++ % splashes]; m.x = d.x; m.y = d.gy + .03; m.z = d.z; m.t = 0; }
      } else if (i < g.rate * count) { d.wait -= dt; if (d.wait <= 0) start(d, false); }
      o.position.set(d.x, d.y, d.z); o.rotation.set(0, 0, 0); o.scale.setScalar(d.live ? d.s : 0); o.updateMatrix(); drops.setMatrixAt(i, o.matrix);
    }
    for (let i = 0; i < splashes; i++) {
      const m = marks[i]; m.t = Math.min(1, m.t + dt * 2.6);
      const k = m.t < 1 ? .04 + .11 * Math.sin(m.t * Math.PI * .5) : 0;
      o.position.set(m.x, m.y, m.z); o.scale.set(k, k * (1 - m.t) * 1.4, k); o.updateMatrix(); rings.setMatrixAt(i, o.matrix);
    }
    drops.instanceMatrix.needsUpdate = true; rings.instanceMatrix.needsUpdate = true;
  });
  return g;
}
