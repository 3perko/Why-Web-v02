// Level 3 Assets of the evening sky: a model of the twilight sky driven by the height of the Sun, the dome that
// shows it (with the Sun's disc, the Milky Way and a still sea below the horizon that mirrors everything above),
// and the stars with their magnitudes.
// Units: metres and degrees. Frame: +Y up, west = −Z, north = +X; sea level is y = 0. The observer stands at
// latitude 50° N on the day of an equinox, so the Sun crosses the horizon due west at an angle of 40° and keeps
// moving north (to the right) below it; the stars turn with it around the celestial pole.
import * as THREE from 'three';
import { RAD, TAU, clamp, noiseTex, rng } from '../shared/util.js';

/* ------------------------------------------------------------------ the twilight model */
// Radiances are linear and scene-referred (the style tone-maps them). Each row belongs to one height of the Sun.
const KEYS = [8, 6, 3, 0, -2, -4, -6, -9, -12, -15, -18];
const TABLE = {
  // the zenith, and the horizon away from the Sun
  zen: [[.07, .17, .46], [.065, .16, .44], [.052, .125, .38], [.036, .088, .3], [.028, .07, .25], [.02, .05, .19], [.013, .033, .135], [.007, .017, .072], [.0036, .0085, .035], [.0024, .0046, .0155], [.002, .0031, .008]],
  hor: [[.42, .5, .62], [.42, .46, .54], [.38, .37, .4], [.22, .22, .28], [.13, .145, .22], [.075, .09, .16], [.04, .052, .105], [.016, .024, .055], [.0065, .011, .027], [.0042, .0064, .0135], [.0036, .005, .0098]],
  // the twilight arch over the Sun: the red band along the horizon, the yellow core, the pale veil above
  g0: [[.25, .2, .12], [.4, .27, .13], [.7, .36, .1], [.9, .3, .04], [.95, .24, .022], [.9, .185, .012], [.68, .12, .008], [.3, .05, .006], [.06, .014, .006], [.007, .003, .003], [0, 0, 0]],
  g1: [[.2, .18, .12], [.3, .24, .13], [.55, .36, .12], [.8, .45, .1], [.78, .4, .065], [.66, .31, .038], [.45, .2, .026], [.14, .068, .02], [.022, .02, .02], [.003, .005, .009], [0, 0, 0]],
  g2: [[.1, .11, .11], [.14, .14, .13], [.2, .19, .16], [.2, .2, .19], [.15, .18, .2], [.1, .15, .2], [.06, .11, .17], [.025, .055, .11], [.008, .02, .05], [.002, .006, .018], [0, 0, 0]],
  // the Sun's disc, reddened and dimmed by the long path through the air near the horizon
  disc: [[90, 80, 62], [85, 68, 44], [60, 34, 12], [26, 7.5, 1.2], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
  // height of the arch (sine of elevation), its narrowness in azimuth, steepness of the zenith-to-horizon gradient, aureole around the Sun
  arch: [[.3, 4, 5, 1], [.3, 4, 5, 1], [.29, 3.2, 5, .8], [.27, 2.4, 5, .45], [.25, 2.6, 5, .12], [.23, 3, 5.5, 0], [.2, 3.6, 6, 0], [.16, 5, 6.5, 0], [.12, 6.5, 7, 0], [.09, 7.5, 7, 0], [.07, 8, 7, 0]],
  // opposite the Sun: strength of the Earth's shadow and of the Belt of Venus; how far the arch replaces the horizon haze under it
  anti: [[0, 0, 0], [0, 0, 0], [0, 0, .3], [.1, .3, .7], [.75, 1, .85], [.9, .8, .88], [.5, .25, .88], [0, 0, .8], [0, 0, .6], [0, 0, .3], [0, 0, 0]],
  // the faintest magnitude the eye can pick out of the sky at the zenith
  mag: [[-4], [-4], [-3.4], [-2.2], [-1], [.4], [1.7], [3.1], [4.3], [5.9], [7.4]],
};
// values are interpolated in a compressed space (cube root): the sky fades over four orders of magnitude
const ENC = {};
for (const k in TABLE) ENC[k] = TABLE[k].map((row) => row.map((v) => (k === 'mag' ? v : Math.cbrt(v))));
function sample(key, e, out) {
  let i = 0; while (i < KEYS.length - 2 && e < KEYS[i + 1]) i++;
  const t = clamp((KEYS[i] - e) / (KEYS[i] - KEYS[i + 1])), a = ENC[key][i], b = ENC[key][i + 1];
  for (let c = 0; c < a.length; c++) { const v = a[c] + (b[c] - a[c]) * t; out[c] = key === 'mag' ? v : v * v * v; }
  return out;
}

/** GLSL: the radiance of the sky in a direction (without the Sun's disc and the stars). Needs the uniforms of twilight(). */
export const SKY_GLSL = /* glsl */`
uniform vec3 uSun, uZen, uHor, uG0, uG1, uG2, uBelt, uGlare;
uniform vec4 uArch, uAnti;
vec3 skyAt(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  float az = clamp(0.5 + 0.5 * dot(normalize(d.xz + vec2(1e-5)), normalize(uSun.xz)), 0.0, 1.0);          // 1 towards the Sun, 0 opposite
  float a = h / uArch.x;
  float wide = pow(az, uArch.y * 0.35), core = pow(az, uArch.y), veil = pow(az, uArch.y * 0.6);
  vec3 c = mix(uZen, uHor, pow(1.0 - h, uArch.z)) * (1.0 - uAnti.w * wide * exp(-a * 1.2));
  // the twilight arch: red along the horizon, a yellow core a little higher, a pale veil above
  c += uG0 * exp(-a * 4.2) * wide + uG1 * (0.5 + 8.0 * a) * exp(-a * 4.0) * core + uG2 * 8.9 * a * a * exp(-a * 2.2) * veil;
  // the aureole of the Sun while it is up
  float mu = max(dot(d, uSun), 0.0);
  c += uGlare * (2.0 * pow(mu, 3000.0) + 0.4 * pow(mu, 300.0) + 0.11 * pow(mu, 18.0));
  // opposite the Sun: the shadow of the Earth rising from the horizon, with the pink Belt of Venus on its edge
  float anti = pow(1.0 - az, 1.6);
  c *= 1.0 - (1.0 - smoothstep(uAnti.x - 0.05, uAnti.x + 0.03, h)) * anti * uAnti.y * vec3(0.52, 0.42, 0.24);
  float belt = (h - uAnti.x - 0.04) / 0.055;
  c += uBelt * exp(-belt * belt) * anti * uAnti.z;
  return c;
}`;

// The plane of the Milky Way among the stars. It is chosen so that at the end of astronomical twilight the band
// rises out of the west-south-west and climbs to the right across the evening sky. pole = its normal, x = towards
// the bright centre of the Galaxy.
function galaxy() {
  const dir = (az, el) => new THREE.Vector3(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD));
  const a = dir(-16, 0), b = dir(16, 30), pole = a.clone().cross(b).normalize(), x = dir(-6, 9);
  x.addScaledVector(pole, -x.dot(pole)).normalize();
  const H = Math.acos(Math.sin(-18 * RAD) / Math.cos(50 * RAD)), back = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(50 * RAD), Math.sin(50 * RAD), 0), H - Math.PI / 2);
  return { pole: pole.applyQuaternion(back), x: x.applyQuaternion(back) };
}
const GALAXY = galaxy();
const COLOURS = [['zen', 'uZen'], ['hor', 'uHor'], ['g0', 'uG0'], ['g1', 'uG1'], ['g2', 'uG2'], ['disc', 'uDisc']];
const LAT = 50 * RAD;
const POLE = new THREE.Vector3(Math.cos(LAT), Math.sin(LAT), 0);          // the celestial pole: due north, 50° up

