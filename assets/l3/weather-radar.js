// Level 3 Assets for measuring rain: a rain gauge with its measuring tube, the falling drops of a given rain rate,
// and the vertical slice of a storm that the beam of a weather radar paints in reflectivity colours.
// Units: metres for the gauge and the drops (they stand on y = 0); the radar scan takes its own units
// (kilometres in the weather scenes) and is scaled by its parent.
// The drops follow the Marshall–Palmer distribution N(D) = N0 · exp(−Λ D), Λ = 4.1 · R^−0.21 per mm (R in mm/h),
// and fall at the speed of Atlas et al. (1973): v = 9.65 − 10.3 · exp(−0.6 D) m/s, D in mm.
import * as THREE from 'three';
import { C, clamp, rng, cached } from '../shared/util.js';
import { group, mesh, anchor, rcyl } from '../shared/shapes.js';
import { line } from './lines.js';
import { textSprite } from './weather-land.js';

/** Slope Λ of the Marshall–Palmer drop-size distribution, per millimetre, for a rain rate in mm/h. */
export const mpSlope = (rate) => 4.1 * Math.pow(Math.max(rate, 1e-3), -.21);
/** Radar reflectivity in dBZ for a rain rate in mm/h (Marshall–Palmer: Z = 200 · R^1.6). */
export const dbzOf = (rate) => 10 * Math.log10(200 * Math.pow(Math.max(rate, 1e-3), 1.6));
/** The share of the distribution's n-th moment that drops wider than d (mm) carry: n = 0 their number, 3 the water, 6 the echo. */
export function shareAbove(rate, d, moment) {
  const x = mpSlope(rate) * d;
  let term = 1, sum = 1;
  for (let k = 1; k <= moment; k++) { term *= x / k; sum += term; }
  return Math.exp(-x) * sum;
}
/** The colours customary on radar maps, one for every 5 dBZ from 5 to 70 and beyond. */
export const DBZ_COLOURS = ['#04e9e7', '#019ff4', '#0300f4', '#02fd02', '#01c501', '#008e00', '#fdf802', '#e5bc00', '#fd9500', '#fd0000', '#d40000', '#bc0000', '#f800fd', '#9854c6'];
export const dbzColour = (dbz) => DBZ_COLOURS[clamp(Math.floor(dbz / 5) - 1, 0, DBZ_COLOURS.length - 1)];

/* ------------------------------------------------------------------ the rain gauge */
/**
 * A Hellmann rain gauge on a post: a funnel with a collecting area of 200 cm² (16 cm across) that leads into a clear
 * measuring tube of a tenth of that area, so that 1 mm of rain stands 1 cm high in the tube. The tube holds `capacity`
 * millimetres. Stands on y = 0. .setLevel(mm) fills the tube; anchors: .rim (the funnel), .surface (the water level).
 */
