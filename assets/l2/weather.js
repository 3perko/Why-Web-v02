// Level 2: weather for dioramas. Everything here is matte and calm, in the manner of an illustrated textbook.
//   cloud(L)       a puffy cloud with a flat base; origin = the middle of the base, the cloud grows upwards from y = 0
//   vapour(L)      faint dots that rise from patches of water or leaves. Water vapour is an invisible gas:
//                  the dots are the textbook's way of showing it, and the scene must say so in a Label
//   rain(L)        streaks of rain that fall from y = 0 down to a floor
//   flowArrow(L)   a curved arrow drawn with the textbook's pen (a slim tube with a head)
//   airStream(L)   arrowheads that glide along given lines (wind); the lines must each lie in a plane z = constant
//   magnifier(L)   a magnifying glass that always faces the reader, with room inside for a close view
//   softShadow(L)  the soft dark patch under an exhibit, as if it stood on a table
// Units: those of the diorama they are put into (assets/l2/water-cycle.js: the block of land is 7.2 wide,
// a cloud about 1.5). Nothing here knows about a particular scene.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, capsule, mesh, group, anchor } from '../shared/shapes.js';
import { C, cached, canvasTex, glowTex, rng, clamp, lerp, smooth, TAU } from '../shared/util.js';

const fract = (x) => x - Math.floor(x);
const V = (p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]));

/* ------------------------------------------------------------------ cloud */
// one puff: a ball whose lower half is pressed almost flat, so that a heap of them has a level base
const puffGeo = () => cached('l2-cloud-puff', () => {
  const geo = new THREE.SphereGeometry(1, 24, 18), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * .2);
  geo.computeVertexNormals();
  return geo;
});
const WHITE = C('#ffffff'), GREY = C('#8f98ad');

/**
 * A cumulus cloud. opts: seed, w (width), h (height), d (depth), puffs, cast (throws a shadow).
 * .setShade(k)   0 = white fair-weather cloud … 1 = heavy grey rain cloud
 * .setAmount(k)  0 = gone … 1 = full size (it grows from the middle of its base)
 * Anchors: .top, .base, .mid.
 */
export function cloud(L, { seed = 1, w = 1.6, h = .7, d = .8, puffs = 8, cast = true } = {}) {
  const g = group(); g.name = 'cloud';
  const rnd = rng(seed * 97 + 13), n = puffs, o = new THREE.Object3D();
  const m = new THREE.InstancedMesh(puffGeo(), L.mat('plain', { color: '#ffffff', rough: .95 }), n);
  // two tiers, so that the cloud is a heap of distinct puffs whatever its proportions: a row of puffs with level bottoms
  // makes the base, and the rest are piled on it towards the middle
  const R = Math.min(h * .38, w * .21, d * .44), ex = Math.max(w / 2 - R * 1.08, 0), ez = Math.max(d / 2 - R, 0);
  const nb = Math.min(n, Math.max(3, Math.round(n * .45))), nu = Math.min(n - nb, Math.round(n * .3)), tiers = [nb, nu, n - nb - nu];
  for (let i = 0; i < n; i++) {
    const tier = i < nb ? 0 : i < nb + nu ? 1 : 2, k = i - (tier ? tier > 1 ? nb + nu : nb : 0), of = tiers[tier];
    const off = of > 1 ? k / (of - 1) * 2 - 1 : (rnd() - .5) * .6;
    let r, x, y, z;
    if (tier === 0) {                                          // the base: a row of puffs with level bottoms
      r = R * (1 - .3 * off * off) * (.86 + rnd() * .24); x = off * ex + (rnd() - .5) * R * .25; y = .2 * r; z = ((k % 2 ? .7 : -.7) + (rnd() - .5) * .4) * ez;
    } else if (tier === 1) {                                   // the heap on top of it, tallest near the middle
      r = R * (1 - .14 * Math.abs(off)) * (.84 + rnd() * .28); x = off * ex * .56 + (rnd() - .5) * R * .3;
      y = Math.max(h * (1 - .4 * Math.pow(Math.abs(x) / (w / 2), 1.5)) * (k % 2 ? .8 : 1) - r, .2 * r); z = ((k % 2 ? -.35 : .35) + (rnd() - .5) * .3) * ez;
    } else {                                                   // small puffs on the shoulders and on the front
      r = R * (.5 + rnd() * .18); x = (k % 2 ? 1 : -1) * ex * (.55 + rnd() * .5); y = h * (.34 + rnd() * .2); z = (k % 3 ? 1 : -1) * (ez + R * .35);
    }
    o.position.set(x, y, z); o.scale.set(r * (1.06 + rnd() * .12), r, r);
    o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, WHITE);
  }
  m.castShadow = cast; m.receiveShadow = false; g.add(m);
  g.top = anchor(g, [0, h, 0]); g.base = anchor(g, [0, 0, 0]); g.mid = anchor(g, [0, h * .5, d * .3]);
  const col = new THREE.Color();
  g.shade = 0; g.amount = 1;
  g.setShade = (k) => { g.shade = k; col.copy(WHITE).lerp(GREY, clamp(k)); for (let i = 0; i < n; i++) m.setColorAt(i, col); m.instanceColor.needsUpdate = true; return g; };
  g.setAmount = (k) => { g.amount = k; g.visible = k > .02; g.scale.setScalar(Math.max(k, .02)); return g; };
  return g;
}

