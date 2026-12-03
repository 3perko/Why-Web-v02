// The tellurion of level 2: a desk model of the Sun and the Earth in brass and white.
//   stand(L)       the round white stand; its top is the plane y = 0, its centre the origin
//   sunLamp(L)     a glowing glass globe on a brass column; stands on y = 0, the glass is centred at y = height
//   earthGlobe(L)  a globe on a tilted axis, carried by a brass crescent that slides in a clamp on a column;
//                  stands on y = 0, the globe is centred at y = height
//   mapPin(L)      a pin with a round head, to be put on the globe with earth.place()
// Units: 1 unit is about 10 cm of the model (the globe has a radius of 1.5).
// The globe is not lit by the scene's lights but by its own day-and-night shading, driven by the direction
// towards the lamp (earth.setSun), so the edge between day and night is always exactly where the lamp puts it.
import * as THREE from 'three';
import { ball, rcyl, rbox, lathe, mesh, group, anchor } from '../shared/shapes.js';
import { C, RAD, cached, canvasTex, glowTex, latLon } from '../shared/util.js';
import { drawLand } from '../shared/landmass.js';

const UP = new THREE.Vector3(0, 1, 0);
// satin brass: without a room to mirror, a strongly metallic surface would turn dark
const brassOf = (L) => L.mat('brass', { metal: .3, rough: .44 });

/* ------------------------------------------------------------------ stand */
/** The round stand. opts: r (radius of the top); floor (radius of the soft pool of light on the studio floor around it, 0 = none). No anchors. */
export function stand(L, { r = 4.7, floor = 15 } = {}) {
  const g = group(); g.name = 'stand';
  if (floor) {
    // the studio floor: a contact shadow hugging the stand, then lamplight that fades into the dark
    const tex = cached(`l2-floor${r}-${floor}`, () => canvasTex(512, 512, (c) => {
      const k = 256 / floor, gr = c.createRadialGradient(256, 256, 0, 256, 256, 256), at = (d) => Math.min(d * k / 256, 1);
      gr.addColorStop(0, 'rgba(10,14,40,.7)'); gr.addColorStop(at(r + .1), 'rgba(10,14,40,.7)'); gr.addColorStop(at(r + .55), 'rgba(40,52,104,.5)');
      gr.addColorStop(at(r + 1.6), 'rgba(92,108,176,.36)'); gr.addColorStop(at(r + 4.5), 'rgba(80,96,166,.14)'); gr.addColorStop(1, 'rgba(70,86,150,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 512, 512);
    }));
    const disc = mesh(cached('l2-floor-disc' + floor, () => new THREE.CircleGeometry(floor, 64).rotateX(-Math.PI / 2)), L.mat('glow', { color: '#ffffff', map: tex, opacity: .99 }), { parent: g, pos: [0, -.5, 0], cast: false, receive: false });
    disc.renderOrder = -1;
  }
  const white = L.mat('stand'), step = L.mat('stand', { color: '#e9e7e2' });
  mesh(rcyl(r, r, .34, .09, 96), white, { parent: g, pos: [0, -.34, 0], cast: false });
  mesh(rcyl(r + .2, r + .2, .16, .06, 96), step, { parent: g, pos: [0, -.5, 0], cast: false });
  // one thin brass inlay near the rim
  const inlay = cached('l2-inlay' + r, () => new THREE.RingGeometry(r - .46, r - .41, 128).rotateX(-Math.PI / 2));
  mesh(inlay, brassOf(L), { parent: g, pos: [0, .003, 0], cast: false });
  return g;
}

/* ------------------------------------------------------------------ Sun lamp */
const GLASS_VERT = /* glsl */`
varying vec3 vN, vV;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const GLASS_FRAG = /* glsl */`
uniform vec3 uCore, uEdge; uniform float uPower;
varying vec3 vN, vV;
void main() {
  float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);
  vec3 c = mix(uCore, uEdge, pow(f, 1.7)) * uPower;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * The Sun of the model: a lamp. opts: r (radius of the glass), height (of its centre), light (intensity of the
 * warm point light it gives to the things around it; 0 = none).
 * Anchors: .centre, .top. Property .glow (0…1.5) dims or brightens the lamp.
 */
export function sunLamp(L, { r = .8, height = 2.75, light = 9 } = {}) {
  const g = group(); g.name = 'sun-lamp';
  const brass = brassOf(L), white = L.mat('stand');
  const lit = L.mat('brass', { metal: .3, rough: .44, emissive: '#b8731c', emissiveIntensity: .55 });       // brass right under the glowing glass
  const h = height;
  mesh(rcyl(.74, .68, .13, .05, 48), white, { parent: g });
  const stem = cached(`l2-lamp-stem${h}-${r}`, () => lathe([[.4, .12], [.36, .17], [.15, .25], [.085, .42], [.07, .8], [.07, h - r - .62], [.12, h - r - .5], [.075, h - r - .4], [.075, h - r - .2]], 40, 60));
  mesh(stem, brass, { parent: g });
  const cup = cached(`l2-lamp-cup${h}-${r}`, () => lathe([[.075, h - r - .24], [.1, h - r - .17], [.2, h - r - .09], [.3, h - r - .01], [.36, h - r + .06]], 40, 24));
  mesh(cup, lit, { parent: g, cast: false });
  const U = { uCore: { value: C('#fff7d6') }, uEdge: { value: C('#ffae2e') }, uPower: { value: 1 } };
  const glass = new THREE.Mesh(ball(48), new THREE.ShaderMaterial({ uniforms: U, vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG }));
  glass.position.y = h; glass.scale.setScalar(r); g.add(glass);
  // brass cap
  mesh(rcyl(.2, .13, .07, .02, 28), lit, { parent: g, pos: [0, h + r - .025, 0], cast: false });
  mesh(ball(16), lit, { parent: g, pos: [0, h + r + .1, 0], scale: .065, cast: false });
  // halo
  const halos = [[3.4 * r, .8, '#ffc766', 2.2], [8.5 * r, .34, '#ffac42', 1.6]].map(([s, o, col, pow]) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(pow), color: col, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sp.position.y = h; sp.scale.setScalar(s); sp.userData = { s, o }; g.add(sp); return sp;
  });
  let lamp = null;
  if (light > 0) { lamp = new THREE.PointLight('#ffd9a0', light, 0, 1.6); lamp.position.y = h; g.add(lamp); }
  g.centre = anchor(g, [0, h, 0]); g.top = anchor(g, [0, h + r + .18, 0]);
  g.glow = 1;
  L.anim(g, (t) => {
    const k = g.glow * (1 + .025 * Math.sin(t * 1.3) * L.motion);
    U.uPower.value = .55 + .45 * Math.min(g.glow, 1.2);
    for (const sp of halos) { sp.scale.setScalar(sp.userData.s * (.94 + .06 * k)); sp.material.opacity = sp.userData.o * k; }
    if (lamp) lamp.intensity = light * g.glow;
  });
  return g;
}

