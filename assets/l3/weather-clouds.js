// Level 3 clouds: a cloud is a box of air in which a density field is ray-marched and lit by the Sun.
// Units: kilometres in the weather scenes (any unit works: sizes, `voxel` and `band` are in the units of the parent).
// Origin of a cloud: the middle of the box's floor; the box reaches `size[1]` upwards. The fields below put the flat
// base of a convective cloud at y = 0 of their own frame; cloud() takes `lift` to place that level above the floor.
//
// How it works. The large shape of a cloud is a signed distance field built on the CPU (a smooth union of ellipsoids,
// or a layer between two surfaces) and baked into a small 3D texture together with two optical depths: towards the Sun
// (self-shadowing) and straight up (skylight). The fragment shader marches through the box, wears the baked shape
// down with tiling Worley noise (the cauliflower of rising turrets, the smooth sheets of an anvil), and adds up
// sunlight that is scattered forwards (the silver lining), light scattered many times, skylight and light from the
// ground. Weak devices (stage.lowFx) take fewer, longer steps and skip the fine detail.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, cached } from '../shared/util.js';
import { group, anchor, ball } from '../shared/shapes.js';

/* ------------------------------------------------------------------ tiling 3D noise */
/** Inverted Worley noise on an N³ grid that repeats: 1 at the feature points, 0 far from them. */
function worley(N, cells, seed) {
  const rnd = rng(seed), pts = new Float32Array(cells * cells * cells * 3).map(() => rnd()), out = new Float32Array(N * N * N), k = cells / N;
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
    const px = (x + .5) * k, py = (y + .5) * k, pz = (z + .5) * k, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const ix = cx + dx, iy = cy + dy, iz = cz + dz;
      const i = ((((iz + cells) % cells) * cells + (iy + cells) % cells) * cells + (ix + cells) % cells) * 3;
      const ax = ix + pts[i] - px, ay = iy + pts[i + 1] - py, az = iz + pts[i + 2] - pz, d = ax * ax + ay * ay + az * az;
      if (d < best) best = d;
    }
    out[o] = 1 - Math.min(Math.sqrt(best), 1);
  }
  return out;
}
/** Smooth value noise on an N³ grid that repeats, 0…1. */
function valueNoise(N, cells, seed) {
  const rnd = rng(seed), grid = new Float32Array(cells * cells * cells).map(() => rnd()), out = new Float32Array(N * N * N), k = cells / N;
  const at = (x, y, z) => grid[((z % cells) * cells + (y % cells)) * cells + (x % cells)], ease = (t) => t * t * (3 - 2 * t);
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
    const px = x * k, py = y * k, pz = z * k, x0 = Math.floor(px), y0 = Math.floor(py), z0 = Math.floor(pz), tx = ease(px - x0), ty = ease(py - y0), tz = ease(pz - z0);
    out[o] = lerp(lerp(lerp(at(x0, y0, z0), at(x0 + 1, y0, z0), tx), lerp(at(x0, y0 + 1, z0), at(x0 + 1, y0 + 1, z0), tx), ty),
      lerp(lerp(at(x0, y0, z0 + 1), at(x0 + 1, y0, z0 + 1), tx), lerp(at(x0, y0 + 1, z0 + 1), at(x0 + 1, y0 + 1, z0 + 1), tx), ty), tz);
  }
  return out;
}
/** R: billows (Worley, three octaves), G: soft value noise (two octaves). 48³, repeating. */
const noiseVolume = () => cached('l3-cloud-noise', () => {
  const N = 48, a = worley(N, 3, 11), b = worley(N, 6, 23), c = worley(N, 12, 37), v = valueNoise(N, 4, 5), w = valueNoise(N, 8, 9), data = new Uint8Array(N * N * N * 2);
  for (let i = 0; i < a.length; i++) {
    data[i * 2] = clamp((.58 * a[i] + .28 * b[i] + .14 * c[i] - .12) / .62) * 255;
    data[i * 2 + 1] = (.65 * v[i] + .35 * w[i]) * 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
});

/* ------------------------------------------------------------------ shapes: signed distance fields */
// A field is a function (x, y, z, out) that sets out.s, the distance to the cloud's surface (positive inside), and
// out.e, how strongly the noise may wear the shape down there (1 = cauliflower, 0 = smooth sheet).
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };

