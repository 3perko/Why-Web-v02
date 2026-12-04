// Level 3 Assets of the air at the scale of molecules and particles: water vapour as a gas of molecules, the four
// kinds of aerosol particle on which droplets form, a hexagonal ice crystal that grows, and faint streams of vapour.
// Units: vapour() works in the units of its parent (the vessel it fills). aerosol() and iceCrystal() are built to a
// size of 1 (particle: about 1 across, centre at the origin; crystal: tip-to-tip diameter 2 when fully grown, lying
// in the XY plane and facing +Z): scale the group to the scale of the scene. No particle here is a true-colour
// picture: things smaller than the wavelength of light have no colour, so the materials only tell the kinds apart.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, RAD, clamp, rng, cached } from '../shared/util.js';
import { group, mesh, ball, rbox } from '../shared/shapes.js';
import { water, wet } from './drop.js';

/* ------------------------------------------------------------------ water vapour */
/**
 * Water vapour as molecules flying about inside an upright cylinder (axis = Y, `radius`, from .floor up to `top`).
 * Each molecule is a space-filling H₂O (one oxygen, two hydrogens 104.5° apart), `size` = radius of the oxygen.
 * .setCount(n, instant) sets how many there are: new ones rise from the floor, surplus ones shrink away where they are.
 * .floor = height of the floor; .liquid = true makes the floor a water surface: molecules that hit it are taken up and
 * as many leave it elsewhere (the dynamic equilibrium of evaporation and condensation). .speed scales the motion
 * (thermal speed grows with the square root of the absolute temperature). .pose() redraws at once.
 */
export function vapour(L, { max = 560, radius = 1, floor = 0, top = 2, size = .034, seed = 3 } = {}) {
  const geo = cached('l3-water-molecule', () => {
    const half = 104.5 / 2 * RAD, parts = [new THREE.IcosahedronGeometry(1, 2)];
    for (const s of [1, -1]) parts.push(new THREE.IcosahedronGeometry(.72, 1).translate(Math.sin(half) * .8 * s, Math.cos(half) * .8, 0));
    return mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }));
  });
  const m = new THREE.InstancedMesh(geo, L.mat('water', { color: '#7fb2e0', emissive: '#2f7fd0', emissiveIntensity: .32, rough: .4 }), max);
  m.name = 'vapour'; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
  const q = rng(seed), P = new Float32Array(max * 3), V = new Float32Array(max * 3), A = new Float32Array(max * 3), S = new Float32Array(max), turn = new Float32Array(max * 2), dive = new Float32Array(max);
  const inside = (i, y0) => { const a = q() * TAU, r = Math.sqrt(q()) * (radius - size * 2); P[i * 3] = Math.cos(a) * r; P[i * 3 + 1] = y0; P[i * 3 + 2] = Math.sin(a) * r; };
  const fling = (i, upwards) => {
    const y = upwards ? .25 + .75 * q() : q() * 2 - 1, a = q() * TAU, r = Math.sqrt(1 - y * y), v = .42 + .5 * q();
    V[i * 3] = Math.cos(a) * r * v; V[i * 3 + 1] = y * v; V[i * 3 + 2] = Math.sin(a) * r * v;
  };
  for (let i = 0; i < max; i++) {
    inside(i, 0); fling(i, false);
    const y = q() * 2 - 1, a = q() * TAU, r = Math.sqrt(1 - y * y);
    A[i * 3] = Math.cos(a) * r; A[i * 3 + 1] = y; A[i * 3 + 2] = Math.sin(a) * r;
    turn[i * 2] = q() * TAU; turn[i * 2 + 1] = (1.2 + 2.4 * q()) * (q() < .5 ? -1 : 1);
  }
  m.floor = floor; m.liquid = false; m.speed = 1;
  let wanted = 0, live = 0;                       // live: molecules up to this index may still be visible
  m.setCount = (n, instant = L.instant) => {
    n = Math.max(0, Math.min(max, Math.round(n)));
    if (instant) {
      for (let i = 0; i < max; i++) { S[i] = i < n ? 1 : 0; dive[i] = 0; if (i < n) { inside(i, 0); P[i * 3 + 1] = m.floor + size * 2 + q() * (top - m.floor - size * 4); } }
      live = n;
    } else {
      for (let i = wanted; i < n; i++) if (S[i] < .02) { inside(i, m.floor + size * 1.5); fling(i, true); dive[i] = q() * .5; }
      live = Math.max(live, n);
    }
    wanted = n;
    return m;
  };
  const o = new THREE.Object3D(), axis = new THREE.Vector3(), wall = radius - size * 1.6;
  const draw = (t) => {
    let last = 0;
    for (let i = 0; i < live; i++) {
      const k = i * 3, s = S[i] * (dive[i] > 0 ? 0 : 1);
      if (S[i] > .001) last = i + 1;
      o.position.set(P[k], P[k + 1], P[k + 2]);
      o.quaternion.setFromAxisAngle(axis.set(A[k], A[k + 1], A[k + 2]), turn[i * 2] + turn[i * 2 + 1] * t);
      o.scale.setScalar(size * s);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    live = Math.max(last, wanted);
    m.count = live; m.instanceMatrix.needsUpdate = true;
  };
  m.pose = () => { draw(L.time); return m; };
  L.anim(m, (t, dt) => {
    const step = Math.min(dt, .05) * m.speed * L.motion, low = m.floor + size * 1.3, high = top - size * 1.6;
    for (let i = 0; i < live; i++) {
      const k = i * 3, on = i < wanted;
      S[i] = clamp(S[i] + (on ? dt * 2.2 : -dt * 1.6));
      if (dive[i] > 0) {                           // inside the liquid: comes out again somewhere else
        dive[i] -= dt;
        if (dive[i] <= 0) { inside(i, low); fling(i, true); }
        continue;
      }
      P[k] += V[k] * step; P[k + 1] += V[k + 1] * step; P[k + 2] += V[k + 2] * step;
      const r = Math.hypot(P[k], P[k + 2]);
      if (r > wall) {                              // the glass wall: reflect the radial part of the velocity
        const nx = P[k] / r, nz = P[k + 2] / r, vn = V[k] * nx + V[k + 2] * nz;
        if (vn > 0) { V[k] -= 2 * vn * nx; V[k + 2] -= 2 * vn * nz; }
        P[k] = nx * wall; P[k + 2] = nz * wall;
      }
      if (P[k + 1] > high) { P[k + 1] = high; V[k + 1] = -Math.abs(V[k + 1]); }
      if (P[k + 1] < low) {
        P[k + 1] = low; V[k + 1] = Math.abs(V[k + 1]);
        if (m.liquid && on && q() < .8) dive[i] = .25 + q() * 1.1;
      }
    }
    draw(t);
  });
  return m.setCount(0, true);
}

