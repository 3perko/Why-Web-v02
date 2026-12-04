// Where does rain come from, level 2: how the scenes are framed and where their Labels sit, on any screen.
// The exhibits are large and the screen's free part changes a great deal (a dock of controls on wide screens, a
// narrow strip on a phone), so nothing here is fixed in pixels:
//   cameras work out their own distance: a box of w × h world units around `look`, seen from the direction `from`,
//   fills the part of the screen that the panels leave free (as in day-and-night/l2-places.js). Note that the stage
//   calls a free area "portrait" as soon as it is taller than wide, which also happens on a desktop screen of 1280 × 800
//   once the dock of controls stands on the right: a `narrow` view is therefore not only the phone's view;
//   Labels are given a place in the scene (a world point where the middle of the caption should be), so that they keep
//   their places relative to the model at every size.
import * as THREE from 'three';
import { RAD } from '../../assets/shared/util.js';

export function framing(L) {
  /** A box of w × h world units, looked at from the direction `from`. */
  const box = (w, h, from = [0, .2, 1]) => ({ w, h, dir: new THREE.Vector3(...from).normalize() });
  const perUnit = (b) => { const st = L.stage, f = st.free || st; return Math.max(Math.min((f.w - 20) / b.w, (f.h - 20) / b.h), 1); };   // pixels per world unit
  /** True where the free part of the screen is a slim strip (a phone, or a small window with the text beside the model). */
  const tight = () => { const st = L.stage; return (st.free ? st.free.w : st.w) < 500; };
  const view = (pick) => {
    const pos = [0, 0, 0];
    return { get look() { return pick().look; }, get pos() {
      const { look, box: b } = pick(), d = L.stage.h / (2 * Math.tan(L.camera.fov * RAD / 2) * perUnit(b)) / Math.max(1, L.stage.fit);   // the stage multiplies by `fit` afterwards
      pos[0] = look[0] + b.dir.x * d; pos[1] = look[1] + b.dir.y * d; pos[2] = look[2] + b.dir.z * d;
      return pos;
    } };
  };
  /**
   * A step's camera from views { look, box }: `wide` for a free area that is wider than tall, `narrow` for one that is taller
   * than wide (a phone, but also a desktop window whose right side holds the dock of controls), and `slim`, if given, in
   * place of `narrow` where the free area is a slim strip (see tight()).
   */
  const cam = (wide, narrow, slim) => {
    const c = view(() => wide);
    if (narrow) c.narrow = view(() => (slim && tight() ? slim : narrow));
    return c;
  };
  // the stage refits by itself when the free part changes size; this also catches a change of its shape alone
  let framed = 0;
  const keepFramed = () => { const f = L.stage.free, k = f ? f.w * 8192 + f.h : 0; if (k !== framed) { framed = k; L.refit(); } };

  /* Labels with a place in the scene */
  const a = new THREE.Vector3(), b = new THREE.Vector3(), placed = [];
  const toScreen = (v) => { v.project(L.camera); v.x = (v.x * .5 + .5) * L.stage.w; v.y = (-v.y * .5 + .5) * L.stage.h; return v; };
  const anchorOf = (lab, out) => (typeof lab.anchor === 'function' ? out.copy(lab.anchor()) : lab.anchor.isObject3D ? lab.anchor.getWorldPosition(out) : out.copy(lab.anchor));
  /** Shows a Label with the middle of its caption at the world point `where` (a Vector3). */
  const put = (lab, where, params) => { placed.push({ lab, where }); lab.show(params); return lab; };
  /** Call at the start of a step's enter(): forgets the places of the step before. */
  const clear = () => { placed.length = 0; };
  /** Call every frame (L.loop): works out each caption's offset from its anchor for the camera of this moment. */
  const arrange = () => {
    keepFramed();
    if (!placed.length) return;
    L.camera.updateMatrixWorld();
    const k = L.stage.portrait ? .55 : 1;                    // the stage shortens Label offsets on narrow screens by this factor
    for (const { lab, where } of placed) {
      toScreen(anchorOf(lab, a)); toScreen(b.copy(where));
      const half = (lab.w || 120) / 2;
      // the caption stands to the right of its anchor, to the left of it, or is centred on it, whichever puts its middle nearest to `where`
      lab.dx = b.x - half > a.x + 6 ? (b.x - half - a.x) / k : b.x + half < a.x - 6 ? (b.x + half - a.x) / k : 0;
      lab.dy = (b.y - a.y) / k;
    }
  };
  return { box, cam, tight, keepFramed, put, clear, arrange, perUnit };
}