/* ------------------------------------------------------------------ water vapour */
/**
 * Dots that rise and fade. opts: count, rise (how high they climb), size, color, opacity,
 * sources: [{ x, z, y, rx, rz, share }] = ellipses where dots start (y may be a function (x, z) => y; share = its part of the dots).
 * Live properties: .rate (0…1: how many dots there are and how fast they climb), .drift (sideways travel per unit of height).
 */
export function vapour(L, { count = 120, sources = [], rise = 2, size = .034, color = '#ffffff', opacity = .8 } = {}) {
  const g = group(); g.name = 'vapour';
  const rnd = rng(41), total = sources.reduce((s, c) => s + (c.share ?? 1), 0) || 1;
  const m = new THREE.InstancedMesh(ball(8), L.mat('glow', { color, opacity }), count);
  m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = 4; g.add(m);
  const dots = [];
  for (const src of sources) {
    const k = Math.round(count * (src.share ?? 1) / total);
    for (let i = 0; i < k && dots.length < count; i++) {
      const a = rnd() * TAU, q = Math.sqrt(rnd()), x = src.x + Math.cos(a) * q * src.rx, z = src.z + Math.sin(a) * q * src.rz;
      dots.push({ x, z, y: typeof src.y === 'function' ? src.y(x, z) : src.y, phase: rnd(), pace: .75 + rnd() * .5, sway: rnd() * TAU, gate: rnd(), top: (src.rise ?? rise) * (.7 + rnd() * .3) });
    }
  }
  const mat = new THREE.Matrix4();
  g.rate = .5; g.drift = 0;
  let clock = 0;
  const place = () => {
    for (let i = 0; i < count; i++) {
      const d = dots[i];
      if (!d || d.gate > .2 + .8 * g.rate) { mat.makeScale(0, 0, 0); m.setMatrixAt(i, mat); continue; }
      const u = fract(d.phase + clock * d.pace), y = u * d.top;
      const s = size * smooth(0, .1, u) * (1 - smooth(.62, 1, u)) * (.8 + .4 * d.gate);
      mat.makeScale(s, s, s).setPosition(d.x + Math.sin(u * 7 + d.sway) * .05 + g.drift * y, d.y + y, d.z + Math.cos(u * 5 + d.sway) * .04);
      m.setMatrixAt(i, mat);
    }
    m.instanceMatrix.needsUpdate = true;
  };
  place();
  L.anim(g, (t, dt) => { clock += dt * (.035 + .2 * g.rate) * (.4 + .6 * L.motion); place(); });
  return g;
}

/* ------------------------------------------------------------------ rain */
/**
 * Rain under a cloud. The group's origin is the middle of the cloud's base; the streaks fall from y = 0.
 * opts: count, w, d (the footprint, an ellipse), floor: (x, z) => y in the group's own frame (where each streak ends),
 * slant (sideways travel per unit of fall), color, len.
 * Live properties: .amount (0…1: how many streaks), .speed.
 */
