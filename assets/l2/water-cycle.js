// Level 2: a block of land cut out of the Earth, the diorama of the water cycle. From the left: the sea with its
// depth, a coast with a lighthouse, a plain with a lake, a village and a river, a mountain range, and dry land behind it.
// The four cut faces show what lies below: soil, rock that lets water through, groundwater, solid rock, the sea's bed.
//   landBlock(L)   the whole exhibit on its white plinth
//   cottage(L), lighthouse(L), sailboat(L), drawWell(L)   the small things that give the block its scale
// Frame: the exhibit stands on y = 0 (the top of the plinth) and is centred on the origin; the reader looks from +Z.
// Inside `.world` the sea's surface is y = 0, x runs from −3.6 (open sea) to +3.6 (dry land), z from −2.5 (back) to +2.5
// (the front cut face). `.world` sits `SIZE.base` above the plinth: add clouds, rain and arrows to it.
// Scale: none that could be measured. Heights are stretched and the trees and houses are far too large, as in every
// block diagram; the block stands for roughly a hundred kilometres of country.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, rbox, rcyl, mesh, group, anchor } from '../shared/shapes.js';
import { C, cached, canvasTex, rng, tone, hex, smooth, clamp, lerp, TAU } from '../shared/util.js';
import { softShadow } from './weather.js';

/** Half width, half depth, thickness below sea level and the height of the highest summit above it. */
export const SIZE = { hx: 3.6, hz: 2.5, base: 1.1, top: 2.25 };
const HX = SIZE.hx, HZ = SIZE.hz, BASE = SIZE.base, VMAX = 2.45;
const NX = 144, NZ = 100;                                     // cells of the height grid (5 cm each)

/* ------------------------------------------------------------------ the shape of the land */
const hash = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, z, s) => { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), sx), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), sx), sz); };
const fbm = (x, z, s = 0) => (vnoise(x, z, s) + .5 * vnoise(x * 2.1 + 7, z * 2.1 + 3, s + 1) + .25 * vnoise(x * 4.3 + 1, z * 4.3 + 9, s + 2)) / 1.75;
const bump = (a, s) => Math.exp(-((a / s) ** 2));

/** x of the shoreline, and of the crest of the range, at a given z. */
export const coastX = (z) => -1.75 + .28 * Math.sin(z * 1.15 + .6) + .12 * Math.sin(z * 2.7 + 2);
export const ridgeX = (z) => 1.35 + .2 * Math.sin(z * .85 + .4);
const crest = (z) => 1.15 + 1.1 * bump(z + 1.6, .7) + .85 * bump(z - .2, .65) + .5 * bump(z - 1.75, .6);

