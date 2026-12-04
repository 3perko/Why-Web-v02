// Level 3 Assets of liquid water seen close up: the matter itself, a falling drop in its true shape, the air streaming
// past it, the way a drop that is too large breaks apart, and a swarm of droplets.
// Units: every Asset here is built around a sphere of radius 1 (for a drop: the sphere of equal volume) with its centre
// at the origin; scale the group to the size the scene needs. +Y is up; a drop falls towards −Y, so the air it meets
// streams past it towards +Y. Diameters passed to methods are in millimetres (see micro-physics.js).
import * as THREE from 'three';
import { C, TAU, clamp, lerp, smooth, rng } from '../shared/util.js';
import { group, ball } from '../shared/shapes.js';
import { line } from './lines.js';
import { shapeCoefficients, shapeRadius, shapeSlope, terminalVelocity } from './micro-physics.js';

/* ------------------------------------------------------------------ water as matter */
const matter = new Map();
/**
 * Water (or another clear liquid, or ice) as a refracting body. Returns { full, low }: `full` refracts what lies behind
 * it and mirrors the surroundings; `low` is the stand-in for weak devices (no second rendering of the scene): a clear
 * body with a bright limb and two mirrored lamps, see thinFilm().
 * A special surface, so it is not one of the level's named materials. opts: tint (colour the body gives to light that
 * crosses it), ior (1.333 water, 1.31 ice), rough, depth (optical thickness in radii), clear (the distance, in units of
 * the scene, over which the tint takes hold: small = strongly coloured).
 * Give a mesh this matter with wet(L, mesh, water(L)): the pair is then swapped when the device turns out to be weak.
 */
export function water(L, { tint = '#a9d6ff', ior = 1.333, rough = 0, depth = 1.5, clear = 4.5 } = {}) {
  const key = [tint, ior, rough, depth, clear].join('|');
  if (matter.has(key)) return matter.get(key);
  const full = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: rough, metalness: 0, transmission: 1, ior, thickness: depth, attenuationColor: C(tint), attenuationDistance: clear, envMapIntensity: 1.5 });
  const low = thinFilm({ tint: '#' + C(tint).lerp(C('#ffffff'), .3).getHexString(), body: .1, edge: .62, shine: 1.15, side: THREE.FrontSide });
  const pair = { full, low };
  matter.set(key, pair);
  return pair;
}

const WET = new WeakMap();
/** Gives a mesh the matter of water(): the refracting material, or its stand-in while L.stage.lowFx is true. */
export function wet(L, mesh, pair) {
  let list = WET.get(L);
  if (!list) {
    WET.set(L, list = []); list.low = L.stage.lowFx;
    L.anim(L.scene, () => { const low = L.stage.lowFx; if (low === list.low) return; list.low = low; for (const e of list) e[0].material = low ? e[1].low : e[1].full; });
  }
  list.push([mesh, pair]);
  mesh.material = L.stage.lowFx ? pair.low : pair.full;
  mesh.castShadow = false; mesh.receiveShadow = false;
  return mesh;
}

