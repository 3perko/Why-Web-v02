// Why latitude and declination fix the length of the day: the worked example of the text, 50° N at the June solstice.
// Upper part: the Earth seen from the side, sunlight from the left. Every angle is true: the axis leans 23.44° towards
// the Sun, the terminator is the vertical through the centre, circles of latitude are seen edge-on as chords.
// Lower part: the same circle of latitude seen from above the pole, cut by the terminator at the distance
// a = R·sin φ·tan δ from its centre, while its radius is r = R·cos φ: hence cos ω₀ = −a / r = −tan φ · tan δ.
export default function draw(f) {
  const c = f.c, W = 600, rad = Math.PI / 180;
  const TILT = 23.44, LAT = 50, DEC = TILT, CIRCLE = 90 - TILT;
  const k = Math.tan(LAT * rad) * Math.tan(DEC * rad);          // a / r = 0.517
  const half = Math.acos(-k) / rad;                             // ω₀ = 121.1°
  const dayArc = 2 * half, hm = (deg) => { const m = Math.round(deg / 15 * 60); return { h: Math.floor(m / 60), m: String(m % 60).padStart(2, '0') }; };
  const P = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const litL = f.id('lit'), shade = f.id('shade'), dayHalf = f.id('day'), nightHalf = f.id('night'), top = f.id('top');

  /* ---------------------------------------------------------------- the side view */
  const cx = 252, cy = 208, R = 126;
  const on = (a, r = R) => f.polar(cx, cy, r, a);
  const nightEnd = (lat) => on(TILT + lat), dayEnd = (lat) => on(180 + TILT - lat);      // the ends of a circle of latitude away from the Sun and towards it
  const cross = (lat) => { const [ax, ay] = dayEnd(lat), [bx, by] = nightEnd(lat), t = (cx - ax) / (bx - ax); return [cx, ay + (by - ay) * t]; };   // where the terminator cuts it
  const mid = (lat) => { const [ax, ay] = dayEnd(lat), [bx, by] = nightEnd(lat); return [(ax + bx) / 2, (ay + by) / 2]; };                       // its centre, on the axis

  const defs = `<defs>
    <radialGradient id="${litL}" gradientUnits="userSpaceOnUse" cx="${cx - R * .8}" cy="${cy}" r="${R * 1.5}"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="${shade}" cx=".5" cy=".5" r=".5"><stop offset=".78" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></radialGradient>
    <clipPath id="${dayHalf}"><rect x="${cx - R - 2}" y="${cy - R - 2}" width="${R + 2}" height="${2 * R + 4}"/></clipPath>
    <clipPath id="${nightHalf}"><rect x="${cx}" y="${cy - R - 2}" width="${R + 2}" height="${2 * R + 4}"/></clipPath>
  </defs>`;

  const rows = [-2, -1, 0, 1, 2].map((i) => cy + i * 50);
  const rays = rows.map((y) => f.arrow(12, y, 96, y, { color: c.sun, width: 3, head: 11 })).join('')
    + f.text(12, rows[0] - 18, 'sunlight', { size: 14.5, weight: 600, fill: c.muted, valign: 'bottom', width: 110 });

  const globe = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${c.earth}" clip-path="url(#${dayHalf})"/>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#${litL})" clip-path="url(#${dayHalf})"/>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="${c.night}" clip-path="url(#${nightHalf})"/>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#${shade})"/>`;

  // axis, terminator, equator, polar circle
  const [nx, ny] = on(90 + TILT, R + 30), [sx, sy] = on(270 + TILT, R + 30), [npx, npy] = on(90 + TILT), [spx, spy] = on(270 + TILT);
  const white = (a, b, width, dash = '', opacity = .85) => `<path d="M${P(a)} L${P(b)}" stroke="#fff" stroke-width="${width}" opacity="${opacity}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  const frame = f.line(nx, ny, npx, npy, { color: c.ink, width: 2 }) + f.line(spx, spy, sx, sy, { color: c.ink, width: 2 })
    + white([npx, npy], [spx, spy], 1.5, '', .5)
    + f.line(cx, cy - R - 30, cx, cy + R + 22, { color: c.ink, width: 1.5, dash: '5 5' })
    + white(dayEnd(0), nightEnd(0), 2)
    + white(dayEnd(CIRCLE), nightEnd(CIRCLE), 1.8, '2 5')
    + white(dayEnd(-CIRCLE), nightEnd(-CIRCLE), 1.8, '2 5', .55);

  // the circle of latitude: day part, night part, and the stretch a from its centre to the terminator
  const X = cross(LAT), C = mid(LAT), off = [4.4 * Math.sin(TILT * rad), 4.4 * Math.cos(TILT * rad)];   // a small step towards the equator
  const shift = (p, n = 1) => [p[0] + off[0] * n, p[1] + off[1] * n];
  const circle = `<path d="M${P(dayEnd(LAT))} L${P(X)}" stroke="${c.sun}" stroke-width="5" stroke-linecap="round"/>
    <path d="M${P(X)} L${P(nightEnd(LAT))}" stroke="${c.cool}" stroke-width="5" stroke-linecap="round"/>
    <path d="M${P(shift(C, 1.9))} L${P(shift(X, 1.9))}" stroke="${c.warm}" stroke-width="3.5"/>
    <circle cx="${C[0].toFixed(1)}" cy="${C[1].toFixed(1)}" r="3" fill="#fff"/>`;

  // the angles: tilt of the axis, declination δ, latitude φ
  const [tx, ty] = on(90 + TILT / 2, R + 44), [dx, dy] = on(180 + DEC / 2, 76), [px, py] = on(TILT + LAT / 2, 62);
  const subsolar = on(180);
  const anglesUp = `<path d="${f.arc(cx, cy, R + 22, 90, 90 + TILT)}" fill="none" stroke="${c.ink}" stroke-width="1.5"/>`
    + f.text(tx, ty, 'degrees', { anchor: 'middle', size: 14, weight: 600, params: { v: f.num(TILT, 2) } })
    + white([cx, cy], subsolar, 1.5, '', .8) + white([cx, cy], nightEnd(LAT), 1.5, '', .8)
    + `<path d="${f.sector(cx, cy, 58, 180, 180 + DEC)}" fill="#fff" opacity=".22"/><path d="${f.arc(cx, cy, 58, 180, 180 + DEC)}" fill="none" stroke="#fff" stroke-width="1.8"/>
       <path d="${f.sector(cx, cy, 44, TILT, TILT + LAT)}" fill="#fff" opacity=".2"/><path d="${f.arc(cx, cy, 44, TILT, TILT + LAT)}" fill="none" stroke="#fff" stroke-width="1.8"/>`
    + f.text(dx, dy, 'delta', { anchor: 'middle', size: 17, weight: 700, fill: '#fff', italic: true })
    + f.text(px, py, 'phi', { anchor: 'middle', size: 17, weight: 700, fill: '#fff', italic: true })
    + `<circle cx="${cx}" cy="${cy}" r="3" fill="#fff"/>`;

  // labels of the side view, in a column on the right
  const lxr = cx + R + 34, wr = W - lxr - 8, name = { size: 14.5, weight: 600 };
  const lead = (from, to) => f.line(from[0], from[1], to[0], to[1], { color: c.ink, width: 1.2, opacity: .75 });
  const eq = nightEnd(0), pc = nightEnd(CIRCLE), lc = [(X[0] + nightEnd(LAT)[0]) / 2, (X[1] + nightEnd(LAT)[1]) / 2];
  // the three labels of the column keep clear of each other however many lines a language needs
  const hPolar = f.measure('polarCircle', { ...name, width: wr, params: { v: f.num(CIRCLE, 2) } }).height;
  const hLat = f.measure('latitude', { ...name, weight: 700, width: wr, params: { v: f.num(LAT) } }).height;
  const hEq = f.measure('equator', { ...name, width: wr }).height;
  const tPolar = cy - R - 36, tLat = Math.max(cy - R + 40, tPolar + hPolar + 14), tEq = Math.max(eq[1] + 4, tLat + hLat + 14);
  const sideLabels = [
    lead([pc[0] + 3, pc[1] - 3], [lxr - 8, tPolar + 10]), f.text(lxr, tPolar, 'polarCircle', { ...name, valign: 'top', width: wr, params: { v: f.num(CIRCLE, 2) } }),
    lead([lc[0], lc[1] - 3], [lxr - 8, tLat + 9]), f.text(lxr, tLat, 'latitude', { ...name, weight: 700, valign: 'top', width: wr, params: { v: f.num(LAT) } }),
    lead([eq[0] + 3, eq[1]], [lxr - 8, tEq + 9]), f.text(lxr, tEq, 'equator', { ...name, valign: 'top', width: wr }),
    f.text(nx - 10, ny + 4, 'axis', { ...name, anchor: 'end', width: 110 }),
    f.text(cx - 10, cy + R + 16, 'terminator', { ...name, anchor: 'end', width: 220 }),
    f.text(lxr, Math.max(cy + 34, tEq + hEq + 26), 'declination', { ...name, valign: 'top', width: wr, params: { v: f.num(DEC, 2) } }),
    f.text(cx - R * .5, cy + R * .52, 'day', { anchor: 'middle', size: 15, weight: 700, fill: c.night }),
    f.text(cx + R * .5, cy + R * .36, 'night', { anchor: 'middle', size: 15, weight: 700, fill: c.day }),
  ].join('');

  /* ---------------------------------------------------------------- the circle of latitude from above the pole */
  const y0 = cy + R + 62;                                        // top of the lower part
  const hTitle = f.measure('fromAbove', { size: 15, weight: 700, width: W - 24, params: { v: f.num(LAT) } }).height;
  const ox = 138, r = 88, oy = y0 + 16 + hTitle + 46 + r, a = r * k;
  const up = f.polar(ox, oy, r, 180 - half), down = f.polar(ox, oy, r, 180 + half), noon = [ox - r, oy];
  const lower = `<line x1="12" y1="${y0}" x2="${W - 12}" y2="${y0}" stroke="${c.line}" stroke-width="1"/>`
    + f.text(12, y0 + 16, 'fromAbove', { size: 15, weight: 700, valign: 'top', width: W - 24, params: { v: f.num(LAT) } })
    + `<defs><clipPath id="${top}"><circle cx="${ox}" cy="${oy}" r="${r}"/></clipPath></defs>
       <g clip-path="url(#${top})"><rect x="${ox - r}" y="${oy - r}" width="${r + a}" height="${2 * r}" fill="${c.sun}" opacity=".16"/><rect x="${ox + a}" y="${oy - r}" width="${r - a}" height="${2 * r}" fill="${c.night}" opacity=".85"/></g>`
    + [-1, 1].map((i) => f.arrow(12, oy + i * 50, 12 + 30, oy + i * 50, { color: c.sun, width: 3, head: 11 })).join('')
    + f.line(ox + a, oy - r - 16, ox + a, oy + r + 16, { color: c.ink, width: 1.5, dash: '5 5' })
    + f.line(ox, oy, noon[0], noon[1], { color: c.ink, width: 1.2, dash: '2 4', opacity: .8 })
    + f.line(ox, oy, up[0], up[1], { color: c.ink, width: 1.5 }) + f.line(ox, oy, down[0], down[1], { color: c.ink, width: 1.5 })
    + `<path d="${f.arc(ox, oy, 30, 180, 180 + half)}" fill="none" stroke="${c.ink}" stroke-width="1.5"/>`
    + f.line(ox, oy, ox + a, oy, { color: c.warm, width: 3.5 })
    + `<path d="${f.arc(ox, oy, r, 180 - half, 180 + half)}" fill="none" stroke="${c.sun}" stroke-width="5" stroke-linecap="round"/>
       <path d="${f.arc(ox, oy, r, 180 + half, 540 - half)}" fill="none" stroke="${c.cool}" stroke-width="5" stroke-linecap="round"/>`
    + f.arcArrow(ox, oy, r + 15, 196, 232, { color: c.muted, width: 1.8, head: 8 })
    + `<circle cx="${ox}" cy="${oy}" r="3.5" fill="${c.ink}"/>`
    + [up, down, noon].map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="${c.paper}" stroke="${c.ink}" stroke-width="2"/>`).join('');
  const [wx, wy] = f.polar(ox, oy, 46, 180 + half / 2 + 8);
  const small = { size: 14, weight: 600 };
  const lowerLabels = [
    f.text(wx, wy, 'omega', { anchor: 'middle', size: 16, weight: 700, italic: true }),
    f.text(noon[0] + 11, oy - 13, 'noon', { ...small, width: 90 }),
    f.text(ox + a - 9, oy - r - 9, 'sunrise', { ...small, anchor: 'end', valign: 'bottom', width: 170 }),
    f.text(ox + a - 9, oy + r + 9, 'sunset', { ...small, anchor: 'end', valign: 'top', width: 170 }),
  ].join('');

  // the reckoning, in a column on the right
  const kx = 304, kw = W - kx - 10;
  let y = y0 + 16 + hTitle + 24;
  const row = (colour, titleKey, params, textKey, textParams) => {
    const h1 = f.measure(titleKey, { size: 15, weight: 700, width: kw, params }).height;
    const out = (colour ? f.line(kx - 34, y + 9, kx - 12, y + 9, { color: colour, width: 4 }) : '')
      + f.text(kx, y, titleKey, { size: 15, weight: 700, valign: 'top', width: kw, params })
      + (textKey ? f.text(kx, y + h1 + 4, textKey, { size: 14.5, weight: 500, fill: c.muted, valign: 'top', width: kw, params: textParams }) : '');
    y += h1 + (textKey ? f.measure(textKey, { size: 14.5, width: kw, params: textParams }).height + 4 : 0) + 14;
    return out;
  };
  const reckoning = [
    row(c.warm, 'offset'),
    row(c.ink, 'radius'),
    row('', 'formula', { v: f.num(k, 3) }, 'half', { deg: f.num(half, 1) }),
    row(c.sun, 'dayArc', { deg: f.num(dayArc, 1) }, 'dayTime', hm(dayArc)),
    row(c.cool, 'nightArc', { deg: f.num(360 - dayArc, 1) }, 'nightTime', hm(360 - dayArc)),
  ].join('');

  return f.svg(W, Math.ceil(Math.max(oy + r + 34, y)), defs + rays + globe + frame + circle + anglesUp + sideLabels + lower + lowerLabels + reckoning);
}
