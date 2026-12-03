// Level 2: a sundial garden as a small diorama on a round white base, with a model Sun that rides an arc over it.
// Scale: 1 unit ≈ 1 metre of garden. The lawn is the plane y = 0; the upright stick of the sundial stands at the origin.
// Directions: the reader looks from the +Z side. The Sun rises at −X (east), is highest over the −Z side and sets at +X (west),
// so the stick's shadow starts towards +X, is shortest towards the reader (+Z) at midday and ends towards −X.
// The day shown is one with equal day and night at a middle latitude: the Sun is up for 12 hours and climbs to NOON_HEIGHT.
import * as THREE from 'three';
import { ball, rbox, rcyl, capsule, lathe, mesh, group, anchor } from '../shared/shapes.js';
import { cached, canvasTex, glowTex, rng, tone, hex, smooth, TAU, RAD } from '../shared/util.js';
import { sunBall } from './garden-sun.js';

/** Height of the midday Sun above the horizon in degrees. */
export const NOON_HEIGHT = 50;
/** Height of the tip of the sundial's stick above the lawn. */
export const STICK = 1.2;

/** Direction towards the Sun at a solar hour (6 = rising, 12 = highest, 18 = setting). */
export function sunDirAt(hour, out = new THREE.Vector3()) {
  const h = (hour - 12) * 15 * RAD, a = NOON_HEIGHT * RAD;
  return out.set(Math.sin(h), Math.cos(h) * Math.sin(a), -Math.cos(h) * Math.cos(a));
}
/** Direction on the lawn [x, z] in which the stick's shadow points at a solar hour. */
function shadowDirAt(hour) {
  const s = sunDirAt(hour), n = Math.hypot(s.x, s.z);
  return [-s.x / n, -s.z / n];
}

/* ------------------------------------------------------------------ textures */
// A mown lawn: two close greens in broad stripes.
const lawnTex = (base) => cached('l2-lawn' + hex(base), () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = hex(base); g.fillRect(0, 0, w, h);
  g.fillStyle = hex(tone(base, { l: .028, s: .02 }));
  for (let i = 0; i < 7; i++) g.fillRect(0, (i * 2 + .5) / 14 * h, w, h / 14);
}));

// The face of the sundial seen from above: rings of pale paving, a band at the rim and one line for every hour,
// drawn where the stick's shadow falls on the day shown. Canvas x = world x, canvas y = world z.
const dialTex = () => cached('l2-dial', () => canvasTex(1024, 1024, (g, w) => {
  const c = w / 2, R = w / 2, ring = (k) => { g.beginPath(); g.arc(c, c, R * k, 0, TAU); };
  g.fillStyle = '#efe9dc'; g.fillRect(0, 0, w, w);
  ring(.985); g.fillStyle = '#e2dac8'; g.fill();
  ring(.845); g.fillStyle = '#f3eee3'; g.fill();
  // joints between the paving stones
  g.strokeStyle = 'rgba(126, 112, 90, .2)'; g.lineWidth = 2.2;
  const rings = [.2, .415, .63, .845], rnd = rng(11);
  rings.forEach((k, i) => {
    ring(k); g.stroke();
    if (!i) return;
    const n = 6 * (i + 1), off = rnd() * TAU;
    for (let j = 0; j < n; j++) {
      const a = off + j / n * TAU;
      g.beginPath(); g.moveTo(c + Math.cos(a) * R * rings[i - 1], c + Math.sin(a) * R * rings[i - 1]); g.lineTo(c + Math.cos(a) * R * k, c + Math.sin(a) * R * k); g.stroke();
    }
  });
  ring(.985); g.strokeStyle = 'rgba(126, 112, 90, .35)'; g.lineWidth = 3; g.stroke();
  // hour lines and marks: full hours from sunrise to sunset, a dot for every half hour
  g.lineCap = 'round';
  for (let hr = 6; hr <= 18; hr += .5) {
    const [dx, dz] = shadowDirAt(hr), whole = hr % 1 === 0, noon = hr === 12;
    if (whole) {
      g.strokeStyle = noon ? 'rgba(160, 118, 44, .95)' : 'rgba(170, 132, 62, .62)'; g.lineWidth = noon ? 6 : 3;
      g.beginPath(); g.moveTo(c + dx * R * .2, c + dz * R * .2); g.lineTo(c + dx * R * .83, c + dz * R * .83); g.stroke();
      g.strokeStyle = noon ? '#8a6420' : '#9a8256'; g.lineWidth = noon ? 13 : 8;
      g.beginPath(); g.moveTo(c + dx * R * .875, c + dz * R * .875); g.lineTo(c + dx * R * .955, c + dz * R * .955); g.stroke();
    } else {
      g.fillStyle = '#a8936a'; g.beginPath(); g.arc(c + dx * R * .915, c + dz * R * .915, 4.5, 0, TAU); g.fill();
    }
  }
}));

