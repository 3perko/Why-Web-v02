// The three twilights by the depth of the Sun below the horizon: 6°, 12°, 18°. The observer stands on the right and
// looks towards the place where the Sun went down; the angles at the observer are true. A depth of d degrees is the
// direction 180° + d in the f.polar convention.
export default function draw(f) {
  const c = f.c, W = 600;
  const ox = 560, oy = 104, RF = 492, RS = 462;                  // the observer, length of the fan, distance of the drawn Suns
  const dir = (depth) => 180 + depth;
  const bands = [
    { from: 0, to: 6, key: 'civil', fill: c.warm, opacity: .5 },
    { from: 6, to: 12, key: 'nautical', fill: c.cool, opacity: .38 },
    { from: 12, to: 18, key: 'astronomical', fill: c.night, opacity: .62 },
    { from: 18, to: 25, key: 'night', fill: c.night, opacity: 0 },
  ];
  const glow = f.id('glow'), sky = f.id('sky');

  const defs = `<defs>
    <radialGradient id="${glow}"><stop offset="0" style="stop-color:${c.sun};stop-opacity:.55"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:0"/></radialGradient>
    <radialGradient id="${sky}" gradientUnits="userSpaceOnUse" cx="${ox - RS}" cy="${oy}" r="96" gradientTransform="translate(0 ${oy}) scale(1 .9) translate(0 ${-oy})">
      <stop offset="0" style="stop-color:${c.warm};stop-opacity:.42"/><stop offset=".5" style="stop-color:${c.accent};stop-opacity:.16"/><stop offset="1" style="stop-color:${c.accent};stop-opacity:0"/></radialGradient>
  </defs>`;

  // the afterglow above the horizon
  const afterglow = `<rect x="0" y="0" width="${W}" height="${oy}" fill="url(#${sky})"/>`;

  // the fan below the horizon
  const fan = bands.map((b) => (b.opacity ? `<path d="${f.sector(ox, oy, RF, dir(b.from), dir(b.to))}" fill="${b.fill}" opacity="${b.opacity}"/>` : '')).join('')
    + [6, 12, 18].map((d) => { const [x, y] = f.polar(ox, oy, RF, dir(d)); return f.line(ox, oy, x, y, { color: c.ink, width: 1.2, opacity: .7 }); }).join('');

  // the path the Sun sinks along, and the Sun at the four limits
  const sink = `<path d="${f.arc(ox, oy, RS, dir(-7), dir(21.5))}" fill="none" stroke="${c.sun}" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>`
    + f.arcArrow(ox, oy, RS, dir(21.5), dir(24.5), { color: c.sun, width: 2, head: 11 });
  const suns = [0, 6, 12, 18].map((d, i) => {
    const [x, y] = f.polar(ox, oy, RS, dir(d)), [lx, ly] = f.polar(ox, oy, RF + 22, dir(d + .4));
    return (i === 0 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="40" fill="url(#${glow})"/>` : '')
      + `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="${c.paper}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="${c.sun}" opacity="${[1, .78, .52, .3][i]}" /><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="none" stroke="${c.sun}" stroke-width="2"/>`
      + (i ? f.text(lx, ly, 'degrees', { anchor: 'middle', size: 16, weight: 700, params: { v: d } }) : '');
  }).join('');

  // the horizon and the observer
  const horizon = f.line(14, oy, W - 8, oy, { color: c.ink, width: 2.5 });
  const observer = `<g transform="translate(${ox} ${oy})" fill="${c.ink}"><circle cx="0" cy="-30" r="5.5"/><path d="M-5 -22 h10 a3 3 0 0 1 3 3 v9 h-3.5 v10 h-9 v-10 h-3.5 v-9 a3 3 0 0 1 3 -3 Z"/></g>`;

  // names of the stages, written along their bands
  const names = bands.map((b) => {
    const mid = (b.from + b.to) / 2 + (b.key === 'night' ? -.3 : 0), [x, y] = f.polar(ox, oy, 268, dir(mid));
    return f.text(x, y, b.key, { anchor: 'middle', size: 15.5, weight: 700, rotate: mid });
  }).join('');

  // what each stage means, in the free corner under the observer
  const kx = 372, kw = W - kx - 10;
  let y = 232;
  const notes = [['civil', c.warm, .7], ['nautical', c.cool, .6], ['astronomical', c.night, .8], ['night', '', 0]].map(([key, fill, opacity]) => {
    const h = f.measure(key + 'Note', { size: 14, width: kw }).height;
    const out = `<rect x="${kx - 24}" y="${y + 2}" width="13" height="13" rx="3" fill="${fill || 'none'}" opacity="${opacity || 1}" stroke="${c.ink}" stroke-opacity="${fill ? .5 : .8}" stroke-width="1.2"/>`
      + f.text(kx, y, key + 'Note', { size: 14, weight: 500, valign: 'top', width: kw });
    y += h + 11;
    return out;
  }).join('');

  const labels = [
    f.text(ox - RS + 24, oy - 22, 'sunset', { size: 15, weight: 700, width: 150 }),
    f.text(ox - 150, oy - 10, 'horizon', { anchor: 'middle', valign: 'bottom', size: 14.5, weight: 600, fill: c.muted, width: 150 }),
    f.text(ox, oy - 44, 'observer', { anchor: 'end', valign: 'bottom', size: 14.5, weight: 600, fill: c.muted, width: 110 }),
  ].join('');

  return f.svg(W, Math.ceil(Math.max(402, y + 4)), defs + afterglow + fan + sink + horizon + suns + observer + names + notes + labels);
}
