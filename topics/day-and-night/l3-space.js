// Day and night, level 3 (ages 16 and up), part A: the scenes in space.
//   terminator   the photographic Earth, half in sunlight, the dusk line crossing Europe
//   two-days     an orbit diagram seen from the north: the sidereal and the solar day
//   daylight     Simulation: latitude, date and the length of the day (geometric model, no refraction)
//   slowing      the Moon, the tidal bulges carried ahead of it, and the brake
//   timekeeping  the geostationary orbit and a space-station orbit, to scale
//   open         the whole Earth turning; also the scene behind the quiz
// World frame of every place: the plane of the Earth's orbit is XZ, +Y is the north of that plane, and the Earth
// (radius 1) sits at the origin. Each step has a place of its own, so every change of step is a cut.
// No text lives here: Labels, control names and read-outs come from the content file by key.
import * as THREE from 'three';
import { group, anchor } from '../../assets/shared/shapes.js';
import { RAD, TAU, clamp, smooth } from '../../assets/shared/util.js';
import { EASE } from '../../core/stage.js';
import { earth, moon, tide, earthMedia } from '../../assets/l3/earth.js';
import { stars, sun } from '../../assets/l3/sky.js';
import { line, segment, circle, arcPoints, dot, arrow, arrowhead } from '../../assets/l3/lines.js';
import { TILT, declination, daylight, altitude, seasonAngle, hoursMinutes } from '../../assets/l3/solar.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** A camera position from distance, azimuth (from +Z towards +X) and elevation in degrees, around `look`. */
const orbitCam = (d, az, el, look = [0, 0, 0]) => [look[0] + d * Math.sin(az * RAD) * Math.cos(el * RAD), look[1] + d * Math.sin(el * RAD), look[2] + d * Math.cos(az * RAD) * Math.cos(el * RAD)];
const unit = (a) => V(a[0], a[1], a[2]).normalize();

const SIDEREAL_DAY = 86164.09;                 // seconds
const SPEED_UP = 2000;                         // the timekeeping step runs this many times faster than reality
const GEO_RADIUS = 42164 / 6378.137;           // 6.61 Earth radii from the centre
const STATION_RADIUS = 1 + 400 / 6378.137;     // 400 km above the ground
const STATION_PERIOD = 93 * 60;                // seconds
const STATION_INCLINATION = 51.6;              // degrees to the equator
const MOON_RADIUS = .2727;                     // Earth radii
const MOON_DISTANCE = 3.9;                     // compressed: really about 60 Earth radii
const TIDE_LEAD = 13;                          // degrees, exaggerated: really about 3