const LAKE = { x: -.55, z: -.85, rx: .5, rz: .4, level: .33 };
const lakeQ = (x, z) => { const a = Math.atan2(z - LAKE.z, x - LAKE.x); return (((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2) * (1 + .14 * Math.sin(a * 3 + 1)); };
const WELL = { x: -.5, z: 2.3 }, SPRING = { x: .45, z: 2.2 };
// trees that stand right at the front edge, so that their roots show in the cut face
const FRONT_TREES = [[-1.28, 2.37], [-.96, 2.39], [-.1, 2.38], [.17, 2.36]];
const HOUSES = [[-.2, .45, .3, 1], [-.4, .63, -.4, .9], [-.1, .74, 1.2, .95], [-.36, .28, .9, .85], [.02, .5, -.2, .9], [-.56, .86, .5, .8], [-.22, .92, 2.0, .8]];
// fields: centre x, z, width, depth, turn, colour
const FIELDS = [[-.3, 1.2, .46, .26, .22, '#e6d27c'], [-.78, 1.12, .3, .22, .22, '#a9d680'], [-.2, -.1, .46, .28, -.16, '#b4db86'], [.08, .12, .3, .2, -.16, '#e6d27c'], [-.98, -1.55, .4, .26, .5, '#a9d680']];

function rawHeight(x, z) {
  const u = x - coastX(z);
  if (u < 0) return -.8 * (1 - Math.exp(1.5 * u)) - .03 * fbm(x * 1.5, z * 1.5, 5) * smooth(0, .6, -u);
  let h = .34 * smooth(0, 1.5, u) + .06 * (1 - Math.exp(-u * 6)) + .06 * smooth(1.2, 2.6, u);
  h += .08 * (fbm(x * 1.3, z * 1.3, 2) - .45) * smooth(.25, 1.1, u);
  // the range: a gentle slope towards the sea, a steeper one behind
  const d = x - ridgeX(z), k = clamp(Math.abs(d) / (d < 0 ? 1.4 : 1.05)), m = Math.pow(.5 + .5 * Math.cos(Math.PI * k), 1.45);
  h += (crest(z) - .4) * m * (1 + .44 * (fbm(x * 2.6, z * 2.6, 9) - .5));
  // the bowl of the lake
  const q = lakeQ(x, z);
  if (q < 2) h = lerp(LAKE.level - .2 * (1 - smooth(0, 1, q)), Math.max(h, LAKE.level + .03), smooth(.8, 1.35, q));
  return h;
}

// rivers: plan of each as [x, z] points from the source down; widths at source and end
const RIVERS = [
  { name: 'brook', pts: [[.9, -.78], [.6, -.97], [.25, -.84], [-.05, -.9], [-.3, -.87], [-.55, -.85]], w: [.02, .042], n: 44, into: 'lake' },
  { name: 'river', pts: [[-.55, -.85], [-.8, -.55], [-.82, -.1], [-.7, .35], [-.95, .7], [-1.3, .92], [-1.56, 1.0], [-1.7, 1.03]], w: [.046, .08], n: 64, from: 'lake' },
  { name: 'stream', pts: [[.45, 2.2], [.1, 2.02], [-.35, 1.78], [-.8, 1.5], [-1.12, 1.2], [-1.36, .97]], w: [.018, .03], n: 44 },
];

/** Builds the height grid once: the raw land, then the beds of the rivers carved into it. */
const terrain = () => cached('l2-land-terrain', () => {
  const W = NX + 1, D = NZ + 1, H = new Float32Array(W * D), near = new Float32Array(W * D);
  const xs = (i) => -HX + i / NX * 2 * HX, zs = (j) => -HZ + j / NZ * 2 * HZ;
  // the course of each river, with a level that only ever falls
  for (const r of RIVERS) {
    const curve = new THREE.CatmullRomCurve3(r.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    r.line = curve.getSpacedPoints(r.n).map((p, i) => ({ x: p.x, z: p.z, y: 0, w: lerp(r.w[0], r.w[1], i / r.n) }));
    let y = Infinity;
    for (const p of r.line) {
      const inLake = lakeQ(p.x, p.z) < 1.05;
      y = Math.min(y, inLake ? LAKE.level - .004 : rawHeight(p.x, p.z) - .015);
      if (r.from === 'lake') y = Math.min(y, LAKE.level - .004);
      p.y = Math.max(r.into === 'lake' ? Math.max(y, LAKE.level - .004) : y, .004);
    }
    r.length = curve.getLength();
  }
  const best = { d: 0, y: 0, w: 0 };
  const nearest = (x, z) => {
    best.d = Infinity;
    for (const r of RIVERS) for (let i = 0; i < r.line.length - 1; i++) {
      const a = r.line[i], b = r.line[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      if (d < best.d) { best.d = d; best.y = lerp(a.y, b.y, t); best.w = lerp(a.w, b.w, t); }
    }
    return best;
  };
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const x = xs(i), z = zs(j); let h = rawHeight(x, z);
    const n = nearest(x, z), lake = lakeQ(x, z) < 1.1;
    if (!lake && h > -.02) {
      const e = Math.min(1, n.d / (1.2 * n.w)), bed = n.y - .04 + .076 * e * e;
      const reach = 1.2 * n.w + .2 + .9 * clamp(h - n.y, 0, .6);
      h = lerp(h, bed, 1 - smooth(1.2 * n.w, reach, n.d));
    }
    H[j * W + i] = h;
    near[j * W + i] = lake ? 1 : 1 - smooth(1.5 * n.w, 1.5 * n.w + .22, n.d);     // 1 on a bank … 0 away from running water
  }
  const cell = (grid, x, z) => {
    const fx = clamp((x + HX) / (2 * HX) * NX, 0, NX - 1e-4), fz = clamp((z + HZ) / (2 * HZ) * NZ, 0, NZ - 1e-4), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, k = j * W + i;
    return lerp(lerp(grid[k], grid[k + 1], a), lerp(grid[k + W], grid[k + W + 1], a), b);
  };
  const heightAt = (x, z) => cell(H, x, z);
  // steepness of the ground at every grid point
  const S = new Float32Array(W * D), dx = 2 * HX / NX, dz = 2 * HZ / NZ;
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const i0 = Math.max(i - 1, 0), i1 = Math.min(i + 1, NX), j0 = Math.max(j - 1, 0), j1 = Math.min(j + 1, NZ);
    S[j * W + i] = Math.hypot((H[j * W + i1] - H[j * W + i0]) / ((i1 - i0) * dx), (H[j1 * W + i] - H[j0 * W + i]) / ((j1 - j0) * dz));
  }
  /** Height, steepness and nearness of running water at once (for painting): fills out.h, out.s, out.near. */
  const sample = (x, z, out) => {
    const fx = clamp((x + HX) / (2 * HX) * NX, 0, NX - 1e-4), fz = clamp((z + HZ) / (2 * HZ) * NZ, 0, NZ - 1e-4), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, k = j * W + i;
    const w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
    out.h = H[k] * w00 + H[k + 1] * w10 + H[k + W] * w01 + H[k + W + 1] * w11;
    out.s = S[k] * w00 + S[k + 1] * w10 + S[k + W] * w01 + S[k + W + 1] * w11;
    out.near = near[k] * w00 + near[k + 1] * w10 + near[k + W] * w01 + near[k + W + 1] * w11;
    return out;
  };
  return { H, near, W, D, xs, zs, heightAt, sample, slopeAt: (x, z) => cell(S, x, z), nearAt: (x, z) => cell(near, x, z) };
});

/** How much rain the land at x, z gets: 0 = dry … 1 = wet. `fromLand` = the wind blows from the land instead of from the sea. */
const wetness = (x, z, fromLand, near) => {
  const side = smooth(ridgeX(z) - .15, ridgeX(z) + .5, x);
  return Math.max(fromLand ? .1 + .84 * side : 1 - .9 * side, near * .9);
};

/* ------------------------------------------------------------------ what lies below the ground */
const bedrockTop = (x, z, h) => -.44 + .06 * Math.sin(x * 1.4 + z * .5) + .8 * Math.max(0, h - .5);
/** Height of the groundwater's surface (the water table) below a place whose ground is at h. */
function waterTable(x, z, h) {
  const u = x - coastX(z);
  if (u <= 0) return h;                                      // under the sea everything is soaked
  const side = smooth(ridgeX(z) - .1, ridgeX(z) + .6, x), spring = bump(x - SPRING.x, .28) * smooth(1.6, 2.3, z);
  const depth = (.3 + .5 * smooth(.45, 1.3, h) + .22 * side) * (1 - spring);
  return Math.min(Math.max(h - depth, 0), h - .012);
}

/* ------------------------------------------------------------------ textures */
const srgb = (c) => { const k = C(c).convertLinearToSRGB(); return [k.r * 255, k.g * 255, k.b * 255]; };

/**
 * The land seen from above, painted twice: with the rain coming from the sea and with the rain coming from the land.
 * Returns the two pictures; the Asset blends them on one canvas.
 */
function paintLand(P) {
  const T = terrain(), TW = 1536, TH = Math.round(TW * HZ / HX);
  const make = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return c; };
  const A = make(), B = make(), ga = A.getContext('2d'), gb = B.getContext('2d'), ia = ga.createImageData(TW, TH), ib = gb.createImageData(TW, TH);
  const lush = srgb(tone(P.grass, { l: -.01, s: .03 })), lush2 = srgb(tone(P.grass, { l: -.07, s: .02, h: .01 })), dry = srgb('#d6c389'), dry2 = srgb('#c8ae76'), alpine = srgb('#86a873');
  const rock = srgb('#a8a39e'), rock2 = srgb('#bcb4a8'), rockDry = srgb('#bfa98c'), snow = srgb('#f7f9fc'), sand = srgb('#ecdcae');
  const out = [0, 0, 0], mix3 = (a, b, t) => { out[0] = lerp(a[0], b[0], t); out[1] = lerp(a[1], b[1], t); out[2] = lerp(a[2], b[2], t); return out; };
  const col = [0, 0, 0], at = { h: 0, s: 0, near: 0 };
  for (let py = 0; py < TH; py++) {
    const z = -HZ + (py + .5) / TH * 2 * HZ, rx = ridgeX(z);
    for (let px = 0; px < TW; px++) {
      const x = -HX + (px + .5) / TW * 2 * HX, k = (py * TW + px) * 4;
      T.sample(x, z, at);
      const h = at.h, s = at.s, near = at.near, side = smooth(rx - .15, rx + .5, x);
      const n = vnoise(x * 2.2 + 3, z * 2.2 + 1, 31), grain = (hash(px, py, 3) - .5) * .035;
      const rockW = clamp(Math.max(smooth(.75, 1.35, s), smooth(.95, 1.45, h + (n - .5) * .2) * .9));
      const snowW = smooth(1.5, 1.62, h + (n - .5) * .22 - s * .05), sandW = 1 - smooth(.025, .08, h + (n - .5) * .03);
      const high = smooth(.55, 1.15, h) * .6, light = 1 + (n - .5) * .09 + grain;
      for (let v = 0; v < 2; v++) {
        const wet = Math.max(v ? .1 + .84 * side : 1 - .9 * side, near * .9), w = smooth(.12, .7, wet);
        mix3(n > .5 ? dry : dry2, n > .52 ? lush : lush2, w); col[0] = out[0]; col[1] = out[1]; col[2] = out[2];
        mix3(col, alpine, high * w); col[0] = out[0]; col[1] = out[1]; col[2] = out[2];
        mix3(col, w > .45 ? (n > .5 ? rock : rock2) : rockDry, rockW); col[0] = out[0]; col[1] = out[1]; col[2] = out[2];
        mix3(col, snow, snowW); col[0] = out[0]; col[1] = out[1]; col[2] = out[2];
        mix3(col, sand, sandW);
        const d = v ? ib.data : ia.data;
        d[k] = out[0] * light; d[k + 1] = out[1] * light; d[k + 2] = out[2] * light; d[k + 3] = 255;
      }
    }
  }
  ga.putImageData(ia, 0, 0); gb.putImageData(ib, 0, 0);
  // fields round the village: flat patches with furrows
  const sx = TW / (2 * HX), sz = TH / (2 * HZ);
  for (const g of [ga, gb]) for (const [x, z, w, d, turn, colour] of FIELDS) {
    g.save(); g.translate((x + HX) * sx, (z + HZ) * sz); g.rotate(turn); g.globalAlpha = g === ga ? .9 : .6;
    g.fillStyle = colour; g.beginPath(); g.roundRect(-w / 2 * sx, -d / 2 * sz, w * sx, d * sz, 5); g.fill();
    g.strokeStyle = 'rgba(90, 80, 40, .16)'; g.lineWidth = 1.5;
    for (let i = 1; i < 9; i++) { const y = (-d / 2 + d * i / 9) * sz; g.beginPath(); g.moveTo(-w / 2 * sx + 3, y); g.lineTo(w / 2 * sx - 3, y); g.stroke(); }
    g.restore();
  }
  return { A, B, TW, TH };
}

/** The sea seen from above: pale over the shallows, deeper blue further out, a thin line of surf. */
const seaTex = (P, x1) => cached('l2-land-sea', () => canvasTex(320, 640, (g, w, h) => {
  const T = terrain(), im = g.createImageData(w, h), shallow = srgb('#8fd6ea'), mid = srgb(tone(P.water, { l: .03 })), deep = srgb(tone(P.water, { l: -.08, s: .04 })), surf = srgb('#f1fafc');
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const x = -HX + (px + .5) / w * (x1 + HX), z = -HZ + (py + .5) / h * 2 * HZ, d = -T.heightAt(x, z), k = (py * w + px) * 4;
    const a = smooth(.02, .3, d), b = smooth(.3, .75, d), f = 1 - smooth(.004, .035, d);
    for (let c = 0; c < 3; c++) im.data[k + c] = lerp(lerp(lerp(shallow[c], mid[c], a), deep[c], b), surf[c], f * .85);
    im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}));

/**
 * One cut face. `pts` = the ground along the wall as [{ x, z, h }]; the canvas spans the wall's length and the heights
 * −BASE … VMAX. `front` adds what only the front face shows: roots, the shaft of the well.
 */
function sectionTex(P, key, pts, len, front) {
  const W = front ? 2048 : 1024, H = Math.round(W * (VMAX + BASE) / len);
  return cached('l2-land-section-' + key, () => canvasTex(W, H, (c) => {
    const n = pts.length - 1, X = (i) => i / n * W, Y = (y) => H - (y + BASE) / (VMAX + BASE) * H, PAD = .03;
    const land = pts.map((p) => p.h > 0), surf = pts.map((p) => p.h), topLand = pts.map((p) => p.h + PAD);
    const under = pts.map((p, i) => p.h - (land[i] ? lerp(.17, .06, smooth(.5, 1.1, p.h)) * smooth(0, .12, p.h) + .02 : .065));
    const bed = pts.map((p, i) => Math.min(bedrockTop(p.x, p.z, p.h), under[i] - .14));
    const table = pts.map((p) => waterTable(p.x, p.z, p.h)), zero = pts.map(() => PAD * .6);
    const band = (a, b, i0 = 0, i1 = n) => {
      c.beginPath(); c.moveTo(X(i0), Y(a[i0]));
      for (let i = i0 + 1; i <= i1; i++) c.lineTo(X(i), Y(a[i]));
      for (let i = i1; i >= i0; i--) c.lineTo(X(i), Y(b[i]));
      c.closePath();
    };
    // stretches of the wall where `flag` holds, each one sample longer at both ends so that neighbours meet
    const runs = (flag) => { const out = []; let s = -1; for (let i = 0; i <= n + 1; i++) { const f = i <= n && flag[i]; if (f && s < 0) s = i; if (!f && s >= 0) { out.push([Math.max(s - 1, 0), Math.min(i, n)]); s = -1; } } return out; };
    const rnd = rng(key.length * 31 + 7);
    const scatter = (count, lo, hi, draw) => { for (let k = 0; k < count; k++) { const i = Math.floor(rnd() * n), y = lerp(-BASE, VMAX, rnd()); if (y > lo[i] + .02 && y < hi[i] - .02) draw(X(i + rnd()), Y(y)); } };

    // solid rock at the bottom, with a few tilted beds
    c.fillStyle = '#a5a2ad'; c.fillRect(0, 0, W, H);
    c.lineWidth = 3;
    for (let k = 1; k <= 5; k++) {
      c.strokeStyle = k % 2 ? 'rgba(255, 255, 255, .2)' : 'rgba(70, 68, 90, .12)';
      c.beginPath();
      for (let i = 0; i <= n; i++) { const y = bed[i] - k * .12 - .03 * Math.sin(i / n * 9 + k); if (i) c.lineTo(X(i), Y(y)); else c.moveTo(X(i), Y(y)); }
      c.stroke();
    }
    // rock that lets water through: grains with gaps between them. Above the water table the gaps hold air, below it water
    const wet = pts.map((p, i) => (land[i] ? Math.min(table[i], surf[i]) : surf[i]));
    band(under, bed); c.fillStyle = '#f0e6cf'; c.fill();
    // soil on the land
    for (const [a, b] of runs(land)) {
      band(topLand, under, a, b); c.fillStyle = hex(tone(P.soil, { l: -.02 })); c.fill();
      c.fillStyle = 'rgba(70, 46, 30, .22)'; scatter(front ? 500 : 220, under, surf, (x, y) => { c.beginPath(); c.arc(x, y, 1.2 + rnd() * 2.2, 0, TAU); c.fill(); });
    }
    // groundwater: everything below the water table is soaked
    band(wet, bed); c.fillStyle = '#4f97e4'; c.fill();
    const grains = ['#d9c7a2', '#cdb78d', '#e2d3b3'], gs = W / len / 284;
    scatter(front ? 9000 : 4200, bed.map((y) => y - .015), under.map((y) => y + .015), (x, y) => { c.fillStyle = grains[Math.floor(rnd() * 3)]; c.beginPath(); c.ellipse(x, y, (3.2 + rnd() * 3.6) * gs, (2.4 + rnd() * 2.2) * gs, rnd() * 3, 0, TAU); c.fill(); });
    // sand under the sea
    const sea = land.map((v) => !v);
    for (const [a, b] of runs(sea)) { band(surf, under, a, b); c.fillStyle = '#ecdcae'; c.fill(); }
    for (const [a, b] of runs(land)) {
      c.lineJoin = 'round'; c.lineCap = 'round';
      for (const [style, width, dash] of [['#2466c8', 7, []], ['#f4faff', 3.2, [16, 11]]]) {
        c.strokeStyle = style; c.lineWidth = width; c.setLineDash(dash); c.beginPath();
        for (let i = a; i <= b; i++) { const y = Math.min(table[i], surf[i] - .012); if (i > a) c.lineTo(X(i), Y(y)); else c.moveTo(X(i), Y(y)); }
        c.stroke();
      }
      c.setLineDash([]);
      // the dark top of the soil and the turf
      band(topLand, surf.map((h) => h - .04), a, b); c.fillStyle = 'rgba(86, 58, 40, .55)'; c.fill();
      band(topLand, surf.map((h) => h - .012), a, b); c.fillStyle = hex(tone(P.grass, { l: -.12 })); c.fill();
    }
    // the sea: paler near the surface
    for (const [a, b] of runs(sea)) {
      const gr = c.createLinearGradient(0, Y(0), 0, Y(-.85)); gr.addColorStop(0, '#86d0ee'); gr.addColorStop(.35, '#5aa9e2'); gr.addColorStop(1, '#2f72c0');
      band(zero, surf, a, b); c.fillStyle = gr; c.fill();
    }
    if (!front) return;
    const at = (x) => Math.round((x + HX) / (2 * HX) * n);
    // roots of the trees that stand at the edge
    c.lineCap = 'round'; c.strokeStyle = '#6a4630';
    for (const [x] of FRONT_TREES) {
      const i = at(x), x0 = X(i), y0 = Y(surf[i] - .01), r2 = rng(Math.round(x * 100) + 500);
      for (let k = 0; k < 7; k++) {
        const dir = (k - 3) / 3, reach = (.1 + r2() * .1) * W / (2 * HX), deep = (.1 + r2() * .16) * H / (VMAX + BASE) * (1 - Math.abs(dir) * .45);
        c.lineWidth = 4.5 - Math.abs(dir) * 1.5;
        c.beginPath(); c.moveTo(x0 + dir * 5, y0); c.quadraticCurveTo(x0 + dir * reach * .4, y0 + deep * .7, x0 + dir * reach, y0 + deep); c.stroke();
        c.lineWidth = 2; c.beginPath(); c.moveTo(x0 + dir * reach * .55, y0 + deep * .62); c.lineTo(x0 + dir * reach * .5 + (r2() - .5) * 30, y0 + deep * 1.15); c.stroke();
      }
    }
    // the shaft of the well, lined with stone, standing in the groundwater
    const iw = at(WELL.x), ww = .07 * W / (2 * HX), xw = X(iw), top = Y(surf[iw] + .01), level = Y(table[iw]), foot = Y(table[iw] - .24);
    c.fillStyle = '#f1eadc'; c.fillRect(xw - ww / 2, top, ww, foot - top);
    c.fillStyle = '#3f8de0'; c.fillRect(xw - ww / 2, level, ww, foot - level);
    c.strokeStyle = '#8f8372'; c.lineWidth = 5; c.beginPath(); c.moveTo(xw - ww / 2, top); c.lineTo(xw - ww / 2, foot); c.lineTo(xw + ww / 2, foot); c.lineTo(xw + ww / 2, top); c.stroke();
    c.strokeStyle = '#eef7ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(xw - ww / 2 + 3, level); c.lineTo(xw + ww / 2 - 3, level); c.stroke();
  }));
}

/* ------------------------------------------------------------------ small things */
const roofGeo = () => cached('l2-roof', () => {
  // a gable roof 1 wide, 1 high, 1 deep, sitting on y = 0 with its ridge along z
  const a = [-.5, 0, .5], b = [.5, 0, .5], c = [0, 1, .5], d = [-.5, 0, -.5], e = [.5, 0, -.5], f = [0, 1, -.5];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, e, d, f, b, e, f, b, f, c, d, a, c, d, c, f].flat(), 3));
  geo.computeVertexNormals();
  return geo;
});

