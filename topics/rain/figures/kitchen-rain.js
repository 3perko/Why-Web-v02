// The home experiment of the Parent guide, "rain in the kitchen": a pot of warm water (the sea), a cold lid held above it
// by a grown-up in an oven glove (the cold sky), vapour rising, drops gathering under the lid and falling back (the rain).
// Side view. The lid is tilted, so the drops run to its lower, left edge and fall from there.
export default function draw(f) {
  const c = f.c, W = 720;
  const px = 352, rimY = 340, potW = 108, potH = 86;            // the pot: centre, height of its rim, half width, depth
  const lx = 366, ly = 190, lidW = 134, tilt = -9;               // the lid: centre of its rim, half width, tilt in degrees (right side up)
  const water = f.id('water'), steam = f.id('steam'), metal = f.id('metal');
  const ink = `stroke="${c.ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
  const rad = Math.PI / 180;
  /** A point of the lid, given in the lid's own upright coordinates (x to the right, y down, origin in the centre of the rim). */
  const onLid = (x, y) => [lx + x * Math.cos(tilt * rad) - y * Math.sin(tilt * rad), ly + x * Math.sin(tilt * rad) + y * Math.cos(tilt * rad)];

  const defs = `<defs>
    <linearGradient id="${water}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:${c.earth}"/><stop offset="1" style="stop-color:${c.cool}"/></linearGradient>
    <linearGradient id="${steam}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" style="stop-color:${c.earth};stop-opacity:.75"/><stop offset="1" style="stop-color:${c.earth};stop-opacity:.25"/></linearGradient>
    <linearGradient id="${metal}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient>
  </defs>`;

  // the table and a soft shadow under the pot
  const tableY = rimY + potH + 6;
  const table = f.line(96, tableY, W - 96, tableY, { color: c.line, width: 6 })
    + `<ellipse cx="${px}" cy="${tableY - 3}" rx="${potW + 14}" ry="6" fill="#000" opacity=".12"/>`;

  // the pot, seen a little from above so that the water shows
  const body = `M${px - potW} ${rimY} L${px - potW + 8} ${rimY + potH - 18} Q${px - potW + 10} ${rimY + potH} ${px - potW + 30} ${rimY + potH} L${px + potW - 30} ${rimY + potH} Q${px + potW - 10} ${rimY + potH} ${px + potW - 8} ${rimY + potH - 18} L${px + potW} ${rimY} Z`;
  const handle = (s) => `<path d="M${px + s * (potW - 2)} ${rimY + 26} h${s * 30} a9 9 0 0 ${s > 0 ? 1 : 0} 0 18 h${-s * 28}" fill="none" stroke="${c.ink}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${px + s * (potW - 2)} ${rimY + 26} h${s * 30} a9 9 0 0 ${s > 0 ? 1 : 0} 0 18 h${-s * 28}" fill="none" stroke="${c.muted}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  const pot = `${handle(-1)}${handle(1)}
    <path d="${body}" fill="${c.warm}" ${ink}/>
    <path d="${body}" fill="url(#${metal})"/>
    <ellipse cx="${px}" cy="${rimY}" rx="${potW}" ry="20" fill="${c.warm}" ${ink}/>
    <ellipse cx="${px}" cy="${rimY}" rx="${potW}" ry="20" fill="#000" opacity=".22"/>
    <ellipse cx="${px}" cy="${rimY + 3}" rx="${potW - 9}" ry="15" fill="url(#${water})" stroke="${c.ink}" stroke-width="1.5"/>
    <path d="M${px - 62} ${rimY + 1} q14 -6 28 0 t28 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".65"/>
    <path d="M${px + 8} ${rimY + 9} q11 -5 22 0 t22 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".5"/>`;

  // the vapour: three wavy wisps that rise from the water to the lid (drawn solid and faded as a whole, so that line and head blend)
  const wisp = (x, y0, y1) => {
    const n = 4, step = (y1 - y0) / n;
    let d = `M${x} ${y0}`;
    for (let i = 0; i < n; i++) d += ` q${i % 2 ? -13 : 13} ${(step / 2).toFixed(1)} 0 ${step.toFixed(1)}`;
    return `<path d="${d}" fill="none" stroke="${c.earth}" stroke-width="7" stroke-linecap="round"/>` + f.head(x, y1 - 13, 90, { color: c.earth, size: 17 });
  };
  const vapour = `<g opacity=".5">${[[-22, 238], [30, 230], [78, 222]].map(([dx, top]) => wisp(px + dx, rimY - 16, top)).join('')}</g>`;

  // the lid, tilted; under it the drops that have gathered, and the ones that fall from its lower edge
  const dome = `M${-lidW} 0 Q${-lidW + 6} -40 0 -46 Q${lidW - 6} -40 ${lidW} 0 Z`;
  const lid = `<g transform="translate(${lx} ${ly}) rotate(${tilt})">
    <path d="${dome}" fill="${c.line}" ${ink}/>
    <path d="${dome}" fill="url(#${metal})"/>
    <path d="M${-lidW + 34} -22 Q-60 -37 -8 -39" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    <rect x="${-lidW - 3}" y="-2" width="${2 * lidW + 6}" height="11" rx="5.5" fill="${c.line}" ${ink}/>
    <rect x="${-lidW - 3}" y="-2" width="${2 * lidW + 6}" height="11" rx="5.5" fill="#000" opacity=".1"/>
    <rect x="-9" y="-60" width="18" height="16" fill="${c.muted}" ${ink}/>
    <rect x="-44" y="-75" width="88" height="19" rx="9.5" fill="${c.ink}" ${ink}/>
  </g>`;
  const drop = (x, y, s, opacity = 1) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})" d="M0 -11 C4 -5 7 -1 7 3.5 A7 7 0 0 1 -7 3.5 C-7 -1 -4 -5 0 -11 Z" fill="${c.earth}" stroke="${c.ink}" stroke-width="${(1.6 / s).toFixed(2)}" stroke-linejoin="round"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
  const hanging = [-118, -92, -60, -24, 14, 52, 92].map((x, i) => { const [dx, dy] = onLid(x, 15 + (i % 2) * 2); return drop(dx, dy, [1.05, .8, .95, .7, .85, .62, .7][i]); }).join('');
  const [ex, ey] = onLid(-112, 16);                             // the low edge, where the drops let go
  const falling = [[ex - 2, ey + 44, 1.15], [ex + 12, ey + 84, 1.05], [ex + 2, rimY - 26, 1.2]].map(([x, y, s]) => drop(x, y, s)).join('')
    + [[ex - 2, ey + 22], [ex + 12, ey + 62], [ex + 2, rimY - 50]].map(([x, y]) => f.line(x, y, x, y + 7, { color: c.earth, width: 2.5, opacity: .6 })).join('');

  // the grown-up's hand in an oven glove, gripping the handle of the lid from above
  const [kx, ky] = onLid(0, -66);
  const glove = `<g transform="translate(${kx.toFixed(1)} ${ky.toFixed(1)}) rotate(${tilt + 32})">
    <path d="M-31 -76 L31 -76 L33 -16 Q34 20 0 22 Q-34 20 -33 -16 Z" fill="${c.sun}" ${ink}/>
    <path d="M-31 -34 Q-56 -36 -55 -8 Q-54 14 -38 12 Q-28 10 -27 -6 Z" fill="${c.sun}" ${ink}/>
    <path d="M-20 -2 Q0 6 20 -2" fill="none" stroke="${c.accent}" stroke-width="2.5" stroke-linecap="round"/>
    <rect x="-36" y="-100" width="72" height="28" rx="8" fill="${c.accent}" ${ink}/>
    ${[-18, 0, 18].map((x) => f.line(x, -92, x, -80, { color: c.ink, width: 2, opacity: .45 })).join('')}
  </g>`;

  // the words
  const name = { size: 21, weight: 600 };
  const [l0x, l0y] = onLid(-lidW + 26, -24), [d0x, d0y] = [ex + 22, ey + 72];
  const leftW = 196, rightX = px + potW + 62, rightW = W - rightX - 12;
  const labels = [
    f.line(l0x - 4, l0y - 4, 214, 136, { color: c.ink, width: 2 }),
    f.text(208, 132, 'lid', { ...name, anchor: 'end', valign: 'bottom', width: leftW }),
    f.line(d0x - 34, d0y, 214, d0y - 6, { color: c.ink, width: 2 }),
    f.text(206, d0y - 6, 'drops', { ...name, anchor: 'end', width: leftW - 6 }),
    f.line(px + 96, 262, rightX - 8, 252, { color: c.ink, width: 2 }),
    f.text(rightX, 250, 'vapour', { ...name, width: rightW }),
    f.line(px + potW - 30, rimY + 3, rightX - 8, rimY + 12, { color: c.ink, width: 2 }),
    f.text(rightX, rimY + 12, 'water', { ...name, width: rightW }),
    f.text(kx + 104, ky - 44, 'adult', { ...name, width: W - (kx + 104) - 12 }),
  ].join('');

  return f.svg(W, tableY + 22, defs + table + vapour + pot + falling + lid + hanging + glove + labels);
}
