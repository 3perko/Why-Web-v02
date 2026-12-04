// Level 2: a column of air as an exhibit, for looking at how clouds form and what falls out of them.
//   airColumn(L)      a small round piece of country on a white stand with a measuring staff beside it that reaches up into
//                     the sky: a tick for every kilometre and a band that is coloured by the temperature at each height
//   thermal(L)        a bubble of warm air with vapour in it
//   dropletView(L)    the close view for a magnifying glass: specks of dust, each gathering a droplet of water
//   cutCloud(L)       a cloud sliced open along the plane z = 0, so that one can look inside (two shapes: RAIN_CLOUD, THUNDER_CLOUD)
//   precipitation(L)  what is inside such a cloud and what falls from it: droplets and raindrops below the 0 °C level,
//                     ice crystals and snowflakes above it
//   hailRide(L)       a hailstone that the rising air of a thundercloud carries up again and again while it grows
//   hailSection(L)    a hailstone cut in half for the magnifying glass: one ring for every trip
// Frame: an exhibit stands on y = 0 (the top of the stand), centred on the origin; the reader looks from +Z.
// Heights: `unit` world units for one kilometre (column.y(km) gives the height of a level); the piece of country is of course
// far too small for that scale, as on every such diagram. Clouds are given in the same units, base and top in kilometres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, rcyl, mesh, group, anchor } from '../shared/shapes.js';
import { C, cached, canvasTex, rng, tone, clamp, lerp, smooth, TAU } from '../shared/util.js';
import { stand } from './tellurion.js';
import { gardenTree, gardenConifer } from './garden.js';
import { cottage } from './water-cycle.js';
import { softShadow } from './weather.js';

const fract = (x) => x - Math.floor(x);
/** Colour of the thermometer band at a temperature in °C: warm orange, pale at 0 °C, deep blue in the frost. */
const HOT = C('#f2792b'), MILD = C('#ffd27a'), ZERO = C('#d8efff'), COLD = C('#3f7fe2');
function tempColour(t, out = new THREE.Color()) {
  if (t >= 0) return out.copy(ZERO).lerp(MILD, smooth(0, 12, t)).lerp(HOT, smooth(10, 30, t));
  return out.copy(ZERO).lerp(COLD, smooth(0, -30, t) * .9 + .1);
}

/* ------------------------------------------------------------------ the column */
/**
 * opts: r (radius of the piece of country), km (height of the staff in kilometres), unit (world units per kilometre),
 * ground (temperature at the ground in °C), lapse (°C colder per kilometre), staffX (where the staff stands),
 * decor (size of the trees and houses: 1 = for a staff of a few kilometres, about 0.5 under a tall one).
 * .y(km)            height of a level above the stand        .ground   height of the meadow's surface
 * .setGround(t)     recolours the band for another temperature at the ground
 * .setPointer(km)   slides the brass pointer on the staff; .pointer is an anchor on it
 * .mark(km)         an anchor on the staff at that height (for a Label)
 * Anchors: .top (the staff's tip), .at = { meadow, pond }.
 */
