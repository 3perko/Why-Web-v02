// The water cycle as the textbook diagram: a block of landscape seen from the front and a little from above, cut open
// along its front edge. Left: the sea. Middle: a plain with trees and a river. Right: mountains with a rain cloud.
// Below the front edge the ground is shown in section: dry soil above the water table, groundwater below it, the sea bed.
// Orange arrows: water moving as invisible vapour. Blue arrows: liquid water. Heights are greatly exaggerated.
export default function draw(f) {
  const c = f.c, W = 720, H = 478;
  const horizon = 250, coastFar = 300, coastNear = 230, seaEdge = 340;      // far edge of the block, the shoreline, the front edge at sea level
  const edge = (x) => seaEdge - 60 * Math.pow(Math.max(0, x - coastNear) / (W - coastNear), .9);   // the front edge of the land
  const table = (x) => seaEdge - 17 * Math.max(0, x - coastNear) / (W - coastNear);                  // the water table in the section
  const sky = f.id('sky'), slope = f.id('slope'), frame = f.id('frame'), deep = f.id('deep'), glow = f.id('glow');
  const curve = (fn, x0, x1, step = 14) => { let d = ''; for (let x = x0; step > 0 ? x <= x1 : x >= x1; x += step) d += ` L${x} ${fn(x).toFixed(1)}`; return d; };

  const defs = `<defs>
    <clipPath id="${frame}"><rect x="0" y="0" width="${W}" height="${H}" rx="12"/></clipPath>
    <linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c.earth};stop-opacity:.34"/><stop offset="1" style="stop-color:${c.earth};stop-opacity:.1"/></linearGradient>
    <linearGradient id="${slope}" gradientUnits="userSpaceOnUse" x1="0" y1="${horizon}" x2="0" y2="204"><stop offset="0" style="stop-color:${c.land};stop-opacity:.95"/><stop offset="1" style="stop-color:${c.land};stop-opacity:0"/></linearGradient>
    <linearGradient id="${deep}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient>
    <radialGradient id="${glow}"><stop offset="0" style="stop-color:${c.sun};stop-opacity:.55"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:0"/></radialGradient>
  </defs>`;

  // sky and Sun
  const air = `<rect x="0" y="0" width="${W}" height="${horizon + 2}" fill="url(#${sky})"/>
    <circle cx="58" cy="54" r="56" fill="url(#${glow})"/><circle cx="58" cy="54" r="24" fill="${c.sun}" stroke="${c.accent}" stroke-width="2"/>`;

  // mountains: a pale range behind, two peaks in front with wooded lower slopes and snow on top
  const front = `M452 ${horizon} L545 126 L600 198 L652 148 L${W} 216 L${W} ${horizon} Z`;
  const mountains = `<path d="M420 ${horizon} L498 172 L556 214 L622 138 L690 204 L${W} 190 L${W} ${horizon} Z" fill="${c.muted}" opacity=".3"/>
    <path d="${front}" fill="${c.paper}"/><path d="${front}" fill="${c.muted}" opacity=".62"/>
    <path d="M545 126 L600 198 L588 ${horizon} L546 ${horizon} L557 206 L539 176 Z M652 148 L${W} 216 L${W} ${horizon} L660 ${horizon} L668 212 L648 184 Z" fill="#000" opacity=".1"/>
    <path d="${front}" fill="url(#${slope})"/>
    <path d="M545 126 L567 155 L557 162 L548 153 L538 164 L530 157 L523 155 Z M652 148 L672 166 L662 171 L654 164 L645 172 L637 163 Z" fill="#fff"/>`;

  // the top of the block: the sea, a strip of beach, the plain
  const sea = `<path d="M0 ${horizon} L${coastFar} ${horizon} L${coastNear} ${seaEdge} L0 ${seaEdge} Z" fill="${c.earth}"/>
    ${[[40, 276, 30], [150, 268, 26], [96, 300, 34], [200, 292, 24], [30, 322, 30], [150, 324, 32]].map(([x, y, w]) => `<path d="M${x} ${y} q${w / 4} -4 ${w / 2} 0 t${w / 2} 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".45"/>`).join('')}`;
  const plain = `<path d="M${coastFar} ${horizon} L${W} ${horizon}${curve(edge, W, coastNear, -14)} L${coastNear} ${seaEdge} Z" fill="${c.land}"/>
    <path d="M${coastFar} ${horizon} L${coastFar + 13} ${horizon} L${coastNear + 17} ${edge(coastNear + 17).toFixed(1)} L${coastNear} ${seaEdge} Z" fill="${c.day}"/>`;

  // the river: a stream down the mountain, then a widening band across the plain to the sea
  const river = `<path d="M598 200 Q586 226 570 ${horizon + 2}" fill="none" stroke="${c.earth}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M572 ${horizon} C548 262 528 280 492 286 C440 295 396 296 352 306 C312 315 280 314 252 318 L242 333 C282 330 318 331 356 320 C402 308 446 306 496 297 C536 290 560 268 580 ${horizon} Z" fill="${c.earth}"/>
    <path d="M540 274 q-14 12 -34 15 M452 298 q-30 3 -52 6 M338 316 q-26 6 -50 6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".5"/>`;

  // trees on the plain
  const tree = (x, y, s) => `<rect x="${x - 2 * s}" y="${y - 2}" width="${4 * s}" height="${11 * s}" rx="1.5" fill="${c.ink}" opacity=".55"/><circle cx="${x}" cy="${y - 9 * s}" r="${11 * s}" fill="${c.good}"/><circle cx="${x - 3.5 * s}" cy="${y - 12.5 * s}" r="${4.5 * s}" fill="#fff" opacity=".2"/>`;
  const trees = [[318, 268, .85], [346, 266, .9], [372, 270, .85], [332, 282, 1.05], [362, 286, 1.1]].map((t) => tree(...t)).join('');

  // the section along the front edge: soil, groundwater below the water table, the water of the sea above the sea bed
  const section = `<path d="M0 ${seaEdge} L${coastNear} ${seaEdge} Q204 388 168 400 Q80 428 0 436 Z" fill="${c.earth}"/>
    <path d="M0 ${seaEdge} L${coastNear} ${seaEdge} Q204 388 168 400 Q80 428 0 436 Z" fill="${c.cool}" opacity=".3"/>
    <path d="M${coastNear} ${seaEdge}${curve(edge, coastNear, W)} L${W} ${H} L0 ${H} L0 436 Q80 428 168 400 Q204 388 ${coastNear} ${seaEdge} Z" fill="${c.paper}"/>
    <path d="M${coastNear} ${seaEdge}${curve(edge, coastNear, W)} L${W} ${H} L0 ${H} L0 436 Q80 428 168 400 Q204 388 ${coastNear} ${seaEdge} Z" fill="${c.accent}" opacity=".3"/>
    <path d="M${coastNear} ${seaEdge}${curve(table, coastNear, W)} L${W} ${H} L0 ${H} L0 436 Q80 428 168 400 Q204 388 ${coastNear} ${seaEdge} Z" fill="${c.earth}" opacity=".5"/>
    <rect x="0" y="${seaEdge}" width="${W}" height="${H - seaEdge}" fill="url(#${deep})"/>
    <path d="M${coastNear} ${seaEdge}${curve(table, coastNear, W)}" fill="none" stroke="${c.cool}" stroke-width="2" stroke-dasharray="7 6" stroke-linecap="round"/>
    <path d="M${coastNear} ${seaEdge}${curve(edge, coastNear, W)}" fill="none" stroke="${c.ink}" stroke-width="1.5" opacity=".45"/>
    <path d="M0 ${seaEdge} L${coastNear} ${seaEdge}" fill="none" stroke="#fff" stroke-width="2" opacity=".55"/>`;

  // clouds: a white one where vapour condenses, a grey one that rains on the mountains
  const cloud = (x, y, s, grey) => {
    const puffs = [[-28, 5, 15], [-10, -8, 20], [14, -4, 17], [31, 6, 13]];
    const shape = puffs.map(([px, py, pr]) => `<circle cx="${px}" cy="${py}" r="${pr}"/>`).join('') + '<rect x="-38" y="4" width="76" height="17" rx="8.5"/>';
    const rim = puffs.map(([px, py, pr]) => `<circle cx="${px}" cy="${py}" r="${pr + 1.2 / s}"/>`).join('') + `<rect x="${-38 - 1.2 / s}" y="${4 - 1.2 / s}" width="${76 + 2.4 / s}" height="${17 + 2.4 / s}" rx="9"/>`;
    return `<g transform="translate(${x} ${y}) scale(${s})"><g fill="${c.muted}" opacity=".45">${rim}</g><g fill="#fff">${shape}</g>${grey ? `<g fill="${c.night}" opacity=".5">${shape}</g>` : `<g fill="${c.earth}" opacity=".08">${shape}</g>`}</g>`;
  };
  const rain = Array.from({ length: 30 }, (_, i) => {
    const col = i % 10, row = Math.floor(i / 10), x = 506 + col * 15 + row * 5, y = 104 + row * 30 + (col % 3) * 7;
    return f.line(x, y, x - 4, y + 13, { color: c.cool, width: 2.5, opacity: .85 });
  }).join('');
  const clouds = cloud(232, 94, 1.35) + rain + cloud(574, 66, 2.05, true)
    + f.arrow(312, 88, 428, 74, { color: c.muted, width: 2.5, head: 10, dash: '2 7' });

  // the arrows of the vapour (orange, wavy) and of the liquid water (blue)
  const wavy = (x, y0, y1, color, width = 4.5) => {
    const n = Math.round((y0 - y1) / 26), step = (y1 - y0) / n;
    let d = `M${x} ${y0}`;
    for (let i = 0; i < n; i++) d += ` q${i % 2 ? -8 : 8} ${(step / 2).toFixed(1)} 0 ${step.toFixed(1)}`;
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>` + f.head(x, y1 - 12, 90, { color, size: 14 });
  };
  const vapour = [70, 122, 174].map((x, i) => wavy(x, 308 - (i % 2) * 8, 204, c.accent)).join('')
    + [330, 360].map((x, i) => wavy(x, 242, 196 - i * 4, c.accent, 3.5)).join('');
  const liquid = f.arrow(486, 272, 418, 284, { color: c.cool, width: 3.5, head: 12 })
    + [566, 606, 646].map((x) => f.arrow(x, edge(x) + 5, x, table(x) + 9, { color: c.cool, width: 3.5, head: 11 })).join('')
    + f.arrow(566, 424, 206, 410, { color: c.cool, width: 4, head: 13, dash: '10 8' });

  // the words
  const word = { size: 19, weight: 700, halo: true, anchor: 'middle' };
  const labels = [
    f.text(122, 192, 'evaporation', { ...word, valign: 'bottom', width: 190 }),
    f.text(232, 58, 'condensation', { ...word, valign: 'bottom', width: 200 }),
    f.text(345, 184, 'transpiration', { ...word, valign: 'bottom', width: 200 }),
    f.text(488, 140, 'precipitation', { ...word, anchor: 'end', width: 170 }),
    f.text(452, 268, 'runoff', { ...word, valign: 'bottom', width: 150 }),
    f.text(606, 352, 'infiltration', { ...word, valign: 'top', width: 200 }),
    f.text(400, 404, 'groundwater', { ...word, valign: 'bottom', width: 300 }),
  ].join('');

  return f.svg(W, H, defs + `<g clip-path="url(#${frame})">${air}${mountains}${sea}${plain}${river}${trees}${section}${clouds}${vapour}${liquid}</g>` + labels);
}
