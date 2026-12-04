// Render style of level 3: cinematic and physical. PBR materials with procedural grain, an environment map,
// bloom, filmic tone mapping, colour grade, vignette. On weak devices (stage.lowFx) the post-processing is skipped.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { setupEnvironment } from './environment.js';
import { C, noiseTex } from '../assets/shared/util.js';

export const PAL = {
  plain: '#cfc9bd', stone: '#7f7b76', floor: '#2a2622', wood: '#6a4a30', brass: '#c9a45c', steel: '#b9bec6', metal: '#c9a45c',
  rock: '#4a4640', soil: '#3a2f26', glass: '#ffffff', glow: '#ffd9a0', water: '#1d4a66',
};
const ROUGH = { brass: .24, steel: .3, metal: .26, water: .08, glass: .05, wood: .55, floor: .28 };

const PRESETS = {
  space: { top: '#010103', hor: '#020308', bot: '#010103', glowAmt: 0,
    sun: '#fff4e6', sunI: 3.6, sky: '#141c30', gnd: '#05070c', hemiI: .12, rim: '#6f88c8', rimI: 0, fog: '#000000', fogD: 0, envI: .04, stars: 1, expo: 1 },
  // dark hall for an exhibit on a polished floor: almost black, lit from above. No rim light: the floor would
  // mirror it as a glare. The fog swallows the far walls and whatever hangs from high above.
  hall: { top: '#0b0c12', hor: '#16171f', bot: '#060608', glow: '#3a4058', glowAmt: .2, glowPow: 2,
    sun: '#ffe9cf', sunI: 2.6, sky: '#3a4666', gnd: '#1a1410', hemiI: .16, rim: '#9fb8ff', rimI: 0, fog: '#0b0c12', fogD: .022, envI: .45, expo: 1 },
  dusk: { top: '#213c88', hor: '#f08a44', bot: '#2a1f28', glow: '#ff8c3a', glowAmt: 1.6, glowPow: 7, band: .85,
    sun: '#ff8a4a', sunI: 1.1, sky: '#5a6cae', gnd: '#3a2c30', hemiI: .5, rim: '#ffb080', rimI: 0, fog: '#a8705a', fogD: .011, envI: .12, expo: 1 },
  // open-air weather, for landscapes measured in kilometres and seen from afar. day: a clear afternoon, the sky deep
  // blue overhead and pale with haze along the horizon; the fog is that haze (aerial perspective).
  day: { top: '#0b2f78', hor: '#9fb9d4', bot: '#9fb9d4', glow: '#fff2d8', glowAmt: .35, glowPow: 26, band: 0,
    sun: '#fff0dc', sunI: 3.3, sky: '#8fb2ea', gnd: '#5c5a48', hemiI: .75, rim: '#ffffff', rimI: 0, fog: '#9fb9d4', fogD: .016, envI: .16, expo: 1 },
  // overcast: the grey light under a deck of rain cloud, the far land lost in rain
  overcast: { top: '#39424f', hor: '#77838f', bot: '#77838f', glow: '#aab4be', glowAmt: .12, glowPow: 3, band: 0,
    sun: '#dfe6ee', sunI: .7, sky: '#93a2b4', gnd: '#3f463e', hemiI: 1.1, rim: '#ffffff', rimI: 0, fog: '#77838f', fogD: .03, envI: .14, expo: 1 },
};

const mats = new Map();
/** Material by meaning. opts: color, map, opacity, emissive, emissiveIntensity, rough, metal, side, rep (texture repeat), bump, power (glow brightness). */
function mat(L, name, o) {
  const color = o.color || PAL[name] || PAL.plain;
  const key = [name, C(color).getHexString(), o.map ? o.map.uuid : '', o.opacity ?? 1, o.emissive ? C(o.emissive).getHexString() : '', o.emissiveIntensity ?? 1, o.rough ?? '', o.metal ?? '', o.side ?? 0, o.rep ?? 1, o.bump ?? '', o.power ?? ''].join('|');
  if (mats.has(key)) return mats.get(key);
  let m;
  if (name === 'glow') {
    m = new THREE.MeshBasicMaterial({ color: C(color).multiplyScalar(o.power ?? 2.2), map: o.map || null, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide });
  } else if (name === 'glass') {
    m = new THREE.MeshPhysicalMaterial({ color, roughness: o.rough ?? .05, metalness: 0, transmission: 1, thickness: .4, ior: 1.5, transparent: true, opacity: 1 });
  } else {
    const rep = o.rep ?? 2, smoothSurface = ['brass', 'steel', 'metal', 'water'].includes(name);
    const tile = (t) => { const c = t.clone(); c.repeat.set(rep, rep); c.needsUpdate = true; return c; };       // repeat is a property of the texture
    m = new THREE.MeshStandardMaterial({
      color, map: o.map || (smoothSurface ? null : tile(noiseTex(256, 11, { octaves: 5, lo: .72, hi: 1, srgb: true }))),
      bumpMap: tile(noiseTex(256, 23, { octaves: 5, base: 16 })), bumpScale: o.bump ?? (smoothSurface ? .15 : 1.2),
      roughness: o.rough ?? ROUGH[name] ?? .9, roughnessMap: tile(noiseTex(256, 37, { octaves: 4, lo: .7, hi: 1 })),
      metalness: o.metal ?? (['brass', 'steel', 'metal'].includes(name) ? 1 : 0),
      emissive: o.emissive || '#000000', emissiveIntensity: o.emissiveIntensity ?? 1,
      transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide,
    });
  }
  mats.set(key, m);
  return m;
}

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: .42 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uVignette; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, c * vec3(0.96, 1.0, 1.06), (1.0 - l) * 0.5);      // cooler shadows
      c = mix(c, c * vec3(1.04, 1.0, 0.95), l * 0.5);              // warmer highlights
      c = mix(vec3(l), c, 1.06);
      vec2 q = vUv - 0.5; float v = smoothstep(0.85, 0.2, length(q * vec2(1.0, 0.82)));
      c *= mix(1.0 - uVignette, 1.0, v);
      c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;                  // grain against banding
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export default {
  id: 3, fov: 34, tone: THREE.ACESFilmicToneMapping, PAL,
  init(L) {
    setupEnvironment(L, PRESETS, { first: 'space' });
    const pm = new THREE.PMREMGenerator(L.renderer);
    L.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
    L.scene.environmentIntensity = L.envState.n.envI;
    pm.dispose();
    const st = L.stage, size = new THREE.Vector2(st.w, st.h);
    const target = new THREE.WebGLRenderTarget(st.w, st.h, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(L.renderer, target);
    composer.addPass(new RenderPass(L.scene, L.camera));
    L.bloom = new UnrealBloomPass(size, .5, .55, 1.0);
    composer.addPass(L.bloom);
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(GRADE));
    L.composer = composer;
  },
  mat,
  resize(L, w, h, pr) { L.composer.setPixelRatio(Math.min(pr, 1.5)); L.composer.setSize(w, h); },
  render(L) {
    if (L.stage.lowFx) L.renderer.render(L.scene, L.camera);
    else L.composer.render();
  },
};
