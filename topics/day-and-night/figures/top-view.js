// The Earth seen from above the North Pole, as a clock. Sunlight comes from the left, so the dial is fixed with noon
// on the left. The Earth turns anticlockwise: a place that is t hours past noon stands at the angle 180° + 15° × t
// (f.polar convention), which puts sunset at the bottom, midnight on the right and sunrise at the top.
export default function draw(f) {
  const c = f.c, W = 640, H = 470;
  const cx = 344, cy = 232, RE = 100, RD = 136;                 // Earth, dial
  const at = (hours) => 180 + 15 * (hours - 12);               // angle of a clock time on the dial
  const disc = f.id('disc'), shine = f.id('shine'), wash = f.id('wash'), soft = f.id('soft');

  const defs = `<defs>
    <linearGradient id="${disc}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" style="stop-color:${c.earth}"/><stop offset=".47" style="stop-color:${c.earth}"/><stop offset=".53" style="stop-color:${c.night}"/><stop offset="1" style="stop-color:${c.night}"/>
    </linearGradient>
    <radialGradient id="${shine}" cx=".12" cy=".5" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="${wash}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${cx}" y2="0">
      <stop offset="0" style="stop-color:${c.sun};stop-opacity:.34"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:.06"/>
    </linearGradient>
    <filter id="${soft}" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="16"/></filter>
  </defs>`;

  // sunlight: a soft wash and parallel arrows from the left
  const rows = [-2, -1, 0, 1, 2].map((k) => cy + k * 42);
  const sunlight = `<rect x="-30" y="${cy - RE + 14}" width="${cx + 30}" height="${2 * RE - 28}" fill="url(#${wash})" filter="url(#${soft})"/>`
    + rows.map((y) => f.arrow(14, y, 86, y, { color: c.sun, width: 3, head: 11 })).join('')
    + f.text(14, rows[0] - 20, 'sunlight', { size: 15, weight: 600, fill: c.muted, valign: 'bottom', width: 120 });

  // the fixed dial: 24 hour marks
  let dial = `<circle cx="${cx}" cy="${cy}" r="${RD}" fill="none" stroke="${c.line}" stroke-width="1.5"/>`;
  for (let h = 0; h < 24; h++) {
    const major = h % 6 === 0, [x1, y1] = f.polar(cx, cy, RD, at(h)), [x2, y2] = f.polar(cx, cy, RD + (major ? 13 : 7), at(h));
    dial += f.line(x1, y1, x2, y2, { color: major ? c.ink : c.muted, width: major ? 2.5 : 1.5 });
  }

  // one hour of turning: the 15° between two hour marks
  const h0 = 15, h1 = 16;
  const slice = `<path d="${f.sector(cx, cy, RE, at(h0), at(h1))}" fill="#fff" opacity=".38"/><path d="${f.sector(cx, cy, RD, at(h0), at(h1), RE)}" fill="${c.accent}" opacity=".5"/>`
    + [h0, h1].map((h) => { const [x, y] = f.polar(cx, cy, RE, at(h)), [x2, y2] = f.polar(cx, cy, RD, at(h)); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#fff" stroke-width="1.5" opacity=".9"/>` + f.line(x, y, x2, y2, { color: c.accent, width: 2 }); }).join('');

  // the Earth: day on the left, night on the right, a few circles of latitude, the pole in the middle
  const earth = `<circle cx="${cx}" cy="${cy}" r="${RE}" fill="url(#${disc})"/>
    <circle cx="${cx}" cy="${cy}" r="${RE}" fill="url(#${shine})"/>
    ${[30, 60].map((lat) => `<circle cx="${cx}" cy="${cy}" r="${(RE * Math.cos(lat * Math.PI / 180)).toFixed(1)}" fill="none" stroke="#fff" stroke-width="1" opacity=".28"/>`).join('')}
    <circle cx="${cx}" cy="${cy}" r="${RE}" fill="none" stroke="${c.ink}" stroke-width="2"/>`;
  const pole = `<circle cx="${cx}" cy="${cy}" r="4" fill="${c.paper}" stroke="${c.ink}" stroke-width="2"/>`;
  const sides = f.text(cx - RE * .56, cy + 4, 'day', { anchor: 'middle', size: 16, weight: 700, fill: c.night })
    + f.text(cx + RE * .56, cy + 4, 'night', { anchor: 'middle', size: 16, weight: 700, fill: c.day });

  // one place and its meridian
  const hp = 9, [px, py] = f.polar(cx, cy, RE, at(hp)), [lx, ly] = f.polar(cx, cy, RD + 30, at(hp));
  const place = f.line(cx, cy, px, py, { color: c.warm, width: 2.5 })
    + f.line(px, py, lx, ly, { color: c.ink, width: 1.5 })
    + `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="8" fill="${c.warm}" stroke="${c.paper}" stroke-width="2.5"/>`
    + f.text(lx - 6, ly - 4, 'place', { anchor: 'end', valign: 'bottom', size: 16, weight: 700, width: 150 });

  // the direction of turning
  const turning = f.arcArrow(cx, cy, (RE + RD) / 2, -36, 36, { color: c.ink, width: 3, head: 12 });

  // the words around the dial
  const word = { size: 17, weight: 700 }, time = { size: 14.5, weight: 500, fill: c.muted };
  const [tx, ty] = f.polar(cx, cy, RD + 22, -40), [rx, ry] = f.polar(cx, cy, RD + 20, at(15.5));
  const labels = [
    f.text(cx - RD - 24, cy - 10, 'noon', { ...word, anchor: 'end' }), f.text(cx - RD - 24, cy + 11, 'clock', { ...time, anchor: 'end', params: { h: 12 } }),
    f.text(cx + RD + 24, cy - 10, 'midnight', word), f.text(cx + RD + 24, cy + 11, 'clock', { ...time, params: { h: 0 } }),
    f.text(cx, cy - RD - 43, 'sunrise', { ...word, anchor: 'middle' }), f.text(cx, cy - RD - 24, 'clock', { ...time, anchor: 'middle', params: { h: 6 } }),
    f.text(cx, cy + RD + 30, 'sunset', { ...word, anchor: 'middle' }), f.text(cx, cy + RD + 50, 'clock', { ...time, anchor: 'middle', params: { h: 18 } }),
    f.text(tx + 4, ty + 6, 'turning', { size: 15, weight: 600, valign: 'top', width: W - tx - 14 }),
    f.text(rx - 6, ry + 4, 'rate', { size: 15, weight: 600, anchor: 'end', valign: 'top', width: 170, params: { deg: 15 } }),
  ].join('');

  return f.svg(W, H, defs + sunlight + dial + earth + slice + sides + place + turning + pole + labels);
}
