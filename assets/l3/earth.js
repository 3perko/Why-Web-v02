// Level 3 Earth and Moon: photographic globes lit by a Sun direction of their own.
// Units: radius 1 (scale the returned group), centre at the origin. The axis is +Y of `.tilt`; `.angle` turns the
// surface about it, positive = eastwards (anticlockwise seen from the north). Longitude 0 is at +X of `.spin` (latLon()).
// Media: NASA Blue Marble (day), Black Marble (night), Blue Marble clouds, LRO Moon; see media/credits.json of the topic
// that shows them (the files are read from the topic's own media directory through L.media).
import * as THREE from 'three';
import { ball, group, anchor } from '../shared/shapes.js';
import { latLon, RAD } from '../shared/util.js';

const EARTH_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vN, vW, vO;
void main() {
  vUv = uv; vO = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const EARTH_FRAG = /* glsl */`
uniform sampler2D uDay, uNight, uClouds;
uniform vec3 uSun, uSunObj;
uniform float uCloudShift, uCloudAmt, uLights, uSunI, uShadows;
varying vec2 vUv;
varying vec3 vN, vW, vO;
const vec3 SKY = vec3(0.24, 0.50, 1.0);          // Rayleigh-scattered daylight
const vec3 DUSK = vec3(1.0, 0.60, 0.37);         // sunlight after a long path through the air
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), S = uSun;
  float ndl = dot(N, S), ndv = max(dot(N, V), 0.0);
  vec3 alb = texture2D(uDay, vUv).rgb;
  // open water is where blue dominates the day map (ice is white, land is green or brown, lakes are nearly black)
  float water = smoothstep(0.14, 0.44, (alb.b - max(alb.r, alb.g)) / (alb.b + 0.008));

  vec2 cuv = vUv + vec2(uCloudShift, 0.0);
  float cl = smoothstep(0.10, 0.88, texture2D(uClouds, cuv).r) * uCloudAmt;
  // the shadow of a cloud falls on the ground a little farther from the Sun, and farther still near the terminator
  float shadow = 1.0;
  if (uShadows > 0.5) {
    vec3 P = normalize(vO), E = normalize(vec3(P.z, 0.0, -P.x) + 1e-5), Nn = cross(P, E);
    vec2 toSun = vec2(dot(uSunObj, E) / (6.2832 * max(length(P.xz), 0.25)), dot(uSunObj, Nn) / 3.1416);
    float sh = smoothstep(0.10, 0.88, texture2D(uClouds, cuv + toSun * 0.0045 / max(ndl, 0.22)).r) * uCloudAmt;
    shadow = 1.0 - 0.5 * sh * (1.0 - cl * 0.6);
  }

  float day = max(ndl, 0.0);
  float low = smoothstep(-0.03, 0.13, ndl);                       // 0 at the terminator, 1 where the Sun is high
  vec3 sunC = mix(DUSK, vec3(1.0, 0.975, 0.94), low) * uSunI;     // the light reddens towards the terminator
  vec3 col = alb * day * shadow * sunC;
  // diffuse skylight keeps the ground visible through the twilight band
  float twilight = smoothstep(-0.14, 0.02, ndl) * (1.0 - smoothstep(0.02, 0.34, ndl));
  col += alb * mix(vec3(0.34, 0.36, 0.62), vec3(0.78, 0.52, 0.42), smoothstep(-0.10, 0.05, ndl)) * twilight * 0.085 * uSunI;

  // the Sun's glint on the oceans
  vec3 H = normalize(S + V);
  float ndh = max(dot(N, H), 0.0), fres = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  float glint = (pow(ndh, 130.0) * 0.42 + pow(ndh, 30.0) * 0.07) * (0.6 + 3.0 * fres);
  col += sunC * glint * water * (1.0 - cl) * shadow * smoothstep(0.0, 0.08, ndl);

  // air between the eye and the ground: a blue veil that thickens towards the limb, warm near the terminator
  float rim = pow(1.0 - ndv, 3.2);
  vec3 air = mix(DUSK * 0.9, SKY, smoothstep(-0.06, 0.20, ndl)) * smoothstep(-0.22, 0.30, ndl) * uSunI;
  col = col * (1.0 - 0.35 * rim) + air * (0.035 + 0.62 * rim);

  // clouds: high enough to catch the Sun a little beyond the ground's terminator
  float cday = clamp((ndl + 0.035) / 1.035, 0.0, 1.0);
  vec3 cloudC = mix(DUSK * 1.15, vec3(1.0), smoothstep(-0.02, 0.20, ndl)) * uSunI * 0.64 * (0.06 + 0.94 * pow(cday, 0.85));
  col = mix(col, cloudC * (1.0 - 0.25 * rim) + air * 0.5 * rim, cl * 0.96 * smoothstep(-0.05, 0.02, ndl));

  // night: the lamps of the Black Marble. Its moonlit land and ice are bluish (blue about 1.85 times red) and the
  // lamps nearly white, so the lamps are what is left when that base is removed; the map is read without decoding.
  float night = 1.0 - smoothstep(-0.15, 0.0, ndl);
  vec3 nt = texture2D(uNight, vUv).rgb;
  float lamp = clamp((1.85 * nt.r - nt.b) * 1.05 - 0.02, 0.0, 1.0);
  vec3 lampC = mix(vec3(1.0, 0.70, 0.36), vec3(1.0, 0.86, 0.62), lamp) * pow(lamp, 1.55) * 2.7;
  col += lampC * uLights * night * (1.0 - cl * 0.72);
  col += (alb * 0.010 + vec3(0.0010, 0.0022, 0.0055) + cl * vec3(0.010, 0.013, 0.022)) * (1.0 - smoothstep(-0.12, 0.10, ndl));

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const AIR_VERT = /* glsl */`
varying vec3 vW, vC;
varying float vR;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vC = modelMatrix[3].xyz; vR = length(modelMatrix[0].xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const AIR_FRAG = /* glsl */`
uniform vec3 uSun;
uniform float uInner, uAmt;
varying vec3 vW, vC;
varying float vR;
void main() {
  // the point where the line of sight passes closest to the centre decides how much air it crosses and how it is lit
  vec3 ray = normalize(vW - cameraPosition), oc = vC - cameraPosition;
  vec3 P = cameraPosition + ray * dot(oc, ray) - vC;
  float d = length(P) / vR, h = clamp((d - uInner) / (1.0 - uInner), 0.0, 1.0);
  float glow = exp(-h * 5.5) * (1.0 - smoothstep(0.6, 1.0, h));
  float s = dot(P / max(length(P), 1e-5), uSun);
  vec3 c = mix(vec3(1.0, 0.40, 0.14), vec3(0.24, 0.50, 1.0), smoothstep(-0.10, 0.24, s)) * smoothstep(-0.26, 0.30, s);
  gl_FragColor = vec4(c * glow * uAmt, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function decoded(url) {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => img);                 // decoded off the main thread, so the upload does not stall a frame
}
function texture(img, colour) {
  const t = new THREE.Texture(img);
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/**
 * Loads the maps of the Earth and the Moon. Resolves when the 2k set is ready (enough for a complete first frame);
 * on large screens with full effects the 4k day and night maps then replace the 2k ones (`.sharp` resolves when done).
 * Every earth() made from the result shares the same textures.
 * opts: moon = false leaves the Moon map out (media.moon is then null), sharpNight = false keeps the 2k night map;
 * a topic that shows only the Earth by day need not carry those files in its media directory.
 */
export async function earthMedia(L, { moon = true, sharpNight = true } = {}) {
  const [day, night, clouds, luna] = await Promise.all(['earth-day-2k.jpg', 'earth-night-2k.jpg', 'earth-clouds-2k.jpg', moon ? 'moon-1k.jpg' : null].map((f) => (f ? decoded(L.media(f)) : null)));
  const media = { day: { value: texture(day, true) }, night: { value: texture(night, false) }, clouds: { value: texture(clouds, false) }, moon: luna ? { value: texture(luna, true) } : null, sharp: Promise.resolve(false) };
  const st = L.stage, big = !st.lowFx && Math.min(st.w, st.h) >= 560 && st.w >= 700 && L.renderer.capabilities.maxTextureSize >= 4096;
  if (big) {
    const slots = sharpNight ? [media.day, media.night] : [media.day];
    media.sharp = Promise.all(['earth-day-4k.jpg', 'earth-night-4k.jpg'].slice(0, slots.length).map((f) => decoded(L.media(f)))).then((imgs) => {
      slots.forEach((slot, i) => {
        const old = slot.value, t = texture(imgs[i], i === 0);
        L.renderer.initTexture(t); slot.value = t; old.dispose();
      });
      return true;
    }).catch(() => false);                             // the 2k maps stay
  }
  return media;
}

/**
 * earth(L, { media, seg, air, shadows }) -> Group
 *   .sun            Vector3, world-space direction from the Earth to the Sun (unit length); change it in place
 *   .tilt, .spin    groups: the axis is +Y of .tilt, .spin turns about it
 *   .angle, .speed  rotation angle in radians and its rate in radians per second (eastwards)
 *   .setAxis(dir)   points the north pole along a world direction
 *   .face(lon, dir) turns the globe so that the meridian of `lon` (degrees) faces the world direction `dir`
 *   .place(obj, lat, lon, h)   puts obj on the turning surface, its +Y pointing up;  .anchor(lat, lon, h) -> Object3D
 *   .lights, .clouds           amount of city lights and of clouds (0…1)
 */
export function earth(L, { media, seg = 128, air = true, shadows = true } = {}) {
  const g = new THREE.Group(); g.name = 'earth';
  const tilt = g.tilt = group(g), spin = g.spin = group(tilt);
  const sun = g.sun = new THREE.Vector3(-1, 0, 0);
  const U = { uDay: media.day, uNight: media.night, uClouds: media.clouds, uSun: { value: sun }, uSunObj: { value: new THREE.Vector3(-1, 0, 0) },
    uCloudShift: { value: 0 }, uCloudAmt: { value: 1 }, uLights: { value: 1 }, uSunI: { value: 1.75 }, uShadows: { value: shadows && !L.stage.lowFx ? 1 : 0 } };
  const surface = g.surface = new THREE.Mesh(ball(L.stage.lowFx ? Math.min(seg, 72) : seg), new THREE.ShaderMaterial({ uniforms: U, vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG }));
  const inv = new THREE.Matrix4();
  surface.onBeforeRender = () => { U.uSunObj.value.copy(sun).transformDirection(inv.copy(surface.matrixWorld).invert()); };
  spin.add(surface);
  if (air) {
    const K = 1.045;                                                  // the shell is drawn thicker than the real air (1.5 % of the radius) to be seen at all
    const shell = new THREE.Mesh(ball(L.stage.lowFx ? 48 : 96), new THREE.ShaderMaterial({ uniforms: { uSun: U.uSun, uInner: { value: 1 / K }, uAmt: { value: 1.05 } },
      vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    shell.scale.setScalar(K); shell.renderOrder = 1; g.add(shell); g.air = shell;
  }

  g.angle = 0; g.speed = 0; g.drift = .0003;
  Object.defineProperties(g, {
    lights: { get: () => U.uLights.value, set: (v) => { U.uLights.value = v; } },
    clouds: { get: () => U.uCloudAmt.value, set: (v) => { U.uCloudAmt.value = v; } },
  });
  L.anim(g, (t, dt) => {
    g.angle += g.speed * dt * L.motion;
    spin.rotation.y = g.angle;
    U.uCloudShift.value = (t * g.drift * L.motion) % 1;               // the weather drifts slowly over the ground
  });

  const UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), q = new THREE.Quaternion();
  g.setAxis = (dir) => { tilt.quaternion.setFromUnitVectors(UP, v.copy(dir).normalize()); return g; };
  g.face = (lon, dir) => {
    g.updateWorldMatrix(true, false); tilt.updateWorldMatrix(false, false);
    v.copy(dir).applyQuaternion(tilt.getWorldQuaternion(q).invert());
    g.angle = Math.atan2(-v.z, v.x) - lon * RAD; spin.rotation.y = g.angle;
    return g;
  };
  g.place = (obj, lat, lon, h = 0) => { latLon(lat, lon, 1 + h, obj.position); obj.quaternion.setFromUnitVectors(UP, v.copy(obj.position).normalize()); spin.add(obj); return obj; };
  g.anchor = (lat, lon, h = 0) => anchor(spin, latLon(lat, lon, 1 + h).toArray());
  return g;
}

const MOON_FRAG = /* glsl */`
uniform sampler2D uMap;
uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vN, vW, vO;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float ndl = max(dot(N, uSun), 0.0), ndv = max(dot(N, V), 0.0);
  // dusty regolith scatters light back the way it came: hardly any darkening towards the limb (Lommel-Seeliger)
  float lit = ndl / (ndl + ndv + 0.08) * 1.5 * smoothstep(0.0, 0.06, ndl);
  vec3 col = texture2D(uMap, vUv).rgb * (lit * 1.5 + 0.004);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * moon(L, { media }) -> Group of radius 1 (the real Moon is 0.2727 Earth radii). Longitude 0, the middle of the near side,
 * is at +X: turn the group so that +X faces the Earth. `.sun` is the world-space direction to the Sun.
 */
export function moon(L, { media, seg = 64 } = {}) {
  const g = new THREE.Group(); g.name = 'moon';
  g.sun = new THREE.Vector3(-1, 0, 0);
  const m = new THREE.Mesh(ball(seg), new THREE.ShaderMaterial({ uniforms: { uMap: media.moon, uSun: { value: g.sun } }, vertexShader: EARTH_VERT, fragmentShader: MOON_FRAG }));
  g.add(m);
  return g;
}

const TIDE_FRAG = /* glsl */`
uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vN, vW, vO;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float rim = pow(1.0 - abs(dot(N, V)), 1.7);
  float lit = 0.30 + 0.70 * smoothstep(-0.25, 0.65, dot(N, uSun));
  vec3 c = mix(vec3(0.07, 0.34, 0.86), vec3(0.50, 0.80, 1.0), rim) * lit;
  gl_FragColor = vec4(c, 0.05 + 0.80 * rim);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * tide(L) -> a translucent shell of water around an Earth of radius 1, stretched along its own +X into the two tidal
 * bulges. The stretch is exaggerated by several orders of magnitude (the real ocean tide is well under a metre in the
 * open sea); `.stretch(k)` sets it: the shell reaches 1 + k along the axis. `.sun` is the world-space direction to the Sun.
 */
export function tide(L, { stretch = .2 } = {}) {
  const g = new THREE.Group(); g.name = 'tide';
  g.sun = new THREE.Vector3(-1, 0, 0);
  const m = new THREE.Mesh(ball(64), new THREE.ShaderMaterial({ uniforms: { uSun: { value: g.sun } }, vertexShader: EARTH_VERT, fragmentShader: TIDE_FRAG, transparent: true, depthWrite: false }));
  m.renderOrder = 2; g.add(m);
  g.stretch = (k) => { m.scale.set(1 + k, 1.012, 1.012); return g; };
  return g.stretch(stretch);
}
