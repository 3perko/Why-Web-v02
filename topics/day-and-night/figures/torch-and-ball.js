// The home experiment of the Parent guide: a torch as the Sun, a ball as the Earth, a sticker for "our house".
// Side view. The light comes from the left, so the left half of the ball is lit. The ball is held upright and turned
// like the Earth: its near side moves from left to right, which carries the sticker from the light into the dark.
export default function draw(f) {
  const c = f.c, W = 720;
  const bx = 474, by = 180, r = 92;            // the ball
  const lx = 156, ly = by;                     // centre of the torch's lens
  const beam = f.id('beam'), ball = f.id('ball'), shine = f.id('shine'), rim = f.id('rim'), glow = f.id('glow');

  const defs = `<defs>
    <linearGradient id="${beam}" gradientUnits="userSpaceOnUse" x1="${lx}" y1="0" x2="${bx}" y2="0">
      <stop offset="0" style="stop-color:${c.sun};stop-opacity:.62"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:.2"/>
    </linearGradient>
    <linearGradient id="${ball}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" style="stop-color:${c.earth}"/><stop offset=".45" style="stop-color:${c.earth}"/><stop offset=".55" style="stop-color:${c.night}"/><stop offset="1" style="stop-color:${c.night}"/>
    </linearGradient>
    <radialGradient id="${shine}" cx=".22" cy=".3" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="${rim}" cx=".5" cy=".5" r=".5"><stop offset=".72" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></radialGradient>
    <radialGradient id="${glow}"><stop offset="0" style="stop-color:${c.sun};stop-opacity:.9"/><stop offset="1" style="stop-color:${c.sun};stop-opacity:0"/></radialGradient>
  </defs>`;

  // the light: a cone from the lens that just wraps the ball and ends on it
  const light = `<path d="M${lx} ${ly - 30} L${bx} ${by - r} L${bx} ${by + r} L${lx} ${ly + 30} Z" fill="url(#${beam})"/>
    <circle cx="${lx + 4}" cy="${ly}" r="58" fill="url(#${glow})"/>`;

  // the torch, pointing right
  const ink = `stroke="${c.ink}" stroke-width="2.5" stroke-linejoin="round"`;
  const torch = `<g>
    <path d="M${lx - 44} ${ly - 18} L${lx - 16} ${ly - 38} L${lx} ${ly - 38} L${lx} ${ly + 38} L${lx - 16} ${ly + 38} L${lx - 44} ${ly + 18} Z" fill="${c.warm}" ${ink}/>
    <rect x="${lx - 128}" y="${ly - 18}" width="86" height="36" rx="10" fill="${c.warm}" ${ink}/>
    <path d="M${lx - 44} ${ly - 18} L${lx - 16} ${ly - 38} L${lx} ${ly - 38} L${lx} ${ly + 38} L${lx - 16} ${ly + 38} L${lx - 44} ${ly + 18} Z" fill="#000" opacity=".1"/>
    <rect x="${lx - 122}" y="${ly + 4}" width="74" height="10" rx="5" fill="#000" opacity=".12"/>
    ${[0, 1, 2].map((i) => f.line(lx - 112 + i * 9, ly - 10, lx - 112 + i * 9, ly + 10, { color: c.ink, width: 2, opacity: .35 })).join('')}
    <rect x="${lx - 86}" y="${ly - 27}" width="26" height="11" rx="5" fill="${c.paper}" ${ink}/>
    <ellipse cx="${lx}" cy="${ly}" rx="7" ry="38" fill="${c.day}" ${ink}/>
  </g>`;

  // the ball: lit on the left, dark on the right
  const sx = bx - 46, sy = by - 20;            // the sticker, on the lit half
  const sphere = `<circle cx="${bx}" cy="${by}" r="${r}" fill="url(#${ball})"/>
    <circle cx="${bx}" cy="${by}" r="${r}" fill="url(#${shine})"/>
    <circle cx="${bx}" cy="${by}" r="${r}" fill="url(#${rim})"/>
    <circle cx="${bx}" cy="${by}" r="${r}" fill="none" ${ink}/>`;
  const sticker = `<g transform="translate(${sx} ${sy})">
    <ellipse rx="17" ry="19" fill="${c.paper}" ${ink}/>
    <rect x="-8" y="-2" width="16" height="12" rx="1.5" fill="${c.warm}"/>
    <path d="M-11.5 -1 L0 -11.5 L11.5 -1 Z" fill="${c.ink}" stroke="${c.ink}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="-2.5" y="3" width="5" height="7" fill="${c.paper}"/>
  </g>`;

  // which way to turn: an arrow that runs round the vertical axis below the ball, its near side going from left to right
  const ex = bx, ey = by + r + 30, rx = 64, ry = 15, rad = Math.PI / 180;
  const on = (a) => [ex + rx * Math.cos(a * rad), ey + ry * Math.sin(a * rad)];       // angle in screen sense, 90° = nearest point
  const [x0, y0] = on(205), [x1, y1] = on(-28), [xb, yb] = on(-14);
  const turn = `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${rx} ${ry} 0 1 0 ${xb.toFixed(1)} ${yb.toFixed(1)}" fill="none" stroke="${c.accent}" stroke-width="4" stroke-linecap="round"/>
    ${f.head(x1, y1, Math.atan2(-(y1 - yb), x1 - xb) / rad, { color: c.accent, size: 15 })}`;

  const labels = [
    f.text(lx - 54, ly + 64, 'lamp', { anchor: 'middle', valign: 'top', size: 20, weight: 600, width: 196 }),
    f.text(bx + r + 22, by, 'ball', { size: 20, weight: 600, width: W - (bx + r + 22) - 10 }),
    f.text(bx - r * .5, by - r - 20, 'day', { anchor: 'middle', valign: 'bottom', size: 23, weight: 700 }),
    f.text(bx + r * .5, by - r - 20, 'night', { anchor: 'middle', valign: 'bottom', size: 23, weight: 700 }),
    f.line(sx - 13, sy - 15, sx - 62, sy - 72, { color: c.ink, width: 2 }),
    f.text(sx - 68, sy - 78, 'house', { anchor: 'end', valign: 'bottom', size: 20, weight: 600, width: 220 }),
    f.text(ex, ey + ry + 14, 'turn', { anchor: 'middle', valign: 'top', size: 20, weight: 700, width: 280 }),
  ].join('');

  const H = Math.ceil(Math.max(ly + 64 + f.measure('lamp', { size: 20, weight: 600, width: 196 }).height, ey + ry + 14 + f.measure('turn', { size: 20, weight: 700, width: 280 }).height) + 14);
  return f.svg(W, H, defs + light + torch + sphere + sticker + turn + labels);
}
