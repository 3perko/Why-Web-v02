// From condensation nucleus to raindrop. Top: the five sizes on a logarithmic axis of diameter. Middle: a picture of each
// (not to scale) with its fall speed in still air near the ground; the two raindrops have their true cross-sections, computed
// from the equilibrium shapes of Beard & Chuang (1987): r(θ) = a (1 + Σ cₙ cos nθ), θ measured from the lowest point,
// a = radius of the sphere of equal volume. Bottom: the four water drops drawn at one scale.
// Fall speeds: Stokes' law for the cloud droplet, Gunn & Kinzer (1949) for the drops; the nucleus settles about 10 cm in a day.
export default function draw(f) {
  const c = f.c, W = 600;
  // coefficients cₙ × 10⁴ for n = 0…10 (Beard & Chuang 1987, table 4)
  const SHAPE = {
    2: [-131, -120, -376, -96, -4, 15, 5, 0, -2, 0, 1],
    5: [-644, -416, -1629, -246, 176, 131, 2, -44, -18, 9, 14],
  };
  const outline = (d, cx, cy, a) => {
    const cn = SHAPE[d], pts = [];
    for (let i = 0; i <= 360; i += 3) {
      const th = i * Math.PI / 180;
      let r = 1; for (let n = 0; n < cn.length; n++) r += cn[n] * 1e-4 * Math.cos(n * th);
      pts.push(`${(cx + a * r * Math.sin(th)).toFixed(1)} ${(cy + a * r * Math.cos(th)).toFixed(1)}`);
    }
    return `M${pts.join(' L')} Z`;
  };
  const water = f.id('water');
  const defs = `<defs><radialGradient id="${water}" cx=".36" cy=".3" r=".8"><stop offset="0" style="stop-color:${c.cool};stop-opacity:1"/><stop offset="1" style="stop-color:${c.earth};stop-opacity:.9"/></radialGradient></defs>`;
  const drop = (kind, cx, cy, a) => (kind === 'ball'
    ? `<circle cx="${cx}" cy="${cy}" r="${a}" fill="url(#${water})" stroke="${c.cool}" stroke-width="1.2"/>`
    : `<path d="${outline(kind, cx, cy, a)}" fill="url(#${water})" stroke="${c.cool}" stroke-width="1.2" stroke-linejoin="round"/>`);

  // diameter in µm, picture, speed in m/s
  const items = [
    { key: 'nucleus', d: .1, size: ['um', .1, 1], speed: ['perDay', 10, 0], v: 0 },
    { key: 'droplet', d: 20, size: ['um', 20, 0], speed: ['cms', 1.2, 1], v: .012, kind: 'ball', a: 9 },
    { key: 'drizzle', d: 200, size: ['mm', .2, 1], speed: ['ms', .7, 1], v: .72, kind: 'ball', a: 17 },
    { key: 'rain', d: 2000, size: ['mm', 2, 0], speed: ['ms', 6.5, 1], v: 6.5, kind: 2, a: 29 },
    { key: 'large', d: 5000, size: ['mm', 5, 0], speed: ['ms', 9.1, 1], v: 9.1, kind: 5, a: 43 },
  ];
  const tick = { size: 14, weight: 500, fill: c.muted }, axisName = { size: 14.5, weight: 600, fill: c.muted }, title = { size: 14.5, weight: 700 }, value = { size: 14, weight: 500, fill: c.muted };

  // ---- the logarithmic axis ----
  const ax0 = 34, ax1 = 572, L0 = Math.log10(.03), L1 = Math.log10(12000);
  const AX = (um) => ax0 + (Math.log10(um) - L0) / (L1 - L0) * (ax1 - ax0);
  const hTitle = f.measure('axis', { ...axisName, width: W - 28 }).height, ay = 14 + hTitle + 40;
  let axis = f.text(14, 8, 'axis', { ...axisName, valign: 'top', width: W - 28 }) + f.line(ax0, ay, ax1, ay, { color: c.muted, width: 1.5 });
  for (let e = -1; e <= 4; e++) {
    const um = 10 ** e;
    axis += f.line(AX(um), ay - 7, AX(um), ay, { color: c.muted, width: 1.3 })
      + f.text(AX(um), ay - 19, um < 100 ? 'um' : 'mm', { ...tick, anchor: 'middle', params: { v: um < 100 ? f.num(um, um < 1 ? 1 : 0) : f.num(um / 1000, um < 1000 ? 1 : 0) } });
    if (e < 4) for (let k = 2; k <= 9; k++) axis += f.line(AX(um * k), ay - 3.5, AX(um * k), ay, { color: c.muted, width: 1, opacity: .7 });
  }

  // ---- five columns: picture, name, size, fall speed ----
  const col = (i) => 62 + i * 119, cw = 112, py = ay + 96, textTop = py + 100, VMAX = 9.1, FALL = 44;
  // a name wraps only between words: when one word is wider than its column (German compounds), all five names shrink together
  const widest = Math.max(...items.map((it) => f.measure(it.key, { ...title, width: cw }).width));
  const name = { ...title, size: Math.max(12, Math.min(title.size, title.size * cw / widest)) };
  let rows = '', textEnd = 0;
  items.forEach((it, i) => {
    const x = col(i);
    rows += f.line(AX(it.d), ay + 6, x, py - 54, { color: c.ink, width: 1.2, opacity: .55 })
      + `<circle cx="${AX(it.d).toFixed(1)}" cy="${ay}" r="5.5" fill="${c.accent}" stroke="${c.paper}" stroke-width="2"/>`;
    if (it.kind) rows += drop(it.kind, x, py, it.a);
    else rows += `<path d="M${x - 4} ${py - 2} L${x - 1} ${py - 5} L${x + 4} ${py - 3} L${x + 5} ${py + 2} L${x + 1} ${py + 5} L${x - 3} ${py + 3} Z" fill="${c.muted}" stroke="${c.ink}" stroke-width="1"/>`;
    const len = it.v / VMAX * FALL;                                                    // an arrow as long as the drop is fast
    if (len >= 3) rows += f.arrow(x, py + 50, x, py + 50 + Math.max(len, 9), { color: c.accent, width: 2.4, head: Math.min(10, 5 + len / 4) });
    else rows += `<circle cx="${x}" cy="${py + 52}" r="2.2" fill="${c.accent}"/>`;
    let y = textTop;
    const block = (key, opts, params) => { rows += f.text(x, y, key, { ...opts, anchor: 'middle', valign: 'top', width: cw, params }); y += f.measure(key, { ...opts, width: cw, params }).height + 5; };
    block(it.key, name);
    block(it.size[0], value, { v: f.num(it.size[1], it.size[2]) });
    block(it.speed[0], { ...value, weight: 700, fill: c.accent }, { v: f.num(it.speed[1], it.speed[2]) });
    textEnd = Math.max(textEnd, y);
  });

  // ---- the four water drops at one scale ----
  const MM = 18, sy = textEnd + 22;                                                    // pixels per millimetre
  const hOne = f.measure('oneScale', { ...title, width: 190 }).height, by = sy + 72;
  let strip = f.line(14, sy - 4, W - 14, sy - 4, { color: c.line, width: 1 })
    + f.text(14, sy + 10, 'oneScale', { ...title, valign: 'top', width: 190 })
    + f.line(24, sy + 26 + hOne, 24 + MM, sy + 26 + hOne, { color: c.ink, width: 2 }) + f.line(24, sy + 21 + hOne, 24, sy + 31 + hOne, { color: c.ink, width: 2 }) + f.line(24 + MM, sy + 21 + hOne, 24 + MM, sy + 31 + hOne, { color: c.ink, width: 2 })
    + f.text(24 + MM + 10, sy + 26 + hOne, 'mm', { ...value, fill: c.ink, params: { v: f.num(1) } });
  const scaled = [[250, 'ball', .01, 'um', 20, 0], [326, 'ball', .1, 'mm', .2, 1], [414, 2, 1, 'mm', 2, 0], [522, 5, 2.5, 'mm', 5, 0]];
  for (const [x, kind, rmm, unit, v, digits] of scaled) {
    if (rmm < .05) strip += `<circle cx="${x}" cy="${by}" r=".7" fill="${c.cool}"/><circle cx="${x}" cy="${by}" r="9" fill="none" stroke="${c.muted}" stroke-width="1" stroke-dasharray="2 3"/>`;
    else strip += drop(kind, x, by, rmm * MM);
    strip += f.text(x, by + 52, unit, { ...value, anchor: 'middle', params: { v: f.num(v, digits) } });
  }

  return f.svg(W, Math.ceil(by + 66), defs + axis + rows + strip);
}
