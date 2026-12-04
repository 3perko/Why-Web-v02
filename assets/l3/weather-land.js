// Level 3 Assets of the weather landscapes: the land seen from afar (plains with fields and woods, a mountain ridge
// with forest, rock and snow), a height scale with numerals, and luminous flow arrows that stay visible inside a cloud.
// Units: kilometres. Frame: +Y up, sea level y = 0, the land is centred on the origin; in the weather scenes the wind
// blows towards +X and the camera looks along −Z.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, cached, canvasTex, C } from '../shared/util.js';
import { group, mesh, anchor } from '../shared/shapes.js';
import { fontFamily } from '../../core/content.js';
import { line } from './lines.js';

/* ------------------------------------------------------------------ noise for heights */
function hash2(ix, iz, seed) { let h = (ix * 374761393 + iz * 668265263 + seed * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise2(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), tx = x - ix, tz = z - iz, sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  return lerp(lerp(hash2(ix, iz, seed), hash2(ix + 1, iz, seed), sx), lerp(hash2(ix, iz + 1, seed), hash2(ix + 1, iz + 1, seed), sx), sz);
}
/** Fractal noise 0…1; ridged = sharp crests and round valleys. */
export function fbm2(x, z, seed, octaves = 5, ridged = false) {
  let sum = 0, amp = 1, tot = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    const n = noise2(x * f + o * 17.3, z * f - o * 9.1, seed + o);
    sum += amp * (ridged ? 1 - Math.abs(2 * n - 1) : n); tot += amp; amp *= .5; f *= 2.03;
  }
  return sum / tot;
}

/** Gently rolling plains: a few tens of metres of relief. */
export const plainsHeight = (seed = 3, relief = .06) => (x, z) => relief * (fbm2(x / 9, z / 9, seed, 4) - .35) * 2 + .012 * fbm2(x / 1.7, z / 1.7, seed + 9, 3);

/**
 * A mountain ridge that runs along Z across rolling plains. opts: at (x of the crest), crest (its height), windward
 * and lee (widths of the two flanks), seed. Returns height(x, z) with .profile(x): the smooth cross-section without
 * the rock detail, which the air flows over.
 */
export function ridgeHeight({ at = 1.5, crest = 2.6, windward = 5.2, lee = 4.2, seed = 5, relief = .05 } = {}) {
  const plains = plainsHeight(seed + 20, relief);
  const profile = (x) => { const u = x < at ? (at - x) / windward : (x - at) / lee; return u >= 1 ? 0 : crest * Math.pow(Math.cos(u * Math.PI / 2), 2.1) * (1 - .12 * Math.sin(u * 5)); };
  const height = (x, z) => {
    const wander = (fbm2(z / 7, 3.1, seed, 3) - .5) * 1.6, p = profile(x - wander), rise = clamp(p / crest);
    const peaks = .72 + .5 * fbm2(z / 3.1, x / 9, seed + 3, 4, true);               // summits and saddles along the crest
    const spurs = (fbm2(x / 1.9, z / 1.5, seed + 7, 5, true) - .5) * .9 * Math.sqrt(rise) * (1 - rise * .4);
    return plains(x, z) * (1 - rise) + p * lerp(1, peaks, rise) + spurs * crest * .32;
  };
  height.profile = profile; height.crest = crest; height.at = at;
  return height;
}

/* ------------------------------------------------------------------ the land */
/**
 * landscape(L, opts) -> Group with .height(x, z)
 *   opts.size     [width along X, depth along Z] of the detailed land;  opts.seg  [columns, rows] of its mesh
 *   opts.height   function (x, z) -> y
 *   opts.skirt    how far the plain continues beyond it on every side (it fades into the haze of the horizon)
 *   opts.towns    [[x, z, radius]]: built-up patches;  opts.dark  [[x, z, radius]]: ploughed, sun-heated fields
 *   opts.snow, opts.trees   the snow line and the tree line (heights); opts.tint multiplies the colours (a wet, dull day)
 *   opts.res      size of the colour map in pixels
 *   opts.grain    0…1: fine detail laid over the colour map (rows of crops, hedges, single trees), which keeps the
 *                 land crisp where the camera stands close to it; opts.grainSize = edge of one tile of it
 */
