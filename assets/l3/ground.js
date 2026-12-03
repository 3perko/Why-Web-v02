// Level 3 Assets of the dusk landscape: ranges of hills that fade into the haze, the hill the observer stands on,
// a bare tree with real branching, grass and boulders.
// Units: metres. Frame: +Y up, sea level y = 0, west = −Z, north = +X; azimuths are degrees north of west.
// Nothing reaches below y = 0, because the sea of the evening dome (ground-sky.js) mirrors the whole place there.
import * as THREE from 'three';
import { RAD, TAU, clamp, lerp, smooth, rng, cached } from '../shared/util.js';
import { group, mesh, anchor } from '../shared/shapes.js';
import { SKY_GLSL } from './ground-sky.js';

/**
 * A copy of a lit material whose distance fog is replaced by aerial perspective: with distance a surface takes on
 * the light of the sky at the horizon behind it, so far ridges melt into the twilight exactly where it glows.
 * haze = distance in metres over which the air hides two thirds of a surface.
 */
export function hazed(base, sky, { haze = 5200, air = .72 } = {}) {
  const m = base.clone();
  m.fog = false;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sky.uniforms, { uHaze: { value: haze }, uAir: { value: air } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHazeAt;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvHazeAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHazeAt;\nuniform float uHaze, uAir;\n${SKY_GLSL}`)
      .replace('#include <tonemapping_fragment>', `{
        vec3 hd = vHazeAt - cameraPosition; float hl = length(hd); hd /= hl;
        vec3 air = skyAt(normalize(vec3(hd.x, 0.2, hd.z))) * uAir;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, air, (1.0 - exp(-hl / uHaze)) * 0.88);
      }\n#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => `hazed-${haze}-${air}`;
  return m;
}

/** Smooth noise around a circle: a ∈ 0…1 is the place on the circle, the result lies in 0…1. */
function ringNoise(seed, base = 6, octaves = 6, gain = .52) {
  const rnd = rng(seed), layers = [];
  for (let o = 0, cells = base; o < octaves; o++, cells *= 2) layers.push(Float32Array.from({ length: cells }, () => rnd()));
  return (a) => {
    let sum = 0, amp = 1, tot = 0;
    for (const v of layers) {
      const n = v.length, f = ((a % 1) + 1) % 1 * n, i = Math.floor(f), t = f - i, s = t * t * (3 - 2 * t);
      sum += amp * lerp(v[i % n], v[(i + 1) % n], s); tot += amp; amp *= gain;
    }
    return sum / tot;
  };
}
/** 1 between the azimuths a and b (degrees, a < b), with shoulders of width s; correct around the full circle. */
function span(az, a, b, s) {
  let best = 0;
  for (const k of [-360, 0, 360]) best = Math.max(best, smooth(a - s, a + s, az + k) * (1 - smooth(b - s, b + s, az + k)));
  return best;
}

// The ranges from far to near: distance from the observer, crest height in metres, where they stand (spans of
// azimuth). Farther ranges are taller, so each looks over the one in front; all of them step back from the
// west-south-west, where the open sea reaches the horizon and the Sun goes down.
const RANGES = [
  { dist: 5200, height: 520, run: 2.6, seed: 3, rough: .42, spans: [[-190, -21, 6], [13, 170, 6]] },
  { dist: 3400, height: 285, run: 2.8, seed: 9, rough: .4, spans: [[-150, -26, 6], [19, 140, 6]] },
  { dist: 2100, height: 158, run: 3.0, seed: 14, rough: .38, spans: [[-125, -33, 7], [27, 108, 7], [150, 215, 9]] },
  { dist: 1150, height: 80, run: 3.2, seed: 22, rough: .36, spans: [[-104, -42, 8], [38, 92, 8]] },
  { dist: 560, height: 34, run: 3.4, seed: 31, rough: .3, spans: [[-92, -56, 9], [54, 100, 9], [165, 235, 10]] },
];