/**
 * The state of the evening sky. set(elevation) takes the height of the Sun in degrees (+8 … −18 and below) and
 * updates the shared uniforms. Read: .elevation, .sunDir (unit vector to the Sun), .azimuth (degrees north of
 * west), .limit (faintest visible magnitude), .rotation (how far the stars have turned), .uniforms.
 */
export function twilight() {
  const v3 = () => ({ value: new THREE.Vector3() }), tmp = [0, 0, 0, 0];
  const uniforms = { uSun: v3(), uZen: v3(), uHor: v3(), uG0: v3(), uG1: v3(), uG2: v3(), uDisc: v3(), uGlare: v3(), uAnti: { value: new THREE.Vector4() },
    uBelt: { value: new THREE.Vector3(.2, .085, .1) }, uArch: { value: new THREE.Vector4() }, uLimit: { value: 0 }, uNight: { value: 0 },
    uStarRot: { value: new THREE.Matrix3() }, uTime: { value: 0 } };
  const m4 = new THREE.Matrix4();
  const sky = {
    uniforms, elevation: 0, azimuth: 0, limit: 0, sunDir: uniforms.uSun.value, rotation: new THREE.Quaternion(), hourAngle: 0,
    set(elevation) {
      const e = clamp(elevation, -89, 40);
      sky.elevation = e;
      // equinox: sin(elevation) = cos(latitude) · cos(hour angle)
      const H = Math.acos(clamp(Math.sin(e * RAD) / Math.cos(LAT), -1, 1));
      sky.hourAngle = H;
      sky.sunDir.set(-Math.sin(LAT) * Math.cos(H), Math.sin(e * RAD), -Math.sin(H)).normalize();
      sky.azimuth = Math.atan2(sky.sunDir.x, -sky.sunDir.z) / RAD;
      sky.rotation.setFromAxisAngle(POLE, -(H - Math.PI / 2));             // the stars turn with the Sun; zero at sunset
      uniforms.uStarRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(sky.rotation));
      for (let i = 0; i < COLOURS.length; i++) { sample(COLOURS[i][0], e, tmp); uniforms[COLOURS[i][1]].value.set(tmp[0], tmp[1], tmp[2]); }
      sample('arch', e, tmp); uniforms.uArch.value.set(tmp[0], tmp[1], tmp[2], tmp[3]);
      const d = uniforms.uDisc.value, top = Math.max(d.x, d.y, d.z, 1e-3);
      uniforms.uGlare.value.copy(d).multiplyScalar(tmp[3] / top);            // the aureole has the colour of the disc
      sample('anti', e, tmp); uniforms.uAnti.value.set(Math.sin(clamp(-e, 0, 8) * RAD), tmp[0], tmp[1], tmp[2]);
      sky.limit = uniforms.uLimit.value = sample('mag', e, tmp)[0];
      uniforms.uNight.value = clamp((sky.limit - 5.3) / 1.9);            // the Milky Way needs a dark sky
      return sky;
    },
  };
  return sky.set(-9);
}