export function landscape(L, { size = [48, 56], seg = [240, 200], height = plainsHeight(), skirt = 90, towns = [], dark = [], snow = 2.25, trees = 1.55, tint = 1, seed = 4, res = 2048, grain = .8, grainSize = 2.4, name = 'landscape' } = {}) {
  const g = group(); g.name = name;
  const [W, D] = size, [nx, nz] = seg, pos = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2), idx = [], ys = new Float32Array((nx + 1) * (nz + 1));
  const edge = (x, z) => smooth(0, 1, Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z)) / 5);        // the land flattens into the skirt
  for (let j = 0, o = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, o++) {
    const x = (i / nx - .5) * W, z = (j / nz - .5) * D, y = Math.max(height(x, z), 0) * edge(x, z);
    pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; uv[o * 2] = i / nx; uv[o * 2 + 1] = 1 - j / nz; ys[o] = y;
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const normal = geo.attributes.normal;
  const heightAt = (x, z) => {                                         // bilinear, from the mesh
    const fx = clamp((x / W + .5) * nx, 0, nx - 1e-4), fz = clamp((z / D + .5) * nz, 0, nz - 1e-4), i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, a = j * (nx + 1) + i;
    return lerp(lerp(ys[a], ys[a + 1], tx), lerp(ys[a + nx + 1], ys[a + nx + 2], tx), tz);
  };
  const steepAt = (x, z) => { const i = Math.round(clamp(x / W + .5) * nx), j = Math.round(clamp(z / D + .5) * nz); return 1 - normal.getY(j * (nx + 1) + i); };

  const FAR = C('#6f7f5e').multiplyScalar(tint);                       // the colour of land too far away to tell fields apart
  const map = canvasTex(res, res, (c) => {
    const rnd = rng(seed), px = (x) => (x / W + .5) * res, pz = (z) => (z / D + .5) * res, k = res / W;
    c.fillStyle = '#75864f'; c.fillRect(0, 0, res, res);
    // fields: a patchwork of strips in the greens of crops and meadows, the yellows of grain and the browns of ploughed soil
    const CROPS = ['#7d9a4c', '#6c8b45', '#90a556', '#a9ae62', '#c2b470', '#8a7a52', '#5f7f43', '#9fa85a', '#b89f66', '#6f8f4e', '#84944c'];
    const cell = res / (W / 1.35);
    for (let gz = -1; gz * cell < res; gz++) for (let gx = -1; gx * cell < res; gx++) {
      const x0 = (gx + rnd() * .3) * cell, z0 = (gz + rnd() * .3) * cell, a = (hash2(Math.floor(gx / 3), Math.floor(gz / 3), seed) - .5) * 1.2, strips = 2 + Math.floor(rnd() * 4), across = rnd() < .5;
      c.save(); c.translate(x0 + cell / 2, z0 + cell / 2); c.rotate(a);
      for (let s = 0; s < strips; s++) {
        c.fillStyle = CROPS[Math.floor(rnd() * CROPS.length)]; c.globalAlpha = .55 + .4 * rnd();
        const w = cell * 1.25 / strips;
        if (across) c.fillRect(-cell * .62 + s * w, -cell * .62, w - .7, cell * 1.24); else c.fillRect(-cell * .62, -cell * .62 + s * w, cell * 1.24, w - .7);
      }
      c.restore();
    }
    c.globalAlpha = 1;
    // ploughed, dark fields that the Sun heats most
    for (const [x, z, r] of dark) {
      for (let i = 0; i < 26; i++) {
        const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, w = (.25 + rnd() * .5) * r * k, h = (.12 + rnd() * .3) * r * k;
        c.save(); c.translate(px(x + Math.cos(a) * d), pz(z + Math.sin(a) * d)); c.rotate(.3 + (rnd() - .5) * .3);
        c.fillStyle = ['#5d4a36', '#6a553c', '#544334', '#73603f'][i % 4]; c.globalAlpha = .9; c.fillRect(-w / 2, -h / 2, w, h); c.restore();
      }
    }
    c.globalAlpha = 1;
    // woods: irregular dark patches, denser where the ground is rough
    for (let i = 0; i < 520; i++) {
      const x = (rnd() - .5) * W, z = (rnd() - .5) * D, wood = fbm2(x / 5, z / 5, seed + 31, 3);
      if (wood < .5) continue;
      const r = (.25 + rnd() * .9) * k * (wood - .3) * 2.2;
      c.fillStyle = ['#3f5a35', '#37522f', '#466238', '#31492b'][i % 4]; c.globalAlpha = .85;
      c.beginPath();
      for (let q = 0; q < 9; q++) { const a = q / 9 * 6.283, rr = r * (.6 + .6 * rnd()); c.lineTo(px(x) + Math.cos(a) * rr * 1.3, pz(z) + Math.sin(a) * rr); }
      c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
    // a river and a few roads
    c.lineCap = 'round'; c.lineJoin = 'round';
    const wander = (z0, amp, sd, colour, width) => {
      c.strokeStyle = colour; c.lineWidth = width; c.beginPath();
      for (let i = 0; i <= 160; i++) { const x = (i / 160 - .5) * W, z = z0 + (fbm2(x / 6, 1.7, sd, 4) - .5) * amp; if (i) c.lineTo(px(x), pz(z)); else c.moveTo(px(x), pz(z)); }
      c.stroke();
    };
    wander(D * .06, 9, seed + 41, '#3f5d78', Math.max(2.2, k * .07)); wander(-D * .22, 5, seed + 43, '#c9c2ad', Math.max(1, k * .018)); wander(D * .27, 7, seed + 47, '#c9c2ad', Math.max(1, k * .018));
    // towns: pale roofs and grey streets
    for (const [x, z, r] of towns) {
      for (let i = 0; i < 420; i++) {
        const a = rnd() * 6.283, d = Math.pow(rnd(), .7) * r, s = (.02 + rnd() * .035) * k;
        c.fillStyle = ['#d8d2c4', '#b9b4aa', '#c98f6f', '#a39f98', '#e5e0d2', '#8f8a86'][i % 6]; c.globalAlpha = .9;
        c.fillRect(px(x + Math.cos(a) * d) - s / 2, pz(z + Math.sin(a) * d * .8) - s / 2, s * (1 + rnd()), s * (1 + rnd()));
      }
    }
    c.globalAlpha = 1;
    // height and steepness: forest on the slopes, then alpine meadow, rock and snow; the borders fade into the far colour
    const im = c.getImageData(0, 0, res, res), d = im.data, forest = C('#34492e'), meadow = C('#7a8452'), rock = C('#6f6a63'), white = C('#eef2f6'), far = FAR.clone().convertLinearToSRGB();
    const cols = [forest, meadow, rock, white].map((q) => [q.clone().convertLinearToSRGB().r * 255, q.clone().convertLinearToSRGB().g * 255, q.clone().convertLinearToSRGB().b * 255]);
    const blend = (o, col, a) => { d[o] += (col[0] - d[o]) * a; d[o + 1] += (col[1] - d[o + 1]) * a; d[o + 2] += (col[2] - d[o + 2]) * a; };
    const farC = [far.r * 255, far.g * 255, far.b * 255];
    const M = 256, blotch = new Float32Array(M * M);                    // large blotches of lighter and darker ground
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) blotch[j * M + i] = fbm2(i / M * W * 1.3, j / M * D * 1.3, seed + 60, 3) - .5;
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const x = ((i + .5) / res - .5) * W, z = ((j + .5) / res - .5) * D, o = (j * res + i) * 4, y = heightAt(x, z);
      const grain = hash2(i, j, 7) - .5, mottle = blotch[Math.min(M - 1, j * M / res | 0) * M + Math.min(M - 1, i * M / res | 0)];
      if (y > .16) {
        const steep = steepAt(x, z), up = y + mottle * .35;
        blend(o, cols[0], smooth(.16, .5, up) * .92);
        blend(o, cols[1], smooth(trees - .2, trees + .15, up) * .9);
        blend(o, cols[2], Math.max(smooth(trees + .2, trees + .55, up), smooth(.2, .42, steep) * smooth(.5, 1, up)) * .92);
        blend(o, cols[3], smooth(snow - .12, snow + .22, up - steep * .9) * .97);
      }
      const light = 1 + mottle * .22 + grain * .06;
      const fade = 1 - smooth(0, 1, Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z)) / 6);
      for (let q = 0; q < 3; q++) d[o + q] = clamp(lerp(d[o + q] * light * tint, farC[q], fade), 0, 255);
    }
    c.putImageData(im, 0, 0);
  });
  map.anisotropy = 16;
  const land = mesh(geo, L.mat('soil', { color: '#ffffff', map, rough: .96, rep: Math.round(W / 1.5), bump: .5 }), { parent: g, cast: true, receive: true });
  land.name = 'land';
  if (grain > 0) {
    // the fine detail multiplies what is already drawn; far away it averages out to an even tone
    const fine = cached(`l3-land-grain${grain}`, () => {
      const N = 1024, t = canvasTex(N, N, (c) => {
        const rnd = rng(77), im = c.createImageData(N, N), d = im.data, v = new Float32Array(N * N).fill(1);
        const wrap = (i) => ((i % N) + N) % N, dab = (x, y, r, a) => { for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) { const q = Math.hypot(i, j) / r; if (q < 1) v[wrap(Math.round(y) + j) * N + wrap(Math.round(x) + i)] *= 1 - a * (1 - q * q); } };
        // plots with rows of crops in their own direction
        const G = 6, cell = N / G;
        for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
          const a = rnd() * Math.PI, ca = Math.cos(a), sa = Math.sin(a), period = 5 + rnd() * 9, depth = .05 + rnd() * .16, tone = 1 - rnd() * .16;
          for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) { const x = gx * cell + i, y = gy * cell + j; v[(y | 0) * N + (x | 0)] = tone * (1 - depth * (.5 + .5 * Math.sin((x * ca + y * sa) * 6.283 / period))); }
        }
        // hedges and tracks between the plots, copses and single trees
        for (let k = 0; k <= G; k++) for (let s = 0; s < N; s += 2) { if (hash2(k, s >> 6, 5) > .45) dab(k * cell + Math.sin(s / 40) * 2, s, 2.2, .3); if (hash2(k + 9, s >> 6, 6) > .45) dab(s, k * cell + Math.sin(s / 33) * 2, 2.2, .3); }
        for (let i = 0; i < 520; i++) { const x = rnd() * N, y = rnd() * N, n = rnd() < .12 ? 14 : 1; for (let q = 0; q < n; q++) dab(x + (rnd() - .5) * 30 * (n > 1), y + (rnd() - .5) * 30 * (n > 1), 1.6 + rnd() * 2.6, .42); }
        for (let o = 0; o < N * N; o++) { const g8 = clamp(lerp(1, v[o] * (.94 + .12 * hash2(o % N, (o / N) | 0, 3)), grain)) * 255; d[o * 4] = d[o * 4 + 1] = d[o * 4 + 2] = g8; d[o * 4 + 3] = 255; }
        c.putImageData(im, 0, 0);
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      return t;
    });
    const tiled = fine.clone(); tiled.repeat.set(W / grainSize, D / grainSize); tiled.needsUpdate = true;
    const over = L.mat('glow', { color: '#ffffff', power: 1, map: tiled });        // its own material: the map is this landscape's alone
    Object.assign(over, { blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const fineMesh = mesh(geo, over, { parent: g, cast: false, receive: false });
    fineMesh.name = 'land-grain'; fineMesh.renderOrder = -1;
  }
  // beyond the detailed land the plain runs on, too far away to show more than its colour
  // a square frame: inner edge on the border of the detailed land, outer edge far away
  const R = Math.max(W, D) / 2 + skirt;
  const frame = new Float32Array([-W / 2, 0, -D / 2, W / 2, 0, -D / 2, W / 2, 0, D / 2, -W / 2, 0, D / 2, -R, 0, -R, R, 0, -R, R, 0, R, -R, 0, R]);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(frame, 3));
  fg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(16), 2));
  fg.setIndex([0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 6, 5, 2, 3, 6, 3, 7, 6, 3, 0, 7, 0, 4, 7]); fg.computeVertexNormals();
  mesh(fg, L.mat('soil', { color: FAR, rough: 1, rep: 1, bump: 0 }), { parent: g, cast: false, receive: true });
  g.height = heightAt; g.land = land;
  return g;
}

