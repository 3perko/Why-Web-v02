// The length of the day over geological time: the four values the text states (today, a Late Cretaceous shell,
// Devonian corals, late Precambrian tidal sediments) against the straight line the day would follow if the tides had
// always braked the Earth at today's tidal rate of 2.3 ms per century (23 s per million years).
export default function draw(f) {
  const c = f.c, W = 600, H = 452;
  const x0 = 62, x1 = 556, yTop = 92, yBase = 356;             // the plot area
  const AGE = 700, H0 = 20, H1 = 24;                            // million years ago on the left edge; hours at the base and at the top line
  const X = (age) => x1 - age / AGE * (x1 - x0), Y = (h) => yBase - (h - H0) / (H1 - H0) * (yBase - yTop);
  const RATE = 2.3e-3 / 100 * 1e6 / 3600;                       // hours per million years
  const points = [
    { age: 0, h: 24 },
    { age: 70, h: 23.5, key: 'shell', days: 372 },
    { age: 400, h: 21.9, key: 'corals', days: 400 },
    { age: 620, h: 21.9, key: 'sediments' },
  ];
  const area = f.id('area');

  // grid and axes
  let grid = '';
  for (let h = H0; h <= H1; h++) {
    grid += f.line(x0, Y(h), x1, Y(h), { color: c.line, width: 1 })
      + f.text(x0 - 10, Y(h), 'hours', { anchor: 'end', size: 14, weight: 500, fill: c.muted, params: { h: f.num(h) } });
  }
  for (let age = 0; age <= AGE; age += 100) grid += f.line(X(age), yBase, X(age), yBase + (age % 200 ? 4 : 7), { color: c.muted, width: 1.2 });
  grid += f.line(x0, yBase, x1, yBase, { color: c.muted, width: 1.5 });
  const axis = [600, 400, 200].map((age) => f.text(X(age), yBase + 22, 'raw', { raw: f.num(age), anchor: 'middle', size: 14, weight: 500, fill: c.muted })).join('')
    + f.text(X(0), yBase + 22, 'now', { anchor: 'middle', size: 14, weight: 700 })
    + f.text((x0 + x1) / 2, yBase + 46, 'ageAxis', { anchor: 'middle', size: 14.5, weight: 600, fill: c.muted, width: 420 })
    + f.text(x0 - 46, yTop - 44, 'lengthAxis', { size: 14.5, weight: 600, fill: c.muted, width: 250 });

  // the steady-braking line, down to the base of the plot
  const ageEnd = Math.min(AGE, (H1 - H0) / RATE), slope = Math.atan2(Y(H1 - RATE * ageEnd) - Y(H1), X(0) - X(ageEnd)) * 180 / Math.PI;
  const steady = f.line(X(0), Y(24), X(ageEnd), Y(24 - RATE * ageEnd), { color: c.muted, width: 2, dash: '7 6' })
    + f.text(X(320) + 4, Y(24 - RATE * 320) + 8, 'steady', { anchor: 'middle', valign: 'top', size: 14, weight: 500, fill: c.muted, rotate: slope, width: 330, params: { rate: f.num(2.3, 1) } });

  // the measured points; a soft band joins them to say "roughly here", not "exactly along this line"
  const band = `<defs><linearGradient id="${area}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:${c.accent};stop-opacity:.05"/><stop offset="1" style="stop-color:${c.accent};stop-opacity:.4"/></linearGradient></defs>
    <path d="M${points.map((p) => `${X(p.age).toFixed(1)} ${Y(p.h).toFixed(1)}`).join(' L')}" fill="none" stroke="url(#${area})" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dots = points.map((p) => `<circle cx="${X(p.age).toFixed(1)}" cy="${Y(p.h).toFixed(1)}" r="7" fill="${c.accent}" stroke="${c.paper}" stroke-width="2.5"/>`).join('');

  const value = { size: 16, weight: 700 }, note = { size: 14, weight: 500, fill: c.muted };
  const label = (p, { anchor = 'middle', dx = 0, up = 18, width = 150 } = {}) => {
    const x = X(p.age) + dx, y = Y(p.h) - up, h = f.measure(p.key, { ...note, width, params: { days: p.days } }).height;
    return f.text(x, y - h - 5, 'hours', { ...value, anchor, valign: 'bottom', params: { h: f.num(p.h, p.h % 1 ? 1 : 0) } })
      + f.text(x, y, p.key, { ...note, anchor, valign: 'bottom', width, params: { days: p.days } });
  };
  const labels = label(points[3], { width: 132 }) + label(points[2], { up: 26, width: 150 })
    + label(points[1], { anchor: 'end', dx: -12, up: 14, width: 250 })
    + f.text(X(0) + 8, Y(24) - 16, 'hours', { ...value, anchor: 'end', valign: 'bottom', params: { h: f.num(24) } });
  const stem = f.line(X(400), Y(21.9) - 10, X(400), Y(21.9) - 22, { color: c.ink, width: 1.2, opacity: .7 });

  return f.svg(W, H, grid + axis + steady + band + stem + dots + labels);
}