export function rain(L, { count = 90, w = 1.4, d = .8, floor = () => -2, slant = .1, color = '#4c8fdd', len = .1, speed = 1 } = {}) {
  const g = group(); g.name = 'rain';
  const rnd = rng(count * 7 + Math.round(w * 100)), drops = [];
  const m = new THREE.InstancedMesh(ball(6), L.mat('glow', { color, opacity: .9 }), count);
  m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = 3; g.add(m);
  for (let i = 0; i < count; i++) {
    const a = rnd() * TAU, q = Math.sqrt(rnd()), x = Math.cos(a) * q * w / 2, z = Math.sin(a) * q * d / 2, y = -.04 - rnd() * .1;
    const end = Math.min(floor(x + slant * 1.2, z), y - .2);
    drops.push({ x, z, y, fall: y - end, phase: rnd(), pace: .8 + rnd() * .4, gate: (i + .5) / count });
  }
  const o = new THREE.Object3D();
  g.amount = 1; g.speed = speed; g.slant = slant;
  let clock = 0;
  const place = () => {
    o.rotation.set(0, 0, Math.atan(g.slant));
    for (let i = 0; i < count; i++) {
      const p = drops[i];
      if (p.gate > g.amount) { o.scale.setScalar(0); o.position.set(0, 0, 0); }
      else {
        const u = fract(p.phase + clock * p.pace / Math.max(p.fall, .3)), dy = u * p.fall;
        o.position.set(p.x + g.slant * dy, p.y - dy, p.z);
        o.scale.set(.011, len / 2 * (1 - smooth(.9, 1, u) * .6), .011);
      }
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
  place();
  L.anim(g, (t, dt) => { clock += dt * g.speed * 1.1 * (.35 + .65 * L.motion); place(); });
  return g;
}

/* ------------------------------------------------------------------ arrows */
/**
 * A curved arrow through `points` ([[x, y, z], …]). opts: r (radius of the line), color, head (length of the head in radii).
 * Anchors: .at = { tail, mid, head }. `.curve` is the path (0…1), for something that travels along it.
 */
export function flowArrow(L, { points, r = .045, color = '#3d7fe0', head = 6.5, opacity = 1 } = {}) {
  const g = group(); g.name = 'flow-arrow';
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(p).clone()), false, 'centripetal');
  const len = curve.getLength(), headLen = r * head, cut = clamp(1 - headLen * .8 / len, .2, 1);
  const body = new THREE.Curve(); body.getPoint = (t, out = new THREE.Vector3()) => curve.getPointAt(t * cut, out);
  const tip = new THREE.ConeGeometry(r * 2.7, headLen, 20), dir = curve.getTangentAt(1).normalize();
  tip.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).translate(...curve.getPointAt(cut).addScaledVector(dir, headLen * .5).toArray());
  const p0 = curve.getPointAt(0);
  const geo = mergeGeometries([new THREE.TubeGeometry(body, Math.max(16, Math.round(len * 14)), r, 10, false), tip, new THREE.SphereGeometry(r, 10, 8).translate(p0.x, p0.y, p0.z)]);
  mesh(geo, L.mat('glow', { color, opacity }), { parent: g, cast: false, receive: false });
  g.curve = curve;
  g.at = { tail: anchor(g, p0.toArray()), mid: anchor(g, curve.getPointAt(.5).toArray()), head: anchor(g, curve.getPointAt(1).toArray()) };
  return g;
}

/**
 * Wind: arrowheads that glide along lines. opts: lines ([[[x, y, z], …], …], each in a plane z = constant),
 * perLine, color, size.
 * Live properties: .speed (line lengths per second; negative = the other way, the arrowheads turn round),
 * .amount (0…1: how many arrowheads).
 */
