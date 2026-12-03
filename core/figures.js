// Figures of the Deep dive: SVG diagrams authored in code. A figure is a module topics/<id>/figures/<figure-id>.js
// whose default export receives the drawing API `f` and returns SVG markup. Every word in a figure comes from the
// content keys figures.<figure-id>.* (plus "caption" and "alt"), so figures translate like all other text.
// Colours are CSS variables set by the level's theme (see core/ui.css): use f.c.<name>, never fixed colours for ink.
//
// The drawing API (angles in degrees, counter-clockwise from the +x axis, as on a protractor; y of the SVG points down):
//   f.svg(w, h, body)                         the <svg viewBox="0 0 w h"> wrapper around a body string
//   f.t(key, params), f.num(x, digits)        a text of the figure; a number in the language's format
//   f.text(x, y, key, opts)                   a text block (wrapped by measuring in the real font)
//   f.measure(key, opts)                      { width, height, lines } of the block f.text would draw with the same opts
//   f.line(x1, y1, x2, y2, opts)              a straight line with round caps
//   f.arrow(x1, y1, x2, y2, opts)             a straight arrow
//   f.arcArrow(cx, cy, r, a0, a1, opts)       an arrow along a circle from angle a0 to a1 (the head is at a1)
//   f.head(x, y, angle, opts)                 an arrow head alone, its tip at (x, y), pointing in the direction `angle`
//   f.arc(cx, cy, r, a0, a1)                  path data of a circular arc
//   f.sector(cx, cy, r, a0, a1, r0)           path data of a pie slice, or of a ring segment when r0 > 0
//   f.polar(cx, cy, r, a)                     [x, y] of a point on a circle
//   f.id(name)                                an id that is unique in the document, for gradients and clip paths
//   f.c.<name>                                ink, muted, line, paper, sun, day, night, earth, land, accent, warm, cool, good
import { format, num, missing } from './content.js';
import { el } from './dom.js';

const COLOURS = ['ink', 'muted', 'line', 'paper', 'sun', 'day', 'night', 'earth', 'land', 'accent', 'warm', 'cool', 'good'];
const c = Object.fromEntries(COLOURS.map((k) => [k, `var(--fig-${k})`]));
const RAD = Math.PI / 180;
const measure = document.createElement('canvas').getContext('2d');
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n1 = (x) => +(+x).toFixed(1);
let drawn = 0;

