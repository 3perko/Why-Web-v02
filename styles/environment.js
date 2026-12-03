// Sky, lights and fog shared by the three render styles. A style passes its own presets
// (day, night, space, …); the level API gains L.env(), L.envSet() and L.sunFrom().
import * as THREE from 'three';
import { C, lerp, clamp } from '../assets/shared/util.js';

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FRAG = /* glsl */`
uniform vec3 uTop, uHor, uBot, uGlow, uSun;
uniform float uGlowAmt, uGlowPow, uBand;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.0 ? mix(uHor, uTop, 1.0 - pow(1.0 - h, 6.0)) : mix(uHor, uBot, 1.0 - pow(1.0 + h, 4.0));
  float s = max(dot(d, normalize(uSun)), 0.0);
  float band = mix(1.0, exp(-abs(h) * 9.0), uBand);
  c += uGlow * (pow(s, uGlowPow) * uGlowAmt * band + pow(s, 2.0) * uGlowAmt * 0.22 * band * band);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;      // dither against banding
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const COLOURS = ['top', 'hor', 'bot', 'glow', 'sun', 'sky', 'gnd', 'rim', 'fog'];
const NUMBERS = ['glowAmt', 'glowPow', 'band', 'sunI', 'hemiI', 'rimI', 'fogD', 'stars', 'expo', 'envI'];
const DEFAULTS = { top: '#6fbdf2', hor: '#fdebc8', bot: '#f6d9b0', glow: '#fff1c0', sun: '#fff3d6', sky: '#bcd0ff', gnd: '#d9b6e0', rim: '#ffffff', fog: '#fdebc8',
  glowAmt: .3, glowPow: 8, band: 0, sunI: 2.2, hemiI: 1.2, rimI: .5, fogD: 0, stars: 0, expo: 1, envI: 0 };

/**
 * Builds the sky dome, a hemisphere light, the main light with shadows, a rim light and fog.
 * Light is in physical units: a fully lit surface shows its own colour when the intensities sum to about π.
 */
export function setupEnvironment(L, presets, { first = 'day', shadow = 2048 } = {}) {
  const U = { uTop: { value: C('#000') }, uHor: { value: C('#000') }, uBot: { value: C('#000') }, uGlow: { value: C('#000') },
    uSun: { value: L.sunDir }, uGlowAmt: { value: 0 }, uGlowPow: { value: 8 }, uBand: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({ uniforms: U, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false }));
  sky.frustumCulled = false; sky.renderOrder = -1000;
  L.scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadow, shadow);
  sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; sun.shadow.radius = 5;
  const rim = new THREE.DirectionalLight(0xffffff, .5);
  L.scene.add(hemi, sun, sun.target, rim, rim.target);
  L.scene.fog = new THREE.FogExp2(0xffffff, 0);
  L.lights = { hemi, sun, rim }; L.sky = sky;

  const st = L.envState = { c: {}, n: {}, name: first };
  const full = (p) => ({ ...DEFAULTS, ...p });
  const p0 = full(presets[first]);
  for (const k of COLOURS) st.c[k] = C(p0[k]);
  for (const k of NUMBERS) st.n[k] = p0[k];

  const apply = () => {
    U.uTop.value.copy(st.c.top); U.uHor.value.copy(st.c.hor); U.uBot.value.copy(st.c.bot); U.uGlow.value.copy(st.c.glow);
    U.uGlowAmt.value = st.n.glowAmt; U.uGlowPow.value = st.n.glowPow; U.uBand.value = st.n.band;
    sun.color.copy(st.c.sun); sun.intensity = st.n.sunI;
    hemi.color.copy(st.c.sky); hemi.groundColor.copy(st.c.gnd); hemi.intensity = st.n.hemiI;
    rim.color.copy(st.c.rim); rim.intensity = st.n.rimI;
    L.scene.fog.color.copy(st.c.fog); L.scene.fog.density = st.n.fogD;
    if ('environmentIntensity' in L.scene) L.scene.environmentIntensity = st.n.envI;
  };
  apply();

  /** Switches to a named environment; `over` overrides single values, over.dur is the transition time. */
  L.env = (name, over = {}) => {
    const to = full({ ...presets[name], ...over }), dur = over.dur ?? 2;
    st.name = name;
    const fromC = {}, fromN = {}, toC = {};
    for (const k of COLOURS) { fromC[k] = st.c[k].clone(); toC[k] = C(to[k]); }
    for (const k of NUMBERS) fromN[k] = st.n[k];
    L.ramp((e) => {
      for (const k of COLOURS) st.c[k].lerpColors(fromC[k], toC[k], e);
      for (const k of NUMBERS) st.n[k] = lerp(fromN[k], to[k], e);
      apply();
    }, dur);
  };
  /** Sets environment values at once, for animation inside a loop. */
  L.envSet = (vals) => { for (const k in vals) { if (COLOURS.includes(k)) st.c[k].set(vals[k]); else st.n[k] = vals[k]; } apply(); };
  L.envPreset = (name) => full(presets[name]);
  /** duskSky(elevation, out?) for scene files, which do not import from styles/. */
  L.duskSky = duskSky;

  /** The direction from the scene towards the main light. */
  L.sunFrom = (x, y, z, dur = 1.6) => {
    const a = L.sunDir.clone(), b = new THREE.Vector3(x, y, z).normalize();
    L.ramp((e) => L.sunDir.copy(a).lerp(b, e).normalize(), dur);
  };

  const cam = sun.shadow.camera, v = new THREE.Vector3(), up = new THREE.Vector3(0, 22, 0);
  L.envUpdate = () => {
    const s = L.shadowSize;
    if (cam.right !== s) { cam.left = -s; cam.right = s; cam.top = s; cam.bottom = -s; cam.near = 1; cam.far = 160; cam.updateProjectionMatrix(); }
    sun.target.position.copy(L.shadowCenter);
    sun.position.copy(L.sunDir).multiplyScalar(80).add(L.shadowCenter);
    // the rim light always comes from behind the subject and from above
    v.copy(L.controls.target).sub(L.camera.position).normalize();
    rim.target.position.copy(L.controls.target);
    rim.position.copy(L.controls.target).addScaledVector(v, 30).add(up);
  };
  L.envUpdate();
  return { sky, apply };
}

/**
 * A realistic sky for a given height of the Sun above the horizon in degrees: day, golden hour, the three
 * twilights, night. Returns values for L.envSet().
 */
const DUSK = [
  [-18, { top: '#02040c', hor: '#070b18', bot: '#030509', glow: '#1a2244', glowAmt: 0, glowPow: 4, band: 1, sun: '#8fa4d8', sunI: .1, sky: '#111a36', gnd: '#05070c', hemiI: .08, fog: '#060912', stars: 1, envI: .015 }],
  [-12, { top: '#050b22', hor: '#18274f', bot: '#060a14', glow: '#2c4488', glowAmt: .45, glowPow: 4, band: 1, sun: '#8fa4d8', sunI: .08, sky: '#1c2a55', gnd: '#080a12', hemiI: .14, fog: '#0e1730', stars: .8, envI: .03 }],
  [-6, { top: '#0c1a48', hor: '#a85a3c', bot: '#12101c', glow: '#ff7a36', glowAmt: 1.0, glowPow: 5, band: 1, sun: '#ff9a5a', sunI: 0, sky: '#31427e', gnd: '#141018', hemiI: .3, fog: '#4a3440', stars: .3, envI: .07 }],
  [0, { top: '#213c88', hor: '#f08a44', bot: '#2a1f28', glow: '#ff8c3a', glowAmt: 1.6, glowPow: 7, band: .85, sun: '#ff8a4a', sunI: 1.1, sky: '#5a6cae', gnd: '#3a2c30', hemiI: .5, fog: '#a8705a', stars: 0, envI: .14 }],
  [3, { top: '#2a56a6', hor: '#f4c088', bot: '#4a4048', glow: '#ffb468', glowAmt: 1.5, glowPow: 16, band: .6, sun: '#ffb47a', sunI: 2.3, sky: '#7f9ad6', gnd: '#504438', hemiI: .7, fog: '#c8a68a', stars: 0, envI: .18 }],
  [10, { top: '#2f6fc0', hor: '#b9d4ea', bot: '#8fa8b8', glow: '#fff2d0', glowAmt: .9, glowPow: 60, band: .2, sun: '#fff1dc', sunI: 3.4, sky: '#9cc0f0', gnd: '#6a6250', hemiI: .9, fog: '#b9d4ea', stars: 0, envI: .22 }],
];
for (const row of DUSK) for (const k in row[1]) if (typeof row[1][k] === 'string') row[1][k] = C(row[1][k]);
/** Pass the object of an earlier call as `out` to reuse it (no allocation inside an animation loop). */
export function duskSky(elevation, out = {}) {
  let i = 0; while (i < DUSK.length - 2 && elevation > DUSK[i + 1][0]) i++;
  const a = DUSK[i][1], b = DUSK[i + 1][1], t = clamp((elevation - DUSK[i][0]) / (DUSK[i + 1][0] - DUSK[i][0]));
  for (const k in a) out[k] = typeof a[k] === 'number' ? lerp(a[k], b[k], t) : (out[k] || new THREE.Color()).lerpColors(a[k], b[k], t);
  return out;
}
