// Render style of level 1: a living picture book. Soft three-tone toon shading, violet shadows,
// a warm rim, and coloured outlines of constant pixel width that are added to every mesh after the scene is built.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { setupEnvironment } from './environment.js';
import { C, cached } from '../assets/shared/util.js';

export const PAL = {
  plain: '#ffffff', grass: '#8fd06a', leaf: '#6cc25d', leaf2: '#9bdb6f', soil: '#c58d60', wood: '#b87d4b', bark: '#a56f48',
  skin: '#ffcfa8', cloth: '#ff8a5c', wall: '#fff0d2', roof: '#f26d4d', stone: '#cfc7dc', water: '#62c4f4', cloud: '#fffaf2',
  snow: '#fdfbff', metal: '#b9c3d9', glass: '#bfe9ff', sand: '#f7dd98', glow: '#ffd83a',
};

const PRESETS = {
  day: { top: '#56b3f4', hor: '#fff0d4', bot: '#fbe0b6', glow: '#fff3c4', glowAmt: .35, glowPow: 10,
    sun: '#fff1d2', sunI: 1.85, sky: '#cdd4ff', gnd: '#ecc4e2', hemiI: 2.25, rim: '#fff6e0', rimI: .5, fog: '#fdeccb' },
  dusk: { top: '#6a6fd0', hor: '#ffc09a', bot: '#f7a98c', glow: '#ffd08a', glowAmt: .6, glowPow: 5, band: .5,
    sun: '#ffc79a', sunI: 1.6, sky: '#b4affa', gnd: '#dfa6d8', hemiI: 2.0, rim: '#ffd9b0', rimI: .5, fog: '#ffc09a', stars: .25 },
  night: { top: '#211f66', hor: '#6553b0', bot: '#463a90', glow: '#8d7fe0', glowAmt: 0,
    sun: '#c4ceff', sunI: .9, sky: '#8a8fee', gnd: '#7562c4', hemiI: 2.0, rim: '#a8b4ff', rimI: .5, fog: '#6553b0', stars: 1 },
  space: { top: '#272470', hor: '#4a3d9c', bot: '#252160', glow: '#ffcf7a', glowAmt: .12, glowPow: 3,
    sun: '#fff0cf', sunI: 2.5, sky: '#8f84ee', gnd: '#6e5cc4', hemiI: 1.25, rim: '#b8a8ff', rimI: .35, fog: '#4a3d9c', stars: 1 },
};

// three soft tones of light plus shadow; the shadow is lit only by the coloured sky, hence violet
const gradient = () => cached('l1-gradient', () => {
  const n = 128, d = new Uint8Array(n * 4);
  const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1), v = .6 * st(.46, .56, x) + .24 * st(.66, .76, x) + .16 * st(.86, .96, x);
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
});

/** Outline colour: a darker, more saturated shade of the fill; lavender for white and grey. */
export function outlineColor(c) {
  const k = C(c), o = {}; k.getHSL(o);
  if (o.s < .18 || o.l > .9) return C('#a898cc').lerp(k, .12);
  return k.clone().setHSL((o.h + (o.h > .1 && o.h < .2 ? -.035 : 0) + 1) % 1, Math.min(1, o.s + .15), Math.max(.26, o.l * .6));
}

const mats = new Map();
/**
 * Material by meaning. opts: color, map, opacity, emissive, side, outline (false = none).
 * With a map the fill is white, but pass the base colour anyway: the outline colour is derived from it.
 */
