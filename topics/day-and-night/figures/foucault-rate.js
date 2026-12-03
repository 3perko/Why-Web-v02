// How fast the swing plane of a Foucault pendulum turns at each latitude: 15° × sin φ per hour.
// Three places are marked, each with a small plan of the floor that shows the turn of one hour at its true angle
// (clockwise in the northern hemisphere).
export default function draw(f) {
  const c = f.c, W = 600, H = 446, rad = Math.PI / 180;
  const x0 = 60, x1 = 560, yTop = 118, yBase = 356;             // the plot area: latitude 0°…90°, 0…16° per hour
  const MAX = 16, RATE = 15, PARIS = 48.85;
  const X = (lat) => x0 + lat / 90 * (x1 - x0), Y = (v) => yBase - v / MAX * (yBase - yTop);
  const rate = (lat) => RATE * Math.sin(lat * rad);
  const fill = f.id('fill');

  // grid and axes
  let grid = '';
  for (const v of [0, 5, 10, 15]) {
    grid += f.line(x0, Y(v), x1, Y(v), { color: v ? c.line : c.muted, width: v ? 1 : 1.5 })
      + f.text(x0 - 10, Y(v), 'degrees', { anchor: 'end', size: 14, weight: 500, fill: c.muted, params: { v: f.num(v) } });
  }
  for (let lat = 0; lat <= 90; lat += 15) grid += f.line(X(lat), yBase, X(lat), yBase + (lat % 30 ? 4 : 7), { color: c.muted, width: 1.2 });
  const axis = [0, 30, 60, 90].map((lat) => f.text(X(lat), yBase + 22, 'degrees', { anchor: 'middle', size: 14, weight: 500, fill: c.muted, params: { v: f.num(lat) } })).join('')
    + f.text((x0 + x1) / 2, yBase + 48, 'latitudeAxis', { anchor: 'middle', size: 14.5, weight: 600, fill: c.muted, width: 420 })
    + f.text(x0 - 44, 22, 'rateAxis', { size: 14.5, weight: 600, fill: c.muted, valign: 'top', width: 236 });

  // the curve
  let d = '';
  for (let lat = 0; lat <= 90; lat += 1.5) d += `${d ? ' L' : 'M'}${X(lat).toFixed(1)} ${Y(rate(lat)).toFixed(1)}`;
  const curve = `<defs><linearGradient id="${fill}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c.accent};stop-opacity:.22"/><stop offset="1" style="stop-color:${c.accent};stop-opacity:.02"/></linearGradient></defs>
    <path d="${d} L${x1} ${yBase} L${x0} ${yBase} Z" fill="url(#${fill})"/>
    <path d="${d}" fill="none" stroke="${c.accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fx = X(21), fy = Y(rate(21)), slope = Math.atan2(Y(rate(18)) - Y(rate(24)), X(24) - X(18)) / rad;
  const formula = f.text(fx - 8, fy - 12, 'formula', { anchor: 'middle', size: 15, weight: 700, rotate: slope, params: { deg: f.num(RATE) } });

  // a plan of the floor: the line of swing now and one hour later
  const plan = (x, y, turn) => {
    const r = 30, a0 = 90, a1 = 90 - turn, end = (a, s) => f.polar(x, y, r * s, a);
    const line = (a, colour, width) => { const p = end(a, 1), q = end(a + 180, 1); return f.line(p[0], p[1], q[0], q[1], { color: colour, width }); };
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.paper}" stroke="${c.muted}" stroke-width="1.5"/>`
      + (turn ? `<path d="${f.sector(x, y, r, a0, a1)}" fill="${c.accent}" opacity=".4"/><path d="${f.sector(x, y, r, a0 + 180, a1 + 180)}" fill="${c.accent}" opacity=".4"/>` : '')
      + line(a0, c.ink, 1.3) + (turn ? line(a1, c.accent, 3) : line(a0, c.accent, 3))
      + `<circle cx="${x}" cy="${y}" r="3" fill="${c.ink}"/>`;
  };
  const name = { size: 15, weight: 700 }, note = { size: 14, weight: 500, fill: c.muted };
  const callout = (x, y, width, turn, nameKey, noteKey, params) => {
    const h1 = f.measure(nameKey, { ...name, width, params }).height, h2 = f.measure(noteKey, { ...note, width, params }).height, top = y - (h1 + h2 + 4) / 2;
    return plan(x, y, turn) + f.text(x + 42, top, nameKey, { ...name, valign: 'top', width, params })
      + f.text(x + 42, top + h1 + 4, noteKey, { ...note, valign: 'top', width, params });
  };
  const dot = (lat) => `<circle cx="${X(lat).toFixed(1)}" cy="${Y(rate(lat)).toFixed(1)}" r="7" fill="${c.accent}" stroke="${c.paper}" stroke-width="2.5"/>`;
  const lead = (xa, ya, xb, yb) => f.line(xa, ya, xb, yb, { color: c.ink, width: 1.2, opacity: .7 });

  const paris = rate(PARIS), hours = 23.934 / Math.sin(PARIS * rad);
  const ex = x0 + 44, ey = yTop + 44, px = X(PARIS) + 52, py = Y(7.5) + 2, qx = 346, qy = 58;
  const marks = [
    lead(X(0) + 3, Y(0) - 9, ex - 16, ey + 31), callout(ex, ey, 150, 0, 'equator', 'equatorNote'),
    lead(X(PARIS) + 6, Y(paris) + 8, px - 14, py - 30), callout(px, py, W - px - 52, paris, 'paris', 'parisNote', { lat: f.num(PARIS, 1), rate: f.num(paris, 1), hours: f.num(hours, 1) }),
    lead(X(90) - 3, Y(RATE) - 9, X(90) - 12, qy + 36), callout(qx, qy, W - qx - 52, RATE, 'pole', 'poleNote', { rate: f.num(RATE) }),
    dot(0), dot(PARIS), dot(90),
  ].join('');

  return f.svg(W, H, grid + axis + curve + formula + marks);
}
