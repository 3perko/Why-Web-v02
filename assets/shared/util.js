// Look-neutral helpers shared by all levels: colour, seeded randomness, caches, canvas and noise textures.
import * as THREE from 'three';

export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const C = (c) => (c && c.isColor ? c.clone() : new THREE.Color(c));
export const hex = (c) => '#' + C(c).getHexString();
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** The angle equal to `target` (mod 2π) that is nearest to `cur`; keeps tweens of rotations short. */
export const nearAngle = (cur, target) => target + Math.round((cur - target) / TAU) * TAU;

/** Shift a colour in HSL: tone('#f80', { l: -.2, s: .1 }) */
export function tone(c, { h = 0, s = 0, l = 0 } = {}) {
  const k = C(c), o = {}; k.getHSL(o);
  return k.setHSL((o.h + h + 1) % 1, clamp(o.s + s), clamp(o.l + l));
}

/** Seeded random numbers 0…1 (mulberry32), so scenes look the same on every visit. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const cache = new Map();
/** Shared geometries and textures: cached('key', () => make()). Never transform a cached geometry; clone it first. */
export function cached(key, make) { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); }

export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Soft round glow, white to transparent. power: larger = tighter core. */
export function glowTex(power = 2) {
  return cached('glow' + power, () => canvasTex(256, 256, (g) => {
    const im = g.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const d = Math.hypot(x - 127.5, y - 127.5) / 127.5, a = Math.pow(clamp(1 - d), power), i = (y * 256 + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255;
    }
    g.putImageData(im, 0, 0);
  }));
}

/** Tileable value noise in grey (lo…hi). */
export function noiseTex(size = 256, seed = 7, { octaves = 4, lo = 0, hi = 1, base = 8, srgb = false } = {}) {
  return cached(`noise${size}-${seed}-${octaves}-${lo}-${hi}-${base}-${srgb}`, () => canvasTex(size, size, (g) => {
    const im = g.createImageData(size, size), acc = new Float32Array(size * size);
    let amp = 1, tot = 0, cells = base;
    for (let o = 0; o < octaves; o++) {
      const r = rng(seed + o * 101), grid = new Float32Array(cells * cells).map(() => r());
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x / size * cells, fy = y / size * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const at = (xx, yy) => grid[(yy % cells) * cells + (xx % cells)];
        acc[y * size + x] += amp * lerp(lerp(at(x0, y0), at(x0 + 1, y0), sx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx), sy);
      }
      tot += amp; amp *= .5; cells *= 2;
    }
    for (let i = 0; i < acc.length; i++) { const v = (lo + (hi - lo) * acc[i] / tot) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
  }, { srgb, repeat: true }));
}

/** Position on a sphere from latitude and longitude in degrees. Longitude 0 points to +X, east is towards −Z,
 *  which matches an equirectangular texture on THREE.SphereGeometry. */
export function latLon(lat, lon, r = 1, out = new THREE.Vector3()) {
  const a = lat * RAD, o = lon * RAD;
  return out.set(Math.cos(o) * Math.cos(a) * r, Math.sin(a) * r, -Math.sin(o) * Math.cos(a) * r);
}