/** A small house with a red roof, about 0.13 wide; stands on y = 0. opts: tower (a church with a spire). */
export function cottage(L, { tower = false } = {}) {
  const g = group(); g.name = 'cottage';
  const wall = L.mat('wall'), roof = L.mat('roof');
  mesh(rbox(.13, .08, .1, .008, 2), wall, { parent: g, pos: [0, .04, 0] });
  mesh(roofGeo(), roof, { parent: g, pos: [0, .078, 0], scale: [.11, .06, .15], rot: [0, Math.PI / 2, 0] });
  if (tower) {
    mesh(rbox(.055, .17, .055, .006, 2), wall, { parent: g, pos: [.085, .085, 0] });
    mesh(rcyl(.045, 0, .1, .004, 4), roof, { parent: g, pos: [.085, .168, 0], rot: [0, Math.PI / 4, 0] });
  }
  return g;
}

/** A lighthouse, about 0.5 tall, standing on y = 0 on a low rock. Anchor: .top. */
export function lighthouse(L) {
  const g = group(); g.name = 'lighthouse';
  const white = L.mat('plain', { color: '#fbfaf6' }), red = L.mat('warm', { color: '#e0503f' });
  mesh(ball(16), L.mat('stone', { color: '#a9a6a4' }), { parent: g, pos: [0, 0, 0], scale: [.13, .06, .11] });
  mesh(rcyl(.062, .042, .34, .008, 18), white, { parent: g, pos: [0, .04, 0] });
  mesh(rcyl(.058, .052, .07, .004, 18), red, { parent: g, pos: [0, .14, 0] });
  mesh(rcyl(.06, .06, .018, .006, 18), red, { parent: g, pos: [0, .375, 0] });
  mesh(rcyl(.034, .034, .05, .004, 14), L.mat('glow', { color: '#ffe9a6' }), { parent: g, pos: [0, .392, 0], cast: false });
  mesh(rcyl(.05, 0, .05, .004, 16), red, { parent: g, pos: [0, .44, 0] });
  g.top = anchor(g, [0, .5, 0]);
  return g;
}

