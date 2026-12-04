// Level 1 seaside: a floating island that is half sea and half land, the little world of the water's journey.
// Scale: 1 unit ≈ the height of the child of home.js. The island is a disc of radius 6.4 around the origin.
// The meadow is at y = 0, the sea surface at y = −0.22. Land lies to the back and left (−x, −z), the sea to the front
// and right. A big hill stands at (−2.5, −2.4); the river runs from the spring on its flank to the front and into the sea.
import * as THREE from 'three';
import { ball, rcyl, lathe, mesh, group, anchor } from '../shared/shapes.js';
import { cached, clamp, lerp, smooth, rng, tone, TAU } from '../shared/util.js';

const R = 6.4, SEA = -.22, BEACH = .7;
const HILLS = [{ x: -2.5, z: -2.4, r: 2.7, h: 2.5, p: 1.4 }, { x: .6, z: -4.4, r: 1.6, h: 1.15, p: 1.5 }];
const RIVER = [[-2.05, -1.9], [-1.55, -1.2], [-1.3, -.4], [-1.7, .5], [-2.5, 1.3], [-2.6, 2.3], [-1.9, 3.0], [-1.0, 3.4], [-.2, 3.8]];
// the waves: chubby rollers that travel towards the land, one every ROLL units, with small ripples between them
const ROLL = 2.7, CREST = .62, HEADING = [-.5, -.866];
const waveH = (x, z, t) => {
  const s = x * HEADING[0] + z * HEADING[1], q = z * HEADING[0] - x * HEADING[1];
  const p = (s + .4 * Math.sin(q * .6 + 1) - .55 * t) / ROLL, n = Math.floor(p), f = (p - n) / CREST;
  let h = -.07 + .03 * Math.sin(1.9 * x + .8 * z + 2.1 * t) + .025 * Math.sin(-.9 * x + 1.6 * z - 1.7 * t + 2);
  if (f < 1) { const b = Math.sin(f * Math.PI); h += .22 * b * b * (.62 + .38 * Math.sin(q * .75 + n * 2.1)); }
  return h;
};

/** x of the edge of the meadow at depth z: the land is where x is smaller. */
const shoreX = (z) => .2 - 2.6 * Math.tanh(z / 3.2) + .3 * Math.sin(z * 1.3 + .5);
const hillY = (x, z) => {
  let y = 0;
  for (const h of HILLS) { const u = ((x - h.x) * (x - h.x) + (z - h.z) * (z - h.z)) / (h.r * h.r); if (u < 1) y = Math.max(y, h.h * Math.pow(1 - u, h.p)); }
  return y;
};
/** Height of the solid ground: hills and meadow, then the beach, then the sea bed just under the water. */
const bedY = (x, z) => { const d = x - shoreX(z); return d < 0 ? hillY(x, z) : d < .4 ? lerp(hillY(x, z), -.1, smooth(0, .4, d)) : lerp(-.1, -.5, smooth(.85, 1.35, d)); };
/** How freely the waves move at a place: 0 at the beach and at the rim of the island, 1 in open water. */
const open = (x, z) => smooth(BEACH + .05, BEACH + 1.5, x - shoreX(z)) * (1 - smooth(R - 1.5, R - .32, Math.hypot(x, z)));

// a slab with a soft edge: the island's rim on the land side, the shore line (moved by `offset` towards the sea) on the other
function slabGeo(offset, radius, top, thick) {
  const pts = [], bevel = .13;
  for (let z = radius; z >= -radius; z -= .07) { const x = shoreX(z) + offset; if (x * x + z * z < radius * radius) pts.push(new THREE.Vector2(x, -z)); }
  let a0 = Math.atan2(pts[pts.length - 1].y, pts[pts.length - 1].x), a1 = Math.atan2(pts[0].y, pts[0].x);
  if (a1 < a0) a1 += TAU;
  const n = Math.ceil((a1 - a0) / .02);
  for (let i = 1; i < n; i++) { const a = lerp(a0, a1, i / n); pts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius)); }
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, top - thick + bevel, 0);
  return geo;
}

