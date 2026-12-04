// Saturation vapour pressure against temperature, from the Magnus formulas of the WMO Guide (No. 8):
//   over water  e_w = 6.112 hPa × exp(17.62 T / (243.12 + T)),   over ice  e_i = 6.112 hPa × exp(22.46 T / (272.62 + T)),   T in °C.
// Top: the curve over water and one parcel of air (25 °C, relative humidity 50 %) cooled at constant vapour pressure to its dew point.
// Bottom: the range below 0 °C enlarged, with the curve over ice and the gap between the two that drives the Bergeron process.
export default function draw(f) {
  const c = f.c, W = 600, H = 574;
  const ew = (T) => 6.112 * Math.exp(17.62 * T / (243.12 + T)), ei = (T) => 6.112 * Math.exp(22.46 * T / (272.62 + T));
  const dewOf = (e) => { const l = Math.log(e / 6.112); return 243.12 * l / (17.62 - l); };
  const signed = (v, digits = 0) => (v < 0 ? '−' : '') + f.num(Math.abs(v), digits);
  const x0 = 58, x1 = 578;
  const tick = { size: 14, weight: 500, fill: c.muted }, axisName = { size: 14.5, weight: 600, fill: c.muted }, note = { size: 14, weight: 500, fill: c.muted }, strong = { size: 15, weight: 700 };
  const path = (fn, X, Y, t0, t1) => { let d = ''; for (let T = t0; T <= t1 + 1e-6; T += .5) d += `${d ? ' L' : 'M'}${X(T).toFixed(1)} ${Y(fn(T)).toFixed(1)}`; return d; };
  const dot = (x, y, colour, r = 6) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${colour}" stroke="${c.paper}" stroke-width="2.5"/>`;

  // ---- the curve over water, −20…35 °C ----
  const T0 = -20, T1 = 35, E1 = 60, yTop = 40, yBase = 276;
  const X = (T) => x0 + (T - T0) / (T1 - T0) * (x1 - x0), Y = (e) => yBase - e / E1 * (yBase - yTop);
  const under = f.id('under');
  let main = `<defs><linearGradient id="${under}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c.cool};stop-opacity:.24"/><stop offset="1" style="stop-color:${c.cool};stop-opacity:.03"/></linearGradient></defs>`;
  for (const e of [0, 20, 40, 60]) main += f.line(x0, Y(e), x1, Y(e), { color: e ? c.line : c.muted, width: e ? 1 : 1.5 }) + f.text(x0 - 9, Y(e), 'raw', { ...tick, raw: f.num(e), anchor: 'end' });
  for (let T = T0; T <= T1; T += 5) main += f.line(X(T), yBase, X(T), yBase + (T % 10 ? 4 : 7), { color: c.muted, width: 1.2 });
  for (let T = T0; T <= 30; T += 10) main += f.text(X(T), yBase + 21, 'raw', { ...tick, raw: signed(T), anchor: 'middle' });
  main += f.text(x0 - 44, 8, 'axisE', { ...axisName, valign: 'top', width: 300 });
  const curve = path(ew, X, Y, T0, T1);
  main += `<path d="${curve} L${x1} ${yBase} L${x0} ${yBase} Z" fill="url(#${under})"/><path d="${curve}" fill="none" stroke="${c.cool}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  main += f.text(x0 + 14, yTop + 8, 'curve', { ...strong, fill: c.cool, valign: 'top', width: 250 });
  const hc = f.measure('curve', { ...strong, width: 250 }).height;
  main += f.text(x0 + 14, yTop + 8 + hc + 7, 'regions', { ...note, valign: 'top', width: 236, halo: true });

  // the parcel: 25 °C, relative humidity 50 %, cooled at constant vapour pressure
  const TA = 25, RH = 50, eA = ew(TA) * RH / 100, TD = dewOf(eA);
  const coolSize = Math.max(12, Math.min(note.size, note.size * (X(TA) - X(TD) - 24) / f.measure('cooling', note).width));   // the word must fit between the two marks
  main += f.line(X(TA), Y(eA) - 9, X(TA), Y(ew(TA)) + 9, { color: c.ink, width: 1.4, dash: '2 5', opacity: .8 })
    + f.line(X(TD), Y(eA) + 9, X(TD), yBase, { color: c.accent, width: 1.4, dash: '2 5' })
    + f.arrow(X(TA) - 9, Y(eA), X(TD) + 10, Y(eA), { color: c.accent, width: 2.6, head: 11 })
    + dot(X(TA), Y(ew(TA)), c.cool) + dot(X(TA), Y(eA), c.ink) + dot(X(TD), Y(eA), c.accent)
    + f.text(X(TA) - 12, Y(ew(TA)) - 3, 'saturated', { ...note, fill: c.ink, anchor: 'end', valign: 'bottom', width: 190, params: { t: f.num(TA), e: f.num(ew(TA), 1) } })
    + f.text(X(TD) - 12, Y(eA) - 2, 'dew', { ...strong, fill: c.accent, anchor: 'end', valign: 'bottom', width: 200, params: { t: f.num(TD, 1) } })
    + f.text((X(TA) + X(TD)) / 2 + 2, Y(eA) - 7, 'cooling', { ...note, size: coolSize, fill: c.accent, anchor: 'middle', valign: 'bottom' })
    + f.text(x1, Y(eA) + 13, 'parcel', { ...note, fill: c.ink, anchor: 'end', valign: 'top', halo: true, width: x1 - X(TD) - 14, params: { t: f.num(TA), rh: f.num(RH), e: f.num(eA, 1) } });

  // ---- below 0 °C, enlarged: water and ice ----
  const Z0 = -25, ZE = 6.4, zTop = 346, zBase = 516;
  const ZX = (T) => x0 + (T - Z0) / (0 - Z0) * (x1 - x0), ZY = (e) => zBase - e / ZE * (zBase - zTop);
  let zoom = '';
  for (const e of [0, 2, 4, 6]) zoom += f.line(x0, ZY(e), x1, ZY(e), { color: e ? c.line : c.muted, width: e ? 1 : 1.5 }) + f.text(x0 - 9, ZY(e), 'raw', { ...tick, raw: f.num(e), anchor: 'end' });
  for (let T = Z0; T <= 0; T += 5) zoom += f.line(ZX(T), zBase, ZX(T), zBase + 7, { color: c.muted, width: 1.2 }) + f.text(ZX(T), zBase + 21, 'raw', { ...tick, raw: signed(T), anchor: 'middle' });
  zoom += f.text((x0 + x1) / 2, zBase + 44, 'axisT', { ...axisName, anchor: 'middle', width: 420 });
  const water = path(ew, ZX, ZY, Z0, 0), ice = path(ei, ZX, ZY, Z0, 0);
  let back = ''; for (let T = 0; T >= Z0 - 1e-6; T -= .5) back += ` L${ZX(T).toFixed(1)} ${ZY(ei(T)).toFixed(1)}`;
  zoom += `<path d="${water}${back} Z" fill="${c.accent}" opacity=".5"/>`
    + `<path d="${water}" fill="none" stroke="${c.cool}" stroke-width="2.6" stroke-linecap="round"/><path d="${ice}" fill="none" stroke="${c.ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  let TW = 0, gapMax = 0;
  for (let T = Z0; T <= 0; T += .1) if (ew(T) - ei(T) > gapMax) { gapMax = ew(T) - ei(T); TW = T; }
  const TL = -3.6, TI = -2.2;                                                            // where the two curves are named
  zoom += f.line(ZX(TL), ZY(ew(TL)) - 5, ZX(TL) - 14, ZY(ew(TL)) - 26, { color: c.cool, width: 1.3 })
    + f.text(ZX(TL) - 18, ZY(ew(TL)) - 28, 'water', { ...strong, size: 14.5, fill: c.cool, anchor: 'end', valign: 'bottom', width: 200 })
    + f.line(ZX(TI), ZY(ei(TI)) + 5, ZX(TI) - 16, ZY(ei(TI)) + 56, { color: c.ink, width: 1.3 })
    + f.text(ZX(TI) - 12, ZY(ei(TI)) + 60, 'ice', { ...strong, size: 14.5, anchor: 'end', valign: 'top', width: 110 })
    + f.line(ZX(TW), ZY(ei(TW)) + 5, ZX(TW), ZY(ei(TW)) + 20, { color: c.accent, width: 1.4 })
    + f.text(ZX(TW) - 4, ZY(ei(TW)) + 24, 'widest', { ...note, fill: c.accent, weight: 700, valign: 'top', width: 226, params: { t: signed(Math.round(TW)), e: f.num(gapMax, 2) } });
  zoom += f.text(x0 + 14, zTop - 20, 'zoom', { ...strong, valign: 'top', width: 212 });
  const hz = f.measure('zoom', { ...strong, width: 212 }).height;
  zoom += f.text(x0 + 14, zTop - 20 + hz + 6, 'gap', { ...note, valign: 'top', width: 212, halo: true });

  return f.svg(W, H, main + zoom);
}