/* ------------------------------------------------------------------ small garden things */
/** A round tree, h tall, standing on y = 0. */
export function gardenTree(L, { h = 2.6 } = {}) {
  const P = L.style.PAL, g = group(); g.name = 'garden-tree';
  mesh(lathe([[.15, 0], [.095, .14], [.075, h * .4], [.05, h * .6]], 14, 12), L.mat('wood', { color: tone(P.wood, { l: -.16, s: -.08 }) }), { parent: g });
  const leaf = L.mat('leaf'), light = L.mat('leaf', { color: tone(P.leaf, { l: .05, s: .02 }) });
  for (const [x, y, z, s, m] of [[0, .68, 0, .34, leaf], [.2, .56, .1, .25, light], [-.2, .58, -.06, .26, leaf], [.02, .84, -.02, .22, light], [-.05, .55, .2, .2, light]]) {
    mesh(ball(28), m, { parent: g, pos: [x * h, y * h, z * h], scale: [s * h, s * h * .92, s * h] });
  }
  return g;
}

/** A slim conifer, h tall, standing on y = 0. */
export function gardenConifer(L, { h = 2.2 } = {}) {
  const P = L.style.PAL, g = group(); g.name = 'garden-conifer';
  mesh(rcyl(.07, .06, h * .2, .02, 10), L.mat('wood', { color: tone(P.wood, { l: -.16, s: -.08 }) }), { parent: g });
  const dark = tone(P.leaf, { l: -.07, h: .03 });
  [[.36, .14, .42], [.29, .36, .38], [.21, .57, .43]].forEach(([r, y, hh], i) => {
    mesh(rcyl(r * h, .012 * h, hh * h, .03, 20), L.mat('leaf', { color: tone(dark, { l: i * .022 }) }), { parent: g, pos: [0, y * h, 0] });
  });
  return g;
}

/** A clipped hedge along an arc of radius r around the origin, from angle a0 to a1 (0 = towards +Z, turning towards +X). */
export function gardenHedge(L, { r = 3.72, a0 = 2.1, a1 = 4.18, w = .23, h = .56 } = {}) {
  const P = L.style.PAL, g = group(); g.name = 'garden-hedge';
  const b = .13, pts = [new THREE.Vector2(r + w, 0), new THREE.Vector2(r + w, h - b)];
  for (let i = 1; i <= 5; i++) { const a = i / 5 * Math.PI / 2; pts.push(new THREE.Vector2(r + w - b + Math.cos(a) * b, h - b + Math.sin(a) * b)); }
  for (let i = 0; i <= 5; i++) { const a = Math.PI / 2 + i / 5 * Math.PI / 2; pts.push(new THREE.Vector2(r - w + b + Math.cos(a) * b, h - b + Math.sin(a) * b)); }
  pts.push(new THREE.Vector2(r - w, 0));
  const m = L.mat('leaf', { color: tone(P.leaf, { l: -.03, s: -.02 }) });
  mesh(new THREE.LatheGeometry(pts, 40, a0, a1 - a0), m, { parent: g });
  for (const a of [a0, a1]) mesh(ball(20), m, { parent: g, pos: [Math.sin(a) * r, 0, Math.cos(a) * r], scale: [w, h, w] });   // rounded ends
  return g;
}

/** A garden bench, 1.3 wide, facing +Z. */
export function gardenBench(L) {
  const g = group(); g.name = 'garden-bench';
  const wood = L.mat('wood'), leg = L.mat('plain', { color: '#f7f5f0' });
  for (const z of [-.11, 0, .11]) mesh(rbox(1.3, .045, .095, .02), wood, { parent: g, pos: [0, .43, z + .03] });
  for (const y of [.62, .76]) mesh(rbox(1.3, .095, .04, .018), wood, { parent: g, pos: [0, y, -.2 - (y - .62) * .22], rot: [-.2, 0, 0] });
  for (const x of [-.52, .52]) {
    mesh(rbox(.055, .43, .36, .02), leg, { parent: g, pos: [x, .215, .03] });
    mesh(rbox(.055, .46, .05, .02), leg, { parent: g, pos: [x, .62, -.2], rot: [-.2, 0, 0] });
  }
  return g;
}

