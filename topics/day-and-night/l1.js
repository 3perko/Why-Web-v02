// Day and night, level 1 (ages 3–6): a picture-book story in two places.
//   "home"  — a little house on a floating island: morning with the Sun, evening with the Moon and the stars;
//   "space" — the same house seen from far away, riding on a big ball that turns like a merry-go-round.
// No text lives here: step texts, button names and quiz questions come from the content file by key.
import * as THREE from 'three';
import { group, anchor } from '../../assets/shared/shapes.js';
import { glowTex } from '../../assets/shared/util.js';
import { placeSwitcher } from '../../core/places.js';
import { sun, moon, earth, dayNightBadge } from '../../assets/l1/sky-friends.js';
import { island, house, tree, child, cloud, stars, flowers, bush } from '../../assets/l1/home.js';

export default function build(L) {
  /* ------------------------------------------------------------ home: the island */
  const home = group(L.scene); home.name = 'home';
  home.add(island(L, { r: 5 }));
  const cottage = house(L); cottage.position.set(-1.0, 0, -.8); cottage.rotation.y = .3; home.add(cottage);
  const oak = tree(L); oak.position.set(2.7, 0, -1.3); home.add(oak);
  const kid = child(L); kid.position.set(1.2, 0, 1.7); kid.rotation.y = -.15; kid.scale.setScalar(1.35); home.add(kid);
  for (const [x, z, s] of [[-3.3, .5, 1], [3.5, 1.1, .8], [-2.7, -2.4, 1.2], [1.2, -2.6, .9]]) { const b = bush(L, { s }); b.position.set(x, 0, z); home.add(b); }
  home.add(flowers(L, [[-2.4, 2.2], [-1.5, 3.0], [-.3, 2.7], [2.4, 2.5], [3.1, 2.0], [.6, 3.5], [-3.3, 1.8], [2.0, 3.3], [-.8, 3.9], [3.9, .2], [-4.0, -.4], [1.8, .5]]));
  const clouds = [[-6.6, 4.2, -3.2, 1.1], [1.0, 7.4, -4.5, 1.35], [6.4, 5.0, -5, 1.2], [-1.8, 8.8, -8, 1.0]].map(([x, y, z, s], i) => { const c = cloud(L, { seed: i + 1 }); c.position.set(x, y, z); c.scale.setScalar(s); home.add(c); return c; });
  const sunA = sun(L); sunA.scale.setScalar(1.25); home.add(sunA);
  const moonA = moon(L); moonA.scale.setScalar(1.05); home.add(moonA);
  home.add(stars(L, { count: 110, radius: 55, minY: .06, centre: [0, -6, 0], seed: 4 }));
  const SUN_UP = [-3.7, 6.0, -2.5], SUN_DOWN = [-8.5, -2.4, -5], MOON_UP = [3.6, 6.3, -2.5], MOON_DOWN = [7.5, -1.5, -5];

  /* ------------------------------------------------------------ space: the Sun and the turning Earth */
  const space = group(L.scene); space.name = 'space';
  const SUN_POS = new THREE.Vector3(-3.7, .45, 0), EARTH_POS = new THREE.Vector3(2.6, 0, 0);
  const sunB = sun(L); sunB.position.copy(SUN_POS); sunB.scale.setScalar(1.4); space.add(sunB);
  const world = earth(L); world.position.copy(EARTH_POS); world.scale.setScalar(2.3); space.add(world);
  const toSun = SUN_POS.clone().sub(EARTH_POS).normalize(); world.setSun(toSun);
  const moonB = moon(L); moonB.position.set(2.9, .4, 0); moonB.scale.setScalar(1.6); space.add(moonB);
  space.add(stars(L, { count: 170, radius: 70, minY: -.85, seed: 7 }));
  // sunshine: a soft beam and sparkles that travel from the Sun to the Earth
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 1.3, 1, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: .07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  beam.position.copy(SUN_POS).lerp(EARTH_POS, .5); beam.scale.y = SUN_POS.distanceTo(EARTH_POS) - 2.2;
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), EARTH_POS.clone().sub(SUN_POS).normalize()); space.add(beam);
  const sparkles = Array.from({ length: 16 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(2.4), color: '#fff6c8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.userData = { u: i / 16, a: i * 2.4, r: .25 + (i * .37 % 1) * .95 }; space.add(s); return s;
  });
  // two tiny houses ride on the Earth; a badge above each shows whether it has day or night
  const HOUSE_LAT = 56, HOUSE_LEAN = -.5;    // leaning back, the houses show the reader their door
  const mine = house(L, { simple: true }), friend = house(L, { simple: true, roof: '#4f8ff7', wall: '#ffe9f0', door: '#ff7eb6' });
  const badges = [mine, friend].map((h, i) => {
    h.scale.setScalar(.135); world.place(h, HOUSE_LAT, i ? 100 : -80, HOUSE_LEAN);
    // the badge floats straight above the house, not along its lean
    const b = dayNightBadge(L); b.position.set(0, 4.7 * Math.cos(HOUSE_LEAN), -4.7 * Math.sin(HOUSE_LEAN)); b.scale.setScalar(2.9); h.add(b); return b;
  });
  L.anim(space, (t) => {
    [mine, friend].forEach((h, i) => { if (!h.visible) return; const d = world.daylight(h); h.setLit(d < -.05); badges[i].set(d); });
    for (const s of sparkles) {
      const d = s.userData, u = (d.u + t * .16) % 1, fade = Math.sin(u * Math.PI);
      s.position.copy(SUN_POS).lerp(EARTH_POS, .16 + u * .62); s.position.y += Math.sin(d.a) * d.r * (1 - u * .3); s.position.z += Math.cos(d.a) * d.r * (1 - u * .3);
      s.scale.setScalar((.28 + .12 * Math.sin(t * 5 + d.a)) * fade); s.material.opacity = fade * .9 * beam.material.opacity / .07;
    }
  });

  /* ------------------------------------------------------------ switching between the two places */
  const places = placeSwitcher(L); places.add('home', home); places.add('space', space);
  const at = (name, fn) => places.show(name, fn);
  // angle of the Earth at which my house is in the middle of the day side
  const NOON = 0;
  const turnTo = (angle, dur = 1.6) => { world.speed = 0; L.tween(world, { angle: world.angle + Math.atan2(Math.sin(angle - world.angle), Math.cos(angle - world.angle)) }, { dur }); };
  const spaceState = ({ earthOn = true, moonOn = false, friendOn = false, badgesOn = false, beamOn = true, sunMood = 'smile', earthMood = 'smile' }) => {
    L.env('space', { dur: 1 }); L.sunFrom(toSun.x, toSun.y + .12, toSun.z + .25, 0);
    L.shadowCenter.copy(EARTH_POS); L.shadowSize = 5;
    world.visible = earthOn; moonB.visible = moonOn; friend.visible = friendOn; mine.visible = earthOn;
    for (const b of badges) L.toggle(b, badgesOn);
    L.tween(beam.material, { opacity: beamOn && earthOn ? .07 : 0 }, { dur: .8 });
    sunB.setMood(sunMood).wave(false); world.setMood(earthMood);
    sunB.position.copy(SUN_POS);
  };

  const steps = [
    { id: 'morning', cam: { pos: [0, 3.8, 17.5], look: [0, 3.0, 0], narrow: { pos: [0, 4.4, 20], look: [-.2, 3.0, 0] } },
      enter() { at('home', () => {
        L.env('day', { dur: 2.6 }); L.sunFrom(-.5, .85, .55, 2);
        L.shadowCenter.set(0, 0, 0); L.shadowSize = 9;
        L.show(sunA); L.move(sunA, SUN_UP, 2.2, 'out'); sunA.setMood('happy').wave(true); L.after(3.5, () => sunA.wave(false));
        L.move(moonA, MOON_DOWN, 1.6); L.hide(moonA);
        cottage.setLit(false);
        kid.visible = true; kid.setPose('wave').setMood('happy'); L.after(4, () => kid.setPose('idle').setMood('smile'));
        for (const c of clouds) L.show(c);
      }); } },
    { id: 'evening', cam: { pos: [1.4, 3.2, 17], look: [.2, 3.0, 0], narrow: { pos: [.6, 4.2, 20], look: [0, 3.0, 0] } },
      enter() { at('home', () => {
        L.env('night', { dur: 3 }); L.sunFrom(.55, .7, .5, 3);
        L.shadowCenter.set(0, 0, 0); L.shadowSize = 9;
        sunA.setMood('smile').wave(!L.instant); L.move(sunA, SUN_DOWN, 2.6, 'in'); L.after(2.5, () => { sunA.wave(false); L.hide(sunA, .2); });
        L.after(1.4, () => { L.show(moonA, .9); L.move(moonA, MOON_UP, 2.4, 'out'); });
        moonA.setMood('sleepy');
        L.after(1.8, () => cottage.setLit(true));
        kid.visible = true; kid.setPose('sleepy').setMood('sleepy');
        L.hide(clouds[0]); L.hide(clouds[3]);
      }); } },
    { id: 'big-ball', cam: { pos: [-.5, 1.2, 17.0], look: [-.55, .3, 0], narrow: { pos: [-.5, 2, 21], look: [-.55, .2, 0] } },
      enter() { at('space', () => {
        spaceState({}); turnTo(NOON + .5, 1.2);
      }); } },
    { id: 'turning', cam: { pos: [-.2, 2.6, 17.0], look: [-.5, .4, 0], narrow: { pos: [-.5, 3, 21], look: [-.55, .3, 0] } },
      enter() { at('space', () => {
        spaceState({ badgesOn: true });
        world.speed = .55;
        L.control({ id: 'turn', kind: 'button', label: 'turn', icon: 'retry', onInput: () => { world.speed = 3.4; L.instant = false; L.tween(world, { speed: .55 }, { dur: 2.4, ease: 'out' }); world.setMood('happy'); L.after(2.2, () => world.setMood('smile')); } });
        const hint = document.createElement('p'); hint.className = 'sim-note'; hint.textContent = L.t('turnHint'); L.widget(hint);
      }); } },
    { id: 'friends', cam: { pos: [.2, 4.4, 16.6], look: [-.5, .5, 0], narrow: { pos: [-.3, 4.6, 20.5], look: [-.55, .4, 0] } },
      enter() { at('space', () => {
        spaceState({ friendOn: true, badgesOn: true });
        world.speed = .42;
      }); } },
    { id: 'remember', cam: { pos: [-.5, 1.6, 16.6], look: [-.55, .3, 0], narrow: { pos: [-.5, 2, 21.5], look: [-.55, .2, 0] } },
      enter() { at('space', () => {
        spaceState({ friendOn: true, badgesOn: true, sunMood: 'happy' });
        sunB.wave(true); L.after(3, () => sunB.wave(false));
        world.speed = .5;
      }); } },
  ];

  /* ------------------------------------------------------------ quiz: questions answered by tapping in the picture */
  const quiz = {
    'who-shines': { cam: { pos: [-.5, 1.2, 16.2], look: [-.55, .4, 0], narrow: { pos: [-.5, 2, 21], look: [-.55, .2, 0] } },
      targets: { sun: { anchor: sunB, r: 1.6 }, moon: { anchor: moonB, r: 1.7 } },
      enter() { at('space', () => { spaceState({ earthOn: false, moonOn: true, sunMood: 'smile' }); moonB.setMood('sleepy'); }); },
      onAnswer(id, right) { if (right) sunB.setMood('happy').cheer(); else moonB.setMood('surprised'); } },
    'where-night': { cam: { pos: [.3, 4.2, 15.4], look: [-.35, .6, 0], narrow: { pos: [2.6, 4.2, 14], look: [2.6, .5, 0] } },
      targets: { dark: { anchor: anchor(friend, [0, 1.5, 0]), r: .62 }, light: { anchor: anchor(mine, [0, 1.5, 0]), r: .62 } },
      enter() { at('space', () => { spaceState({ friendOn: true }); turnTo(NOON + .12, .8); }); },
      onAnswer(id, right) { if (right) { world.setMood('happy'); badges.forEach((b) => L.show(b)); } } },
    'what-turns': { cam: { pos: [-.5, 1.4, 16.2], look: [-.55, .3, 0], narrow: { pos: [-.5, 2, 21], look: [-.55, .2, 0] } },
      targets: { earth: { anchor: world, r: 2.3 }, sun: { anchor: sunB, r: 1.6 } },
      enter() { at('space', () => { spaceState({ friendOn: true }); turnTo(NOON + .5, .8); }); },
      onAnswer(id, right) { if (right) { world.setMood('happy'); L.instant = false; world.speed = 3.2; L.tween(world, { speed: .5 }, { dur: 3, ease: 'out' }); sunB.setMood('happy').cheer(); } else sunB.setMood('wink'); } },
  };

  return { steps, quiz, quizScene: steps[5] };
}
