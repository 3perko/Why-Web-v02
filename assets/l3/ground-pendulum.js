// Level 3 Assets of the pendulum hall: Foucault's pendulum, the ring of pegs it knocks over, the polished floor
// with its graduated circle, the marks of the plane of swing, and the dark hall around them.
// Units: metres. The floor is y = 0 and the pendulum hangs over the origin. Angles on the floor are measured from
// +X towards +Z, which is clockwise when seen from above.
import * as THREE from 'three';
import { TAU, RAD, clamp, rng, cached, canvasTex, glowTex } from '../shared/util.js';
import { group, mesh, anchor, lathe, ball } from '../shared/shapes.js';

/* ------------------------------------------------------------------ the pendulum */
/**
 * A brass bob on a long steel wire. length = pivot to the centre of the bob (Foucault's wire in the Panthéon:
 * 67 m), clearance = height of the stylus tip above the floor at rest. The bob is 0.24 m across (museum pendulums
 * carry bobs of 0.2–0.4 m). .swing(x, z) puts the bob over the floor point (x, z): it moves on the sphere around
 * the pivot, so it rises a little at the ends. .at.bob and .at.tip are anchors.
 */
export function pendulum(L, { length = 67, clearance = .035 } = {}) {
  const g = group(); g.name = 'pendulum';
  const R = .12, DROP = .215;                                           // radius of the bob, centre to stylus tip
  const arm = group(g, [0, length + DROP + clearance, 0]);              // hangs from the pivot; its −Y axis is the wire
  const brass = L.mat('brass', { rough: .17 }), dark = L.mat('brass', { color: '#8d6f38', rough: .34 });
  const bob = group(arm, [0, -length, 0]);
  const body = cached('l3-pendulum-bob', () => {
    const pts = [[0, -DROP], [.004, -DROP + .004], [.011, -.165], [.02, -.135], [.034, -.118]];
    for (let i = 3; i <= 21; i++) { const a = i / 24 * Math.PI; pts.push([Math.sin(a) * R, -Math.cos(a) * R]); }
    pts.push([.036, .118], [.027, .128]);
    return lathe(pts, 56, 90);
  });
  mesh(body, brass, { parent: bob });
  mesh(cached('l3-pendulum-collar', () => lathe([[.026, .122], [.03, .128], [.03, .15], [.024, .156], [.016, .16], [.016, .2], [.022, .204], [.022, .222], [.012, .228], [.007, .25], [.0045, .3]], 28, 40)), dark, { parent: bob });
  mesh(cached('l3-pendulum-band', () => new THREE.TorusGeometry(R + .001, .006, 10, 64)), dark, { parent: bob, rot: [Math.PI / 2, 0, 0] });
  // the wire: 4 mm thick here so that it stays visible (the real one measured 1.4 mm)
  const wire = mesh(cached('l3-pendulum-wire', () => new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, -.5, 0)),
    L.mat('steel', { color: '#d9dde4', rough: .35, emissive: '#6a6458', emissiveIntensity: .22 }), { parent: arm, scale: [.002, length - .28, .002], cast: false, receive: false });
  wire.frustumCulled = false;
  g.at = { bob: anchor(bob, [0, 0, 0]), tip: anchor(bob, [0, -DROP, 0]), top: anchor(bob, [0, .45, 0]) };
  g.length = length; g.reach = R;
  const down = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3();
  g.swing = (x, z) => {
    const s2 = x * x + z * z;
    dir.set(x, -Math.sqrt(Math.max(length * length - s2, 0)), z).divideScalar(length);
    arm.quaternion.setFromUnitVectors(down, dir);
    return g;
  };
  return g.swing(0, 0);
}

/* ------------------------------------------------------------------ the pegs */
const PEG_H = .15, PEG_R = .013;
/**
 * A ring of small brass pegs standing on the floor. .reset() stands them all up; .strike(x, z, reach) knocks over
 * every standing peg within `reach` of the floor point (x, z), outwards; .lay(i, away) lays peg i down at once;
 * .update(dt) plays the falls. .angles[i] = place of peg i on the ring, .down = how many lie.
 * mirror: a second mesh that shows the same pegs (for the reflection under the floor).
 */
