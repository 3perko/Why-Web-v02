// Figures of the Deep dive: SVG diagrams authored in code. A figure is a module topics/<id>/figures/<figure-id>.js
// whose default export receives the drawing API `f` and returns SVG markup. Every word in a figure comes from the
// content keys figures.<figure-id>.* (plus "caption" and "alt"), so figures translate like all other text.
// Colours are CSS variables set by the level's theme (see core/ui.css): use f.c.<name>, never fixed colours for ink.
import { format, num, missing } from './content.js';
import { el } from './dom.js';

const COLOURS = ['ink', 'muted', 'line', 'paper', 'sun', 'day', 'night', 'earth', 'land', 'accent', 'warm', 'cool', 'good'];
const c = Object.fromEntries(COLOURS.map((k) => [k, `var(--fig-${k})`]));
const RAD = Math.PI / 180;
const measure = document.createElement('canvas').getContext('2d');
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function api(figId, texts, family) {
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
  const f = {
    c, t, num,
    /**
     * A text from a content key at (x, y). opts: anchor 'start' | 'middle' | 'end', size, weight, fill (a colour of f.c),
     * width (wraps), valign 'top' | 'middle' | 'bottom' (of the whole block around y), italic, params, raw (a ready string instead of a key).
     */
    text(x, y, key, { anchor = 'start', size = 15, weight = 500, fill = c.ink, width = 0, valign = 'middle', italic = false, params, raw, halo = false } = {}) {
      const lines = wrap(raw ?? t(key, params), width, size, weight), lh = size * 1.28;
      const y0 = valign === 'top' ? y + size * .8 : valign === 'bottom' ? y - (lines.length - 1) * lh - size * .2 : y - (lines.length - 1) * lh / 2 + size * .35;
      const spans = lines.map((l, i) => `<tspan x="${x}" y="${(y0 + i * lh).toFixed(1)}">${attr(l)}</tspan>`).join('');
      return `<text text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}"${italic ? ' font-style="italic"' : ''}${halo ? ` stroke="${c.paper}" stroke-width="${size * .32}" paint-order="stroke" stroke-linejoin="round"` : ''}>${spans}</text>`;
    },
    /** A straight arrow. opts: color, width, dash, head (size of the head), both (heads at both ends). */
    arrow(x1, y1, x2, y2, { color = c.ink, width = 2, dash = '', head = 9, both = false } = {}) {
      const a = Math.atan2(y2 - y1, x2 - x1), tip = (x, y, dir) => {
        const p = (da) => `${(x - Math.cos(dir + da) * head).toFixed(1)},${(y - Math.sin(dir + da) * head).toFixed(1)}`;
        return `<polygon points="${x},${y} ${p(.42)} ${p(-.42)}" fill="${color}"/>`;
      };
      const sx = both ? x1 + Math.cos(a) * head * .7 : x1, sy = both ? y1 + Math.sin(a) * head * .7 : y1;
      return `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${(x2 - Math.cos(a) * head * .7).toFixed(1)}" y2="${(y2 - Math.sin(a) * head * .7).toFixed(1)}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>${tip(x2, y2, a)}${both ? tip(x1, y1, a + Math.PI) : ''}`;
    },
    /** Path data of a circular arc; angles in degrees, counter-clockwise from the +x axis with y pointing up. */
    arc(cx, cy, r, a0, a1) {
      const p = (a) => `${(cx + r * Math.cos(a * RAD)).toFixed(1)} ${(cy - r * Math.sin(a * RAD)).toFixed(1)}`;
      return `M${p(a0)} A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 0 : 1} ${p(a1)}`;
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
  try { await document.fonts.load(`500 15px ${family}`); } catch { /* fallback font */ }
  let draw;
  try { draw = (await import(`../topics/${topicId}/figures/${figId}.js`)).default; } catch (e) { console.error(`[figure] ${figId}: ${e.message}`); return; }
  node.innerHTML = draw(api(figId, texts, family));
  const svg = node.querySelector('svg');
  if (svg) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', texts.alt || texts.caption || ''); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet'); }
  if (texts.caption) node.append(el('figcaption', { text: texts.caption }));
}
