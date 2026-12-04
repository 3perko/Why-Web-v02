// The Köhler curve: the relative humidity at which a solution droplet neither grows nor shrinks, against its radius.
// Computed for a particle of table salt (NaCl) with a dry radius of 0.05 µm at 10 °C:
//   S(r) = a_w × exp(A / r),   A = 2 σ M_w / (R T ρ_w)                       (Kelvin: the curved surface raises the vapour pressure)
//   a_w = n_w / (n_w + i n_s) = (r³ − r_d³) / (r³ − r_d³ + b),   b = i ρ_s M_w r_d³ / (M_s ρ_w)   (Raoult: the dissolved salt lowers it)
// with σ = 0.0742 N/m, i = 2 ions per formula unit, ρ_s = 2165 kg/m³, M_s = 58.44 g/mol. The peak is found numerically.
export default function draw(f) {
  const c = f.c, W = 600;
  const T = 283.15, SIGMA = .0742, MW = .018015, RHO_W = 999.7, R = 8.3145, RD = .05e-6, RHO_S = 2165, MS = .05844, IONS = 2;
  const A = 2 * SIGMA * MW / (R * T * RHO_W), b = IONS * RHO_S * MW * RD ** 3 / (MS * RHO_W);
  const kelvin = (r) => Math.exp(A / r), raoult = (r) => (r ** 3 - RD ** 3) / (r ** 3 - RD ** 3 + b), kohler = (r) => kelvin(r) * raoult(r);
  const pct = (s) => (s - 1) * 100;                                                   // supersaturation in per cent
  let rc = 0, sc = 0;
  for (let r = .2e-6; r < 3e-6; r *= 1.0005) if (kohler(r) > sc) { sc = kohler(r); rc = r; }

  const tick = { size: 14, weight: 500, fill: c.muted }, axisName = { size: 14.5, weight: 600, fill: c.muted }, note = { size: 14, weight: 500 };
  const x0 = 76, x1 = 580, R0 = .2, R1 = 10, LIM = .3;                                // radius in µm on a logarithmic axis; ±0.3 %
  const yTop = 20 + f.measure('axisY', { ...axisName, width: W - 28 }).height + 8, yBase = yTop + 300;
  const X = (um) => x0 + Math.log(um / R0) / Math.log(R1 / R0) * (x1 - x0), Y = (p) => (yTop + yBase) / 2 - p / LIM * (yBase - yTop) / 2;
  const path = (fn) => {
    let d = '', pen = false;
    for (let um = R0; um <= R1 * 1.0001; um *= 1.012) {
      const p = pct(fn(um * 1e-6));
      if (Math.abs(p) > LIM * 1.0) { pen = false; continue; }
      d += `${pen ? ' L' : ' M'}${X(um).toFixed(1)} ${Y(p).toFixed(1)}`; pen = true;
    }
    return d;
  };
  const clip = f.id('plot');

  // grid and axes
  let grid = `<defs><clipPath id="${clip}"><rect x="${x0}" y="${yTop - 2}" width="${x1 - x0}" height="${yBase - yTop + 4}"/></clipPath></defs>`;
  for (const p of [-.3, -.2, -.1, 0, .1, .2, .3]) {
    grid += f.line(x0, Y(p), x1, Y(p), { color: p ? c.line : c.muted, width: p ? 1 : 1.6 });
    if (Math.abs(p - .1) > 1e-9) grid += f.text(x0 - 9, Y(p), 'percent', { ...tick, weight: p ? 500 : 700, fill: p ? c.muted : c.ink, anchor: 'end', params: { v: f.num(100 + p, 1) } });
  }
  for (const um of [.2, .3, .4, .5, .6, .7, .8, .9, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) grid += f.line(X(um), yBase, X(um), yBase + ([.2, .5, 1, 2, 5, 10].includes(um) ? 7 : 4), { color: c.muted, width: 1.2 });
  for (const um of [.2, .5, 1, 2, 5, 10]) grid += f.text(X(um), yBase + 21, 'raw', { ...tick, raw: f.num(um, um < 1 ? 1 : 0), anchor: 'middle' });
  grid += f.line(x0, yBase, x1, yBase, { color: c.muted, width: 1.5 })
    + f.text(x0 - 62, 8, 'axisY', { ...axisName, valign: 'top', width: W - 28 })
    + f.text((x0 + x1) / 2, yBase + 45, 'axisX', { ...axisName, anchor: 'middle', width: 420 });

  // the two terms alone, and their product
  const curves = `<g clip-path="url(#${clip})" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="${path(kelvin)}" stroke="${c.warm}" stroke-width="2.2" stroke-dasharray="7 6"/>
    <path d="${path(raoult)}" stroke="${c.cool}" stroke-width="2.2" stroke-dasharray="7 6"/>
    <path d="${path(kohler)}" stroke="${c.accent}" stroke-width="3.4"/></g>`;

  // the critical point
  const cx = X(rc * 1e6), cy = Y(pct(sc));
  const peak = f.line(cx, cy, cx, yBase + 4, { color: c.accent, width: 1.4, dash: '2 5' }) + f.line(x0, cy, cx, cy, { color: c.accent, width: 1.4, dash: '2 5' })
    + `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6.5" fill="${c.accent}" stroke="${c.paper}" stroke-width="2.5"/>`
    + f.text(x0 - 9, cy, 'percent', { ...tick, weight: 700, fill: c.accent, anchor: 'end', params: { v: f.num(100 + pct(sc), 2) } })
    + f.text(cx, yBase + 21, 'raw', { ...tick, weight: 700, fill: c.accent, raw: f.num(rc * 1e6, 2), anchor: 'middle', halo: true });

  // names of the curves, each with a line to its curve
  const lead = (um, fn, x, y, colour) => f.line(X(um), Y(pct(fn(um * 1e-6))), x, y, { color: colour, width: 1.3, opacity: .85 });
  const lx = X(1.05), lw = x1 - lx - 2;
  const names = lead(.5, kelvin, lx - 8, yTop + 22, c.warm) + f.text(lx, yTop + 6, 'kelvin', { ...note, fill: c.warm, valign: 'top', width: lw })
    + lead(1.9, kohler, lx + 30, Y(-.045), c.accent) + f.text(lx, Y(-.06), 'kohler', { ...note, weight: 700, fill: c.accent, valign: 'top', width: lw })
    + lead(.47, raoult, lx - 8, Y(-.2) + 10, c.cool) + f.text(lx, Y(-.2), 'raoult', { ...note, fill: c.cool, valign: 'top', width: lw });

  // the two regimes, marked below the axis on either side of the critical radius
  const by = yBase + 70, regime = { size: 14, weight: 600, valign: 'top' };
  const hl = f.measure('haze', { ...regime, width: cx - x0 - 14 }).height, hr = f.measure('activated', { ...regime, width: x1 - cx - 22 }).height;
  const regimes = f.line(cx, by - 8, cx, by + Math.max(hl, hr) + 16, { color: c.accent, width: 1.4, dash: '2 5' })
    + f.arrow(cx - 8, by, x0, by, { color: c.muted, width: 1.6, head: 8 }) + f.arrow(cx + 8, by, x1, by, { color: c.muted, width: 1.6, head: 8 })
    + f.text(cx - 12, by + 10, 'haze', { ...regime, anchor: 'end', width: cx - x0 - 14 })
    + f.text(cx + 12, by + 10, 'activated', { ...regime, width: x1 - cx - 22 });

  return f.svg(W, Math.ceil(by + 10 + Math.max(hl, hr) + 8), grid + curves + peak + names + regimes);
}
