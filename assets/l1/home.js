// Level 1 world of the child: a floating island, a house, a tree, a child, clouds and stars.
// Scale: 1 unit ≈ the height of the child. Everything stands on y = 0 unless said otherwise.
import * as THREE from 'three';
import { ball, rbox, rcyl, capsule, lathe, mesh, group, anchor } from '../shared/shapes.js';
import { cached, rng, tone, TAU } from '../shared/util.js';
import { face } from './face.js';

/** A round floating island of grass, radius r, with its top at y = 0. */
export function island(L, { r = 5.6 } = {}) {
  const g = group(); g.name = 'island';
  const grass = L.mat('grass'), soil = L.mat('soil');
  mesh(rcyl(r * .97, r, .7, .32, 56), grass, { parent: g, pos: [0, -.7, 0], cast: false });
  mesh(lathe([[0, -r * .78], [r * .2, -r * .62], [r * .5, -r * .36], [r * .8, -r * .17], [r * .95, -.45]], 40, 30), soil, { parent: g, cast: false, receive: false });
  const rnd = rng(4);
  for (let i = 0; i < 7; i++) {                                    // stones in the soil
    const a = rnd() * TAU, d = r * (.35 + rnd() * .4), y = -r * .78 + (d / r) * r * .62 + .1;
    mesh(ball(14), L.mat('stone'), { parent: g, pos: [Math.cos(a) * d * .9, y, Math.sin(a) * d * .9], scale: [.3 + rnd() * .3, .22 + rnd() * .2, .3 + rnd() * .3], cast: false, receive: false });
  }
  for (const [x, z, s] of [[-3.3, -2.3, 1.6], [3.4, -2.8, 1.9], [0.3, -3.9, 1.3]]) mesh(ball(28), L.mat('grass', { color: tone('#8fd06a', { l: -.04 }) }), { parent: g, pos: [x, -.25, z], scale: [s, s * .42, s], cast: false });
  return g;
}

/** Small things that make a meadow: flowers, bushes and stepping stones. spots: [[x, z], …] */
export function flowers(L, spots) {
  const g = group(); g.name = 'flowers';
  const colours = ['#ff7eb6', '#ffd23d', '#ffffff', '#b58cff', '#ff9a5c'], stem = L.mat('leaf');
  spots.forEach(([x, z], i) => {
    const f = group(g, [x, 0, z]), h = .24 + (i % 3) * .06, c = colours[i % colours.length];
    mesh(rcyl(.025, .02, h, .01, 8), stem, { parent: f, cast: false });
    const head = group(f, [0, h, 0]);
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; mesh(ball(10), L.mat('plain', { color: c }), { parent: head, pos: [Math.cos(a) * .075, 0, Math.sin(a) * .075], scale: [.065, .04, .065], cast: false }); }
    mesh(ball(10), L.mat('plain', { color: c === '#ffd23d' ? '#ff9a3c' : '#ffd23d' }), { parent: head, pos: [0, .02, 0], scale: .05, cast: false });
    L.anim(f, (t) => { f.rotation.z = Math.sin(t * 1.5 + i) * .1 * L.motion; });
  });
  return g;
}

export function bush(L, { s = 1, color } = {}) {
  const g = group(); g.name = 'bush';
  const m = L.mat('leaf', color ? { color } : {});
  for (const [x, y, z, r] of [[0, .32, 0, .42], [.36, .25, .05, .32], [-.34, .24, -.04, .3], [.05, .26, .3, .28]]) mesh(ball(20), m, { parent: g, pos: [x * s, y * s, z * s], scale: r * s });
  return g;
}

/** A round tree, about 3 units tall. It sways gently. */
export function tree(L, { h = 3 } = {}) {
  const g = group(); g.name = 'tree';
  mesh(lathe([[.28, 0], [.2, .1], [.16, h * .3], [.13, h * .55]], 14, 12), L.mat('bark'), { parent: g });
  const crown = group(g, [0, h * .5, 0]);
  for (const [x, y, z, r, c] of [[0, .55, 0, .95, 0], [.6, .2, .15, .68, .03], [-.62, .25, -.1, .7, -.03], [.1, .1, .55, .6, .02], [0, 1.05, -.1, .62, .04]]) {
    mesh(ball(28), L.mat('leaf', { color: tone('#6cc25d', { l: c }) }), { parent: crown, pos: [x, y, z], scale: r });
  }
  for (const [x, y, z] of [[.5, .5, .6], [-.4, .9, .5], [.1, .1, .95], [-.75, .35, .35]]) mesh(ball(12), L.mat('plain', { color: '#ff6b6b' }), { parent: crown, pos: [x, y, z], scale: .1, cast: false });   // apples
  g.top = anchor(g, [0, h + .4, 0]);
  L.anim(g, (t) => { crown.rotation.z = Math.sin(t * .9) * .03 * L.motion; crown.rotation.x = Math.sin(t * .7 + 1) * .02 * L.motion; });
  return g;
}