/** The smooth union of ellipsoids [{ c: [x, y, z], r: [rx, ry, rz], e }]; k = how far neighbours melt together. */
function blobs(list, k) {
  const n = list.length, cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n), ix = new Float32Array(n), iy = new Float32Array(n), iz = new Float32Array(n), rm = new Float32Array(n), er = new Float32Array(n);
  list.forEach((b, i) => { cx[i] = b.c[0]; cy[i] = b.c[1]; cz[i] = b.c[2]; ix[i] = 1 / b.r[0]; iy[i] = 1 / b.r[1]; iz[i] = 1 / b.r[2]; rm[i] = Math.min(b.r[0], b.r[1], b.r[2]); er[i] = b.e ?? 1; });
  return (x, y, z, out) => {
    let s = -1e3, e = 1, best = -1e3;
    for (let i = 0; i < n; i++) {
      const ax = (x - cx[i]) * ix[i], ay = (y - cy[i]) * iy[i], az = (z - cz[i]) * iz[i], q = Math.sqrt(ax * ax + ay * ay + az * az), d = (1 - q) * rm[i];
      if (d > best) { best = d; e = er[i]; }
      s = s < -100 ? d : smax(s, d, k);
    }
    out.s = s; out.e = e;
  };
}

/**
 * A fair-weather cumulus or a towering one, with its flat base at y = 0 and its middle above the origin.
 * opts: width, depth (horizontal sizes), height (of the highest turret above the base), seed, turrets.
 */
export function cumulusField({ width = 4, depth = 3, height = 2, seed = 1, turrets = 9 } = {}) {
  const rnd = rng(seed), list = [], hw = width / 2, hd = depth / 2;
  const mains = Math.max(3, Math.round(width / Math.max(height, .8) * 2.2));
  for (let i = 0; i < mains; i++) {
    const u = mains === 1 ? 0 : i / (mains - 1) * 2 - 1, mid = 1 - u * u * .55;
    const r = Math.min(hd, height * .62) * (.7 + .3 * rnd()) * (.62 + .38 * mid), ry = height * (.42 + .16 * rnd()) * (.55 + .45 * mid);
    list.push({ c: [u * (hw - r * .9) + (rnd() - .5) * .2 * r, ry * .32, (rnd() - .5) * (hd - r) * 1.3], r: [r * 1.12, ry, r] });
  }
  // turrets: smaller domes that grow out of the upper sides of the big ones; the tallest stand near the middle
  for (let i = 0; i < turrets; i++) {
    const m = list[Math.floor(rnd() * mains)], a = rnd() * Math.PI * 2, up = .35 + .6 * rnd(), flat = Math.sqrt(1 - up * up) * .8, r = m.r[2] * (.42 + .3 * rnd());
    const c = [m.c[0] + Math.cos(a) * flat * m.r[0], m.c[1] + up * m.r[1] * 1.02, m.c[2] + Math.sin(a) * flat * m.r[2]];
    const centre = 1 - Math.min(1, Math.abs(c[0]) / hw), top = Math.min(c[1] + r, height * (.55 + .45 * centre));
    list.push({ c: [c[0], top - r, c[2]], r: [r, r * (.9 + .25 * rnd()), r] });
  }
  const union = blobs(list, Math.min(width, height) * .16);
  const field = (x, y, z, out) => {
    union(x, y, z, out);
    const base = y * 1.6;                                           // the flat base: condensation starts at one level
    if (base < out.s) { out.s = base; out.e = .16; } else out.e *= smooth(0, height * .3, y) * .8 + .2;
  };
  field.blobs = list;
  return field;
}

/**
 * A cumulonimbus: a flanking line of turrets, the main tower, the anvil that spreads under the tropopause and the
 * overshooting top above the updraft. Base at y = 0; the tower stands at x = `tower`, the anvil is blown towards +X.
 * opts: top (height of the anvil's top above the base), radius (of the tower), reach (of the anvil downwind), seed.
 */
