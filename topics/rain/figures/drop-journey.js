// The journey of a drop of water as five round pictures joined by arrows into a loop, read clockwise from the bottom left:
// the sea → up into the sky → a cloud → rain → the river → and the sea again. The Sun, which keeps it all going, sits in the middle.
// Three pictures stand in a row on top with their words above them, two below with their words under them: so no arrow
// ever crosses a word, however long a translation is.
export default function draw(f) {
  const c = f.c, W = 640;
  const r = 62, cx = W / 2;                                    // radius of one picture
  const name = { size: 22, weight: 700, anchor: 'middle', width: 190 };
  const keys = ['sea', 'up', 'cloud', 'rain', 'river'];
  const topY = 12 + Math.max(...['up', 'cloud', 'rain'].map((k) => f.measure(k, name).height)) + 12 + r, lowY = topY + 280;
  const at = { up: [118, topY], cloud: [cx, topY], rain: [W - 118, topY], river: [cx + 130, lowY], sea: [cx - 130, lowY] };
  const ink = `stroke="${c.ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
  const glow = f.id('glow'), sky = f.id('sky');
  const clips = Object.fromEntries(keys.map((key) => [key, f.id('clip-' + key)]));

  const defs = `<defs>
    <radialGradient id="${glow}"><stop offset="0" style="stop-color:${c.sun};stop-opacity:.5"/><stop offset=".55" style="stop-color:${c.sun};stop-opacity:.16"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:0"/></radialGradient>
    <linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c.earth};stop-opacity:.42"/><stop offset="1" style="stop-color:${c.earth};stop-opacity:.12"/></linearGradient>
    ${keys.map((key) => `<clipPath id="${clips[key]}"><circle r="${r}"/></clipPath>`).join('')}
  </defs>`;

  /** A drop of water with its tip up, about 2 × 2.6 units; with a face it is our little drop. */
  const drop = (x, y, s, { face = false, dashed = false, opacity = 1 } = {}) => `<g transform="translate(${x} ${y}) scale(${s})"${opacity < 1 ? ` opacity="${opacity}"` : ''}>
    <path d="M0 -16 C5 -8 10 -2 10 5 A10 10 0 0 1 -10 5 C-10 -2 -5 -8 0 -16 Z" fill="${dashed ? 'none' : c.earth}" stroke="${dashed ? c.earth : c.ink}" stroke-width="${(2.2 / s).toFixed(2)}" stroke-linejoin="round"${dashed ? ` stroke-dasharray="${(3 / s).toFixed(1)} ${(4 / s).toFixed(1)}" stroke-linecap="round"` : ''}/>
    ${dashed ? '' : `<path d="M-5.5 0 Q-6.5 -5 -2.5 -8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".75"/>`}
    ${face ? `<circle cx="-3.6" cy="4" r="1.6" fill="${c.ink}"/><circle cx="3.6" cy="4" r="1.6" fill="${c.ink}"/><path d="M-3.2 8.2 Q0 11.4 3.2 8.2" fill="none" stroke="${c.ink}" stroke-width="1.4" stroke-linecap="round"/>` : ''}
  </g>`;
  /** A cloud made of overlapping circles on a flat base, drawn so that only the outer edge is outlined. */
  const cloud = (x, y, s, fill) => {
    const puffs = [[-26, 4, 15], [-10, -8, 19], [12, -5, 16], [28, 5, 13]];
    const shape = (extra) => puffs.map(([px, py, pr]) => `<circle cx="${px}" cy="${py}" r="${pr + extra}"/>`).join('') + `<rect x="${-34 - extra}" y="${2 - extra}" width="${68 + 2 * extra}" height="${16 + 2 * extra}" rx="${8 + extra}"/>`;
    return `<g transform="translate(${x} ${y}) scale(${s})"><g fill="${c.ink}">${shape(2.5 / s)}</g><g fill="#fff">${shape(0)}</g>${fill ? `<g fill="${fill}" opacity=".42">${shape(0)}</g>` : ''}</g>`;
  };
  const waves = (y, amp, opacity) => `<path d="M-70 ${y} q10 ${-amp} 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V70 H-70 Z" fill="${c.earth}" opacity="${opacity}"/>`;

  // what each round picture shows (drawn around its own centre and clipped to the circle)
  const scene = {
    sea: `<rect x="-70" y="-70" width="140" height="140" fill="url(#${sky})"/>${waves(8, 5, .55)}${drop(0, 2, 1.55, { face: true })}${waves(24, 6, 1)}
      <path d="M-44 40 q8 -5 16 0 M14 46 q8 -5 16 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>`,
    up: `<rect x="-70" y="-70" width="140" height="140" fill="url(#${sky})"/>${waves(44, 5, 1)}
      ${drop(-4, 26, 1.05, { opacity: .95 })}${drop(6, -6, .8, { opacity: .6 })}${drop(-2, -32, .6, { dashed: true })}
      ${[[-30, 14], [30, 2]].map(([x, y]) => f.arrow(x, y + 16, x, y - 18, { color: c.accent, width: 3.5, head: 11 })).join('')}`,
    cloud: `<rect x="-70" y="-70" width="140" height="140" fill="url(#${sky})"/>${cloud(0, 0, 1.25)}
      <circle cx="-9" cy="2" r="2.2" fill="${c.ink}"/><circle cx="9" cy="2" r="2.2" fill="${c.ink}"/><path d="M-5 9 Q0 14 5 9" fill="none" stroke="${c.ink}" stroke-width="2" stroke-linecap="round"/>`,
    rain: `<rect x="-70" y="-70" width="140" height="140" fill="url(#${sky})"/>${cloud(0, -22, 1.2, c.night)}
      ${[[-26, 14, .62], [-4, 24, .7], [20, 14, .62], [-16, 42, .62], [10, 44, .62]].map(([x, y, s]) => drop(x, y, s)).join('')}`,
    river: `<rect x="-70" y="-70" width="140" height="140" fill="url(#${sky})"/>
      <path d="M-70 6 Q-30 -30 10 -6 Q40 -26 70 -10 V70 H-70 Z" fill="${c.land}"/>
      <path d="M-70 6 Q-30 -30 10 -6 Q40 -26 70 -10" fill="none" ${ink}/>
      <path d="M-6 -12 C-34 4 30 14 2 32 C-16 44 -2 54 -14 70 L26 70 C30 52 16 46 30 34 C56 12 -8 2 4 -9 Z" fill="${c.earth}" ${ink}/>
      <path d="M0 12 q8 5 6 12 M10 50 q6 6 2 12" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>`,
  };

  const pictures = keys.map((key) => `<g transform="translate(${at[key][0]} ${at[key][1]})"><circle r="${r}" fill="${c.paper}"/><g clip-path="url(#${clips[key]})">${scene[key]}</g><circle r="${r}" fill="none" stroke="${c.ink}" stroke-width="3"/></g>`).join('');

  // the arrows from each picture to the next: each runs along the line between two centres and stops short of both circles
  const arrows = keys.map((key, i) => {
    const [x1, y1] = at[key], [x2, y2] = at[keys[(i + 1) % keys.length]], d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d, off = r + 12;
    return f.arrow(x1 + ux * off, y1 + uy * off, x2 - ux * off, y2 - uy * off, { color: c.accent, width: 7, head: 19 });
  }).join('');

  // the Sun in the middle
  const sy = topY + 124, sr = 36;
  const rays = Array.from({ length: 12 }, (_, i) => { const [x1, y1] = f.polar(cx, sy, sr + 9, i * 30 + 15), [x2, y2] = f.polar(cx, sy, sr + 21, i * 30 + 15); return f.line(x1, y1, x2, y2, { color: c.sun, width: 6 }); }).join('');
  const sun = `<circle cx="${cx}" cy="${sy}" r="${sr + 58}" fill="url(#${glow})"/>${rays}
    <circle cx="${cx}" cy="${sy}" r="${sr}" fill="${c.sun}" stroke="${c.accent}" stroke-width="2.5"/>
    <circle cx="${cx - 12.5}" cy="${sy - 5}" r="4.2" fill="${c.ink}"/><circle cx="${cx + 12.5}" cy="${sy - 5}" r="4.2" fill="${c.ink}"/>
    <circle cx="${cx - 11.1}" cy="${sy - 6.6}" r="1.4" fill="#fff"/><circle cx="${cx + 13.9}" cy="${sy - 6.6}" r="1.4" fill="#fff"/>
    <path d="M${cx - 12} ${sy + 8} Q${cx} ${sy + 21} ${cx + 12} ${sy + 8}" fill="none" stroke="${c.ink}" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="${cx - 22}" cy="${sy + 8}" rx="6" ry="4" fill="${c.warm}" opacity=".35"/><ellipse cx="${cx + 22}" cy="${sy + 8}" rx="6" ry="4" fill="${c.warm}" opacity=".35"/>`;

  // the words: above the pictures of the upper row, under those of the lower row; the Sun's beside the Sun
  const labels = ['up', 'cloud', 'rain'].map((k) => f.text(at[k][0], topY - r - 12, k, { ...name, valign: 'bottom' })).join('')
    + ['sea', 'river'].map((k) => f.text(at[k][0], lowY + r + 10, k, { ...name, valign: 'top' })).join('')
    + f.text(cx, sy + sr + 26, 'sun', { size: 19, weight: 600, anchor: 'middle', valign: 'top', width: 136, fill: c.muted });
  const bottom = lowY + r + 10 + Math.max(...['sea', 'river'].map((k) => f.measure(k, name).height));

  return f.svg(W, Math.ceil(bottom + 12), defs + arrows + sun + pictures + labels);
}