export function airColumn(L, { r = 2, km = 3.5, unit = 1.5, ground = 20, lapse = 6, staffX, decor = 1 } = {}) {
  const P = L.style.PAL, g = group(); g.name = 'air-column';
  const G = .16, brass = L.mat('brass', { metal: .3, rough: .44 }), white = L.mat('stand');
  g.add(stand(L, { r: r + .62, floor: 0 }));
  const shade = softShadow(L, { w: (r + .8) * 3.1, d: (r + .8) * 3.1, opacity: .3 }); shade.position.y = -.5; g.add(shade);
  g.ground = G; g.unit = unit; g.lapse = lapse;
  g.y = (h) => G + h * unit;

  /* a piece of country: meadow, a pond, a field, a few trees and houses */
  mesh(rcyl(r, r, G, .05, 72), L.mat('grass', { color: tone(P.grass, { l: -.03 }) }), { parent: g, cast: false });
  const disc = cached('l2-column-disc', () => new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2));
  mesh(disc, L.mat('water', { rough: .4 }), { parent: g, pos: [r * .34, G + .004, r * .36], scale: [r * .3, 1, r * .2], cast: false });
  mesh(disc, L.mat('soil', { color: '#d9c27e' }), { parent: g, pos: [-r * .36, G + .003, r * .3], rot: [0, .5, 0], scale: [r * .3, 1, r * .2], cast: false });
  const put = (o, x, z, turn = 0, s = 1) => { o.position.set(x * r, G, z * r); o.rotation.y = turn; o.scale.setScalar(s * decor); g.add(o); return o; };
  put(gardenTree(L, { h: .78 }), -.62, -.42); put(gardenTree(L, { h: .62 }), .7, -.3, 2); put(gardenConifer(L, { h: .8 }), .34, -.72); put(gardenConifer(L, { h: .6 }), .58, -.6);
  put(gardenTree(L, { h: .5 }), -.8, .05, 1);
  put(cottage(L), -.1, -.3, .3, 2.6); put(cottage(L, { tower: true }), -.36, -.55, -.5, 2.3);

  /* the staff */
  const X = staffX ?? -(r + .3), H = km * unit + G, staff = group(g, [X, 0, 0]);
  mesh(rcyl(.16, .13, .07, .02, 24), brass, { parent: staff });
  mesh(new THREE.CylinderGeometry(.026, .026, H + .1, 12).translate(0, (H + .1) / 2, 0), white, { parent: staff });
  mesh(ball(14), brass, { parent: staff, pos: [0, H + .14, 0], scale: .055 });
  const tick = new THREE.BoxGeometry(1, .022, .022).translate(.5, 0, 0);
  for (let h = 0; h <= km + 1e-6; h += .5) { const whole = Math.abs(h - Math.round(h)) < 1e-6; mesh(tick, brass, { parent: staff, pos: [.02, g.y(h), 0], scale: [whole ? .2 : .1, whole ? 1.3 : 1, 1], cast: false }); }
  // the band of temperature: a strip of colour painted for the temperature at the ground
  const canvas = document.createElement('canvas'); canvas.width = 4; canvas.height = 256;
  const ctx = canvas.getContext('2d'), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const band = mesh(new THREE.BoxGeometry(.075, km * unit, .03).translate(0, km * unit / 2, 0), L.mat('glow', { color: '#ffffff', map: tex }), { parent: staff, pos: [-.075, G, 0], cast: false, receive: false });
  band.name = 'temperature-band';
  const col = new THREE.Color();
  g.groundTemp = null;
  g.setGround = (t) => {
    if (t === g.groundTemp) return g;
    g.groundTemp = t;
    for (let y = 0; y < 256; y++) { ctx.fillStyle = '#' + tempColour(t - lapse * km * (1 - (y + .5) / 256), col).getHexString(); ctx.fillRect(0, y, 4, 1); }
    tex.needsUpdate = true;
    return g;
  };
  g.setGround(ground);
  g.tempAt = (h) => g.groundTemp - lapse * h;
  // the pointer: a brass collar with a tongue
  const pointer = group(staff, [0, g.y(0), 0]);
  mesh(rcyl(.052, .052, .06, .015, 16), brass, { parent: pointer, pos: [0, -.03, 0], cast: false });
  mesh(new THREE.ConeGeometry(.045, .2, 12).rotateZ(-Math.PI / 2).translate(.15, 0, 0), brass, { parent: pointer, cast: false });
  pointer.visible = false;
  g.pointer = anchor(pointer, [.04, 0, 0]);
  g.setPointer = (h) => { pointer.visible = h != null; if (h != null) pointer.position.y = g.y(h); return g; };
  g.mark = (h) => anchor(staff, [-.11, g.y(h), 0]);
  g.staffX = X;
  g.top = anchor(staff, [0, H + .2, 0]);
  g.at = { meadow: anchor(g, [0, G, r * .2]), pond: anchor(g, [r * .34, G, r * .36]), field: anchor(g, [-r * .36, G, r * .3]) };
  return g;
}