/** A sailing boat about 0.22 long, floating on y = 0, bow towards +X. It rocks gently by itself. */
export function sailboat(L) {
  const g = group(); g.name = 'sailboat';
  const body = group(g);
  mesh(ball(14), L.mat('wood', { color: '#b9784c' }), { parent: body, pos: [0, .012, 0], scale: [.11, .03, .042] });
  mesh(rcyl(.005, .004, .2, .002, 6), L.mat('wood', { color: '#7a5238' }), { parent: body, pos: [.01, .02, 0] });
  const sail = cached('l2-sail', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(.11, 0); s.quadraticCurveTo(.05, .09, 0, .17); s.lineTo(0, 0); return new THREE.ShapeGeometry(s, 8); });
  mesh(sail, L.mat('plain', { color: '#ffffff', side: THREE.DoubleSide }), { parent: body, pos: [.016, .04, 0] });
  const jib = mesh(sail, L.mat('plain', { color: '#ffffff', side: THREE.DoubleSide }), { parent: body, pos: [.004, .045, 0], scale: [-.75, .8, 1] });
  jib.rotation.y = .12;
  L.anim(g, (t) => { body.rotation.z = Math.sin(t * 1.1) * .05 * L.motion; body.position.y = Math.sin(t * .9 + 1) * .004 * L.motion; });
  return g;
}