/** The ranges of hills all around the observer, as one mesh per range. sky = twilight() of ground-sky.js. */
export function ranges(L, sky, { haze = 5200 } = {}) {
  const g = group(); g.name = 'ranges';
  const mat = hazed(L.mat('rock', { color: '#39402f', rep: 1, rough: .95, bump: .6 }), sky, { haze });
  const N = 1536, ROWS = 9;                                           // columns around the circle, rows up the front slope
  for (const R of RANGES) {
    const crest = ringNoise(R.seed, 9, 8, .6), ribs = ringNoise(R.seed + 50, 160, 3, .6), wander = ringNoise(R.seed + 90, 5, 3, .5);
    const pos = new Float32Array((N + 1) * (ROWS + 2) * 3), uv = new Float32Array((N + 1) * (ROWS + 2) * 2), idx = [];
    for (let i = 0; i <= N; i++) {
      const a = (i % N) / N, az = a * 360 - 180;
      let cover = 0; for (const [s0, s1, sh] of R.spans) cover = Math.max(cover, span(az, s0, s1, sh));
      const n = crest(a), peak = 1 - Math.abs(2 * n - 1);              // ridged noise: sharp summits, round saddles
      const h = R.height * cover * (1 - R.rough + R.rough * 2 * (.55 * n + .45 * peak)) * (cover > .02 ? 1 : 0);
      const d = R.dist * (1 + .1 * (wander(a) - .5)), w = h * R.run, sx = Math.sin(az * RAD), sz = -Math.cos(az * RAD);
      for (let k = 0; k <= ROWS + 1; k++) {
        const u = k <= ROWS ? k / ROWS : 1;                             // 0 = foot at the sea, 1 = crest
        const rib = 1 - .5 * (ribs(a + .0007 * k) - .35) * Math.sin(u * Math.PI) * .55;
        const y = k <= ROWS ? h * Math.pow(u, 1.3) * (u < 1 ? rib : 1) : 0;
        const r = k <= ROWS ? d - w * (1 - u) : d + w * .7;
        const o = (i * (ROWS + 2) + k) * 3;
        pos[o] = sx * r; pos[o + 1] = Math.max(y, 0); pos[o + 2] = sz * r;
        uv[(i * (ROWS + 2) + k) * 2] = a * R.dist / 40; uv[(i * (ROWS + 2) + k) * 2 + 1] = u * 6;
      }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k <= ROWS; k++) {
      const p = i * (ROWS + 2) + k, q = p + ROWS + 2;
      idx.push(p, q, p + 1, p + 1, q, q + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    mesh(geo, mat, { parent: g, cast: false, receive: false });
  }
  return g;
}

/* ------------------------------------------------------------------ the hill of the observer */
const SUMMIT = 38;                                                      // metres above the sea
function hash2(ix, iz, seed) { let h = (ix * 374761393 + iz * 668265263 + seed * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise2(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), tx = x - ix, tz = z - iz, sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  return lerp(lerp(hash2(ix, iz, seed), hash2(ix + 1, iz, seed), sx), lerp(hash2(ix, iz + 1, seed), hash2(ix + 1, iz + 1, seed), sx), sz);
}
const shore = ringNoise(77, 5, 4, .5);
/** Height of the hill above the sea at (x, z); the summit is at the origin, the shore 110–230 m away. */
export function hillHeight(x, z) {
  const r = Math.hypot(x, z), th = Math.atan2(x, -z);                   // th: azimuth north of west
  const reach = 150 + 62 * Math.cos(th - 2.2) + 36 * (shore(th / TAU + .5) - .5), s = r / reach;
  if (s >= 1) return 0;
  let h = SUMMIT * Math.pow(1 - Math.pow(s, 1.7), 1.1);
  h -= 2.4 * smooth(3, 34, -x - z * .25) * (1 - s);                      // a shoulder that drops towards the south-west
  const rough = (noise2(x / 7, z / 7, 3) - .5) * .5 + (noise2(x / 31, z / 31, 8) - .5) * 2.6 * smooth(.12, .5, s) + (noise2(x / 2.2, z / 2.2, 5) - .5) * .12;
  return Math.max(0, Math.min(h + rough * (1 - s * s), SUMMIT + .35) * smooth(1, .9, s));
}

/**
 * The hill with the observer on its summit: a rounded top that falls steeply to the sea. Grass and a few boulders
 * stand on it. .height(x, z) gives the ground level.
 */
export function hill(L, sky, { haze = 5200, seed = 4 } = {}) {
  const g = group(); g.name = 'hill';
  const RINGS = 80, SECT = 200, pos = new Float32Array((RINGS * SECT + 1) * 3), uv = new Float32Array((RINGS * SECT + 1) * 2), idx = [];
  pos[1] = hillHeight(0, 0);
  for (let i = 1; i <= RINGS; i++) for (let j = 0; j < SECT; j++) {
    const th = j / SECT * TAU, reach = 150 + 62 * Math.cos(th - 2.2) + 36 * (shore(th / TAU + .5) - .5);
    const r = reach * Math.pow(i / RINGS, 1.5), x = Math.sin(th) * r, z = -Math.cos(th) * r, o = 1 + (i - 1) * SECT + j;
    pos[o * 3] = x; pos[o * 3 + 1] = i === RINGS ? 0 : hillHeight(x, z); pos[o * 3 + 2] = z;
    uv[o * 2] = x / 9; uv[o * 2 + 1] = z / 9;
  }
  for (let j = 0; j < SECT; j++) idx.push(0, 1 + (j + 1) % SECT, 1 + j);
  for (let i = 1; i < RINGS; i++) for (let j = 0; j < SECT; j++) {
    const a = 1 + (i - 1) * SECT + j, b = 1 + (i - 1) * SECT + (j + 1) % SECT, c = a + SECT, d = b + SECT;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  mesh(geo, hazed(L.mat('soil', { color: '#3d4630', rep: 1, rough: .95 }), sky, { haze }), { parent: g, cast: false });

  // grass: tufts of blades, densest on the summit where they stand against the sky
  const rnd = rng(seed), blades = [];
  for (let b = 0; b < 7; b++) {
    const a = rnd() * TAU, lean = .03 + rnd() * rnd() * .42, h = .5 + rnd() * .6, w = .014 + rnd() * .01, dx = Math.cos(a), dz = Math.sin(a), ox = (rnd() - .5) * .16, oz = (rnd() - .5) * .16;
    const px = -dz * w, pz = dx * w, at = (t) => [ox + dx * lean * t * t, h * t, oz + dz * lean * t * t];
    const [m0, m1, m2] = [at(0), at(.5), at(1)];
    blades.push(m0[0] - px, 0, m0[2] - pz, m0[0] + px, 0, m0[2] + pz, m1[0] + px * .7, m1[1], m1[2] + pz * .7,
      m0[0] - px, 0, m0[2] - pz, m1[0] + px * .7, m1[1], m1[2] + pz * .7, m1[0] - px * .7, m1[1], m1[2] - pz * .7,
      m1[0] - px * .7, m1[1], m1[2] - pz * .7, m1[0] + px * .7, m1[1], m1[2] + pz * .7, m2[0], m2[1], m2[2]);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.BufferAttribute(new Float32Array(blades), 3));
  tuft.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(blades.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  tuft.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(blades.length / 3 * 2), 2));
  const COUNT = 14000, grass = new THREE.InstancedMesh(tuft, L.mat('grass', { color: '#3a4426', side: THREE.DoubleSide, rough: 1 }), COUNT), o = new THREE.Object3D();
  for (let i = 0; i < COUNT; i++) {
    const r = 50 * Math.pow(rnd(), .6), a = rnd() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
    o.position.set(x, hillHeight(x, z) - .03, z); o.rotation.set((rnd() - .5) * .3, rnd() * TAU, (rnd() - .5) * .3);
    const tall = rnd();
    o.scale.setScalar(.22 + tall * tall * tall * .9 + rnd() * .2); o.updateMatrix(); grass.setMatrixAt(i, o.matrix);
  }
  grass.castShadow = false; grass.receiveShadow = true; grass.frustumCulled = false; g.add(grass);

  // boulders
  const rock = L.mat('rock', { color: '#4b4a44', rough: .92 });
  for (const [x, z, s, sy] of [[-9.5, -6.5, 1.25, .6], [-11.4, -5.2, .7, .55], [6.4, -9, .55, .7], [-17, 3, .9, .5], [11, 5.5, .8, .6], [-3.2, -12.5, .45, .7]]) {
    const b = mesh(boulderGeo(), rock, { parent: g, pos: [x, hillHeight(x, z) + s * sy * .25, z], scale: [s, s * sy, s * .9], rot: [0, x * 1.7, 0] });
    b.receiveShadow = true;
  }
  g.height = hillHeight;
  return g;
}
const boulderGeo = () => cached('l3-boulder', () => {
  const geo = new THREE.IcosahedronGeometry(1, 3), p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise2(v.x * 1.3 + 5, v.y * 1.3 + v.z * 1.7, 12) * .34 + noise2(v.x * 3.1, v.z * 3.1 + v.y * 2.3, 13) * .12;
    v.multiplyScalar(.78 + n); p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
});

/* ------------------------------------------------------------------ the lone tree */
/**
 * A bare, wide-crowned tree grown by a branching rule: every limb forks into a stronger and a weaker child whose
 * cross-sections add up to the parent's (r^2.3), wanders, and reaches for the light, down to twigs a centimetre
 * thick. One merged geometry of about 4,000 segments. Stands on y = 0; .top is an anchor above the crown.
 */
export function bareTree(L, { height = 7.4, seed = 7 } = {}) {
  const g = group(); g.name = 'bare-tree';
  const geo = cached(`l3-bare-tree-${height}-${seed}`, () => growTree(height, seed));
  mesh(geo, L.mat('wood', { color: '#31271f', rough: .9, rep: 1 }), { parent: g, receive: false });
  g.top = anchor(g, [0, height + .4, 0]);
  return g;
}

function growTree(height, seed) {
  const rnd = rng(seed), pos = [], uv = [], idx = [];
  const UP = new THREE.Vector3(0, 1, 0), WIND = new THREE.Vector3(.75, 0, .3), tmp = new THREE.Vector3(), side = new THREE.Vector3();
  const k = height / 8.6, R_MIN = .011 * k, EXP = 2.3;
  const ring = (p, d, r, sides, ref, vAt) => {
    const u = tmp.copy(ref).addScaledVector(d, -ref.dot(d));
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0).addScaledVector(d, -d.x);
    u.normalize(); side.crossVectors(d, u);
    const start = pos.length / 3;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r;
      pos.push(p.x + u.x * c + side.x * s, p.y + u.y * c + side.y * s, p.z + u.z * c + side.z * s); uv.push(i / sides * 2, vAt);
    }
    return { start, sides, u: u.clone() };
  };
  const join = (a, b) => { for (let i = 0; i < a.sides; i++) { const j = (i + 1) % a.sides; idx.push(a.start + i, a.start + j, b.start + i, a.start + j, b.start + j, b.start + i); } };
  const sidesFor = (r) => (r > .09 * k ? 9 : r > .04 * k ? 6 : r > .017 * k ? 4 : 3);
  const perp = (d) => { const v = new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5); v.addScaledVector(d, -v.dot(d)); return v.lengthSq() < 1e-5 ? perp(d) : v.normalize(); };

  // one stretch of a limb from p in direction d with radius r; prev = the ring it continues from
  const grow = (p, d, r, prev, along, clear) => {
    const sides = sidesFor(r);
    let a = prev && prev.sides === sides ? prev : ring(p, d, r, sides, prev ? prev.u : new THREE.Vector3(1, 0, 0), along);
    const thin = 1 - clamp(r / (.2 * k));                                // 0 for the trunk, 1 for twigs
    const len = (.3 + 2.3 * Math.pow(r / k, .8)) * k * (.8 + rnd() * .4);
    const d2 = d.clone().addScaledVector(perp(d), (.1 + .22 * thin) * (clear > 0 ? .35 : 1)).addScaledVector(UP, .05 + .09 * thin).addScaledVector(WIND, .05 * thin).normalize();
    const p2 = p.clone().addScaledVector(d2, len), r2 = r * (clear > 0 ? .93 : .965);
    if (r2 < R_MIN) {                                                    // the tip of a twig
      const tip = pos.length / 3; pos.push(p2.x, p2.y, p2.z); uv.push(.5, along + len);
      for (let i = 0; i < a.sides; i++) idx.push(a.start + i, a.start + (i + 1) % a.sides, tip);
      return;
    }
    const b = ring(p2, d2, r2, sides, a.u, along + len); join(a, b);
    const fork = clear > 0 ? false : rnd() < (r > .12 * k ? .9 : .62);
    if (!fork) return grow(p2, d2, r2, b, along + len, clear - len);
    // the fork: the stronger child bends a little, the weaker one a lot, to opposite sides
    const share = .5 + rnd() * .32, rA = r2 * Math.pow(share, 1 / EXP), rB = r2 * Math.pow(1 - share, 1 / EXP);
    const axis = perp(d2);
    if (r > .1 * k && axis.y < 0) axis.negate();                         // big limbs spread outwards and up, not into the ground
    const bendA = (.14 + rnd() * .22) * (1.3 - share), bendB = .55 + rnd() * .45;
    const dA = d2.clone().addScaledVector(axis, -Math.tan(bendA)).normalize(), dB = d2.clone().addScaledVector(axis, Math.tan(bendB)).normalize();
    if (dB.y < -.25) dB.y *= -.4, dB.normalize();
    grow(p2, dA, rA, b.sides === sidesFor(rA) ? b : null, along + len, 0);
    grow(p2.clone().addScaledVector(dB, -rB * .3), dB, rB, null, along + len, 0);
  };
  // the trunk: a flare at the roots, then two metres of clear stem
  const base = new THREE.Vector3(0, -.25 * k, 0), dir = new THREE.Vector3(.05, 1, -.03).normalize();
  const flare = ring(base, dir, .62 * k, 9, new THREE.Vector3(1, 0, 0), 0);
  const foot = new THREE.Vector3(.01, .35 * k, 0), neck = ring(foot, dir, .36 * k, 9, flare.u, .6); join(flare, neck);
  grow(foot, dir, .33 * k, neck, .6, 1.5 * k);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