/* ------------------------------------------------------------------ the height scale */
/**
 * A short text as a sprite that always faces the camera: numerals of a scale and the like. Write the text with L.t
 * and L.num and wait for fontReady('l3', 600) first: it is drawn in the language's font. `size` = height of the
 * text in the units of the parent; `align` -1 = the text ends at the sprite's position, 0 = centred, 1 = starts there.
 */
export function textSprite(L, text, { size = .26, align = 1, color = '#dfe8ff', opacity = .92, weight = 600 } = {}) {
  const S = 64, pad = 10, probe = document.createElement('canvas').getContext('2d'), font = `${weight} ${S}px ${fontFamily('l3')}`;
  probe.font = font;
  const w = Math.ceil(probe.measureText(text).width) + pad * 2, h = S + pad * 2;
  const tex = canvasTex(w, h, (c) => {
    c.font = font; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.shadowColor = 'rgba(0, 0, 0, .8)'; c.shadowBlur = 8; c.fillStyle = '#ffffff'; c.fillText(text, pad, h / 2 + 2);
    c.shadowBlur = 0; c.fillText(text, pad, h / 2 + 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: C(color), transparent: true, opacity, depthWrite: false, depthTest: false }));
  s.scale.set(size * w / h, size, 1); s.center.set(align < 0 ? 1 : align > 0 ? 0 : .5, .5); s.renderOrder = 6;
  return s;
}