// the sea: a round body of water whose top can move; `top` lists the vertices that take part in the waves
function seaGeo() {
  const NS = 104, NR = 30, b = .3, RT = R - b, rings = [];
  for (let j = 0; j <= NR; j++) rings.push([RT * j / NR, SEA]);
  for (let i = 1; i <= 5; i++) { const a = i / 5 * Math.PI / 2; rings.push([RT + Math.sin(a) * b, SEA - b + Math.cos(a) * b]); }
  for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI / 2; rings.push([RT + Math.cos(a) * b, SEA - .36 - Math.sin(a) * b]); }
  const pos = new Float32Array(rings.length * NS * 3), idx = [];
  rings.forEach(([r, y], j) => { for (let s = 0; s < NS; s++) { const a = s / NS * TAU, k = (j * NS + s) * 3; pos[k] = Math.cos(a) * r; pos[k + 1] = y; pos[k + 2] = Math.sin(a) * r; } });
  for (let j = 0; j < rings.length - 1; j++) for (let s = 0; s < NS; s++) {
    const a = j * NS + s, b2 = j * NS + (s + 1) % NS, c = (j + 1) * NS + s, d = (j + 1) * NS + (s + 1) % NS;
    idx.push(a, b2, c, b2, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const top = [];
  for (let i = 0; i < (NR + 1) * NS; i++) { const x = pos[i * 3], z = pos[i * 3 + 2], w = open(x, z); if (w > 0) top.push({ i, x, z, w }); }
  return { geo, top };
}

/** The sea of the island. .waveY(x, z) = height of the water there right now (for things that float). */
function sea(L) {
  const { geo, top } = seaGeo();
  const m = mesh(geo, L.mat('water', { color: '#55bcf6' }), { cast: false }); m.name = 'sea';
  const P = geo.attributes.position, N = geo.attributes.normal;
  const ROLLERS = 6, PER = 26, o = new THREE.Object3D();
  const foam = new THREE.InstancedMesh(ball(10), L.mat('glow', { color: '#ffffff', outline: false }), ROLLERS * PER);
  foam.frustumCulled = false; foam.castShadow = foam.receiveShadow = false; m.add(foam);
  o.rotation.y = Math.atan2(-HEADING[0], -HEADING[1]);          // long side along the crest
  let now = 0;
  m.waveY = (x, z) => SEA + waveH(x, z, now) * open(x, z) * L.motion;
  L.anim(m, (t) => {
    now = t;
    const e = .12;
    for (const v of top) {
      const k = v.w * L.motion, h = waveH(v.x, v.z, t), dx = (waveH(v.x + e, v.z, t) - h) / e * k, dz = (waveH(v.x, v.z + e, t) - h) / e * k, l = 1 / Math.hypot(dx, 1, dz);
      P.setY(v.i, SEA + h * k); N.setXYZ(v.i, -dx * l, l, -dz * l);
    }
    P.needsUpdate = true; N.needsUpdate = true;
    // foam rides on the highest parts of every roller
    const first = Math.ceil((-R - .55 * t) / ROLL - CREST / 2);
    for (let r = 0; r < ROLLERS; r++) {
      const n = first + r, s0 = (n + CREST / 2) * ROLL + .55 * t, slot = ((n % ROLLERS) + ROLLERS) % ROLLERS;
      for (let j = 0; j < PER; j++) {
        const q = (j - PER / 2 + .5) * .52 + Math.sin(n * 7.3 + j * 2.9) * .1, s = s0 - .4 * Math.sin(q * .6 + 1);
        const x = s * HEADING[0] - q * HEADING[1], z = s * HEADING[1] + q * HEADING[0], w = open(x, z);
        const k = w > .2 ? clamp((.62 + .38 * Math.sin(q * .75 + n * 2.1) - .58) / .3) * w * L.motion : 0;
        o.position.set(x, SEA + waveH(x, z, t) * w * L.motion + .005, z); o.scale.set(.24 * k, .06 * k, .1 * k);
        o.updateMatrix(); foam.setMatrixAt(slot * PER + j, o.matrix);
      }
    }
    foam.instanceMatrix.needsUpdate = true;
  });
  return m;
}

// a flat closed tube laid on the ground along a row of frames { p, s (sideways), n (up) }
function ribbonGeo(frames, width, thick, lift) {
  const K = 10, n = frames.length, pos = [], idx = [];
  frames.forEach((f, i) => {
    const w = width(i / (n - 1)) / 2;
    for (let k = 0; k < K; k++) { const a = k / K * TAU, c = Math.cos(a) * w, s = lift + Math.sin(a) * thick; pos.push(f.p.x + f.s.x * c + f.n.x * s, f.p.y + f.s.y * c + f.n.y * s, f.p.z + f.s.z * c + f.n.z * s); }
  });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + (k + 1) % K, c = a + K, d = b + K; idx.push(a, b, c, b, d, c); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

/**
 * The river: a stream that starts at the spring on the hill, grows wider on the meadow and runs into the sea.
 * .point(u, out) = a point on the water, u = 0 at the spring … 1 in the sea; .width(u); .flow (0…1) = how many ripples
 * run down; .speed = trips per second.
 */
function river(L) {
  const g = group(); g.name = 'river';
  const curve = new THREE.CatmullRomCurve3(RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const N = 150, frames = [], e = .06;
  for (let i = 0; i <= N; i++) { const p = curve.getPointAt(i / N); p.y = bedY(p.x, p.z); frames.push({ p }); }
  frames.forEach((f, i) => {
    const t = frames[Math.min(i + 1, N)].p.clone().sub(frames[Math.max(i - 1, 0)].p).normalize();
    const up = new THREE.Vector3(bedY(f.p.x - e, f.p.z) - bedY(f.p.x + e, f.p.z), 2 * e, bedY(f.p.x, f.p.z - e) - bedY(f.p.x, f.p.z + e)).normalize();
    f.t = t; f.s = up.clone().cross(t).normalize(); f.n = t.clone().cross(f.s).normalize();
  });
  const width = g.width = (u) => lerp(.24, .9, smooth(.08, .9, u)) * Math.min(1, .2 + u * 30);
  const LIFT = .03, THICK = .075;
  mesh(ribbonGeo(frames, (u) => width(u) + .26, .05, -.005), L.mat('sand', { color: '#f3dfa2' }), { parent: g, cast: false });
  mesh(ribbonGeo(frames, width, THICK, LIFT), L.mat('water', { color: '#6fcbfa' }), { parent: g, cast: false });
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const index = (u) => Math.min(Math.floor(clamp(u) * N), N - 1);
  g.point = (u, out = new THREE.Vector3()) => {
    const i = index(u), k = clamp(u) * N - i, f0 = frames[i], f1 = frames[i + 1];
    return out.copy(f0.p).addScaledVector(f0.n, LIFT + THICK).lerp(a.copy(f1.p).addScaledVector(f1.n, LIFT + THICK), k);
  };
  // stones round the spring
  const rand = rng(8), p0 = frames[0];
  for (const [dx, dz, s] of [[-.26, -.1, .2], [.1, -.28, .16], [.3, -.02, .13], [-.12, -.34, .11]]) {
    const x = p0.p.x + dx, z = p0.p.z + dz;
    mesh(ball(14), L.mat('stone'), { parent: g, pos: [x, bedY(x, z) + s * .35, z], scale: [s * (1 + rand() * .3), s * .8, s * (1 + rand() * .3)], cast: false });
  }
  // ripples that run down with the water
  const COUNT = 18, marks = new THREE.InstancedMesh(ball(10), L.mat('glow', { color: '#f4fcff', outline: false }), COUNT);
  marks.frustumCulled = false; marks.castShadow = marks.receiveShadow = false; g.add(marks);
  const side = Array.from({ length: COUNT }, () => rand() - .5), basis = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), o = new THREE.Matrix4();
  g.flow = 1; g.speed = .1;
  let travelled = 0;
  L.anim(g, (t, dt) => {
    travelled += dt * g.speed * L.motion;
    for (let i = 0; i < COUNT; i++) {
      const u = (i / COUNT + travelled + side[i] * .03) % 1, f0 = frames[index(u)], on = i < g.flow * COUNT;
      const fade = on ? smooth(0, .07, u) * (1 - smooth(.9, .985, u)) : 0, w = width(u);
      g.point(u, b).addScaledVector(f0.s, side[i] * w * .55).addScaledVector(f0.n, .002);
      q.setFromRotationMatrix(basis.makeBasis(f0.t, f0.n, f0.s));
      sc.set((.1 + w * .12) * fade, .012 * fade, (.02 + w * .035) * fade);
      marks.setMatrixAt(i, o.compose(b, q, sc));
    }
    marks.instanceMatrix.needsUpdate = true;
  });
  g.spring = anchor(g, [p0.p.x, p0.p.y + .2, p0.p.z]);
  g.mouth = anchor(g, [frames[N].p.x, SEA, frames[N].p.z]);
  return g;
}

/**
 * The whole seaside. Parts: .sea (with .waveY(x, z)), .river (see above). .height(x, z) = height of the land,
 * .ground(x, z) = what a falling drop lands on (land, beach or the moving water), .inSea(x, z).
 * Anchors: .at = { sea, hill, spring, mouth }. .radius, .seaLevel.
 */
export function seaside(L) {
  const g = group(); g.name = 'seaside';
  const soil = L.mat('soil');
  mesh(lathe([[0, -R * .74], [R * .2, -R * .6], [R * .5, -R * .37], [R * .8, -R * .2], [R * .965, -.62]], 48, 30), soil, { parent: g, cast: false, receive: false });
  const rand = rng(5);
  for (let i = 0; i < 8; i++) {                               // stones in the soil
    const a = rand() * TAU, d = R * (.35 + rand() * .4), y = -R * .74 + (d / R) * R * .6 + .1;
    mesh(ball(14), L.mat('stone'), { parent: g, pos: [Math.cos(a) * d * .9, y, Math.sin(a) * d * .9], scale: [.3 + rand() * .3, .22 + rand() * .2, .3 + rand() * .3], cast: false, receive: false });
  }
  g.sea = sea(L); g.add(g.sea);
  mesh(slabGeo(BEACH, R + .03, -.1, .66), L.mat('sand'), { parent: g, cast: false });
  mesh(slabGeo(0, R + .07, 0, .74), L.mat('grass'), { parent: g, cast: false });
  HILLS.forEach((h, i) => {
    const geo = cached(`l1-hill${h.r}-${h.h}-${h.p}`, () => { const pts = []; for (let k = 0; k <= 44; k++) { const u = 1 - k / 44; pts.push(new THREE.Vector2(h.r * u, h.h * Math.pow(1 - u * u, h.p))); } return new THREE.LatheGeometry(pts, 64); });
    mesh(geo, L.mat('grass', { color: tone('#8fd06a', { l: i ? .025 : -.012 }) }), { parent: g, pos: [h.x, -.015, h.z] });
  });
  g.river = river(L); g.add(g.river);
  g.radius = R; g.seaLevel = SEA;
  g.height = hillY;
  g.inSea = (x, z) => x - shoreX(z) > BEACH && Math.hypot(x, z) < R - .1;
  g.ground = (x, z) => (Math.hypot(x, z) > R ? -30 : g.inSea(x, z) ? g.sea.waveY(x, z) : bedY(x, z));
  g.at = { sea: anchor(g, [2.7, SEA, 1.6]), hill: anchor(g, [HILLS[0].x, HILLS[0].h * .55, HILLS[0].z]), spring: g.river.spring, mouth: g.river.mouth };
  return g;
}

/**
 * Meadow flowers at spots [[x, y, z], …]. They sway; .joy (0…1) makes them dance, for example while they get a drink of rain.
 */
export function posies(L, spots) {
  const g = group(); g.name = 'posies';
  const colours = ['#ff7eb6', '#ffd23d', '#ffffff', '#b58cff', '#ff9a5c'], stem = L.mat('leaf');
  g.joy = 0;
  let joy = 0;
  const list = spots.map(([x, y, z], i) => {
    const f = group(g, [x, y, z]), h = .26 + (i % 3) * .07, c = colours[i % colours.length];
    mesh(rcyl(.028, .022, h, .01, 8), stem, { parent: f, cast: false });
    mesh(ball(8), stem, { parent: f, pos: [.07, h * .45, 0], rot: [0, 0, -.6], scale: [.08, .028, .045], cast: false });
    const head = group(f, [0, h, 0]);
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; mesh(ball(10), L.mat('plain', { color: c }), { parent: head, pos: [Math.cos(a) * .082, 0, Math.sin(a) * .082], scale: [.072, .044, .072], cast: false }); }
    mesh(ball(10), L.mat('plain', { color: c === '#ffd23d' ? '#ff9a3c' : '#ffd23d' }), { parent: head, pos: [0, .022, 0], scale: .055, cast: false });
    head.rotation.x = .5;                                    // the flowers look at the reader a little
    return { f, head };
  });
  L.anim(g, (t, dt) => {
    joy += (g.joy - joy) * Math.min(1, dt * 3);
    list.forEach(({ f, head }, i) => {
      const m = L.motion, hop = Math.abs(Math.sin(t * 4.2 + i * 1.3)) * joy;
      f.rotation.z = Math.sin(t * (1.5 + joy * 2.5) + i) * (.1 + joy * .12) * m;
      f.scale.set(1, 1 + (joy * .18 + hop * .16) * m, 1); head.scale.setScalar(1 + joy * .22);
    });
  });
  return g;
}

/**
 * A chunky bent arrow through the points [[x, y, z], …] (a smooth curve), tube radius r. It breathes gently;
 * .beat (0…1) swells it for a moment (the scene lets the beat run round a circle of arrows). Anchors: .tip.
 */
export function bendyArrow(L, { points, r = .17, color = '#ff7a8f' } = {}) {
  const g = group(); g.name = 'arrow';
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
  const m = L.mat('plain', { color }), end = curve.getPointAt(1), dir = curve.getTangentAt(1);
  mesh(new THREE.TubeGeometry(curve, 48, r, 12, false), m, { parent: g, cast: false, receive: false });
  const start = curve.getPointAt(0);
  mesh(ball(16), m, { parent: g, pos: [start.x, start.y, start.z], scale: r, cast: false, receive: false });
  const head = mesh(cached('l1-arrow-head', () => lathe([[0, -.16], [.6, -.15], [1, 0], [.86, .34], [.42, 1.2], [.12, 1.72], [0, 1.8]], 28, 40)), m, { parent: g, pos: [end.x, end.y, end.z], scale: r * 2.5, cast: false, receive: false });
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.tip = anchor(g, end.clone().addScaledVector(dir, r * 4).toArray());
  g.beat = 0;
  L.anim(g, (t) => { head.scale.setScalar(r * 2.5 * (1 + (.04 * Math.sin(t * 2.6) + .28 * g.beat) * L.motion)); });
  return g;
}
