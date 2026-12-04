// A rain shadow in cross-section. Wind from the sea (left) pushes moist air up a mountain range; it cools, cloud forms
// at 1,000 m and rain falls on the windward side. Beyond the 2,000 m summit the air, now dry, sinks and warms.
// The example follows the textbook rates: 10 °C per km in clear air (up and down), 6 °C per km inside the cloud.
//   20 °C at the coast → 10 °C at the cloud base (1,000 m) → 4 °C on the summit (2,000 m) → 24 °C at the foot of the lee side.
// Scale: 1,000 m = 85 px upwards from the ground line; the horizontal scale is free.
export default function draw(f) {
  const c = f.c, W = 720;
  const G = 330, KM = 85, PX = 390, PW = 150, COAST = 112;       // ground line, pixels per km, the summit's x, half width of the range, the shore
  const m = (x) => G - 2 * KM * Math.exp(-(((x - PX) / PW) ** 2)) * Math.min(1, Math.max(0, (x - COAST) / 70));   // the profile of the range
  const yOf = (metres) => G - metres / 1000 * KM;
  const sky = f.id('sky'), ground = f.id('ground'), frame = f.id('frame'), glow = f.id('glow');
  const path = (fn, x0, x1, step = 6) => { let d = ''; for (let x = x0; x <= x1; x += step) d += `${d ? ' L' : 'M'}${x} ${fn(x).toFixed(1)}`; return d; };

  const defs = `<defs>
    <clipPath id="${frame}"><rect x="0" y="0" width="${W}" height="${G + 30}" rx="12"/></clipPath>
    <linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c.earth};stop-opacity:.34"/><stop offset="1" style="stop-color:${c.earth};stop-opacity:.1"/></linearGradient>
    <linearGradient id="${ground}" gradientUnits="userSpaceOnUse" x1="${COAST}" y1="0" x2="${W}" y2="0">
      <stop offset="0" style="stop-color:${c.land}"/><stop offset=".38" style="stop-color:${c.land}"/><stop offset=".54" style="stop-color:${c.day}"/><stop offset="1" style="stop-color:${c.day}"/>
    </linearGradient>
    <radialGradient id="${glow}"><stop offset="0" style="stop-color:${c.sun};stop-opacity:.55"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:0"/></radialGradient>
  </defs>`;

  // sky, the Sun over the dry side, the two height lines and the scale on the right
  const ax = W - 14;
  const air = `<rect x="0" y="0" width="${W}" height="${G}" fill="url(#${sky})"/>
    <circle cx="646" cy="50" r="50" fill="url(#${glow})"/><circle cx="646" cy="50" r="21" fill="${c.sun}" stroke="${c.accent}" stroke-width="2"/>`
    + f.line(COAST + 12, yOf(1000), ax, yOf(1000), { color: c.ink, width: 1.2, dash: '2 6', opacity: .45 })
    + f.line(PX, yOf(2000), ax, yOf(2000), { color: c.ink, width: 1.2, dash: '2 6', opacity: .45 })
    + f.line(ax, yOf(2000) - 8, ax, G, { color: c.ink, width: 1.5, opacity: .6 })
    + [0, 1000, 2000].map((h) => f.line(ax - 5, yOf(h), ax + 5, yOf(h), { color: c.ink, width: 1.5, opacity: .7 })).join('');

  // the rain under the cloud base
  let rain = '';
  for (let x = 172, i = 0; x <= 276; x += 10.5, i++) for (let y = yOf(1000) + 8 + (i % 2) * 9; y < m(x) - 9; y += 19) rain += f.line(x, y, x - 3.5, y + 11, { color: c.cool, width: 2.5, opacity: .85 });

  // the sea, the land (green on the windward side, sun-bleached on the lee side) and the range
  const land = `<rect x="0" y="${G}" width="${COAST}" height="30" fill="${c.earth}"/>
    <path d="M10 ${G + 12} q8 -5 16 0 t16 0 M58 ${G + 19} q8 -5 16 0 t16 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".5"/>
    <rect x="${COAST}" y="${G}" width="${W - COAST}" height="30" fill="url(#${ground})"/>
    <rect x="${COAST}" y="${G}" width="${W - COAST}" height="30" fill="#000" opacity=".16"/>
    <path d="${path(m, COAST, W)} L${W} ${G} L${COAST} ${G} Z" fill="url(#${ground})"/>
    <path d="${path(m, COAST, W)}" fill="none" stroke="${c.ink}" stroke-width="1.5" opacity=".4"/>`;
  const tree = (x, s) => { const y = m(x) + 1; return `<rect x="${x - 1.8 * s}" y="${(y - 6 * s).toFixed(1)}" width="${3.6 * s}" height="${7 * s}" fill="${c.ink}" opacity=".55"/><circle cx="${x}" cy="${(y - 13 * s).toFixed(1)}" r="${9 * s}" fill="${c.good}"/>`; };
  const trees = [[176, .85], [200, 1], [226, .9]].map((t) => tree(...t)).join('');
  const shrubs = [520, 566, 640, 684].map((x) => `<path d="M${x - 6} ${(m(x) + 1).toFixed(1)} q2 -9 6 -1 q3 -11 6 0" fill="none" stroke="${c.accent}" stroke-width="2.2" stroke-linecap="round"/>`).join('');

  // the cloud: a flat base at 1,000 m, then it climbs the windward slope and towers over the summit
  const base = yOf(1000);
  const puffs = [[190, base - 22, 22], [220, base - 26, 26], [252, base - 28, 28], [284, m(284) - 44, 30], [314, m(314) - 44, 31], [344, m(344) - 44, 31], [374, m(374) - 42, 29], [400, m(400) - 38, 24], [420, m(420) - 30, 17],
    [238, base - 62, 27], [272, base - 88, 31], [308, base - 116, 34], [346, base - 138, 34], [380, base - 140, 28]];
  const shape = (extra) => puffs.map(([x, y, r]) => `<circle cx="${x}" cy="${y.toFixed(1)}" r="${r + extra}"/>`).join('') + `<rect x="${176 - extra}" y="${base - 30}" width="${92 + 2 * extra}" height="${30 + extra}" rx="6"/>`;
  const cloud = `<g fill="${c.muted}" opacity=".5">${shape(1.2)}</g><g fill="#fff">${shape(0)}</g><g fill="${c.night}" opacity=".26">${shape(0)}</g>`;

  // the air: the wind from the sea, the climb (cooling), the descent (warming)
  const along = (x0, x1, lift, color) => {
    const fn = (x) => m(x) - lift, a = Math.atan2(-(fn(x1) - fn(x1 - 6)), 6) * 180 / Math.PI;
    return `<path d="${path(fn, x0, x1 - 6)}" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>` + f.head(x1 + 4, fn(x1 + 4), a, { color, size: 15 });
  };
  const flow = f.arrow(14, 292, 100, 292, { color: c.cool, width: 4.5, head: 15 })
    + `<path d="M116 300 C142 292 154 256 154 206" fill="none" stroke="${c.cool}" stroke-width="4.5" stroke-linecap="round"/>` + f.head(154, 192, 90, { color: c.cool, size: 15 })
    + along(474, 594, 30, c.warm);

  // temperatures along the way
  const number = { size: 19, weight: 700, halo: true };
  const temp = (x, y, t, anchor, color) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${color}" stroke="${c.paper}" stroke-width="2"/>`
    + f.text(x + (anchor === 'end' ? -11 : 11), y, 'temp', { ...number, anchor, params: { t: f.num(t) } });
  const temps = temp(COAST - 2, G - 13, 20, 'end', c.accent) + f.text(226, base - 22, 'temp', { ...number, anchor: 'middle', params: { t: f.num(10) } })
    + temp(PX + 36, yOf(2000) - 10, 4, 'start', c.cool) + temp(612, G - 15, 24, 'start', c.warm);

  // the words; what the air does is written on the two flanks of the range
  const word = { size: 19, weight: 700, halo: true }, small = { size: 17, weight: 600, fill: c.muted, halo: true };
  const colW = 250, wetX = 236, dryX = 566, baseY = G + 30 + 14;
  const h1 = Math.max(f.measure('wet', { ...word, size: 20, width: colW }).height, f.measure('dry', { ...word, size: 20, width: colW }).height);
  const h2 = Math.max(f.measure('wetRain', { size: 17, width: colW, params: { mm: f.num(2000) } }).height, f.measure('dryRain', { size: 17, width: colW, params: { mm: f.num(300) } }).height);
  const labels = [
    f.text(12, 278, 'wind', { ...word, valign: 'bottom', width: 128 }),
    f.text(PX - 80, 296, 'rising', { ...word, anchor: 'middle', valign: 'middle', width: 132 }),
    f.text(PX + 84, 296, 'sinking', { ...word, anchor: 'middle', valign: 'middle', width: 132 }),
    f.text(ax - 9, yOf(1000) - 11, 'height', { ...small, anchor: 'end', params: { h: f.num(1000) } }),
    f.text(ax - 9, yOf(2000) - 11, 'height', { ...small, anchor: 'end', params: { h: f.num(2000) } }),
    f.text(wetX, baseY, 'wet', { ...word, size: 20, anchor: 'middle', valign: 'top', width: colW, halo: false }),
    f.text(dryX, baseY, 'dry', { ...word, size: 20, anchor: 'middle', valign: 'top', width: colW, halo: false }),
    f.text(wetX, baseY + h1 + 6, 'wetRain', { size: 17, weight: 500, fill: c.muted, anchor: 'middle', valign: 'top', width: colW, params: { mm: f.num(2000) } }),
    f.text(dryX, baseY + h1 + 6, 'dryRain', { size: 17, weight: 500, fill: c.muted, anchor: 'middle', valign: 'top', width: colW, params: { mm: f.num(300) } }),
  ].join('');

  return f.svg(W, Math.ceil(baseY + h1 + 6 + h2 + 10), defs + `<g clip-path="url(#${frame})">${air}${rain}${land}${trees}${shrubs}${cloud}${flow}</g>` + temps + labels);
}