/**
 * A vertical scale of heights: a thin luminous line from the ground to `top` with a tick at every `step` and numerals
 * beside the ticks listed in `marks` ([[height, text]]; write the texts with L.t and L.num, and wait for
 * fontReady('l3', 600) first: they are drawn in the language's font). Stands on y = 0 at the origin of the group.
 * opts: tick (length of a tick), size (height of a numeral in units), side (−1 = numerals to the left).
 * .mark(y) -> an anchor at a height.
 */
export function heightScale(L, { top = 5, step = .5, major = 1, marks = [], tick = .16, size = .26, side = -1, color = '#dfe8ff', opacity = .8 } = {}) {
  const g = group(); g.name = 'height-scale';
  g.add(line(L, [[0, 0, 0], [0, top, 0]], { color, width: 1.4, opacity }));
  for (let y = 0; y <= top + 1e-6; y += step) {
    const big = Math.abs(y / major - Math.round(y / major)) < 1e-6;
    g.add(line(L, [[0, y, 0], [side * tick * (big ? 1 : .55), y, 0]], { color, width: big ? 1.4 : 1, opacity: opacity * (big ? 1 : .7) }));
  }
  for (const [y, text] of marks) { const s = textSprite(L, text, { size, align: side, color }); s.position.set(side * (tick + size * .25), y, 0); g.add(s); }
  g.mark = (y) => anchor(g, [0, y, 0]);
  return g;
}