export function cumulonimbusField({ top = 11, radius = 4.6, reach = 21, back = 8.5, tower = -4, seed = 3 } = {}) {
  const rnd = rng(seed), list = [];
  // the tower: stacked domes, a waist in the middle levels, widening into the anvil
  for (let i = 0; i < 7; i++) {
    const t = i / 6, y = top * (.1 + .7 * t), r = radius * (1 - .16 * Math.sin(t * Math.PI) + .1 * t) * (.92 + .16 * rnd());
    list.push({ c: [tower + (rnd() - .5) * radius * .18 + t * radius * .22, y, (rnd() - .5) * radius * .2], r: [r, top * .19, r * .95] });
  }
  // cauliflower on the flanks of the tower
  for (let i = 0; i < 16; i++) {
    const t = .08 + .66 * rnd(), a = rnd() * Math.PI * 2, r = radius * (.3 + .22 * rnd());
    list.push({ c: [tower + Math.cos(a) * radius * .82 + t * radius * .2, top * t, Math.sin(a) * radius * .8], r: [r, r * 1.05, r] });
  }
  // the flanking line: younger turrets that step up towards the tower on the upwind side
  for (let i = 0; i < 5; i++) {
    const t = i / 4, h = top * (.16 + .34 * t), r = radius * (.36 + .2 * t);
    list.push({ c: [tower - radius * (2.25 - 1.05 * t), h * .5, radius * (.5 - .8 * t) + (rnd() - .5) * 1.2], r: [r, h * .62, r] });
    list.push({ c: [tower - radius * (2.2 - 1.05 * t) + (rnd() - .5) * r, h * .98, radius * (.5 - .8 * t) + (rnd() - .5) * r], r: [r * .6, r * .62, r * .6] });
  }
  // the anvil: a wide sheet under the tropopause, longer downwind than upwind, and the dome that overshoots it
  const thick = top * .095, mid = top - thick * 1.05;
  list.push({ c: [tower + (reach - back) / 2, mid, 0], r: [(reach + back) / 2, thick * 1.05, radius * 2.35], e: .3 });
  list.push({ c: [tower + reach * .42, mid - thick * .25, radius * .25], r: [reach * .5, thick * .95, radius * 1.75], e: .3 });
  list.push({ c: [tower + radius * .3, mid - thick * .9, 0], r: [radius * 1.75, thick * 1.7, radius * 1.6], e: .55 });
  list.push({ c: [tower + radius * .18, top + thick * .1, 0], r: [radius * .52, thick * 1.15, radius * .5], e: .7 });
  const union = blobs(list, radius * .34);
  const field = (x, y, z, out) => {
    union(x, y, z, out);
    const lid = (top + thick * 1.2 - y) * 1.4;                      // nothing but the overshooting top passes the tropopause
    if (lid < out.s) out.s = lid;
    const base = y * 1.5;
    if (base < out.s) { out.s = base; out.e = .14; }
  };
  field.blobs = list;
  return field;
}

/**
 * A layer between two surfaces: lower(x, z) and upper(x, z) give its heights. For the sheet of cloud that lies on a
 * front, a cap cloud over a ridge, a deck of stratus. opts: e (how ragged), lumps (bumps on the top, in units), seed,
 * domes: { count, r: [smallest, largest], x: [from, to], z: [from, to] } = cumulus turrets that grow out of its top.
 */