/* ------------------------------------------------------------------ thin films */
const FILM_VERT = /* glsl */`
varying vec3 vNormal, vView;
void main() {
  vec4 q = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
  #endif
  vec4 p = modelViewMatrix * q;
  vNormal = normalMatrix * n; vView = -p.xyz;
  gl_Position = projectionMatrix * p;
}`;
const FILM_FRAG = /* glsl */`
uniform vec3 uTint;
uniform float uBody, uEdge, uShine, uOpacity;
varying vec3 vNormal, vView;
void main() {
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), v = normalize(vView);
  float edge = pow(1.0 - abs(dot(n, v)), 2.4);
  vec3 r = reflect(-v, n);
  // two lamps mirrored in the film: a long one high on the left, a small one on the right
  float lampA = smoothstep(0.78, 0.97, dot(r, normalize(vec3(-0.62, 0.42, 0.66))));
  float lampB = smoothstep(0.93, 0.995, dot(r, normalize(vec3(0.72, 0.16, 0.67))));
  float shine = (lampA * 0.55 + lampB * 0.4) * uShine * (gl_FrontFacing ? 1.0 : 0.35);
  float a = clamp(uBody + edge * uEdge + shine, 0.0, 0.92) * uOpacity;
  gl_FragColor = vec4(mix(uTint, vec3(1.0), clamp(shine * 1.6, 0.0, 1.0)) * 0.92, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/**
 * A thin clear wall (the glass of a jar, a film of water): almost invisible face-on, brighter towards its edges, with
 * two lamps mirrored in it. A special surface with a shader of its own, because a refracting material would hide the
 * water behind it (refracting bodies do not see each other). opts: tint, body (opacity face-on), edge (added at grazing
 * angles), shine (strength of the mirrored lamps), side (both sides by default). The material is not shared:
 * .uniforms.uOpacity fades it. It also works on an InstancedMesh.
 */
export function thinFilm({ tint = '#cfe0ff', body = .014, edge = .34, shine = .7, side = THREE.DoubleSide } = {}) {
  return new THREE.ShaderMaterial({ uniforms: { uTint: { value: C(tint) }, uBody: { value: body }, uEdge: { value: edge }, uShine: { value: shine }, uOpacity: { value: 1 } },
    vertexShader: FILM_VERT, fragmentShader: FILM_FRAG, transparent: true, depthWrite: false, side });
}

/* ------------------------------------------------------------------ the falling drop */
/**
 * A drop of water falling at its terminal velocity, in its equilibrium shape (Beard & Chuang 1987): a sphere while it
 * is small, flattened from below by the pressure of the air once it is larger than about 1 mm, never a teardrop.
 * The sphere of equal volume has radius 1. .setDiameter(d) shapes it for a diameter in mm; afterwards .halfWidth,
 * .top, .bottom (extent in radii) and .ratio (height : width) describe it. .at = { top, bottom, side } are anchors.
 */
export function fallingDrop(L, { rings = 80, sectors = 112, tint } = {}) {
  const g = group(); g.name = 'falling-drop';
  const count = (rings + 1) * (sectors + 1), pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), index = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < sectors; j++) {
    const a = i * (sectors + 1) + j, b = a + sectors + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(index);
  const body = wet(L, new THREE.Mesh(geo, undefined), water(L, tint ? { tint } : {}));
  body.frustumCulled = false; g.add(body); g.body = body;
  g.at = { top: new THREE.Object3D(), bottom: new THREE.Object3D(), side: new THREE.Object3D() };
  g.add(g.at.top, g.at.bottom, g.at.side);
  const c = new Float32Array(11), cos = new Float32Array(sectors + 1), sin = new Float32Array(sectors + 1);
  for (let j = 0; j <= sectors; j++) { cos[j] = Math.cos(j / sectors * TAU); sin[j] = Math.sin(j / sectors * TAU); }
  g.diameter = NaN;
  g.setDiameter = (d) => {
    if (d === g.diameter) return g;
    g.diameter = d;
    shapeCoefficients(d, c);
    let wide = 0, wideY = 0, top = -9, bottom = 9;
    for (let i = 0; i <= rings; i++) {
      const th = i / rings * Math.PI, r = shapeRadius(c, th), dr = shapeSlope(c, th), s = Math.sin(th), co = Math.cos(th);
      const rho = r * s, y = -r * co;
      let nr = -dr * co + r * s, ny = -(dr * s + r * co);
      const len = Math.hypot(nr, ny) || 1; nr /= len; ny /= len;
      if (rho > wide) { wide = rho; wideY = y; }
      top = Math.max(top, y); bottom = Math.min(bottom, y);
      for (let j = 0; j <= sectors; j++) {
        const k = (i * (sectors + 1) + j) * 3;
        pos[k] = rho * cos[j]; pos[k + 1] = y; pos[k + 2] = rho * sin[j];
        nor[k] = nr * cos[j]; nor[k + 1] = ny; nor[k + 2] = nr * sin[j];
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    g.halfWidth = wide; g.top = top; g.bottom = bottom; g.ratio = (top - bottom) / (2 * wide);
    g.at.top.position.set(0, top, 0); g.at.bottom.position.set(0, bottom, 0); g.at.side.position.set(wide, wideY, 0);
    return g;
  };
  return g.setDiameter(2);
}

/* ------------------------------------------------------------------ the air streaming past */
/**
 * Streaks of the air that a falling drop meets, drawn as thin dashed lines that run past it towards +Y.
 * Around a cloud droplet the air creeps (Stokes flow): it gives way early and closes behind the droplet. Around a
 * raindrop it is pushed aside late and breaks away at the widest point, leaving a wake as wide as the drop.
 * .set(d, drop) fits the streaks to a drop of diameter d (mm) shaped by fallingDrop; .setOpacity(k).
 * The dashes run faster for a faster drop, but only as the logarithm of the real speed (which spans 1 cm/s to 9 m/s).
 */
export function airflow(L, { color = '#9fd0ff', reach = 3.4, planes = 2 } = {}) {
  const g = group(); g.name = 'airflow';
  const N = 64, lines = [];
  // the plane that faces the camera carries most streaks; the others, turned about the axis, add depth
  for (let p = 0; p < planes; p++) for (const side of [1, -1]) for (const b of p === 0 ? [.2, .5, .85, 1.25, 1.7] : [.42, 1.05]) {
    const azimuth = p === 0 ? 0 : p / planes * Math.PI * .9;
    const pts = Array.from({ length: N }, () => new THREE.Vector3());
    const front = p === 0, l = line(L, pts, { color, width: front ? 1.4 : 1.1, opacity: front ? .7 : .3, dash: [.42, .16], fade: [.3, .34] });
    l.frustumCulled = false; g.add(l);
    lines.push({ l, pts, b, cx: Math.cos(azimuth) * side, cz: Math.sin(azimuth) * side, base: front ? .7 : .3, phase: (p * 7 + b * 13) % 1 });
  }
  let speed = 1, wake = 0, shift = 0;
  /** Distance from the axis at height y of the streamline that starts `b` from the axis far below a unit sphere. */
  const radiusAt = (b, y, s) => {
    let lo = Math.sqrt(Math.max(1 - y * y, 0)), hi = b + 3.2;
    for (let i = 0; i < 26; i++) {
      const m = (lo + hi) / 2, r = Math.hypot(m, y), u = 1 / r;
      // stream function of the flow past a sphere: potential flow (s = 1) and creeping flow (s = 0)
      const f = m * m * (1 - s * u * u * u - (1 - s) * (1.5 * u - .5 * u * u * u));
      if (f < b * b) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  };
  g.set = (d, drop) => {
    const s = smooth(.08, 1.2, d);                                    // 0: creeping flow, 1: the flow breaks away
    const w = drop ? drop.halfWidth : 1, up = drop ? drop.top : 1, down = drop ? -drop.bottom : 1;
    wake = s; speed = .22 + .5 * Math.log10(Math.max(terminalVelocity(d), .01) / .01);
    for (const e of lines) {
      const widest = radiusAt(e.b, 0, s);
      for (let i = 0; i < N; i++) {
        const y = -reach + (2 * reach + 1.2) * i / (N - 1);
        let rho = radiusAt(e.b, y, s);
        if (y > 0) rho = lerp(rho, Math.max(rho, widest * (1 - .05 * smooth(0, 2.5, y))), s);   // behind a raindrop the air does not close in
        const yy = y * (y < 0 ? down : up);
        e.pts[i].set(e.cx * rho * w, yy, e.cz * rho * w);
      }
      e.l.setPoints(e.pts);
    }
    return g;
  };
  g.setOpacity = (k) => { for (const e of lines) e.l.uniforms.uOpacity.value = e.base * k; g.visible = k > .01; return g; };
  L.anim(g, (t, dt) => {
    shift -= dt * speed * L.motion;
    // in the wake of a large drop the streaks waver
    for (const e of lines) e.l.uniforms.uDashShift.value = shift + e.phase * .58 + (e.b < .6 ? Math.sin(t * 2.3 + e.phase * 9) * .05 * wake : 0);
  });
  return g.set(2, null);
}

/* ------------------------------------------------------------------ a swarm of droplets */
/**
 * Many spherical droplets drawn in one call. .put(i, x, y, z, r) places droplet i (r = 0 hides it), .commit() sends
 * the changes to the graphics card. Positions and radii are in the units of the parent.
 */
export function droplets(L, { count = 64, tint } = {}) {
  const m = new THREE.InstancedMesh(ball(L.stage.lowFx ? 20 : 32), undefined, count); m.name = 'droplets';
  wet(L, m, water(L, tint ? { tint, depth: 1.5 } : {}));
  m.frustumCulled = false;
  const o = new THREE.Matrix4();
  m.put = (i, x, y, z, r) => { o.makeScale(r, r, r).setPosition(x, y, z); m.setMatrixAt(i, o); return m; };
  m.commit = () => { m.instanceMatrix.needsUpdate = true; return m; };
  for (let i = 0; i < count; i++) m.put(i, 0, 0, 0, 0);
  return m.commit();
}

/* ------------------------------------------------------------------ the break-up of a drop that is too large */
/**
 * What happens to a drop larger than about 6 mm (bag break-up): the air flattens it into a disc, blows the middle of
 * the disc up into a thin bag that opens towards the oncoming air, the bag bursts into a fine spray and the thick rim
 * that is left breaks into a few large drops. The intact drop has radius 1 and sits at the origin.
 * .set(k) shows the moment k = 0…1 of the sequence (0 and 1: nothing is shown; about 0.5: the bag fully blown up).
 */
export function breakup(L, { seed = 4 } = {}) {
  const g = group(); g.name = 'drop-breakup';
  const mats = water(L);
  const disc = wet(L, new THREE.Mesh(ball(48)), mats); g.add(disc);
  // the rim: a torus whose two radii change, so its vertices are rewritten by ring(R, tube)
  const TUBE = 18, AROUND = 96, rimPos = new Float32Array((TUBE + 1) * (AROUND + 1) * 3), rimNor = new Float32Array(rimPos.length), rimIndex = [];
  for (let i = 0; i < AROUND; i++) for (let j = 0; j < TUBE; j++) { const a = i * (TUBE + 1) + j, b = a + TUBE + 1; rimIndex.push(a, a + 1, b, b, a + 1, b + 1); }
  const rimGeo = new THREE.BufferGeometry();
  rimGeo.setAttribute('position', new THREE.BufferAttribute(rimPos, 3)); rimGeo.setAttribute('normal', new THREE.BufferAttribute(rimNor, 3)); rimGeo.setIndex(rimIndex);
  const rim = wet(L, new THREE.Mesh(rimGeo), mats); rim.frustumCulled = false; g.add(rim);
  const ring = (R, tube) => {
    for (let i = 0; i <= AROUND; i++) {
      const p = i / AROUND * TAU, cp = Math.cos(p), sp = Math.sin(p);
      for (let j = 0; j <= TUBE; j++) {
        const a = j / TUBE * TAU, ca = Math.cos(a), sa = Math.sin(a), k = (i * (TUBE + 1) + j) * 3;
        rimPos[k] = (R + tube * ca) * cp; rimPos[k + 1] = tube * sa; rimPos[k + 2] = (R + tube * ca) * sp;
        rimNor[k] = ca * cp; rimNor[k + 1] = sa; rimNor[k + 2] = ca * sp;
      }
    }
    rimGeo.attributes.position.needsUpdate = true; rimGeo.attributes.normal.needsUpdate = true;
  };
  // the bag: a film of water, too thin to refract
  const film = thinFilm({ tint: '#bcd8f5', body: .05, edge: .5, shine: .8 });
  const bag = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 28, 0, TAU, 0, Math.PI / 2), film); bag.renderOrder = 3; g.add(bag);
  const BIG = 8, SPRAY = L.stage.lowFx ? 60 : 110, bits = droplets(L, { count: BIG + SPRAY }); g.add(bits);
  const q = rng(seed), spray = [];
  for (let i = 0; i < SPRAY; i++) {
    const a = q() * TAU, up = Math.acos(q() * .96), r = .012 + .06 * q() * q();
    spray.push({ x: Math.sin(up) * Math.cos(a), y: Math.cos(up), z: Math.sin(up) * Math.sin(a), r, fly: .6 + q() * 1.3, lift: .5 + q() });
  }
  const lumps = Array.from({ length: BIG }, (_, i) => ({ a: (i + (q() - .5) * .5) / BIG * TAU, r: .3 + .16 * q() }));
  g.set = (k) => {
    k = clamp(k);
    const flat = smooth(0, .24, k), blow = smooth(.22, .52, k), burst = smooth(.56, .64, k), part = smooth(.58, .76, k), gone = smooth(.86, 1, k), born = smooth(0, .05, k);
    const R = lerp(1.2, 1.85, flat) + .6 * blow + .5 * part;            // radius of the disc, then of the rim
    // the disc keeps the volume of the drop until the rim takes it over
    const thick = 1 / (lerp(1.2, 1.85, flat) ** 2);
    disc.visible = blow < .999; disc.scale.set(R * (1 - .25 * blow), thick * (1 - blow) * born, R * (1 - .25 * blow));
    const tube = lerp(.3, .2, blow) * (1 - part);
    rim.visible = blow > .001 && part < .999; if (rim.visible) ring(R - tube, tube);
    bag.visible = blow > .001 && burst < .999; bag.scale.set(R * .96, R * (.2 + 1.5 * blow), R * .96);
    film.uniforms.uOpacity.value = 1 - burst;
    const fade = 1 - gone;
    for (let i = 0; i < BIG; i++) {
      const b = lumps[i], rr = R + .8 * part * part;
      bits.put(i, Math.cos(b.a) * rr, -.12 * part, Math.sin(b.a) * rr, b.r * smooth(0, .6, part) * fade);
    }
    const H = R * 1.7, fly = smooth(.56, 1, k);
    for (let i = 0; i < SPRAY; i++) {
      const s = spray[i], out = 1 + s.fly * fly;
      bits.put(BIG + i, s.x * R * .96 * out, s.y * H * (1 + s.lift * fly), s.z * R * .96 * out, s.r * burst * fade);
    }
    bits.commit();
    return g;
  };
  return g.set(.5);
}