/* ------------------------------------------------------------------ the dome and the sea */
const DOME_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * (mat3(modelMatrix) * position), 1.0);
  gl_Position = p.xyww;
}`;
const DOME_FRAG = /* glsl */`
${SKY_GLSL}
uniform vec3 uDisc, uGalPole, uGalX;
uniform mat3 uStarRot;
uniform float uNight, uTime, uMirror, uFocal, uHaze;
uniform vec2 uRes;
uniform sampler2D uNoise, uRefl;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// everything that shines above the horizon in direction d
vec3 heaven(vec3 d) {
  vec3 c = skyAt(d);
  // the Sun: 0.53° across
  float r = length(d - uSun);
  c += uDisc * (1.0 - smoothstep(0.0043, 0.0050, r));
  if (uNight > 0.0) {
    // the Milky Way, fixed among the stars: a band of unresolved light with dark lanes along its middle
    vec3 g = d * uStarRot;                                   // transposed = inverse rotation
    float b = dot(g, uGalPole);
    vec3 gy = cross(uGalPole, uGalX);
    float lon = atan(dot(g, gy), dot(g, uGalX)) / 6.2831853;
    float n1 = texture2D(uNoise, vec2(lon * 4.0, b * 1.3 + 0.2)).r, n2 = texture2D(uNoise, vec2(lon * 11.0 + 0.37, b * 3.4 + 0.61)).r;
    float band = exp(-b * b / 0.034) * (0.25 + 1.5 * n1 * n1) + exp(-b * b / 0.2) * 0.12;
    band *= 1.0 + 1.6 * exp(-lon * lon / 0.012);             // brighter towards the centre of the Galaxy
    band *= 1.0 - 0.75 * exp(-b * b / 0.0035) * smoothstep(0.35, 0.7, n2);
    float low = smoothstep(0.0, 0.22, d.y);                  // lost in the thick air near the horizon
    c += vec3(0.56, 0.66, 1.0) * band * 0.021 * uNight * low;
    c += vec3(0.0011, 0.0016, 0.0010) * pow(1.0 - max(d.y, 0.0), 9.0) * uNight;        // airglow
  }
  return c;
}

