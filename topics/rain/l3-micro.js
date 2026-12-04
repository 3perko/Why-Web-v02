// Rain, level 3 (ages 16 and up), part B: the small-scale scenes, from molecules to millimetres.
//   saturation  Simulation: a sealed jar of air on a plate that cools and heats it; the temperature and the amount of
//               water decide what is vapour and what must condense as fog, dew and liquid
//   nuclei      aerosol particles 0.1 µm across, a haze droplet around dissolving salt, an activated droplet that
//               grows, and a droplet of pure water that evaporates; everything to one scale
//   sizes       Simulation: one falling drop from 20 µm to 8 mm in its true shape, the air streaming past it
//   growth      the two ways to a raindrop side by side and to one scale: collision and coalescence, and the
//               Bergeron process at −15 °C
// Each step has a place of its own, so every change of step is a cut. Every scene states its scale with a bar.
// No text lives here: Labels, control names and read-outs come from the content file by key.
import * as THREE from 'three';
import { group, anchor, ball } from '../../assets/shared/shapes.js';
import { TAU, clamp, lerp, smooth, rng } from '../../assets/shared/util.js';
import { segment, circle } from '../../assets/l3/lines.js';
import { water, wet, fallingDrop, airflow, breakup, droplets } from '../../assets/l3/drop.js';
import { vapour, aerosol, iceCrystal, motes } from '../../assets/l3/micro-air.js';
import { scaleBar, vessel, benchFloor, bokeh } from '../../assets/l3/micro-bench.js';
import { sealedAir, saturationPressure, vapourPressure, terminalVelocity, cloudDroplets, sizeAt, sizePosition, CLOUD_DROPLET, BREAK_UP } from '../../assets/l3/micro-physics.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// the dark hall, relit for the two kinds of scene: an exhibit standing on the bench, and bodies floating in the air
const BENCH = { top: '#07080d', hor: '#10121a', bot: '#050507', glow: '#2c3550', glowAmt: .25, glowPow: 2, sunI: 2.5, hemiI: .2, fogD: .03, envI: .5 };
const AIR = { top: '#03050a', hor: '#182a40', bot: '#060b13', glow: '#22405f', glowAmt: .35, glowPow: 2.4, sun: '#fff1de', sunI: 2.3, sky: '#3f5a86', gnd: '#0b1018', hemiI: .34, fog: '#04060a', fogD: 0, envI: .95 };

