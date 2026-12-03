// Level 1 characters of the sky: the Sun, the Moon and the Earth, each with a face. Radius of each body = 1 (scale the group).
// Sun and Moon always turn their faces to the reader. The Earth's face stays in front while its surface turns underneath,
// like a merry-go-round carrying the little houses that are added to earth.surface.
import * as THREE from 'three';
import { ball, mesh, group, anchor, lathe, capsule } from '../shared/shapes.js';
import { cached, canvasTex, glowTex, rng, TAU, latLon } from '../shared/util.js';
import { drawLand } from '../shared/landmass.js';
import { face } from './face.js';

const halo = (L, parent, color, size, opacity) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(1.6), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(size); s.renderOrder = -5; parent.add(s); return s;
};
const billboard = (L, g) => L.anim(g, () => { if (g.userData.faceCamera !== false) g.lookAt(L.camera.position); });

/** The Sun: a warm ball with a ring of chubby rays, two little hands and the happiest face in the sky.
 *  Methods: setMood(name), wave(on), cheer(); anchors: .top. Property .shine (0…1) dims the halo. */
export function sun(L, { mood = 'smile' } = {}) {
  const g = group(); g.name = 'sun';
  // the Sun shines by itself: most of its colour is emissive, so the scene's light only models it a little
  const bodyMat = L.mat('plain', { color: '#c98a10', emissive: '#dba000', edge: '#ffc21a' }), rayMat = L.mat('plain', { color: '#c97a10', emissive: '#d98400', edge: '#ffa51a' });
  bodyMat.userData.outlineLit = false; rayMat.userData.outlineLit = false;
  const glow = halo(L, g, '#ffe28a', 6.4, .55);
  const ring = group(g); ring.position.z = -.12;
  const rayGeo = cached('l1-sun-ray', () => lathe([[0, 0], [.2, .02], [.23, .16], [.16, .42], [.05, .62], [0, .66]], 16, 24));
  const rays = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU, long = i % 2 === 0;
    const holder = group(ring); holder.rotation.z = a - Math.PI / 2;
    const ray = mesh(rayGeo, rayMat, { parent: holder, pos: [1.02, 0, 0], rot: [0, 0, -Math.PI / 2], scale: [long ? 1.05 : .8, long ? 1.0 : .72, .62], cast: false, receive: false });
    rays.push({ ray, long, base: ray.scale.y });
  }
  const body = mesh(ball(48), bodyMat, { parent: g, cast: false, receive: false });
  g.face = face(L, { r: 1, size: 1.08, mood, cheek: '#ff8f6b', seed: 3 }); g.add(g.face);
  // hands: small mittens that rest at the sides and can wave
  const hands = [-1, 1].map((side) => {
    const pivot = group(g); pivot.position.z = .35;
    const hand = mesh(ball(20), bodyMat, { parent: pivot, pos: [side * 1.02, -.42, .3], scale: [.2, .22, .18], cast: false, receive: false });
    return { pivot, hand, side };
  });
  g.top = anchor(g, [0, 1.7, 0]);
  g.shine = 1;
  let waving = 0, wave = 0, cheer = 0;
  g.setMood = (m) => { g.face.setMood(m); return g; };
  g.wave = (on = true) => { waving = on ? 1 : 0; return g; };
  g.cheer = () => { cheer = 1; return g; };
  billboard(L, g);
  L.anim(g, (t, dt) => {
    ring.rotation.z = t * .16 * L.motion;
    for (let i = 0; i < rays.length; i++) rays[i].ray.scale.y = rays[i].base * (1 + .13 * Math.sin(t * 2.2 + i * 1.7) * L.motion);
    wave += (waving - wave) * Math.min(1, dt * 5);
    cheer = Math.max(0, cheer - dt * 1.1);
    const hop = Math.sin(cheer * Math.PI * 3) * .12 * cheer * L.motion;
    hands[1].pivot.rotation.z = wave * (1.5 + Math.sin(t * 9) * .32 * L.motion) + hop * 2;
    hands[0].pivot.rotation.z = -hop * 2 - cheer * .9;
    body.position.y = hop;                         // the body hops a little when it cheers
    g.face.position.y = hop;
    glow.material.opacity = .55 * g.shine * (1 + .06 * Math.sin(t * 1.3));
    glow.scale.setScalar(6.4 * (1 + .03 * Math.sin(t * 1.7) * L.motion));
  });
  return g;
}