/* ------------------------------------------------------------------ the globe's surface */
const layer = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return c; };

/** Equirectangular map of the Earth in the manner of a school atlas: flat colours, a pale shelf along the coasts, a faint grid. */
const globeTex = () => cached('l2-globe', () => canvasTex(2048, 1024, (g, w, h) => {
  const sea = g.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#3a7fc6'); sea.addColorStop(.3, '#4792d8'); sea.addColorStop(.5, '#4f9ce0'); sea.addColorStop(.7, '#4792d8'); sea.addColorStop(1, '#3a7fc6');
  g.fillStyle = sea; g.fillRect(0, 0, w, h);
  // shallow water along the coasts
  g.globalAlpha = .5;
  g.drawImage(layer(w, h, (c) => drawLand(c, w, h, { land: '#8ccaf2', edge: '#8ccaf2' }, { smooth: true, edgeWidth: 9 })), 0, 0);
  g.globalAlpha = 1;
  // land, greener towards the tropics and paler towards the north
  g.drawImage(layer(w, h, (c) => {
    drawLand(c, w, h, { land: '#8ec26d' }, { smooth: true, edgeWidth: 1.5 });
    c.globalCompositeOperation = 'source-atop';
    const tint = c.createLinearGradient(0, 0, 0, h);
    tint.addColorStop(.06, 'rgba(205,220,190,.85)'); tint.addColorStop(.22, 'rgba(160,205,130,.25)'); tint.addColorStop(.36, 'rgba(120,190,100,0)');
    tint.addColorStop(.5, 'rgba(70,160,86,.5)'); tint.addColorStop(.66, 'rgba(120,190,100,0)'); tint.addColorStop(1, 'rgba(120,190,100,0)');
    c.fillStyle = tint; c.fillRect(0, 0, w, h);
  }), 0, 0);
  // ice, deserts and inland seas on top
  g.drawImage(layer(w, h, (c) => drawLand(c, w, h, { land: 'rgba(0,0,0,0)', ice: '#f5f9fc', sand: '#e6cf96', sea: '#4792d8' }, { smooth: true })), 0, 0);
  // sea ice around the North Pole, with a gently wavy edge
  g.fillStyle = '#f5f9fc'; g.beginPath(); g.moveTo(0, 0);
  for (let x = 0; x <= w; x += 8) { const a = x / w * Math.PI * 2; g.lineTo(x, 50 + 4 * Math.sin(a * 3 + 1) + 3 * Math.sin(a * 7)); }
  g.lineTo(w, 0); g.fill();
  // grid of meridians and parallels every 30°, the equator a little stronger
  g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 2;
  for (let lon = 0; lon < 360; lon += 30) { const x = lon / 360 * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = (90 - lat) / 180 * h;
    g.strokeStyle = lat ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.55)'; g.lineWidth = lat ? 2 : 3;
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
  }
}));