/* ------------------------------------------------------------------ aerosol particles */
/** A deterministic value in −1…1 from a direction: lumps for the dust grain. */
function lump(x, y, z, f, seed) {
  const h = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + seed * 19.19) * 43758.5453; return s - Math.floor(s); };
  x *= f; y *= f; z *= f;
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w);
  const mix = (p, r, t) => p + (r - p) * t;
  return mix(mix(mix(h(i, j, k), h(i + 1, j, k), a), mix(h(i, j + 1, k), h(i + 1, j + 1, k), a), b), mix(mix(h(i, j, k + 1), h(i + 1, j, k + 1), a), mix(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), a), b), c) * 2 - 1;
}

/**
 * One aerosol particle, about 1 across:
 *   'salt'      a cubic crystal of sea salt with two smaller cubes grown onto it (soluble);
 *   'sulphate'  a droplet of sulphate solution (soluble; forms from sulphur gases);
 *   'soot'      a chain-like aggregate of some forty carbon spherules (insoluble, water-repellent while fresh);
 *   'dust'      an angular grain of mineral dust (insoluble).
 * Returns a group with .kind and .top (an anchor on its upper side).
 */
export function aerosol(L, kind) {
  const g = group(); g.name = 'aerosol-' + kind; g.kind = kind;
  if (kind === 'salt') {
    const crystal = L.mat('plain', { color: '#93a3bb', rough: .24, emissive: '#3a5680', emissiveIntensity: .1, rep: 1, bump: .25 });
    mesh(rbox(.74, .74, .74, .035, 3), crystal, { parent: g });
    mesh(rbox(.34, .34, .34, .02, 3), crystal, { parent: g, pos: [.36, -.22, .3], rot: [0, .12, 0] });
    mesh(rbox(.24, .24, .24, .016, 3), crystal, { parent: g, pos: [-.3, .4, -.2], rot: [.1, 0, .06] });
  } else if (kind === 'sulphate') {
    wet(L, mesh(ball(40), undefined, { parent: g, scale: .5 }), water(L, { tint: '#ffd98a', depth: 1.4, clear: 1.1 }));
  } else if (kind === 'soot') {
    const N = 42, r = .11, q = rng(17), pts = [[0, 0, 0]];
    // a chain that branches now and then: every new spherule touches one of the last few
    for (let guard = 0; pts.length < N && guard < 4000; guard++) {
      const base = pts[pts.length - 1 - Math.floor(q() * q() * Math.min(pts.length, 9))];
      const y = q() * 2 - 1, a = q() * TAU, s = Math.sqrt(1 - y * y), p = [base[0] + Math.cos(a) * s * r * 1.8, base[1] + y * r * 1.8, base[2] + Math.sin(a) * s * r * 1.8 * .7];
      if (pts.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) > r * 1.55)) pts.push(p);
    }
    const c = [0, 1, 2].map((k) => pts.reduce((sum, p) => sum + p[k], 0) / N), reach = Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))) + r, k = .56 / reach;
    const m = new THREE.InstancedMesh(ball(16), L.mat('rock', { color: '#3a3b42', rough: .42, rep: 1, bump: .4 }), N), o = new THREE.Matrix4();
    pts.forEach((p, i) => m.setMatrixAt(i, o.makeScale(r * k, r * k, r * k).setPosition((p[0] - c[0]) * k, (p[1] - c[1]) * k, (p[2] - c[2]) * k)));
    m.castShadow = false; g.add(m);
  } else {
    const geo = cached('l3-dust-grain', () => {
      const s = new THREE.IcosahedronGeometry(.5, 2), p = s.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        const k = .5 * (1 + .3 * lump(v.x, v.y, v.z, 1.3, 2) + .16 * lump(v.x, v.y, v.z, 2.9, 5));
        p.setXYZ(i, v.x * k * 1.08, v.y * k * .74, v.z * k * .88);
      }
      s.deleteAttribute('normal'); s.computeVertexNormals();          // not indexed: every facet stays flat
      return s;
    });
    mesh(geo, L.mat('soil', { color: '#8a6a44', rough: .82, rep: 1 }), { parent: g });
  }
  g.top = new THREE.Object3D(); g.top.position.set(0, .42, 0); g.add(g.top);
  return g;
}