/** A flower bed: a low oval of soil, about 2·rx by 2·rz, with small flowers. */
export function flowerBed(L, { rx = .95, rz = .5, count = 16, seed = 3 } = {}) {
  const P = L.style.PAL, g = group(); g.name = 'flower-bed';
  mesh(ball(28), L.mat('soil', { color: tone(P.soil, { l: -.06 }) }), { parent: g, scale: [rx, .09, rz], cast: false });
  const rnd = rng(seed), o = new THREE.Object3D(), col = new THREE.Color(), colours = ['#ffffff', '#ffd24a', '#f28aa6', '#b89cf2', '#ff9d5c'];
  const stems = new THREE.InstancedMesh(rcyl(.012, .01, 1, .004, 6), L.mat('leaf'), count);
  const heads = new THREE.InstancedMesh(ball(10), L.mat('plain', { color: '#ffffff' }), count);
  const leaves = new THREE.InstancedMesh(ball(8), L.mat('leaf', { color: tone(P.leaf, { l: .04 }) }), count);
  for (let i = 0; i < count; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * .78, x = Math.cos(a) * d * rx, z = Math.sin(a) * d * rz, hh = .2 + rnd() * .14;
    o.position.set(x, .05, z); o.rotation.set(0, 0, 0); o.scale.set(1, hh, 1); o.updateMatrix(); stems.setMatrixAt(i, o.matrix);
    o.position.set(x, .05 + hh, z); o.scale.set(.062, .05, .062); o.updateMatrix(); heads.setMatrixAt(i, o.matrix);
    heads.setColorAt(i, col.set(colours[Math.floor(rnd() * colours.length)]));
    o.position.set(x + .03, .1, z + .02); o.rotation.set(0, rnd() * TAU, .5); o.scale.set(.07, .02, .035); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix);
  }
  for (const m of [stems, heads, leaves]) { m.castShadow = false; m.receiveShadow = true; g.add(m); }
  return g;
}

/** A small visitor without a face, 1.25 tall, facing +Z. */
export function gardenFigure(L, { cloth } = {}) {
  const P = L.style.PAL, g = group(); g.name = 'garden-figure';
  const shirt = L.mat('cloth', cloth ? { color: cloth } : {}), legs = L.mat('cloth', { color: '#44506f' }), skin = L.mat('skin');
  for (const x of [-.075, .075]) {
    mesh(capsule(.058, .33, 12), legs, { parent: g, pos: [x, .26, 0] });
    mesh(ball(12), L.mat('plain', { color: '#f4f1ea' }), { parent: g, pos: [x, .045, .035], scale: [.065, .045, .105] });
  }
  mesh(capsule(.135, .22, 16), shirt, { parent: g, pos: [0, .72, 0] });
  mesh(capsule(.044, .27, 10), shirt, { parent: g, pos: [-.185, .74, .01], rot: [0, 0, -.14] });
  // the other arm points up at the Sun's path
  mesh(capsule(.044, .27, 10), shirt, { parent: g, pos: [.235, .93, .06], rot: [.25, 0, -2.45] });
  mesh(ball(10), skin, { parent: g, pos: [.345, 1.07, .1], scale: .05 });
  mesh(ball(10), skin, { parent: g, pos: [-.215, .57, .01], scale: .05 });
  mesh(ball(24), skin, { parent: g, pos: [0, 1.08, 0], scale: .15 });
  mesh(ball(24), L.mat('wood', { color: '#6b4a34' }), { parent: g, pos: [0, 1.115, -.03], scale: [.158, .13, .158] });   // hair
  g.top = anchor(g, [0, 1.3, 0]);
  return g;
}

/* ------------------------------------------------------------------ the garden */
/**
 * The whole diorama: base, lawn, sundial, plants, bench, a visitor, the dotted path of the Sun and the Sun itself.
 * r = radius of the lawn. The garden does not move by itself; the scene sets the hour:
 *   .setHour(hour)  puts the Sun on its arc (solar hours, 6 = rising … 18 = setting; outside that it is below the lawn and faded out)
 *   .sunDir         unit vector towards the Sun (read it after setHour to aim the scene's light)
 *   .sunUp          0…1, how far the Sun has faded in above the horizon
 *   .tipOnLawn      whether the tip of the stick's shadow lies on the lawn right now
 *   .at             anchors: east, west (the ends of the path), midday (its top), sun, stick, tip (the tip of the stick's shadow)
 */
