// Day and night, level 2, first part: the tellurion. One place, "model": a round white stand in a darkened studio,
// a Sun lamp on the left that never moves, and on the right a globe on a tilted axis that turns west to east.
// Steps: always-shining, spin, clock (a Simulation), speed, remember; and the calm scene behind the quiz.
// No text lives here: Labels and control names come from the content file by key.
import * as THREE from 'three';
import { group, anchor } from '../../assets/shared/shapes.js';
import { TAU, RAD, nearAngle } from '../../assets/shared/util.js';
import { fontReady } from '../../core/content.js';
import { stand, sunLamp, earthGlobe, mapPin } from '../../assets/l2/tellurion.js';
import { lightRays, hourDial, turnArrow, latitudeRing, meridianSpoke, clockHand } from '../../assets/l2/tellurion-marks.js';

const mod = (x, m) => ((x % m) + m) % m;

export default async function part(L, places) {
  await fontReady('l2', 800);                              // the dial's numerals are drawn in the language's font

  /* ------------------------------------------------------------ the model */
  const model = places.add('model', group(L.scene)); model.name = 'model';
  const R = 1.5, H = 2.75, TILT = 23.4 * RAD;
  const SUN = new THREE.Vector3(-3.0, H, 0), EARTH = new THREE.Vector3(2.1, H, 0);
  model.add(stand(L, { r: 4.5 }));
  const lamp = sunLamp(L, { r: .8, height: H }); lamp.position.set(SUN.x, 0, 0); model.add(lamp);
  const earth = earthGlobe(L, { r: R, height: H, tilt: 23.4 }); earth.position.set(EARTH.x, 0, 0); model.add(earth);
  earth.setSun(SUN.clone().sub(EARTH));
  // the slim brass rail that joins the two columns, as on a real tellurion
  const rail = new THREE.Mesh(new THREE.BoxGeometry(EARTH.x - SUN.x, .05, .16), L.mat('brass', { metal: .3, rough: .44 }));
  rail.position.set((SUN.x + EARTH.x) / 2, .028, 0); rail.castShadow = rail.receiveShadow = true; model.add(rail);

  // the red pin: one place on land at a mid-northern latitude
  const PIN = { lat: 47, lon: 17 };
  const pin = earth.place(mapPin(L, { lit: earth.lit }), PIN.lat, PIN.lon);

  /* ------------------------------------------------------------ the textbook's marks */
  const rays = lightRays(L, { length: EARTH.x - SUN.x, lampR: .8, globeR: R }); rays.position.copy(SUN); model.add(rays);
  const dial = hourDial(L, { rIn: R * 1.32, rOut: R * 1.8 }); dial.position.copy(EARTH); model.add(dial);
  const hand = clockHand(L, { r: R, lat: PIN.lat, lon: PIN.lon, reach: R * 1.32 - .05 }); earth.surface.add(hand);       // from the pin out to the dial
  const spinArrow = turnArrow(L, { r: 1.0, arc: 248, from: 16, tube: .034 }); spinArrow.position.y = 1.42; earth.frame.add(spinArrow);   // floats clear of the pin
  // three circles of latitude; their riders share a meridian, so they always finish a turn together
  // (a second set rides on the opposite meridian: one set is always on the side of the reader)
  const RIDER_LON = -20;
  const circles = group(earth.frame), riders = group(earth.surface);
  for (const [lat, color] of [[0, '#ff7a4d'], [45, '#ffd84a'], [80, '#8fe3ff']]) {
    const ring = latitudeRing(L, { r: R, lat, lon: RIDER_LON, color, count: 2, lit: earth.lit });
    circles.add(ring); riders.add(ring.rider);
  }
  for (const lon of [RIDER_LON, RIDER_LON + 180]) riders.add(meridianSpoke(L, { r: R, lon, lat0: 0, lat1: 80 }));
  for (const o of [dial, hand, spinArrow, circles, riders]) o.visible = false;

  /* ------------------------------------------------------------ turning */
  // The pin's time of day follows from the turn: midnight when its meridian faces away from the lamp (+X).
  const HOUR = TAU / 24;
  const hourNow = () => mod((earth.angle + PIN.lon * RAD) / HOUR, 24);
  const angleFor = (hour) => hour * HOUR - PIN.lon * RAD;
  const IDLE = TAU / 40;                                   // one turn in 40 seconds
  /** Turns the globe on, always eastwards, until the pin's clock shows `hour`; then it keeps turning at `speed`. */
  const turnTo = (hour, speed = IDLE) => turnToAngle(angleFor(hour), speed);
  const turnToAngle = (angle, speed = IDLE) => {
    let to = nearAngle(earth.angle, angle);
    if (to < earth.angle - .2) to += TAU;                  // never visibly backwards: the Earth does not do that
    earth.speed = speed;
    L.tween(earth, { angle: to }, { dur: .9 + (to - earth.angle) / TAU * 1.6, ease: 'inOut' });
  };

  /* ------------------------------------------------------------ Labels */
  const globeOcc = { obj: earth.centre, r: R };
  const onGlobe = (x, y, z) => anchor(model, new THREE.Vector3(x, y, z).normalize().multiplyScalar(R * 1.01).add(EARTH).toArray());
  const onFrame = (lat, lon) => { const v = new THREE.Vector3(Math.cos(lon * RAD) * Math.cos(lat * RAD), Math.sin(lat * RAD), -Math.sin(lon * RAD) * Math.cos(lat * RAD)).multiplyScalar(R * 1.012); return anchor(earth.frame, v.toArray()); };
  // beside the pin's head, on the side of its Label: the red head itself is the dot
  const camX = new THREE.Vector3(), camY = new THREE.Vector3(), tmp = new THREE.Vector3();
  const besidePin = (dx, dy) => { const k = .09 / Math.hypot(dx, dy); return () => { camX.setFromMatrixColumn(L.camera.matrixWorld, 0); camY.setFromMatrixColumn(L.camera.matrixWorld, 1);
    return pin.head.getWorldPosition(tmp).addScaledVector(camX, dx * k).addScaledVector(camY, -dy * k); }; };
  const pinLabel = (key, dx, dy, opts) => { const l = L.label(besidePin(dx, dy), key, { dx, dy, ...opts }); l.dot.style.display = 'none'; return l; };
  const lab = {
    sun: L.label(lamp.top, 'sun', { dx: -30, dy: -46 }),
    earth: L.label(onGlobe(.5, .68, .54), 'earth', { dx: 60, dy: -64 }),
    day: L.label(onGlobe(-.74, -.2, .64), 'day', { dx: -44, dy: 70 }),
    night: L.label(onGlobe(.72, -.24, .65), 'night', { dx: 52, dy: 66 }),
    light: L.label(rays.at.mid, 'light', { dx: 0, dy: -64 }),
    axis: L.label(earth.at.axisMid, 'axis', { dx: 60, dy: -34 }),
    northPole: L.label(earth.at.northPole, 'northPole', { dx: 84, dy: 4, occluder: globeOcc }),
    equator: L.label(onFrame(0, -128), 'equator', { dx: -64, dy: 74, occluder: globeOcc }),
    spinDirection: L.label(spinArrow.at.mid, 'spinDirection', { dx: -56, dy: -58 }),
    place: pinLabel('place', -58, 26, { occluder: globeOcc }),
    placeTime: pinLabel('placeTime', 36, -36, { params: { time: L.clock(0) } }),
    noon: L.label(dial.at.noon, 'noon', { dx: -30, dy: -60 }),
    midnight: L.label(dial.at.midnight, 'midnight', { dx: 30, dy: -60 }),
    sunrise: L.label(dial.at.sunrise, 'sunrise', { dx: 64, dy: -28 }),
    sunset: L.label(dial.at.sunset, 'sunset', { dx: 64, dy: 28 }),
    speedEquator: L.label(onFrame(0, -112), 'speedEquator', { dx: -70, dy: 66, occluder: globeOcc }),
    speedMid: L.label(onFrame(45, -138), 'speedMid', { dx: -84, dy: -10, occluder: globeOcc }),
    speedPole: L.label(onFrame(80, -150), 'speedPole', { dx: -70, dy: -74, occluder: globeOcc }),
  };
  for (const l of Object.values(lab)) l.line.style.stroke = 'rgba(255, 255, 255, .72)';     // leader lines must be light in the darkened studio
  const show = (...names) => { for (const n of names) lab[n].show(); };

  /* ------------------------------------------------------------ the complete state of the place */
  // the studio's key light comes from the lamp's side and from above, so that the model throws soft shadows on the stand
  const KEY = [-.42, .86, .3];
  const state = ({ upright = false, light = false, hours = false, arrow = false, speeds = false, pinOn = true } = {}) => {
    L.env('dim', { dur: 1.2 }); L.sunFrom(...KEY, 0);
    L.shadowCenter.set(0, 1.2, 0); L.shadowSize = 6.2;
    L.tween(earth, { tilt: upright ? 0 : TILT }, { dur: 1.5 });
    L.tween(rays, { amount: light ? 1 : 0 }, { dur: .9 });
    L.toggle(dial, hours); L.toggle(hand, hours); L.toggle(spinArrow, arrow); L.toggle(circles, speeds); L.toggle(riders, speeds); L.toggle(pin, pinOn);
  };
  const at = (fn) => places.show('model', fn);

  const WHOLE = { pos: [0, 4.3, 14.6], look: [0, 1.7, 0], narrow: { pos: [0, 5.2, 18], look: [0, 2.3, 0] } };
  const steps = [
    { id: 'always-shining', cam: WHOLE,
      enter() { at(() => {
        state({ light: true });
        if (L.instant) earth.angle = angleFor(13.9);
        earth.speed = IDLE;
        show('sun', 'earth', 'day', 'night', 'light');
      }); } },

    { id: 'spin', cam: { pos: [EARTH.x - 2.7, H + 4.0, 7.6], look: [EARTH.x + .15, H + .3, 0], narrow: { pos: [EARTH.x - 2.5, H + 4.4, 8.6], look: [EARTH.x + .15, H + .3, 0] } },
      enter() { at(() => {
        state({ arrow: true });
        turnTo(13.6, HOUR);                                // one turn in 24 seconds: a second for every hour
        show('axis', 'northPole', 'equator', 'spinDirection', 'place');
      }); } },

    { id: 'clock', cam: { pos: [EARTH.x, H + 12.4, 1.3], look: [EARTH.x, H, 0], narrow: { pos: [EARTH.x, H + 13.4, 1.4], look: [EARTH.x, H, 0] } },
      enter() { at(() => {
        state({ upright: true, hours: true });
        const RATE = 1.5 * HOUR;                           // an hour and a half of the pin's day every second
        if (L.instant) earth.angle = angleFor(7);
        let seeking = false, shown = -1;                   // seeking: the globe is on its way to the hour the reader chose
        earth.speed = RATE;
        const showHour = (h) => { if (h !== shown) { shown = h; lab.placeTime.set({ time: L.clock(h) }); } };
        const slider = L.control({ id: 'turn-earth', kind: 'range', label: 'turnEarth', min: 0, max: 24, step: .25, value: Math.round(hourNow() * 4) / 4, show: (v) => L.clock(v),
          onInput: (v) => {
            seeking = true; toggle.set(false); pressed(false); earth.speed = 0; L.instant = false; showHour(v % 24);
            L.tween(earth, { angle: nearAngle(earth.angle, angleFor(v)) }, { dur: .25, ease: 'out', onDone: () => { seeking = false; } });
          } });
        const toggle = L.control({ id: 'turn-play', kind: 'toggle', label: 'play', icon: 'play', value: true,
          onInput: (on) => { earth.speed = on ? RATE : 0; pressed(on); } });
        const pressed = (on) => toggle.el && toggle.el.classList.toggle('on', on);         // the look of a pressed button
        pressed(true);
        // the slider and the pin's Label follow the globe, whoever turns it
        L.loop(() => {
          if (seeking) return;
          const h = mod(Math.round(hourNow() * 4) / 4, 24);
          if (h !== shown) { showHour(h); slider.set(h); }
        });
        show('placeTime', 'noon', 'midnight', 'sunrise', 'sunset');
      }); } },

    { id: 'speed', cam: { pos: [EARTH.x - 3.3, H + 4.4, 6.9], look: [EARTH.x, H + .2, 0], narrow: { pos: [EARTH.x - 3.2, H + 4.8, 7.8], look: [EARTH.x, H + .2, 0] } },
      enter() { at(() => {
        state({ speeds: true, pinOn: false });
        turnToAngle((246 - RIDER_LON) * RAD, TAU / 14);       // the riders start on the side of the camera
        show('speedEquator', 'speedMid', 'speedPole');
      }); } },

    { id: 'remember', cam: { pos: [2.4, 6.2, 14.0], look: [.1, 1.6, 0], narrow: { pos: [1.4, 6.0, 17], look: [0, 2.2, 0] } },
      enter() { at(() => {
        state({ light: true, arrow: true });
        if (L.instant) earth.angle = angleFor(14.1);
        earth.speed = IDLE;
        show('day', 'night', 'spinDirection');
      }); } },
  ];

  const quizScene = { cam: WHOLE, enter() { at(() => { state({}); if (L.instant) earth.angle = angleFor(13.8); earth.speed = IDLE * .7; }); } };
  return { steps, quizScene };
}