void main() {
  vec3 d = normalize(vDir), c;
  if (uMirror > 0.5 || d.y >= 0.0) {
    c = heaven(vec3(d.x, abs(d.y), d.z));
  } else {
    // still water: the ray meets sea level, the mirrored world is looked up at the same place on the screen
    float t = min(cameraPosition.y / max(-d.y, 1e-5), 3.0e5);
    vec2 p = cameraPosition.xz + d.xz * t;
    float calm = 1.0 / (1.0 + t / 260.0);
    vec2 slope = vec2(texture2D(uNoise, p * 0.021 + uTime * vec2(0.011, 0.004)).r + texture2D(uNoise, p * 0.0043 - uTime * vec2(0.003, 0.005)).r - 1.0,
                      texture2D(uNoise, p * 0.019 + vec2(0.31, 0.77) - uTime * vec2(0.006, 0.010)).r + texture2D(uNoise, p * 0.0051 + vec2(0.6, 0.2) + uTime * vec2(0.004, 0.002)).r - 1.0);
    slope *= 0.022 * (0.25 + 0.75 * calm);
    vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
    float cosi = clamp(dot(-d, n), 0.0, 1.0);
    float fres = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
    vec2 uv = gl_FragCoord.xy / uRes + vec2(slope.x * 0.6, -abs(slope.y) * 2.0 - slope.x * 0.3 - 0.006) * uFocal;
    // ripples tilt the mirror mostly towards and away from the eye, which draws every light out into a streak
    float smear = (0.012 + 0.05 * calm) * uFocal * (0.6 + 0.8 * hash(gl_FragCoord.xy + uTime));
    vec3 refl = vec3(0.0);
    for (int i = 0; i < 6; i++) refl += texture2D(uRefl, clamp(uv - vec2(0.0, smear * (float(i) - 1.5) * 0.4), 0.001, 0.999)).rgb;
    refl /= 6.0;
    c = mix(uZen * 0.22 + uHor * 0.03, refl * 0.86, fres);
    vec3 air = skyAt(normalize(vec3(d.x, 0.07, d.z))) * 0.62;
    c = mix(c, air, (1.0 - exp(-t / uHaze)) * 0.88);
  }
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * min(1.0, 40.0 * dot(c, vec3(0.3333)) + 0.2);
  gl_FragColor = vec4(max(c, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * The sky dome with the sea below the horizon. `root` is the group that holds the whole place: once per frame the
 * dome draws it mirrored at sea level into a texture, and the water shows that texture (so ridges, the Sun and the
 * stars are all reflected). Nothing of the place may reach below y = 0.
 * opts.haze = distance in metres over which the air hides two thirds of what lies behind it;
 * opts.near = objects close to the camera whose reflection can never be seen (left out of the mirrored pass).
 */
export function eveningDome(L, sky, root, { haze = 5200, near = [] } = {}) {
  const noise = noiseTex(256, 71, { octaves: 5 });
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true });
  target.texture.minFilter = target.texture.magFilter = THREE.LinearFilter; target.texture.generateMipmaps = false;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...sky.uniforms, uMirror: { value: 0 }, uFocal: { value: 1 }, uHaze: { value: haze }, uRes: { value: new THREE.Vector2(4, 4) },
      uNoise: { value: noise }, uRefl: { value: target.texture }, uGalPole: { value: GALAXY.pole }, uGalX: { value: GALAXY.x } },
    vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  dome.name = 'evening-dome'; dome.frustumCulled = false; dome.renderOrder = -900;
  dome.haze = haze;

  const size = new THREE.Vector2();
  let mirroring = false;
  dome.onBeforeRender = (renderer, scene, camera) => {
    if (mirroring) return;
    const outer = renderer.getRenderTarget();
    if (outer) size.set(outer.width, outer.height); else renderer.getDrawingBufferSize(size);
    mat.uniforms.uRes.value.copy(size);
    mat.uniforms.uFocal.value = .5 / Math.tan(camera.fov * RAD / 2);                   // radians -> fraction of the picture height
    const k = L.stage.lowFx ? .5 : .75, w = Math.max(2, Math.round(size.x * k)), h = Math.max(2, Math.round(size.y * k));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    // the mirrored pass: the place turned upside down at sea level, seen by the same camera
    mirroring = true;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    for (const o of near) o.visible = false;
    root.scale.y = -1; root.updateMatrixWorld(true);
    mat.uniforms.uMirror.value = 1; mat.uniforms.uRefl.value = null;       // a texture cannot be read while it is drawn into
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(outer);
    mat.uniforms.uMirror.value = 0; mat.uniforms.uRefl.value = target.texture;
    root.scale.y = 1; root.updateMatrixWorld(true);
    for (const o of near) o.visible = true;
    renderer.shadowMap.autoUpdate = shadows;
    mirroring = false;
  };
  L.anim(dome, (t) => { sky.uniforms.uTime.value = t * L.motion; });
  return dome;
}