function api(figId, texts, family) {
  const serial = ++drawn;
  const t = (key, params) => (typeof texts[key] === 'string' ? format(texts[key], params) : missing(`figures.${figId}.${key}`));
  /** Lines of a text wrapped to `width` pixels, measured in the real font (never by counting characters). */
  const wrap = (text, width, size, weight) => {
    const out = [];
    for (const part of String(text).split('\n')) {
      if (!width) { out.push(part); continue; }
      measure.font = `${weight} ${size}px ${family}`;
      let line = '';
      for (const word of part.split(' ')) {
        const probe = line ? line + ' ' + word : word;
        if (line && measure.measureText(probe).width > width) { out.push(line); line = word; } else line = probe;
      }
      out.push(line);
    }
    return out;
  };
  /** The head of an arrow: a triangle with its tip at (x, y), pointing in the direction `dir` (radians, screen coordinates). */
  const tip = (x, y, dir, head, color, opacity = 1) => {
    const p = (da) => `${(x - Math.cos(dir + da) * head).toFixed(1)},${(y - Math.sin(dir + da) * head).toFixed(1)}`;
    return `<polygon points="${n1(x)},${n1(y)} ${p(.42)} ${p(-.42)}" fill="${color}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
  };
  const f = {
    c, t, num,
    /** The outer element of a figure: f.svg(720, 400, body). */
    svg: (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`,
    /** An id for a gradient, clip path or marker that cannot collide with another figure on the page. */
    id: (name) => `fig-${figId}-${serial}-${name}`,
    /**
     * A text from a content key at (x, y). opts: anchor 'start' | 'middle' | 'end', size, weight, fill (a colour of f.c),
     * width (wraps), valign 'top' | 'middle' | 'bottom' (of the whole block around y), italic, params, raw (a ready string instead of a key),
     * halo (an outline in the paper colour, for text that crosses lines), rotate (degrees, counter-clockwise, about (x, y)), opacity.
     */
    text(x, y, key, { anchor = 'start', size = 15, weight = 500, fill = c.ink, width = 0, valign = 'middle', italic = false, params, raw, halo = false, rotate = 0, opacity = 1 } = {}) {
      const lines = wrap(raw ?? t(key, params), width, size, weight), lh = size * 1.28;
      const y0 = valign === 'top' ? y + size * .8 : valign === 'bottom' ? y - (lines.length - 1) * lh - size * .2 : y - (lines.length - 1) * lh / 2 + size * .35;
      const spans = lines.map((l, i) => `<tspan x="${n1(x)}" y="${(y0 + i * lh).toFixed(1)}">${attr(l)}</tspan>`).join('');
      return `<text text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}"${italic ? ' font-style="italic"' : ''}${rotate ? ` transform="rotate(${n1(-rotate)} ${n1(x)} ${n1(y)})"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''}${halo ? ` stroke="${c.paper}" stroke-width="${size * .32}" paint-order="stroke" stroke-linejoin="round"` : ''}>${spans}</text>`;
    },
    /** The size of the block f.text() would draw: { width, height, lines }. Same opts (size, weight, width, params, raw). */
    measure(key, { size = 15, weight = 500, width = 0, params, raw } = {}) {
      const lines = wrap(raw ?? t(key, params), width, size, weight);
      measure.font = `${weight} ${size}px ${family}`;
      return { width: Math.max(...lines.map((l) => measure.measureText(l).width)), height: (lines.length - 1) * size * 1.28 + size, lines: lines.length };
    },
    /** A straight line. opts: color, width, dash, opacity. */
    line(x1, y1, x2, y2, { color = c.ink, width = 2, dash = '', opacity = 1 } = {}) {
      return `<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''} stroke-linecap="round"/>`;
    },
    /** A straight arrow. opts: color, width, dash, head (size of the head), both (heads at both ends), opacity. */
    arrow(x1, y1, x2, y2, { color = c.ink, width = 2, dash = '', head = 9, both = false, opacity = 1 } = {}) {
      const a = Math.atan2(y2 - y1, x2 - x1);
      const sx = both ? x1 + Math.cos(a) * head * .7 : x1, sy = both ? y1 + Math.sin(a) * head * .7 : y1;
      return `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${(x2 - Math.cos(a) * head * .7).toFixed(1)}" y2="${(y2 - Math.sin(a) * head * .7).toFixed(1)}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''} stroke-linecap="round"/>${tip(x2, y2, a, head, color, opacity)}${both ? tip(x1, y1, a + Math.PI, head, color, opacity) : ''}`;
    },
    /**
     * An arrow along a circle from angle a0 to a1 (degrees, counter-clockwise positive; the head is at a1, so a1 < a0 runs clockwise).
     * opts: color, width, dash, head, both, opacity.
     */
    arcArrow(cx, cy, r, a0, a1, { color = c.ink, width = 2, dash = '', head = 9, both = false, opacity = 1 } = {}) {
      const s = Math.sign(a1 - a0) || 1, back = (head * .7 / r) / RAD;                 // the line stops inside the head
      const at = (a) => [cx + r * Math.cos(a * RAD), cy - r * Math.sin(a * RAD)];
      // the head is laid along the chord of the arc it covers, so that it sits on the circle
      const headAt = (a, dir) => { const [x, y] = at(a), [bx, by] = at(a - dir * (head / r) / RAD); return tip(x, y, Math.atan2(y - by, x - bx), head, color, opacity); };
      return `<path d="${f.arc(cx, cy, r, both ? a0 + s * back : a0, a1 - s * back)}" fill="none" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''} stroke-linecap="round"/>${headAt(a1, s)}${both ? headAt(a0, -s) : ''}`;
    },
    /** An arrow head alone (for a curve drawn by hand): tip at (x, y), pointing in the direction `angle` in degrees. opts: color, size, opacity. */
    head: (x, y, angle, { color = c.ink, size = 9, opacity = 1 } = {}) => tip(x, y, -angle * RAD, size, color, opacity),
    /** Path data of a circular arc; angles in degrees, counter-clockwise from the +x axis with y pointing up. */
    arc(cx, cy, r, a0, a1) {
      const p = (a) => `${(cx + r * Math.cos(a * RAD)).toFixed(1)} ${(cy - r * Math.sin(a * RAD)).toFixed(1)}`;
      return `M${p(a0)} A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 0 : 1} ${p(a1)}`;
    },
    /** Path data of a pie slice between two angles, or of a ring segment when the inner radius r0 is given. */
    sector(cx, cy, r, a0, a1, r0 = 0) {
      const p = (rr, a) => `${(cx + rr * Math.cos(a * RAD)).toFixed(1)} ${(cy - rr * Math.sin(a * RAD)).toFixed(1)}`;
      const big = Math.abs(a1 - a0) > 180 ? 1 : 0, sweep = a1 > a0 ? 0 : 1;
      return r0 > 0
        ? `M${p(r, a0)} A${r} ${r} 0 ${big} ${sweep} ${p(r, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${big} ${1 - sweep} ${p(r0, a0)} Z`
        : `M${n1(cx)} ${n1(cy)} L${p(r, a0)} A${r} ${r} 0 ${big} ${sweep} ${p(r, a1)} Z`;
    },
    /** A point on a circle, same angle convention as arc(): [x, y]. */
    polar: (cx, cy, r, a) => [cx + r * Math.cos(a * RAD), cy - r * Math.sin(a * RAD)],
  };
  return f;
}

/** Draws the figure into a <figure> element and adds its caption. */
export async function drawFigure(node, topicId, figId, texts) {
  if (!texts) { missing(`${topicId}:figures.${figId}`); return; }
  const family = getComputedStyle(node).fontFamily;
  // load the faces for the characters the figure will really use (Greek letters live in their own font file), before measuring
  const sample = Object.values(texts).filter((v) => typeof v === 'string').join(' ') + ' 0123456789°.,:−×≈';
  try { await Promise.all([500, 700].map((w) => document.fonts.load(`${w} 15px ${family}`, sample))); } catch { /* fallback font */ }
  let draw;
  try { draw = (await import(`../topics/${topicId}/figures/${figId}.js`)).default; } catch (e) { console.error(`[figure] ${figId}: ${e.message}`); return; }
  try { node.innerHTML = draw(api(figId, texts, family)); } catch (e) { console.error(`[figure] ${figId}: ${e.message}`); return; }
  const svg = node.querySelector('svg');
  if (svg) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', texts.alt || texts.caption || ''); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet'); }
  if (texts.caption) node.append(el('figcaption', { text: texts.caption }));
}