export default async function part(L, places) {
  const P = {};
  for (const name of ['saturation', 'nuclei', 'sizes', 'growth']) P[name] = places.add('micro-' + name, group(L.scene));
  const mine = () => Object.values(P).some((g) => g.visible);
  // Labels that need another place for their caption on narrow screens: narrow(label, dx, dy) in pixels
  const tuned = [];
  const narrow = (lab, dx, dy) => { tuned.push({ lab, wide: [lab.dx, lab.dy], narrow: [dx / .55, dy / .55] }); return lab; };      // the stage shortens leaders by 0.55 there
  // scale bars that must move up on narrow screens, where the text panel covers the lower half: moved(bar, x, y)
  const shifted = [];
  const moved = (obj, x, y) => { shifted.push({ obj, wide: [obj.position.x, obj.position.y], narrow: [x, y] }); return obj; };
  L.anim(L.scene, () => {
    if (!mine()) return;
    const key = L.stage.portrait ? 'narrow' : 'wide';
    for (const t of tuned) { t.lab.dx = t[key][0]; t.lab.dy = t[key][1]; }
    for (const t of shifted) { t.obj.position.x = t[key][0]; t.obj.position.y = t[key][1]; }
  });
  const note = (key, params) => { const p = document.createElement('p'); p.className = 'sim-note'; p.textContent = L.t(key, params); return L.widget(p); };

  /** Light and sky of the place; every step calls it first. */
  function state(kind) {
    if (L.bloom) { L.bloom.strength = .42; L.bloom.radius = .5; L.bloom.threshold = 1; }
    if (kind === 'bench') { L.env('hall', { dur: 0, ...BENCH }); L.sunFrom(.3, 1, .5, 0); L.shadowCenter.set(0, 1, 0); L.shadowSize = 5; }
    else { L.env('hall', { dur: 0, ...AIR }); L.sunFrom(-.5, .8, .55, 0); L.shadowCenter.set(0, 0, 0); L.shadowSize = 6; }
  }
  /** A number with a real minus sign and no "−0". */
  const signed = (x, digits = 0) => { const zero = Math.abs(x) < .5 * 10 ** -digits; return (x < 0 && !zero ? '−' : '') + L.num(zero ? 0 : Math.abs(x), digits); };
  const celsius = (x, digits = 1) => L.t('microCelsius', { t: signed(x, digits) });
  const perCubicMetre = (x, digits = 1) => L.t('microGramsPerCubicMetre', { n: L.num(x, digits) });

  /* ------------------------------------------------------------ saturation: the sealed jar */
  const SAT = { t: 24, water: 12, dots: 10 };            // °C, g/m³ of water in the jar, molecules drawn per g/m³
  const jar = vessel(L);
  P.saturation.add(benchFloor(L), jar);
  const gas = vapour(L, { max: 560, radius: jar.inner.radius, floor: jar.inner.floor, top: jar.inner.top });
  jar.add(gas);
  const labJ = {
    vapour: L.label(jar.at.air, 'jarVapour', { dx: 30, dy: -230, params: { rho: '', rh: '' } }),
    clear: L.label(jar.at.wall, 'jarClear', { dx: -40, dy: -220, params: { dew: '' } }),
    dew: L.label(jar.at.wall, 'jarDew', { dx: -40, dy: -220, params: { n: '' } }),
    frost: L.label(jar.at.wall, 'jarFrost', { dx: -40, dy: -220, params: { n: '' } }),
    liquid: L.label(jar.at.liquid, 'jarLiquid', { dx: 30, dy: 110 }),
    frozen: L.label(jar.at.liquid, 'jarFrozen', { dx: 30, dy: 110 }),
  };
  narrow(labJ.vapour, 20, -120); narrow(labJ.clear, -20, -116); narrow(labJ.dew, -20, -116); narrow(labJ.frost, -20, -116); narrow(labJ.liquid, 20, 70); narrow(labJ.frozen, 20, 70);
  const air = {};
  let panel = null;                                      // read-outs and chart of the current visit to a Simulation
  function saturate(instant = L.instant) {
    sealedAir(SAT.t, SAT.water, air);
    const wetness = air.condensed, wet = wetness > .05;
    jar.setLiquid(wet ? .06 + wetness / 50 : 0).setFog(1 - Math.exp(-wetness / 5)).setDew(1 - Math.exp(-wetness / 12)).setTemperature((SAT.t + 10) / 50);
    gas.floor = jar.surface; gas.liquid = wet; gas.speed = Math.sqrt((SAT.t + 273.15) / 293.15);
    gas.setCount(air.vapour * SAT.dots, instant);
    labJ.vapour.show({ rho: perCubicMetre(air.vapour), rh: L.num(air.rh * 100, 0) });
    const icy = SAT.t < 0;                               // below 0 °C what leaves the air ends as frost and ice
    for (const [lab, on, params] of [[labJ.clear, !wet, { dew: celsius(air.dew) }], [labJ.dew, wet && !icy, { n: perCubicMetre(wetness) }], [labJ.frost, wet && icy, { n: perCubicMetre(wetness) }], [labJ.liquid, wet && !icy], [labJ.frozen, wet && icy]]) {
      if (on) lab.show(params); else lab.hide();
    }
    if (!panel || !panel.sat) return;
    panel.sat.es.set(L.t('microHectopascal', { n: L.num(air.es, 1) }));
    panel.sat.limit.set(perCubicMetre(air.limit));
    panel.sat.rh.set(L.t('microPercent', { n: L.num(air.rh * 100, 0) }));
    panel.sat.dew.set(celsius(air.dew));
    panel.sat.chart.update(SAT.t, SAT.water, air);
  }

  /** The saturation curve with the state of the air in the jar, as an SVG element for the panel. */
  function saturationChart() {
    const NS = 'http://www.w3.org/2000/svg';
    const s = (tag, attrs, parent, style) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (style) e.style.cssText = style; parent && parent.append(e); return e; };
    const W = 340, H = 196, x0 = 30, x1 = W - 12, y0 = 12, y1 = H - 24, T0 = -10, T1 = 40, E1 = 80;
    const X = (t) => x0 + (x1 - x0) * (t - T0) / (T1 - T0), Y = (e) => y0 + (y1 - y0) * (1 - Math.min(e, E1) / E1);
    const fig = document.createElement('figure'); fig.style.cssText = 'margin:0;display:grid;gap:6px';
    const cap = document.createElement('figcaption'); cap.textContent = L.t('jarChart'); cap.style.cssText = 'font-weight:700;font-size:13.5px;color:var(--muted)';
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L.t('jarChart') }, null, 'display:block;width:100%;height:auto;overflow:visible');
    fig.append(cap, svg);
    s('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 5 }, svg, 'fill:var(--soft)');
    const small = 'font-size:10.5px;fill:var(--muted);font-variant-numeric:tabular-nums', halo = ';paint-order:stroke;stroke:var(--panel-solid);stroke-width:3px;stroke-linejoin:round';
    const text = (x, y, str, anchorAt, style = small) => { const t = s('text', { x, y, 'text-anchor': anchorAt }, svg, style); t.textContent = str; return t; };
    for (const t of [0, 10, 20, 30]) s('line', { x1: X(t), x2: X(t), y1: y0, y2: y1 }, svg, 'stroke:var(--soft-2);stroke-width:1');
    for (const e of [20, 40, 60]) s('line', { x1: x0, x2: x1, y1: Y(e), y2: Y(e) }, svg, 'stroke:var(--soft-2);stroke-width:1;stroke-dasharray:2 4');
    for (const t of [-10, 0, 10, 20, 30]) text(X(t), H - 7, signed(t), 'middle');
    text(x1, H - 7, celsius(40, 0), 'end');
    for (const e of [0, 20, 40, 60]) text(x0 - 5, Y(e) + 3.5, L.num(e), 'end');
    text(x0 + 5, y0 + 12, L.t('microHectopascal', { n: L.num(E1) }), 'start');
    // above the curve the air would hold more vapour than it can: that part condenses
    let curve = '';
    for (let i = 0; i <= 50; i++) curve += `${i ? 'L' : 'M'}${X(T0 + i).toFixed(1)} ${Y(saturationPressure(T0 + i)).toFixed(1)}`;
    s('path', { d: `${curve}L${x1} ${y1}L${x0} ${y1}Z` }, svg, 'fill:var(--primary);fill-opacity:.1');
    const room = s('line', {}, svg, 'stroke:var(--muted);stroke-width:5;stroke-linecap:round;opacity:.35');          // from the vapour present up to the limit
    const held = s('line', {}, svg, 'stroke:var(--primary);stroke-width:5;stroke-linecap:round;opacity:.9');         // the vapour present
    const excess = s('line', {}, svg, 'stroke:var(--ink);stroke-width:1.6;stroke-dasharray:3 3');                    // what had to condense
    s('path', { d: curve }, svg, 'fill:none;stroke:var(--primary);stroke-width:2.2;stroke-linejoin:round');
    text(X(33.5), Y(saturationPressure(33.5)) - 9, L.t('microPercent', { n: L.num(100) }), 'end', small + halo);
    const toDew = s('path', {}, svg, 'fill:none;stroke:var(--ink);stroke-width:1.4;stroke-dasharray:4 3');           // cooling at constant vapour pressure, then down to the axis
    const dewDot = s('circle', { r: 3.2 }, svg, 'fill:var(--panel-solid);stroke:var(--ink);stroke-width:1.6');
    const total = s('circle', { r: 3.2 }, svg, 'fill:var(--panel-solid);stroke:var(--ink);stroke-width:1.6');
    const point = s('circle', { r: 4.6 }, svg, 'fill:var(--primary);stroke:var(--panel-solid);stroke-width:1.6');
    const dewText = text(0, 0, '', 'end', 'font-size:12px;font-weight:700;fill:var(--ink);font-variant-numeric:tabular-nums' + halo);
    return {
      el: fig,
      update(t, all, a) {
        const x = X(t), y = Y(a.e), saturated = a.condensed > .05, xd = X(Math.max(a.dew, T0));
        point.setAttribute('cx', x); point.setAttribute('cy', y);
        for (const [l, from, to] of [[held, y1 - 3, Math.min(y + 3, y1 - 3)], [room, y, Y(a.es)]]) { l.setAttribute('x1', x); l.setAttribute('x2', x); l.setAttribute('y1', from); l.setAttribute('y2', to); }
        room.style.display = saturated ? 'none' : '';
        const yAll = Y(vapourPressure(all, t));
        excess.style.display = total.style.display = saturated ? '' : 'none';
        excess.setAttribute('x1', x); excess.setAttribute('x2', x); excess.setAttribute('y1', yAll); excess.setAttribute('y2', y);
        total.setAttribute('cx', x); total.setAttribute('cy', yAll);
        toDew.style.display = dewDot.style.display = saturated ? 'none' : '';
        toDew.setAttribute('d', `M${x} ${y}L${xd} ${y}${a.dew >= T0 ? `L${xd} ${y1}` : ''}`);
        dewDot.setAttribute('cx', xd); dewDot.setAttribute('cy', y); dewDot.style.visibility = a.dew >= T0 ? '' : 'hidden';
        dewText.textContent = saturated ? L.t('jarChartCondenses') : L.t('jarChartDewPoint', { t: celsius(a.dew) });
        const left = saturated ? x < x0 + 150 : xd < x0 + 128;
        dewText.setAttribute('text-anchor', left ? 'start' : 'end');
        dewText.setAttribute('x', saturated ? x + (left ? 9 : -9) : xd + (left ? 2 : -7));
        dewText.setAttribute('y', saturated ? Math.max((yAll + y) / 2 + 4, y0 + 13) : Math.max(y - 8, y0 + 13));
      },
    };
  }

  /* ------------------------------------------------------------ nuclei: seeds of droplets, one scale */
  const MICRON = 4;                                      // scene units per micrometre in this place
  const NU = { bodies: [], start: 2.66, limb: 1.32 };    // the activated droplet starts at its critical size: 1.33 µm across
  {
    const g = P.nuclei, q = rng(12);
    const back = bokeh(L, { count: 30, size: [18, 10, 3], opacity: .075 }); back.position.set(0, 0, -7); g.add(back);
    const body = (obj, x, y, z, { size = .1 * MICRON, jitter = .035, tumble = .1 } = {}) => {
      obj.scale.setScalar(size); obj.position.set(x, y, z); g.add(obj);
      NU.bodies.push({ obj, x, y, z, jitter, tumble, p: [q() * TAU, q() * TAU, q() * TAU, q() * TAU], f: [.5 + q() * .5, .8 + q() * .6, .45 + q() * .5, .9 + q() * .5] });
      return obj;
    };
    NU.salt = body(aerosol(L, 'salt'), -2.02, -.86, 0, { tumble: .12 });
    NU.sulphate = body(aerosol(L, 'sulphate'), -1.0, .06, .2, { tumble: 0 });
    NU.soot = body(aerosol(L, 'soot'), -2.12, 1.0, 0, { size: .16 * MICRON, tumble: .09 });
    NU.dust = body(aerosol(L, 'dust'), -.72, 1.42, -.2, { size: .12 * MICRON, tumble: .07 });
    for (const o of [NU.salt, NU.soot, NU.dust]) o.rotation.set(.5, .6, .15);
    // the haze droplet: salt that has taken up water from air below saturation; a last grain is still dissolving in it
    NU.haze = body(group(), .12, -.82, .25, { size: 1, jitter: .022, tumble: 0 });
    NU.hazeWater = wet(L, new THREE.Mesh(ball(56)), water(L, { depth: 1.2 })); NU.haze.add(NU.hazeWater);
    NU.grain = aerosol(L, 'salt'); NU.grain.scale.setScalar(.2); NU.haze.add(NU.grain);
    // the activated droplet: beyond the critical size, only its near side is in the picture
    NU.big = wet(L, new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96)), water(L, { depth: .7 })); g.add(NU.big);
    NU.bigBody = { p: V(0, 0, 0), r: 1 };
    NU.bigEdge = anchor(g, [0, 0, 0]);
    // a droplet of pure water of the same size as the particles: it cannot last
    NU.pure = wet(L, new THREE.Mesh(ball(40)), water(L, { depth: 1.2 })); NU.pure.position.set(.62, 1.5, 0); g.add(NU.pure);
    NU.pureBody = { p: NU.pure.position, r: .2 };
    NU.pureTop = anchor(g, [.62, 1.5, 0]);
    const vap = NU.vap = motes(L, { max: 190 }); g.add(vap);
    for (const [x, y] of [[.3, 2.2], [.15, 1.3], [.2, .45], [.55, -.3], [.75, -1.2], [.9, -2.1]]) vap.link({ p: V(x, y, -.2), r: 0 }, NU.bigBody, 16, { rate: 1.1, bend: .02 });      // vapour condensing on it
    NU.leaving = Array.from({ length: 7 }, (_, i) => vap.link(NU.pureBody, { p: V(.62 + Math.cos(i / 7 * TAU + .3) * .62, 1.5 + Math.sin(i / 7 * TAU + .3) * .62, 0), r: 0 }, 9, { rate: 1.8, bend: .03 }));
    NU.bar = scaleBar(L, { length: .1 * MICRON }); NU.bar.position.set(-2.02, -1.95, 0); g.add(NU.bar); moved(NU.bar, -1.1, -1.5);
  }
  const labN = {
    salt: L.label(NU.salt, 'seaSalt', { dx: -40, dy: -70 }),
    sulphate: L.label(NU.sulphate, 'sulphate', { dx: 40, dy: -40 }),
    soot: L.label(NU.soot, 'soot', { dx: -24, dy: -62 }),
    dust: L.label(NU.dust, 'mineralDust', { dx: 20, dy: -62 }),
    pure: L.label(NU.pureTop, 'pureWater', { dx: 44, dy: -52 }),
    haze: L.label(NU.haze, 'hazeDroplet', { dx: 30, dy: 120 }),
    big: L.label(NU.bigEdge, 'activated', { dx: 60, dy: 40, params: { d: '' } }),
    scale: L.label(NU.bar.mid, 'microScaleMicron', { dx: 0, dy: 26, params: { n: '' } }),
  };
  narrow(labN.salt, -10, 52); narrow(labN.pure, 10, -40); narrow(labN.haze, 10, 76); narrow(labN.big, 20, 60); narrow(labN.scale, 0, 32);
  let shownSize = '';
  /** The place as a function of the time t since the step was entered. */
  function nucleiAt(t) {
    for (const b of NU.bodies) {
      // Brownian motion: the smaller the body, the more the air molecules jostle it
      const a = b.jitter * L.motion;
      b.obj.position.set(b.x + a * (Math.sin(t * b.f[0] + b.p[0]) + Math.sin(t * b.f[1] * 1.7 + b.p[1])), b.y + a * (Math.sin(t * b.f[2] + b.p[2]) + Math.sin(t * b.f[3] * 1.6 + b.p[3])), b.z);
      if (b.tumble) { b.obj.rotation.y = .6 + t * b.tumble; b.obj.rotation.x = .5 + Math.sin(t * b.tumble * .7 + b.p[0]) * .3; }
    }
    // the haze droplet is in stable balance with the air: it swells and shrinks a little with the humidity
    const breath = 1 + .05 * Math.sin(t * .8) * L.motion;
    NU.hazeWater.scale.setScalar(.56 * breath);
    NU.grain.rotation.set(t * .21, t * .17, 0);
    // the activated droplet grows by diffusion of vapour: its surface area grows steadily, its radius ever more slowly
    const R = Math.min(Math.sqrt(NU.start * NU.start + .16 * t), 11), limb = NU.limb - .3 * (1 - Math.exp(-t / 40));
    NU.big.scale.setScalar(R); NU.big.position.set(limb + R, -.25, -.7);
    NU.bigBody.p.copy(NU.big.position); NU.bigBody.r = R;
    const up = Math.asin(clamp(1.35 / R, -1, 1));           // the Label keeps to the same height on the droplet's near edge
    NU.bigEdge.position.set(NU.big.position.x - Math.cos(up) * R * .985, NU.big.position.y + Math.sin(up) * R * .985 - .0, NU.big.position.z + R * .17);
    const size = L.num(2 * R / MICRON, 1);
    if (size !== shownSize) { shownSize = size; labN.big.set({ d: size }); }
    // the droplet of pure water: its curved surface loses molecules faster than the air returns them
    const u = (t + 1.2) % 6.5, life = clamp(1 - u / 4.2), r = .2 * Math.sqrt(life) * smooth(0, .35, u);
    NU.pure.scale.setScalar(Math.max(r, 1e-4)); NU.pure.visible = r > .004;
    NU.pureBody.r = r;
    for (const s of NU.leaving) s.on = r > .02;
  }

  /* ------------------------------------------------------------ sizes: one falling drop, any size */
  const LO = CLOUD_DROPLET, HI = 8;                       // range of the slider in mm
  const SZ = { d: 2, rig: group(P.sizes), tmp: V(0, 0, 0) };
  {
    const g = P.sizes;
    const back = SZ.back = bokeh(L, { count: 26, size: [16, 12, 3], opacity: .06, scale: [.2, .7] }); back.position.set(0, 0, -7); g.add(back);
    SZ.drop = fallingDrop(L); SZ.flow = airflow(L); SZ.burst = breakup(L); SZ.burst.rotation.x = .24;       // seen a little from above, so that the rim reads as a ring
    SZ.rig.add(SZ.flow, SZ.drop, SZ.burst);
    // neighbours to the same scale: a 20 µm cloud droplet, and the outline of a 2 mm raindrop
    SZ.twin = wet(L, new THREE.Mesh(ball(32)), water(L)); g.add(SZ.twin);
    SZ.twinRing = circle(L, 1, { color: '#e6ecfa', width: 1.1, opacity: .6, n: 48 }); SZ.twinRing.rotation.x = Math.PI / 2; g.add(SZ.twinRing);
    SZ.twinAt = anchor(g, [0, 0, 0]);
    SZ.rain = circle(L, 1, { color: '#9fd0ff', width: 1.4, opacity: .75, dash: [.012, .009], n: 720 }); SZ.rain.rotation.x = Math.PI / 2; SZ.rain.frustumCulled = false; g.add(SZ.rain);
    SZ.rainAt = anchor(g, [0, 0, 0]);
    SZ.bar = scaleBar(L, { length: 1 }); g.add(SZ.bar);
    SZ.below = anchor(g, [0, 0, 0]);
  }
  const labZ = {
    sphere: L.label(SZ.drop.at.top, 'shapeSphere', { dx: 56, dy: -58 }),
    flat: L.label(SZ.drop.at.top, 'shapeFlattened', { dx: 56, dy: -58, params: { ratio: '' } }),
    broken: L.label(SZ.drop.at.top, 'shapeBreaking', { dx: 56, dy: -96 }),
    speed: L.label(SZ.below, 'fallSpeed', { dx: -70, dy: 40, params: { speed: '' } }),
    twin: L.label(SZ.twinAt, 'twinDroplet', { dx: 34, dy: 54 }),
    rain: L.label(SZ.rainAt, 'twinRaindrop', { dx: 24, dy: -70 }),
    scale: L.label(SZ.bar.mid, 'microScaleMicron', { dx: 0, dy: 24, params: { n: '' } }),
    scaleMm: L.label(SZ.bar.mid, 'microScaleMillimetre', { dx: 0, dy: 24, params: { n: '' } }),
  };
  narrow(labZ.sphere, 30, -40); narrow(labZ.flat, 30, -40); narrow(labZ.broken, 30, -56); narrow(labZ.speed, -40, 30); narrow(labZ.twin, 20, 36); narrow(labZ.rain, 10, -44);
  const BARS = [.005, .01, .02, .05, .1, .2, .5, 1, 2, 5];                // lengths of the scale bar in mm
  const nice = (d) => { const p = 10 ** (Math.floor(Math.log10(d)) - 1); return Math.round(d / p) * p; };       // two significant digits
  const sizeName = (d) => (d < .095 ? L.t('microMicrometres', { n: L.num(d * 1000, 0) }) : L.t('microMillimetres', { n: L.num(d, d < .995 ? 2 : 1) }));
  const speedName = (v) => (v < .095 ? L.t('microCentimetresPerSecond', { n: L.num(v * 100, 1) }) : L.t('microMetresPerSecond', { n: L.num(v, v < .995 ? 2 : 1) }));
  const fallTime = (v) => {
    const s = 1000 / v;
    if (s >= 3600) return L.t('microHoursMinutes', { h: L.num(Math.floor(s / 3600)), m: Math.floor(s % 3600 / 60) });
    return L.t('microMinutesSeconds', { m: Math.floor(s / 60), s: Math.floor(s % 60) });
  };
  const roundTo = (x, digits) => { if (x < 10 ** digits) return Math.round(x); const p = 10 ** (Math.floor(Math.log10(x)) - digits + 1); return Math.round(x / p) * p; };
  function resize(d) {
    SZ.d = d;
    // the drop on the screen (what breaks apart spreads out, so it is drawn smaller); scene units per mm; per radius of the drop
    const broken = d > BREAK_UP, wide = 1.6 * Math.pow(d / 2, .18) * (broken ? .4 : 1), unit = wide / d, k = wide / 2;
    SZ.unit = unit;
    SZ.drop.setDiameter(Math.min(d, BREAK_UP)); SZ.rig.scale.setScalar(k);
    SZ.drop.visible = !broken; SZ.burst.visible = broken;
    SZ.flow.set(Math.min(d, BREAK_UP), SZ.drop).setOpacity(broken ? 0 : 1);
    const halfW = SZ.drop.halfWidth * k * (broken ? 2.5 : 1), bottom = SZ.drop.bottom * k * (broken ? 1.6 : 1);
    SZ.back.drift.set(0, .1 + .12 * Math.log10(terminalVelocity(d) / .01), 0);
    // the cloud droplet next to it
    const r = CLOUD_DROPLET / 2 * unit, twin = d > CLOUD_DROPLET * 1.6, mark = Math.max(r * 2.2, .085);
    SZ.twin.visible = SZ.twinRing.visible = twin;
    SZ.twin.scale.setScalar(r); SZ.twin.position.set(halfW + .34 + r, bottom * .7, 0);
    SZ.twinRing.position.copy(SZ.twin.position); SZ.twinRing.scale.setScalar(mark); SZ.twinRing.visible = twin && r < .05;
    SZ.twinAt.position.copy(SZ.twin.position).x += Math.max(r, mark * (r < .05 ? 1 : 0)) * .72; SZ.twinAt.position.y -= Math.max(r, mark * (r < .05 ? 1 : 0)) * .72;
    // the outline of a 2 mm raindrop, while the drop itself is smaller than one
    const R = 1 * unit, rain = d < 1.25;
    SZ.rain.visible = rain; SZ.rain.scale.setScalar(R); SZ.rain.position.set(-(halfW + .3 + R), 0, -.02);
    SZ.rain.uniforms.uOpacity.value = .75 * (1 - smooth(.9, 1.25, d));
    SZ.rain.uniforms.uDash.value.set(.07 / R, .05 / R);
    SZ.rainAt.position.set(-(halfW + .3) - R * (1 - Math.cos(Math.min(1.25 / R, .9))), 1.25 > R * .78 ? R * .78 : 1.25, -.02);
    // the scale bar: the longest of the round lengths that is shorter than the drop is wide
    let bar = BARS[0];
    for (const b of BARS) if (b * unit <= Math.max(halfW * 1.7, .5)) bar = b;
    SZ.bar.set(bar * unit); SZ.bar.position.set(0, bottom - .62, 0);
    SZ.below.position.set(-halfW * .5, bottom - (broken ? .1 : .16), 0);
    // Labels
    const v = terminalVelocity(Math.min(d, BREAK_UP));
    if (broken) { labZ.broken.show(); labZ.sphere.hide(); labZ.flat.hide(); }
    else if (d < 1) { labZ.sphere.show(); labZ.flat.hide(); labZ.broken.hide(); }
    else { labZ.flat.show({ ratio: L.num(SZ.drop.ratio, 2) }); labZ.sphere.hide(); labZ.broken.hide(); }
    if (broken) labZ.speed.hide(); else labZ.speed.show({ speed: speedName(v) });
    if (twin) labZ.twin.show(); else labZ.twin.hide();
    if (rain && d < 1) labZ.rain.show(); else labZ.rain.hide();
    if (bar < .095) { labZ.scale.show({ n: L.num(bar * 1000) }); labZ.scaleMm.hide(); } else { labZ.scaleMm.show({ n: L.num(bar, bar < 1 ? 1 : 0) }); labZ.scale.hide(); }
    if (!panel || !panel.size) return;
    panel.size.speed.set(speedName(v));
    panel.size.time.set(fallTime(v));
    panel.size.volume.set(L.num(roundTo(cloudDroplets(d), 3)));
    panel.size.regime.set(L.t(broken ? 'dropRegimeBreaking' : d < .1 ? 'dropRegimeCloud' : d < .5 ? 'dropRegimeDrizzle' : 'dropRegimeRain'));
  }

  /* ------------------------------------------------------------ growth: two ways to a raindrop */
  const PER_MICRON = .0125;                               // scene units per micrometre in this place: 100 µm = 1.25
  const WARM = { n: 78, R: .5, caught: 0, top: 3.5, speed: .8 }, COLD = { n: 14, loop: 27, lead: 12 };
  {
    const g = P.growth, q = rng(31);
    const back = bokeh(L, { count: 34, size: [20, 10, 3], opacity: .06 }); back.position.set(0, 0, -7); g.add(back);
    g.add(segment(L, [0, -2.7, 0], [0, 2.7, 0], { color: '#9fb4d8', width: 1, opacity: .22, fade: [.3, .3] }));

    // warm cloud, seen from the collector droplet: the smaller droplets it overtakes stream upwards past it
    const warm = WARM.g = group(g); warm.position.set(-1.5, 0, 0);
    WARM.flow = airflow(L, { reach: 4, planes: 3, color: '#8fbbe6' }).set(.1, null); warm.add(WARM.flow);
    WARM.body = wet(L, new THREE.Mesh(ball(64)), water(L)); warm.add(WARM.body);
    WARM.swarm = droplets(L, { count: WARM.n }); warm.add(WARM.swarm);
    WARM.x = new Float32Array(WARM.n); WARM.y = new Float32Array(WARM.n); WARM.z = new Float32Array(WARM.n); WARM.r = new Float32Array(WARM.n); WARM.f = new Float32Array(WARM.n);
    WARM.spawn = (i, y) => {
      const small = i % 5 >= 3;                           // two in five are very small droplets, which follow the air
      WARM.r[i] = (small ? 3 + 2 * q() : 8 + 4 * q()) * PER_MICRON; WARM.f[i] = small ? .96 : .42 + .1 * q();
      WARM.x[i] = (q() - .5) * 2.3; WARM.z[i] = (q() - .5) * .5; WARM.y[i] = y;
    };
    WARM.reset = () => { WARM.R = 40 * PER_MICRON; WARM.caught = 0; for (let i = 0; i < WARM.n; i++) WARM.spawn(i, (q() * 2 - 1) * WARM.top); };
    WARM.advance = (dt) => {
      const { x, y, z, r, f } = WARM, U = WARM.speed * dt;
      for (let i = 0; i < WARM.n; i++) {
        const rho = Math.hypot(x[i], z[i]), d = Math.hypot(rho, y[i]) || 1e-6;
        if (d < WARM.R + r[i] * .8) { WARM.R = Math.cbrt(WARM.R ** 3 + r[i] ** 3); WARM.caught++; WARM.spawn(i, -WARM.top - q() * .6); continue; }      // coalescence: the volumes add up
        // creeping flow past a sphere, in units of the speed far away (c, s: cosine and sine of the angle from +Y)
        const a = WARM.R / d, c = y[i] / d, s = rho / d, ur = c * (1 - 1.5 * a + .5 * a ** 3), ut = -s * (1 - .75 * a - .25 * a ** 3);
        const vy = lerp(1, ur * c - ut * s, f[i]), vr = (ur * s + ut * c) * f[i];       // a heavier droplet turns less readily than the air
        y[i] += vy * U;
        if (rho > 1e-5) { x[i] += vr * U * x[i] / rho; z[i] += vr * U * z[i] / rho; }
        if (y[i] > WARM.top) WARM.spawn(i, -WARM.top - q() * .6);
      }
      if (WARM.R > 75 * PER_MICRON) WARM.reset();                                       // grown to 150 µm: start again with a fresh collector
    };
    WARM.pose = () => {
      WARM.body.scale.setScalar(WARM.R); WARM.flow.scale.setScalar(WARM.R);
      for (let i = 0; i < WARM.n; i++) WARM.swarm.put(i, WARM.x[i], WARM.y[i], WARM.z[i], WARM.r[i] * smooth(WARM.top, WARM.top - .5, Math.abs(WARM.y[i])));
      WARM.swarm.commit();
    };
    WARM.side = anchor(warm, [0, 0, 0]); WARM.past = anchor(warm, [0, 0, 0]);
    WARM.title = anchor(warm, [0, 2.35, 0]);

    // cold cloud: an ice crystal among supercooled droplets at −15 °C
    const cold = COLD.g = group(g); cold.position.set(1.5, 0, 0);
    const tilt = group(cold); tilt.rotation.set(-.42, .22, 0);
    COLD.crystal = iceCrystal(L); tilt.add(COLD.crystal);
    COLD.tilt = tilt;
    COLD.swarm = droplets(L, { count: COLD.n }); cold.add(COLD.swarm);
    COLD.vap = motes(L, { max: COLD.n * 12 }); cold.add(COLD.vap);
    COLD.core = { p: V(0, 0, 0), r: .3 };
    COLD.drops = Array.from({ length: COLD.n }, (_, i) => {
      const a = (i + .15 + .5 * q()) / COLD.n * TAU, far = 1.3 + .3 * q() + (i % 3 === 0 ? .16 : 0), z = (q() - .5) * .6;
      const b = { p: V(Math.cos(a) * far * 1.02, Math.sin(a) * far * .92, z), r: 10 * PER_MICRON, far, size: (9 + 2 * q()) * PER_MICRON };
      b.stream = COLD.vap.link(b, COLD.core, 12, { rate: 1.1, bend: .03 });
      return b;
    });
    COLD.far = COLD.drops.reduce((m, b) => (b.p.x > .3 && b.p.y > .5 && b.far > m.far ? b : m), COLD.drops[0]);       // one that lasts, up on the right
    COLD.title = anchor(cold, [0, 2.35, 0]);
    COLD.arm = anchor(cold, [0, 0, 0]);

    WARM.bar = scaleBar(L, { length: 100 * PER_MICRON }); WARM.bar.position.set(0, -2.32, 0); g.add(WARM.bar); moved(WARM.bar, 0, -2.2);
  }
  const labG = {
    warm: L.label(WARM.title, 'growthWarm', { dx: 0, dy: -4 }),
    cold: L.label(COLD.title, 'growthCold', { dx: 0, dy: -4 }),
    collector: L.label(WARM.side, 'collector', { dx: -64, dy: 96, params: { d: '', n: '' } }),
    past: L.label(WARM.past, 'followTheAir', { dx: -30, dy: -110 }),
    water: L.label(COLD.far.p.clone().add(COLD.g.position), 'overWater', { dx: 26, dy: -58 }),
    ice: L.label(COLD.arm, 'overIce', { dx: 50, dy: 96 }),
    scale: L.label(WARM.bar.mid, 'growthScale', { dx: 0, dy: 36 }),
    scaleShort: L.label(WARM.bar.mid, 'microScaleMicron', { dx: 0, dy: -44, params: { n: '' } }),      // narrow screens: one line, above the bar
  };
  narrow(labG.warm, 0, -2); narrow(labG.cold, 0, -2); narrow(labG.collector, -10, 70); narrow(labG.ice, 10, 70); 
  let shownCatch = -1;
  function growthAt(t) {
    // warm side
    WARM.pose();
    WARM.side.position.set(-WARM.R * .7, -WARM.R * .7, WARM.R * .1);
    WARM.past.position.set(-WARM.R * 1.3, WARM.R * .25, 0);
    if (WARM.caught !== shownCatch) { shownCatch = WARM.caught; labG.collector.set({ d: L.num(Math.round(2 * WARM.R / PER_MICRON)), n: L.num(WARM.caught) }); }
    // cold side: the crystal grows for 20 s, rests, and the story starts again
    const u = (t + COLD.lead) % COLD.loop, k = .3 + .7 * smooth(0, 1, clamp(u / 20)) ** .85;
    const gone = u > COLD.loop - 1.2 ? smooth(COLD.loop - 1.2, COLD.loop - .5, u) : 0, back = u < .7 ? smooth(.7, 0, u) : 0, hide = Math.max(gone, back);
    COLD.crystal.grow(k); COLD.crystal.scale.setScalar(Math.max(1 - hide, 1e-4));
    COLD.tilt.rotation.z = t * .035 * L.motion;
    COLD.core.r = COLD.crystal.reach * .7 * (1 - hide);
    const progress = (k - .3) / .7;
    for (let i = 0; i < COLD.n; i++) {
      const b = COLD.drops[i], left = clamp(1 - progress * (2.2 - b.far) * 1.4);            // the nearest droplets lose their water first
      b.r = b.size * Math.sqrt(left) * (1 - hide);
      COLD.swarm.put(i, b.p.x, b.p.y, b.p.z, b.r);
      b.stream.on = b.r > .012 && hide < .5 && progress < .995;
    }
    COLD.swarm.commit();
    const reach = COLD.crystal.reach;
    COLD.arm.position.set(reach * .46, -reach * .52, .1);
  }

  /* ------------------------------------------------------------ steps */
  const steps = [
    { id: 'saturation', cam: { pos: [0, 2.2, 11.6], look: [0, 1.6, 0], narrow: { pos: [0, 2.2, 9.6], look: [0, 1.6, 0] } },
      enter() { places.show('micro-saturation', () => {
        state('bench');
        SAT.t = 24; SAT.water = 12; panel = null;
        let cooling = false;
        const temperature = L.control({ id: 'jar-temperature', kind: 'range', label: 'jarTemperature', min: -10, max: 40, step: .5, value: SAT.t, show: (v) => celsius(v, Number.isInteger(v) ? 0 : 1),
          onInput: (v) => { SAT.t = v; if (cooling) { cooling = false; cool.set(false); } saturate(); } });
        L.control({ id: 'jar-water', kind: 'range', label: 'jarWater', min: 1, max: 55, step: .5, value: SAT.water, show: (v) => perCubicMetre(v, Number.isInteger(v) ? 0 : 1),
          onInput: (v) => { SAT.water = v; saturate(); } });
        const cool = L.control({ id: 'jar-cool', kind: 'toggle', label: 'jarCool', icon: 'play', value: false, onInput: (on) => { cooling = on; if (on && SAT.t <= -9.9) { SAT.t = 30; temperature.set(30); } } });
        panel = { sat: { es: L.readout({ label: 'jarSaturationPressure' }), limit: L.readout({ label: 'jarSaturationDensity' }), rh: L.readout({ label: 'jarHumidity' }), dew: L.readout({ label: 'jarDewPoint' }), chart: saturationChart() } };
        L.widget(panel.sat.chart.el);
        note('jarScale');
        saturate(true); gas.pose();
        L.loop((t, dt) => {
          if (!cooling) return;
          SAT.t = Math.max(-10, SAT.t - dt * 1.6);                       // about twenty seconds from 24 °C to −10 °C
          if (SAT.t <= -10) { cooling = false; cool.set(false); }
          temperature.set(Math.round(SAT.t * 2) / 2);
          saturate(false);
        });
      }); } },
    { id: 'nuclei', cam: { pos: [0, 0, 9], look: [0, 0, 0], narrow: { pos: [-.2, 0, 7.4], look: [-.2, 0, 0] } },
      enter() { places.show('micro-nuclei', () => {
        state('air');
        shownSize = ''; nucleiAt(0); NU.vap.pose(0);
        for (const [name, lab] of Object.entries(labN)) if (!L.stage.portrait || !['sulphate', 'soot', 'dust'].includes(name)) lab.show();
        labN.scale.show({ n: L.num(.1, 1) });
        if (L.motion >= 1) L.loop((t) => nucleiAt(t));
      }); } },
    { id: 'sizes', cam: { pos: [0, 0, 8.6], look: [0, -.1, 0], narrow: { pos: [0, 0, 6.2], look: [0, -.15, 0] } },
      enter() { places.show('micro-sizes', () => {
        state('air');
        panel = null;
        const slider = L.control({ id: 'drop-size', kind: 'range', label: 'dropDiameter', min: 0, max: 100, step: 1, value: Math.round(sizePosition(2, LO, HI) * 100),
          show: (v) => sizeName(Math.round(sizePosition(SZ.d, LO, HI) * 100) === v ? SZ.d : nice(sizeAt(v / 100, LO, HI))),
          onInput: (v) => { const d = nice(sizeAt(v / 100, LO, HI)); chips.set(d); resize(d); } });
        const chips = L.control({ id: 'drop-presets', kind: 'choice', value: 2,
          options: [[LO, 'dropPresetCloud'], [.3, 'dropPresetDrizzle'], [2, 'dropPresetRain'], [5, 'dropPresetLarge'], [7, 'dropPresetTooLarge']].map(([value, label]) => ({ value, label })),
          onInput: (v) => { SZ.d = v; slider.set(Math.round(sizePosition(v, LO, HI) * 100)); resize(v); } });
        panel = { size: { speed: L.readout({ label: 'dropTerminalVelocity' }), time: L.readout({ label: 'dropFallTime' }), volume: L.readout({ label: 'dropVolume' }), regime: L.readout({ label: 'dropRegime' }) } };
        note('dropRescaled');
        SZ.d = 2; resize(2);
        SZ.burst.set(.5);
        L.loop((t) => {
          const d = SZ.d;
          if (d > BREAK_UP) SZ.burst.set(L.motion >= 1 ? (t / 5.5 + .5) % 1 : .5);
          // a large drop is never quite at rest: it quivers about its equilibrium shape
          const quiver = d > 1 && d <= BREAK_UP ? .012 * smooth(1, 4, d) * Math.sin(t * (30 / Math.pow(d, 1.5) + 3)) * L.motion : 0;
          SZ.drop.scale.set(1 + quiver, 1 - 2 * quiver, 1 + quiver);
        });
      }); } },
    { id: 'growth', cam: { pos: [0, 0, 11.2], look: [0, -.1, 0], narrow: { pos: [0, 0, 9.6], look: [0, 0, 0] } },
      enter() { places.show('micro-growth', () => {
        state('air');
        // the step opens a minute into the collector's fall, with the crystal half grown
        WARM.reset();
        for (let n = 0; n < 1500; n++) WARM.advance(1 / 30);
        shownCatch = -1; growthAt(0); COLD.vap.pose(0);
        const hidden = L.stage.portrait ? ['past', 'water', 'scale'] : ['scaleShort'];
        for (const [name, lab] of Object.entries(labG)) if (!hidden.includes(name)) lab.show();
        if (L.stage.portrait) labG.scaleShort.show({ n: L.num(100) });
        if (L.motion >= 1) L.loop((t, dt) => { WARM.advance(Math.min(dt, .05)); growthAt(t); });
      }); } },
  ];

  return { steps };
}