/** A draw well with a little roof, about 0.2 tall, standing on y = 0. */
export function drawWell(L) {
  const g = group(); g.name = 'well';
  const stone = L.mat('stone', { color: '#cfc7b8' }), wood = L.mat('wood', { color: '#8a5f40' });
  mesh(rcyl(.055, .055, .055, .012, 16), stone, { parent: g });
  mesh(cached('l2-well-water', () => new THREE.CircleGeometry(.036, 16).rotateX(-Math.PI / 2)), L.mat('water', { color: '#2f6fbe' }), { parent: g, pos: [0, .057, 0], cast: false });
  for (const x of [-.045, .045]) mesh(rcyl(.008, .008, .15, .002, 6), wood, { parent: g, pos: [x, .03, 0] });
  mesh(roofGeo(), L.mat('roof'), { parent: g, pos: [0, .165, 0], scale: [.15, .045, .1], rot: [0, Math.PI / 2, 0] });
  return g;
}

const treeGeo = {
  trunk: () => cached('l2-land-trunk', () => new THREE.CylinderGeometry(.04, .06, .42, 6).translate(0, .21, 0)),
  crown: () => cached('l2-land-crown', () => new THREE.SphereGeometry(.34, 12, 9).scale(1, .95, 1).translate(0, .66, 0)),
  fir: () => cached('l2-land-fir', () => mergeGeometries([new THREE.ConeGeometry(.3, .55, 9).translate(0, .46, 0), new THREE.ConeGeometry(.22, .5, 9).translate(0, .76, 0)])),
};

