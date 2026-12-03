// A hand-drawn, deliberately coarse outline of the continents as [longitude, latitude] polygons in degrees.
// Look-neutral data: each level draws it in its own way (chubby and smoothed at level 1, crisp at level 2).
// It is authored for this project and is not derived from any map data set or image.
import { canvasTex } from './util.js';

export const LAND = {
  northAmerica: [[-168, 66], [-156, 71], [-140, 70], [-125, 70], [-110, 68], [-95, 72], [-82, 73], [-78, 68], [-90, 64], [-94, 58], [-82, 52], [-78, 58], [-70, 62], [-62, 58], [-56, 52],
    [-66, 48], [-60, 46], [-70, 42], [-76, 35], [-81, 31], [-80, 25], [-83, 29], [-90, 30], [-97, 27], [-97, 21], [-91, 18], [-88, 21], [-87, 16], [-83, 10], [-79, 8], [-85, 10], [-92, 15],
    [-105, 20], [-110, 24], [-113, 31], [-117, 33], [-124, 40], [-124, 48], [-135, 58], [-150, 60], [-164, 55], [-158, 59], [-166, 62]],
  southAmerica: [[-78, 8], [-72, 12], [-62, 10], [-52, 5], [-50, 0], [-36, -6], [-39, -14], [-41, -22], [-48, -27], [-54, -34], [-58, -38], [-65, -42], [-68, -52], [-72, -54], [-75, -48],
    [-72, -38], [-71, -28], [-70, -18], [-76, -13], [-81, -5], [-80, 1]],
  africa: [[-17, 15], [-16, 22], [-10, 29], [-6, 35], [3, 37], [10, 37], [11, 33], [20, 31], [25, 32], [32, 31], [35, 25], [38, 18], [43, 12], [51, 12], [48, 5], [41, -3], [39, -10], [40, -16],
    [35, -24], [32, -29], [27, -34], [19, -35], [15, -27], [12, -17], [13, -8], [9, -1], [9, 4], [4, 6], [-4, 5], [-8, 4], [-13, 8], [-17, 12]],
  eurasia: [[-9, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [9, 57], [5, 59], [6, 62], [14, 68], [26, 71], [40, 67], [44, 68], [60, 69], [70, 73], [90, 76], [105, 78], [115, 74],
    [140, 73], [160, 70], [180, 69], [180, 65], [172, 61], [163, 58], [156, 51], [160, 61], [150, 59], [140, 54], [135, 45], [129, 41], [127, 35], [122, 39], [118, 38], [122, 31], [120, 25],
    [112, 21], [108, 18], [109, 12], [105, 9], [100, 13], [100, 8], [103, 2], [99, 7], [98, 15], [94, 17], [90, 22], [86, 20], [80, 15], [78, 8], [73, 17], [72, 21], [67, 24], [61, 25],
    [57, 26], [52, 28], [48, 30], [51, 25], [56, 24], [59, 22], [55, 17], [45, 13], [43, 15], [39, 21], [35, 28], [35, 32], [36, 36], [30, 37], [26, 39], [23, 37], [21, 39], [19, 42],
    [14, 45], [12, 44], [16, 40], [16, 38], [12, 42], [8, 44], [3, 43], [0, 39], [-5, 36]],
  australia: [[114, -22], [122, -18], [129, -15], [131, -12], [136, -12], [137, -16], [141, -13], [143, -11], [146, -19], [153, -26], [151, -34], [146, -39], [140, -37], [136, -35], [131, -31],
    [124, -33], [116, -35], [114, -28]],
  greenland: [[-52, 60], [-44, 60], [-40, 65], [-22, 70], [-20, 76], [-30, 83], [-55, 82], [-68, 78], [-56, 72], [-52, 66]],
  antarctica: [[-180, -73], [-150, -76], [-120, -73], [-100, -72], [-75, -72], [-62, -64], [-58, -70], [-40, -78], [-20, -72], [0, -70], [30, -69], [60, -67], [90, -66], [120, -67], [150, -69],
    [170, -72], [180, -73], [180, -90], [-180, -90]],
  chukotka: [[-180, 69], [-170, 66], [-173, 64], [-180, 65]],
  madagascar: [[44, -13], [50, -15], [47, -25], [44, -22]],
  britain: [[-5, 50], [1, 51], [-2, 56], [-5, 58], [-6, 54]],
  iceland: [[-24, 65], [-14, 66], [-14, 64], [-22, 63]],
  japan: [[130, 32], [136, 34], [141, 36], [141, 41], [145, 44], [141, 45], [139, 38], [133, 35]],
  philippines: [[120, 18], [124, 13], [126, 7], [122, 10], [120, 14]],
  borneo: [[109, 1], [117, 7], [118, 1], [115, -4], [110, -2]],
  sumatra: [[95, 5], [104, -3], [105, -6], [100, -2]],
  java: [[106, -6], [114, -8], [108, -8]],
  newGuinea: [[131, -1], [141, -3], [147, -6], [150, -10], [141, -9], [135, -4]],
  newZealand: [[173, -35], [178, -38], [174, -41], [171, -44], [167, -46], [170, -42], [173, -40]],
  cuba: [[-84, 22], [-75, 20], [-78, 22]],
  sriLanka: [[80, 9], [82, 7], [80, 6]],
};
/** Inland seas, drawn over the land in the colour of water. */
export const SEAS = {
  black: [[28, 42], [34, 45], [41, 42], [36, 41], [29, 41]],
  caspian: [[47, 46], [52, 45], [54, 40], [50, 37], [49, 41]],
};
/** Warm dry regions, for a touch of sand colour. */
export const DESERTS = {
  sahara: [[-12, 20], [-6, 30], [10, 33], [30, 29], [33, 20], [20, 15], [0, 15]],
  arabia: [[38, 27], [48, 28], [55, 21], [46, 16]],
  australia: [[119, -22], [133, -20], [141, -24], [137, -30], [124, -29]],
  gobi: [[78, 40], [100, 44], [112, 42], [100, 37], [82, 37]],
};
export const ICE = ['greenland', 'antarctica'];

const tracer = (g, w, h, smooth) => (poly) => {
  const pt = ([lon, lat]) => [(lon + 180) / 360 * w, (90 - lat) / 180 * h], n = poly.length;
  g.beginPath();
  if (!smooth) { poly.forEach((p, i) => { const [x, y] = pt(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); return; }
  // rounded: quadratic curves through the mid-points of the edges
  const mid = (a, b) => { const [ax, ay] = pt(a), [bx, by] = pt(b); return [(ax + bx) / 2, (ay + by) / 2]; };
  const [sx, sy] = mid(poly[n - 1], poly[0]); g.moveTo(sx, sy);
  for (let i = 0; i < n; i++) { const [cx, cy] = pt(poly[i]), [mx, my] = mid(poly[i], poly[(i + 1) % n]); g.quadraticCurveTo(cx, cy, mx, my); }
  g.closePath();
};

/**
 * Draws the continents onto an equirectangular canvas (longitude −180…180 left to right, latitude 90…−90 top to bottom).
 * colours: { land, ice?, sea?, sand?, edge? }; opts: smooth (round the corners), edgeWidth (pixels), fat (pixels the land is grown by).
 */
export function drawLand(g, w, h, colours, { smooth = false, edgeWidth = 0, fat = 0 } = {}) {
  const trace = tracer(g, w, h, smooth);
  g.lineJoin = 'round';
  for (const [name, poly] of Object.entries(LAND)) {
    const fill = ICE.includes(name) && colours.ice ? colours.ice : colours.land;
    trace(poly);
    if (edgeWidth || fat) { g.strokeStyle = edgeWidth ? (colours.edge || fill) : fill; g.lineWidth = (edgeWidth + fat) * 2; g.stroke(); }
    if (fat && edgeWidth) { trace(poly); g.strokeStyle = fill; g.lineWidth = fat * 2; g.stroke(); }
    trace(poly); g.fillStyle = fill; g.fill();
  }
  if (colours.sand) { g.fillStyle = colours.sand; for (const poly of Object.values(DESERTS)) { tracer(g, w, h, true)(poly); g.fill(); } }
  if (colours.sea) { g.fillStyle = colours.sea; for (const poly of Object.values(SEAS)) { trace(poly); g.fill(); } }
}

/** A grey-scale mask texture: land white, water black (for shaders that treat land and sea differently). */
export function landMaskTex(w = 1024) {
  return canvasTex(w, w / 2, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w / 2); drawLand(g, w, w / 2, { land: '#fff', sea: '#000' }, { smooth: true }); }, { srgb: false });
}