export default async function part(L, places) {
  const media = await earthMedia(L);
  if (L.stage.shot) await media.sharp;         // screenshots show the final maps

  const world = earth(L, { media });
  const sky = stars(L);
  const P = {};
  for (const name of ['terminator', 'days', 'daylight', 'tides', 'orbits', 'open']) P[name] = places.add('space-' + name, group(L.scene));
  const overlays = [];
  const overlay = (obj, parent) => { overlays.push(obj); parent.add(obj); return obj; };
  // Labels that need another place for their caption on narrow screens: narrow(label, dx, dy) in pixels
  const tuned = [];
  const narrow = (lab, dx, dy) => { tuned.push({ lab, wide: [lab.dx, lab.dy], narrow: [dx / .55, dy / .55] }); return lab; };      // the stage shortens leaders by 0.55 there
  L.anim(sky, () => { for (const t of tuned) { const o = L.stage.portrait ? t.narrow : t.wide; t.lab.dx = o[0]; t.lab.dy = o[1]; } });
  const note = (key, params) => { const p = document.createElement('p'); p.className = 'sim-note'; p.textContent = L.t(key, params); return L.widget(p); };

  /** The direction of the north pole when the Sun stands in direction s (in the orbital plane) and the year is at season angle a. */
  const axisFor = (season, s, out = V()) => {
    const a = season * RAD, e = TILT * RAD;
    return out.set(Math.cos(a) * s.x - Math.sin(a) * s.z, 0, Math.cos(a) * s.z + Math.sin(a) * s.x).multiplyScalar(Math.sin(e)).addScaledVector(UP, Math.cos(e)).normalize();
  };

  /** Complete state of the shared Earth and sky; every step calls it first. */
  function state({ place, sun: s, season = 0, axis = null, face = null, speed = 0, lights = 1, show = [] }) {
    L.env('space', { dur: 0 }); L.sunFrom(s.x, s.y, s.z, 0);
    if (L.bloom) { L.bloom.strength = .5; L.bloom.radius = .55; L.bloom.threshold = 1; }
    P[place].add(world, sky);
    world.visible = true; world.position.set(0, 0, 0); world.scale.setScalar(1);
    world.sun.copy(s); world.setAxis(axis || axisFor(season, s)); world.lights = lights; world.speed = speed;
    if (face) world.face(face[0], face[1]);
    for (const o of overlays) o.visible = show.includes(o);
  }
  /** The point of the terminator that faces the camera direction c. */
  const duskPoint = (s, c) => c.clone().addScaledVector(s, -c.dot(s)).normalize();

  /* ------------------------------------------------------------ terminator: the hero picture */
  const T1 = { sun: V(-Math.cos(9 * RAD), 0, -Math.sin(9 * RAD)), season: 312, cam: orbitCam(4.55, 0, 21) };
  T1.c = unit(T1.cam); T1.dusk = duskPoint(T1.sun, T1.c); T1.axis = axisFor(T1.season, T1.sun);
  const onDusk = (t) => T1.dusk.clone().multiplyScalar(Math.cos(t * RAD)).addScaledVector(V().crossVectors(T1.sun, T1.dusk), Math.sin(t * RAD));
  const eq1 = T1.sun.clone().multiplyScalar(.75).add(T1.c); eq1.addScaledVector(T1.axis, -eq1.dot(T1.axis)).normalize();
  // a short stretch of the equator under its Label, with an arrowhead in the sense of the rotation
  const equator = overlay(group(), world.tilt);
  {
    const local = eq1.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, T1.axis).invert()), az = Math.atan2(-local.z, local.x);
    equator.add(line(L, arcPoints(1.004, az - 30 * RAD, az + 18 * RAD, 48), { color: '#eef3ff', width: 1.3, opacity: .75, fade: [.5, .05] }));
    const tip = arrowhead(L, { color: '#eef3ff', length: .06, radius: .013 }), a = az + 19.8 * RAD;
    tip.position.set(1.004 * Math.cos(a), 0, -1.004 * Math.sin(a)); tip.aim(V(-Math.sin(a), 0, -Math.cos(a))); equator.add(tip);
  }
  const hide = { obj: world, r: 1 };
  const labT = {
    terminator: L.label(onDusk(-38), 'terminator', { dx: 44, dy: 70, occluder: hide }),
    day: L.label(T1.sun.clone().multiplyScalar(.80).addScaledVector(T1.c, .52).addScaledVector(UP, .42).normalize(), 'daySide', { dx: -60, dy: -52, occluder: hide }),
    night: L.label(T1.sun.clone().multiplyScalar(-.60).addScaledVector(T1.c, .74).addScaledVector(UP, .38).normalize(), 'nightSide', { dx: 64, dy: -60, occluder: hide }),
    speed: L.label(eq1, 'equatorSpeed', { dx: -64, dy: 66, occluder: hide }),
  };

  /* ------------------------------------------------------------ open: the whole Earth, dawn over Asia */
  const T6 = { sun: V(Math.cos(24 * RAD), 0, Math.sin(24 * RAD)), season: 8, cam: orbitCam(5.7, -6, 24) };     // 29 June: a week after the solstice
  T6.c = unit(T6.cam); T6.dawn = duskPoint(T6.sun, T6.c);
  const pole = anchor(world.tilt, [0, 1.005, 0]);
  const labShortest = L.label(pole, 'shortestDay', { dx: -70, dy: -46, occluder: { obj: world, r: .98 } });

  /* ------------------------------------------------------------ days: sidereal and solar day, seen from the north */
  const DAYS = { orbit: 10, step: 34 * RAD, r: .82, look: [3.5, 0, -2.7] };       // the daily step along the orbit is really about 1°
  {
    const g = P.days, R = DAYS.orbit, a = DAYS.step, p1 = V(R, 0, 0), p2 = V(R * Math.cos(a), 0, -R * Math.sin(a));
    DAYS.p1 = p1; DAYS.p2 = p2;
    g.add(sun(L, { r: .5 }));
    g.add(line(L, arcPoints(R, -22 * RAD, 62 * RAD, 120), { color: '#8fa6e6', width: 1.5, opacity: .8, fade: [.25, .02] }));
    { const e = 63 * RAD, h = arrowhead(L, { color: '#8fa6e6', length: .42, radius: .13 }); h.position.set(R * Math.cos(e), 0, -R * Math.sin(e)); h.aim(V(-Math.sin(e), 0, -Math.cos(e))); g.add(h); }       // the Earth travels anticlockwise
    const lit = (e) => { e.sun.copy(e.position).multiplyScalar(-1).normalize(); };
    const needle = (e) => {                       // a marker on one meridian, standing out of the equator
      const n = segment(L, [1, 0, 0], [1.95, 0, 0], { color: '#ffffff', width: 2.2 }); e.spin.add(n);
      const tip = dot(L, { color: '#ffffff', size: 6 }); tip.position.set(1.95, 0, 0); e.spin.add(tip);
    };
    const small = () => { const e = earth(L, { media, seg: 48, shadows: false }); e.scale.setScalar(DAYS.r); needle(e); g.add(e); return e; };
    const first = DAYS.first = small(), mover = DAYS.mover = small();
    first.position.copy(p1); first.angle = Math.PI; lit(first);
    DAYS.lit = lit;
    // the direction to a distant star: the same from both positions, so the two lines are parallel
    const FAR = -4.3, star = { color: '#a9bcff', width: 1.5, opacity: .85, dash: [.3, .22] };
    g.add(segment(L, [-1.0, 0, 0], [FAR, 0, 0], star), segment(L, [p2.x - 1.75, 0, p2.z], [FAR, 0, p2.z], star));
    for (const z of [0, p2.z]) { const h = arrowhead(L, { color: '#a9bcff', length: .34, radius: .11 }); h.position.set(FAR - .3, 0, z); h.aim(V(-1, 0, 0)); g.add(h); }
    DAYS.starEnd = V(FAR + .9, 0, p2.z);
    // the direction to the Sun from both positions
    const warm = { color: '#ffc45e', width: 1.5, opacity: .8 };
    const d2 = p2.clone().normalize();
    g.add(segment(L, [p1.x - 1.75, 0, 0], [1.0, 0, 0], warm), segment(L, p2.clone().addScaledVector(d2, -1.75), d2.clone().multiplyScalar(1.0), warm));
    DAYS.sunMid = p2.clone().multiplyScalar(.46);
    // the angle travelled along the orbit in one day, and the same angle again as the extra turn of the Earth
    g.add(line(L, arcPoints(2.5, 0, a, 32), { color: '#ffc45e', width: 1.4, opacity: .8 }));
    DAYS.orbitAngle = V(2.5 * Math.cos(a / 2), 0, -2.5 * Math.sin(a / 2));
    const wedge = DAYS.wedge = line(L, arcPoints(2.25, Math.PI, Math.PI + a, 32), { color: '#ffb627', width: 3.2 }); wedge.position.copy(p2); g.add(wedge);
    DAYS.wedgeMid = p2.clone().add(V(2.25 * Math.cos(Math.PI + a / 2), 0, -2.25 * Math.sin(Math.PI + a / 2)));
    DAYS.pathPoint = V(R * Math.cos(52 * RAD), 0, -R * Math.sin(52 * RAD));
    DAYS.siderealPoint = V(p2.x - 1.75, 0, p2.z);
  }
  const labD = {
    star: L.label(DAYS.starEnd, 'toStar', { dx: 0, dy: -50 }),
    sun: L.label(DAYS.sunMid, 'toSun', { dx: -56, dy: -44 }),
    path: L.label(DAYS.pathPoint, 'orbitPath', { dx: -50, dy: -40 }),
    enlarged: L.label(DAYS.orbitAngle, 'enlarged', { dx: 30, dy: 64 }),
    sidereal: L.label(DAYS.siderealPoint, 'siderealTurn', { dx: -50, dy: -62 }),
    solar: L.label(DAYS.wedgeMid, 'solarTurn', { dx: 30, dy: 84 }),
  };
  narrow(labD.star, 0, 30); narrow(labD.sidereal, -24, -46); narrow(labD.solar, -8, 64); narrow(labD.sun, -40, -30); narrow(labD.path, -40, -30); narrow(labD.enlarged, 10, 46);
  /** The diagram as a function of the time u within its loop: a complete picture first, then the day replayed. */
  function daysAt(u) {
    const { mover, first, wedge, p1, orbit, step, r } = DAYS;
    let k = 1, j = 1, size = 1, ghost = 1, turned = true, faced = true;
    if (u < 4) { /* the complete diagram */ }
    else if (u < 4.5) { size = 1 - (u - 4) / .5; turned = faced = false; }
    else if (u < 5.2) { k = 0; j = 0; ghost = 0; turned = faced = false; }
    else if (u < 12.2) { k = EASE.inOut((u - 5.2) / 7); j = 0; ghost = smooth(.3, .45, k); turned = faced = false; }
    else if (u < 13.8) { j = 0; faced = false; }
    else { j = EASE.inOut(clamp((u - 13.8) / 2.0)); faced = j > .995; }
    const a = step * k;
    mover.position.set(orbit * Math.cos(a), 0, -orbit * Math.sin(a)); DAYS.lit(mover);
    mover.angle = Math.PI + TAU * k + step * j;              // one full turn against the stars, then the extra angle
    mover.scale.setScalar(Math.max(r * size, .001));
    first.visible = ghost > .001; first.scale.setScalar(Math.max(r * ghost, .001)); first.position.copy(p1);
    wedge.visible = j > .001 && size > .5; wedge.trim(0, j);
    const roomy = !L.stage.portrait, moving = u >= 4.5 && u < 12.2;       // a narrow screen shows the Labels in two turns
    for (const [lab, on] of [[labD.sidereal, turned], [labD.solar, faced], [labD.path, roomy || moving], [labD.enlarged, roomy || moving], [labD.sun, roomy || moving]]) { if (on) lab.show(); else lab.hide(); }
  }

  /* ------------------------------------------------------------ daylight: the Simulation */
  const SIM = { lat: 50, day: 172, sun: V(-1, 0, 0), cam: orbitCam(6.5, -20, 15) };
  SIM.c = unit(SIM.cam);
  const dayParts = [];
  {
    const add = (o, parent) => { dayParts.push(o); return overlay(o, parent); };
    add(segment(L, [0, -1.5, 0], [0, 1.5, 0], { color: '#dfe8ff', width: 1.5, opacity: .9 }), world.tilt);
    SIM.north = anchor(world.tilt, [0, 1.5, 0]);
    add(segment(L, [0, -1.5, 0], [0, 1.5, 0], { color: '#dfe8ff', width: 1.2, opacity: .32, dash: [.07, .06] }), P.daylight);       // the normal of the orbit
    SIM.tiltArc = add(line(L, Array.from({ length: 17 }, (_, i) => { const t = i / 16 * TILT * RAD; return V(Math.sin(t) * 1.4, Math.cos(t) * 1.4, 0); }), { color: '#dfe8ff', width: 1.2, opacity: .7 }), P.daylight);
    const centre = V(0, 0, 0), split = { colorB: '#7d96ff', alphaB: .85, sun: world.sun, centre };
    const ring = SIM.ring = add(group(), world.tilt);
    ring.add(circle(L, 1.004, { color: '#ffc02e', width: 3, split }), circle(L, 1.004, { color: '#ffc02e', width: 1.6, opacity: .3, split, behind: true }));
    add(circle(L, 1.003, { color: '#dfe8ff', width: 1.1, opacity: .5, dash: [.035, .045] }), world.tilt);                           // the equator
    const term = add(circle(L, 1.003, { color: '#ffffff', width: 1, opacity: .22 }), P.daylight); term.rotation.z = Math.PI / 2;    // the terminator: the great circle facing the Sun
    SIM.home = add(dot(L, { color: '#ffffff', size: 7 }), world.spin);                                                            // one place on the chosen circle, carried round by the rotation
    // where the Sun is overhead: a ray of sunlight arriving along the Sun's direction
    const ray = add(group(), P.daylight);
    ray.add(segment(L, [-1.01, 0, 0], [-2.5, 0, 0], { color: '#ffd27a', width: 1.6, opacity: .9, fade: [0, .55] }));
    const spot = dot(L, { color: '#ffe2a0', size: 8 }); spot.position.set(-1.008, 0, 0); ray.add(spot);
    SIM.spot = spot;
  }
  const circlePoint = V();
  const labS = {
    axis: L.label(SIM.north, 'axisTilt', { dx: 54, dy: -30 }),
    circle: L.label(() => circlePoint, 'latitudeCircle', { dx: 86, dy: 26, params: { lat: '', hours: '' } }),
    sub: L.label([-1.008, 0, 0], 'subsolar', { dx: -34, dy: 78, params: { lat: '' } }),
    subEq: L.label([-1.008, 0, 0], 'subsolarEquator', { dx: -34, dy: 78 }),
  };
  narrow(labS.circle, 34, 52); narrow(labS.sub, -20, 66); narrow(labS.subEq, -20, 66); narrow(labS.axis, 24, -18);
  const angle = (x, digits = 1, plus = '') => { const zero = Math.abs(x) < .5 * 10 ** -digits; return L.t('degrees', { deg: (zero ? '' : x < 0 ? '−' : plus) + L.num(zero ? 0 : Math.abs(x), digits) }); };
  const latName = (lat, digits = Number.isInteger(lat) ? 0 : 2) => (Math.abs(lat) < 1e-6 ? L.t('equatorName') : L.t(lat > 0 ? 'north' : 'south', { deg: L.num(Math.abs(lat), digits) }));
  const duration = (hours) => { const { h, m } = hoursMinutes(hours); return L.t('hoursMinutes', { h, m: String(m).padStart(2, '0') }); };
  // The notches of the sliders that stand for an event are evaluated at the event itself: the tropics and polar circles
  // at 23.44° and 66.56°, the solstices and the September equinox at the instant the sine of the model peaks or crosses zero.
  const exactLat = (v) => (Math.abs(v) === 23 ? Math.sign(v) * TILT : Math.abs(v) === 67 ? Math.sign(v) * (90 - TILT) : v);
  const exactDay = (v) => (v === 172 ? 172.25 : v === 264 ? 263.5 : v === 355 ? 354.75 : v);
  let panel = null;                                 // read-outs and chart of the current visit to the step
  function simulate() {
    const lat = exactLat(SIM.lat), day = exactDay(SIM.day), dec = declination(day), sunlit = daylight(lat, dec);
    world.setAxis(axisFor(seasonAngle(day), SIM.sun));
    const axis = UP.clone().applyQuaternion(world.tilt.quaternion);
    SIM.tiltArc.rotation.y = Math.atan2(-axis.z, axis.x);
    const p = lat * RAD;
    SIM.ring.position.y = Math.sin(p); SIM.ring.scale.setScalar(Math.max(Math.cos(p), 1e-4));
    world.place(SIM.home, lat, 15, .012);
    // the Label sits on the circle where it faces the camera
    const side = SIM.c.clone().addScaledVector(SIM.sun, -.5); side.addScaledVector(axis, -side.dot(axis)).normalize();
    circlePoint.copy(axis).multiplyScalar(Math.sin(p)).addScaledVector(side, Math.cos(p) * 1.004);
    labS.circle.set({ lat: latName(lat), hours: duration(sunlit.hours) });
    const overhead = Math.abs(dec) < .05;
    labS.sub.set({ lat: latName(dec, 1) });
    if (overhead) { labS.subEq.show(); labS.sub.hide(); } else { labS.sub.show(); labS.subEq.hide(); }
    if (!panel) return;
    panel.daylight.set(duration(sunlit.hours));
    panel.noon.set(angle(sunlit.noon));
    panel.dec.set(angle(dec, 2, '+'));
    panel.times.set(sunlit.sunrise === null ? L.t('noRiseSet') : L.t('riseSet', { rise: L.clock(sunlit.sunrise), set: L.clock(sunlit.sunset) }));
    panel.polar.textContent = sunlit.polar ? L.t(sunlit.polar === 'day' ? 'polarDay' : 'polarNight') : L.t('solarTime');
    panel.chart.update(lat, dec, sunlit);
  }

  /** The chart of the Sun's height through the 24 hours of local solar time, as an SVG element for the panel. */
  function sunChart() {
    const NS = 'http://www.w3.org/2000/svg';
    const s = (tag, attrs, parent, style) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (style) e.style.cssText = style; parent && parent.append(e); return e; };
    const W = 340, H = 176, x0 = 36, x1 = W - 10, y0 = 14, y1 = H - 24, X = (h) => x0 + (x1 - x0) * h / 24, Y = (d) => y0 + (y1 - y0) * (90 - d) / 180;
    const fig = document.createElement('figure'); fig.style.cssText = 'margin:0;display:grid;gap:6px';
    const cap = document.createElement('figcaption'); cap.textContent = L.t('chartTitle'); cap.style.cssText = 'font-weight:700;font-size:13.5px;color:var(--muted)';
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L.t('chartTitle') }, null, 'display:block;width:100%;height:auto;overflow:visible');
    fig.append(cap, svg);
    const id = 'sun-chart-' + Math.random().toString(36).slice(2, 8);
    const defs = s('defs', {}, svg);
    s('rect', { x: x0, y: y0, width: x1 - x0, height: Y(0) - y0 }, s('clipPath', { id: id + '-up' }, defs));
    s('rect', { x: x0, y: Y(0), width: x1 - x0, height: y1 - Y(0) }, s('clipPath', { id: id + '-down' }, defs));
    s('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 5 }, svg, 'fill:var(--soft)');
    s('rect', { x: x0, y: Y(0), width: x1 - x0, height: y1 - Y(0) }, svg, 'fill:var(--soft)');                  // below the horizon: a shade darker
    for (const h of [6, 12, 18]) s('line', { x1: X(h), x2: X(h), y1: y0, y2: y1 }, svg, 'stroke:var(--soft-2);stroke-width:1');
    const small = 'font-size:10.5px;fill:var(--muted);font-variant-numeric:tabular-nums';
    const text = (x, y, str, anchorAt, style = small) => { const t = s('text', { x, y, 'text-anchor': anchorAt }, svg, style); t.textContent = str; return t; };
    text(x0, H - 7, L.t('chartMidnight'), 'start'); text(X(6), H - 7, L.clock(6), 'middle'); text(X(12), H - 7, L.t('chartNoon'), 'middle');
    text(X(18), H - 7, L.clock(18), 'middle'); text(x1, H - 7, L.t('chartMidnight'), 'end');
    for (const d of [90, 45, -45, -90]) text(x0 - 6, Y(d) + 3.5, angle(d, 0), 'end');
    for (const d of [45, -45]) s('line', { x1: x0, x2: x1, y1: Y(d), y2: Y(d) }, svg, 'stroke:var(--soft-2);stroke-width:1;stroke-dasharray:2 4');
    const area = s('path', { 'clip-path': `url(#${id}-up)` }, svg, 'fill:var(--primary);fill-opacity:.3');
    s('line', { x1: x0, x2: x1, y1: Y(0), y2: Y(0) }, svg, 'stroke:var(--muted);stroke-width:1.2');
    text(x0 - 6, Y(0) + 3.5, angle(0, 0), 'end');
    const horizon = text(x1 - 5, Y(0) - 5, L.t('chartHorizon'), 'end', small + ';paint-order:stroke;stroke:var(--panel-solid);stroke-width:3px;stroke-linejoin:round');
    const below = s('path', { 'clip-path': `url(#${id}-down)` }, svg, 'fill:none;stroke:var(--muted);stroke-width:1.6;stroke-linejoin:round');
    const above = s('path', { 'clip-path': `url(#${id}-up)` }, svg, 'fill:none;stroke:var(--primary);stroke-width:2.4;stroke-linejoin:round');
    const ends = [0, 1].map(() => s('circle', { r: 3.2 }, svg, 'fill:var(--panel-solid);stroke:var(--primary);stroke-width:1.8'));
    const peak = s('circle', { r: 3.6, cx: X(12) }, svg, 'fill:var(--primary)');
    const value = text(X(12) + 8, 0, '', 'start', 'font-size:12px;font-weight:700;fill:var(--ink);font-variant-numeric:tabular-nums;paint-order:stroke;stroke:var(--panel-solid);stroke-width:3px;stroke-linejoin:round');
    return {
      el: fig,
      update(lat, dec, sunlit) {
        let d = '';
        for (let i = 0; i <= 96; i++) d += `${i ? 'L' : 'M'}${X(i / 4).toFixed(1)} ${Y(altitude(lat, dec, i / 4)).toFixed(1)}`;
        above.setAttribute('d', d); below.setAttribute('d', d);
        area.setAttribute('d', `${d}L${x1} ${Y(0)}L${x0} ${Y(0)}Z`);
        const crosses = sunlit.sunrise !== null;
        ends.forEach((c, i) => { c.style.display = crosses ? '' : 'none'; if (crosses) { c.setAttribute('cx', X(i ? sunlit.sunset : sunlit.sunrise)); c.setAttribute('cy', Y(0)); } });
        const y = Y(sunlit.noon);
        peak.setAttribute('cy', y); peak.style.fill = sunlit.noon >= 0 ? 'var(--primary)' : 'var(--muted)';
        value.textContent = angle(sunlit.noon); value.setAttribute('y', y < y0 + 16 ? y + 15 : y - 7);
        horizon.style.display = altitude(lat, dec, 23) > -14 && altitude(lat, dec, 23) < 22 ? 'none' : '';      // keep clear of the curve
      },
    };
  }

  /* ------------------------------------------------------------ tides: the Moon's brake */
  const TIDE = { sun: V(.5, 0, .866).normalize(), axis: V(0, Math.cos(TILT * RAD), Math.sin(TILT * RAD)), look: [1.8, 0, -.2] };
  TIDE.cam = orbitCam(11.2, 0, 50, TIDE.look);
  {
    const g = P.tides;
    const rig = TIDE.rig = group(g);                                      // turns with the Moon about the normal of its orbit
    const luna = TIDE.moon = moon(L, { media }); luna.scale.setScalar(MOON_RADIUS); luna.position.set(MOON_DISTANCE, 0, 0); luna.rotation.y = Math.PI; rig.add(luna);
    rig.add(segment(L, [1.02, 0, 0], [MOON_DISTANCE - MOON_RADIUS - .06, 0, 0], { color: '#dfe8ff', width: 1.3, opacity: .55, dash: [.14, .12] }));
    rig.add(arrow(L, [MOON_DISTANCE + MOON_RADIUS + .1, 0, 0], [MOON_DISTANCE + MOON_RADIUS + .62, 0, 0], { color: '#dfe8ff', width: 1.6, head: .16, opacity: .9 }));   // the Moon recedes
    TIDE.moonTop = anchor(luna, [0, 1.25, 0]);
    g.add(line(L, arcPoints(MOON_DISTANCE, -30 * RAD, 62 * RAD, 96), { color: '#8fa6e6', width: 1.2, opacity: .5, fade: [.3, .3] }));
    const water = TIDE.water = tide(L, { stretch: .23 }); g.add(water);
    const lead = TIDE.lead = group(g);                                    // x: along the bulges; z: the way the surface moves under the near bulge
    lead.add(segment(L, [-1.85, 0, 0], [1.85, 0, 0], { color: '#8fd0ff', width: 1.6, opacity: .95 }));
    lead.add(line(L, arcPoints(1.62, 0, TIDE_LEAD * RAD, 14), { color: '#ffffff', width: 1.4, opacity: .8 }));
    lead.add(arrow(L, [1.24, 0, 0], [1.24, 0, -.78], { color: '#ff7b5a', width: 3, head: .2 }));          // the part of the pull that works against the rotation
    TIDE.near = anchor(lead, [1.24, 0, 0]); TIDE.far = anchor(lead, [-1.22, 0, 0]); TIDE.brake = anchor(lead, [1.24, 0, -.5]);
    const pull = TIDE.pull = arrow(L, [0, 0, 0], [1.7, 0, 0], { color: '#ffd9a0', width: 1.8, head: .18 }); g.add(pull);                     // the Moon's pull on the near bulge
    // the sense of the Earth's rotation
    const turn = overlay(group(), world.tilt);
    turn.add(line(L, arcPoints(1.36, 246 * RAD, 316 * RAD, 40), { color: '#dfe8ff', width: 1.8, opacity: .9 }));
    const head = arrowhead(L, { color: '#dfe8ff', length: .2, radius: .075 }); head.position.set(1.36 * Math.cos(320 * RAD), 0, -1.36 * Math.sin(320 * RAD));
    head.aim(V(-Math.sin(320 * RAD), 0, -Math.cos(320 * RAD))); turn.add(head);
    TIDE.turn = turn; TIDE.pole = pole;
  }
  const labM = {
    moon: L.label(TIDE.moonTop, 'moon', { dx: -30, dy: -64 }),
    bulge: L.label(TIDE.far, 'bulge', { dx: -40, dy: 78 }),
    brake: L.label(TIDE.brake, 'brake', { dx: 60, dy: 84 }),
    longer: L.label(pole, 'lengthening', { dx: -64, dy: -64 }),
  };
  narrow(labM.longer, -30, -84); narrow(labM.moon, 0, -70); narrow(labM.bulge, -10, 78); narrow(labM.brake, 24, 58);
  const tmp = { m: V(), b: V(), t: V(), n: V(), tip: V(), basis: new THREE.Matrix4(), x: V(1, 0, 0) };
  /** Places the Moon at angle a (radians, anticlockwise from +X) and everything that follows from it. */
  function tidesAt(a) {
    const { m, b, t, n, tip, basis } = tmp;
    TIDE.rig.rotation.y = a;
    m.set(Math.cos(a), 0, -Math.sin(a));
    b.copy(m).applyAxisAngle(TIDE.axis, TIDE_LEAD * RAD);                 // the rotation has carried the bulge ahead of the Moon
    t.crossVectors(TIDE.axis, b).normalize(); n.crossVectors(t, b).normalize();
    TIDE.lead.quaternion.setFromRotationMatrix(basis.makeBasis(b, n, t));
    TIDE.water.quaternion.copy(TIDE.lead.quaternion);
    tip.copy(b).multiplyScalar(1.24);
    TIDE.pull.position.copy(tip);
    TIDE.pull.quaternion.setFromUnitVectors(tmp.x, n.copy(m).multiplyScalar(MOON_DISTANCE).sub(tip).normalize());
  }

  /* ------------------------------------------------------------ orbits: what we build on the spin, to scale */
  const ORB = { sun: V(-.5, 0, .866), axis: V(Math.sin(TILT * RAD), Math.cos(TILT * RAD), 0), cam: orbitCam(22.5, 0, 21) };
  {
    const geo = overlay(group(), world.tilt);
    geo.add(circle(L, GEO_RADIUS, { color: '#ffc45e', width: 1.5, opacity: .85, n: 240 }));
    ORB.geoPoint = anchor(geo, [GEO_RADIUS * Math.cos(140 * RAD), 0, -GEO_RADIUS * Math.sin(140 * RAD)]);
    const sat = overlay(group(), world.spin);                             // turns with the ground, so it stays above one meridian
    sat.rotation.y = -20 * RAD;
    sat.add(segment(L, [1.004, 0, 0], [GEO_RADIUS, 0, 0], { color: '#ffc45e', width: 1.1, opacity: .6, dash: [.16, .12] }));
    const body = dot(L, { color: '#fff0c8', size: 8 }); body.position.set(GEO_RADIUS, 0, 0); sat.add(body);
    const foot = dot(L, { color: '#ffc45e', size: 4.5 }); foot.position.set(1.006, 0, 0); sat.add(foot);
    ORB.sat = body;
    const plane = ORB.plane = overlay(group(), P.orbits);                 // fixed among the stars while the Earth turns inside it
    plane.add(circle(L, STATION_RADIUS, { color: '#9fd0ff', width: 1.3, opacity: .9, n: 120 }));
    ORB.station = dot(L, { color: '#ffffff', size: 5.5 }); plane.add(ORB.station);
    ORB.stationPoint = anchor(plane, [STATION_RADIUS * Math.cos(100 * RAD), 0, -STATION_RADIUS * Math.sin(100 * RAD)]);
    ORB.parts = [geo, sat, plane];
    plane.quaternion.setFromUnitVectors(UP, ORB.axis).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), STATION_INCLINATION * RAD));
  }
  const labO = {
    geo: L.label(ORB.geoPoint, 'geo', { dx: -30, dy: -70 }),
    hover: L.label(ORB.sat, 'hovering', { dx: 40, dy: 56, occluder: hide }),
    station: L.label(ORB.stationPoint, 'station', { dx: 70, dy: -78 }),
  };

  /* ------------------------------------------------------------ steps */
  const steps = [
    { id: 'terminator', cam: { pos: T1.cam, look: [0, 0, 0], narrow: { pos: orbitCam(4.9, 0, 21), look: [0, 0, 0] } },
      enter() { places.show('space-terminator', () => {
        state({ place: 'terminator', sun: T1.sun, season: T1.season, face: [-7, T1.dusk], speed: TAU / 300, show: [equator] });
        for (const l of Object.values(labT)) l.show();
      }); } },
    { id: 'two-days', cam: { pos: [DAYS.look[0], 30.5, DAYS.look[2] + 7], look: DAYS.look, narrow: { pos: [DAYS.look[0], 29, DAYS.look[2] - .6 + 6.8], look: [DAYS.look[0], 0, DAYS.look[2] - .6] } },
      enter() { places.show('space-days', () => {
        state({ place: 'days', sun: V(-1, 0, 0) }); world.visible = false;
        labD.star.show();
        daysAt(0);
        if (L.motion >= 1) L.loop((t) => daysAt(t % 16));
      }); } },
    { id: 'daylight', cam: { pos: SIM.cam, look: [-.2, 0, 0], narrow: { pos: orbitCam(8.0, -20, 15), look: [-.1, .1, 0] } },
      enter() { places.show('space-daylight', () => {
        state({ place: 'daylight', sun: SIM.sun, face: [-20, SIM.c], speed: TAU / 48, lights: .8, show: dayParts });
        labS.axis.show(); labS.circle.show();
        const latitude = L.control({ id: 'latitude', kind: 'range', label: 'latitude', min: -90, max: 90, step: 1, value: SIM.lat, show: (v) => latName(exactLat(v)),
          onInput: (v) => { SIM.lat = v; latChips.set(Math.abs(v) === v ? v : NaN); simulate(); } });
        const latChips = L.control({ id: 'latitude-presets', kind: 'choice', value: SIM.lat,
          options: [[0, 'presetEquator'], [23, 'presetTropic'], [45, 'presetMid'], [67, 'presetCircle'], [90, 'presetPole']].map(([value, label]) => ({ value, label })),
          onInput: (v) => { SIM.lat = v; latitude.set(v); simulate(); } });
        const date = L.control({ id: 'date', kind: 'range', label: 'date', min: 1, max: 365, step: 1, value: SIM.day, show: (v) => L.dayName(v),
          onInput: (v) => { SIM.day = v; dayChips.set(v); simulate(); } });
        const dayChips = L.control({ id: 'date-presets', kind: 'choice', value: SIM.day,
          options: [[81, 'marchEquinox'], [172, 'juneSolstice'], [264, 'septemberEquinox'], [355, 'decemberSolstice']].map(([value, label]) => ({ value, label })),
          onInput: (v) => { SIM.day = v; date.set(v); simulate(); } });
        panel = { daylight: L.readout({ label: 'daylight' }), times: L.readout({ label: 'sunriseSunset' }), noon: L.readout({ label: 'noonAltitude' }), dec: L.readout({ label: 'declination' }) };
        panel.polar = note('solarTime');
        panel.chart = sunChart(); L.widget(panel.chart.el);
        simulate();
      }); } },
    { id: 'slowing', cam: { pos: TIDE.cam, look: TIDE.look, narrow: { pos: orbitCam(13.4, 0, 50, TIDE.look), look: TIDE.look } },
      enter() { places.show('space-tides', () => {
        state({ place: 'tides', sun: TIDE.sun, axis: TIDE.axis, face: [-30, V(0, .3, 1).normalize()], speed: TAU / 26, show: [TIDE.turn] });
        TIDE.moon.sun.copy(TIDE.sun); TIDE.water.sun.copy(TIDE.sun);
        for (const l of Object.values(labM)) l.show();
        note('exaggerated');
        const start = -7 * RAD, rate = TAU / 26 / 27.32;                  // the Moon needs 27.3 days for the round the Earth turns in one
        tidesAt(start);
        L.loop((t) => tidesAt(start + rate * t * L.motion));
      }); } },
    { id: 'timekeeping', cam: { pos: ORB.cam, look: [0, 0, 0], narrow: { pos: orbitCam(24, 0, 21), look: [0, 0, 0] } },
      enter() { places.show('space-orbits', () => {
        const rate = SPEED_UP * L.motion;
        state({ place: 'orbits', sun: ORB.sun, axis: ORB.axis, face: [10, ORB.sun.clone().add(V(0, 0, 1)).normalize()], speed: TAU / SIDEREAL_DAY * SPEED_UP, show: ORB.parts });
        for (const l of Object.values(labO)) l.show();
        note('spedUp', { n: L.num(Math.round(rate)) });
        const place = (u) => ORB.station.position.set(STATION_RADIUS * Math.cos(u), 0, -STATION_RADIUS * Math.sin(u));
        place(.6);
        L.loop((t) => place(.6 + TAU / STATION_PERIOD * rate * t));
      }); } },
    { id: 'open', cam: { pos: T6.cam, look: [0, 0, 0], narrow: { pos: orbitCam(6.0, -6, 24), look: [0, 0, 0] } },
      enter() { places.show('space-open', () => {
        state({ place: 'open', sun: T6.sun, season: T6.season, face: [104, T6.dawn], speed: TAU / 240 });
        labShortest.show();
      }); } },
  ];

  return { steps, quizScene: steps[5] };
}
