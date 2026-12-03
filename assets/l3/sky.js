// Level 3 sky Assets: the star field of open space and the Sun as a glaring disc.
// stars(): points at infinity (they ignore the camera's position), so the group can sit anywhere in the scene.
// sun():   radius r in the units of the parent, centre at the origin of the group.
import * as THREE from 'three';
import { C, TAU, rng, glowTex } from '../shared/util.js';
import { ball } from '../shared/shapes.js';

const STAR_VERT = /* glsl */`
attribute float aSize;
attribute vec3 aColor;
uniform float uPx;
varying vec3 vColor;
void main() {
  vColor = aColor;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.9999, p.w);
  gl_PointSize = aSize * uPx;
}`;
const STAR_FRAG = /* glsl */`
uniform float uOpacity;
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = pow(clamp(1.0 - d, 0.0, 1.0), 1.6);
  gl_FragColor = vec4(vColor * a * uOpacity, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * A calm star field: most stars faint, a few bright ones with the colour of their temperature, and a slightly denser
 * band for the Milky Way. Stars do not twinkle in space. Brightness follows the environment's `stars` value.
 * opts: count, seed, amount (overall brightness). Returns a group with .amount.
 */
export function stars(L, { count = 3200, seed = 5, amount = 1 } = {}) {
  const g = new THREE.Group(); g.name = 'stars'; g.amount = amount;
  const q = rng(seed), n = L.stage.lowFx ? Math.round(count * .6) : count;
  const pos = new Float32Array(n * 3), size = new Float32Array(n), col = new Float32Array(n * 3);
  const TEMP = ['#a9c4ff', '#d5e0ff', '#ffffff', '#ffffff', '#fff2dc', '#ffdcae', '#ffc49a'].map((c) => C(c));
  const band = new THREE.Euler(1.0, .5, .35), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (i < n * .38) { const a = q() * TAU, w = (q() + q() + q() - 1.5) * .2; v.set(Math.cos(a), w, Math.sin(a)).normalize().applyEuler(band); }
    else { const y = q() * 2 - 1, a = q() * TAU, r = Math.sqrt(1 - y * y); v.set(Math.cos(a) * r, y, Math.sin(a) * r); }
    pos.set([v.x, v.y, v.z], i * 3);
    const mag = Math.pow(q(), 7);                              // a few bright stars, many faint ones
    size[i] = 1.5 + mag * 3.4;
    const c = TEMP[Math.floor(q() * TEMP.length)], b = .2 + .55 * q() * q() + mag * 1.1;
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const U = { uPx: { value: 1 }, uOpacity: { value: 1 } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; pts.renderOrder = -900;
  pts.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    U.uPx.value = target ? target.height / L.stage.h : renderer.getPixelRatio();
    U.uOpacity.value = g.amount * (L.envState ? L.envState.n.stars : 1);
  };
  g.add(pts);
  return g;
}

/**
 * The Sun for diagrams: a white-hot disc with a warm glare around it. It is unlit and brighter than 1, so the bloom
 * pass spreads it. Without post-processing (weak devices) sprites blend after the display encoding, which makes a glow
 * fall off far too steeply, so there they use a softer texture and a higher opacity (about the 1 / 2.2 power of both).
 * opts: r (radius of the disc), glare (size of the glow in radii).
 */
export function sun(L, { r = 1, glare = 9 } = {}) {
  const g = new THREE.Group(); g.name = 'sun';
  const disc = new THREE.Mesh(ball(32), L.mat('glow', { color: '#fff1d0', power: 3.2 }));
  disc.scale.setScalar(r); disc.castShadow = disc.receiveShadow = false; g.add(disc);
  for (const [k, color, opacity, power] of [[glare, '#ff9a3a', .3, 1.5], [glare * .45, '#ffc878', .6, 2.2], [3.3, '#fff3d8', 1, 3]]) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(power), color: C(color), opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const soft = glowTex(Math.max(1.1, Math.round(power / 1.9 * 10) / 10)), softOpacity = Math.pow(opacity, 1 / 2.2), full = s.material.map;
    s.onBeforeRender = () => { const low = L.stage.lowFx; s.material.map = low ? soft : full; s.material.opacity = low ? softOpacity : opacity; };
    s.scale.setScalar(r * k); s.renderOrder = 2; g.add(s);
  }
  return g;
}
