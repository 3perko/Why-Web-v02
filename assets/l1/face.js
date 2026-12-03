// Level 1: a face that makes any round thing alive. Big glossy eyes, cheeks, a mouth that follows the mood,
// blinking, a glance towards the pointer, and a mouth that moves while the Narration speaks.
// The face sits on a sphere of radius r around the origin of the returned group and looks along +Z.
import * as THREE from 'three';
import { ball, mesh, group } from '../shared/shapes.js';
import { cached, canvasTex, rng } from '../shared/util.js';

// the front of a THREE sphere is at u = 0.25, so the eye is painted into the left half of the texture
const eyeTex = () => cached('l1-eye', () => canvasTex(512, 256, (g) => {
  g.fillStyle = '#2a1848'; g.fillRect(0, 0, 512, 256);
  const iris = g.createLinearGradient(0, 30, 0, 236);
  iris.addColorStop(0, '#23133f'); iris.addColorStop(.55, '#4a2a8c'); iris.addColorStop(1, '#a070f0');
  g.fillStyle = iris; g.beginPath(); g.ellipse(128, 128, 112, 118, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,170,220,.55)'; g.beginPath(); g.ellipse(128, 206, 58, 22, 0, 0, 7); g.fill();      // warm reflection below
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(92, 78, 34, 38, -.3, 0, 7); g.fill();                    // big highlight
  g.beginPath(); g.ellipse(166, 168, 13, 14, 0, 0, 7); g.fill();                                              // small highlight
}));

const MOODS = {
  //            left eye, right eye (as seen by the viewer), mouth
  smile: ['open', 'open', 'arc'],
  happy: ['up', 'up', 'open'],
  surprised: ['wide', 'wide', 'o'],
  sleepy: ['down', 'down', 'small'],
  half: ['open', 'down', 'arc'],          // one eye in daylight, one asleep: the Earth, half lit
  wink: ['open', 'up', 'open'],
};

/**
 * opts: r (radius of the head), size (scale of the features), spread (half the angle between the eyes, radians),
 * eyeY, mouthY (angles above the middle, radians), cheek (colour or false), mood, talks (mouth follows the Narration),
 * keyline (colour or false): a pale rim behind the dark lines, for a face that must also read on a dark ground.
 * Returns a group with .setMood(name), .mood, .look(x, y) and .talks.
 */