/** The Moon: a pale sleepy ball with craters and a nightcap. Methods: setMood(name); anchors: .top. */
export function moon(L, { mood = 'sleepy' } = {}) {
  const g = group(); g.name = 'moon';
  const body = L.mat('plain', { color: '#fff1c4', emissive: '#6b6248' }), crater = L.mat('plain', { color: '#ecdca4', emissive: '#5a5238', outline: false });
  body.userData.outlineLit = false;
  halo(L, g, '#cfd8ff', 4.6, .4);
  mesh(ball(40), body, { parent: g, cast: false, receive: false });
  for (const [yaw, pitch, s] of [[-.95, .5, .2], [1.05, .1, .15], [.75, -.62, .22], [-.7, -.55, .12], [.2, .85, .13]]) {
    const c = mesh(ball(16), crater, { parent: g, scale: [s, s, s * .25], cast: false, receive: false });
    c.position.set(Math.sin(yaw) * Math.cos(pitch) * .97, Math.sin(pitch) * .97, Math.cos(yaw) * Math.cos(pitch) * .97);
    c.lookAt(c.position.clone().multiplyScalar(3));
  }
  g.face = face(L, { r: 1, size: .95, mood, cheek: '#ffb7b0', seed: 5, eyeY: .08, mouthY: -.3 }); g.add(g.face);
  // nightcap
  const cap = group(g); cap.position.set(-.25, .78, 0); cap.rotation.z = .38;
  const capMat = L.mat('cloth', { color: '#7f8cf5' }), white = L.mat('plain', { color: '#ffffff' });
  mesh(lathe([[.62, 0], [.5, .25], [.3, .6], [.14, .9], [0, 1.02]], 24, 20), capMat, { parent: cap, cast: false, receive: false });
  mesh(new THREE.TorusGeometry(.6, .12, 10, 28), white, { parent: cap, rot: [Math.PI / 2, 0, 0], cast: false, receive: false });
  const pom = mesh(ball(16), white, { parent: cap, pos: [0, 1.08, 0], scale: .17, cast: false, receive: false });
  g.top = anchor(g, [0, 1.8, 0]);
  g.setMood = (m) => { g.face.setMood(m); return g; };
  billboard(L, g);
  L.anim(g, (t) => { pom.position.x = Math.sin(t * 1.4) * .06 * L.motion; cap.rotation.z = .38 + Math.sin(t * .9) * .04 * L.motion; });
  return g;
}

const earthTex = () => cached('l1-earth', () => canvasTex(2048, 1024, (g, w, h) => {
  const sea = g.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#7fd0ff'); sea.addColorStop(.5, '#49b4f2'); sea.addColorStop(1, '#6ac6fa');
  g.fillStyle = sea; g.fillRect(0, 0, w, h);
  // playful wave marks
  const r = rng(11); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = 0; i < 70; i++) { const x = r() * w, y = 140 + r() * (h - 280), s = 14 + r() * 10; g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s / 2, y - s * .7, x, y); g.quadraticCurveTo(x + s / 2, y + s * .7, x + s, y); g.stroke(); }
  drawLand(g, w, h, { land: '#86d46b', ice: '#ffffff', edge: '#57b356', sand: '#f3e3a0', sea: '#49b4f2' }, { smooth: true, edgeWidth: 5, fat: 7 });
  g.fillStyle = '#ffffff'; g.beginPath();                    // a scalloped cap of ice at the North Pole
  g.moveTo(0, 0); g.lineTo(0, 58); for (let x = 0; x <= w; x += 64) g.quadraticCurveTo(x + 32, 92, x + 64, 58); g.lineTo(w, 0); g.fill();
}));