export function pegRing(L, { count = 72, radius = 1.52 } = {}) {
  const geo = cached('l3-peg', () => lathe([[0, 0], [PEG_R * 1.25, 0], [PEG_R * 1.3, .006], [PEG_R, .016], [PEG_R * .8, PEG_H * .6], [PEG_R * 1.05, PEG_H - .022], [PEG_R * 1.1, PEG_H - .01], [PEG_R * .6, PEG_H], [0, PEG_H]], 14, 30));
  const mat = L.mat('brass', { color: '#d8b56a', rough: .22 });
  const pegs = new THREE.InstancedMesh(geo, mat, count); pegs.name = 'pegs';
  pegs.castShadow = true; pegs.receiveShadow = false; pegs.frustumCulled = false;
  pegs.mirror = new THREE.InstancedMesh(geo, mat, count); pegs.mirror.instanceMatrix = pegs.instanceMatrix;
  pegs.mirror.frustumCulled = false; pegs.mirror.castShadow = false; pegs.mirror.receiveShadow = false;
  const angles = pegs.angles = Float32Array.from({ length: count }, (_, i) => i / count * TAU);
  const clock = new Float32Array(count).fill(-1), away = new Float32Array(count), jitter = Float32Array.from({ length: count }, (_, i) => ((i * 7919) % 13) / 13 - .5);
  const o = new THREE.Object3D(), axis = new THREE.Vector3(), FALL = .34, SETTLE = .3;
  pegs.radius = radius; pegs.count = count; pegs.down = 0;
  const place = (i) => {
    const t = clock[i], a = angles[i];
    let tilt = 0;
    if (t >= 0) {
      const k = clamp(t / FALL);
      tilt = Math.PI / 2 * k * k;
      if (t > FALL) tilt -= .16 * Math.sin(Math.PI * clamp((t - FALL) / SETTLE)) * (1 - clamp((t - FALL) / SETTLE));      // one small bounce
    } else if (t < -1) tilt = Math.PI / 2 * clamp(-t - 1);              // standing up again: clock runs from −2 to −1
    const slide = (tilt / (Math.PI / 2)) * .05, dx = Math.cos(away[i]), dz = Math.sin(away[i]);
    o.position.set(Math.cos(a) * radius + dx * slide, Math.sin(tilt) * PEG_R, Math.sin(a) * radius + dz * slide);
    axis.set(dz, 0, -dx);                                               // horizontal, at right angles to the direction of the fall
    o.quaternion.setFromAxisAngle(axis, -tilt);
    o.updateMatrix(); pegs.setMatrixAt(i, o.matrix);
  };
  pegs.reset = (rise = false) => {
    for (let i = 0; i < count; i++) { clock[i] = !rise ? -1 : clock[i] >= 0 ? -2 : clock[i]; place(i); }
    pegs.down = 0; pegs.instanceMatrix.needsUpdate = true;
    return pegs;
  };
  pegs.lay = (i, dir) => { if (clock[i] < 0) pegs.down++; clock[i] = FALL + SETTLE; away[i] = dir + jitter[i] * .5; place(i); pegs.instanceMatrix.needsUpdate = true; };
  pegs.strike = (x, z, reach) => {
    for (let i = 0; i < count; i++) {
      if (clock[i] !== -1) continue;
      const px = Math.cos(angles[i]) * radius - x, pz = Math.sin(angles[i]) * radius - z;
      if (px * px + pz * pz < reach * reach) {
        // pushed over by a bob that travels outwards: the peg falls away from the middle, a little to the side it was hit on
        const side = (pz * Math.cos(angles[i]) - px * Math.sin(angles[i])) / reach;
        clock[i] = 0; away[i] = angles[i] + side * .7 + jitter[i] * .3; pegs.down++;
      }
    }
  };
  pegs.update = (dt) => {
    let moved = false;
    for (let i = 0; i < count; i++) {
      const t = clock[i];
      if (t >= 0 && t < FALL + SETTLE) { clock[i] = Math.min(t + dt, FALL + SETTLE); place(i); moved = true; }
      else if (t < -1) { clock[i] = Math.min(t + dt * 2.2, -1); place(i); moved = true; }
    }
    if (moved) pegs.instanceMatrix.needsUpdate = true;
  };
  return pegs.reset();
}