function mat(L, name, o) {
  const color = o.color || PAL[name] || PAL.plain;
  const key = [name, C(color).getHexString(), o.map ? o.map.uuid : '', o.opacity ?? 1, o.emissive ? C(o.emissive).getHexString() : '', o.outline === false ? 0 : 1, o.side ?? 0, o.edge ? C(o.edge).getHexString() : ''].join('|');
  if (mats.has(key)) return mats.get(key);
  let m;
  if (name === 'glow') {
    m = new THREE.MeshBasicMaterial({ color, map: o.map || null, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide });
  } else {
    m = new THREE.MeshToonMaterial({ color: o.map ? '#ffffff' : color, map: o.map || null, gradientMap: gradient(),
      emissive: o.emissive || (name === 'cloud' ? '#4c4862' : '#000000'), transparent: (o.opacity ?? 1) < 1 || name === 'glass',
      opacity: name === 'glass' ? (o.opacity ?? .55) : (o.opacity ?? 1), side: o.side ?? THREE.FrontSide });
    m.onBeforeCompile = (s) => {                         // gentle light on the silhouette of every shape
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        float rimK = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
        outgoingLight += diffuseColor.rgb * rimK * 0.38 + vec3(1.0, 0.94, 0.82) * rimK * 0.1;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'l1-toon-rim';
  }
  if (o.outline !== false && !m.transparent) m.userData.outline = outlineColor(o.edge || color);   // edge: the colour the outline is derived from
  mats.set(key, m);
  return m;
}

/* --- outline: the back faces, pushed out along the normal by a constant number of pixels --- */
const OUTLINE_VERT = /* glsl */`
uniform float uW; uniform vec2 uRes;
void main() {
  vec3 p = position, n = normal;
  #ifdef USE_INSTANCING
    p = (instanceMatrix * vec4(p, 1.0)).xyz; n = mat3(instanceMatrix) * n;
  #endif
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vec3 vn = normalMatrix * n;
  vec2 d = vn.xy; float l = length(d); d = l > 1e-5 ? d / l : vec2(0.0);
  clip.xy += d * uW * 2.0 / uRes * clip.w;
  gl_Position = clip;
}`;
const OUTLINE_FRAG = /* glsl */`
uniform vec3 uColor, uDim;
void main() { gl_FragColor = vec4(uColor * uDim, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const smoothCopies = new WeakMap();
function smoothed(geo) {                                 // hard edges would tear the outline: weld and re-normal a copy
  if (!smoothCopies.has(geo)) {
    let g = geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    g = mergeVertices(g, 1e-3); g.computeVertexNormals();
    smoothCopies.set(geo, g);
  }
  return smoothCopies.get(geo);
}
function addOutline(L, mesh) {
  const col = mesh.material.userData.outline;
  if (!col || mesh.userData.outlined || mesh.userData.noOutline) return;
  mesh.userData.outlined = true;
  const geo = smoothed(mesh.geometry);
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const s = mesh.getWorldScale(new THREE.Vector3()), r = geo.boundingSphere.radius * Math.max(s.x, s.y, s.z);
  const w = (mesh.userData.outlineW || 1) * (r < .16 ? 1.0 : r < .45 ? 1.5 : r < 1.2 ? 2.0 : 2.4);
  const lit = mesh.material.userData.outlineLit !== false, key = col.getHexString() + w + lit;
  const st = L.stage;
  st.outlineRes = st.outlineRes || { value: new THREE.Vector2(1, 1) }; st.outlineDim = st.outlineDim || { value: new THREE.Color(1, 1, 1) };
  const m = cached('l1-outline' + key, () => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: col }, uW: { value: w }, uRes: st.outlineRes, uDim: lit ? st.outlineDim : { value: new THREE.Color(1, 1, 1) } },
    vertexShader: OUTLINE_VERT, fragmentShader: OUTLINE_FRAG, side: THREE.BackSide }));
  let o;
  if (mesh.isInstancedMesh) { o = new THREE.InstancedMesh(geo, m, mesh.count); o.instanceMatrix = mesh.instanceMatrix; }
  else o = new THREE.Mesh(geo, m);
  o.userData.isOutline = true; o.frustumCulled = mesh.frustumCulled;
  mesh.add(o);
}

export default {
  id: 1, fov: 38, tone: THREE.NeutralToneMapping, PAL,
  init(L) { setupEnvironment(L, PRESETS, { first: 'day' }); },
  mat,
  /** Adds outlines to every mesh whose material carries userData.outline. Called by the core after building; may be called again. */
  finalize(L) {
    L.scene.updateMatrixWorld(true);
    const list = [];
    L.scene.traverse((o) => { if (o.isMesh && !o.userData.isOutline && o.material && o.material.userData && o.material.userData.outline) list.push(o); });
    for (const m of list) addOutline(L, m);
  },
  resize(L, w, h) { const st = L.stage; if (st.outlineRes) st.outlineRes.value.set(w, h); else st.outlineRes = { value: new THREE.Vector2(w, h) }; },
  render(L) {
    // outlines darken and turn blue with the light of the scene (they must not glow at night)
    const e = L.envState, d = L.stage.outlineDim, k = Math.min(1, Math.max(.5, .35 + .35 * e.n.sunI));
    if (d) d.value.copy(e.c.sky).multiplyScalar(.98).addScalar(.15).multiplyScalar(k);
    L.renderer.render(L.scene, L.camera);
  },
};