/* ------------------------------------------------------------------ stars */
const STAR_VERT = /* glsl */`
${SKY_GLSL}
attribute float aMag, aPhase;
attribute vec3 aTint;
uniform mat3 uStarRot;
uniform float uLimit, uPx, uTime, uGain;
varying vec3 vCol;
void main() {
  vec3 dir = uStarRot * normalize(position);                 // where the star stands in the sky right now
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  float h = dir.y;
  float airmass = 1.0 / (max(h, 0.0) + 0.025);
  float m = aMag + 0.24 * (airmass - 1.0);                   // extinction: dimmer through thick air
  // a brighter background hides fainter stars
  const vec3 W = vec3(0.2126, 0.7152, 0.0722);
  float bg = dot(skyAt(normalize(dir)), W) / max(dot(uZen, W), 1e-7);
  float lim = uLimit - 1.5 * log(max(bg, 1.0)) / 2.302585;
  float vis = smoothstep(0.0, 1.0, (lim - m) / 1.4);
  float flux = pow(10.0, -0.4 * (m - 1.0));                  // 1 for a star of magnitude 1
  float twinkle = 1.0 + (0.08 + 0.4 * pow(1.0 - max(h, 0.0), 6.0)) * sin(uTime * (2.3 + aPhase * 4.0) + aPhase * 40.0) * sin(uTime * 1.3 + aPhase * 17.0);
  vCol = aTint * vis * twinkle * uGain * clamp(2.4 * pow(flux, 0.42), 0.5, 12.0);
  gl_PointSize = uPx * clamp(1.5 + 2.4 * pow(flux, 0.3), 1.7, 7.0);
  if (h < 0.003 || vis <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const STAR_FRAG = /* glsl */`
varying vec3 vCol;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a = exp(-dot(q, q) * 14.0) - 0.03;
  gl_FragColor = vec4(vCol * max(a, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Stars as the naked eye sees them: about 9,000 over the whole sphere down to magnitude 6.5, three times as many
 * with every magnitude, denser along the Milky Way. They appear by brightness as the limiting magnitude of the sky
 * (sky.limit) rises, fade towards the horizon, and turn with the sky. `radius` must lie beyond the landscape.
 */
export function stars(L, sky, { count = 9000, radius = 5600, seed = 11, bright = [] } = {}) {
  const rnd = rng(seed), pos = new Float32Array(count * 3), mag = new Float32Array(count), tint = new Float32Array(count * 3), phase = new Float32Array(count);
  const galPole = GALAXY.pole, v = new THREE.Vector3(), col = new THREE.Color();
  const TINTS = ['#9db4ff', '#bcd0ff', '#dfe7ff', '#f8f7ff', '#fff3e4', '#ffd9ae', '#ffbe82'], lo = Math.pow(10, .5 * -1.2), hi = Math.pow(10, .5 * 6.5);
  // stars placed by hand (azimuth north of west, elevation, magnitude) as they stand when the Sun is 9° down
  const inv = sky.rotation.clone();
  { const H = Math.acos(Math.sin(-9 * RAD) / Math.cos(LAT)); inv.setFromAxisAngle(POLE, H - Math.PI / 2); }
  for (let i = 0; i < count; i++) {
    let m;
    if (i < bright.length) {
      const [az, el, bm] = bright[i];
      v.set(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD)).applyQuaternion(inv);
      m = bm;
    } else {
      m = Math.log10(lo + rnd() * (hi - lo)) / .5;
      for (let tries = 0; tries < 20; tries++) {
        const y = rnd() * 2 - 1, a = rnd() * TAU, s = Math.sqrt(1 - y * y);
        v.set(Math.cos(a) * s, y, Math.sin(a) * s);
        const b = v.dot(galPole);
        if (m < 3 || rnd() < .38 + .62 * Math.exp(-b * b / .07)) break;
      }
    }
    pos[i * 3] = v.x * radius; pos[i * 3 + 1] = v.y * radius; pos[i * 3 + 2] = v.z * radius;
    mag[i] = m; phase[i] = rnd();
    col.set(TINTS[Math.min(TINTS.length - 1, Math.floor(Math.pow(rnd(), .8) * TINTS.length))]);
    tint[i * 3] = col.r; tint[i * 3 + 1] = col.g; tint[i * 3 + 2] = col.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { ...sky.uniforms, uPx: { value: 1 }, uGain: { value: 1 } }, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const points = new THREE.Points(geo, mat);
  points.name = 'stars'; points.frustumCulled = false;
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    const rt = renderer.getRenderTarget();
    if (rt) size.set(rt.width, rt.height); else renderer.getDrawingBufferSize(size);
    mat.uniforms.uPx.value = Math.max(1, size.y / Math.max(L.stage.h, 1));
    mat.uniforms.uGain.value = L.stage.lowFx ? .55 : 1;         // without the composer, light is tone-mapped before it is added up
  };
  L.anim(points, () => { points.quaternion.copy(sky.rotation); });
  return points;
}