/* ------------------------------------------------------------------ a bubble of warm air */
/** A warm translucent bubble of radius r, drawn with the textbook's pen (a tint and a rim, no shading), with dots of vapour drifting inside. .setSize(k) scales it (0 = gone). Anchor: .centre. */
export function thermal(L, { r = .34, dots = 9 } = {}) {
  const g = group(); g.name = 'thermal';
  const shell = mesh(ball(28), L.mat('glow', { color: '#ffb261', opacity: .3 }), { parent: g, scale: r, cast: false, receive: false });
  shell.renderOrder = 5;
  const rim = mesh(cached('l2-thermal-rim', () => new THREE.TorusGeometry(1, .035, 8, 48)), L.mat('glow', { color: '#f08a2e', opacity: .85 }), { parent: g, scale: r, cast: false, receive: false });
  rim.renderOrder = 6;
  const rnd = rng(dots * 3 + 1), m = new THREE.InstancedMesh(ball(8), L.mat('glow', { color: '#ffffff', opacity: .85 }), dots), seeds = [];
  for (let i = 0; i < dots; i++) seeds.push([rnd() * TAU, rnd() * TAU, .25 + rnd() * .5, .6 + rnd() * .8]);
  m.castShadow = m.receiveShadow = false; m.frustumCulled = false; g.add(m);
  const mat = new THREE.Matrix4();
  const place = (t) => {
    seeds.forEach(([a, b, d, w], i) => { const s = r * .085; mat.makeScale(s, s, s).setPosition(Math.cos(a + t * w * .5) * d * r, Math.sin(b + t * w * .4) * d * r, Math.sin(a + t * w * .45) * d * r * .8); m.setMatrixAt(i, mat); });
    m.instanceMatrix.needsUpdate = true;
  };
  place(0);
  L.anim(g, (t) => { place(t * L.motion); rim.quaternion.copy(L.camera.quaternion); });
  g.centre = anchor(g);
  g.setSize = (k) => { g.visible = k > .02; g.scale.setScalar(Math.max(k, .02)); return g; };
  return g;
}

/* ------------------------------------------------------------------ the close view: droplets gathering on dust */
/**
 * For magnifier(…).inside: specks of dust inside a circle of radius r; on each a droplet of water grows, lets go and starts
 * again, while dots of vapour drift towards it. Anchors: .at = { dust, droplet, vapour }.
 */