const roofGeo = () => cached('l1-roof', () => {            // a four-sided roof with soft edges
  const s = new THREE.Shape(); s.moveTo(-1.28, 0); s.lineTo(1.28, 0); s.lineTo(.12, 1.1); s.quadraticCurveTo(0, 1.2, -.12, 1.1); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 2.0, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 3 });
  geo.translate(0, 0, -1.0); return geo;
});

/**
 * A little house: 2.2 wide, about 2.9 tall, door towards +Z. opts: roof, wall, door (colours), simple (fewer parts, for tiny houses).
 * .setLit(on) lights the windows; anchors: .top, .door.
 */
export function house(L, { roof = '#f26d4d', wall = '#fff0d2', door = '#8f6cf0', simple = false } = {}) {
  const g = group(); g.name = 'house';
  const wallM = L.mat('wall', { color: wall }), white = L.mat('plain', { color: '#ffffff' });
  mesh(rbox(2.2, 1.7, 1.9, .16), wallM, { parent: g, pos: [0, .85, 0] });
  mesh(roofGeo(), L.mat('roof', { color: roof }), { parent: g, pos: [0, 1.62, 0] });
  mesh(rbox(.34, .8, .34, .08), L.mat('wall', { color: tone(roof, { l: -.08 }) }), { parent: g, pos: [.62, 2.45, -.35] });
  mesh(rbox(.62, 1.05, .12, .1), L.mat('wood', { color: door }), { parent: g, pos: [-.48, .56, .95] });
  if (!simple) mesh(ball(10), L.mat('glow', { color: '#ffd23d' }), { parent: g, pos: [-.3, .56, 1.03], scale: .055, cast: false });
  // windows: a dark pane and a lit pane in the same place; setLit shows one of them
  const dark = [], lit = [];
  const win = (x, y, z, ry, w = .66, hh = .66) => {
    const f = group(g, [x, y, z]); f.rotation.y = ry;
    mesh(rbox(w + .16, hh + .16, .1, .07), white, { parent: f });
    dark.push(mesh(rbox(w, hh, .12, .05), L.mat('plain', { color: '#8fd3ff', outline: false }), { parent: f, pos: [0, 0, .02], cast: false }));
    const glow = mesh(rbox(w, hh, .12, .05), L.mat('glow', { color: '#ffe27a' }), { parent: f, pos: [0, 0, .02], cast: false }); glow.userData.noOutline = true; lit.push(glow);
    if (!simple) { mesh(rbox(w, .05, .15, .02), white, { parent: f, pos: [0, 0, .03], cast: false }); mesh(rbox(.05, hh, .15, .02), white, { parent: f, pos: [0, 0, .03], cast: false }); }
  };
  win(.5, .98, .95, 0);
  if (!simple) { win(1.1, .98, 0, Math.PI / 2); win(-1.1, .98, 0, -Math.PI / 2); }
  g.top = anchor(g, [0, 3.2, 0]); g.door = anchor(g, [-.48, .6, 1.2]);
  g.lit = false;
  g.setLit = (on) => { g.lit = !!on; for (const m of dark) m.visible = !on; for (const m of lit) m.visible = !!on; return g; };
  g.setLit(false);
  // a tiny house is read as a silhouette: shadows of its own roof would only smudge it
  if (simple) g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return g;
}

/**
 * A small child, 1.1 tall, facing +Z. opts: shirt, hair (colours), skin.
 * .setPose('idle' | 'wave' | 'cheer' | 'sleepy'), .setMood(name); anchors: .top.
 */
