// Didactic marks drawn on and around the tellurion (assets/l2/tellurion.js): they are not parts of the brass model
// but the textbook's pen: rays of light, a dial of hours, an arrow for the spin, coloured circles of latitude.
//   lightRays(L)      a soft beam and slim parallel arrows that travel from the lamp to the globe
//   hourDial(L)       a flat ring with the 24 hours, yellow on the day side and deep blue on the night side
//   turnArrow(L)      a curved arrow around the axis: anticlockwise seen from above
//   latitudeRing(L)   a coloured circle of latitude with a rider that turns with the globe
//   meridianSpoke(L)  a thin line along a meridian, to be put on the turning surface
//   clockHand(L)      a pointer from a place on the globe out to the dial: the Earth is the hand of its own clock
// Units as in tellurion.js (the globe has a radius of 1.5).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, mesh, group, anchor } from '../shared/shapes.js';
import { C, TAU, RAD, cached, canvasTex, latLon, lerp, smooth } from '../shared/util.js';
import { fontFamily } from '../../core/content.js';

const UP = new THREE.Vector3(0, 1, 0);

/* ------------------------------------------------------------------ rays of light */
const RAY_VERT = /* glsl */`
varying vec3 vP, vN, vV;
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  #endif
  vP = p.xyz;
  vec4 wp = modelMatrix * p;
  vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const RAY_FRAG = /* glsl */`
