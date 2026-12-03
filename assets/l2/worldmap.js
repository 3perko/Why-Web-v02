// Level 2: a flat map of the world as an exhibit. A board leans back on a low white plinth like a drafting table;
// daylight and night slide across the map, a small Sun on a rail above it marks where it is noon, and pins mark cities.
// Scale: the map face is `width` units wide for 360° of longitude (equal steps of longitude and latitude), cut off at
// latTop and latBottom. The exhibit stands on y = 0 and is centred on x = 0; the face looks towards +Z and up.
// Inside `.board` the map lies in the XY plane: x = east, y = up the board, z = out of the face.
import * as THREE from 'three';
import { ball, rbox, rcyl, mesh, group, anchor } from '../shared/shapes.js';
import { cached, canvasTex, glowTex, rng, tone, hex, smooth, RAD } from '../shared/util.js';
import { drawLand } from '../shared/landmass.js';
import { sunBall } from './garden-sun.js';

const TEX_W = 2048;
const wrap180 = (lon) => ((lon + 180) % 360 + 360) % 360 - 180;

/** Runs draw(g, w, hFull) on a canvas that shows only the latitudes latTop…latBottom of a whole-world picture w × w/2. */
function cropped(latTop, latBottom, draw, opts) {
  const hFull = TEX_W / 2, h = Math.round(hFull * (latTop - latBottom) / 180);
  return canvasTex(TEX_W, h, (g) => { g.translate(0, -(90 - latTop) / 180 * hFull); draw(g, TEX_W, hFull); }, opts);
}

// lines of longitude every 15° (one hour of the Earth's turn) and the equator
function graticule(g, w, h, colour, equator) {
  g.strokeStyle = colour; g.lineWidth = 1.6;
  for (let lon = -165; lon < 180; lon += 15) { const x = (lon + 180) / 360 * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.strokeStyle = equator; g.lineWidth = 2; g.setLineDash([10, 9]);
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); g.setLineDash([]);
}

/** The map by day: soft blue sea with a paler shelf along the coasts, green land, sand and ice. */
function dayTex(P, latTop, latBottom) {
  return cached(`l2-map-day${latTop},${latBottom}`, () => cropped(latTop, latBottom, (g, w, h) => {
    const sea = tone(P.water, { l: .2, s: -.12 }), land = P.land;
    g.fillStyle = hex(sea); g.fillRect(0, 0, w, h);
    drawLand(g, w, h, { land: hex(tone(sea, { l: .055 })) }, { smooth: true, fat: 11 });
    graticule(g, w, h, 'rgba(255, 255, 255, .34)', 'rgba(255, 255, 255, .6)');
    drawLand(g, w, h, { land, ice: P.ice, sand: hex(tone(P.sand, { l: .02 })), sea: hex(sea), edge: hex(tone(land, { l: -.13, s: -.05 })) }, { smooth: true, edgeWidth: 1.7 });
    graticule(g, w, h, 'rgba(255, 255, 255, .13)', 'rgba(255, 255, 255, .2)');
  }));
}

// where many people live: [longitude, latitude, spread in degrees, number of lights]
const LIGHTS = [[-78, 39, 7, 70], [-92, 36, 8, 40], [-119, 36, 3.5, 22], [-100, 21, 4, 22], [-47, -22, 5, 40], [-60, -33, 4, 16], [-75, 5, 4, 14], [-70, -30, 3, 6],
  [4, 49, 8, 90], [20, 46, 8, 40], [38, 54, 9, 40], [31, 29, 2, 14], [5, 8, 6, 34], [29, -27, 3, 14], [36, 0, 4, 14], [47, 32, 6, 24], [70, 32, 5, 20],
  [79, 22, 7.5, 100], [114, 31, 8, 100], [138, 36, 2.6, 28], [127, 37, 1.4, 9], [103, 14, 6, 32], [110, -7, 2.4, 14], [121, 15, 2, 8], [149, -34, 4, 16], [116, -32, 1, 5], [60, 56, 14, 24], [90, 52, 12, 14]];