// Shading by the lamp: a matte day side, a deep blue night side in which the map stays readable, a soft edge between.
// ground = the direction from the globe's centre to the place: a small rider goes dark as a whole with the ground it
// stands on, and is only gently modelled by its own shape.
const LAMP_GLSL = /* glsl */`
vec3 lampShade(vec3 base, vec3 n, vec3 ground, vec3 v, vec3 sun, float glowing, float rider) {
  float day = smoothstep(-0.07, 0.13, dot(ground, sun));
  float lam = mix(pow(clamp(dot(n, sun), 0.0, 1.0), 0.8), 0.5 + 0.5 * dot(n, sun), rider);
  vec3 lit = base * vec3(1.05, 1.0, 0.93) * (0.64 + 0.46 * lam);
  vec3 dark = base * vec3(0.075, 0.11, 0.30) + vec3(0.006, 0.010, 0.036);
  vec3 c = mix(dark, lit, max(day, glowing));
  float f = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  return c + vec3(0.30, 0.50, 0.95) * f * (0.05 + 0.15 * day);
}`;
const LIT_VERT = /* glsl */`
varying vec3 vN, vV, vW; varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - wp.xyz; vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const LIT_FRAG = /* glsl */`
uniform vec3 uSun, uColor, uCentre; uniform float uGlowing;
#ifdef USE_MAP
uniform sampler2D uMap;
#endif
varying vec3 vN, vV, vW; varying vec2 vUv;
${LAMP_GLSL}
void main() {
  vec3 base = uColor;
  #ifdef USE_MAP
  base = texture2D(uMap, vUv).rgb;
  #endif
  vec3 n = normalize(vN), ground = n;
  float rider = 0.0;
  #ifdef RIDER
  ground = normalize(vW - uCentre); rider = 1.0;
  #endif
  gl_FragColor = vec4(lampShade(base, n, ground, normalize(vV), normalize(uSun), uGlowing, rider), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * The Earth of the model.
 * opts: r (radius of the globe), height (of its centre above the stand), tilt (of the axis from upright, degrees).
 * The axis leans towards +X. Parts: .frame holds everything that leans with the axis (the crescent, the rod);
 * .surface is the turning part (add riders with earth.place(obj, lat, lon)).
 * Properties: .angle (turn in radians, west to east = anticlockwise seen from above the North Pole),
 * .speed (radians per second), .tilt (radians; tween it to stand the axis upright).
 * Methods: .setSun(worldDirection), .daylight(obj) (> 0 day, < 0 night), .lit(colour, glowing) gives a material shaded by
 * the lamp like the globe itself, for small things that ride on it (glowing 0…1 keeps it bright on the night side).
 * Anchors: .centre, .at = { northPole, southPole, axisTop, axisMid }.
 */
export function earthGlobe(L, { r = 1.5, height = 2.75, tilt = 23.4 } = {}) {
  const g = group(); g.name = 'earth-globe';
  const brass = brassOf(L), white = L.mat('stand'), steel = L.mat('metal', { color: '#d5dbe6', metal: .3 });
  const R = r * 1.19;                                   // radius of the crescent that carries the axis
  const base = height - R;                              // where the clamp holds the crescent
  g.r = r;

  // foot, column and the clamp in which the crescent slides
  mesh(rcyl(.74, .68, .13, .05, 48), white, { parent: g });
  const column = cached(`l2-globe-column${base}`, () => lathe([[.4, .12], [.36, .17], [.15, .25], [.085, .4], [.075, base - .42], [.12, base - .32], [.075, base - .24], [.085, base - .12]], 40, 60));
  mesh(column, brass, { parent: g, receive: false });
  mesh(rbox(.24, .22, .22, .05), brass, { parent: g, pos: [0, base, 0], receive: false });
  mesh(rcyl(.05, .05, .1, .02, 16), brass, { parent: g, pos: [0, base, .1], rot: [Math.PI / 2, 0, 0], receive: false });   // the clamp's thumb screw

  const frame = g.frame = group(g, [0, height, 0]);
  // a brass crescent under the globe carries the axis, as on a classic tellurion; it slides in the clamp when the
  // axis is stood upright. Nothing reaches over the northern half, so the view from above the pole stays clear.
  const A0 = -98 * RAD, A1 = -32 * RAD;
  const arc = cached(`l2-crescent${R}`, () => new THREE.TorusGeometry(R, .045, 12, 48, A1 - A0).rotateZ(A0));
  // (the brass under the globe takes no shadow from it: it would turn black and be lost against the dark studio)
  mesh(arc, brass, { parent: frame, receive: false });
  mesh(ball(16), brass, { parent: frame, pos: [Math.cos(A1) * R, Math.sin(A1) * R, 0], scale: .08, receive: false });
  mesh(rcyl(.085, .085, .2, .03, 20), brass, { parent: frame, pos: [0, -R + .03, 0], receive: false });  // the bearing of the axis
  mesh(rcyl(.06, .045, .05, .015, 16), brass, { parent: frame, pos: [0, r - .012, 0] });                // a collar where the axis leaves the North Pole
  const top = r + .66;
  const rod = cached(`l2-rod${R}`, () => new THREE.CylinderGeometry(.024, .024, R + top, 12).translate(0, (top - R) / 2, 0));
  mesh(rod, steel, { parent: frame });
  mesh(ball(16), brass, { parent: frame, pos: [0, top + .03, 0], scale: .06 });

  // the turning globe
  const surface = g.surface = group(frame);
  const sun = new THREE.Vector3(-1, 0, 0), uSun = { value: sun }, uCentre = { value: new THREE.Vector3() };
  const lit = (uniforms, map) => new THREE.ShaderMaterial({ uniforms: { uSun, uCentre, uColor: { value: C('#ffffff') }, uGlowing: { value: 0 }, ...uniforms },
    defines: map ? { USE_MAP: '' } : { RIDER: '' }, vertexShader: LIT_VERT, fragmentShader: LIT_FRAG });
  const sphere = cached('l2-globe-sphere', () => new THREE.SphereGeometry(1, 96, 64));
  const globe = new THREE.Mesh(sphere, lit({ uMap: { value: globeTex() } }, true));
  globe.scale.setScalar(r); globe.castShadow = true; surface.add(globe);

  const mats = new Map();
  g.lit = (colour, glowing = 0) => {
    const key = C(colour).getHexString() + glowing;
    if (!mats.has(key)) mats.set(key, lit({ uColor: { value: C(colour) }, uGlowing: { value: glowing } }));
    return mats.get(key);
  };
  g.setSun = (dir) => { sun.copy(dir).normalize(); return g; };
  /** Puts an object on the turning surface, standing upright, at a latitude and longitude in degrees. */
  g.place = (obj, lat, lon, alt = 0) => {
    latLon(lat, lon, r + alt, obj.position);
    obj.quaternion.setFromUnitVectors(UP, obj.position.clone().normalize());
    surface.add(obj); return obj;
  };
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  g.daylight = (obj) => obj.getWorldPosition(v).sub(frame.getWorldPosition(c)).normalize().dot(sun);

  g.centre = anchor(frame);
  g.at = { northPole: anchor(frame, [0, r, 0]), southPole: anchor(frame, [0, -r, 0]), axisTop: anchor(frame, [0, top + .06, 0]), axisMid: anchor(frame, [0, r + (top - r) * .62, 0]) };
  g.angle = 0; g.speed = 0;
  Object.defineProperty(g, 'tilt', { get: () => -frame.rotation.z, set: (a) => { frame.rotation.z = -a; } });
  g.tilt = tilt * RAD;
  L.anim(g, (t, dt) => { g.angle += g.speed * dt; surface.rotation.y = g.angle; frame.getWorldPosition(uCentre.value); });
  return g;
}

/**
 * A pin for the globe: a steel needle with a round head. Stands on y = 0 along +Y; about 0.2 high.
 * opts: lit = earth.lit (so that the pin goes dark on the night side with the ground it stands on), color.
 * Anchor: .head.
 */
export function mapPin(L, { lit, color = '#ee4238', head = .075, length = .15 } = {}) {
  const g = group(); g.name = 'pin';
  const needle = cached('l2-pin-needle' + length, () => new THREE.CylinderGeometry(.012, .012, length, 8).translate(0, length / 2, 0));
  const red = lit ? lit(color, .22) : L.mat('warm', { color }), grey = lit ? lit('#dfe4ee', .12) : L.mat('metal');
  mesh(needle, grey, { parent: g, receive: false });
  const top = mesh(ball(24), red, { parent: g, pos: [0, length + head * .6, 0], scale: head, receive: false });
  g.head = top;
  return g;
}