/* ------------------------------------------------------------------ flow arrows */
/**
 * A luminous arrow along a path of points: a thin line with a small cone at its end. Unlike the arrow of lines.js its
 * head is drawn after the clouds, so the arrow stays whole inside one. opts: color, width, head (length of the cone),
 * opacity, dash, fade. .setPoints(points) reshapes it; .flow = speed at which the dashes run (units per second).
 */
export function flowArrow(L, points, { color = '#ffffff', width = 2, head = .22, opacity = 1, dash = null, fade = null, flow = 0 } = {}) {
  const g = group(); g.name = 'flow-arrow';
  const shaft = line(L, points, { color, width, opacity, dash, fade });
  const cone = new THREE.Mesh(cached(`l3-flow-head${head}`, () => new THREE.ConeGeometry(head * .34, head, 18).translate(0, -head / 2, 0)), L.mat('glow', { color, power: 1, opacity: Math.min(opacity, .98) }));
  cone.renderOrder = 6; cone.castShadow = cone.receiveShadow = false;
  g.add(shaft, cone); g.shaft = shaft; g.flow = flow;
  const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3();
  const vec = (p, out) => (p.isVector3 ? out.copy(p) : out.set(p[0], p[1], p[2]));
  g.setPoints = (pts) => {
    const n = pts.length; vec(pts[n - 1], b); vec(pts[n - 2], a); a.subVectors(b, a).normalize();
    const list = pts.map((p) => vec(p, new THREE.Vector3())); list[n - 1].addScaledVector(a, -head * .7);
    shaft.setPoints(list); cone.position.copy(b); cone.quaternion.setFromUnitVectors(up, a);
    return g;
  };
  if (dash) L.anim(g, (t) => { shaft.uniforms.uDashShift.value = -t * g.flow * L.motion; });
  return g.setPoints(points);
}