export function dropletView(L, { r = 1 } = {}) {
  const g = group(); g.name = 'droplet-view';
  const SPOTS = [[-.42, .3, .2], [.34, .44, .6], [.05, -.12, 0], [-.36, -.46, .75], [.5, -.34, .4]];
  const speck = cached('l2-dust-speck', () => { const geo = new THREE.IcosahedronGeometry(1, 0); geo.scale(1, .72, .85); return geo; });
  const dust = L.mat('soil', { color: '#8f7557' }), water = L.mat('glass', { color: '#58aef5', opacity: .5 });
  const drops = SPOTS.map(([x, y, phase], i) => {
    mesh(speck, dust, { parent: g, pos: [x * r, y * r, .05 * r], rot: [i, i * 2.1, i * .7], scale: r * .05, cast: false, receive: false });
    const d = mesh(ball(24), water, { parent: g, pos: [x * r, y * r, .05 * r], cast: false, receive: false }); d.renderOrder = 6;
    return { d, phase };
  });
  const N = 26, rnd = rng(8), m = new THREE.InstancedMesh(ball(8), L.mat('glow', { color: '#ffffff', opacity: .9 }), N), dots = [];
  for (let i = 0; i < N; i++) { const a = rnd() * TAU, q = .3 + rnd() * .62; dots.push({ x: Math.cos(a) * q, y: Math.sin(a) * q, to: SPOTS[i % SPOTS.length], phase: rnd() }); }
  m.castShadow = m.receiveShadow = false; m.frustumCulled = false; g.add(m);
  const mat = new THREE.Matrix4();
  const place = (t) => {
    for (const { d, phase } of drops) { const u = fract(phase + t / 9); d.scale.setScalar(r * lerp(.075, .2, smooth(0, .8, u)) * (1 - smooth(.94, 1, u) * .6)); }
    dots.forEach((p, i) => {
      const u = fract(p.phase + t / 5), e = smooth(.15, 1, u), s = r * .024 * smooth(0, .12, u) * (1 - smooth(.86, 1, u));
      mat.makeScale(s, s, s).setPosition(lerp(p.x, p.to[0], e) * r, lerp(p.y, p.to[1], e) * r, .06 * r); m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
  };
  place(0);
  L.anim(g, (t) => place(t * (.35 + .65 * L.motion)));
  g.at = { dust: anchor(g, [SPOTS[3][0] * r, SPOTS[3][1] * r, .1 * r]), droplet: anchor(g, [(SPOTS[1][0] + .13) * r, (SPOTS[1][1] + .1) * r, .1 * r]), vapour: anchor(g, [.02 * r, .56 * r, .1 * r]) };
  return g;
}

/* ------------------------------------------------------------------ a cloud cut open */
const FLAT = .2;
// puffs of the cut face: [x, y, radius, flat base?]; puffs that stand behind it: [x, y, z, radius]. Units: 0.5 per kilometre.
/** An ordinary rain cloud: base at 1 km, top at about 5 km. */
export const RAIN_CLOUD = { base: 1, top: 5.2,
  puffs: [[-1.5, .61, .55, 1], [-.9, .61, .55, 1], [-.3, .61, .55, 1], [.3, .61, .55, 1], [.9, .61, .55, 1], [1.5, .61, .55, 1],
    [-1.15, 1.15, .62], [-.45, 1.2, .64], [.25, 1.2, .64], [.95, 1.15, .6], [-.7, 1.75, .55], [0, 1.82, .56], [.65, 1.75, .52], [-.2, 2.2, .42], [.35, 2.16, .4]],
  backs: [[-1.4, 1.15, -.5, .62], [1.35, 1.2, -.5, .6], [.3, 2.05, -.5, .55], [-.75, 2.0, -.45, .42]] };
/** A thundercloud: base at 1 km, a tower to 11 km, an anvil on top. */
export const THUNDER_CLOUD = { base: 1, top: 11.3,
  puffs: [[-1.25, .62, .6, 1], [-.62, .62, .6, 1], [0, .62, .6, 1], [.62, .62, .6, 1], [1.25, .62, .6, 1],
    [-.95, 1.25, .68], [-.25, 1.3, .7], [.45, 1.3, .7], [1.05, 1.25, .66], [-.75, 2.0, .7], [-.05, 2.05, .72], [.65, 2.0, .7],
    [-.6, 2.8, .72], [.1, 2.85, .74], [.72, 2.8, .7], [-.5, 3.6, .72], [.2, 3.65, .74], [.76, 3.6, .7], [-.45, 4.35, .7], [.25, 4.4, .72], [.8, 4.35, .68],
    [-1.75, 5.05, .5], [-1.15, 5.08, .58], [-.45, 5.08, .62], [.3, 5.1, .64], [1.0, 5.08, .62], [1.7, 5.06, .58], [2.35, 5.04, .52], [2.9, 5.02, .42]],
  backs: [[-1.05, 1.1, -.5, .75], [1.0, 1.75, -.55, .8], [-.95, 3.0, -.5, .7], [1.05, 3.9, -.5, .62], [-2.0, 5.05, -.4, .46], [3.15, 5.0, -.4, .4], [.1, 5.35, -.5, .7], [1.6, 5.3, -.45, .5]] };

/**
 * opts: shape (RAIN_CLOUD or THUNDER_CLOUD), shades (colours of the cut face from base to top; it is tinted so that white
 * crystals and blue drops both show on it), edge (colour of the line round the cut), depth (how far the puffs
 * reach behind the cut). The cut face lies in z = 0 and looks towards +Z; put what is inside in front of it.
 * .inside(x, y)  whether a point of the cut face belongs to the cloud;  .base, .top  heights in the group's units;
 * .left, .right  its extent;  .foot = [x0, x1]  the extent of its flat base.
 * Anchors: .at = { top, base, mid }.
 */
export function cutCloud(L, { shape = RAIN_CLOUD, shades = ['#8497c0', '#aebfe0', '#c6d6ef'], edge = '#5f74a3', depth = .7 } = {}) {
  const g = group(); g.name = 'cut-cloud';
  const { puffs, backs } = shape;
  let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
  for (const [x, y, r, flat] of puffs) { y0 = Math.min(y0, y - r * (flat ? FLAT : 1)); y1 = Math.max(y1, y + r); x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); }
  const tex = canvasTex(4, 256, (c) => { const gr = c.createLinearGradient(0, 256, 0, 0); gr.addColorStop(0, shades[0]); gr.addColorStop(.22, shades[1]); gr.addColorStop(1, shades[2]); c.fillStyle = gr; c.fillRect(0, 0, 4, 256); });
  const press = (geo, flat) => { if (flat) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * FLAT); } return geo; };
  const faces = [], rims = [], shells = [];
  for (const [x, y, r, flat] of puffs) {
    const f = press(new THREE.CircleGeometry(r, 36), flat).translate(x, y, 0), p = f.attributes.position, uv = f.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, .5, (p.getY(i) - y0) / (y1 - y0));
    faces.push(f); rims.push(press(new THREE.CircleGeometry(r + .035, 36), flat).translate(x, y - (flat ? .028 : 0), 0));
    const s = press(new THREE.SphereGeometry(r, 20, 14, Math.PI, Math.PI), flat); s.scale(1, 1, depth); s.translate(x, y, 0); shells.push(s);
  }
  for (const [x, y, z, r] of backs) shells.push(new THREE.SphereGeometry(r, 18, 12).translate(x, y, Math.min(z, -r - .01)));   // they must not poke through the cut
  const shell = mergeGeometries(shells); shell.computeVertexNormals();
  mesh(shell, L.mat('plain', { color: '#ffffff', rough: .95 }), { parent: g, receive: false });
  mesh(mergeGeometries(rims), L.mat('glow', { color: edge }), { parent: g, pos: [0, 0, .004], cast: false, receive: false });
  mesh(mergeGeometries(faces), L.mat('glow', { color: '#ffffff', map: tex }), { parent: g, pos: [0, 0, .009], cast: false, receive: false });
  g.base = y0; g.top = y1; g.left = x0; g.right = x1;
  const flats = puffs.filter((p) => p[3]);
  g.foot = flats.length ? [Math.min(...flats.map(([x, , r]) => x - r)), Math.max(...flats.map(([x, , r]) => x + r))] : [x0, x1];   // the flat base, where things fall out
  g.inside = (x, y, margin = .12) => puffs.some(([px, py, r, flat]) => { const dy = (y - py) / (flat && y < py ? FLAT : 1), q = r - margin; return q > 0 && (x - px) ** 2 + dy * dy < q * q; });
  g.at = { top: anchor(g, [(x0 + x1) / 2, y1, 0]), base: anchor(g, [0, y0, .05]), mid: anchor(g, [0, (y0 + y1) / 2, .1]) };
  return g;
}