export function child(L, { shirt = '#ff8a5c', hair = '#7a4a2a', skin = '#ffcfa8', trousers = '#5b7fe8', seed = 1 } = {}) {
  const g = group(); g.name = 'child';
  const skinM = L.mat('skin', { color: skin }), cloth = L.mat('cloth', { color: shirt }), legM = L.mat('cloth', { color: trousers });
  const body = group(g, [0, .36, 0]);
  mesh(capsule(.17, .16, 16), cloth, { parent: body, pos: [0, .14, 0] });
  const legs = [-1, 1].map((s) => { const p = group(body, [s * .09, 0, 0]); mesh(capsule(.07, .2, 10), legM, { parent: p, pos: [0, -.15, 0] }); mesh(ball(12), L.mat('plain', { color: '#ffffff' }), { parent: p, pos: [0, -.32, .04], scale: [.085, .06, .12] }); return p; });
  const arms = [-1, 1].map((s) => { const p = group(body, [s * .19, .26, 0]); mesh(capsule(.055, .18, 10), cloth, { parent: p, pos: [0, -.12, 0] }); mesh(ball(12), skinM, { parent: p, pos: [0, -.27, 0], scale: .065 }); p.rotation.z = s * .25; return p; });
  const head = group(body, [0, .62, 0]);
  mesh(ball(32), skinM, { parent: head, scale: .3 });
  const hairM = L.mat('plain', { color: hair });
  mesh(ball(28), hairM, { parent: head, pos: [0, .05, -.035], scale: [.315, .3, .31] });
  mesh(ball(16), hairM, { parent: head, pos: [-.12, .25, .12], scale: [.14, .08, .12] }); mesh(ball(16), hairM, { parent: head, pos: [.1, .26, .12], scale: [.15, .08, .12] });
  g.face = face(L, { r: .3, size: 1.25, spread: .42, eyeY: -.02, mouthY: -.52, seed: seed + 20 }); head.add(g.face);
  g.top = anchor(g, [0, 1.45, 0]);
  let pose = 'idle', k = 0;
  g.setPose = (p) => { pose = p; return g; };
  g.setMood = (m) => { g.face.setMood(m); return g; };
  L.anim(g, (t, dt) => {
    k += dt;
    const m = L.motion, bob = Math.sin(t * 2.2 + seed) * .012 * m;
    body.position.y = .36 + bob + (pose === 'cheer' ? Math.abs(Math.sin(t * 6)) * .1 * m : 0);
    head.rotation.z = Math.sin(t * 1.1 + seed) * .05 * m + (pose === 'sleepy' ? .22 : 0);
    head.rotation.x = pose === 'sleepy' ? .12 : 0;
    const wave = pose === 'wave' ? 2.6 + Math.sin(t * 8) * .35 * m : pose === 'cheer' ? 2.7 : .25 + Math.sin(t * 2.2) * .04 * m;
    arms[1].rotation.z += (wave - arms[1].rotation.z) * Math.min(1, dt * 8);
    const left = pose === 'cheer' ? -2.7 : -.25 - Math.sin(t * 2.2) * .04 * m;
    arms[0].rotation.z += (left - arms[0].rotation.z) * Math.min(1, dt * 8);
    legs[0].rotation.x = legs[1].rotation.x = 0;
  });
  return g;
}

/** A puffy cloud about 2.4 wide; it drifts slowly around its starting place. */
export function cloud(L, { seed = 1 } = {}) {
  const g = group(); g.name = 'cloud';
  const m = L.mat('cloud'), r = rng(seed);
  for (const [x, y, z, s] of [[0, 0, 0, .7], [.7, -.08, .05, .52], [-.72, -.1, 0, .5], [.3, .3, -.1, .5], [-.3, .22, .1, .46], [1.15, -.2, 0, .3], [-1.15, -.2, 0, .3]]) {
    mesh(ball(24), m, { parent: g, pos: [x, y, z], scale: [s * (1 + r() * .1), s * .82, s * .8], cast: false, receive: false });
  }
  const inner = g.children.slice();
  L.anim(g, (t) => { const dx = Math.sin(t * .12 + seed * 2) * .5 * L.motion, dy = Math.sin(t * .5 + seed) * .06 * L.motion; for (const c of inner) { c.userData.x0 ??= c.position.x; c.userData.y0 ??= c.position.y; c.position.x = c.userData.x0 + dx; c.position.y = c.userData.y0 + dy; } });
  return g;
}

const starGeo = () => cached('l1-star', () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? .45 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .16, bevelThickness: .08, bevelSegments: 3 });
});

/**
 * Twinkling stars on a dome around `centre`. They follow the environment's "stars" value (0 = hidden, 1 = shown).
 * opts: count, radius, minY (lowest height on the dome, as a fraction), size.
 */
export function stars(L, { count = 70, radius = 60, minY = .12, size = 1, centre = [0, 0, 0], seed = 2 } = {}) {
  const g = group(); g.name = 'stars'; g.position.set(...centre);
  const im = new THREE.InstancedMesh(starGeo(), L.mat('glow', { color: '#fff3b8', outline: false }), count);
  im.frustumCulled = false; im.castShadow = im.receiveShadow = false; g.add(im);
  const r = rng(seed), list = [], o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const y = minY + r() * (1 - minY), a = r() * TAU, h = Math.sqrt(1 - y * y * .8);
    list.push({ p: new THREE.Vector3(Math.cos(a) * h, y, Math.sin(a) * h).multiplyScalar(radius), s: (r() < .16 ? 1.5 : .45 + r() * .6) * size * radius / 60, ph: r() * TAU, sp: 1 + r() * 2.4 });
  }
  let shown = -1;
  L.anim(g, (t) => {
    const k = L.envState.n.stars;
    if (k < .01 && shown === 0) return;
    shown = k < .01 ? 0 : 1;
    for (let i = 0; i < count; i++) {
      const s = list[i], tw = k * s.s * (.75 + .25 * Math.sin(t * s.sp + s.ph) * L.motion);
      o.position.copy(s.p); o.lookAt(0, 0, 0); o.rotateZ(Math.sin(t * .4 + s.ph) * .2);
      o.scale.setScalar(k < .01 ? 0 : tw); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  });
  return g;
}