export function rainGauge(L, { capacity = 30, post = 1.0 } = {}) {
  const g = group(); g.name = 'rain-gauge';
  const R_FUNNEL = .0798, R_TUBE = R_FUNNEL / Math.sqrt(10), CM = .01, tubeH = capacity * CM + .03, y0 = post + .04;
  mesh(rcyl(.04, .036, post, .008, 14), L.mat('wood', { color: '#5a4a3a', rough: .85, rep: 1 }), { parent: g });
  mesh(rcyl(.05, .05, .018, .004, 20), L.mat('steel', { color: '#8d949c', rough: .45 }), { parent: g, pos: [0, post, 0] });
  mesh(rcyl(R_TUBE + .006, R_TUBE + .006, .022, .004, 24), L.mat('steel', { color: '#8d949c', rough: .45 }), { parent: g, pos: [0, y0 - .02, 0] });
  // the clear tube and the funnel: thin shells of plastic that catch the light of the sky
  const clear = L.mat('plain', { color: '#dfeefa', opacity: .2, rough: .08, bump: 0, rep: 1, side: THREE.DoubleSide });
  const tube = mesh(cached('l3-gauge-tube' + capacity, () => new THREE.CylinderGeometry(R_TUBE + .002, R_TUBE + .002, tubeH, 32, 1, true).translate(0, tubeH / 2, 0)), clear, { parent: g, pos: [0, y0, 0], cast: false });
  const funnel = mesh(cached('l3-gauge-funnel', () => new THREE.CylinderGeometry(R_FUNNEL, R_TUBE + .002, .075, 40, 1, true).translate(0, .0375, 0)), clear, { parent: g, pos: [0, y0 + tubeH, 0], cast: false });
  const collar = mesh(cached('l3-gauge-collar', () => new THREE.CylinderGeometry(R_FUNNEL, R_FUNNEL, .035, 40, 1, true).translate(0, .0175, 0)), clear, { parent: g, pos: [0, y0 + tubeH + .075, 0], cast: false });
  clear.depthWrite = false;                                            // this material belongs to the gauge alone
  for (const m of [tube, funnel, collar]) m.renderOrder = 2;
  const rimY = y0 + tubeH + .11;
  mesh(cached('l3-gauge-rim', () => new THREE.TorusGeometry(R_FUNNEL, .0035, 8, 48).rotateX(Math.PI / 2)), L.mat('steel', { color: '#c9d0d8', rough: .3 }), { parent: g, pos: [0, rimY, 0], cast: false });
  // the scale: a tick for every millimetre of rain, longer every five, numerals every ten
  const tick = L.mat('glow', { color: '#eaf2ff', power: .85 });
  for (let mm = 0; mm <= capacity; mm++) {
    const w = mm % 10 === 0 ? .026 : mm % 5 === 0 ? .018 : .01;
    mesh(cached('l3-gauge-tick' + w, () => new THREE.BoxGeometry(w, .0012, .0012)), tick, { parent: g, pos: [-w / 2 + .004, y0 + mm * CM, R_TUBE + .0028], cast: false, receive: false });
    if (mm % 10 === 0 && mm > 0) { const n = textSprite(L, L.num(mm), { size: .022, align: -1, color: '#eaf2ff' }); n.position.set(-.034, y0 + mm * CM, R_TUBE + .003); g.add(n); }
  }
  const water = mesh(cached('l3-gauge-water', () => new THREE.CylinderGeometry(R_TUBE - .0005, R_TUBE - .0005, 1, 28).translate(0, .5, 0)),
    L.mat('water', { color: '#3f8fd6', emissive: '#1d5fa3', emissiveIntensity: .55, rough: .1 }), { parent: g, pos: [0, y0, 0], cast: false });
  g.rim = anchor(g, [0, rimY, 0]); g.surface = anchor(g, [R_TUBE, y0, 0]); g.capacity = capacity; g.tubeTop = y0 + tubeH;
  g.setLevel = (mm) => { const h = clamp(mm, 0, capacity) * CM; water.visible = h > 2e-4; water.scale.y = Math.max(h, 1e-4); g.surface.position.y = y0 + h; return g; };
  return g.setLevel(0);
}

