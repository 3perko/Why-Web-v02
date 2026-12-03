// A stick in the ground and its shadow in the morning, at midday and in the afternoon.
// Computed for latitude 45° N at an equinox (declination 0°) and drawn in an orthographic view from the north, looking
// south and 30° down: east is on the left, west on the right, the far side of the ground is the south.
// World axes: w = towards the west, u = up, n = towards the north (towards the viewer). Lengths in drawing units.
export default function draw(f) {
  const c = f.c, W = 720, rad = Math.PI / 180;
  const cx = 360, gy = 318;                        // the foot of the stick
  const G = 244, PITCH = 30, LAT = 45, STICK = 100;
  const sp = Math.sin(PITCH * rad), cp = Math.cos(PITCH * rad), sl = Math.sin(LAT * rad), cl = Math.cos(LAT * rad);
  const proj = (w, u, n) => [cx + w, gy - u * cp + n * sp];
  /** Direction to the Sun at the hour angle ω (degrees, 0 = midday, negative = morning). */
  const sun = (w) => [Math.sin(w * rad), Math.cos(w * rad) * cl, -Math.cos(w * rad) * sl];
  /** Tip of the stick's shadow on the ground. */
  const tip = (w) => { const [sw, su, sn] = sun(w); return proj(-STICK * sw / su, 0, -STICK * sn / su); };
  const P = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const glow = f.id('glow'), ground = f.id('ground');

  const defs = `<defs>
    <radialGradient id="${glow}"><stop offset="0" style="stop-color:${c.sun};stop-opacity:.55"/><stop offset=".45" style="stop-color:${c.sun};stop-opacity:.22"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:0"/></radialGradient>
    <radialGradient id="${ground}" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>`;

  // the ground: a round slab of lawn
  const ry = G * sp, slab = 16;
  const lawn = `<path d="M${cx - G} ${gy} v${slab} a${G} ${ry} 0 0 0 ${2 * G} 0 v${-slab} Z" fill="${c.land}"/>
    <path d="M${cx - G} ${gy} v${slab} a${G} ${ry} 0 0 0 ${2 * G} 0 v${-slab} Z" fill="#000" opacity=".22"/>
    <ellipse cx="${cx}" cy="${gy}" rx="${G}" ry="${ry.toFixed(1)}" fill="${c.land}"/>
    <ellipse cx="${cx}" cy="${gy}" rx="${G}" ry="${ry.toFixed(1)}" fill="url(#${ground})"/>`;

  // the Sun's path across the sky, from the east point of the horizon to the west point
  const D = G, hours = [-45, 0, 45];
  const sky = (w) => { const [sw, su, sn] = sun(w); return proj(D * sw, D * su, D * sn); };
  let d = '';
  for (let w = -90; w <= 90; w += 3) d += (d ? ' L' : 'M') + P(sky(w));
  const [ax, ay] = sky(74), [bx, by] = sky(70);
  const path = `<path d="${d}" fill="none" stroke="${c.sun}" stroke-width="2.5" stroke-dasharray="2 8" stroke-linecap="round"/>`
    + f.head(ax, ay, Math.atan2(-(ay - by), ax - bx) / rad, { color: c.sun, size: 13 });

  // the three shadows, the rays that make them, the hourly marks of the shadow's tip
  const foot = [cx, gy], top = proj(0, STICK, 0);
  const shadows = hours.map((w) => `<path d="M${P(foot)} L${P(tip(w))}" stroke="${c.night}" stroke-width="9" stroke-linecap="round" opacity="${w ? .5 : .72}"/>`).join('');
  const rays = hours.map((w) => { const s = sky(w), t = tip(w); return f.line(s[0], s[1], t[0], t[1], { color: c.accent, width: 1.5, dash: '5 6', opacity: .9 }); }).join('');
  const marks = [-52.5, -45, -30, -15, 0, 15, 30, 45, 52.5].map((w, i, all) => {
    const [x, y] = tip(w);
    return i === 0 || i === all.length - 1 ? '' : `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="4.5" ry="3.2" fill="${c.paper}" stroke="${c.ink}" stroke-width="1.5"/>`;
  }).join('');
  const [m0x, m0y] = tip(-52.5), [m1x, m1y] = tip(52.5);
  const track = f.line(m0x, m0y, m1x, m1y, { color: c.ink, width: 1.2, dash: '2 5', opacity: .55 });
  const stick = `<ellipse cx="${cx}" cy="${gy}" rx="9" ry="4.5" fill="#000" opacity=".25"/>
    <path d="M${P(foot)} L${P(top)}" stroke="${c.ink}" stroke-width="10" stroke-linecap="round"/>
    <path d="M${P(foot)} L${P(top)}" stroke="${c.accent}" stroke-width="6" stroke-linecap="round"/>`;

  // the three Suns
  const suns = hours.map((w) => { const [x, y] = sky(w); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="46" fill="url(#${glow})"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="19" fill="${c.sun}" stroke="${c.accent}" stroke-width="2"/>`; }).join('');

  const [s0x, s0y] = sky(-45), [s1x, s1y] = sky(0), [s2x, s2y] = sky(45);
  const name = { size: 20, weight: 700 }, note = { size: 17, weight: 500, fill: c.muted };
  const base = gy + ry + slab, col = 190;
  let bottom = 0;                                  // the lowest text decides the height of the figure
  const column = (x, tipAt, nameKey, noteKey) => {
    const [tx, ty] = tipAt, h1 = f.measure(nameKey, { size: 18, weight: 700, width: col }).height, h2 = f.measure(noteKey, { ...note, width: col }).height;
    bottom = Math.max(bottom, base + 24 + h1 + 6 + h2);
    return f.line(tx, ty + 7, x + (tx - x) * .35, base + 16, { color: c.muted, width: 1.3 })
      + f.text(x, base + 24, nameKey, { ...name, size: 18, anchor: 'middle', valign: 'top', width: col })
      + f.text(x, base + 24 + h1 + 6, noteKey, { ...note, anchor: 'middle', valign: 'top', width: col });
  };
  const labels = [
    f.text(s0x - 34, s0y, 'morning', { ...name, anchor: 'end', width: 150 }),
    f.text(s1x, s1y - 32, 'midday', { ...name, anchor: 'middle', valign: 'bottom', width: 260 }),
    f.text(s2x + 34, s2y, 'afternoon', { ...name, anchor: 'start', width: 150 }),
    f.text(cx - G - 12, gy - 4, 'east', { size: 18, weight: 600, anchor: 'end', width: 100 }),
    f.text(cx + G + 12, gy - 4, 'west', { size: 18, weight: 600, width: 100 }),
    column(cx - 200, tip(45), 'shadowAfternoon', 'shadowAfternoonNote'),
    column(cx, tip(0), 'shadowMidday', 'shadowMiddayNote'),
    column(cx + 200, tip(-45), 'shadowMorning', 'shadowMorningNote'),
  ].join('');

  return f.svg(W, Math.ceil(bottom + 12), defs + lawn + path + track + shadows + rays + marks + stick + suns + labels);
}