export function layerField({ lower, upper, e = .4, lumps = 0, seed = 2, scale = 1, domes = null } = {}) {
  const rnd = rng(seed), ph = [rnd() * 9, rnd() * 9, rnd() * 9, rnd() * 9];
  const layer = (x, y, z, out) => {
    const bump = lumps ? lumps * (Math.sin(x * 1.9 / scale + ph[0]) * Math.sin(z * 1.4 / scale + ph[1]) * .6 + Math.sin(x * .7 / scale + z * .9 / scale + ph[2]) * .4) : 0;
    const lo = lower(x, z), hi = upper(x, z) + bump, a = y - lo, b = hi - y;
    out.s = hi <= lo ? -1 : Math.min(a * 1.3, b);
    out.e = a * 1.3 < b ? e * .45 : e;
  };
  if (!domes) return layer;
  const list = [];
  for (let i = 0; i < domes.count; i++) {
    const x = lerp(domes.x[0], domes.x[1], rnd()), z = lerp(domes.z[0], domes.z[1], rnd()), r = lerp(domes.r[0], domes.r[1], rnd() * rnd()), lo = lower(x, z), hi = upper(x, z);
    if (hi - lo > r * .4) list.push({ c: [x, hi - r * .35, z], r: [r * 1.1, r * (.85 + .4 * rnd()), r] });
  }
  if (!list.length) return layer;
  const union = blobs(list, (domes.r[0] + domes.r[1]) * .2), dome = { s: 0, e: 1 };
  const field = (x, y, z, out) => {
    layer(x, y, z, out); union(x, y, z, dome);
    const lo = lower(x, z), below = (y - lo) * 1.3;                 // the turrets do not hang below the layer
    const d = Math.min(dome.s, below);
    if (d > out.s) { out.s = smax(out.s, d, .2); out.e = 1; } else out.s = smax(out.s, d, .2);
  };
  field.blobs = list;
  return field;
}

/* ------------------------------------------------------------------ baking a field into a volume */
const TAU_MAX = 6;                                                 // optical depths are stored up to this many units of solid cloud

function bake(field, size, voxel, band, sunLocal) {
  const [W, H, D] = size, nx = Math.max(8, Math.round(W / voxel)), ny = Math.max(8, Math.round(H / voxel)), nz = Math.max(8, Math.round(D / voxel));
  const vx = W / nx, vy = H / ny, vz = D / nz, n = nx * ny * nz, data = new Uint8Array(n * 4), rho = new Float32Array(n), out = { s: 0, e: 1 };
  const edge = voxel * 1.5;
  for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
    const x = (i + .5) * vx - W / 2, y = (j + .5) * vy, z = (k + .5) * vz - D / 2;
    field(x, y, z, out);
    // the cloud never touches the walls of its box (the floor excepted: fog and rain may reach it)
    const wall = Math.min(W / 2 - Math.abs(x), H - y, D / 2 - Math.abs(z)) - edge;
    const s = Math.min(out.s, wall);
    data[o * 4] = clamp(.5 + .5 * s / band) * 255; data[o * 4 + 2] = clamp(out.e) * 255;
    rho[o] = clamp(s / band * 1.6 + .15);
  }
  const light = lightVolume(rho, nx, ny, nz, vx, vy, vz, sunLocal), up = lightVolume(rho, nx, ny, nz, vx, vy, vz, [0, 1, 0]);
  for (let o = 0; o < n; o++) { data[o * 4 + 1] = clamp(light[o] / TAU_MAX) * 255; data[o * 4 + 3] = clamp(up[o] / TAU_MAX) * 255; }
  return { data, nx, ny, nz };
}

/**
 * Optical depth from every voxel to the edge of the box in direction `dir`, by one sweep from the lit side: each
 * slice takes the depth of the slice before it, read where the ray came from, and adds its own stretch of cloud.
 */
