// Level 3: the physics of vapour, droplets and drops behind the small-scale scenes (pure functions, no graphics).
// Units are stated per function: temperatures in °C, pressures in hPa, vapour densities in g/m³, drop diameters in mm
// (the diameter of a drop always means that of the sphere with the same volume), speeds in m/s.
import { clamp, lerp, smooth } from '../shared/util.js';

/* ------------------------------------------------------------------ water vapour */
const GAS_CONSTANT_VAPOUR = 461.5;            // J/(kg·K)
const KELVIN = 273.15;

/** Saturation vapour pressure over liquid water in hPa (Magnus formula with the coefficients of Sonntag 1990). */
export const saturationPressure = (t) => 6.112 * Math.exp(17.62 * t / (243.12 + t));
/** Saturation vapour pressure over ice in hPa (the same form, coefficients for ice; valid below 0 °C). */
export const saturationPressureIce = (t) => 6.112 * Math.exp(22.46 * t / (272.62 + t));
/** Density in g/m³ of water vapour with the partial pressure e (hPa) at t (°C): the ideal gas law. */
export const vapourDensity = (e, t) => e * 100 / (GAS_CONSTANT_VAPOUR * (t + KELVIN)) * 1000;
/** Partial pressure in hPa of water vapour with the density rho (g/m³) at t (°C). */
export const vapourPressure = (rho, t) => rho / 1000 * GAS_CONSTANT_VAPOUR * (t + KELVIN) / 100;
/** The temperature in °C at which vapour of partial pressure e (hPa) is saturated: the Magnus formula inverted. */
export const dewPoint = (e) => { const x = Math.log(e / 6.112); return 243.12 * x / (17.62 - x); };

/**
 * A sealed rigid vessel that holds `water` g/m³ of water in all (vapour and liquid) at t °C.
 * Whatever exceeds the saturation density is liquid; the rest is vapour.
 * Returns { es, limit, vapour, e, rh, dew, condensed }: saturation pressure (hPa), saturation density (g/m³), vapour
 * present (g/m³), its partial pressure (hPa), relative humidity (0…1), dew point of the air as it is (°C), liquid (g/m³).
 */
export function sealedAir(t, water, out = {}) {
  out.es = saturationPressure(t);
  out.limit = vapourDensity(out.es, t);
  out.vapour = Math.min(water, out.limit);
  out.e = vapourPressure(out.vapour, t);
  out.rh = out.vapour / out.limit;
  out.dew = dewPoint(out.e);
  out.condensed = water - out.vapour;
  return out;
}

/* ------------------------------------------------------------------ falling drops */
export const CLOUD_DROPLET = .02;             // mm: a typical cloud droplet, 20 µm across
export const BREAK_UP = 6;                    // mm: beyond this a falling drop does not survive for long

/**
 * Terminal velocity in m/s of a water drop of diameter d (mm) in air near the ground.
 * Three regimes joined smoothly: Stokes' law v = (ρw − ρa) g d² / 18 μ (droplets below about 0.08 mm), the linear law
 * v = k₃ r with k₃ = 8 × 10³ s⁻¹ (Rogers & Yau, 0.08 to 1.2 mm), and the fit of Atlas, Srivastava & Sekhon (1973) to
 * the measurements of Gunn & Kinzer (1949), v = 9.65 − 10.3 exp(−0.6 d), which levels off near 9 m/s.
 */
export function terminalVelocity(d) {
  const stokes = 30.02 * d * d, linear = 4 * d;
  const small = Math.pow(Math.pow(stokes, -3) + Math.pow(linear, -3), -1 / 3);
  const rain = Math.min(9.65 - 10.3 * Math.exp(-.6 * d), 9.17);
  return lerp(small, rain, smooth(.45, .8, d));
}

// Equilibrium shapes of falling raindrops: Beard & Chuang (1987), table 4. The surface is r(θ) = a (1 + Σ cₙ cos nθ),
// a = radius of the sphere of equal volume, θ measured from the lowest point. Coefficients × 10⁴ for d = 1.0 … 6.0 mm.
const SHAPE = [
  [-28, -30, -83, -22, -3, 2, 1, 0, 0, 0, 0],
  [-72, -70, -210, -57, -6, 7, 3, 0, -1, 0, 1],
  [-131, -120, -376, -96, -4, 15, 5, 0, -2, 0, 1],
  [-201, -172, -567, -137, 3, 29, 8, -2, -4, 0, 1],
  [-282, -230, -779, -175, 21, 46, 11, -6, -7, 0, 3],
  [-369, -285, -998, -207, 48, 68, 13, -13, -10, 0, 5],
  [-458, -335, -1211, -227, 83, 89, 12, -21, -13, 1, 8],
  [-549, -377, -1421, -240, 126, 110, 9, -31, -16, 4, 11],
  [-644, -416, -1629, -246, 176, 131, 2, -44, -18, 9, 14],
  [-742, -454, -1837, -244, 234, 150, -7, -58, -19, 15, 19],
  [-840, -480, -2034, -237, 297, 166, -21, -72, -19, 24, 23],
];
export const SHAPE_TERMS = 11;

/**
 * The eleven shape coefficients for a drop of diameter d (mm), written into `out`. Between the tabulated sizes they are
 * interpolated; below 1 mm they fade with d^2.2 (a droplet is a sphere), above 6 mm they follow the last trend.
 */
export function shapeCoefficients(d, out = new Float32Array(SHAPE_TERMS)) {
  if (d <= 1) { const k = Math.pow(Math.max(d, 0), 2.2) * 1e-4; for (let n = 0; n < SHAPE_TERMS; n++) out[n] = SHAPE[0][n] * k; return out; }
  const x = (Math.min(d, 7.5) - 1) / .5, i = Math.min(Math.floor(x), SHAPE.length - 2), f = x - i;
  for (let n = 0; n < SHAPE_TERMS; n++) out[n] = lerp(SHAPE[i][n], SHAPE[i + 1][n], f) * 1e-4;
  return out;
}
/** Radius of the surface at the angle θ from the lowest point, in units of the equal-volume radius. */
export function shapeRadius(c, theta) { let r = 1; for (let n = 0; n < SHAPE_TERMS; n++) r += c[n] * Math.cos(n * theta); return r; }
/** d r / d θ of the same surface. */
export function shapeSlope(c, theta) { let s = 0; for (let n = 1; n < SHAPE_TERMS; n++) s -= n * c[n] * Math.sin(n * theta); return s; }

/** Volume of a drop of diameter d as a multiple of the volume of a 20 µm cloud droplet. */
export const cloudDroplets = (d) => Math.pow(d / CLOUD_DROPLET, 3);

/** The slider of the drop size is logarithmic: position 0…1 ↔ diameter in mm between lo and hi. */
export const sizeAt = (k, lo, hi) => lo * Math.pow(hi / lo, clamp(k));
export const sizePosition = (d, lo, hi) => clamp(Math.log(d / lo) / Math.log(hi / lo));
