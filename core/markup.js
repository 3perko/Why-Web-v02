// The small fixed markup of long texts (deep dive, article, glossary), rendered without a library.
//   blank line            new block
//   ## Heading  ### Sub   headings
//   - item   /  1. item   lists
//   > **Title.** text     call-out box
//   = formula             formula line(s)
//   | a | b |             table, first row is the header
//   **strong**  *emphasis*
//   [[term-id|shown text]]  glossary link      {{fig:id}}  figure      [^source-id]  citation
import { esc } from './content.js';

/** Inline markup of one line. `cite(id)` returns the number shown for a source, or null when unknown. */
export function inline(text, { cite } = {}) {
  let s = esc(text);
  s = s.replace(/\[\[([\w-]+)\|([^\]]+)\]\]/g, (_, id, shown) => `<button type="button" class="term" data-term="${id}">${shown}</button>`);
  s = s.replace(/\[\^([\w-]+)\]/g, (_, id) => {
    const n = cite ? cite(id) : null;
    return n == null ? '' : `<sup class="cite"><a href="#source-${id}" data-source="${id}">${n}</a></sup>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return s;
}

const kindOf = (line) => (
  /^#{2,3} /.test(line) ? 'h'
    : /^\{\{fig:[\w-]+\}\}$/.test(line) ? 'fig'
      : /^- /.test(line) ? 'ul'
        : /^\d+\. /.test(line) ? 'ol'
          : /^\|.*\|$/.test(line) ? 'table'
            : /^> /.test(line) ? 'quote'
              : /^= /.test(line) ? 'formula' : 'p');

/** Renders markup to an HTML string. */
export function render(markup, opts = {}) {
  const out = [], inl = (t) => inline(t, opts);
  for (const block of String(markup || '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length;) {
      const kind = kindOf(lines[i]);
      let j = i + 1;
      if (kind !== 'h' && kind !== 'fig') while (j < lines.length && kindOf(lines[j]) === kind) j++;
      const group = lines.slice(i, j);
      if (kind === 'h') { const deep = group[0].startsWith('###'); out.push(`<h${deep ? 4 : 3}>${inl(group[0].replace(/^#+ /, ''))}</h${deep ? 4 : 3}>`); }
      else if (kind === 'fig') out.push(`<figure class="fig" data-fig="${group[0].slice(6, -2)}"></figure>`);
      else if (kind === 'ul') out.push(`<ul>${group.map((l) => `<li>${inl(l.slice(2))}</li>`).join('')}</ul>`);
      else if (kind === 'ol') out.push(`<ol>${group.map((l) => `<li>${inl(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`);
      else if (kind === 'quote') out.push(`<aside class="callout"><p>${inl(group.map((l) => l.slice(2)).join(' '))}</p></aside>`);
      else if (kind === 'formula') out.push(`<p class="formula">${group.map((l) => inl(l.slice(2))).join('<br>')}</p>`);
      else if (kind === 'table') {
        const rows = group.filter((l) => !/^\|[\s:|-]+\|$/.test(l)).map((l) => l.slice(1, -1).split('|').map((c) => c.trim()));
        const head = rows.shift() || [];
        out.push(`<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>${
          rows.map((r) => `<tr>${r.map((c) => `<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      } else out.push(`<p>${inl(group.join(' '))}</p>`);
      i = j;
    }
  }
  return out.join('\n');
}

/** Ids referenced by a markup text; used by the reader (which terms and sources to list) and by tools/check. */
export function references(markup) {
  const s = String(markup || ''), all = (re) => [...s.matchAll(re)].map((m) => m[1]);
  return { terms: all(/\[\[([\w-]+)\|/g), figures: all(/\{\{fig:([\w-]+)\}\}/g), sources: all(/\[\^([\w-]+)\]/g) };
}
