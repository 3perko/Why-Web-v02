// Where does rain come from, level 1 (ages 3–6): the journey of a little drop of water, told in one small world.
// A floating island that is half sea and half land: the drop lives in the sea, the Sun warms her, she floats up and
// becomes too tiny to see, the tiny drops cuddle into a cloud, the cloud grows grey and heavy and rains on the hill,
// and the stream and the river carry the drops home to the sea.
// No text lives here: step texts, button names and quiz questions come from the content file by key.
import * as THREE from 'three';
import { group, anchor } from '../../assets/shared/shapes.js';
import { clamp, lerp, smooth, TAU } from '../../assets/shared/util.js';
import { sun } from '../../assets/l1/sky-friends.js';
import { tree, bush } from '../../assets/l1/home.js';
import { drop, cloudFriend, twinkles, droplets, rainfall } from '../../assets/l1/water-friends.js';
import { seaside, posies, bendyArrow } from '../../assets/l1/seaside.js';

export default function build(L) {
  /* ------------------------------------------------------------ the world */
  const world = seaside(L); L.scene.add(world);
  const { sea, river } = world;
  const onLand = (x, z) => [x, world.height(x, z), z];
  for (const [x, z, s] of [[-4.5, 1.5, .62], [1.25, -2.75, .5]]) { const t = tree(L); t.position.set(...onLand(x, z)); t.scale.setScalar(s); world.add(t); }
  for (const [x, z, s] of [[-4.9, -.2, .8], [-3.7, 3.7, .7], [.5, -1.3, .65], [2.0, -4.4, .6]]) { const b = bush(L, { s }); b.position.set(...onLand(x, z)); world.add(b); }
  const posy = posies(L, [[-3.3, .9], [-3.7, 2.5], [-1.0, 1.5], [-4.4, 3.1], [-3.0, 4.0], [-.5, -.7], [.3, -2.3], [-5.0, .9], [-3.5, -.6], [-3.9, -1.7], [-.9, -1.9], [-2.9, .1], [-1.5, 2.2], [1.5, -1.4]].map(([x, z]) => onLand(x, z)));
  world.add(posy);

  /* ------------------------------------------------------------ the cast */
  const sunA = sun(L); sunA.scale.setScalar(1.15); L.scene.add(sunA);
  const SUN_SEA = [5.1, 3.5, -1.5], SUN_UP = [5.6, 6.3, -1.5], SUN_HIGH = [5.2, 8.3, -3], SUN_FAR = [5.0, 7.3, -3], SUN_LAND = [3.7, 6.3, -3];
  const HERO = .5, HOME = [2.4, 2.5];
  const hero = drop(L, { bow: '#ff6fae', seed: 1 });
  const friends = [[.9, 3.7, .34, '#9be6ff'], [3.95, 3.3, .3, '#7fd3ff'], [4.7, 1.3, .36, '#a4e9f6'], [3.3, .4, .31, '#8fdcff'], [1.5, 1.2, .29, '#7fd3ff'], [4.9, -1.1, .33, '#9be6ff'], [3.4, -1.9, .3, '#a4e9f6']]
    .map(([x, z, size, color], i) => { const d = drop(L, { color, arms: false, seed: i + 2 }); d.userData = { home: [x, z], size, i: i + 1 }; return d; });
  hero.userData = { home: HOME, size: HERO, i: 0 };
  const actors = [hero, ...friends];
  for (const a of actors) { a.scale.setScalar(a.userData.size); L.scene.add(a); }

  const cloudHolder = group(L.scene), cloudA = cloudFriend(L); cloudHolder.add(cloudA);
  const CLOUD_A = [.3, 6.2, -.6], CLOUD_B = [-2.6, 6.0, -.7];
  cloudHolder.position.set(...CLOUD_B);
  const rainA = rainfall(L); L.scene.add(rainA); rainA.ground = world.ground;
  const cloudAt = new THREE.Vector3();
  const underCloud = () => { cloudA.bottom.getWorldPosition(cloudAt); rainA.cx = cloudAt.x; rainA.cz = cloudAt.z; rainA.top = cloudAt.y + .12 * cloudA.size; rainA.rx = 1.5 * cloudA.size; rainA.rz = .7; };
  L.anim(rainA, underCloud);
  const sparks = twinkles(L, { count: 44 }); L.scene.add(sparks);
  const mist = droplets(L, { count: 34 }); L.scene.add(mist);

  // sunshine on the sea: a soft beam from the Sun to the water
  const BEAM = .2, beamTo = new THREE.Vector3(2.6, 0, 2.2);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 1.0, 1, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fff2a6', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.renderOrder = 1; L.scene.add(beam);
  const aimBeam = (from) => { const a = new THREE.Vector3(...from); beam.position.copy(a).lerp(beamTo, .56); beam.scale.y = a.distanceTo(beamTo) * .8; beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), beamTo.clone().sub(a).normalize()); };

  // the circle of the journey: up from the sea, down as rain, back along the river
  const arrows = [
    bendyArrow(L, { points: [[4.4, 1.0, 1.4], [4.75, 2.8, 1.0], [4.0, 4.6, .4], [2.4, 5.8, -.2], [.9, 6.2, -.6]] }),
    bendyArrow(L, { points: [[-5.1, 4.9, -.4], [-5.4, 3.8, -.3], [-5.2, 2.7, -.2]] }),
    bendyArrow(L, { points: [[-3.6, -.1, 5.6], [-2.0, -.25, 6.5], [0, -.25, 6.6], [1.5, -.1, 6.0]] }),
  ];
  for (const a of arrows) L.scene.add(a);

  /* ------------------------------------------------------------ directing the drops */
  const RAINY = { top: '#7d9dd2', hor: '#e2e1f0', bot: '#d5cfe6', glowAmt: .08, sun: '#eef0ff', sunI: 1.3, sky: '#c6cef2', hemiI: 2.3, fog: '#dfe0ee' };
  /** In a still picture (screenshot mode) a step's little story starts `sec` seconds in, so that the picture tells it. */
  const head = (sec) => (L.stage.shot ? sec : 0);
  const pose = { p: new THREE.Vector3(), s: 1 }, v = new THREE.Vector3(), w = new THREE.Vector3();
  /** A drop at home: bobbing on the waves, now and then a little hop. */
  const swim = (a) => (t, o) => {
    const [x, z] = a.userData.home, i = a.userData.i, m = L.motion, size = a.userData.size;
    const px = x + Math.sin(L.time * .5 + i * 2.3) * .16 * m, pz = z + Math.cos(L.time * .4 + i * 1.7) * .12 * m;
    const hop = i ? Math.pow(Math.max(0, Math.sin(L.time * .9 + i * 2.4)), 12) * .5 * m : 0;
    o.p.set(px, sea.waveY(px, pz) + size * .76 + hop, pz); o.s = size; a.stretch = hop * 1.2; a.lean = 0;
  };
  /**
   * Gives every drop its part for the current step: script(actor, index) returns fn(t, pose) or nothing (= swim).
   * The drops glide from where the last step left them. before(t, dt) runs first in every frame.
   */
  const direct = (script, before) => {
    const instant = L.instant;
    const cast = actors.map((a, i) => ({ a, fn: (script && script(a, i)) || swim(a), p0: a.position.clone(), s0: a.visible ? a.scale.x : 0 }));
    const tick = (t, dt) => {
      before && before(t, dt);
      const k = instant ? 1 : smooth(0, 1.1, t);
      for (const c of cast) {
        c.fn(t, pose);
        c.a.position.lerpVectors(c.p0, pose.p, k);
        const s = lerp(c.s0, pose.s, k);
        c.a.visible = s > .012; c.a.scale.setScalar(Math.max(s, .012));
      }
    };
    tick(0, 0); L.loop(tick);
  };
  const moodOf = (a, m) => { if (a.face.mood !== m) a.setMood(m); };
  /** Water too tiny to see, rising from the warm sea: `n` twinkles from slot `from` on. */
  const vapour = (t, from, n, strength = 1) => {
    for (let i = 0; i < n; i++) {
      const u = (t * .13 + i * .618) % 1, x = 1.2 + (i * 2.39 % 1) * 4.1, z = -.6 + (i * 1.73 % 1) * 3.4;
      sparks.put(from + i, x + Math.sin(u * 5 + i) * .25 - u * .5, lerp(.2, 6.6, u), z, Math.sin(u * Math.PI) * (.45 + (i % 3) * .14) * strength);
    }
  };
  /** A drop that rides the river: u = 0 at the spring … 1 in the sea. */
  const ride = (a, u, size, o, sink = true) => {
    river.point(u, o.p); o.p.y += size * .72 + Math.abs(Math.sin(L.time * 5 + a.userData.i * 2)) * .05 * L.motion;
    o.s = size * Math.min(1, u * 14) * (sink ? 1 - smooth(.94, 1, u) : 1); a.lean = Math.sin(L.time * 3 + a.userData.i) * .12 * L.motion; a.stretch = 0;
  };

  /** The complete state of the world; every step says only what differs. */
  const state = ({ sunAt = SUN_FAR, sunMood = 'smile', sky = 'fair', cloudOn = true, cloudPos = CLOUD_B, fill = 0, cloudMood = 'happy', form = 1,
    rain = 0, joy = 0, flow = .5, arrowsOn = false, beamOn = false, heroMood = 'smile', friendsMood = 'smile' } = {}) => {
    L.env('day', { ...(sky === 'rainy' ? RAINY : {}), dur: 2 }); L.sunFrom(.5, .85, .5, 0);
    L.shadowCenter.set(0, 0, 0); L.shadowSize = 9;
    L.show(sunA); L.move(sunA, sunAt, 2); sunA.setMood(sunMood).wave(false);
    L.toggle(cloudHolder, cloudOn); L.move(cloudHolder, cloudPos, 2.2);
    cloudA.setFill(fill).setMood(cloudMood); cloudA.shake = 0; L.tween(cloudA, { form }, { dur: .5 });
    underCloud(); rainA.set(rain); posy.joy = joy; river.flow = flow; river.speed = .08 + flow * .06;
    for (const a of arrows) { L.toggle(a, arrowsOn); a.beat = 0; }
    aimBeam(sunAt); L.tween(beam.material, { opacity: beamOn ? BEAM : 0 }, { dur: 1.2 });
    hero.setMood(heroMood).wave(false); for (const f of friends) f.setMood(friendsMood);
    sparks.clear(); mist.clear();
  };

  /* ------------------------------------------------------------ the story */
  const steps = [
    { id: 'sea', cam: { pos: [3.6, 3.5, 13.0], look: [3.0, 1.6, 1], narrow: { pos: [3.0, 3.6, 14.5], look: [2.7, 1.6, 1] } },
      enter() {
        state({ sunAt: SUN_SEA, sunMood: 'happy', cloudOn: false, heroMood: 'happy' });
        sunA.wave(true); hero.wave(true);
        direct(null, (t) => { if (t > 5 && t < 5.2) hero.wave(false); });   // the Sun keeps waving; the drop waves back for a while
      } },

    { id: 'up', cam: { pos: [3.0, 2.4, 14.6], look: [2.7, 3.7, .5], narrow: { pos: [2.9, 2.6, 16], look: [2.7, 3.6, .5] } },
      enter() {
        state({ sunAt: SUN_UP, sunMood: 'happy', cloudOn: false, beamOn: true, heroMood: 'surprised', friendsMood: 'surprised' });
        sunA.cheer();
        const t0 = head(2.7), float = swim(hero);
        direct((a, i) => {
          if (a === hero) return (t, o) => {                 // she rises, gets smaller and smaller, and is a twinkle in the end
            const T = t + t0, k = smooth(1, 5.6, T), sway = Math.sin(T * 1.7) * .22 * k * L.motion;
            float(t, o);
            o.p.set(o.p.x + sway - k * .3, lerp(o.p.y, 4.7, k), o.p.z - k * .9);
            o.s = HERO * lerp(1, .6, smooth(1.4, 5.6, T)) * (1 - smooth(5.5, 6.5, T));
            hero.stretch = Math.sin(k * Math.PI) * .45; moodOf(hero, T < 1.9 ? 'surprised' : 'happy');
            const gone = smooth(5.5, 6.3, T), up = smooth(5.6, 9.5, T);
            sparks.put(0, o.p.x - up * .5, 4.7 + up * 2.3, o.p.z, gone * (1 - .7 * smooth(6.6, 9.5, T)));
          };
          const turn = [1, 4, 5].indexOf(i);                 // three friends follow her, one after another, again and again
          if (turn < 0) return null;
          const home = swim(a);
          return (t, o) => {
            const c = ((t + t0) / 8 + turn / 3 + .25) % 1, k = smooth(.1, .62, c), away = smooth(.6, .7, c), up = smooth(.62, 1, c);
            home(t, o);
            o.p.set(o.p.x + Math.sin(c * 14 + i) * .18 * k * L.motion, lerp(o.p.y, 4.4, k), o.p.z);
            o.s = a.userData.size * Math.min(1, c * 14) * lerp(1, .55, k) * (1 - away); a.stretch = Math.sin(k * Math.PI) * .4;
            sparks.put(1 + turn, o.p.x - up * .4, 4.4 + up * 2.4, o.p.z, away * (1 - smooth(.8, .99, c)) * .8);
          };
        }, (t) => { sparks.clear(); vapour(t + t0, 4, 22); });
      } },

    { id: 'cloud', cam: { pos: [1.5, 3.6, 14.5], look: [1.2, 6.2, 0], narrow: { pos: [2.2, 4, 17.5], look: [2.0, 6.4, 0] } },
      enter() {
        const t0 = head(9);
        state({ sunAt: SUN_HIGH, cloudPos: CLOUD_A, cloudMood: t0 ? 'happy' : 'surprised', form: t0 ? 1 : 0, heroMood: 'sleepy' });
        const C = new THREE.Vector3(...CLOUD_A), n = mist.count;
        direct((a) => (a === hero ? (t, o) => { o.p.copy(C); o.s = 0; } : null), (t) => {
          const T = t + t0;
          // brr, it is cold up here: the cloud shivers until all its friends have cuddled up
          cloudA.form = Math.max(cloudA.form, smooth(1.2, 5.4, T)); cloudA.shake = (1 - smooth(3, 5.2, T)) * .8;
          moodOf(cloudA, T < 4.6 ? 'surprised' : 'happy');
          // tiny drops come from all sides: first a twinkle (too tiny to see), close to the cloud a droplet
          sparks.clear(); mist.clear();
          const busy = 1 - .45 * smooth(5, 8, T);
          for (let j = 0; j < n; j++) {
            const c = (T * .2 + j * .618) % 1, a = j * 2.4, far = 2.2 + (j % 4) * .45;
            // they come from below and from the sides and slip in at the edge of the cloud
            const dx = Math.cos(a) * 1.6, dy = -.5 - .5 * Math.abs(Math.sin(a * 1.3)), l = Math.hypot(dx, dy), d = far * (1 - smooth(0, 1, c));
            const x = C.x + dx / l * (2.35 + d), y = C.y + dy / l * (1.15 + d * .9) + .25, z = C.z + .5;
            const s = Math.pow(Math.sin(Math.min(1, c * 1.12) * Math.PI), .6) * busy;
            if (c < .3) sparks.put(j, x, y, z, s * .8); else mist.put(j, x, y, z, s * lerp(.8, 1.5, smooth(.3, .85, c)));
          }
        });
      } },

    { id: 'rain', cam: { pos: [.3, 3.9, 20.2], look: [0, 3.0, 0], narrow: { pos: [.4, 4.2, 24.5], look: [.3, 3.0, 0] } },
      enter() {
        const still = L.stage.shot, N = 3;                   // three helpings of drops fill the cloud
        state({ sunAt: SUN_FAR, fill: still ? 1 : 0, rain: still ? 1 : 0, sky: still ? 'rainy' : 'fair', joy: still ? 1 : 0, flow: still ? 1 : .5, friendsMood: 'happy' });
        const sim = { fill: still ? N : 0, flying: [], rain: still ? 9 : 0, heavy: 0, next: 1.5, byHand: false, fall: still ? 9 : -1 };
        const launch = () => { if (sim.heavy <= 0 && sim.flying.length < 3 && (sim.rain > 0 || sim.fill + sim.flying.length < N)) sim.flying.push({ age: 0, from: [0, 1, 2].find((k) => !sim.flying.some((f) => f.from === k)) }); };
        const arrive = () => {
          if (sim.rain > 0) { sim.rain = Math.max(sim.rain, 6); return; }
          sim.fill++; cloudA.setFill(sim.fill / N);
          if (sim.fill >= N) { sim.heavy = 1.8; cloudA.setMood('surprised'); } else cloudA.setMood('smile');
        };
        const startRain = () => {
          sim.rain = 10; if (sim.fall < 0) sim.fall = 0;
          cloudA.setMood('happy'); rainA.set(1); posy.joy = 1; river.flow = 1; river.speed = .14; L.env('day', { ...RAINY, dur: 1.6 }); sunA.setMood('sleepy');
        };
        const stopRain = () => {
          sim.fill = 0; sim.next = 4;
          cloudA.setFill(0).setMood('happy'); rainA.set(0); posy.joy = 0; L.env('day', { dur: 2.6 }); sunA.setMood('smile');
        };
        L.control({ id: 'more-drops', kind: 'button', label: 'moreDrops', onInput: () => { L.instant = false; sim.byHand = true; launch(); } });
        const hint = document.createElement('p'); hint.className = 'sim-note'; hint.textContent = L.t('rainHint'); L.widget(hint);
        const spring = river.point(.012, new THREE.Vector3());
        direct((a) => (a === hero ? (t, o) => {                // she is in the cloud; with the rain she falls and lands by the spring
          const k = clamp(sim.fall / 1.2), size = HERO * .58;
          cloudA.bottom.getWorldPosition(o.p); o.p.x += .5; o.p.z += .6;
          o.p.lerp(v.set(spring.x - .05, spring.y + size * .8, spring.z + .1), k * k);
          o.s = sim.fall < 0 ? 0 : size * Math.min(1, sim.fall * 5); hero.stretch = k < 1 ? .5 : 0; hero.lean = 0;
          moodOf(hero, 'happy'); hero.wave(sim.fall > 1.6 && sim.fall < 5);
        } : null), (t, dt) => {
          if (dt > 0 && L.instant && !still) L.instant = false;   // what happens later in this step is animated, even after an entry without animation
          sparks.clear(); mist.clear();
          cloudA.bottom.getWorldPosition(w); w.y += cloudA.size * .8;
          // helpings of drops on their way from the sea up into the cloud
          for (const f of sim.flying) {
            f.age += dt / 1.7;
            for (let j = 0; j < 8; j++) {
              const a = clamp(f.age * 1.25 - j * .03), e = smooth(0, 1, a), far = 1 - e;
              const x = lerp(2.3 + f.from * .9, w.x, e) + Math.sin(j * 2.4) * .5 * far + Math.sin(a * Math.PI) * 1.1, y = lerp(.1, w.y, Math.pow(a, .8)) + Math.cos(j * 1.9) * .35 * far;
              const s = Math.sin(Math.min(1, a * 1.02) * Math.PI) > 0 && a < 1 ? .55 + .5 * Math.sin(a * Math.PI) : 0;
              mist.put(f.from * 8 + j, x, y, lerp(1.6, w.z + .6, e), s); if (j % 2 === 0) sparks.put(f.from * 4 + j / 2, x + .25, y - .3, lerp(1.6, w.z + .6, e), s * .6);
            }
          }
          for (const f of sim.flying.filter((x) => x.age >= 1)) { sim.flying.splice(sim.flying.indexOf(f), 1); arrive(); }
          cloudA.shake = sim.heavy > 0 ? 1 : 0;
          if (sim.heavy > 0) { sim.heavy -= dt; if (sim.heavy <= 0) startRain(); }
          if (sim.fall >= 0) sim.fall += dt;
          if (sim.rain > 0 && !still) {                        // while it rains the cloud gets lighter again
            sim.rain -= dt; cloudA.setFill(clamp(sim.rain / 5));
            if (sim.rain <= 0) stopRain();
          }
          if (!sim.byHand && sim.rain <= 0 && sim.heavy <= 0) { sim.next -= dt; if (sim.next <= 0) { launch(); sim.next = 2.5; } }
        });
      } },

    { id: 'river', cam: { pos: [.8, 5.6, 17.4], look: [-.7, 3.0, .2], narrow: { pos: [.6, 6, 23], look: [0, 3.0, .2] } },
      enter() {
        state({ sunAt: SUN_LAND, fill: .34, rain: .5, joy: 1, flow: 1, heroMood: 'happy', friendsMood: 'happy' });
        const t0 = head(3.3), home = swim(hero), mouth = new THREE.Vector3();
        let cheered = false;
        direct((a, i) => {
          if (a === hero) return (t, o) => {                 // down the stream, along the river and home into the sea
            const T = t + t0, u = clamp((T - .5) / 8.5), back = smooth(9, 11.6, T);
            ride(hero, u * .97, HERO * lerp(.58, .78, u), o, false);
            if (back > 0) { mouth.copy(o.p); const s = o.s; home(t, o); o.p.lerpVectors(mouth, o.p, back); o.s = lerp(s, HERO, back); }
            if (back >= 1 && !cheered) { cheered = true; hero.cheer().wave(true); }
            if (T > 15) hero.wave(false);
          };
          if (i > 3) return null;                            // three friends take the same way, again and again
          return (t, o) => { const c = ((t + t0) / 9 + [.1, .44, .77][i - 1]) % 1; ride(a, Math.min(1, c / .88), a.userData.size * .72, o); if (c > .88) o.s = 0; };
        });
      } },

    { id: 'remember', cam: { pos: [0, 4.2, 21], look: [0, 3.1, 0], narrow: { pos: [.2, 4.6, 25], look: [.2, 3.1, 0] } },
      enter() {
        state({ sunAt: SUN_FAR, sunMood: 'happy', fill: .34, rain: .4, joy: 1, flow: 1, arrowsOn: true, heroMood: 'happy' });
        const t0 = head(1.6), home = swim(hero), from = new THREE.Vector3(), cloudC = new THREE.Vector3(...CLOUD_B);
        direct((a, i) => {
          if (a === hero) return (t, o) => {                 // round and round: up, into the cloud, down, and home along the river
            const c = ((t + t0) / 17) % 1;
            home(t, o);
            if (c < .3) {                                    // up from the sea, smaller and smaller, a twinkle at the end
              const k = smooth(.02, .2, c), tw = smooth(.19, .23, c), fly = smooth(.2, .3, c);
              o.p.set(o.p.x + k * 1.1, lerp(o.p.y, 4.6, k), o.p.z - k * 1.2); from.copy(o.p);
              o.s = HERO * lerp(1, .6, k) * (1 - tw); hero.stretch = Math.sin(k * Math.PI) * .4;
              v.copy(from).lerp(cloudC, fly); v.y += Math.sin(fly * Math.PI) * 1.4;
              sparks.put(0, v.x, v.y, v.z + 1, tw * (1 - smooth(.27, .3, c)) * .9);
            } else if (c < .5) {                             // in the cloud, then down with the rain
              const k = smooth(.38, .5, c), size = HERO * .58;
              river.point(.02, v); o.p.copy(cloudC).setY(cloudC.y - 1).lerp(v.setY(v.y + size * .7), k * k); o.s = size * smooth(.36, .4, c); hero.stretch = .5;
            } else if (c < .84) ride(hero, (c - .5) / .34 * .97, HERO * lerp(.58, .78, (c - .5) / .34), o, false);
            else { const k = smooth(.84, .97, c); river.point(.97, v); v.y += HERO * .5; from.copy(o.p); o.p.lerpVectors(v, from, k); o.s = HERO * lerp(.78, 1, k); }
          };
          if (i > 2) return null;
          return (t, o) => { const c = ((t + t0) / 9 + [.3, .78][i - 1]) % 1; ride(a, Math.min(1, c / .88), a.userData.size * .72, o); if (c > .88) o.s = 0; };
        }, (t) => {
          sparks.clear(); vapour(t + t0, 2, 12, .8);
          arrows.forEach((a, j) => { a.beat = Math.pow(Math.max(0, Math.sin((t + t0) * 1.5 - j * TAU / 3)), 6); });
        });
      } },
  ];

  /* ------------------------------------------------------------ quiz: questions answered by tapping in the picture */
  const wide = { pos: [.2, 4.0, 20], look: [0, 3.0, 0], narrow: { pos: [.3, 4.4, 25.5], look: [.3, 3.0, 0] } };
  const seaSpot = anchor(L.scene, [3.0, .1, 1.6]), hillSpot = anchor(L.scene, [-2.7, 1.3, -1.6]);
  const quiz = {
    'who-warms': { cam: wide, targets: { sun: { anchor: sunA, r: 2.0 }, cloud: { anchor: cloudHolder, r: 2.1 } },
      enter() { state({ sunAt: SUN_FAR }); direct(); },
      onAnswer(id, right) {
        L.instant = false;
        if (!right) { cloudA.setMood('surprised'); rainA.set(.2); L.after(1.6, () => { rainA.set(0); cloudA.setMood('happy'); }); return; }
        sunA.setMood('happy').cheer(); aimBeam(SUN_FAR); L.tween(beam.material, { opacity: BEAM }, { dur: .8 });
        hero.setMood('happy').cheer(); L.loop((t) => { sparks.clear(); vapour(t, 0, 22, smooth(0, 1.5, t)); });
      } },
    'where-rain': { cam: wide, targets: { cloud: { anchor: cloudHolder, r: 2.5 }, sea: { anchor: seaSpot, r: 2.2 } },
      enter() { state({ sunAt: SUN_FAR, fill: 1, cloudMood: 'surprised', sky: 'rainy' }); direct(); },
      onAnswer(id, right) {
        L.instant = false;
        if (right) { cloudA.setMood('happy'); rainA.set(1); posy.joy = 1; river.flow = 1; sunA.setMood('happy'); } else { hero.setMood('surprised').cheer(); L.after(1.5, () => hero.setMood('smile')); }
      } },
    'where-home': { cam: wide, targets: { sea: { anchor: seaSpot, r: 2.2 }, hill: { anchor: hillSpot, r: 1.8 } },
      enter() {
        state({ sunAt: SUN_FAR, fill: .34, rain: .4, joy: 1, flow: 1 });
        direct((a, i) => (i < 1 || i > 3 ? null : (t, o) => { const c = (t / 9 + [.1, .44, .77][i - 1]) % 1; ride(a, Math.min(1, c / .88), a.userData.size * .72, o); if (c > .88) o.s = 0; }));
      },
      onAnswer(id, right) {
        L.instant = false;
        if (right) { hero.setMood('happy').cheer().wave(true); for (const f of friends) f.setMood('happy').cheer(); sunA.setMood('happy').cheer(); } else posy.joy = 1;
      } },
  };

  return { steps, quiz, quizScene: steps[5] };
}
