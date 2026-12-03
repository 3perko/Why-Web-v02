// Level 3 diagram strokes: thin glowing lines of constant width in pixels, dots and arrowheads.
// Units: points are in the units of the parent; widths and dot sizes are in CSS pixels, dash lengths in parent units.
// The lines are unlit; keep colours at or below 1 so that the bloom pass leaves them crisp.
import * as THREE from 'three';
import { C, TAU, cached, canvasTex } from '../shared/util.js';

const RES = { value: new THREE.Vector2(1, 1) };          // size of the stage in CSS pixels, refreshed before every draw

const VERT = /* glsl */`
attribute vec3 aPrev, aNext;
attribute float aSide, aDist;
uniform vec2 uRes;
uniform float uWidth, uHalo;
varying float vSide, vDist;
varying vec3 vWorld;
void main() {
  mat4 m = projectionMatrix * modelViewMatrix;
  vec4 c = m * vec4(position, 1.0), p = m * vec4(aPrev, 1.0), n = m * vec4(aNext, 1.0);
  vec2 hr = uRes * 0.5;
  vec2 d = (n.xy / max(n.w, 1e-4) - p.xy / max(p.w, 1e-4)) * hr;
  float len = length(d);
  d = len > 1e-5 ? d / len : vec2(1.0, 0.0);
  float hw = uWidth * (0.5 + uHalo) + 1.0;               // half-width of the ribbon: core, halo and one pixel of feather
  c.xy += vec2(-d.y, d.x) * aSide * hw / hr * c.w;
  vSide = aSide * hw; vDist = aDist;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = c;
}`;
const FRAG = /* glsl */`
uniform vec3 uColor, uColorB, uSun, uCentre;
uniform float uWidth, uHalo, uOpacity, uSplit, uTotal, uDashShift;
uniform vec2 uDash, uFade, uTrim;
varying float vSide, vDist;
varying vec3 vWorld;
void main() {
  float d = abs(vSide), hw = uWidth * 0.5;
  float a = 1.0 - smoothstep(hw - 0.6, hw + 0.6, d);
  if (uHalo > 0.0) a = max(a, pow(clamp(1.0 - (d - hw) / (uWidth * uHalo + 1.0), 0.0, 1.0), 2.2) * 0.28);
  if (uDash.x > 0.0) {
    float u = mod(vDist + uDashShift, uDash.x + uDash.y), aa = fwidth(vDist) + 1e-5;
    a *= smoothstep(0.0, aa, u) * (1.0 - smoothstep(uDash.x - aa, uDash.x, u));
  }
  float t = vDist / uTotal;
  a *= smoothstep(0.0, uFade.x + 1e-4, t + 1e-4) * (1.0 - smoothstep(1.0 - uFade.y - 1e-4, 1.0, t - 1e-4));
  a *= step(uTrim.x, t) * step(t, uTrim.y);
  vec4 col = vec4(uColor, 1.0);
  if (uSplit > 0.5) col = mix(vec4(uColorB, uSplit - 1.0), col, smoothstep(-0.012, 0.012, dot(normalize(vWorld - uCentre), uSun)));
  gl_FragColor = vec4(col.rgb, col.a * a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const vec = (p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]));

/** Points of an arc in the XZ plane, anticlockwise seen from +Y (angle 0 at +X, growing towards −Z), in radians. */
export function arcPoints(r, a0 = 0, a1 = TAU, n = 96) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, -Math.sin(a) * r)); }
  return pts;
}

/**
 * A polyline drawn as a ribbon facing the camera, `width` CSS pixels wide.
 * opts: color, width, opacity, halo (soft glow, in line widths), dash: [length, gap], fade: [start, end] (fractions that
 * fade out), closed (a loop: do not repeat the first point), behind (drawn only where something is in front, for the
 * hidden part of a curve), split: { colorB, alphaB, sun: Vector3, centre: Vector3 } colours the part facing away from
 * `sun` (as seen from `centre`, both in world space) with colorB.
 * Returns a Mesh with .setPoints(points), .trim(from, to) (fractions of the length), .uniforms.
 */
export function line(L, points, { color = '#ffffff', width = 1.6, opacity = 1, halo = 0, dash = null, fade = null, closed = false, behind = false, split = null, order = 5 } = {}) {
  const U = {
    uRes: RES, uColor: { value: C(color) }, uColorB: { value: C(split ? split.colorB : color) }, uWidth: { value: width }, uHalo: { value: halo },
    uOpacity: { value: opacity }, uSplit: { value: split ? 1 + (split.alphaB ?? 1) : 0 }, uSun: { value: split ? split.sun : new THREE.Vector3(1, 0, 0) },
    uCentre: { value: split ? split.centre : new THREE.Vector3() }, uTotal: { value: 1 }, uDashShift: { value: 0 },
    uDash: { value: new THREE.Vector2(dash ? dash[0] : 0, dash ? dash[1] : 0) }, uFade: { value: new THREE.Vector2(fade ? fade[0] : 0, fade ? fade[1] : 0) },
    uTrim: { value: new THREE.Vector2(-1, 2) },
  };
  const material = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    depthFunc: behind ? THREE.GreaterDepth : THREE.LessEqualDepth });
  const m = new THREE.Mesh(new THREE.BufferGeometry(), material);
  m.renderOrder = order; m.castShadow = m.receiveShadow = false;
  m.onBeforeRender = () => { RES.value.set(L.stage.w, L.stage.h); };
  m.uniforms = U;
  m.setPoints = (list) => {
    const pts = list.map(vec), n = pts.length, last = n - 1;
    if (closed) pts.push(pts[0]);
    const N = pts.length, pos = new Float32Array(N * 6), prev = new Float32Array(N * 6), next = new Float32Array(N * 6), side = new Float32Array(N * 2), dist = new Float32Array(N * 2);
    let run = 0;
    for (let i = 0; i < N; i++) {
      const p = pts[i], a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(i - 1, 0)], b = closed ? pts[(i + 1) % n] : pts[Math.min(i + 1, last)];
      if (i) run += p.distanceTo(pts[i - 1]);
      for (let s = 0; s < 2; s++) {
        const k = i * 2 + s;
        pos.set([p.x, p.y, p.z], k * 3); prev.set([a.x, a.y, a.z], k * 3); next.set([b.x, b.y, b.z], k * 3);
        side[k] = s ? 1 : -1; dist[k] = run;
      }
    }
    const index = [];
    for (let i = 0; i < N - 1; i++) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = m.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPrev', new THREE.BufferAttribute(prev, 3)); g.setAttribute('aNext', new THREE.BufferAttribute(next, 3));
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); g.setAttribute('aDist', new THREE.BufferAttribute(dist, 1));
    g.setIndex(index); g.computeBoundingSphere();
    U.uTotal.value = Math.max(run, 1e-6);
    return m;
  };
  m.trim = (from, to) => { U.uTrim.value.set(from <= 0 ? -1 : from, to >= 1 ? 2 : to); return m; };
  return m.setPoints(points);
}

/** A straight segment between two points. */
export const segment = (L, a, b, opts) => line(L, [a, b], opts);

/** A full circle of radius r in the XZ plane. */
export const circle = (L, r, opts = {}) => line(L, arcPoints(r, 0, TAU, opts.n ?? 160).slice(0, -1), { ...opts, closed: true });

function dotTex() {
  return cached('l3-dot', () => canvasTex(128, 128, (g) => {
    const im = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const d = Math.hypot(x - 63.5, y - 63.5) / 63.5, core = 1 - Math.min(Math.max((d - .30) / .05, 0), 1), halo = Math.pow(Math.max(1 - d, 0), 2.4) * .45, i = (y * 128 + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.max(core, halo) * 255;
    }
    g.putImageData(im, 0, 0);
  }));
}

/** A small round marker with a soft halo, `size` CSS pixels across its core, the same on screen at any distance. */
export function dot(L, { color = '#ffffff', size = 7, opacity = 1 } = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: C(color), transparent: true, opacity, depthWrite: false, sizeAttenuation: false }));
  const fov = Math.tan(THREE.MathUtils.degToRad(L.camera.fov / 2));
  s.renderOrder = 6;
  s.onBeforeRender = () => { s.scale.setScalar(size / .62 * 2 * fov / L.stage.h); };       // the core is 0.62 of the texture's half-width
  s.scale.setScalar(size / .62 * 2 * fov / Math.max(L.stage.h, 2));
  return s;
}

/** An arrowhead: a cone with its tip at the origin of the returned group pointing along +Y; orient it with .aim(direction). */
export function arrowhead(L, { color = '#ffffff', length = .16, radius = .055 } = {}) {
  const g = new THREE.Group();
  const geo = cached(`l3-head${length}-${radius}`, () => new THREE.ConeGeometry(radius, length, 20).translate(0, -length / 2, 0));
  const cone = new THREE.Mesh(geo, L.mat('glow', { color, power: 1 }));
  cone.castShadow = cone.receiveShadow = false; g.add(cone);
  const up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  g.aim = (dir) => { g.quaternion.setFromUnitVectors(up, v.copy(dir).normalize()); return g; };
  return g;
}

/** A straight arrow from a to b: a line with a cone at b. Returns a group with .set(a, b). */
export function arrow(L, a, b, { color = '#ffffff', width = 2, head = .16, opacity = 1 } = {}) {
  const g = new THREE.Group(), shaft = line(L, [a, b], { color, width, opacity }), tip = arrowhead(L, { color, length: head, radius: head * .36 });
  const d = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3();
  g.add(shaft, tip);
  g.set = (p, q) => {
    pa.copy(vec(p)); pb.copy(vec(q)); d.subVectors(pb, pa).normalize();
    shaft.setPoints([pa, pb.clone().addScaledVector(d, -head * .6)]); tip.position.copy(pb); tip.aim(d);
    return g;
  };
  return g.set(a, b);
}
