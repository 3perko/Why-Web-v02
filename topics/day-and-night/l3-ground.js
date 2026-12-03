// Day and night, level 3, the two places on the ground:
//   "dusk" — a hill above the sea in the evening; the reader lowers the Sun and watches the three twilights (step twilight);
//   "hall" — Foucault's pendulum in a dark exhibition hall; the reader chooses the latitude (step proof).
// No text lives here: Labels, control names and readouts come from the content file by key.
import * as THREE from 'three';
import { group } from '../../assets/shared/shapes.js';
import { RAD, TAU } from '../../assets/shared/util.js';
import { twilight, eveningDome, stars } from '../../assets/l3/ground-sky.js';
import { ranges, hill, bareTree } from '../../assets/l3/ground.js';
import { pendulum, pegRing, hallFloor, swingMarks, colonnade } from '../../assets/l3/ground-pendulum.js';

export default function part(L, places) {
  /* ------------------------------------------------------------ dusk: the hill above the sea */
  const sky = twilight();
  const dusk = places.add('dusk', group(L.scene)); dusk.name = 'dusk';
  const near = [];
  dusk.add(eveningDome(L, sky, dusk, { near }));
  // a few bright stars placed in the western sky (azimuth north of west, elevation, magnitude)
  dusk.add(stars(L, sky, { bright: [[-4, 21, -.6], [27, 13, .1], [-22, 27, .5], [13, 31, .9], [38, 24, 1.2], [-13, 11, 1.3], [3, 16, 1.6], [-31, 15, 1.7], [21, 23, 1.9]] }));
  dusk.add(ranges(L, sky));
  const land = hill(L, sky); dusk.add(land);
  const tree = bareTree(L); tree.position.set(0, land.height(0, 0), 0); tree.rotation.y = .6; dusk.add(tree);
  near.push(land, tree);

  // The camera looks 9° north of west and 9° upwards from just above the summit, past the tree.
  const VIEW = 9 * RAD, EYE = land.height(0, 0) + 1.6, REACH = 22;
  const TARGET = [-4.1, EYE + REACH * Math.tan(9 * RAD), -2.1];
  const duskCam = { pos: [TARGET[0] - Math.sin(VIEW) * REACH, EYE, TARGET[2] + Math.cos(VIEW) * REACH], look: TARGET, fit: .01 };

  // A landscape needs a wider lens than an exhibit: while the dusk is shown, the free part of the screen spans 44°
  // of sky and sea from top to bottom, on every screen. In the hall the lens widens on upright screens only, so
  // that the camera can stay inside the colonnade and still take in the whole circle.
  // The reader's turning of the camera is also held within bounds here: at dusk the eye stays near the horizon, and
  // in the hall it never dips to the floor, below which the mirrored hall is built. The bounds are applied to the
  // camera itself, frame by frame and only while one of these places is shown; limits set on the orbit controls
  // would outlive the place and bend the camera of the next step.
  const SPAN = 44 * RAD, FOV = L.camera.fov, HALL_HALF = .27;            // tangent of half the width of the hall view
  const BOUNDS = { dusk: [84 * RAD, 100 * RAD], hall: [0, 85 * RAD] }, arm = new THREE.Vector3();
  L.anim(L.scene, () => {
    const cam = L.camera, st = L.stage, now = dusk.visible ? 'dusk' : hall.visible ? 'hall' : '';
    let fov = FOV;
    if (now === 'dusk') fov = Math.min(100, 2 * Math.atan(Math.tan(SPAN / 2) * st.h / Math.max(st.free ? st.free.h : st.h, 1)) / RAD);
    else if (now === 'hall' && st.portrait) fov = Math.min(72, Math.max(FOV, 2 * Math.atan(HALL_HALF * st.h / st.w) / RAD));
    if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (!now) return;
    const target = L.controls.target, r = arm.copy(cam.position).sub(target).length() || 1, flat = Math.hypot(arm.x, arm.z);
    const polar = Math.acos(Math.max(-1, Math.min(1, arm.y / r))), want = Math.max(BOUNDS[now][0], Math.min(BOUNDS[now][1], polar));
    if (want !== polar && flat > 1e-6) { const k = Math.sin(want) * r / flat; cam.position.set(target.x + arm.x * k, target.y + Math.cos(want) * r, target.z + arm.z * k); }
  });

  // the Sun's height drives everything: the sky, the light on the land, the stars
  const light = {}, glow = new THREE.Vector3(), mark = new THREE.Vector3();
  let height = -7, sinking = false, shown = NaN;
  const phaseOf = (e) => (e >= 0 ? 'phaseDay' : e >= -6 ? 'phaseCivil' : e >= -12 ? 'phaseNautical' : e >= -18 ? 'phaseAstronomical' : 'phaseNight');
  L.anim(dusk, () => {
    sky.set(height);
    L.envSet(L.duskSky(height, light));
    // the light comes from the Sun, and after sunset from the glow above the place where it went down
    glow.copy(sky.sunDir); glow.y = Math.max(glow.y, .1); L.sunDir.copy(glow.normalize());
  });
  // the Label stands on the Sun while it is up, and on the horizon above it afterwards
  const sunMark = () => mark.set(sky.sunDir.x, Math.max(sky.sunDir.y, 0), sky.sunDir.z).multiplyScalar(5000).setY(mark.y + (sky.sunDir.y > 0 ? EYE : 0));
  // On upright screens the caption of the sunken Sun stands below the horizon, over the dark hillside, so that it
  // does not cover the glow it describes (the stage shortens these offsets there).
  const above = L.label(sunMark, 'sunAltitude', { dx: -64, dy: -78 }), below = L.label(sunMark, 'sunDepression', { dx: -64, dy: -78 });
  L.anim(dusk, () => { const up = L.stage.portrait; above.dx = below.dx = up ? -20 : -64; above.dy = up ? -120 : -78; below.dy = up ? 124 : -78; });

  const twilightStep = { id: 'twilight', cam: duskCam,
    enter() { places.show('dusk', () => {
      L.env('dusk', { dur: 0 });
      L.shadowCenter.set(0, EYE, 0); L.shadowSize = 18;
      height = -7; sinking = false; shown = NaN;
      const range = L.control({ id: 'sun-height', kind: 'range', label: 'sunHeight', min: -20, max: 6, step: .5, value: height,
        show: (v) => L.t('degrees', { deg: L.num(v, 1) }), onInput: (v) => { height = v; if (sinking) { sinking = false; auto.set(false); } } });
      const auto = L.control({ id: 'sun-sink', kind: 'toggle', label: 'sunSink', icon: 'play', value: false,
        onInput: (on) => { sinking = on; if (on && height <= -19.9) height = 6; } });
      const stage = L.readout({ label: 'twilightStage' });
      L.loop((t, dt) => {
        if (sinking) {
          height = Math.max(-20, height - dt * .55);                       // about three quarters of a minute from +6° to −20°
          if (height <= -20) { sinking = false; auto.set(false); }
          range.set(Math.round(height * 2) / 2);
        }
        const step = Math.round(height * 10) / 10;
        if (step !== shown) {
          shown = step;
          const phase = L.t(phaseOf(height)), deg = L.num(Math.abs(step), 1);
          stage.set(phase);
          if (height >= 0) { above.show({ deg, phase }); below.hide(); } else { below.show({ deg, phase }); above.hide(); }
        }
      });
    }); } };

  /* ------------------------------------------------------------ hall: Foucault's pendulum */
  const hall = places.add('hall', group(L.scene)); hall.name = 'hall';
  hall.add(hallFloor(L));
  const bob = pendulum(L), pegs = pegRing(L), marks = swingMarks(L);
  hall.add(bob, pegs, marks, colonnade(L));
  // the polished floor mirrors what stands on it: the same things once more, upside down below the floor
  const mirrored = group(hall); mirrored.scale.y = -1;
  const twin = pendulum(L);
  mirrored.add(twin, pegs.mirror, colonnade(L, { cornice: false }));
  mirrored.traverse((o) => { o.castShadow = false; o.receiveShadow = false; if (o.isSprite) o.renderOrder = 0; });

  const SIDEREAL_DAY = 23.9345;                 // hours: one turn of the Earth against the stars
  const SPEED_UP = 240;                         // the turning of the plane runs this many times faster: one hour in 15 s
  // The swings are not sped up with it: a real swing of the 67 m pendulum takes 16.4 s, which would be 15 swings
  // a second. One swing is shown in 6 s, with an amplitude of 1.5 m (Foucault's was about 3 m). The plane therefore
  // turns much further between two swings than in reality (4.5° in Paris, not 0.05°), and the bob is given a wide
  // enough reach that no peg is skipped.
  const SWING = 6, AMPLITUDE = 1.5, HIT = .085, PARIS = 48.85, START = -24 * RAD, LEAD = 30;
  /** Degrees per hour by which the plane of swing turns at a latitude; positive = clockwise seen from above. */
  const rateAt = (deg) => 360 / SIDEREAL_DAY * Math.sin(deg * RAD);
  // plane = present direction of the swing on the floor, from = where the present ring of pegs was started,
  // origin = where the count of the readout began; hours = time passed in the hall
  let lat = PARIS, plane = START, from = START, origin = START, hours = 0, beat = 0, bx = 0, bz = 0, pause = 0;
  const advance = (dt) => {
    const dh = dt * SPEED_UP / 3600;
    hours += dh; plane += rateAt(lat) * RAD * dh; beat += dt;
    const s = AMPLITUDE * Math.cos(TAU * beat / SWING);
    bx = Math.cos(plane) * s; bz = Math.sin(plane) * s;
    pegs.strike(bx, bz, HIT);
  };
  const pose = () => { bob.swing(bx, bz); twin.swing(bx, bz); marks.set(from, plane); ends(); };

  // the hall keeps its own light whatever the step before was doing: the lamp of the exhibit hangs high in front
  const HALL = L.envPreset('hall');
  for (const k in HALL) if (typeof HALL[k] === 'string') HALL[k] = new THREE.Color(HALL[k]);
  L.anim(hall, () => { L.envSet(HALL); L.sunDir.set(.28, 1, .42).normalize(); });

  // The two Labels of the swing stand at the two ends of the glowing line: the plane on the end that is on the right
  // of the picture, the rate on the left one. When the line points at the camera, they slide through the middle and
  // change ends, so neither ever jumps.
  const planeEnd = new THREE.Vector3(), rateEnd = new THREE.Vector3();
  const ends = () => {
    const cam = L.camera.position, tg = L.controls.target, vx = cam.x - tg.x, vz = cam.z - tg.z, d = Math.hypot(vx, vz) || 1;
    const side = Math.cos(plane) * vz / d - Math.sin(plane) * vx / d;       // the swing direction along the picture's right
    const reach = marks.radius * Math.max(-1, Math.min(1, side * 4));
    planeEnd.set(Math.cos(plane) * reach, 0, Math.sin(plane) * reach); rateEnd.copy(planeEnd).negate();
  };
  // captions stand outside the circle: [dx, dy] on wide screens, then on upright ones (where the stage shortens them)
  const hallLabs = [
    [L.label(planeEnd, 'swingPlane'), [50, -84], [16, -150]],
    [L.label(rateEnd, 'pendulumRate'), [-30, 118], [-16, 150]],
    [L.label(rateEnd, 'pendulumStill'), [-30, 118], [-16, 150]],
    [L.label([Math.cos(52 * RAD) * 2.16, 0, Math.sin(52 * RAD) * 2.16], 'floorTurns'), [56, 64], [30, 120]],
  ];
  const [[planeLab], [rateLab], [stillLab], [floorLab]] = hallLabs;
  L.anim(hall, () => { for (let i = 0; i < hallLabs.length; i++) { const o = hallLabs[i][L.stage.portrait ? 2 : 1]; hallLabs[i][0].dx = o[0]; hallLabs[i][0].dy = o[1]; } });

  const proofStep = { id: 'proof', cam: { pos: [0, 3.3, 7.6], look: [0, .5, 0], narrow: { pos: [0, 5.6, 8.9], look: [0, .6, 0], fit: .55 } },
    enter() { places.show('hall', () => {
      L.env('hall', { dur: 0 }); L.shadowCenter.set(0, 0, 0); L.shadowSize = 4;
      // the step opens in Paris, some two and a half hours after the pendulum was released
      lat = PARIS; plane = from = origin = START; hours = 0; beat = SWING * .37; pause = 0;
      pegs.reset();
      for (let n = Math.round(LEAD / rateAt(lat) * 3600 / SPEED_UP * 30); n > 0; n--) advance(1 / 30);
      pegs.update(9); pose();

      const name = (v) => (v === 0 ? L.t('equatorName') : L.t(v > 0 ? 'north' : 'south', { deg: L.num(Math.abs(v), Number.isInteger(v) ? 0 : 2) }));
      const describe = () => {
        const rate = Math.abs(rateAt(lat));
        if (rate < 1e-6) { stillLab.show(); rateLab.hide(); }
        else { rateLab.show({ rate: L.num(rate, 1), hours: L.num(360 / rate, 1) }); stillLab.hide(); }
      };
      // a new latitude starts the experiment again from where the pendulum is swinging now
      let shown = -1;
      const move = (v) => { lat = v; from = origin = plane; hours = 0; pause = 0; shown = -1; pegs.reset(true); describe(); };
      const range = L.control({ id: 'hall-latitude', kind: 'range', label: 'pendulumLatitude', min: -90, max: 90, step: 1, value: Math.round(lat),
        show: (v) => name(Math.round(lat) === v ? lat : v), onInput: (v) => { move(v); chips.set(v); } });
      const chips = L.control({ id: 'hall-place', kind: 'choice', value: lat,
        options: [{ value: -90, label: 'pendulumSouthPole' }, { value: 0, label: 'equatorName' }, { value: PARIS, label: 'pendulumParis' }, { value: 90, label: 'pendulumNorthPole' }],
        onInput: (v) => { move(v); range.set(Math.round(v)); } });
      const turned = L.readout({ label: 'pendulumTurned' });
      for (const text of [L.t('spedUp', { n: L.num(SPEED_UP) }), L.t('swingNote')]) {
        const note = document.createElement('p'); note.className = 'sim-note'; note.textContent = text; L.widget(note);
      }
      planeLab.show(); floorLab.show(); describe();

      L.loop((t, dt) => {
        advance(dt); pegs.update(dt); pose();
        // when the plane has gone half round, every peg is down: they stand up again and the marks start afresh
        if (Math.abs(plane - from) >= Math.PI && (pause += dt) > 1.6) { pause = 0; from = plane; pegs.reset(true); }
        const minutes = Math.floor(hours * 60);
        if (minutes !== shown) {
          shown = minutes;
          turned.set(L.t('turnedIn', { deg: L.num(Math.abs(plane - origin) / RAD, 0), h: L.num(Math.floor(minutes / 60)), m: minutes % 60 }));
        }
      });
    }); } };

  return { steps: [twilightStep, proofStep] };
}