/* ------------------------------------------------------------------ the floor */
// A lit material becomes a polished floor: the steeper the glance, the more it lets the mirrored hall below show through.
function polished(base, { facing = .95, grazing = .6 } = {}) {
  const m = base.clone();
  m.transparent = true;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float glance = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.5);
      diffuseColor.a = mix(mix(${facing.toFixed(3)}, ${grazing.toFixed(3)}, glance), 1.0, metalnessFactor);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `polished-${facing}-${grazing}`;
  return m;
}

const DISC = 2.45;                                                       // radius of the graduated disc in metres
function discTextures() {
  const S = 2048, px = (m) => m / DISC * S / 2, rnd = rng(19);
  const paint = (g, brass, stone, inlay, grain) => {
    g.fillStyle = stone; g.fillRect(0, 0, S, S);
    grain(g);
    g.translate(S / 2, S / 2);
    // an eight-pointed star of slightly lighter stone, and the circle the pegs stand on
    g.fillStyle = inlay;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU, long = i % 2 ? .78 : 1.28, w = .13;
      g.beginPath(); g.moveTo(Math.cos(a) * px(long), Math.sin(a) * px(long));
      g.lineTo(Math.cos(a + Math.PI / 2) * px(w), Math.sin(a + Math.PI / 2) * px(w)); g.lineTo(Math.cos(a - Math.PI / 2) * px(w), Math.sin(a - Math.PI / 2) * px(w)); g.closePath(); g.fill();
    }
    g.strokeStyle = inlay; g.lineWidth = px(.05); g.beginPath(); g.arc(0, 0, px(1.52), 0, TAU); g.stroke();
    // the graduated circle in brass: a tick for every degree, longer every 5° and 10°
    g.strokeStyle = brass; g.fillStyle = brass;
    g.lineWidth = px(.012); g.beginPath(); g.arc(0, 0, px(1.8), 0, TAU); g.stroke();
    g.lineWidth = px(.03); g.beginPath(); g.arc(0, 0, px(2.02), 0, TAU); g.stroke();
    g.lineWidth = px(.008); g.beginPath(); g.arc(0, 0, px(2.3), 0, TAU); g.stroke();
    for (let d = 0; d < 360; d++) {
      const a = d * RAD, r0 = px(1.8), r1 = px(d % 10 === 0 ? 1.98 : d % 5 === 0 ? 1.92 : 1.865);
      g.lineWidth = px(d % 10 === 0 ? .011 : .006);
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
    }
    for (let d = 0; d < 360; d += 30) { const a = d * RAD; g.beginPath(); g.arc(Math.cos(a) * px(2.16), Math.sin(a) * px(2.16), px(d % 90 === 0 ? .034 : .02), 0, TAU); g.fill(); }
    g.beginPath(); g.arc(0, 0, px(.045), 0, TAU); g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
  const veins = (light, alpha) => (g) => {
    for (let i = 0; i < 260; i++) {
      let x = rnd() * S, y = rnd() * S, a = rnd() * TAU;
      g.strokeStyle = `rgba(${light}, ${(alpha * (.2 + rnd() * .8)).toFixed(3)})`; g.lineWidth = .6 + rnd() * 2.2;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 14; k++) { a += (rnd() - .5) * .9; x += Math.cos(a) * 38; y += Math.sin(a) * 38; g.lineTo(x, y); }
      g.stroke();
    }
  };
  const map = canvasTex(S, S, (g) => paint(g, '#c9a45c', '#15171b', '#1e2126', veins('150, 160, 175', .1)));
  // green = roughness, blue = metalness
  const orm = canvasTex(S, S, (g) => paint(g, 'rgb(0, 66, 255)', 'rgb(0, 150, 0)', 'rgb(0, 168, 0)', veins('0, 200, 0', .22)), { srgb: false });
  return { map, orm };
}
function tileTexture() {
  return cached('l3-hall-tiles', () => {
    const S = 1024, rnd = rng(5), tones = ['#131417', '#191b1f'];
    const t = canvasTex(S, S, (g) => {
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = tones[(i + j) % 2]; g.fillRect(i * S / 2, j * S / 2, S / 2, S / 2); }
      for (let i = 0; i < 160; i++) {
        let x = rnd() * S, y = rnd() * S, a = rnd() * TAU;
        g.strokeStyle = `rgba(150, 158, 172, ${(.02 + rnd() * .06).toFixed(3)})`; g.lineWidth = .6 + rnd() * 2;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 10; k++) { a += (rnd() - .5) * .9; x += Math.cos(a) * 30; y += Math.sin(a) * 30; g.lineTo(x, y); }
        g.stroke();
      }
      g.strokeStyle = 'rgba(70, 74, 84, .55)'; g.lineWidth = 3;
      for (const p of [0, S / 2]) { g.beginPath(); g.moveTo(p + 1.5, 0); g.lineTo(p + 1.5, S); g.moveTo(0, p + 1.5); g.lineTo(S, p + 1.5); g.stroke(); }
    }, { repeat: true });
    return t;
  });
}