uniform vec3 uColor; uniform float uAmount, uStart, uLength, uRadius, uBeam;
varying vec3 vP, vN, vV;
void main() {
  // every ray ends where it meets the globe
  float end = uLength - sqrt(max(uRadius * uRadius - vP.y * vP.y - vP.z * vP.z, 0.0));
  float a = smoothstep(uStart, uStart + 0.55, vP.x) * (1.0 - smoothstep(end - 0.5, end - 0.06, vP.x));
  if (uBeam > 0.0) a = uBeam * smoothstep(uStart - 0.3, uStart + 2.2, vP.x) * pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
  gl_FragColor = vec4(uColor, a * uAmount);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Sunlight on its way. The group's origin is the centre of the lamp and its +X axis points at the globe.
 * opts: length (distance between the two centres), lampR, globeR, rows (heights of the rays as fractions of globeR).
 * Property .amount (0…1) fades everything; the arrows glide by themselves. Anchor: .at.mid (on the top row of rays).
 */
export function lightRays(L, { length = 5, lampR = .8, globeR = 1.5, rows = [-.7, -.35, 0, .35, .7], perRow = 3, arrow = .62, speed = .5 } = {}) {
  const g = group(); g.name = 'light-rays';
  const start = lampR + .25;
  const uni = (beam) => ({ uColor: { value: C(beam ? '#ffd58a' : '#ffe6a6') }, uAmount: { value: 1 }, uStart: { value: start }, uLength: { value: length }, uRadius: { value: globeR }, uBeam: { value: beam } });
  const shader = (beam, more) => new THREE.ShaderMaterial({ uniforms: uni(beam), vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, transparent: true, depthWrite: false, ...more });

  const beamGeo = cached(`l2-beam${length}-${globeR}`, () => new THREE.CylinderGeometry(globeR, globeR, length - start, 48, 1, true).rotateZ(-Math.PI / 2).translate((length + start) / 2, 0, 0));
  const beam = new THREE.Mesh(beamGeo, shader(.085, { side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.renderOrder = 1; g.add(beam);

  const head = arrow * .3, w = .017;
  const geo = cached(`l2-ray${arrow}`, () => mergeGeometries([
    new THREE.CylinderGeometry(w, w, arrow - head, 8).rotateZ(-Math.PI / 2).translate((arrow - head) / 2, 0, 0),
    new THREE.ConeGeometry(w * 3.6, head, 14).rotateZ(-Math.PI / 2).translate(arrow - head / 2, 0, 0)]));
  const n = rows.length * perRow, arrows = new THREE.InstancedMesh(geo, shader(0), n);
  arrows.frustumCulled = false; arrows.renderOrder = 2; g.add(arrows);
  const m = new THREE.Matrix4(), span = [];
  for (const row of rows) {
    const y = row * globeR, from = start - .1, to = length - Math.sqrt(globeR * globeR - y * y) - arrow + .05;
    for (let i = 0; i < perRow; i++) span.push({ y, from, to, phase: i / perRow + Math.abs(row) * .37 });
  }
  const place = (t) => {
    span.forEach((s, i) => { const u = (s.phase + t * speed / (s.to - s.from)) % 1; arrows.setMatrixAt(i, m.makeTranslation(lerp(s.from, s.to, u), s.y, 0)); });
    arrows.instanceMatrix.needsUpdate = true;
  };
  place(0);
  g.amount = 1;
  L.anim(g, (t) => {
    beam.material.uniforms.uAmount.value = arrows.material.uniforms.uAmount.value = g.amount;
    beam.visible = arrows.visible = g.amount > .003;
    if (arrows.visible) place(t * (.3 + .7 * L.motion));
  });
  g.at = { mid: anchor(g, [(start + length - globeR) / 2, rows[rows.length - 1] * globeR, 0]) };
  return g;
}

/* ------------------------------------------------------------------ dial of hours */
/**
 * A dial of 24 hours around the globe, lying in the plane y = 0 and centred on the origin. Midnight (0) is at +X,
 * the hours run anticlockwise seen from above, so noon is at −X: the side of the lamp. The numerals read upright
 * for a camera that looks down with −Z at the top of the picture. opts: rIn, rOut. The numerals are written with
 * L.num in the font of the language (role "l2"; wait for fontReady('l2', 800) before calling).
 * Anchors: .at = { noon, midnight, sunrise, sunset } on the outer rim; .hour(h, out) gives a point on the middle of the ring.
 */
export function hourDial(L, { rIn = 1.95, rOut = 2.68 } = {}) {
  const g = group(); g.name = 'hour-dial';
  const S = 1024, c0 = S / 2, k = c0 / rOut, ri = rIn * k, ro = c0;
  const day = C('#ffe9a6'), night = C('#2b3977'), dusk = C('#f7a981'), ink = '#27324d', pale = '#eef2ff';
  // how much of the day a given hour has: 1 from 7 to 17, 0 from 19 to 5, a soft change at sunrise and sunset
  const light = (h) => smooth(-1, 1, 6 - Math.abs(h - 12));
  const tex = canvasTex(S, S, (c) => {
    const N = 288, col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const d = light((i + .5) / N * 24), a0 = -(i / N) * TAU, a1 = -((i + 1) / N) * TAU - .004;
      col.copy(night).lerp(day, d).lerp(dusk, 4 * d * (1 - d) * .55);
      c.fillStyle = '#' + col.getHexString();
      c.beginPath(); c.arc(c0, c0, ro + 2, a0, a1, true); c.arc(c0, c0, ri - 2, a1, a0, false); c.closePath(); c.fill();
    }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineCap = 'round';
    for (let h = 0; h < 24; h++) {
      const a = h / 24 * TAU, cx = Math.cos(a), cy = -Math.sin(a), main = h % 6 === 0, tone = light(h) > .3 ? ink : pale;
      c.strokeStyle = tone; c.globalAlpha = main ? .95 : .6; c.lineWidth = main ? 6 : 4;
      const t0 = ri + 9, t1 = ri + (main ? 30 : h % 2 ? 24 : 18);
      c.beginPath(); c.moveTo(c0 + cx * t0, c0 + cy * t0); c.lineTo(c0 + cx * t1, c0 + cy * t1); c.stroke();
      if (h % 2) continue;
      c.globalAlpha = 1; c.fillStyle = tone;
      c.font = `${main ? 800 : 700} ${main ? 58 : 44}px ${fontFamily('l2')}`;
      const rm = ri + (ro - ri) * .62;
      c.fillText(L.num(h), c0 + cx * rm, c0 + cy * rm + 3);
    }
    c.globalAlpha = 1;
  });
  const ring = cached(`l2-dial${rIn}-${rOut}`, () => new THREE.RingGeometry(rIn, rOut, 128, 1).rotateX(-Math.PI / 2));
  mesh(ring, L.mat('glow', { color: '#ffffff', map: tex, side: THREE.DoubleSide }), { parent: g, cast: false, receive: false });
  // a slim white rim gives the flat ring an edge
  const rim = L.mat('glow', { color: '#ffffff' });
  for (const r of [rIn, rOut]) mesh(cached('l2-dial-rim' + r, () => new THREE.TorusGeometry(r, .022, 8, 128).rotateX(Math.PI / 2)), rim, { parent: g, cast: false, receive: false });
  const rm = (rIn + rOut) / 2;
  g.hour = (h, out = new THREE.Vector3()) => out.set(Math.cos(h / 24 * TAU) * rm, 0, -Math.sin(h / 24 * TAU) * rm);
  const rim0 = (h) => g.hour(h).multiplyScalar(rOut / rm).toArray();
  g.at = { midnight: anchor(g, rim0(0)), sunrise: anchor(g, rim0(6)), noon: anchor(g, rim0(12)), sunset: anchor(g, rim0(18)) };
  return g;
}

/* ------------------------------------------------------------------ arrow of the spin */
/**
 * A curved arrow in the plane y = 0 around the Y axis, pointing anticlockwise seen from above (the way the Earth
 * turns seen from above the North Pole). opts: r, arc (degrees), from (degrees, where the tail is; 0 = +X), tube, color.
 * Anchors: .at = { head, mid }.
 */
export function turnArrow(L, { r = .6, arc = 250, from = 50, tube = .04, color = '#ffffff' } = {}) {
  const g = group(); g.name = 'turn-arrow';
  const m = L.mat('glow', { color }), a1 = arc * RAD;
  const at = (a, out = new THREE.Vector3()) => out.set(Math.cos(a) * r, 0, -Math.sin(a) * r);
  const turned = group(g); turned.rotation.y = from * RAD;
  const geo = cached(`l2-turn${r}-${arc}-${tube}`, () => {
    const curve = new THREE.Curve(); curve.getPoint = (t, out = new THREE.Vector3()) => at(t * a1, out);
    const len = tube * 7, tip = new THREE.ConeGeometry(tube * 3, len, 20);
    const dir = new THREE.Vector3(-Math.sin(a1), 0, -Math.cos(a1));
    tip.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir)).translate(...at(a1).addScaledVector(dir, len * .4).toArray());
    return mergeGeometries([new THREE.TubeGeometry(curve, 72, tube, 10, false), tip, new THREE.SphereGeometry(tube, 10, 8).translate(r, 0, 0)]);
  });
  mesh(geo, m, { parent: turned, cast: false, receive: false });
  g.at = { head: anchor(turned, at(a1).toArray()), mid: anchor(turned, at(a1 * .62).toArray()) };
  return g;
}

/* ------------------------------------------------------------------ circles of latitude */
const fadeTex = () => cached('l2-fade', () => canvasTex(128, 4, (c) => {
  const gr = c.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
  c.fillStyle = gr; c.fillRect(0, 0, 128, 4);
}));

/**
 * A circle of latitude on a globe of radius r centred on the origin with its axis along Y: the returned group is the
 * still circle; .rider is a second group with a marker and its fading trail, to be added to the turning surface
 * (the trail spans the same angle on every circle, so its length shows how fast the marker travels).
 * opts: r, lat, lon (of the marker, degrees), color, trail (degrees), count (markers spread evenly round the circle,
 * so that one is always on the near side), lit = earth.lit. Anchor: .rider.marker (the first marker).
 */
export function latitudeRing(L, { r = 1.5, lat = 0, lon = 0, color = '#ff6b4a', trail = 60, marker = .08, count = 1, lit } = {}) {
  const g = group(); g.name = 'latitude-ring';
  const y = r * Math.sin(lat * RAD), rr = r * Math.cos(lat * RAD) + .014;
  const line = L.mat('glow', { color });
  mesh(cached(`l2-lat${rr}`, () => new THREE.TorusGeometry(rr, .017, 8, 128).rotateX(Math.PI / 2)), line, { parent: g, pos: [0, y, 0], cast: false, receive: false });
  const rider = g.rider = group(); rider.name = 'latitude-rider';
  const tailGeo = cached(`l2-trail${rr}-${trail}`, () => new THREE.TorusGeometry(rr + .004, .036, 8, 64, trail * RAD).rotateX(-Math.PI / 2));
  const tailMat = L.mat('glow', { color, map: fadeTex(), opacity: .98 }), markerMat = lit ? lit(color, .8) : line;
  for (let i = 0; i < count; i++) {
    const at = lon + i * 360 / count;
    const tail = mesh(tailGeo, tailMat, { parent: rider, pos: [0, y, 0], rot: [0, (at - trail) * RAD, 0], cast: false, receive: false });
    tail.renderOrder = 3;
    const m = mesh(ball(24), markerMat, { parent: rider, scale: marker, cast: false, receive: false });
    latLon(lat, at, r + marker * .55, m.position);
    if (!i) rider.marker = m;
  }
  return g;
}

/** A thin line along the meridian `lon` from latitude lat0 to lat1 on a globe of radius r (centre at the origin). */
export function meridianSpoke(L, { r = 1.5, lon = 0, lat0 = 0, lat1 = 90, color = '#ffffff', opacity = .75, tube = .011 } = {}) {
  const curve = new THREE.Curve(); curve.getPoint = (t, out = new THREE.Vector3()) => latLon(lerp(lat0, lat1, t), lon, r + .016, out);
  const m = mesh(new THREE.TubeGeometry(curve, 48, tube, 6, false), L.mat('glow', { color, opacity }), { cast: false, receive: false });
  m.name = 'meridian-spoke';
  return m;
}

/**
 * The hand of the Earth's clock, to be put on the turning surface of a globe of radius r (centre at the origin,
 * axis along Y): a line down the meridian from the place (lat, lon) to the equator and a pointer from there out to
 * the radius `reach`, where the dial of hours begins. It reads the time when the axis stands upright.
 */
export function clockHand(L, { r = 1.5, lat = 45, lon = 0, reach = 1.9, color = '#ff5e4f' } = {}) {
  const g = group(); g.name = 'clock-hand';
  const m = L.mat('glow', { color });
  g.add(meridianSpoke(L, { r, lon, lat0: 0, lat1: lat - 3, color, opacity: 1, tube: .016 }));
  const len = reach - r, tip = .16;
  const geo = cached(`l2-hand${len}`, () => mergeGeometries([
    new THREE.CylinderGeometry(.016, .016, len - tip, 8).rotateZ(-Math.PI / 2).translate((len - tip) / 2, 0, 0),
    new THREE.ConeGeometry(.06, tip, 14).rotateZ(-Math.PI / 2).translate(len - tip / 2, 0, 0)]));
  const pointer = mesh(geo, m, { parent: g, cast: false, receive: false });
  latLon(0, lon, r + .016, pointer.position); pointer.rotation.y = lon * RAD;
  return g;
}
