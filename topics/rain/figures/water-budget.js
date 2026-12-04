// The global water budget as a schematic: three stores (ocean, land, atmosphere) and the six yearly flows between them.
// Stocks in thousand km³, flows in thousand km³ per year; the width of every arrow is proportional to its flow.
// Flows: Chahine (1992), the set the step texts use (434 + 71 = 398 + 107 = 505). Stocks: Shiklomanov (1993).
export default function draw(f) {
  const c = f.c, W = 600;
  const FLOW = { evapOcean: 434, rainOcean: 398, rainLand: 107, evapLand: 71, transport: 36, runoff: 36 };
  const STOCK = { ocean: 1338000, air: 12.9, ice: 24100, ground: 23400 };
  const TOTAL = FLOW.evapOcean + FLOW.evapLand, DAYS = Math.round(STOCK.air / TOTAL * 365.25);
  const wide = (v) => Math.max(2.6, v / FLOW.evapOcean * 30);                        // width of an arrow in pixels
  const bandTop = 14, bandBase = 116, sea = 312, coast = 330, plain = 268, floor = 408;
  const big = { size: 19, weight: 700 }, name = { size: 14, weight: 500, fill: c.muted }, head = { size: 15.5, weight: 700 };
  const seaFill = f.id('sea'), landFill = f.id('land');

  // a block arrow along a vertical line, its tip at y1
  const flow = (x, y0, y1, v, colour) => {
    const w = wide(v), hl = Math.max(11, w * .8), hw = w / 2 + Math.max(5, w * .32), s = Math.sign(y1 - y0), yh = y1 - s * hl;
    return `<path d="M${x - w / 2} ${y0} L${x - w / 2} ${yh} L${x - hw} ${yh} L${x} ${y1} L${x + hw} ${yh} L${x + w / 2} ${yh} L${x + w / 2} ${y0} Z" fill="${colour}" opacity=".9"/>`;
  };
  // a number with its name below it; anchor 'start' or 'end'
  const tag = (x, y, v, key, width, anchor = 'start') => f.text(x, y, 'raw', { ...big, raw: f.num(v), anchor, valign: 'top' })
    + f.text(x, y + 25, key, { ...name, anchor, valign: 'top', width });

  const defs = `<defs>
    <linearGradient id="${seaFill}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c.earth};stop-opacity:.5"/><stop offset="1" style="stop-color:${c.earth};stop-opacity:.16"/></linearGradient>
    <linearGradient id="${landFill}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c.land};stop-opacity:.5"/><stop offset="1" style="stop-color:${c.land};stop-opacity:.14"/></linearGradient>
  </defs>`;

  // the three stores
  const shore = `M${coast} ${sea} Q${coast + 28} ${plain + 4} ${coast + 76} ${plain} L${W} ${plain - 8}`;
  const ocean = `<path d="M0 ${sea} H${coast} V${floor} H0 Z" fill="url(#${seaFill})"/>` + f.line(0, sea, coast - 1, sea, { color: c.earth, width: 2 });
  const land = `<path d="${shore} V${floor} H${coast} Z" fill="url(#${landFill})"/><path d="${shore}" fill="none" stroke="${c.land}" stroke-width="2" stroke-linecap="round"/>`;
  const air = `<rect x="14" y="${bandTop}" width="${W - 28}" height="${bandBase - bandTop}" rx="16" fill="${c.cool}" opacity=".13"/>`
    + `<rect x="14" y="${bandTop}" width="${W - 28}" height="${bandBase - bandTop}" rx="16" fill="none" stroke="${c.cool}" stroke-opacity=".55" stroke-width="1.5"/>`;

  // the atmosphere: its stock, and the residence time worked out
  const airW = f.measure('air', head).width;
  const airText = f.text(32, 38, 'air', head) + f.text(32 + airW + 12, 38, 'raw', { ...big, raw: f.num(STOCK.air, 1) })
    + f.text(W - 32, 38, 'residence', { size: 14, weight: 600, anchor: 'end', width: 290, params: { stock: f.num(STOCK.air, 1), flow: f.num(TOTAL), days: f.num(DAYS) } });

  // vapour carried from the sea to the land, inside the atmosphere
  const tx0 = 236, tx1 = 468, ty = 98;
  const numW = f.measure('number', { ...big, params: { v: f.num(FLOW.transport) } }).width;
  const transport = f.arrow(tx0, ty, tx1, ty, { color: c.ink, width: wide(FLOW.transport), head: 10 })
    + f.text(tx0, ty - 9, 'raw', { ...big, raw: f.num(FLOW.transport), valign: 'bottom' })
    + f.text(tx0 + numW + 9, ty - 10, 'transport', { ...name, valign: 'bottom', width: tx1 - tx0 - numW - 12 });

  // the four vertical flows
  const flows = flow(56, sea - 4, bandBase + 5, FLOW.evapOcean, c.warm) + tag(84, 176, FLOW.evapOcean, 'evaporation', 104)
    + flow(206, bandBase + 4, sea - 5, FLOW.rainOcean, c.cool) + tag(232, 162, FLOW.rainOcean, 'precipitation', 100)
    + flow(408, bandBase + 4, plain - 6, FLOW.rainLand, c.cool) + tag(421, 132, FLOW.rainLand, 'precipitation', 100)
    + flow(580, plain - 12, bandBase + 5, FLOW.evapLand, c.warm) + tag(569, 182, FLOW.evapLand, 'evapotranspiration', 112, 'end');

  // the river that closes the circle
  const river = `<path d="M${coast + 150} ${plain - 6} Q${coast + 100} ${plain - 9} ${coast + 76} ${plain - 3} Q${coast + 30} ${plain + 1} ${coast + 6} ${sea - 9}" fill="none" stroke="${c.earth}" stroke-width="${wide(FLOW.runoff) + .8}" stroke-linecap="round"/>`
    + f.head(coast - 1, sea + 1, 236, { color: c.earth, size: 12 })
    + tag(coast - 14, 246, FLOW.runoff, 'runoff', 84, 'end');

  // what the stores hold
  const oceanText = f.text(22, sea + 30, 'ocean', head) + f.text(22, sea + 58, 'raw', { ...big, raw: f.num(STOCK.ocean) });
  let y = plain + 26;
  const lx = coast + 46, lw = W - 14 - lx;
  let landText = f.text(lx, y, 'land', head);
  y += 16;
  for (const [key, v] of [['ice', STOCK.ice], ['ground', STOCK.ground]]) {
    const nw = f.measure('number', { size: 16, weight: 700, params: { v: f.num(v) } }).width, h = f.measure(key, { ...name, width: lw - nw - 12 }).height;
    landText += f.text(lx, y, key, { ...name, valign: 'top', width: lw - nw - 12 }) + f.text(W - 14, y, 'raw', { size: 16, weight: 700, raw: f.num(v), anchor: 'end', valign: 'top' });
    y += h + 9;
  }

  const note = { size: 13.5, weight: 500, fill: c.muted, width: W - 40 };
  const units = f.text(W / 2, floor + 12, 'units', { ...note, anchor: 'middle', valign: 'top' }), H = Math.ceil(floor + 12 + f.measure('units', note).height + 8);

  return f.svg(W, H, defs + ocean + land + air + flows + river + transport + airText + oceanText + landText + units);
}