function lightVolume(rho, nx, ny, nz, vx, vy, vz, dir) {
  const n = [nx, ny, nz], v = [vx, vy, vz], len = Math.hypot(dir[0], dir[1], dir[2]) || 1, d = [dir[0] / len, dir[1] / len, dir[2] / len];
  const g = [d[0] / v[0], d[1] / v[1], d[2] / v[2]];                // the direction in voxels
  const a = Math.abs(g[0]) >= Math.abs(g[1]) && Math.abs(g[0]) >= Math.abs(g[2]) ? 0 : Math.abs(g[1]) >= Math.abs(g[2]) ? 1 : 2, b = (a + 1) % 3, c = (a + 2) % 3;
  const sign = g[a] > 0 ? 1 : -1, ob = g[b] / Math.abs(g[a]), oc = g[c] / Math.abs(g[a]), step = v[a] / Math.abs(d[a]);
  const stride = [1, nx, nx * ny], tau = new Float32Array(rho.length);
  const sa = stride[a], sb = stride[b], sc = stride[c], na = n[a], nb = n[b], nc = n[c];
  for (let t = 1; t < na; t++) {
    const ia = sign > 0 ? na - 1 - t : t, from = ia + sign;
    for (let ic = 0; ic < nc; ic++) for (let ib = 0; ib < nb; ib++) {
      const fb = ib + ob, fc = ic + oc, b0 = Math.floor(fb), c0 = Math.floor(fc), tb = fb - b0, tc = fc - c0;
      let acc = 0, den = 0;
      for (let q = 0; q < 4; q++) {
        const bb = b0 + (q & 1), cc = c0 + (q >> 1);
        if (bb < 0 || bb >= nb || cc < 0 || cc >= nc) continue;      // outside the box the air is clear
        const w = (q & 1 ? tb : 1 - tb) * (q >> 1 ? tc : 1 - tc), o = from * sa + bb * sb + cc * sc;
        acc += w * tau[o]; den += w * rho[o];
      }
      const o = ia * sa + ib * sb + ic * sc;
      tau[o] = acc + (rho[o] + den) * .5 * step;
    }
  }
  return tau;
}

/* ------------------------------------------------------------------ the shader */
const VERT = /* glsl */`
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */`
precision highp sampler3D;
uniform sampler3D uShape, uNoise;
uniform mat4 uInv;
uniform vec3 uSize, uSun, uSunCol, uSkyCol, uGndCol, uHazeCol, uDrift, uFlashAt, uFlashCol, uRainCol;
uniform float uSigma, uErode, uFreq, uSoft, uAmount, uClip, uHaze, uTauMax, uDetail, uFlash, uRain, uRainTop, uRainRef, uTime, uSilver, uShade, uBand, uFine, uWarp, uUnit;
uniform int uSteps;
varying vec3 vWorld;

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * mu, 1.5); }

// density at the box coordinates q (0…1); shp receives the baked sample, d the distance to the baked surface in bands
float density(vec3 q, out vec4 shp, out float d) {
  vec3 w = (q - vec3(0.5, 0.0, 0.5)) * uSize;
  // slow sideways undulation, so that the baked domes do not show as domes (the base stays level)
  vec2 slow = texture(uNoise, w * uFreq * 0.29 + 0.37).rg;
  vec3 qq = q + vec3(slow.g - 0.5, 0.0, slow.r - 0.42) * 2.0 * uWarp / uSize;
  shp = texture(uShape, qq);
  d = shp.r * 2.0 - 1.0 - (1.0 - uAmount) * 2.2;                  // −1…1 across the band around the surface
  if (d < -0.9) return 0.0;
  vec2 n = texture(uNoise, w * uFreq + uDrift).rg;
  float wear = shp.b * uErode;
  float e = d - (1.0 - n.r) * wear * 1.3 - (0.5 - n.g) * wear * 0.45;
  if (uDetail > 0.5 && e > -0.45 && e < 0.6) e -= (1.0 - texture(uNoise, w * uFreq * 3.3 - uDrift * 2.0).r) * wear * 0.42;
  float soft = uSoft * mix(2.6, 1.0, shp.b);                       // smooth sheets have softer edges than turrets
  float rho = smoothstep(0.0, soft, e);
  // air that has not yet risen to its condensation level holds no cloud: a level floor, a little ragged
  float y = q.y * uSize.y;
  return rho * smoothstep(uClip, uClip + 0.02 * uSize.y * (0.4 + n.g), y);
}