/* ------------------------------------------------------------------ what is inside a cloud and what falls from it */
const flakeGeo = () => cached('l2-snowflake', () => mergeGeometries([0, 1, 2].map((i) => new THREE.BoxGeometry(2, .22, .1).rotateZ(i * Math.PI / 3))));
const dropGeo = () => cached('l2-raindrop', () => { const geo = new THREE.SphereGeometry(1, 14, 12), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) { const k = 1 - y * .55; p.setXYZ(i, p.getX(i) * k, y * 1.5, p.getZ(i) * k); } } geo.computeVertexNormals(); return geo; });
const crystalGeo = () => cached('l2-ice-crystal', () => new THREE.CylinderGeometry(1, 1, .3, 6).rotateX(Math.PI / 2));

/**
 * The inside of a cut cloud (put it into the same frame as the cloud) and its precipitation down to the ground.
 * opts: cloud (a cutCloud), ground (height of the ground), specks (droplets and crystals that float in the cloud),
 * count (things that grow and fall), z (how far in front of the cut face).
 * .setZero(y, sleet)   y = height of the 0 °C level (−Infinity: frost all the way down, +Infinity: no frost anywhere);
 *                      sleet 0…1 = how much of the snow reaches the ground unmelted although the air down there is above 0 °C
 * Live property: .amount (0…1: how much falls).
 * Above the 0 °C level there are ice crystals and snowflakes, below it droplets and raindrops.
 */