/** Points of a smooth curve through the given points (Catmull-Rom), for flowArrow and line. */
export function curve(points, n = 48) {
  return new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2])))).getPoints(n);
}

/* ------------------------------------------------------------------ a meadow at arm's length */
/**
 * A patch of meadow for a foreground measured in metres: level ground that runs to the horizon and tufts of grass
 * within `radius` of the origin (denser towards it). opts: count (tufts), tall (height of the longest blades),
 * color, ground (colour of the soil between them), reach (half-size of the ground).
 */
export function meadow(L, { radius = 9, count = 9000, tall = .32, color = '#41562b', ground = '#3a4a2a', reach = 5000, seed = 6 } = {}) {
  const g = group(); g.name = 'meadow';
  const plane = mesh(cached('l3-meadow-ground' + reach, () => new THREE.PlaneGeometry(reach * 2, reach * 2).rotateX(-Math.PI / 2)), L.mat('soil', { color: ground, rough: 1, rep: 1, bump: 0 }), { parent: g, cast: false });
  plane.name = 'ground';
  const rnd = rng(seed), blades = [];
  for (let b = 0; b < 6; b++) {
    const a = rnd() * Math.PI * 2, lean = .04 + rnd() * rnd() * .5, h = .5 + rnd() * .5, w = .016 + rnd() * .012, dx = Math.cos(a), dz = Math.sin(a), ox = (rnd() - .5) * .2, oz = (rnd() - .5) * .2;
    const px = -dz * w, pz = dx * w, at = (t) => [ox + dx * lean * t * t, h * t, oz + dz * lean * t * t], [m0, m1, m2] = [at(0), at(.5), at(1)];
    blades.push(m0[0] - px, 0, m0[2] - pz, m0[0] + px, 0, m0[2] + pz, m1[0] + px * .7, m1[1], m1[2] + pz * .7,
      m0[0] - px, 0, m0[2] - pz, m1[0] + px * .7, m1[1], m1[2] + pz * .7, m1[0] - px * .7, m1[1], m1[2] - pz * .7,
      m1[0] - px * .7, m1[1], m1[2] - pz * .7, m1[0] + px * .7, m1[1], m1[2] + pz * .7, m2[0], m2[1], m2[2]);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.BufferAttribute(new Float32Array(blades), 3));
  tuft.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(blades.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  tuft.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(blades.length / 3 * 2), 2));
  const n = L.stage.lowFx ? Math.round(count * .5) : count, grass = new THREE.InstancedMesh(tuft, L.mat('grass', { color, side: THREE.DoubleSide, rough: 1, rep: 1, bump: 0 }), n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const r = radius * Math.pow(rnd(), .62), a = rnd() * Math.PI * 2, big = rnd();
    o.position.set(Math.cos(a) * r, -.01, Math.sin(a) * r); o.rotation.set((rnd() - .5) * .3, rnd() * Math.PI * 2, (rnd() - .5) * .3);
    o.scale.setScalar(tall * (.45 + big * big * .75)); o.updateMatrix(); grass.setMatrixAt(i, o.matrix);
  }
  grass.castShadow = false; grass.receiveShadow = true; grass.frustumCulled = false; g.add(grass);
  return g;
}