void main() {
  vec3 rd = normalize(vWorld - cameraPosition);
  // the march runs in the cloud's own units (uUnit of the world's units each); box space is −0.5…0.5, 0…1, −0.5…0.5
  vec3 ro = (uInv * vec4(cameraPosition, 1.0)).xyz, dl = (uInv * vec4(rd * uUnit, 0.0)).xyz;
  vec3 inv = 1.0 / (dl + vec3(equal(dl, vec3(0.0))) * 1e-6);
  vec3 lo = vec3(-0.5, 0.0, -0.5), hi = vec3(0.5, 1.0, 0.5);
  vec3 t0 = (lo - ro) * inv, t1 = (hi - ro) * inv, tn = min(t0, t1), tf = max(t0, t1);
  float tmin = max(max(max(tn.x, tn.y), tn.z), 0.0), tmax = min(min(tf.x, tf.y), tf.z);
  if (tmax <= tmin) discard;

  float t = tmin + uFine * ign(gl_FragCoord.xy), first = -1.0;
  float mu = dot(rd, uSun);
  float fwd = mix(hg(mu, 0.62), hg(mu, -0.22), 0.4) * uSilver + (1.0 - uSilver);
  vec3 col = vec3(0.0);
  float T = 1.0, d, d2;
  vec4 shp, shp2;
  vec3 sunStep = (uInv * vec4(uSun * uUnit, 0.0)).xyz;             // one unit towards the Sun, in box space
  for (int i = 0; i < uSteps; i++) {
    if (t >= tmax) break;
    vec3 q = ro + dl * t - lo;
    float rho = density(q, shp, d);
    // far from the cloud the steps are as long as the distance to it allows; inside they are fine
    float dt = min(clamp((-d * uBand - uWarp) * 0.75, uFine, uBand * 0.75), tmax - t + 1e-4);
    float sigma = rho * uSigma;
    vec3 S = vec3(0.0);
    if (rho > 0.002) {
      float tau = shp.g * uTauMax;
      // fine detail shadows itself: a second look at the density a little way towards the Sun
      if (uDetail > 0.5) tau += density(q + sunStep * (0.5 / uSigma + 0.25 * uBand), shp2, d2) * uBand * 1.6;
      tau *= uShade;
      // direct sunlight scattered forwards, then light that has been scattered twice and many times
      vec3 sun = uSunCol * (fwd * exp(-tau * 1.3) + 0.52 * exp(-tau * 0.45) + 0.20 * exp(-tau * 0.11));
      sun *= 1.0 - 0.5 * exp(-tau * 7.0) * (1.0 - rho) * (1.0 - max(mu, 0.0));      // thin edges scatter little back towards the Sun
      float up = shp.a * uTauMax * uShade;
      vec3 amb = uSkyCol * (0.13 + 0.87 * exp(-up * 0.5)) + uGndCol * exp(-max(q.y * uSize.y - uClip, 0.0) * 0.4 * uShade);
      S = (sun + amb) * sigma;
      if (uFlash > 0.0) { vec3 f = (q - uFlashAt) * uSize; S += uFlashCol * uFlash * sigma / (1.0 + dot(f, f) * 0.9); }
      if (first < 0.0) first = t;
    }
    if (uRain > 0.0 && q.y < uRainTop) {
      // rain below the base: streaks under the core of the cloud, thinning towards the ground and the sides
      float foot = smoothstep(0.35, 0.95, texture(uShape, vec3(q.x, uRainRef, q.z)).r);
      if (foot > 0.0) {
        vec3 w = (q - vec3(0.5, 0.0, 0.5)) * uSize;
        // curtains that hang across the wind and lean a little with it; their texture slides down
        vec2 veil = texture(uNoise, vec3((w.x - w.y * 0.35) * uFreq * 1.6, w.y * uFreq * 0.05 + uTime * 0.03, 0.37 + w.z * uFreq * 0.12)).rg;
        float streak = veil.g * 0.75 + veil.r * 0.35;
        float rr = uRain * foot * foot * (0.03 + 6.0 * streak * streak * streak * streak) * mix(0.4, 1.0, smoothstep(0.0, uRainTop, q.y));
        S += uRainCol * rr; sigma += rr;
        if (first < 0.0) first = t;
      }
    }
    if (sigma > 0.0005) {
      float a = exp(-sigma * dt);
      col += T * S / sigma * (1.0 - a);
      T *= a;
      if (T < 0.015) { T = 0.0; break; }
    }
    t += dt;
  }
  float alpha = 1.0 - T;
  if (alpha < 0.003) discard;
  // the air between the eye and the cloud
  float haze = 1.0 - exp(-max(first, tmin) * uUnit * uHaze);
  col = mix(col, uHazeCol * alpha, haze);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const boxGeo = () => cached('l3-cloud-box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0));

/**
 * cloud(L, opts) -> Group
 *   opts.field     the shape: cumulusField(), cumulonimbusField(), layerField() or a function of your own
 *   opts.size      [width, height, depth] of the box of air
 *   opts.lift      height of the field's y = 0 above the floor of the box (room for rain below the base)
 *   opts.voxel     edge of one cell of the baked volume;  opts.band   distance over which the surface is soft
 *   opts.sun       world direction to the Sun (self-shadowing is baked for it; .setSun(dir) bakes it again)
 *   opts.sigma     extinction per unit length in solid cloud;  opts.erode, opts.freq, opts.soft   the wear by noise
 *   opts.steps     samples along a ray (fewer on weak devices)
 *   opts.rainFrom  the rain falls below what the cloud is at this fraction of its depth (higher = only under its tallest part)
 * Live properties: .amount (1 = the whole cloud, 0 = dissolved), .clip (no cloud below this height above the floor),
 * .rain (0…1, a shaft below the base), .flash (0…1, a glow of lightning inside at .flashAt, box coordinates 0…1),
 * .tint { sun, sky, ground } multipliers of the light taken from the environment, .wind (drift of the detail),
 * .haze (how much of the environment's fog lies before the cloud). The group may be scaled: the grain of the cloud
 * keeps its size. opts.from = another cloud: share its baked volume (same shape, own place and state).
 * Anchors: .top, .base (middle of the base), .at(x, y, z) -> a point of the field's frame.
 */
export function cloud(L, { field, size = [6, 4, 5], lift = 0, voxel = .1, band = .5, sun = null, sigma = 9, erode = .55, freq = .5, soft = .5, steps = 110, fine = null, warp = null, silver = 1, shade = 1, shadow = true, rainFrom = .36, from = null, name = 'cloud' } = {}) {
  if (from) { field = from.field; size = from.size; lift = from.lift; }
  const g = group(); g.name = name;
  const sunDir = (sun || L.sunDir).clone().normalize();
  const shifted = (x, y, z, out) => field(x, y - lift, z, out);
  const make = () => {
    g.updateWorldMatrix(true, false);
    const local = sunDir.clone().applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()).invert());
    return bake(shifted, size, voxel, band, [local.x, local.y, local.z]);
  };
  let tex = from ? from.volume : null;
  if (!tex) {
    const vol = make();
    tex = new THREE.Data3DTexture(vol.data, vol.nx, vol.ny, vol.nz);
    tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.needsUpdate = true;
  }

  const col = () => ({ value: new THREE.Color() }), v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
  const U = {
    uShape: { value: tex }, uNoise: { value: noiseVolume() }, uInv: { value: new THREE.Matrix4() }, uSize: v3(size[0], size[1], size[2]), uSun: { value: sunDir },
    uSunCol: col(), uSkyCol: col(), uGndCol: col(), uHazeCol: col(), uRainCol: col(), uFlashCol: { value: new THREE.Color(.75, .82, 1.25) }, uDrift: v3(), uFlashAt: v3(.5, .5, .5),
    uSigma: { value: sigma }, uErode: { value: erode }, uFreq: { value: freq }, uSoft: { value: soft }, uAmount: { value: 1 }, uClip: { value: -1 }, uHaze: { value: 0 },
    uTauMax: { value: TAU_MAX * 1 }, uDetail: { value: 1 }, uFlash: { value: 0 }, uRain: { value: 0 }, uRainTop: { value: lift / size[1] }, uRainRef: { value: (lift + (size[1] - lift) * rainFrom) / size[1] },
    uTime: { value: 0 }, uSilver: { value: silver }, uShade: { value: shade }, uSteps: { value: steps }, uBand: { value: band }, uFine: { value: fine ?? band * .14 }, uWarp: { value: warp ?? band * .5 }, uUnit: { value: 1 },
  };
  // seen from outside the box its front faces are drawn (and things in front of the box hide the cloud); from inside, its back faces
  const material = (side) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, premultipliedAlpha: true, side, depthTest: side === THREE.FrontSide });
  const outer = new THREE.Mesh(boxGeo(), material(THREE.FrontSide)), inner = new THREE.Mesh(boxGeo(), material(THREE.BackSide));
  for (const m of [outer, inner]) { m.scale.set(size[0], size[1], size[2]); m.renderOrder = 3; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; g.add(m); }

  // what throws the cloud's shadow on the land: the ellipsoids of the field, drawn into the shadow map only
  const shade0 = group(g); shade0.position.y = lift;
  if (field.blobs && shadow) {
    const unseen = cached('l3-cloud-unseen', () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    for (const b of field.blobs) { const m = new THREE.Mesh(ball(14), unseen); m.position.set(b.c[0], Math.max(b.c[1], b.r[1] * .2), b.c[2]); m.scale.set(b.r[0] * .86, b.r[1] * .86, b.r[2] * .86); m.castShadow = true; m.receiveShadow = false; shade0.add(m); }
  }

  g.amount = 1; g.clip = -1; g.rain = 0; g.flash = 0; g.wind = new THREE.Vector3(.004, 0, .002); g.tint = { sun: 1, sky: 1, ground: 1 }; g.haze = .35;
  g.flashAt = U.uFlashAt.value; g.uniforms = U; g.size = size; g.lift = lift; g.field = field; g.volume = tex;
  g.top = anchor(g, [0, size[1], 0]); g.base = anchor(g, [0, lift, 0]);
  g.at = (x, y, z) => anchor(g, [x, y + lift, z]);
  g.setSun = (dir) => { sunDir.copy(dir).normalize(); tex.image.data = make().data; tex.needsUpdate = true; return g; };

  const eye = new THREE.Vector3(), scl = new THREE.Vector3(), inv = U.uInv.value, tmp = new THREE.Color();
  L.anim(g, (t) => {
    const env = L.envState, low = L.stage.lowFx;
    U.uSteps.value = low ? Math.round(steps * .55) : steps; U.uDetail.value = low ? 0 : 1; U.uFine.value = (fine ?? band * .14) * (low ? 2 : 1);
    shade0.visible = g.amount > .5;
    U.uAmount.value = g.amount; U.uClip.value = g.clip; U.uRain.value = g.rain; U.uFlash.value = g.flash; U.uTime.value = t * L.motion;
    U.uDrift.value.copy(g.wind).multiplyScalar(t * L.motion);
    // the light of the environment: the Sun, the sky above, the ground below, and the haze of the horizon
    U.uSunCol.value.copy(env.c.sun).multiplyScalar(env.n.sunI * .2 * g.tint.sun);
    U.uSkyCol.value.copy(env.c.sky).multiplyScalar(env.n.hemiI * .36 * g.tint.sky);
    U.uGndCol.value.copy(env.c.gnd).multiplyScalar(env.n.hemiI * .14 * g.tint.ground);
    U.uHazeCol.value.copy(env.c.fog); U.uHaze.value = env.n.fogD * g.haze;
    { const c = U.uRainCol.value.copy(env.c.fog), grey = (c.r + c.g + c.b) / 3; c.lerp(tmp.setRGB(grey, grey, grey), .65).multiplyScalar(.22 * g.tint.sky); }        // a shaft of rain is darker than the sky behind it
    // which side of the box to draw
    outer.updateWorldMatrix(true, false); inv.copy(outer.matrixWorld).invert();
    // a cloud that is scaled keeps its grain: the noise is laid out in the units of the unscaled cloud
    const unit = scl.setFromMatrixColumn(outer.matrixWorld, 0).length() / size[0];
    U.uUnit.value = unit;
    U.uSize.value.set(size[0], scl.setFromMatrixColumn(outer.matrixWorld, 1).length() / unit, scl.setFromMatrixColumn(outer.matrixWorld, 2).length() / unit);
    eye.copy(L.camera.position).applyMatrix4(inv);
    const within = Math.abs(eye.x) < .5 + .02 && eye.y > -.02 && eye.y < 1.02 && Math.abs(eye.z) < .5 + .02;
    const shown = g.amount > .004;                                   // a dissolved cloud costs nothing
    outer.visible = shown && !within; inner.visible = shown && within;
  });
  inner.visible = false;
  return g;
}