/** The map by night: deep blue, the land a shade lighter, with a hint of city lights. */
function nightTex(latTop, latBottom, cities) {
  return cached(`l2-map-night${latTop},${latBottom}`, () => {
    const hFull = TEX_W / 2, top = (90 - latTop) / 180 * hFull, h = Math.round(hFull * (latTop - latBottom) / 180);
    // the lights are scattered first, then kept only where there is land
    const dots = document.createElement('canvas'); dots.width = TEX_W; dots.height = h;
    const d = dots.getContext('2d'), rnd = rng(21), bell = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
    const dot = (lon, lat, r, a) => {
      const x = (lon + 180) / 360 * TEX_W, y = (90 - lat) / 180 * hFull - top, grad = d.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(255, 226, 150, ${a})`); grad.addColorStop(.45, `rgba(255, 200, 110, ${a * .55})`); grad.addColorStop(1, 'rgba(255, 190, 90, 0)');
      d.fillStyle = grad; d.beginPath(); d.arc(x, y, r, 0, Math.PI * 2); d.fill();
    };
    for (const [lon, lat, spread, n] of LIGHTS) for (let i = 0; i < n; i++) dot(lon + bell() * spread, lat + bell() * spread * .8, 2.6 + rnd() * 3.4, .5 + rnd() * .5);
    for (const [lat, lon] of cities) dot(lon, lat, 9, 1);
    const land = document.createElement('canvas'); land.width = TEX_W; land.height = h;
    const l = land.getContext('2d');
    l.save(); l.translate(0, -top); drawLand(l, TEX_W, hFull, { land: '#fff' }, { smooth: true }); l.restore();
    l.globalCompositeOperation = 'source-in'; l.drawImage(dots, 0, 0);
    return cropped(latTop, latBottom, (g, w, hh) => {
      // (fixed colours: a darker and a lighter step of the palette's night blue)
      const sea = '#222e66', ground = '#33448a';
      g.fillStyle = sea; g.fillRect(0, 0, w, hh);
      graticule(g, w, hh, 'rgba(150, 170, 235, .16)', 'rgba(150, 170, 235, .3)');
      drawLand(g, w, hh, { land: ground, ice: '#8e9bc9', sea, edge: '#5467b2' }, { smooth: true, edgeWidth: 1.5 });
      graticule(g, w, hh, 'rgba(150, 170, 235, .07)', 'rgba(150, 170, 235, .1)');
      g.drawImage(land, 0, top);
    });
  });
}

/** A city pin standing on the map face (built in the board's frame: it points along +Z). .setLit(k): 1 = daylight, 0 = night. */
function cityPin(L) {
  const P = L.style.PAL, g = group(); g.name = 'city-pin';
  mesh(rcyl(.018, .013, .36, .004, 8), L.mat('metal'), { parent: g, rot: [Math.PI / 2, 0, 0], cast: false });
  mesh(rcyl(.04, .03, .02, .006, 14), L.mat('metal'), { parent: g, rot: [Math.PI / 2, 0, 0], cast: false });
  const head = anchor(g, [0, 0, .4]);
  const dim = mesh(ball(20), L.mat('night', { color: tone(P.night, { l: .3, s: -.1 }) }), { parent: head, scale: .1, cast: false });
  const lit = mesh(ball(20), L.mat('glow', { color: '#ffc93a' }), { parent: head, scale: .12, cast: false });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(2), color: '#ffe08a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.scale.setScalar(.8); head.add(halo);
  g.head = head; g.lit = 1;
  g.setLit = (k) => {
    g.lit = k;
    const on = k > .5, s = on ? .6 + .4 * smooth(.5, 1, k) : 1 - .25 * smooth(0, .5, k);         // the head switches in the middle of twilight
    lit.visible = on; dim.visible = !on; halo.visible = on;
    lit.scale.setScalar(.12 * s); dim.scale.setScalar(.1 * s); halo.material.opacity = on ? smooth(.5, 1, k) * .85 : 0;
    return g;
  };
  return g;
}

/**
 * opts: width, latTop, latBottom (degrees), tilt (how far the board leans back from upright, radians),
 *       cities: [[latitude, longitude], …] (a pin for each).
 *   .setTime(utcHours)   slides the daylight to its place at this universal time and moves the Sun marker
 *   .sunLon              longitude in degrees where it is noon right now
 *   .daylight(lat, lon)  sine of the Sun's height there: above 0 = day
 *   .place(lat, lon)     position on the face in the board's frame
 *   .pins[i]             the pins, in the order of `cities`; .pins[i].head is the anchor for a Label
 *   .board, .sun, .centre (anchor in the middle of the face)
 */
export function worldMap(L, { width = 10, latTop = 80, latBottom = -58, tilt = .42, cities = [] } = {}) {
  const P = L.style.PAL, g = group(); g.name = 'world-map';
  const W = width, H = W * (latTop - latBottom) / 360, FACE = .095, white = L.mat('stand');
  const brass = L.mat('brass', { metal: .3, rough: .44 });           // satin brass: without a room to mirror, strong metal would turn dark

  /* the surface: a matte map whose colour is blended between a day look and a night look by the Sun's height */
  const U = { uNight: { value: nightTex(latTop, latBottom, cities) }, uSunLon: { value: 0 }, uLat: { value: new THREE.Vector2(latTop * RAD, latBottom * RAD) } };
  const face = new THREE.MeshStandardMaterial({ map: dayTex(P, latTop, latBottom), roughness: .88, metalness: 0 });
  face.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNight;\nuniform float uSunLon;\nuniform vec2 uLat;')
      .replace('#include <map_fragment>', /* glsl */`
        vec3 dayLook = texture2D(map, vMapUv).rgb, nightLook = texture2D(uNight, vMapUv).rgb;
        float lon = (vMapUv.x - 0.5) * 6.28318530718, lat = mix(uLat.y, uLat.x, vMapUv.y);
        // The equinox case: the Sun stands over the equator, so the edge of night follows two meridians and runs
        // straight from pole to pole. sunHeight is the sine of the Sun's height above the horizon at this place.
        float sunHeight = cos(lat) * cos(lon - uSunLon);
        float day = smoothstep(-0.11, 0.09, sunHeight);                                   // twilight is a soft edge
        float dusk = smoothstep(-0.05, 0.05, sunHeight) * (1.0 - smoothstep(0.05, 0.3, sunHeight));
        vec3 look = mix(nightLook, dayLook * (0.95 + 0.07 * sunHeight), day) + vec3(1.0, 0.6, 0.28) * dusk * 0.06;
        // a dotted line along the meridian where it is noon
        float off = abs(atan(sin(lon - uSunLon), cos(lon - uSunLon)));
        float noon = (1.0 - smoothstep(0.0045, 0.0085, off)) * step(0.5, fract(vMapUv.y * 26.0));
        look = mix(look, vec3(1.0, 0.86, 0.42), noon * 0.75);
        diffuseColor.rgb *= look;`);
  };

  /* the plinth, in the manner of the level's exhibit stands: white, a wider step below, one brass inlay */
  const STEP = .16, TOP = STEP + .3, lean = (H / 2 + .3) * Math.sin(tilt), depth = 2 * lean + 1.5, midZ = -lean * .5 + .1;
  mesh(rbox(W + 1.5, .3 + .1, depth, .09), white, { parent: g, pos: [0, TOP - .2, midZ] });
  mesh(rbox(W + 1.9, STEP, depth + .4, .06), L.mat('stand', { color: '#e9e7e2' }), { parent: g, pos: [0, STEP / 2, midZ], cast: false });
  mesh(rbox(W + .9, .012, .05, .005), brass, { parent: g, pos: [0, TOP, midZ + depth / 2 - .32], cast: false });
  // a soft shadow on the studio floor around the plinth
  const under = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex(1.1), color: '#3b4870', transparent: true, opacity: .34, depthWrite: false, fog: false }));
  under.rotation.x = -Math.PI / 2; under.position.set(0, .004, midZ); under.scale.set((W + 1.9) * 1.55, (depth + .4) * 2.5, 1); under.renderOrder = -1; g.add(under);

  /* board and trim; two feet hold its lower edge, two struts prop it from behind */
  const board = group(g); board.name = 'board';
  const rise = TOP + .16 + (H / 2 + .3) * Math.cos(tilt);
  board.position.set(0, rise, 0); board.rotation.x = -tilt;
  mesh(rbox(W + .6, H + .6, .19, .075), white, { parent: board });
  mesh(new THREE.PlaneGeometry(W, H), face, { parent: board, pos: [0, 0, FACE + .002], cast: false });
  for (const s of [-1, 1]) {
    mesh(rbox(W + .07, .035, .03, .012), brass, { parent: board, pos: [0, s * (H / 2 + .017), FACE + .008], cast: false });
    mesh(rbox(.035, H + .07, .03, .012), brass, { parent: board, pos: [s * (W / 2 + .017), 0, FACE + .008], cast: false });
  }
  for (const s of [-1, 1]) {
    mesh(rbox(.5, .2, .34, .06), white, { parent: g, pos: [s * (W / 2 - .9), TOP + .08, lean + .02] });
    const top = new THREE.Vector3(s * (W / 2 - 1.2), rise + H * .22 * Math.cos(tilt), -H * .22 * Math.sin(tilt) - .1), foot = new THREE.Vector3(top.x, TOP, top.z - 1.0);
    const strut = mesh(rcyl(.045, .045, top.distanceTo(foot), .01, 12), brass, { parent: g, pos: foot.toArray() });
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize());
  }

  /* the Sun marker: it rides a brass rail above the map and stands over the meridian where it is noon */
  const RAIL = H / 2 + .78, railZ = FACE + .16;
  mesh(rcyl(.018, .018, W + .36, .006, 10), brass, { parent: board, pos: [-(W + .36) / 2, RAIL, railZ], rot: [0, 0, -Math.PI / 2], cast: false });
  for (const s of [-1, 1]) {
    mesh(rcyl(.03, .03, RAIL - H / 2 - .26, .008, 10), brass, { parent: board, pos: [s * (W / 2 + .15), H / 2 + .28, railZ], cast: false });
    mesh(ball(12), brass, { parent: board, pos: [s * (W / 2 + .18), RAIL, railZ], scale: .05, cast: false });
  }
  const sun = group(board); sun.position.set(0, RAIL, railZ);
  const bead = sunBall(L, { r: .2, halo: 2.6, rays: 12 }); sun.add(bead);
  mesh(rcyl(.012, .012, RAIL - H / 2 - .36, .004, 8), brass, { parent: sun, pos: [0, -(RAIL - H / 2 - .02), 0], cast: false });   // a pointer down to the map
  mesh(rcyl(.0, .05, .09, .002, 12), brass, { parent: sun, pos: [0, -(RAIL - H / 2 + .03), 0], cast: false });

  /* pins */
  const place = (lat, lon, out = new THREE.Vector3()) => out.set(wrap180(lon) / 360 * W, ((lat - latBottom) / (latTop - latBottom) - .5) * H, FACE + .004);
  const pins = cities.map(([lat, lon]) => { const p = cityPin(L); place(lat, lon, p.position); p.userData = { lat, lon }; board.add(p); return p; });

  g.board = board; g.sun = sun; g.pins = pins; g.place = place; g.sunLon = 0; g.size = { w: W, h: H };
  g.centre = anchor(board, [0, 0, FACE]);
  g.daylight = (lat, lon) => Math.cos(lat * RAD) * Math.cos((lon - g.sunLon) * RAD);
  g.setTime = (utc) => {
    // the Sun stands over the meridian whose local solar time is 12: 15° further west for every hour
    const lon = g.sunLon = wrap180((12 - utc) * 15);
    U.uSunLon.value = lon * RAD;
    sun.position.x = lon / 360 * W;
    const fade = smooth(180, 172, Math.abs(lon));                     // it leaves at one end of the rail and returns at the other
    bead.setFade(fade); sun.visible = bead.visible; sun.scale.setScalar(.3 + .7 * fade);
    for (const p of pins) p.setLit(smooth(-.11, .09, g.daylight(p.userData.lat, p.userData.lon)));
    return g;
  };
  g.setTime(12);
  return g;
}