/* ------------------------------------------------------------------ an ice crystal */
/**
 * A stellar dendrite: the six-armed ice crystal that grows between about −12 and −16 °C. It lies in the XY plane and
 * is 2 from tip to tip when fully grown. .grow(k), k = 0…1: the six arms lengthen from the corners of a small
 * hexagonal plate, and side branches sprout behind each tip at 60° to the arm (the angle of the ice lattice) and
 * lengthen until they meet those of the neighbouring arm. .reach = present radius. Every arm is the same, as in a
 * textbook crystal; real ones are a little irregular.
 */
export function iceCrystal(L, { branches = 7 } = {}) {
  const g = group(); g.name = 'ice-crystal';
  const blade = cached('l3-ice-blade', () => {
    // a ridged blade along +X from 0 to 1: width ±0.5 in Y, thickness ±0.5 in Z, pointed at the far end
    const stations = [[0, .62], [.14, 1], [.72, .8], [1, 0]], ring = (x, w) => [[x, w * .5, 0], [x, w * .2, .5], [x, -w * .2, .5], [x, -w * .5, 0], [x, -w * .2, -.5], [x, w * .2, -.5]];
    const tri = [], put = (a, b, c) => tri.push(...a, ...b, ...c);
    for (let s = 0; s < stations.length - 1; s++) {
      const A = ring(...stations[s]), B = ring(...stations[s + 1]);
      for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; put(A[i], A[j], B[i]); put(A[j], B[j], B[i]); }
    }
    const base = ring(...stations[0]);
    for (let i = 1; i < 5; i++) put(base[0], base[i + 1], base[i]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3));
    geo.computeVertexNormals();
    return geo;
  });
  const ice = L.mat('plain', { color: '#8fa8c6', rough: .18, emissive: '#2c5a94', emissiveIntensity: .16, rep: 1, bump: .12 });
  const plate = mesh(cached('l3-ice-plate', () => new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2).rotateZ(Math.PI / 6)), ice, { parent: g, cast: false });
  const per = 1 + branches * 2, arms = new THREE.InstancedMesh(blade, ice, 6 * per);
  arms.castShadow = false; arms.frustumCulled = false; g.add(arms);
  const o = new THREE.Object3D(), THICK = .034;
  const place = (i, x, y, angle, length, width) => {
    o.position.set(x, y, 0); o.rotation.set(0, 0, angle); o.scale.set(Math.max(length, 1e-5), length > 1e-4 ? width : 1e-5, length > 1e-4 ? THICK : 1e-5);
    o.updateMatrix(); arms.setMatrixAt(i, o.matrix);
  };
  g.reach = 1;
  g.grow = (k) => {
    k = clamp(k);
    const core = .1 + .08 * k, R = Math.max(k, core);
    plate.scale.set(core, core, THICK * 1.5);
    for (let a = 0; a < 6; a++) {
      const dir = a * 60 * RAD, cx = Math.cos(dir), cy = Math.sin(dir);
      place(a * per, cx * core * .8, cy * core * .8, dir, R - core * .8, .05 + .05 * k);
      for (let b = 0; b < branches; b++) {
        const p = .22 + .68 * b / (branches - 1) + (b % 2 ? .012 : -.012);          // where along the arm the pair sits
        const length = Math.min(Math.max(k - p - .04, 0) * 1.05, p * .78 * (1 - .35 * p));
        for (const s of [1, -1]) place(a * per + 1 + b * 2 + (s > 0 ? 0 : 1), cx * p, cy * p, dir + s * 60 * RAD, length, .034 + .03 * Math.min(length * 4, 1));
      }
    }
    arms.instanceMatrix.needsUpdate = true;
    g.reach = R;
    return g;
  };
  return g.grow(1);
}