export function airStream(L, { lines = [], perLine = 5, color = '#6c82c6', size = 1 } = {}) {
  const g = group(); g.name = 'air-stream';
  const N = 96, tables = lines.map((pts) => new THREE.CatmullRomCurve3(pts.map((p) => V(p).clone()), false, 'centripetal').getSpacedPoints(N));
  const geo = cached('l2-wind-arrow', () => mergeGeometries([
    new THREE.CylinderGeometry(.014, .014, .2, 8).rotateZ(-Math.PI / 2).translate(-.1, 0, 0),
    new THREE.ConeGeometry(.052, .14, 14).rotateZ(-Math.PI / 2).translate(.07, 0, 0)]));
  const count = tables.length * perLine, m = new THREE.InstancedMesh(geo, L.mat('glow', { color }), count);
  m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = 3; g.add(m);
  const o = new THREE.Object3D();
  g.speed = .08; g.amount = 1;
  let clock = 0;
  const place = () => {
    const back = g.speed < 0;
    for (let l = 0; l < tables.length; l++) for (let k = 0; k < perLine; k++) {
      const tb = tables[l], u = fract((k + .37 * l) / perLine + clock), f = u * N, i = Math.min(Math.floor(f), N - 1), a = tb[i], b = tb[i + 1], e = f - i;
      const on = (k + .5) / perLine <= g.amount + .01, s = on ? size * smooth(0, .08, u) * (1 - smooth(.92, 1, u)) : 0;
      o.position.set(lerp(a.x, b.x, e), lerp(a.y, b.y, e), lerp(a.z, b.z, e));
      o.rotation.set(0, 0, Math.atan2(b.y - a.y, b.x - a.x) + (back ? Math.PI : 0));
      o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(l * perLine + k, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };
  place();
  L.anim(g, (t, dt) => { clock += dt * g.speed * (.35 + .65 * L.motion); place(); });
  g.refresh = place;
  return g;
}

/* ------------------------------------------------------------------ magnifying glass */
const lensTex = (tint) => cached('l2-lens' + tint, () => canvasTex(512, 512, (c) => {
  const gr = c.createRadialGradient(256, 256, 0, 256, 256, 256), k = C(tint);
  const mix = (t) => '#' + C('#ffffff').lerp(k, t).getHexString();
  gr.addColorStop(0, mix(.35)); gr.addColorStop(.75, mix(.8)); gr.addColorStop(1, mix(1));
  c.fillStyle = gr; c.fillRect(0, 0, 512, 512);
  // a soft highlight, as on glass
  c.strokeStyle = 'rgba(255, 255, 255, .7)'; c.lineWidth = 16; c.lineCap = 'round';
  c.beginPath(); c.arc(256, 256, 214, Math.PI * 1.12, Math.PI * 1.42); c.stroke();
}));

/**
 * A magnifying glass, centred on the origin, that turns to face the reader (put it into an unrotated parent).
 * opts: r (radius of the glass), tint (colour of the view), handle (true = a brass and wood handle towards the lower right).
 * Put the close view into `.inside` (its own XY plane, x and y within ±r, z from 0 to about r/4 towards the reader).
 * .handle = the handle's group (turn it with .handle.rotation.z: 0 = straight down, positive = towards the right).
 * Anchors: .centre, .at = { top, left, right, bottom } on the rim.
 */
export function magnifier(L, { r = 1, tint = '#cfe6f8', handle = true } = {}) {
  const g = group(); g.name = 'magnifier';
  const brass = L.mat('brass', { metal: .3, rough: .44 });
  mesh(cached('l2-lens-disc', () => new THREE.CircleGeometry(1, 64)), L.mat('glow', { color: '#ffffff', map: lensTex(tint) }), { parent: g, scale: r, cast: false, receive: false });
  mesh(cached('l2-lens-rim', () => new THREE.TorusGeometry(1, .055, 14, 72)), brass, { parent: g, scale: r, cast: false, receive: false });
  if (handle) {
    const h = group(g); h.rotation.z = Math.PI * .27; g.handle = h;
    mesh(capsule(.05 * r, .16 * r, 12), brass, { parent: h, pos: [0, -r * 1.16, 0], cast: false, receive: false });
    mesh(capsule(.085 * r, .5 * r, 16), L.mat('wood', { color: '#8a5a3a' }), { parent: h, pos: [0, -r * 1.62, 0], cast: false, receive: false });
  }
  g.inside = group(g, [0, 0, .03]);
  g.centre = anchor(g);
  g.at = { top: anchor(g, [0, r, 0]), left: anchor(g, [-r, 0, 0]), right: anchor(g, [r, 0, 0]), bottom: anchor(g, [0, -r, 0]) };
  L.anim(g, () => g.quaternion.copy(L.camera.quaternion));
  return g;
}

/* ------------------------------------------------------------------ the shadow under an exhibit */
/** A soft dark patch w × d on the plane y = 0 of its parent. A light phenomenon, so it has a material of its own. */
export function softShadow(L, { w = 10, d = 10, opacity = .3, color = '#2a3a63' } = {}) {
  const m = new THREE.Mesh(cached('l2-shadow-plane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    new THREE.MeshBasicMaterial({ map: glowTex(1.2), color, transparent: true, opacity, depthWrite: false, fog: false }));
  m.scale.set(w, 1, d); m.renderOrder = -1; m.name = 'soft-shadow';
  return m;
}
