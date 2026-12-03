// The sidereal and the solar day: the Earth at two points of its orbit one day apart, seen from above the North Pole.
// The orbit and the spin both run anticlockwise. At the first position a meridian faces the Sun and, far beyond it, a star.
// One full turn later it points the same way in space (the lines to the star are parallel), but the Sun's direction has
// changed by the angle the Earth has travelled: it must turn that much more. The real angle is 0.986° (360° / 365.24);
// it is drawn as STEP degrees.
export default function draw(f) {
  const c = f.c, W = 600, H = 578, rad = Math.PI / 180;
  const sx = 376, sy = 462, R = 318, STEP = 26, RE = 30;       // Sun, radius of the orbit, drawn daily angle, Earth
  const [x1, y1] = f.polar(sx, sy, R, 90), [x2, y2] = f.polar(sx, sy, R, 90 + STEP);
  const toSun2 = 270 + STEP;                                    // direction from the second Earth to the Sun
  const starY = 548;
  const glow = f.id('glow'), shade = f.id('shade');

  const lit = (id, angle) => {                                  // the day side faces the direction `angle`
    const dx = Math.cos(angle * rad) / 2, dy = -Math.sin(angle * rad) / 2;
    return `<linearGradient id="${id}" x1="${(.5 + dx).toFixed(3)}" y1="${(.5 + dy).toFixed(3)}" x2="${(.5 - dx).toFixed(3)}" y2="${(.5 - dy).toFixed(3)}">
      <stop offset="0" style="stop-color:${c.earth}"/><stop offset=".46" style="stop-color:${c.earth}"/><stop offset=".54" style="stop-color:${c.night}"/><stop offset="1" style="stop-color:${c.night}"/></linearGradient>`;
  };
  const e1 = f.id('e1'), e2 = f.id('e2');
  const defs = `<defs>
    <radialGradient id="${glow}"><stop offset="0" style="stop-color:${c.sun};stop-opacity:.6"/><stop offset=".4" style="stop-color:${c.sun};stop-opacity:.2"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:0"/></radialGradient>
    <radialGradient id="${shade}" cx=".5" cy=".5" r=".5"><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>
    ${lit(e1, 270)}${lit(e2, toSun2)}
  </defs>`;

  // the orbit and the direction of travel
  const orbit = `<path d="${f.arc(sx, sy, R, 64, 90 + STEP + 9.5)}" fill="none" stroke="${c.muted}" stroke-width="1.5" stroke-dasharray="2 6" stroke-linecap="round"/>`
    + f.arcArrow(sx, sy, R, 100, 106, { color: c.muted, width: 2, head: 11 });

  // sight lines: to the Sun (solid) and to the star (parallel, dashed)
  const lines = [
    f.line(x1, y1 + RE, sx, sy, { color: c.sun, width: 2 }),
    f.line(...f.polar(x2, y2, RE + 50, toSun2), sx, sy, { color: c.sun, width: 2 }),
    f.arrow(sx, sy + 34, sx, starY, { color: c.cool, width: 2, dash: '6 6', head: 10 }),
    f.arrow(x2, y2 + RE, x2, starY, { color: c.cool, width: 2, dash: '6 6', head: 10 }),
  ].join('');

  // the two equal angles
  const [a1x, a1y] = f.polar(sx, sy, 112, 90 + STEP / 2), [a2x, a2y] = f.polar(x2, y2, 140, 270 + STEP / 2);
  const angles = `<path d="${f.sector(sx, sy, 84, 90, 90 + STEP)}" fill="${c.sun}" opacity=".22"/><path d="${f.arc(sx, sy, 84, 90, 90 + STEP)}" fill="none" stroke="${c.sun}" stroke-width="2"/>
    <path d="${f.sector(x2, y2, 112, 270, toSun2)}" fill="${c.sun}" opacity=".22"/>`
    + f.arcArrow(x2, y2, 112, 270, toSun2, { color: c.sun, width: 2.5, head: 10 })
    + f.text(a1x, a1y, 'angle', { anchor: 'middle', size: 15, weight: 700, params: { deg: 1 } })
    + f.text(a2x, a2y, 'angle', { anchor: 'middle', size: 15, weight: 700, params: { deg: 1 } });

  // the Sun
  const sun = `<circle cx="${sx}" cy="${sy}" r="70" fill="url(#${glow})"/><circle cx="${sx}" cy="${sy}" r="27" fill="${c.sun}"/>`;

  // an Earth with its marked meridian: a pin on the surface and an arrow in the direction it faces
  const earth = (x, y, grad) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${RE}" fill="url(#${grad})"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${RE}" fill="url(#${shade})"/>`
    + f.arcArrow(x, y, RE + 10, 35, 125, { color: c.muted, width: 1.8, head: 8 });
  const marker = (x, y, angle, ghost) => {
    const [px, py] = f.polar(x, y, RE, angle), [qx, qy] = f.polar(x, y, RE + 50, angle);
    return f.arrow(px, py, qx, qy, { color: c.warm, width: 3.5, head: 12, dash: ghost ? '5 5' : '' })
      + (ghost ? '' : `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5.5" fill="${c.warm}" stroke="${c.paper}" stroke-width="2"/>`);
  };
  const earths = earth(x1, y1, e1) + earth(x2, y2, e2) + marker(x1, y1, 270) + marker(x2, y2, toSun2, true) + marker(x2, y2, 270);

  const head = { size: 15.5, weight: 700 }, body = { size: 14.5, weight: 500, fill: c.muted };
  let below = 0;                                                // where the last block ended
  const block = (x, y, width, key) => {
    const h1 = f.measure(key + 'Title', { ...head, width }).height, h2 = f.measure(key + 'Time', { ...head, width }).height;
    below = y + h1 + h2 + 12 + f.measure(key + 'Text', { ...body, width }).height;
    return f.text(x, y, key + 'Title', { ...head, valign: 'top', width })
      + f.text(x, y + h1 + 5, key + 'Time', { ...head, valign: 'top', width, fill: c.accent })
      + f.text(x, y + h1 + h2 + 12, key + 'Text', { ...body, valign: 'top', width });
  };
  const labels = [
    block(12, 24, x2 - RE - 30, 'sidereal'),
    block(12, Math.max(y2 + 112, below + 24), x2 - 34, 'solar'),
    block(sx + 34, y1 + 84, W - (sx + 34) - 10, 'start'),
    f.text(sx + 40, sy + 2, 'sun', { size: 16, weight: 700 }),
    f.text((x2 + sx) / 2, starY - 12, 'star', { anchor: 'middle', valign: 'bottom', size: 14.5, weight: 600, fill: c.cool, width: sx - x2 - 24 }),
    f.text(W - 10, 84, 'orbit', { ...body, anchor: 'end', valign: 'top', width: 184 }),
  ].join('');

  return f.svg(W, H, defs + orbit + angles + lines + sun + earths + labels);
}