export function precipitation(L, { cloud, ground = 0, specks = 150, count = 46, z = .06 } = {}) {
  const g = group(); g.name = 'precipitation';
  const rnd = rng(specks + count), inCloud = (margin) => { for (let k = 0; k < 60; k++) { const x = lerp(cloud.left, cloud.right, rnd()), y = lerp(cloud.base, cloud.top, rnd()); if (cloud.inside(x, y, margin)) return [x, y]; } return [0, (cloud.base + cloud.top) / 2]; };
  const make = (geo, color, n, opacity = 1) => { const m = new THREE.InstancedMesh(geo, L.mat('glow', { color, opacity }), n); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; g.add(m); return m; };
  // floating in the cloud
  const mist = make(ball(8), '#2f7fe0', specks), ice = make(crystalGeo(), '#ffffff', specks), floaters = [];
  for (let i = 0; i < specks; i++) { const [x, y] = inCloud(.1); floaters.push({ x, y, z: z * (.4 + rnd() * .5), turn: rnd() * TAU, sway: rnd() * TAU }); }
  // growing and falling
  const drops = make(dropGeo(), '#1f62cf', count), flakes = make(flakeGeo(), '#ffffff', count), fallers = [];
  for (let i = 0; i < count; i++) {
    let [x, y] = inCloud(.2);
    for (let k = 0; k < 40 && (x < cloud.foot[0] + .3 || x > cloud.foot[1] - .3); k++) [x, y] = inCloud(.2);   // only what is above the base can fall out of it
    const top = Math.max(y, cloud.base + .25);
    fallers.push({ x: clamp(x, cloud.foot[0] + .3, cloud.foot[1] - .3), top, phase: rnd(), pace: .8 + rnd() * .4, sway: rnd() * TAU, hardy: (i + .5) / count, gate: rnd() });
  }
  const o = new THREE.Object3D();
  g.zero = Infinity; g.sleet = 0; g.amount = 1;
  let clock = 0;
  const place = () => {
    floaters.forEach((p, i) => {
      const frozen = p.y > g.zero, bob = Math.sin(clock * 1.3 + p.sway) * .02;
      o.position.set(p.x + bob, p.y + bob * .6, p.z); o.rotation.set(0, 0, p.turn);
      o.scale.setScalar(frozen ? 0 : .024); o.updateMatrix(); mist.setMatrixAt(i, o.matrix);
      o.scale.setScalar(frozen ? .042 : 0); o.updateMatrix(); ice.setMatrixAt(i, o.matrix);
    });
    fallers.forEach((p, i) => {
      const u = fract(p.phase + clock * p.pace * .11), y = lerp(p.top, ground + .03, Math.pow(u, 1.7)), below = y < cloud.base;
      const grown = smooth(0, .3, u) * (1 - smooth(.97, 1, u)) * (p.gate <= g.amount || !below ? 1 : 0);
      const snow = y > g.zero || p.hardy < g.sleet;
      o.position.set(p.x + (snow ? Math.sin(u * 16 + p.sway) * .05 : 0), y, z + .04); o.rotation.set(0, 0, snow ? u * 5 + p.sway : 0);
      o.scale.setScalar(snow ? 0 : .05 * grown * (below ? 1.15 : 1)); o.updateMatrix(); drops.setMatrixAt(i, o.matrix);
      o.scale.setScalar(snow ? .075 * grown : 0); o.updateMatrix(); flakes.setMatrixAt(i, o.matrix);
    });
    for (const m of [mist, ice, drops, flakes]) m.instanceMatrix.needsUpdate = true;
  };
  place();
  g.setZero = (y, sleet = 0) => { g.zero = y; g.sleet = sleet; place(); return g; };
  L.anim(g, (t, dt) => { clock += dt * (.3 + .7 * L.motion); place(); });
  return g;
}

/* ------------------------------------------------------------------ hail */
// the round trip inside the thundercloud: up in the middle, where the air rises fastest, over the top and down at the side
const RIDE = [[.12, 1.25], [0, 2.3], [.02, 3.4], [.2, 4.3], [.62, 4.6], [1.0, 4.1], [1.12, 3.0], [1.05, 1.9], [.7, 1.2]];

/**
 * A hailstone on its trips through a thundercloud (same frame as the cloud). opts: ground, z, trips (how many round trips
 * before it is too heavy), period (seconds for one trip).
 * Read while it runs: .trip (1 … trips: which trip it is on; 0 while it lies on the ground), .grown (0…1), .falling.
 * It also draws its path as a dotted loop with arrowheads. Anchors: .stone, .at = { up, down }.
 */