/* ------------------------------------------------------------------ streams of vapour */
/**
 * Faint luminous motes that travel from one body to another: water vapour on its way, which no eye could see.
 * .link(from, to, n) adds a stream of n motes and returns it; `from` and `to` are { p: Vector3, r: number } in the
 * units of the parent (centre and radius of the body, read every frame, so the bodies may move and change size);
 * stream.on switches it, stream.rate scales its speed. Motes leave the surface of `from` and end on that of `to`.
 */
export function motes(L, { max = 160, size = .009, color = '#a9d4ff', seed = 9 } = {}) {
  const m = new THREE.InstancedMesh(ball(8), L.mat('glow', { color, power: 1.1 }), max); m.name = 'vapour-motes';
  m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
  const q = rng(seed), streams = [], o = new THREE.Matrix4(), d = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
  let used = 0;
  m.link = (from, to, n, { rate = 1, bend = .12 } = {}) => {
    const s = { from, to, on: true, rate, bend, first: used, n: Math.min(n, max - used), phase: [], sway: [] };
    for (let i = 0; i < s.n; i++) { s.phase.push(q()); s.sway.push(q() * TAU, q()); }
    used += s.n; streams.push(s);
    return s;
  };
  const hide = (i) => m.setMatrixAt(i, o.makeScale(0, 0, 0));
  for (let i = 0; i < max; i++) hide(i);
  m.pose = (t) => {
    for (const s of streams) {
      d.subVectors(s.to.p, s.from.p);
      const dist = d.length(), gap = dist - s.from.r - s.to.r;
      if (!s.on || gap < .02) { for (let i = 0; i < s.n; i++) hide(s.first + i); continue; }
      d.divideScalar(dist);
      side.set(-d.y, d.x, 0); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); up.crossVectors(d, side);
      for (let i = 0; i < s.n; i++) {
        const u = (s.phase[i] + t * .16 * s.rate) % 1, along = s.from.r + gap * u, a = s.sway[i * 2], w = Math.sin(Math.PI * u) * s.bend * gap * (.3 + s.sway[i * 2 + 1]);
        const k = size * Math.sin(Math.PI * u) ** .6 * (.6 + .6 * s.sway[i * 2 + 1]);
        o.makeScale(k, k, k).setPosition(
          s.from.p.x + d.x * along + (side.x * Math.cos(a) + up.x * Math.sin(a)) * w,
          s.from.p.y + d.y * along + (side.y * Math.cos(a) + up.y * Math.sin(a)) * w,
          s.from.p.z + d.z * along + (side.z * Math.cos(a) + up.z * Math.sin(a)) * w);
        m.setMatrixAt(s.first + i, o);
      }
    }
    m.instanceMatrix.needsUpdate = true;
    return m;
  };
  L.anim(m, (t) => m.pose(t * L.motion));
  return m;
}