export function face(L, { r = 1, size = 1, spread = .4, eyeY = .16, mouthY = -.24, cheek = '#ff9aa8', mood = 'smile', talks = true, keyline = false, seed = 1 } = {}) {
  const g = group(); g.name = 'face';
  const e = .17 * size * r, dark = L.mat('glow', { color: '#34204f', outline: false });
  const eyeMat = L.mat('glow', { color: '#ffffff', map: eyeTex(), outline: false });
  const rim = keyline ? L.mat('glow', { color: keyline, outline: false }) : null;
  const put = (o, yaw, pitch, lift = 0) => {
    const R = r + lift;
    o.position.set(Math.sin(yaw) * Math.cos(pitch) * R, Math.sin(pitch) * R, Math.cos(yaw) * Math.cos(pitch) * R);
    o.rotation.order = 'YXZ'; o.rotation.set(-pitch, yaw, 0);
    g.add(o); return o;
  };
  const arcGeo = (rad, tube) => cached(`l1-arc${rad.toFixed(3)}-${tube.toFixed(3)}`, () => new THREE.TorusGeometry(rad, tube, 10, 24, Math.PI));
  const arc = (rad, tube, parent) => {                       // a half ring "∩" with round ends
    const a = group(parent);
    mesh(arcGeo(rad, tube), dark, { parent: a, cast: false, receive: false });
    for (const s of [-1, 1]) mesh(ball(12), dark, { parent: a, pos: [s * rad, 0, 0], scale: tube, cast: false, receive: false });
    if (rim) {                                               // the same line, fatter and a little behind
      const w = tube * 1.4, back = -tube * .66;
      mesh(arcGeo(rad, w), rim, { parent: a, pos: [0, 0, back], cast: false, receive: false });
      for (const s of [-1, 1]) mesh(ball(12), rim, { parent: a, pos: [s * rad, 0, back], scale: w, cast: false, receive: false });
    }
    return a;
  };

  const eyes = [-1, 1].map((side) => {
    const holder = put(group(), side * spread, eyeY, e * .08);
    const open = mesh(ball(28), eyeMat, { parent: holder, scale: [e, e * 1.16, e * .5], cast: false, receive: false });
    const closed = arc(e * .78, e * .2, holder); closed.position.z = e * .3;
    return { holder, open, closed, state: 'open' };
  });
  if (cheek) for (const side of [-1, 1]) {
    put(mesh(ball(20), L.mat('plain', { color: cheek, outline: false }), { scale: [e * .95, e * .62, e * .22], cast: false, receive: false }), side * spread * 1.62, eyeY - .27 * size, -e * .1);
  }
  const mouth = put(group(), 0, mouthY, e * .1);
  const smile = arc(e * .95, e * .19, mouth); smile.rotation.z = Math.PI;
  const open = group(mouth);
  mesh(ball(24), L.mat('glow', { color: '#6a1f3f', outline: false }), { parent: open, scale: [e * 1.0, e * .78, e * .3], cast: false, receive: false });
  mesh(ball(16), L.mat('glow', { color: '#ff8fa3', outline: false }), { parent: open, pos: [0, -e * .32, e * .16], scale: [e * .62, e * .36, e * .2], cast: false, receive: false });

  let cur = MOODS[mood] ? mood : 'smile', pop = 0;
  const rand = rng(seed * 77 + 3); let nextBlink = 1.5 + rand() * 3, blink = 0, talk = 0;
  const look = new THREE.Vector2(), lookTo = new THREE.Vector2();
  const applyEye = (eye, st) => {
    eye.state = st;
    eye.open.visible = st === 'open' || st === 'wide';
    eye.closed.visible = !eye.open.visible;
    eye.closed.rotation.z = st === 'down' ? Math.PI : 0;
    eye.closed.position.y = st === 'down' ? e * .3 : -e * .25;
    eye.holder.scale.setScalar(st === 'wide' ? 1.14 : 1);
  };
  g.setMood = (m) => {
    if (!MOODS[m]) return g;
    if (m !== cur) pop = 1;
    cur = m; g.mood = m;
    const [l, rr] = MOODS[m]; applyEye(eyes[0], l); applyEye(eyes[1], rr);
    return g;
  };
  g.look = (x, y) => { lookTo.set(x, y); return g; };
  g.talks = talks;
  g.setMood(cur);

  L.anim(g, (t, dt) => {
    // blinking (only open eyes blink)
    nextBlink -= dt;
    if (nextBlink < 0) { blink = .16; nextBlink = 2.2 + rand() * 3.6; }
    blink = Math.max(0, blink - dt);
    const lid = blink > 0 ? Math.max(.08, Math.abs(blink - .08) / .08) : 1;
    for (const eye of eyes) eye.open.scale.y = e * 1.16 * lid;
    // mouth: speaking wins over the mood
    const speaking = g.talks && L.talking;
    talk += ((speaking ? L.talk : 0) - talk) * Math.min(1, dt * 20);
    const kind = MOODS[cur][2], showOpen = speaking || kind === 'open' || kind === 'o';
    open.visible = showOpen; smile.visible = !showOpen;
    if (speaking) open.scale.set(.72 + talk * .25, .22 + talk * 1.05, 1);
    else if (kind === 'open') open.scale.set(1.15, .95, 1);
    else if (kind === 'o') open.scale.set(.5, .75, 1);
    smile.scale.setScalar(kind === 'small' ? .5 : 1);
    // a little bounce when the mood changes
    pop = Math.max(0, pop - dt * 3.2);
    const s = 1 + Math.sin(pop * Math.PI) * .12 * L.motion;
    // glance towards the pointer, otherwise wander a little
    const p = L.pointer;
    if (p) lookTo.set(p.x * .09, p.y * .07); else lookTo.set(Math.sin(t * .5 + seed) * .03, Math.sin(t * .37 + seed * 2) * .02);
    look.lerp(lookTo, Math.min(1, dt * 4));
    g.rotation.set(-look.y * L.motion, look.x * L.motion, 0);
    g.scale.setScalar(s);
  });
  return g;
}
