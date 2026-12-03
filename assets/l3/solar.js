// The geometry of sunlight on a turning, tilted sphere: declination, length of daylight, height of the Sun.
// Pure functions without Three.js, in degrees and hours. The model is geometric on purpose, exactly as the text of
// the topic states it: the Sun is a point, there is no refraction, the declination follows a sine through the year.
// (Counting sunrise from the upper edge of the disc with refraction, −0.83°, adds a few minutes; the Deep dive says so.)

export const TILT = 23.44;                                   // obliquity of the Earth's axis in degrees
const RAD = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** Declination of the Sun in degrees on day N of the year (1…365): δ = 23.44° · sin(360° · (N − 81) / 365). */
export const declination = (day) => TILT * Math.sin(2 * Math.PI * (day - 81) / 365);

/** Height of the Sun in degrees: sin h = sin φ · sin δ + cos φ · cos δ · cos ω, with ω = 15° per hour from local solar noon. */
export function altitude(lat, dec, hour) {
  const p = lat * RAD, d = dec * RAD, w = (hour - 12) * 15 * RAD;
  return Math.asin(clamp(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(w), -1, 1)) / RAD;
}

/**
 * Daylight at latitude `lat` when the Sun's declination is `dec`: cos ω₀ = −tan φ · tan δ, daylight = 2ω₀ / 15°.
 * Returns { hours, sunrise, sunset (local solar time in hours; null when the Sun does not cross the horizon that day),
 *           polar: 'day' | 'night' | null, noon (height of the Sun at noon in degrees), halfArc (ω₀ in degrees) }.
 */
export function daylight(lat, dec) {
  const p = lat * RAD, d = dec * RAD;
  const a = Math.sin(p) * Math.sin(d), b = Math.cos(p) * Math.cos(d);       // sin h = a + b · cos ω
  const noon = 90 - Math.abs(lat - dec);
  const EPS = 1e-9;
  if (a >= b - EPS && a > EPS) return { hours: 24, sunrise: null, sunset: null, polar: 'day', noon, halfArc: 180 };
  if (a <= -b + EPS && a < -EPS) return { hours: 0, sunrise: null, sunset: null, polar: 'night', noon, halfArc: 0 };
  if (b < EPS) return { hours: 12, sunrise: null, sunset: null, polar: null, noon, halfArc: 90 };      // at a pole on an equinox the Sun circles on the horizon
  const halfArc = Math.acos(clamp(-a / b, -1, 1)) / RAD;
  return { hours: 2 * halfArc / 15, sunrise: 12 - halfArc / 15, sunset: 12 + halfArc / 15, polar: null, noon, halfArc };
}

/**
 * The season angle: how far the Earth's axis has swung about the normal of the orbit, seen from the Sun-fixed direction
 * (0 = the north pole leans straight towards the Sun, the June solstice; 90° = September, 180° = December, 270° = March).
 * Chosen so that the sub-solar latitude of the tilted globe equals the declination above exactly.
 */
export function seasonAngle(day) {
  const th = 2 * Math.PI * (day - 81) / 365;
  const a = Math.acos(clamp(Math.sin(declination(day) * RAD) / Math.sin(TILT * RAD), -1, 1)) / RAD;
  return Math.cos(th) <= 0 ? a : 360 - a;
}

/** Splits hours into whole hours and minutes, rounded to the minute: 16.148 -> { h: 16, m: 9 }. */
export function hoursMinutes(hours) {
  const total = Math.round(hours * 60);
  return { h: Math.floor(total / 60), m: total % 60 };
}