/**
 * The polished stone floor of the hall: a disc with a graduated brass circle (a tick per degree) under the
 * pendulum, and dark tiles around it out to `reach` metres. It is slightly see-through at a glance, so whatever
 * is built mirrored below y = 0 appears as its reflection.
 */
export function hallFloor(L, { reach = 70 } = {}) {
  const g = group(); g.name = 'hall-floor';
  const { map, orm } = cached('l3-hall-disc', discTextures);
  // The stone is kept matt for the lights (the mirrored hall below supplies the reflections, and a second, blurred
  // set from the environment map would contradict them); only the brass inlay answers the environment.
  const inner = polished(L.mat('floor', { map, color: '#ffffff', rough: 1, metal: 1, bump: .05, rep: 1 }));
  inner.roughnessMap = inner.metalnessMap = orm;
  mesh(cached('l3-hall-disc-geo', () => new THREE.CircleGeometry(DISC, 128).rotateX(-Math.PI / 2)), inner, { parent: g, cast: false }).renderOrder = 1;
  const tiles = polished(L.mat('floor', { map: tileTexture(), color: '#ffffff', rough: .62, bump: .05, rep: 1 }));
  tiles.vertexColors = true; tiles.envMapIntensity = .35;
  mesh(cached(`l3-hall-tiles-geo-${reach}`, () => {
    // rings crowd towards the middle, and the floor darkens away from the pendulum as if lit from above it
    const geo = new THREE.RingGeometry(DISC, reach, 128, 40).rotateX(-Math.PI / 2), p = geo.attributes.position, uv = geo.attributes.uv;
    const tint = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const r0 = Math.hypot(p.getX(i), p.getZ(i)), r = DISC + (reach - DISC) * Math.max((r0 - DISC) / (reach - DISC), 0) ** 2.4, k = r / r0;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
      uv.setXY(i, p.getX(i) / 2.6 + .25, p.getZ(i) / 2.6 + .25);
      tint.fill(.3 + .7 * Math.exp(-(((r - DISC) / 7.5) ** 2)), i * 3, i * 3 + 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    return geo;
  }), tiles, { parent: g, cast: false }).renderOrder = 1;
  g.radius = DISC;
  return g;
}

/* ------------------------------------------------------------------ the marks of the swing */
/**
 * What makes the turning readable: a glowing line across the floor along the present plane of swing, a faint line
 * where the swing started, and thin arcs between them at both ends. .set(start, now) takes both angles in radians.
 * .at.far and .at.near are anchors at the ends of the glowing line, .at.arc lies on the swept arc.
 */
export function swingMarks(L, { radius = 2.02, colour = '#ffb627' } = {}) {
  const g = group(); g.name = 'swing-marks';
  const bar = cached(`l3-swing-bar-${radius}`, () => new THREE.BoxGeometry(radius * 2, .002, .011));
  const now = group(g, [0, .004, 0]), start = group(g, [0, .003, 0]);
  mesh(bar, L.mat('glow', { color: colour, power: 1.15 }), { parent: now, cast: false, receive: false });
  mesh(bar, L.mat('glow', { color: colour, power: .9, opacity: .26 }), { parent: start, cast: false, receive: false, scale: [1, 1, .7] }).renderOrder = 2;
  const SEG = 360, arcGeo = new THREE.RingGeometry(radius + .045, radius + .062, SEG, 1).rotateX(Math.PI / 2);        // angle grows clockwise seen from above
  const arcMat = L.mat('glow', { color: colour, power: 1, opacity: .7, side: THREE.DoubleSide });
  const arcs = [0, Math.PI].map((turn) => { const a = group(g, [0, .004, 0]); const m = mesh(arcGeo, arcMat, { parent: a, cast: false, receive: false }); m.renderOrder = 2; m.frustumCulled = false; a.userData.turn = turn; return a; });
  g.at = { far: anchor(now, [radius, 0, 0]), near: anchor(now, [-radius, 0, 0]), arc: anchor(g, [0, 0, 0]) };
  g.radius = radius;
  g.set = (from, to) => {
    now.rotation.y = -to; start.rotation.y = -from;
    const sweep = to - from, n = Math.min(SEG, Math.round(Math.abs(sweep) / TAU * SEG));
    arcGeo.setDrawRange(0, n * 6);
    for (const a of arcs) { a.rotation.y = -(from + a.userData.turn); a.scale.z = sweep >= 0 ? 1 : -1; }
    const mid = from + sweep / 2 + Math.PI;
    g.at.arc.position.set(Math.cos(mid) * (radius + .05), 0, Math.sin(mid) * (radius + .05));
    return g;
  };
  return g.set(0, 0);
}

/* ------------------------------------------------------------------ the hall */
/**
 * The dark hall around the pendulum: a ring of stone columns carrying a cornice, each with a small lamp whose
 * light is painted onto its column, and behind them a wall of arched niches. Height 0 is the floor.
 * Build a second one inside a group with scale.y = −1 to get its reflection (there without the cornice, which
 * the lights of the scene would strike from the wrong side).
 */
export function colonnade(L, { count = 20, radius = 24, height = 15, lamp = 3.6, cornice = true } = {}) {
  const g = group(); g.name = 'colonnade';
  // each lamp lights the side of its column that faces the middle of the hall: painted into an emissive map
  const lit = cached(`l3-column-glow-${height}-${lamp}`, () => canvasTex(256, 512, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 256, 512);
    for (const shift of [-256, 0, 256]) {                                // the map wraps round the column
      const y = 512 * (1 - lamp / height), q = c.createRadialGradient(192 + shift, y, 0, 192 + shift, y, 84);
      q.addColorStop(0, 'rgba(255, 196, 132, 1)'); q.addColorStop(.22, 'rgba(255, 178, 110, .5)'); q.addColorStop(.55, 'rgba(255, 160, 96, .15)'); q.addColorStop(1, 'rgba(255, 150, 90, 0)');
      c.save(); c.translate(0, y); c.scale(1, 1.9); c.translate(0, -y); c.fillStyle = q; c.fillRect(shift, y - 260, 512, 520); c.restore();
    }
  }));
  const stone = L.mat('stone', { color: '#5f5c58', rough: .8, rep: 3 }).clone();
  stone.emissive.set('#ffffff'); stone.emissiveMap = lit; stone.emissiveIntensity = 2;
  const w = height / 15, shaft = cached(`l3-column-${height}`, () => {
    const geo = lathe([[1.02 * w, 0], [1.02 * w, .3], [.86 * w, .42], [.8 * w, .7], [.74 * w, .86], [.72 * w, height * .5], [.64 * w, height - 1.1], [.66 * w, height - .92], [.8 * w, height - .74], [.94 * w, height - .44], [.98 * w, height - .4], [.98 * w, height]], 32, 90);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setY(i, p.getY(i) / height);    // v = height, so that the glow sits at the lamp
    return geo;
  });
  const cols = new THREE.InstancedMesh(shaft, stone, count), o = new THREE.Object3D();
  const lampGeo = ball(16), lampMat = L.mat('glow', { color: '#ffc98a', power: 3.4 }), reach = radius - .76 * w - .12;
  for (let i = 0; i < count; i++) {
    const a = (i + .5) / count * TAU;
    o.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius); o.rotation.y = -a; o.updateMatrix(); cols.setMatrixAt(i, o.matrix);
    mesh(lampGeo, lampMat, { parent: g, pos: [Math.cos(a) * reach, lamp, Math.sin(a) * reach], scale: .09, cast: false, receive: false });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(2), color: '#ff9d4a', transparent: true, opacity: .42, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(Math.cos(a) * (reach - .04), lamp, Math.sin(a) * (reach - .04)); halo.scale.setScalar(3.2); halo.renderOrder = 3; g.add(halo);
  }
  cols.castShadow = false; cols.receiveShadow = false; cols.frustumCulled = false; g.add(cols);
  // behind the columns a wall of dark niches, washed from below by the lamps: one bay between every two columns
  const bays = cached('l3-hall-bays', () => canvasTex(512, 1024, (c) => {
    const wash = c.createLinearGradient(0, 1024, 0, 0);
    wash.addColorStop(0, '#3c3028'); wash.addColorStop(.22, '#5a4634'); wash.addColorStop(.55, '#2c241d'); wash.addColorStop(1, '#0c0a09');
    c.fillStyle = wash; c.fillRect(0, 0, 512, 1024);
    c.fillStyle = 'rgba(0, 0, 0, .82)';                                  // the niche: a tall arch
    c.beginPath(); c.moveTo(118, 1024); c.lineTo(118, 470); c.arc(256, 470, 138, Math.PI, 0); c.lineTo(394, 1024); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255, 190, 130, .16)'; c.lineWidth = 10;        // its moulding catches the light
    c.beginPath(); c.moveTo(108, 1024); c.lineTo(108, 470); c.arc(256, 470, 148, Math.PI, 0); c.lineTo(404, 1024); c.stroke();
    c.fillStyle = 'rgba(255, 200, 150, .07)'; c.fillRect(0, 250, 512, 16); c.fillRect(0, 1004, 512, 20);
  }, { repeat: true }));
  const wall = L.mat('stone', { color: '#262422', rough: .9, rep: 8, side: THREE.BackSide }).clone();
  const wash = bays.clone(); wash.repeat.set(count, 1); wash.offset.x = .5; wash.needsUpdate = true;
  wall.emissive.set('#ffffff'); wall.emissiveMap = wash; wall.emissiveIntensity = .8;
  mesh(cached(`l3-hall-wall-${radius}-${height}`, () => new THREE.CylinderGeometry(radius + 7, radius + 7, height + 2.3, 120, 1, true).translate(0, (height + 2.3) / 2, 0)), wall, { parent: g, cast: false, receive: false });
  const band = L.mat('stone', { color: '#5f5c58', rough: .8, rep: 6, side: THREE.DoubleSide });
  if (cornice) mesh(cached(`l3-cornice-${radius}`, () => lathe([[radius - 1.25, 0], [radius - 1.3, .25], [radius - 1.1, .4], [radius - 1.1, 1.5], [radius - 1.5, 1.75], [radius - 1.6, 2.1], [radius - 1.6, 2.3]], 96, 40)), band, { parent: g, pos: [0, height, 0], cast: false, receive: false });
  return g;
}
