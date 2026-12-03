// Shape primitives with rounded edges. Geometries are shared through a cache:
// never call .translate() or .rotateX() on them directly, clone first.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cached } from './util.js';

const k = (...a) => a.map((x) => (typeof x === 'number' ? x.toFixed(3) : x)).join(',');

/** Unit sphere (scale the mesh). */
export const ball = (seg = 40) => cached('ball' + seg, () => new THREE.SphereGeometry(1, seg, Math.round(seg * .7)));
/** Box with rounded edges. */
export const rbox = (w, h, d, r = .08, seg = 4) => cached('rbox' + k(w, h, d, r, seg), () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)));
export const capsule = (r, len, seg = 20) => cached('cap' + k(r, len, seg), () => new THREE.CapsuleGeometry(r, len, 8, seg));
/** Cylinder or cone with rounded rims, standing on y = 0, height h. */
export function rcyl(rBot, rTop, h, bevel = .06, seg = 36) {
  return cached('rcyl' + k(rBot, rTop, h, bevel, seg), () => {
    const b = Math.min(bevel, h / 2, Math.max(rBot, rTop)), pts = [new THREE.Vector2(0, 0)];
    for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(rBot - b, 0) + Math.cos(a) * b, b + Math.sin(a) * b)); }
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(rTop - b, 0) + Math.cos(a) * b, h - b + Math.sin(a) * b)); }
    pts.push(new THREE.Vector2(0, h));
    return new THREE.LatheGeometry(pts, seg);
  });
}
/** Solid of revolution through a smooth curve [[r, y], …]. Points are ordered bottom to top so normals face out. */
export function lathe(points, seg = 40, smooth = 40) {
  if (points[0][1] > points[points.length - 1][1]) points = points.slice().reverse();
  const curve = new THREE.SplineCurve(points.map((p) => new THREE.Vector2(p[0], p[1])));
  return new THREE.LatheGeometry(curve.getPoints(smooth), seg);
}

/** A mesh with shadows and placement in one call. */
export function mesh(geo, mat, { pos, rot, scale, cast = true, receive = true, parent } = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale != null) { if (Array.isArray(scale)) m.scale.set(scale[0], scale[1], scale[2]); else m.scale.setScalar(scale); }
  m.castShadow = cast; m.receiveShadow = receive;
  if (parent) parent.add(m);
  return m;
}
export const group = (parent, pos) => { const g = new THREE.Group(); if (pos) g.position.set(pos[0], pos[1], pos[2]); if (parent) parent.add(g); return g; };

/** An empty anchor for labels and cameras. */
export const anchor = (parent, pos) => { const o = new THREE.Object3D(); if (pos) o.position.set(pos[0], pos[1], pos[2]); if (parent) parent.add(o); return o; };