/* ------------------------------------------------------------------ falling drops */
const RAIN_VERT = /* glsl */`
attribute vec4 aSeed;                                   // place across the box (x, z), phase of the fall, chance
uniform vec3 uBox;
uniform float uTime, uLambda, uShare, uExposure, uPx;
varying float vAlpha, vSide;
void main() {
  // the diameter of this drop in mm: drawn from the Marshall–Palmer distribution above the half millimetre the eye can follow
  float D = min(0.5 - log(1.0 - aSeed.w * 0.995) / uLambda, 6.0);
  float v = 9.65 - 10.3 * exp(-0.6 * D);                // terminal velocity, m/s
  float y = uBox.y * (1.0 - fract(aSeed.z + uTime * v / uBox.y));
  vec3 p = vec3((aSeed.x - 0.5) * uBox.x, y + position.y * v * uExposure, (aSeed.y - 0.5) * uBox.z);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float real = D * 0.001, shown = max(real, -mv.z * uPx * 1.1);          // never thinner than about a pixel
  mv.x += position.x * shown;
  gl_Position = projectionMatrix * mv;
  float on = step(fract(aSeed.w * 37.17 + aSeed.x * 5.3), uShare);
  vAlpha = on * clamp(real / shown * 3.0, 0.1, 1.0) * smoothstep(0.25, 0.8, -mv.z) * (1.0 - smoothstep(uBox.z * 0.45, uBox.z * 0.6, -mv.z));
  vSide = position.x * 2.0;
}`;
const RAIN_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha, vSide;
void main() {
  float a = vAlpha * (1.0 - vSide * vSide) * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * The drops of a steady rain inside a box of air [width, height, depth] centred on the origin of the group (its floor
 * at y = 0), drawn as the streaks a camera records in `exposure` seconds. .rate (mm/h) decides how many fall, how big
 * they are and how fast: the count follows the number of drops above 0.5 mm in the distribution, up to `count`
 * streaks at 150 mm/h.
 */
export function rainStreaks(L, { box = [8, 5, 12], count = 3600, exposure = 1 / 50, color = '#cfd9e6', opacity = .5 } = {}) {
  const g = group(); g.name = 'rain';
  const n = L.stage.lowFx ? Math.round(count * .6) : count, rnd = rng(17), seed = new Float32Array(n * 4).map(() => rnd());
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = n;
  const U = { uBox: { value: new THREE.Vector3(box[0], box[1], box[2]) }, uTime: { value: 0 }, uLambda: { value: 4.1 }, uShare: { value: .1 }, uExposure: { value: exposure }, uPx: { value: .001 },
    uColor: { value: C(color) }, uOpacity: { value: opacity } };
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.renderOrder = 7; m.castShadow = m.receiveShadow = false; g.add(m);
  g.rate = 4;
  const visible = (rate) => { const s = mpSlope(rate); return 8000 / s * Math.exp(-.5 * s); };            // drops above 0.5 mm in a cubic metre
  const most = visible(150);
  L.anim(g, (t) => {
    U.uTime.value = t; U.uLambda.value = mpSlope(g.rate); U.uShare.value = clamp(visible(g.rate) / most);
    U.uPx.value = 2 * Math.tan(L.camera.fov * Math.PI / 360) / Math.max(L.stage.h, 2);
  });
  return g;
}

/* ------------------------------------------------------------------ the radar */
const SCAN_VERT = /* glsl */`
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SCAN_FRAG = /* glsl */`
uniform vec3 uPalette[14];
uniform vec4 uCore;                                      // range of the core, its half-width, height of the echo top, reach of the anvil
uniform vec2 uGate;                                      // length of a range gate, width of a beam in radians
uniform float uDbz, uSweep, uDir, uOpacity, uSeed, uHeight;
varying vec2 vP;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
void main() {
  // the radar looks along rays and listens in range gates: the picture is made of those cells
  float y = vP.y - uHeight, range = length(vec2(vP.x, y)), el = atan(y, vP.x);
  float gr = (floor(range / uGate.x) + 0.5) * uGate.x, ge = (floor(el / uGate.y) + 0.5) * uGate.y;
  vec2 c = vec2(cos(ge), sin(ge)) * gr; c.y += uHeight;
  // the storm: a core of heavy rain, weaker echoes around and above it, and the thin anvil downwind
  float u = (c.x - uCore.x) / uCore.y, h = c.y / uCore.z;
  float lump = noise(c * vec2(0.55, 0.4)) - 0.5 + 0.5 * (noise(c * vec2(1.7, 1.1) + 7.0) - 0.5);
  float core = exp(-u * u * 1.1) * (1.0 - 0.5 * smoothstep(0.25, 1.0, h)) * (1.0 - smoothstep(0.86, 1.02, h + lump * 0.2));
  float dbz = uDbz * (0.2 + 0.8 * core) + lump * 9.0 - 26.0 * smoothstep(0.75, 1.9, abs(u) + lump * 0.5);
  float anvil = smoothstep(0.0, 0.4, u) * (1.0 - smoothstep(uCore.w * 0.6, uCore.w, u)) * exp(-pow((h - 0.9) / 0.09, 2.0));
  dbz = max(dbz, anvil * (uDbz * 0.3 + 6.0 + lump * 6.0));
  if (c.y < 0.0 || dbz < 5.0) discard;
  vec3 col = uPalette[int(clamp(floor(dbz / 5.0) - 1.0, 0.0, 13.0))];
  // what the beam has just painted is brightest
  float behind = (uSweep - el) * uDir;
  float fresh = behind >= 0.0 ? exp(-behind / 0.1) : 0.0;
  vec2 cell = abs(fract(vec2(range / uGate.x, el / uGate.y)) - 0.5);
  float grid = 1.0 - 0.3 * smoothstep(0.4, 0.5, max(cell.x, cell.y));
  gl_FragColor = vec4(col * (0.5 + 0.42 * fresh) * grid, uOpacity * (0.74 + 0.26 * fresh));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * The scan of a radar through a storm, in a vertical plane: the origin of the group is the foot of the radar, +X the
 * direction it looks in, +Y up (a range-height scan, as radars make to see the inside of a storm). The beam nods
 * between `low` and `high` degrees of elevation and paints the slice in reflectivity colours, cell by cell.
 * opts: height (of the dish above the origin), near and far (ranges where the slice begins and ends), top (its height),
 * core (range of the heaviest rain), width (half-width of the core), echoTop, gate, beam (degrees), period (seconds per nod).
 * .rate (mm/h) sets the reflectivity of the core by Z = 200 R^1.6; .dbz reads it. Anchors: .dish, .core.
 */
export function radarScan(L, { height = .03, near = 10, far = 40, top = 13, core = 22, width = 5, echoTop = 11.5, anvil = 3.4, gate = .5, beam = 1, low = .4, high = 16, period = 7, opacity = .85, seed = 3 } = {}) {
  const g = group(); g.name = 'radar-scan';
  const U = { uPalette: { value: DBZ_COLOURS.map((c) => C(c)) }, uCore: { value: new THREE.Vector4(core, width, echoTop, anvil) }, uGate: { value: new THREE.Vector2(gate, beam * Math.PI / 180) },
    uDbz: { value: 40 }, uSweep: { value: 0 }, uDir: { value: 1 }, uOpacity: { value: opacity }, uSeed: { value: seed }, uHeight: { value: height } };
  const geo = new THREE.PlaneGeometry(far - near, top).translate((far + near) / 2, top / 2, 0);
  const slice = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: SCAN_VERT, fragmentShader: SCAN_FRAG, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
  slice.renderOrder = 4; slice.castShadow = slice.receiveShadow = false; g.add(slice);
  // the beam: pulses that run out along the ray
  const arm = group(g, [0, height, 0]);
  const ray = line(L, [[0, 0, 0], [far, 0, 0]], { color: '#bfe8ff', width: 1.6, opacity: .95, dash: [far * .035, far * .02], fade: [0, .12] });
  const glow = line(L, [[0, 0, 0], [far, 0, 0]], { color: '#8fd0ff', width: 5, opacity: .22, fade: [0, .2] });
  arm.add(glow, ray);
  g.dish = anchor(g, [0, height, 0]); g.core = anchor(g, [core, echoTop * .32, 0]); g.slice = slice;
  g.rate = 10; g.dbz = dbzOf(10); g.uniforms = U;
  const a0 = low * Math.PI / 180, a1 = high * Math.PI / 180;
  L.anim(g, (t) => {
    const u = (t * L.motion / period + .3) % 1, up = u < .5, k = up ? u * 2 : 2 - u * 2, e = a0 + (a1 - a0) * (k * k * (3 - 2 * k));
    arm.rotation.z = e; U.uSweep.value = e; U.uDir.value = up ? 1 : -1;
    g.dbz = dbzOf(g.rate); U.uDbz.value = g.dbz;
    ray.uniforms.uDashShift.value = -t * far * .5;
    const reach = Math.min(1, (top - height) / Math.max(Math.sin(e), 1e-3) / far); ray.trim(0, reach); glow.trim(0, reach);          // the beam is drawn as far as the slice reaches
  });
  return g;
}