const SHADE_VERT = /* glsl */`varying vec3 vN; void main() { vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SHADE_FRAG = /* glsl */`uniform vec3 uSun, uColor; uniform float uAmount; varying vec3 vN;
void main() { float k = smoothstep(-0.1, 0.14, -dot(normalize(vN), normalize(uSun))); gl_FragColor = vec4(uColor, k * uAmount);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * The Earth. opts: tilt (radians, the spin axis leans towards the reader so that the houses on top stay in view).
 * .surface is the turning part: add houses to it with earth.place(obj, lat, lon, lean). .angle is the turn in radians
 * (set it, or set .speed in radians per second). .setSun(worldDirection) places the night shade.
 * .dayAt(lon) tells how much daylight (−1…1) a longitude on the house latitude has right now.
 */
export function earth(L, { tilt = .42, mood = 'smile', meridian = -80 } = {}) {
  const g = group(); g.name = 'earth';
  const axis = g.axis = group(g); axis.rotation.x = tilt;
  const surface = g.surface = group(axis);
  const globe = mesh(ball(64), L.mat('water', { color: '#3f9fe0', map: earthTex() }), { parent: surface, cast: true, receive: false });
  globe.userData.outlineW = 1.15;
  // meridian: the longitude that faces −X (a Sun on the left) when .angle is 0
  const offset = 180 - meridian; globe.rotation.y = offset * Math.PI / 180;
  const shade = new THREE.Mesh(ball(48), new THREE.ShaderMaterial({ uniforms: { uSun: { value: new THREE.Vector3(-1, 0, 0) }, uColor: { value: new THREE.Color('#1a1660') }, uAmount: { value: .62 } },
    vertexShader: SHADE_VERT, fragmentShader: SHADE_FRAG, transparent: true, depthWrite: false }));
  shade.scale.setScalar(1.006); g.add(shade);
  g.face = face(L, { r: 1.01, size: 1.0, mood, seed: 9, eyeY: -.02, mouthY: -.4, spread: .36, keyline: '#f3eeff' }); g.add(g.face);
  g.top = anchor(g, [0, 1.5, 0]);
  g.angle = 0; g.speed = 0; g.shade = shade.material.uniforms.uAmount;
  const sunDir = shade.material.uniforms.uSun.value, v = new THREE.Vector3();
  g.setSun = (dir) => { sunDir.copy(dir).normalize(); return g; };
  g.setMood = (m) => { g.face.setMood(m); return g; };
  /** Puts an object on the surface at a latitude and longitude in degrees. It stands upright and keeps turning its
   *  front (+Z) to the reader, as things do in a picture book; lean (radians) tips it forwards, or backwards if negative. */
  const placed = [], bx = new THREE.Vector3(), bz = new THREE.Vector3(), basis = new THREE.Matrix4();
  g.place = (obj, lat, lon, lean = 0) => {
    latLon(lat, lon + offset, 1 - Math.abs(lean) * .05, obj.position);
    obj.userData.up = obj.position.clone().normalize(); obj.userData.lean = lean;
    surface.add(obj); placed.push(obj); return obj;
  };
  const turnToReader = () => {
    surface.updateWorldMatrix(true, false);
    for (const o of placed) {
      const up = o.userData.up;
      surface.worldToLocal(bz.copy(L.camera.position)).sub(o.position);
      bz.addScaledVector(up, -bz.dot(up));                   // the way to the reader, laid flat on the ground
      if (bz.lengthSq() < 1e-8) continue;
      bz.normalize();
      o.quaternion.setFromRotationMatrix(basis.makeBasis(bx.crossVectors(up, bz), up, bz));
      if (o.userData.lean) o.rotateX(o.userData.lean);
    }
  };
  /** Daylight at a point of the turning surface: > 0 day, < 0 night (the cosine of the Sun's distance from overhead). */
  g.daylight = (obj) => { g.updateWorldMatrix(true, true); return obj.getWorldPosition(v).sub(g.getWorldPosition(new THREE.Vector3())).normalize().dot(sunDir); };
  L.anim(g, (t, dt) => { g.angle += g.speed * dt; surface.rotation.y = g.angle; turnToReader(); });
  return g;
}

/** Tiny emblems that float above a house on the Earth: a sun by day, a moon by night. .set(daylight) with −1…1. */
export function dayNightBadge(L) {
  const g = group(); g.name = 'badge';
  const day = group(g), night = group(g);
  const y = L.mat('glow', { color: '#ffd23d' });
  mesh(ball(16), y, { parent: day, scale: .16, cast: false, receive: false });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; mesh(capsule(.028, .07, 6), y, { parent: day, pos: [Math.cos(a) * .27, Math.sin(a) * .27, 0], rot: [0, 0, a - Math.PI / 2], cast: false, receive: false }); }
  const crescent = cached('l1-crescent', () => { const s = new THREE.Shape(); s.absarc(0, 0, .2, -Math.PI * .5, Math.PI * .5, false); s.absarc(-.25, 0, .32, Math.PI * .2148, -Math.PI * .2148, true);
    return new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }); });
  mesh(crescent, L.mat('glow', { color: '#fff1c4' }), { parent: night, pos: [0, 0, -.035], cast: false, receive: false });
  let k = 1, to = 1;
  g.set = (daylight) => { to = daylight > 0 ? 1 : 0; if (L.instant) k = to; };
  L.anim(g, (t, dt) => {
    k += (to - k) * Math.min(1, dt * 7);
    day.scale.setScalar(Math.max(k, .001)); night.scale.setScalar(Math.max(1 - k, .001));
    day.visible = k > .02; night.visible = k < .98;
    day.rotation.z = t * .8 * L.motion;
    g.quaternion.copy(L.camera.quaternion);
    if (g.parent) { g.parent.getWorldQuaternion(q).invert(); g.quaternion.premultiply(q); }
  });
  return g;
}
const q = new THREE.Quaternion();