/* ------------------------------------------------------------------ the block */
/**
 * The diorama. No options.
 * .world              the group whose y = 0 is sea level (add weather to it); block coordinates as in the header
 * .heightAt(x, z)     height of the ground above the sea (negative: the sea's bed)
 * .tableAt(x, z)      height of the groundwater's surface
 * .setClimate(k)      0 = the rain comes from the sea: green towards the sea, dry behind the mountains (the default);
 *                     1 = the rain comes from the land: the other way round. Grass and trees follow.
 * .setSeep(on)        marks on the front face: rain soaking down through the soil and groundwater creeping to the sea
 * .rivers             [{ name, line: [{ x, y, z, w }], length }] the courses of the brook, the river and the stream
 * .at                 anchors, see the end of the function
 */
export function landBlock(L) {
  const P = L.style.PAL, g = group(); g.name = 'land-block';
  const T = terrain(), W = T.W, D = T.D;
  const world = g.world = group(g, [0, BASE, 0]);
  g.heightAt = T.heightAt; g.tableAt = (x, z) => waterTable(x, z, T.heightAt(x, z)); g.rivers = RIVERS; g.size = SIZE;

  /* the plinth, in the manner of the level's exhibit stands: white, a wider step below, one brass inlay */
  const PW = 2 * HX + 1.0, PD = 2 * HZ + 1.0, brass = L.mat('brass', { metal: .3, rough: .44 });
  mesh(rbox(PW, .34, PD, .09), L.mat('stand'), { parent: g, pos: [0, -.17, 0], cast: false });
  mesh(rbox(PW + .4, .16, PD + .4, .06), L.mat('stand', { color: '#e9e7e2' }), { parent: g, pos: [0, -.42, 0], cast: false });
  for (const [w, d, x, z] of [[2 * HX + .5, .04, 0, HZ + .25], [2 * HX + .5, .04, 0, -HZ - .25], [.04, 2 * HZ + .54, HX + .25, 0], [.04, 2 * HZ + .54, -HX - .25, 0]]) {
    mesh(new THREE.BoxGeometry(w, .006, d), brass, { parent: g, pos: [x, .001, z], cast: false });
  }
  const shade = softShadow(L, { w: (PW + .4) * 1.5, d: (PD + .4) * 2.1, opacity: .3 }); shade.position.y = -.5; g.add(shade);

  /* the land */
  const pos = new Float32Array(W * D * 3), uv = new Float32Array(W * D * 2), idx = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    pos[k * 3] = T.xs(i); pos[k * 3 + 1] = T.H[k]; pos[k * 3 + 2] = T.zs(j);
    uv[k * 2] = i / NX; uv[k * 2 + 1] = 1 - j / NZ;
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * W + i, b = a + W; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const landGeo = new THREE.BufferGeometry();
  landGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); landGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); landGeo.setIndex(idx);
  landGeo.computeVertexNormals();
  const paint = paintLand(P), live = document.createElement('canvas'); live.width = paint.TW; live.height = paint.TH;
  const liveCtx = live.getContext('2d'), landTex = new THREE.CanvasTexture(live);
  landTex.colorSpace = THREE.SRGBColorSpace; landTex.anisotropy = 8;
  const landMesh = mesh(landGeo, L.mat('grass', { map: landTex, color: P.grass, rough: .9 }), { parent: world }); landMesh.name = 'land';

  /* the cut faces */
  const edge = (n, at) => { const out = []; for (let i = 0; i <= n; i++) { const [x, z] = at(i / n); out.push({ x, z, h: T.heightAt(x, z) }); } return out; };
  const faces = [
    { key: 'front', n: NX, len: 2 * HX, at: (t) => [lerp(-HX, HX, t), HZ], front: true },
    { key: 'left', n: NZ, len: 2 * HZ, at: (t) => [-HX, lerp(-HZ, HZ, t)] },
    { key: 'right', n: NZ, len: 2 * HZ, at: (t) => [HX, lerp(HZ, -HZ, t)] },
    { key: 'back', n: NX, len: 2 * HX, at: (t) => [lerp(HX, -HX, t), -HZ] },
  ];
  for (const f of faces) {
    const pts = edge(f.n, f.at), p = [], u = [], ix = [];
    pts.forEach((q, i) => {
      const top = Math.max(q.h, 0);
      p.push(q.x, top, q.z, q.x, -BASE, q.z); u.push(i / f.n, (top + BASE) / (VMAX + BASE), i / f.n, 0);
      if (i < f.n) { const a = i * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); geo.setIndex(ix);
    geo.computeVertexNormals();
    mesh(geo, L.mat('soil', { map: sectionTex(P, f.key, pts, f.len, !!f.front), color: P.soil, rough: .9 }), { parent: world, cast: false }).name = 'face-' + f.key;
  }

  /* water: the sea, the lake, the rivers */
  const SEA_X1 = -1.05;
  const seaGeo = cached('l2-land-sea-geo', () => new THREE.PlaneGeometry(SEA_X1 + HX, 2 * HZ).rotateX(-Math.PI / 2).translate((SEA_X1 - HX) / 2, 0, 0));
  mesh(seaGeo, L.mat('water', { map: seaTex(P, SEA_X1), color: P.water, rough: .42 }), { parent: world, cast: false }).name = 'sea';
  const fresh = L.mat('water', { color: tone(P.water, { l: .05, s: .04 }), rough: .4 });
  mesh(cached('l2-land-lake', () => new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2)), fresh, { parent: world, pos: [LAKE.x, LAKE.level, LAKE.z], scale: [LAKE.rx * 1.22, 1, LAKE.rz * 1.22], cast: false }).name = 'lake';
  for (const r of RIVERS) {
    const p = [], ix = [], n = r.line.length;
    r.line.forEach((q, i) => {
      const a = r.line[Math.max(i - 1, 0)], b = r.line[Math.min(i + 1, n - 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, hw = q.w * 1.08;
      p.push(q.x + dz / l * hw, q.y + .003, q.z - dx / l * hw, q.x - dz / l * hw, q.y + .003, q.z + dx / l * hw);
      if (i < n - 1) { const k = i * 2; ix.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(ix); geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) geo.index.array.reverse(), geo.computeVertexNormals();
    mesh(geo, fresh, { parent: world, cast: false }).name = r.name;
  }
  // the spring: a small pool where the groundwater comes out of the slope
  mesh(ball(12), fresh, { parent: world, pos: [SPRING.x, T.heightAt(SPRING.x, SPRING.z) + .002, SPRING.z], scale: [.05, .008, .04], cast: false });
  // glints that travel down the rivers
  const glintCount = [9, 14, 9], glints = new THREE.InstancedMesh(ball(6), L.mat('glow', { color: '#eaf6ff', opacity: .85 }), glintCount.reduce((a, b) => a + b, 0));
  glints.frustumCulled = false; glints.castShadow = glints.receiveShadow = false; world.add(glints);
  const o = new THREE.Object3D();
  const flow = (t) => {
    let k = 0;
    RIVERS.forEach((r, ri) => {
      for (let i = 0; i < glintCount[ri]; i++, k++) {
        const u = ((i + .5) / glintCount[ri] + t * .05 / r.length) % 1, f = u * (r.line.length - 1), a = r.line[Math.floor(f)], b = r.line[Math.min(Math.floor(f) + 1, r.line.length - 1)], e = f - Math.floor(f);
        o.position.set(lerp(a.x, b.x, e), lerp(a.y, b.y, e) + .006, lerp(a.z, b.z, e));
        o.rotation.set(0, Math.atan2(-(b.z - a.z), b.x - a.x), 0);
        const s = lerp(a.w, b.w, e) * smooth(0, .06, u) * (1 - smooth(.94, 1, u));
        o.scale.set(s * .85, .003, s * .28); o.updateMatrix(); glints.setMatrixAt(k, o.matrix);
      }
    });
    glints.instanceMatrix.needsUpdate = true;
  };
  flow(0);
  L.anim(glints, (t) => flow(t * (.3 + .7 * L.motion)));

  /* trees: both sides of the range are planted; the climate decides which side thrives */
  const rnd = rng(77), trees = [];
  const fieldAt = (x, z) => FIELDS.some(([fx, fz, w, d, turn]) => { const c = Math.cos(turn), s = Math.sin(turn), ax = (x - fx) * c + (z - fz) * s, az = -(x - fx) * s + (z - fz) * c; return Math.abs(ax) < w / 2 + .05 && Math.abs(az) < d / 2 + .05; });
  const clear = (x, z) => HOUSES.every(([hx, hz]) => Math.hypot(x - hx, z - hz) > .15) && Math.hypot(x - WELL.x, z - WELL.z) > .16 && Math.hypot(x - SPRING.x, z - SPRING.z) > .12
    && Math.hypot(x + 1.95, z + 1.75) > .2 && !fieldAt(x, z);
  const plant = (x, z, fixed) => {
    const h = T.heightAt(x, z), near = T.nearAt(x, z), fir = h > .52 + (rnd() - .5) * .16;
    trees.push({ x, y: h - .01, z, fir, s: (fir ? .27 : .23) * (.8 + rnd() * .45), turn: rnd() * TAU, sparse: !fixed && rnd() < .62, fixed,
      wetA: wetness(x, z, false, near), wetB: wetness(x, z, true, near), tint: rnd() });
  };
  for (const [x, z] of FRONT_TREES) plant(x, z, true);
  for (let tries = 0; tries < 5200 && trees.length < 330; tries++) {
    const z = lerp(-HZ + .08, HZ - .12, rnd()), x = lerp(coastX(z) + .12, HX - .1, rnd()), h = T.heightAt(x, z);
    if (h < .075 || h > 1.28 || T.slopeAt(x, z) > 1.25 || T.nearAt(x, z) > .25 || lakeQ(x, z) < 1.75 || !clear(x, z)) continue;
    const wood = h > .46 ? .8 : smooth(.4, .58, fbm(x * 1.15, z * 1.15, 21));
    if (rnd() < wood * .9) plant(x, z, false);
  }
  const firs = trees.filter((t) => t.fir).length, leafy = trees.length - firs;
  const trunkMesh = new THREE.InstancedMesh(treeGeo.trunk(), L.mat('wood', { color: tone(P.wood, { l: -.2, s: -.08 }) }), trees.length);
  const crownMesh = new THREE.InstancedMesh(treeGeo.crown(), L.mat('plain', { color: '#ffffff' }), leafy);
  const firMesh = new THREE.InstancedMesh(treeGeo.fir(), L.mat('plain', { color: '#ffffff' }), firs);
  for (const m of [trunkMesh, crownMesh, firMesh]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; world.add(m); }
  const leafA = C(P.leaf), leafB = tone(P.leaf, { l: .07, s: .03, h: -.015 }), firA = tone(P.leaf, { l: -.1, h: .03 }), firB = tone(P.leaf, { l: -.05, h: .02 }), parched = C('#bfa765'), col = new THREE.Color(), green = new THREE.Color();
  const dress = (k) => {
    let a = 0, b = 0;
    trees.forEach((t, i) => {
      const wet = lerp(t.wetA, t.wetB, k), thrive = t.fixed ? Math.max(.8, smooth(.15, .6, wet)) : smooth(.15, .6, wet);
      const s = t.sparse && thrive < .3 ? 0 : t.s * (.45 + .55 * thrive);
      o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.turn, 0); o.scale.setScalar(s); o.updateMatrix();
      trunkMesh.setMatrixAt(i, o.matrix);
      green.copy(t.fir ? firA : leafA).lerp(t.fir ? firB : leafB, t.tint); col.copy(parched).lerp(green, t.fixed ? Math.max(thrive, .7) : thrive);
      if (t.fir) { firMesh.setMatrixAt(a, o.matrix); firMesh.setColorAt(a++, col); } else { crownMesh.setMatrixAt(b, o.matrix); crownMesh.setColorAt(b++, col); }
    });
    for (const m of [trunkMesh, crownMesh, firMesh]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  };

  /* the village, the lighthouse, a boat, the well */
  const put = (obj, x, z, turn = 0, s = 1, lift = 0) => { obj.position.set(x, Math.max(T.heightAt(x, z), 0) + lift, z); obj.rotation.y = turn; obj.scale.setScalar(s); world.add(obj); return obj; };
  HOUSES.forEach(([x, z, turn, s], i) => put(cottage(L, { tower: i === 0 }), x, z, turn, s * 1.05, -.006));
  const light = put(lighthouse(L), -1.95, -1.75, .4, 1, -.01);
  put(sailboat(L), -2.75, .35, -.5);
  put(sailboat(L), -3.1, -1.3, .9, .8);
  put(drawWell(L), WELL.x, WELL.z, 0, 1, -.004);

  /* marks on the front face: drops of rain that soak down to the groundwater, and the groundwater creeping to the sea */
  const seep = g.seep = group(world, [0, 0, HZ + .014]); seep.visible = false;
  const DROPS = 22, CREEP = 12, dropMesh = new THREE.InstancedMesh(ball(8), L.mat('glow', { color: '#2f7fe0' }), DROPS);
  const creepGeo = cached('l2-land-creep', () => new THREE.ConeGeometry(.026, .075, 3).rotateZ(Math.PI / 2).scale(1, 1, .2));
  const creepMesh = new THREE.InstancedMesh(creepGeo, L.mat('glow', { color: '#f2f9ff' }), CREEP);
  for (const m of [dropMesh, creepMesh]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = false; seep.add(m); }
  const r2 = rng(5), drops = [], creeps = [];
  for (let i = 0; i < DROPS; i++) {
    const x = lerp(coastX(HZ) + .3, 1.0, (i + r2()) / DROPS), h = T.heightAt(x, HZ);
    drops.push({ x, top: h - .03, fall: Math.max(h - .03 - waterTable(x, HZ, h), .05), phase: r2() });
  }
  for (let i = 0; i < CREEP; i++) creeps.push({ lane: .2 + .6 * r2(), phase: (i + r2() * .6) / CREEP });
  const X0 = coastX(HZ) - .25, X1 = 1.25;
  const seepAt = (t) => {
    drops.forEach((d, i) => {
      const u = (d.phase + t * .11 / Math.max(d.fall, .12)) % 1, s = .024 * smooth(0, .15, u) * (1 - smooth(.8, 1, u));
      o.position.set(d.x, d.top - u * d.fall, 0); o.rotation.set(0, 0, 0); o.scale.set(s, s * 1.3, s * .3); o.updateMatrix(); dropMesh.setMatrixAt(i, o.matrix);
    });
    creeps.forEach((c, i) => {
      const u = (c.phase + t * .028) % 1, x = lerp(X1, X0, u), h = T.heightAt(x, HZ), top = waterTable(x, HZ, h), low = Math.min(bedrockTop(x, HZ, h), top - .2), s = smooth(0, .1, u) * (1 - smooth(.9, 1, u));
      o.position.set(x, lerp(low + .06, top - .07, c.lane), 0); o.rotation.set(0, 0, 0); o.scale.setScalar(s); o.updateMatrix(); creepMesh.setMatrixAt(i, o.matrix);
    });
    dropMesh.instanceMatrix.needsUpdate = creepMesh.instanceMatrix.needsUpdate = true;
  };
  seepAt(0);
  L.anim(seep, (t) => seepAt(t * (.3 + .7 * L.motion)));
  g.setSeep = (on) => { seep.visible = !!on; return g; };

  /* climate */
  let shown = -1;
  g.climate = 0;
  g.setClimate = (k) => {
    k = clamp(k); g.climate = k;
    if (Math.abs(k - shown) < .004) return g;
    shown = k;
    liveCtx.globalAlpha = 1; liveCtx.drawImage(paint.A, 0, 0);
    if (k > 0) { liveCtx.globalAlpha = k; liveCtx.drawImage(paint.B, 0, 0); liveCtx.globalAlpha = 1; }
    landTex.needsUpdate = true;
    dress(k);
    return g;
  };
  g.setClimate(0);

  /* anchors (block coordinates) */
  const on = (x, z, lift = .02) => anchor(world, [x, Math.max(T.heightAt(x, z), 0) + lift, z]);
  const face = (x, y) => anchor(world, [x, y, HZ + .01]);
  const hf = (x) => T.heightAt(x, HZ), tf = (x) => waterTable(x, HZ, hf(x));
  const main = RIVERS[1].line, peakZ = -1.6;
  g.at = {
    sea: on(-2.7, 1.0), seaFar: on(-2.9, -.9), coast: on(coastX(1.8) + .08, 1.8), lake: anchor(world, [LAKE.x, LAKE.level + .01, LAKE.z]),
    river: anchor(world, [main[30].x, main[30].y + .01, main[30].z]), mouth: anchor(world, [main[main.length - 6].x, .01, main[main.length - 6].z]),
    brook: anchor(world, [RIVERS[0].line[14].x, RIVERS[0].line[14].y + .01, RIVERS[0].line[14].z]),
    stream: anchor(world, [RIVERS[2].line[20].x, RIVERS[2].line[20].y + .01, RIVERS[2].line[20].z]),
    village: on(-.2, .5, .12), forest: on(-.75, 1.75, .2), lighthouse: light.top, well: on(WELL.x, WELL.z, .17), spring: on(SPRING.x, SPRING.z, .01),
    peak: on(ridgeX(peakZ), peakZ, .0), frontPeak: on(ridgeX(1.75), 1.75, 0), windward: on(.55, .9, .05), lee: on(2.25, .6, .05), plateau: on(3.05, 1.2, .03),
    soil: face(-.78, hf(-.78) - .1), table: face(-.02, tf(-.02)), groundwater: face(-.82, (tf(-.82) + bedrockTop(-.82, HZ, hf(-.82))) / 2), bedrock: face(.72, -.84), rock: face(1.45, .1),
    seaFace: face(-2.75, -.28), wellShaft: face(WELL.x, tf(WELL.x) - .1), toSea: face(coastX(HZ) + .12, -.22), roots: face(FRONT_TREES[2][0] + .02, hf(FRONT_TREES[2][0]) - .12),
    frontEdge: anchor(world, [0, 0, HZ]),
  };
  return g;
}