export function hailRide(L, { ground = 0, z = .16, trips = 4, period = 3.4 } = {}) {
  const g = group(); g.name = 'hail-ride';
  const curve = new THREE.CatmullRomCurve3(RIDE.map(([x, y]) => new THREE.Vector3(x, y, z)), true, 'centripetal');
  const N = 54, guide = new THREE.InstancedMesh(ball(6), L.mat('glow', { color: '#ffffff' }), N), mat = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < N; i++) { curve.getPointAt(i / N, p); mat.makeScale(.021, .021, .021).setPosition(p.x, p.y, p.z - .03); guide.setMatrixAt(i, mat); }
  guide.castShadow = guide.receiveShadow = false; g.add(guide);
  const head = cached('l2-hail-head', () => new THREE.ConeGeometry(.07, .17, 14));
  for (const u of [.2, .7]) { const m = mesh(head, L.mat('glow', { color: '#ffffff' }), { parent: g, cast: false, receive: false }); curve.getPointAt(u, m.position); m.position.z -= .03; curve.getTangentAt(u, q); m.rotation.z = Math.atan2(q.y, q.x) - Math.PI / 2; }
  const stone = mesh(ball(24), L.mat('ice', { color: '#f2f8fd', rough: .5 }), { parent: g, cast: false, receive: false });
  mesh(cached('l2-hail-rim', () => new THREE.TorusGeometry(1.04, .08, 8, 36)), L.mat('glow', { color: '#3f6fb5' }), { parent: stone, cast: false, receive: false });   // the pen's line round it, so that it shows among the crystals
  g.stone = stone;
  g.at = { up: anchor(g, [RIDE[2][0], RIDE[2][1], z]), down: anchor(g, [RIDE[6][0], RIDE[6][1], z]) };
  const FALL = 1.5, REST = 1.3, TOTAL = trips * period + FALL + REST, exit = curve.getPointAt(0).clone(), size = (k) => lerp(.05, .2, k);
  g.trip = 1; g.grown = 0; g.falling = false; g.trips = trips;
  const at = (t) => {
    const s = (t + period * 1.42) % TOTAL;
    if (s < trips * period) {
      const lap = Math.floor(s / period), u = s / period - lap;
      curve.getPointAt(u, stone.position);
      g.trip = lap + 1; g.falling = false; g.grown = clamp((lap + smooth(0, .75, u)) / trips);
      stone.scale.setScalar(size(g.grown) * smooth(0, .25, lap + u));
    } else {
      const f = clamp((s - trips * period) / FALL);
      stone.position.set(exit.x, lerp(exit.y, ground + .2, f * f), z);
      g.trip = trips; g.falling = true; g.grown = 1;
      stone.scale.setScalar(size(1) * (1 - smooth(REST * .6, REST, s - trips * period - FALL)));
    }
  };
  at(0);
  let clock = 0;
  L.anim(g, (t, dt) => { clock += dt * (.4 + .6 * L.motion); at(clock); });
  return g;
}

/**
 * A hailstone cut in half, for magnifier(…).inside: rings of ice, cloudy and clear in turn. r = radius with all rings.
 * .setRings(n)  shows the core and n rings (the newest ring is the outermost).
 */
export function hailSection(L, { r = .7, rings = 4 } = {}) {
  const g = group(); g.name = 'hail-section';
  const disc = cached('l2-hail-disc', () => new THREE.CircleGeometry(1, 48)), shades = ['#ffffff', '#b9d9f1'], edge = L.mat('glow', { color: '#8db5d8' });
  const layers = [];
  for (let k = 0; k <= rings; k++) {
    const rr = r * (k + 1.1) / (rings + 1.1), z = .1 - k * .012;
    const rim = mesh(disc, edge, { parent: g, pos: [0, 0, z - .004], scale: rr + r * .018, cast: false, receive: false });
    const fill = mesh(disc, L.mat('glow', { color: shades[k % 2] }), { parent: g, pos: [0, 0, z], scale: rr, cast: false, receive: false });
    layers.push([rim, fill]);
  }
  g.rings = rings;
  g.setRings = (n) => { layers.forEach(([a, b], k) => { a.visible = b.visible = k <= n; }); return g; };
  g.setRings(rings);
  g.at = { rim: anchor(g, [r * .7, r * .7, .12]), core: anchor(g, [0, 0, .12]) };
  return g;
}
