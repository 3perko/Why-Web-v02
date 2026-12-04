// What falls from a cloud, and why: four columns of air on a common ground line, each with its freezing level (0 °C, dashed).
//   1  a warm cloud that lies wholly below the freezing level: droplets merge and fall as rain
//   2  a cold cloud: snow forms, falls through the freezing level and melts into rain
//   3  freezing all the way down (the freezing level is at or below the ground): the snow arrives as snow
//   4  a thundercloud: its updraft holds lumps of ice aloft while supercooled water freezes onto them, until they are too heavy
//      and fall out beside the updraft; a cut hailstone shows the layers of cloudy and clear ice
// Air colder than 0 °C is tinted darker. Heights are schematic.
export default function draw(f) {
  const c = f.c, W = 720, G = 318, STRIP = 22;
  const cols = [[0, 160], [160, 320], [320, 480], [480, 720]].map(([a, b]) => ({ x0: a + 3, x1: b - 3, xc: (a + b) / 2 }));
  const zero = [46, 208, null, 172];                             // height of the freezing level in each column (null: below the ground)
  const sky = f.id('sky');
  const clip = cols.map((_, i) => f.id('col' + i));

  const defs = `<defs>
    <linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c.earth};stop-opacity:.34"/><stop offset="1" style="stop-color:${c.earth};stop-opacity:.1"/></linearGradient>
    ${cols.map((k, i) => `<clipPath id="${clip[i]}"><rect x="${k.x0}" y="0" width="${k.x1 - k.x0}" height="${G + STRIP}" rx="10"/></clipPath>`).join('')}
  </defs>`;

  const drop = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -8 C3 -4 5 -1 5 2.5 A5 5 0 0 1 -5 2.5 C-5 -1 -3 -4 0 -8 Z" fill="${c.cool}"/>`;
  const flake = (x, y, r = 6.5) => [0, 60, 120].map((a) => { const [x1, y1] = f.polar(x, y, r, a), [x2, y2] = f.polar(x, y, r, a + 180); return f.line(x1, y1, x2, y2, { color: c.ink, width: 1.9, opacity: .85 }); }).join('') + `<circle cx="${x}" cy="${y}" r="1.6" fill="${c.ink}" opacity=".85"/>`;
  const stone = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${c.ink}" stroke-width="1.5"/>`;
  const cloud = (x, y, s, dark) => {
    const puffs = [[-28, 5, 15], [-10, -8, 20], [14, -4, 17], [31, 6, 13]];
    const shape = (e) => puffs.map(([px, py, pr]) => `<circle cx="${px}" cy="${py}" r="${pr + e}"/>`).join('') + `<rect x="${-38 - e}" y="${4 - e}" width="${76 + 2 * e}" height="${17 + 2 * e}" rx="${8.5 + e}"/>`;
    return `<g transform="translate(${x} ${y}) scale(${s})"><g fill="${c.muted}" opacity=".5">${shape(1.2 / s)}</g><g fill="#fff">${shape(0)}</g><g fill="${c.night}" opacity="${dark}">${shape(0)}</g></g>`;
  };

  // one column: sky, the tint of the freezing air, the ground, the freezing level
  const column = (i, inside, ground) => {
    const k = cols[i], z = zero[i], cold = z == null ? G : z;
    return `<g clip-path="url(#${clip[i]})"><rect x="${k.x0}" y="0" width="${k.x1 - k.x0}" height="${G}" fill="url(#${sky})"/>
      <rect x="${k.x0}" y="0" width="${k.x1 - k.x0}" height="${cold}" fill="${c.cool}" opacity=".14"/>
      ${inside}
      <rect x="${k.x0}" y="${G}" width="${k.x1 - k.x0}" height="${STRIP}" fill="${ground}"/><rect x="${k.x0}" y="${G}" width="${k.x1 - k.x0}" height="${STRIP}" fill="#000" opacity="${ground === '#fff' ? .05 : .16}"/>
      ${z == null ? '' : f.line(k.x0 + 6, z, k.x1 - 6, z, { color: c.cool, width: 2, dash: '7 6' })}</g>`
      + (z == null ? '' : f.text(k.x0 + 9, z - 5, 'zero', { size: 16, weight: 700, fill: c.cool, valign: 'bottom', halo: true }));
  };
  /** Positions of falling things in a column: a loose grid between two heights. */
  const fall = (xc, y0, y1, make, skip) => { let out = ''; for (let y = y0, r = 0; y <= y1; y += 26, r++) for (const dx of r % 2 ? [-24, 14] : [-8, 30, -38]) if (!skip || !skip(dx, y)) out += make(xc + dx, y + (Math.abs(dx) % 3) * 3, r); return out; };

  const x1 = cols[0].xc, x2 = cols[1].xc, x3 = cols[2].xc;
  const rainCol = column(0, fall(x1, 134, G - 14, (x, y) => drop(x, y)) + cloud(x1, 92, 1.3, .12), c.land);
  const meltCol = column(1, fall(x2, 128, zero[1] - 12, (x, y) => flake(x, y), (dx, y) => dx < -20 && y > zero[1] - 40) + fall(x2, zero[1] + 22, G - 14, (x, y) => drop(x, y)) + cloud(x2, 84, 1.3, .3), c.land);
  const snowCol = column(2, fall(x3, 128, G - 14, (x, y) => flake(x, y)) + cloud(x3, 84, 1.3, .3)
    + `<path d="M${cols[2].x0} ${G + 1} q26 -9 52 -2 t52 -1 t56 2 V${G + 1} Z" fill="#fff"/>`, '#fff');

  // the thundercloud: a tower with an anvil, the updraft, the path of a hailstone (up in the updraft, across its top, down beside it)
  const k4 = cols[3], tx = k4.x0 + 104, baseY = 214;
  const tower = [[tx - 46, baseY - 22, 24], [tx - 6, baseY - 26, 28], [tx + 38, baseY - 22, 26], [tx - 50, baseY - 62, 28], [tx - 10, baseY - 66, 34], [tx + 40, baseY - 62, 30],
    [tx - 42, baseY - 104, 28], [tx + 2, baseY - 108, 34], [tx + 44, baseY - 102, 28], [tx - 30, baseY - 140, 28], [tx + 28, baseY - 138, 30]];
  const storm = (e) => tower.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + e}"/>`).join('')
    + `<rect x="${tx - 66 - e}" y="${baseY - 26 - e}" width="${132 + 2 * e}" height="${26 + 2 * e}" rx="${7 + e}"/>`
    + `<rect x="${tx - 58 - e}" y="${50 - e}" width="${116 + 2 * e}" height="${60 + 2 * e}" rx="8"/>`
    + `<rect x="${tx - 98 - e}" y="${26 - e}" width="${200 + 2 * e}" height="${36 + 2 * e}" rx="${18 + e}"/>`;
  const way = `M${tx + 18} ${baseY - 20} C${tx + 18} ${baseY - 86} ${tx + 20} ${baseY - 150} ${tx + 44} ${baseY - 150} C${tx + 66} ${baseY - 150} ${tx + 68} ${baseY - 96} ${tx + 68} ${baseY - 44} L${tx + 68} ${G - 34}`;
  const hailCol = column(3, `<g fill="${c.muted}" opacity=".5">${storm(1.2)}</g><g fill="#fff">${storm(0)}</g><g fill="${c.night}" opacity=".42">${storm(0)}</g>
      ${f.arrow(tx - 6, G - 34, tx - 6, 84, { color: c.warm, width: 6, head: 17 })}
      <path d="${way}" fill="none" stroke="${c.ink}" stroke-width="1.8" stroke-dasharray="3 5" stroke-linecap="round" opacity=".75"/>
      ${f.head(tx + 68, G - 24, -90, { color: c.ink, size: 10, opacity: .75 })}
      ${stone(tx + 18, baseY - 22, 2.5)}${stone(tx + 19, baseY - 84, 3.5)}${stone(tx + 28, baseY - 138, 4.5)}${stone(tx + 58, baseY - 140, 5.5)}${stone(tx + 68, baseY - 80, 6.5)}${stone(tx + 68, baseY + 14, 7)}
      ${stone(tx + 40, G - 5, 6)}${stone(tx + 88, G - 4, 5)}${stone(tx + 66, G - 6, 7)}`, c.land)
    + f.text(tx - 20, baseY - 106, 'updraft', { size: 16, weight: 700, anchor: 'end', halo: true, width: 76 });

  // the words under the columns; beside those of the hail, a hailstone cut in half
  const title = { size: 19, weight: 700, valign: 'top' }, note = { size: 16, weight: 500, fill: c.muted, valign: 'top' };
  const top = G + STRIP + 12;
  let bottom = 0;
  const words = (x, anchor, width, key) => {
    const h = f.measure(key + 'Title', { ...title, width }).height;
    bottom = Math.max(bottom, top + h + 5 + f.measure(key + 'Note', { ...note, width }).height);
    return f.text(x, top, key + 'Title', { ...title, anchor, width }) + f.text(x, top + h + 5, key + 'Note', { ...note, anchor, width });
  };
  const hx = k4.x0 + 38, hy = top + 38, hr = 34;
  const rings = [[27, 1.5, -1, c.earth], [21.5, 2.5, .5, '#fff'], [14, 1, 1.5, c.earth], [7.5, 1.5, 1, '#fff']];        // radius, offset of the centre, fill: cloudy and clear ice in turn
  const cut = `<circle cx="${hx}" cy="${hy}" r="${hr}" fill="#fff"/>`
    + rings.map(([r, dx, dy, fill]) => `<circle cx="${hx + dx}" cy="${hy + dy}" r="${r}" fill="${fill === '#fff' ? '#fff' : c.paper}"/>${fill === '#fff' ? '' : `<circle cx="${hx + dx}" cy="${hy + dy}" r="${r}" fill="${fill}" opacity=".42"/>`}<circle cx="${hx + dx}" cy="${hy + dy}" r="${r}" fill="none" stroke="${c.ink}" stroke-width="1" opacity=".35"/>`).join('')
    + `<circle cx="${hx}" cy="${hy}" r="${hr}" fill="none" stroke="${c.ink}" stroke-width="2"/>`;
  const labels = words(x1, 'middle', 146, 'rain') + words(x2, 'middle', 146, 'melt') + words(x3, 'middle', 146, 'snow')
    + words(hx + hr + 14, 'start', k4.x1 - (hx + hr + 14) - 2, 'hail') + cut;

  return f.svg(W, Math.ceil(Math.max(bottom, hy + hr) + 12), defs + rainCol + meltCol + snowCol + hailCol + labels);
}
