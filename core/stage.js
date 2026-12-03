// The stage: one WebGL renderer, and for each level a scene, a camera and the level API (the object `L`
// that scene builders receive). No reader-facing text is created here: labels and strings arrive by content key.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* ------------------------------------------------------------------ easing and tweens */
export const EASE = {
  linear: (t) => t,
  inOut: (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  back: (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};

class Tweens {
  constructor() { this.list = []; }
  add(target, to, { dur = 1, ease = 'inOut', delay = 0, onUpdate, onDone } = {}) {
    const keys = Object.keys(to);
    // a new tween takes over the properties it shares with a running one
    for (const tw of this.list) if (tw.target === target) tw.keys = tw.keys.filter((k) => !keys.includes(k));
    const tw = { target, to, keys, dur: Math.max(dur, 1e-4), ease: EASE[ease] || EASE.inOut, t: -delay, from: null, onUpdate, onDone };
    this.list.push(tw);
    return tw;
  }
  update(dt) {
    for (const tw of this.list) {
      tw.t += dt;
      if (tw.t < 0) continue;
      if (!tw.from) { tw.from = {}; for (const k of tw.keys) tw.from[k] = tw.target[k]; }
      const k = Math.min(tw.t / tw.dur, 1), e = tw.ease(k);
      for (const key of tw.keys) tw.target[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * e;
      tw.onUpdate && tw.onUpdate(e);
      if (k >= 1) { tw.dead = true; tw.onDone && tw.onDone(); }
    }
    this.list = this.list.filter((tw) => !tw.dead && (tw.keys.length || tw.onUpdate));
  }
  clear() { this.list.length = 0; }
}

const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const V = (a) => (a && a.isVector3 ? a : new THREE.Vector3(a[0], a[1], a[2]));
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

/** Resolves an anchor (Object3D | Vector3 | [x,y,z] | () => Vector3) to a world position. */
function anchorPos(a, out) {
  if (typeof a === 'function') return out.copy(a());
  if (a.isObject3D) return a.getWorldPosition(out);
  return out.copy(a);
}

/* ------------------------------------------------------------------ level API */
class Level {
  /**
   * host: what the page provides { text(kind, key, params), control(spec), readout(spec), widget(el), mediaUrl(file) };
   * the mini stage on the catalogue page provides nothing and everything degrades to no-ops.
   */
  constructor(stage, n, style, host = {}) {
    this.THREE = THREE; this.stage = stage; this.level = n; this.style = style; this.host = host;
    this.renderer = stage.renderer;
    this.accent = new THREE.Color(host.accent || '#ffb627');
    this.motion = stage.reduced ? .3 : 1;          // multiply animation amplitudes by this ("reduce motion")
    this.time = 0; this.instant = true;
    this.talking = false; this.talk = 0;           // narration is speaking; mouth opening 0…1
    this.pointer = null;                           // pointer over the stage in -1…1, or null
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(style.fov || 38, stage.w / stage.h, .1, 6000);
    this.camera.position.set(0, 4, 14);
    this.controls = new OrbitControls(this.camera, stage.canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: .08, enablePan: false, rotateSpeed: .6, zoomSpeed: .7, enabled: false });
    this.controls.addEventListener('start', () => { this._camTw = null; this._idle = -1; });
    this.controls.addEventListener('end', () => { this._idle = 6; });
    this._tw = new Tweens(); this._anims = []; this._loops = []; this._timers = []; this._labels = []; this._hotspots = [];
    this._camSrc = null; this._camTw = null; this._idle = -1;
    this.sunDir = new THREE.Vector3(.45, .8, .4).normalize();
    this.shadowCenter = new THREE.Vector3(); this.shadowSize = 14;
    style.init(this);
  }

  /* --- texts by key --- */
  /** A run-time string of this level: content key levels.<n>.strings.<key>. */
  t(key, params) { return this.host.text ? this.host.text('strings', key, params) : ''; }
  num(x, digits) { return this.host.num ? this.host.num(x, digits) : String(x); }
  /** A time of day from hours, e.g. clock(14.5) -> "14:30" in the language's format. */
  clock(hours) { return this.host.clock ? this.host.clock(hours) : ''; }
  /** A date from the day of the year (1…365), e.g. dayName(172) -> "21 June". */
  dayName(n) { return this.host.dayName ? this.host.dayName(n) : ''; }
  /** URL of a file in the topic's media directory (level 3 only). */
  media(file) { return this.host.mediaUrl ? this.host.mediaUrl(file) : file; }

  /* --- scene content --- */
  mat(name, opts) { return this.style.mat(this, name, opts || {}); }
  add(obj, parent) { (parent || this.scene).add(obj); return obj; }
  /** Permanent animation of an asset; runs only while the asset is visible. fn(time, dt) */
  anim(obj, fn) { this._anims.push({ obj, fn }); return obj; }
  /** Loop for the current step only. fn(t, dt), t = seconds since the step was entered. */
  loop(fn) { this._loops.push({ fn, t: 0 }); }
  /** Delayed action within the current step. */
  after(sec, fn) { if (this.instant) fn(); else this._timers.push({ t: sec, fn }); }

  tween(target, to, opts = {}) {
    if (this.instant) { Object.assign(target, to); opts.onUpdate && opts.onUpdate(1); opts.onDone && opts.onDone(); return null; }
    return this._tw.add(target, to, opts);
  }
  /** fn(0…1) over dur seconds. */
  ramp(fn, dur = 1, ease = 'inOut') { const o = { k: 0 }; return this.tween(o, { k: 1 }, { dur, ease, onUpdate: () => fn(o.k) }); }
  move(obj, pos, dur = 1.4, ease = 'inOut') { const p = V(pos); return this.tween(obj.position, { x: p.x, y: p.y, z: p.z }, { dur, ease }); }

  /** Makes an asset appear by growing (with a little overshoot at level 1). */
  show(obj, dur = .8, delay = 0) {
    const base = obj.userData.baseScale || (obj.userData.baseScale = obj.scale.clone());
    if (obj.visible && obj.userData.on !== false && !this.instant) return;
    obj.userData.on = true;
    if (this.instant) { obj.visible = true; obj.scale.copy(base); return; }
    if (!obj.visible) obj.scale.copy(base).multiplyScalar(.001);
    this._timers.push({ t: delay, fn: () => { obj.visible = true; } });
    this._tw.add(obj.scale, { x: base.x, y: base.y, z: base.z }, { dur, delay, ease: this.level === 1 ? 'back' : 'out' });
  }
  hide(obj, dur = .45) {
    if (!obj.userData.baseScale) obj.userData.baseScale = obj.scale.clone();
    obj.userData.on = false;
    if (this.instant || !obj.visible) { obj.visible = false; return; }
    this._tw.add(obj.scale, { x: .001, y: .001, z: .001 }, { dur, ease: 'in', onDone: () => { if (obj.userData.on === false) obj.visible = false; } });
  }
  toggle(obj, on, dur) { if (on) this.show(obj, dur); else this.hide(obj, dur); }
  /** Shows only the listed assets out of `all`. */
  only(all, ...on) { for (const o of all) this.toggle(o, on.includes(o)); }

  /**
   * Cut: the picture fades to the veil colour, fn swaps the whole scene, the picture returns.
   * fn must set the complete state; if the reader moves on meanwhile, it does not run.
   */
  cut(fn) {
    if (this.instant) return fn();
    const el = this.stage.cutEl, token = this._cutToken = (this._cutToken || 0) + 1;
    el.classList.add('on');
    this._timers.push({ t: .36, fn: () => {
      const was = this.instant; this.instant = true;
      fn(); if (this._camSrc) this.goCam(this._camSrc);
      this.instant = was;
    } });
    setTimeout(() => { if (token === this._cutToken) el.classList.remove('on'); }, 440);
  }

  /* --- camera --- */
  /** cam = { pos: [x,y,z], look: [x,y,z], fit?: number, narrow?: { pos, look, fit } } (narrow = portrait screens) */
  goCam(cam, dur = 1.8) {
    this._camSrc = cam;
    const c = (this.stage.portrait && cam.narrow) ? { ...cam, ...cam.narrow } : cam;
    const fit = this.stage.fit * (c.fit || 1);
    const look = V(c.look || [0, 0, 0]).clone();
    const pos = V(c.pos).clone().sub(look).multiplyScalar(Math.max(1, fit)).add(look);
    const d = pos.distanceTo(look);
    this.controls.minDistance = d * .45; this.controls.maxDistance = d * 2.2;
    if (this.instant || dur <= 0 || this.stage.reduced) {
      this.camera.position.copy(pos); this.controls.target.copy(look); this._camTw = null; this.controls.update(); return;
    }
    const sph = (p, l) => new THREE.Spherical().setFromVector3(p.clone().sub(l));
    const a = sph(this.camera.position, this.controls.target), b = sph(pos, look);
    let dth = b.theta - a.theta; dth = Math.atan2(Math.sin(dth), Math.cos(dth));
    this._camTw = { t: 0, dur, a, b, dth, la: this.controls.target.clone(), lb: look };
    this._idle = -1;
  }
  refit() { if (this._camSrc && this._idle < 0 && !this._camTw) { const was = this.instant; this.instant = true; this.goCam(this._camSrc); this.instant = was; } }

  /* --- labels --- */
  /**
   * A Label attached to a part of the scene. `key` is a content key (levels.<n>.labels.<key>); a line break in the
   * text makes a smaller second line. Returns { show(params?), hide(), set(params) }. All labels hide on step change.
   * opts: dx, dy (offset of the caption from the anchor in pixels), occluder: { obj, r } hides it behind a sphere.
   */
  label(anchor, key, opts = {}) {
    const st = this.stage, el = document.createElement('div'), dot = document.createElement('div');
    el.className = 'label'; dot.className = 'label-dot';
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    st.labelsEl.append(dot, el); st.svg.append(line);
    const lab = {
      el, dot, line, key, anchor: Array.isArray(anchor) ? V(anchor) : anchor, on: false, w: 0, h: 0, text: null,
      dx: opts.dx ?? 70, dy: opts.dy ?? -60, occluder: opts.occluder || null, p: new THREE.Vector3(),
      set: (params) => {
        const text = this.host.text ? this.host.text('labels', lab.key, params) : lab.key;
        if (text !== lab.text) {
          lab.text = text;
          const [first, ...rest] = bindUnits(String(text)).split('\n');
          el.textContent = ''; const b = document.createElement('span'); b.textContent = first; el.append(b);
          if (rest.length) { const s = document.createElement('small'); s.textContent = rest.join(' '); el.append(s); }
          lab.w = 0;
        }
        return lab;
      },
      show: (params) => { if (params) lab.set(params); lab.on = true; return lab; },
      hide: () => { lab.on = false; return lab; },
    };
    lab.set(opts.params);
    this._labels.push(lab);
    return lab;
  }

  /**
   * A tap target over a part of the scene (level 1 quiz): a real button, so it also works with the keyboard and
   * with a screen reader. r = radius in world units. Returns { remove(), el }.
   */
  hotspot(anchor, { r = 1, name = '', onPick } = {}) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'hotspot'; el.setAttribute('aria-label', name);
    el.addEventListener('click', () => onPick && onPick(spot));
    this.stage.hotspotsEl.append(el);
    const spot = { el, anchor: Array.isArray(anchor) ? V(anchor) : anchor, r, p: new THREE.Vector3(), remove: () => { el.remove(); this._hotspots = this._hotspots.filter((h) => h !== spot); } };
    this._hotspots.push(spot);
    return spot;
  }

  /* --- simulation controls (shown in the panel by the page) --- */
  /** spec: { id, kind: 'range' | 'choice' | 'button' | 'toggle', label: stringKey, min, max, step, value, show(v), options, onInput(v) } */
  control(spec) { return this.host.control ? this.host.control(spec, this) : { value: spec.value, set() {} }; }
  /** A labelled value in the panel: { label: stringKey } -> { set(text) } */
  readout(spec) { return this.host.readout ? this.host.readout(spec, this) : { set() {} }; }
  /** Mounts a custom element (for example an SVG chart) among the controls. */
  widget(el) { if (this.host.widget) this.host.widget(el); return el; }

  /* --- step life cycle --- */
  beginStep(instant) {
    this._loops.length = 0; this._timers.length = 0;
    for (const l of this._labels) l.on = false;
    for (const h of this._hotspots.slice()) h.remove();
    this.instant = instant || this.stage.shot;
  }

  update(dt) {
    this._tw.update(dt);
    for (const tm of this._timers) { tm.t -= dt; if (tm.t <= 0) { tm.dead = true; tm.fn(); } }
    this._timers = this._timers.filter((t) => !t.dead);
    for (const l of this._loops) { l.t += dt; l.fn(l.t, dt); }
    for (const a of this._anims) if (shown(a.obj)) a.fn(this.time, dt);

    const c = this._camTw;
    if (c) {
      c.t += dt; const k = Math.min(c.t / c.dur, 1), e = EASE.inOut(k);
      const s = new THREE.Spherical(c.a.radius + (c.b.radius - c.a.radius) * e, c.a.phi + (c.b.phi - c.a.phi) * e, c.a.theta + c.dth * e);
      this.controls.target.lerpVectors(c.la, c.lb, e);
      this.camera.position.setFromSpherical(s).add(this.controls.target);
      if (k >= 1) this._camTw = null;
    } else if (this._idle > 0) {
      // after the reader has turned the scene by hand, the camera drifts back to the step's view
      this._idle -= dt;
      if (this._idle <= 0 && this._camSrc) { const was = this.instant; this.instant = false; this.goCam(this._camSrc, 2.6); this.instant = was; }
    }
    this.controls.update();
    this.envUpdate && this.envUpdate(dt);
  }
}

/* ------------------------------------------------------------------ stage */
export class Stage {
  constructor(container, { shot = false, lowFx = false } = {}) {
    this.container = container; this.shot = shot;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.labelsEl = document.createElement('div'); this.labelsEl.className = 'labels';
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('aria-hidden', 'true');                  // the leader lines are decoration
    this.labelsEl.append(this.svg);
    this.hotspotsEl = document.createElement('div'); this.hotspotsEl.className = 'hotspots';
    this.cutEl = document.createElement('div'); this.cutEl.className = 'cut';
    container.append(this.canvas, this.cutEl, this.labelsEl, this.hotspotsEl);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.maxPr = Math.min(devicePixelRatio || 1, 2);
    this.pr = this.maxPr; this.tier = 2; this.lowFx = false;
    if (lowFx) { this.tier = 0; this.lowFx = true; this.pr = Math.min(this.maxPr, 1); this.renderer.shadowMap.enabled = false; }
    this.w = 2; this.h = 2; this.fit = 1; this.portrait = false;
    this.free = null; this.onFree = null; this.off = new THREE.Vector2(); this.offT = new THREE.Vector2();
    this.levels = {}; this.cur = null; this.labelsOn = true; this.frames = 0;
    this._last = performance.now(); this._acc = 0; this._n = 0; this._warm = 0;
    new ResizeObserver(() => this.resize()).observe(container);
    this.canvas.addEventListener('pointermove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      if (this.cur) this.cur.pointer = { x: (e.clientX - r.left) / r.width * 2 - 1, y: -((e.clientY - r.top) / r.height * 2 - 1) };
    });
    this.canvas.addEventListener('pointerleave', () => { if (this.cur) this.cur.pointer = null; });
    this.resize();
    this.running = false; this.run(true);
  }

  /** Builds a level: loads its render style, runs the scene builder once and keeps what it returns. */
  async makeLevel(n, builder, host = {}) {
    const style = (await import(`../styles/l${n}.js`)).default;
    const L = new Level(this, n, style, host);
    L.built = (await builder(L)) || {};
    style.finalize && style.finalize(L);
    style.resize && style.resize(L, this.w, this.h, this.pr);
    this.levels[n] = L;
    return L;
  }

  use(L) {
    if (this.cur) {
      this.cur.controls.enabled = false;
      for (const l of this.cur._labels) { l.on = false; l.el.classList.remove('on'); l.dot.classList.remove('on'); l.line.style.opacity = 0; }
      for (const h of this.cur._hotspots.slice()) h.remove();
    }
    this.cur = L; L.controls.enabled = true; this._warm = 0;
    this.renderer.toneMapping = L.style.tone ?? THREE.NeutralToneMapping;
    L.camera.aspect = this.w / this.h; L.camera.updateProjectionMatrix();
  }

  /** The part of the screen not covered by panels, in pixels; the camera centres the picture in it. */
  setFree(r) {
    this.free = r;
    const f = r || { x: 0, y: 0, w: this.w, h: this.h };
    this.offT.set(f.x + f.w / 2 - this.w / 2, f.y + f.h / 2 - this.h / 2);
    const fit = (.8 * this.h) / (.95 * Math.min(f.w, f.h));
    const portrait = f.h > f.w * 1.05 || this.w < 700;
    if (Math.abs(fit - this.fit) > .02 || portrait !== this.portrait) { this.fit = fit; this.portrait = portrait; this.cur && this.cur.refit(); }
    if (this.shot || this.reduced) this.off.copy(this.offT);
  }

  resize() {
    const w = Math.max(this.container.clientWidth, 2), h = Math.max(this.container.clientHeight, 2);
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h, false);
    for (const L of Object.values(this.levels)) {
      L.camera.aspect = w / h; L.camera.updateProjectionMatrix();
      L.style.resize && L.style.resize(L, w, h, this.pr);
    }
    this.setFree(this.onFree ? this.onFree() : null);
  }

  /** Stops or restarts drawing, for a stage that is out of sight (the hero of the catalogue page when it is scrolled away). */
  run(on) { if (on !== this.running) { this.running = on; this.renderer.setAnimationLoop(on ? () => this.frame() : null); } }

  frame() {
    const now = performance.now(), dt = Math.min((now - this._last) / 1000, .1); this._last = now;
    const L = this.cur; if (!L) return;
    L.time += dt; this.onFrame && this.onFrame(L, dt); L.update(dt);
    this.off.lerp(this.offT, this.shot ? 1 : Math.min(1, dt * 4));
    L.camera.setViewOffset(this.w, this.h, -this.off.x, -this.off.y, this.w, this.h);
    this.renderer.toneMappingExposure = L.envState ? L.envState.n.expo : 1;
    L.style.render(L, dt);
    this.layoutLabels(L);
    this.layoutHotspots(L);
    this.frames++;

    // weak devices: first render at pixel ratio 1, then drop shadows and post-processing
    if (!this.shot && ++this._warm > 90) {
      this._acc += dt; this._n++;
      if (this._n >= 90) {
        const avg = this._acc / this._n; this._acc = 0; this._n = 0;
        if (avg > 1 / 28 && this.tier > 0) {
          this.tier--; this._warm = 0;
          if (this.tier === 1) this.pr = Math.min(this.maxPr, 1);
          this.lowFx = this.tier === 0;
          if (this.lowFx) this.renderer.shadowMap.enabled = false;
          this.resize();
        }
      }
    }
  }

  layoutLabels(L) {
    const W = this.w, H = this.h, f = this.free || { x: 0, y: 0, w: W, h: H };
    const cam = L.camera, act = [];
    for (const l of L._labels) {
      let vis = l.on && this.labelsOn;
      if (vis) {
        anchorPos(l.anchor, l.p);
        if (l.occluder) {
          // hidden when the anchor lies behind the occluding sphere as seen from the camera
          const c = l.occluder.obj.getWorldPosition(tmp), o = cam.position;
          const d = tmp2.copy(l.p).sub(o), len = d.length(); d.divideScalar(len);
          const tc = c.sub(o).dot(d), d2 = c.lengthSq() - tc * tc, r = l.occluder.r;
          if (tc > 0 && d2 < r * r && tc - Math.sqrt(r * r - d2) < len - r * .06) vis = false;
        }
        const v = tmp.copy(l.p).project(cam);
        if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) vis = false;
        l.x = (v.x * .5 + .5) * W; l.y = (-v.y * .5 + .5) * H;
      }
      l.el.classList.toggle('on', vis); l.dot.classList.toggle('on', vis);
      l.line.style.opacity = vis ? 1 : 0;
      if (!vis) continue;
      if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      const k = this.portrait ? .55 : 1;                                     // shorter leader lines on narrow screens
      l.bx = Math.min(Math.max(l.x + l.dx * k - (l.dx < 0 ? l.w : l.dx === 0 ? l.w / 2 : 0), f.x + 6), f.x + f.w - l.w - 6);
      l.by = Math.min(Math.max(l.y + l.dy * k - l.h / 2, f.y + 6), f.y + f.h - l.h - 6);
      act.push(l);
    }
    act.sort((a, b) => a.by - b.by);
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
      const a = act[i], b = act[j];
      if (a.bx < b.bx + b.w + 8 && b.bx < a.bx + a.w + 8 && b.by < a.by + a.h + 6) b.by = a.by + a.h + 6;
    }
    // the passes above only push down: a caption that left the free area (under the panel) comes back up and lifts those above it
    const floor = f.y + f.h - 6;
    for (let i = act.length - 1; i >= 0; i--) {
      const b = act[i];
      if (b.by + b.h > floor) b.by = floor - b.h;
      for (let j = i - 1; j >= 0; j--) { const a = act[j]; if (a.bx < b.bx + b.w + 8 && b.bx < a.bx + a.w + 8 && a.by <= b.by && a.by + a.h + 6 > b.by) a.by = b.by - a.h - 6; }
    }
    for (const l of act) {
      l.el.style.transform = `translate(${l.bx.toFixed(1)}px,${l.by.toFixed(1)}px)`;
      l.dot.style.transform = `translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px)`;
      const ex = Math.min(Math.max(l.x, l.bx + 10), l.bx + l.w - 10), ey = Math.min(Math.max(l.y, l.by), l.by + l.h);
      l.line.setAttribute('x1', l.x); l.line.setAttribute('y1', l.y); l.line.setAttribute('x2', ex); l.line.setAttribute('y2', ey);
    }
  }

  layoutHotspots(L) {
    if (!L._hotspots.length) return;
    const cam = L.camera, W = this.w, H = this.h;
    for (const h of L._hotspots) {
      anchorPos(h.anchor, h.p);
      const dist = cam.position.distanceTo(h.p), v = tmp.copy(h.p).project(cam);
      const px = h.r / (dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) * (H / 2);       // world radius -> pixels
      const size = Math.max(64, px * 2);
      h.el.style.width = h.el.style.height = size.toFixed(0) + 'px';
      h.el.style.transform = `translate(${((v.x * .5 + .5) * W - size / 2).toFixed(1)}px,${((-v.y * .5 + .5) * H - size / 2).toFixed(1)}px)`;
    }
  }
}

/** Keeps a number and its unit, and a degree sign and its compass letter, on one line of a Label ("16 h", "465 m/s", "50° N"). */
const bindUnits = (text) => text.replace(/(\d) (?=(?:\p{L}{1,3}|km\/h|m\/s)(?![\p{L}\/]))/gu, '$1\u00a0').replace(/° (?=\p{Lu}(?!\p{L}))/gu, '°\u00a0');

/** A small stage without the topic page around it (the catalogue's featured topic). */
export async function miniStage(container, level, builder, host = {}, opts = {}) {
  const stage = new Stage(container, opts);
  const L = await stage.makeLevel(level, builder, host);
  stage.use(L); L.instant = false;
  return { stage, L };
}

export { THREE };