export function garden(L, { r = 4.3 } = {}) {
  const P = L.style.PAL, g = group(); g.name = 'garden';
  const lip = r + .5, R = r + .13, TOP = -.07;                      // the Sun's path starts and ends on the white rim of the base
  // satin brass: without a room to mirror, a strongly metallic surface would turn dark
  const brass = L.mat('brass', { metal: .3, rough: .44 });

  /* the base, in the manner of the level's exhibit stands (white, a wider step below, one brass inlay), and the lawn set into it */
  mesh(rcyl(lip, lip, .34, .09, 96), L.mat('stand'), { parent: g, pos: [0, TOP - .34, 0] });
  mesh(rcyl(lip + .2, lip + .2, .16, .06, 96), L.mat('stand', { color: '#e9e7e2' }), { parent: g, pos: [0, TOP - .5, 0], cast: false });
  mesh(cached('l2-garden-inlay' + lip, () => new THREE.RingGeometry(lip - .27, lip - .22, 128).rotateX(-Math.PI / 2)), brass, { parent: g, pos: [0, TOP + .003, 0], cast: false });
  mesh(rcyl(r, r, -TOP + .001, .03, 96), L.mat('grass', { color: tone(P.grass, { l: -.045 }) }), { parent: g, pos: [0, TOP, 0], cast: false });
  const lawn = mesh(new THREE.CircleGeometry(r - .03, 96), L.mat('grass', { map: lawnTex(P.grass) }), { parent: g, pos: [0, .002, 0], rot: [-Math.PI / 2, 0, .35], cast: false });
  lawn.name = 'lawn';
  // a soft shadow under the base, as if the model stood on a table
  const under = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex(1.2), color: '#2a3a63', transparent: true, opacity: .3, depthWrite: false, fog: false }));
  under.rotation.x = -Math.PI / 2; under.position.y = TOP - .51; under.scale.setScalar(lip * 3.1); g.add(under);

  /* the sundial: a paved circle, an upright stick and the hour marks */
  const DIAL = 1.55, stone = L.mat('stone', { color: '#e7e1d3' });
  mesh(rcyl(DIAL, DIAL, .05, .02, 72), stone, { parent: g, cast: false });
  mesh(new THREE.CircleGeometry(DIAL - .02, 72), L.mat('stone', { map: dialTex(), color: '#efe9dc' }), { parent: g, pos: [0, .052, 0], rot: [-Math.PI / 2, 0, 0], cast: false });
  for (let hr = 6; hr <= 18; hr++) {
    const [dx, dz] = shadowDirAt(hr), s = hr === 12 ? .075 : .05;
    mesh(ball(14), brass, { parent: g, pos: [dx * DIAL * .915, .052, dz * DIAL * .915], scale: [s, s * .5, s], cast: false });
  }
  mesh(rcyl(.14, .1, .06, .02, 24), brass, { parent: g, pos: [0, .05, 0] });
  mesh(rcyl(.05, .038, STICK - .08, .01, 14), brass, { parent: g, pos: [0, .08, 0] });
  mesh(ball(18), brass, { parent: g, pos: [0, STICK, 0], scale: .095 });

  /* stepping stones from the near edge to the sundial */
  [[.1, 3.75, .3], [-.12, 3.15, .34], [.08, 2.5, .32], [-.05, 1.9, .3]].forEach(([x, z, s], i) => {
    mesh(ball(20), stone, { parent: g, pos: [x, .0, z], rot: [0, i * 1.3, 0], scale: [s, .035, s * .78], cast: false });
  });

  /* plants, bench and a visitor. On the day shown a shadow never reaches further towards the reader than
     0.84 × the height of the thing that casts it, so the trees stand at the far edge, where their shadows stay off the sundial,
     and nothing tall stands in front, where it would hide the Sun's path or the shadow of the stick. */
  const add = (o, x, z, ry = 0, s = 1) => { o.position.set(x, 0, z); o.rotation.y = ry; o.scale.setScalar(s); g.add(o); return o; };
  add(gardenHedge(L, { r: 3.45 }), 0, 0);
  add(gardenTree(L, { h: 2.2 }), -.4, -3.85);
  add(gardenTree(L, { h: 1.85 }), 1.8, -3.6, 2);
  add(gardenConifer(L, { h: 1.8 }), -1.95, -3.55);
  add(gardenConifer(L, { h: 1.4 }), -2.8, -3.0);
  add(gardenConifer(L, { h: 1.45 }), 2.85, -3.0);
  add(gardenBench(L), 2.2, -2.2, Math.atan2(-2.2, 2.2));
  add(flowerBed(L, { rx: 1.0, rz: .5, count: 18, seed: 3 }), -2.15, -2.15, .75);
  add(flowerBed(L, { rx: .8, rz: .4, count: 13, seed: 8 }), .05, -2.6, 0);
  add(flowerBed(L, { rx: .95, rz: .46, count: 15, seed: 5 }), 2.95, 1.75, .95);
  add(flowerBed(L, { rx: .7, rz: .4, count: 10, seed: 12 }), -3.35, .55, 1.4);
  const box = L.mat('leaf', { color: tone(P.leaf, { l: -.03, s: -.02 }) });
  for (const [x, z, s] of [[-.85, 3.3, .3], [.9, 3.25, .33], [-3.0, 2.25, .36], [3.55, -.55, .3]]) mesh(ball(24), box, { parent: g, pos: [x, s * .82, z], scale: [s, s * .9, s] });   // clipped box balls
  const visitor = add(gardenFigure(L), -1.95, 1.55, Math.atan2(1.95, -1.55) + .5);

  /* the Sun's path as a row of dots (one for every quarter of an hour, larger at the full hours) and its two end posts */
  const steps = 12 * 4, dots = new THREE.InstancedMesh(ball(10), L.mat('glow', { color: '#f6b62e' }), steps + 1), o = new THREE.Object3D();
  for (let i = 0; i <= steps; i++) {
    sunDirAt(6 + i / 4, o.position).multiplyScalar(R); o.scale.setScalar(i % 4 === 0 ? .052 : .026); o.updateMatrix(); dots.setMatrixAt(i, o.matrix);
  }
  dots.castShadow = false; dots.receiveShadow = false; dots.frustumCulled = false; g.add(dots);
  for (const x of [-R, R]) {
    mesh(rcyl(.05, .04, .16, .012, 14), brass, { parent: g, pos: [x, TOP, 0] });
    mesh(ball(14), brass, { parent: g, pos: [x, TOP + .19, 0], scale: .055 });
  }

  // On a weak device the renderer drops real shadows. The stick then gets a drawn one, because its shadow is the point of the scene.
  const drawn = group(g, [0, .058, 0]); drawn.visible = false;
  const shade = new THREE.MeshBasicMaterial({ color: '#31406a', transparent: true, opacity: .3, depthWrite: false });
  const bar = mesh(cached('l2-shadow-bar', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.5, 0, 0)), shade, { parent: drawn, cast: false, receive: false });
  const knob = mesh(cached('l2-shadow-knob', () => new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2)), shade, { parent: drawn, cast: false, receive: false });

  const sun = sunBall(L, { r: .3, halo: 3.4 }); g.add(sun);
  g.sunDir = new THREE.Vector3(); g.sunUp = 1; g.tipOnLawn = true; g.visitor = visitor;
  g.at = { east: anchor(g, [-R, .12, 0]), west: anchor(g, [R, .12, 0]), midday: anchor(g, sunDirAt(12).multiplyScalar(R).toArray()), sun, stick: anchor(g, [0, STICK, 0]), tip: anchor(g) };
  const tip = g.at.tip.position;
  g.setHour = (hour) => {
    const s = sunDirAt(hour, g.sunDir);
    g.sunUp = smooth(0, .14, s.y);
    sun.position.copy(s).multiplyScalar(R); sun.setFade(g.sunUp);
    const k = STICK / Math.max(s.y, .05);
    tip.set(-s.x * k, .06, -s.z * k);
    const reach = Math.hypot(tip.x, tip.z);
    g.tipOnLawn = s.y > 0 && reach < r - .55;
    drawn.visible = L.stage.lowFx && g.sunUp > .02;
    if (drawn.visible) {
      const len = Math.min(reach, r - .05);                           // the drawn shadow ends at the edge of the lawn
      drawn.rotation.y = Math.atan2(-tip.z, tip.x);
      bar.scale.set(len - .08, 1, .09); knob.position.x = len; knob.scale.setScalar(reach < r - .05 ? .1 : .001); shade.opacity = .32 * g.sunUp;
    }
    return g;
  };
  g.setHour(10);
  return g;
}
