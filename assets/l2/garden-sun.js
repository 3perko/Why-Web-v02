// Level 2: a small model Sun, used above the sundial garden and as the noon marker of the world map.
// A bright unlit ball of radius r with a soft halo, centred on the origin. With `rays` it also carries a ring of
// short rays in its local XY plane (for light backgrounds, where a halo alone would not show).
import * as THREE from 'three';
import { ball, capsule, mesh, group } from '../shared/shapes.js';
import { glowTex, TAU } from '../shared/util.js';

/**
 * opts: r (radius), halo (size of the halo in radii), rays (number of rays, 0 = none).
 * .setFade(k) fades the whole Sun in and out (0…1). The materials are the Sun's own (a light phenomenon),
 * so fading one Sun leaves every other one alone.
 */
export function sunBall(L, { r = .3, halo = 3.6, rays = 0 } = {}) {
  const g = group(); g.name = 'sun-ball';
  const core = new THREE.MeshBasicMaterial({ color: '#ffc93a', transparent: true, fog: false });
  mesh(ball(32), core, { parent: g, scale: r, cast: false, receive: false });
  const glow = new THREE.SpriteMaterial({ map: glowTex(2), color: '#ffe7a0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const sprite = new THREE.Sprite(glow); sprite.scale.setScalar(r * halo * 2); g.add(sprite);
  if (rays) {
    for (let i = 0; i < rays; i++) {
      const a = i / rays * TAU, long = i % 2 === 0, d = r * (long ? 1.66 : 1.52);
      mesh(capsule(r * .075, r * (long ? .36 : .16), 8), core, { parent: g, pos: [Math.cos(a) * d, Math.sin(a) * d, 0], rot: [0, 0, a - Math.PI / 2], cast: false, receive: false });
    }
  }
  g.fade = 1;
  g.setFade = (k) => { g.fade = k; core.opacity = k; glow.opacity = k; g.visible = k > .004; return g; };
  return g;
}
