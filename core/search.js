// Search of the catalogue page: topic titles, short answers, step titles and Glossary terms of the current language,
// insensitive to case and diacritics. The index content/<lang>/search.json is written by tools/search.mjs:
//   { v: 1, entries: [{ kind: 'topic' | 'step' | 'term', id, title, n, … }] }
//     topic: id = topic id, text = short answer (if any), category = category name, complete = true (left out otherwise)
//     step:  id = "<topic>/<level>/<step>", topic, level, step, title = step title        (Complete topics only)
//     term:  id = term id, title = the term, text = its level 2 definition, topics = [topic ids that use it]
//   n is the normalised search text of the entry (see normalise()).
// No DOM in this module: it also runs in Node, where the tool takes normalise() from here so that both sides agree.

const ROOT = new URL('../', import.meta.url);
const SOURCE = 'en';
// letters that Unicode does not decompose into a base letter and a mark
const PLAIN = { 'ß': 'ss', 'ø': 'o', 'đ': 'd', 'ð': 'd', 'ł': 'l', 'æ': 'ae', 'œ': 'oe', 'þ': 'th', 'ı': 'i', 'ħ': 'h', 'ŧ': 't' };

/** Lower case, diacritics removed, everything that is not a letter or a digit collapsed to one space: "Prečo?" -> "preco". */
export function normalise(text) {
  return String(text ?? '').toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '')
    .replace(/[ßøđðłæœþıħŧ]/g, (c) => PLAIN[c])
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const cache = new Map();
const EMPTY = { v: 1, entries: [] };
/** The search index of a language (cached). A language without an index gets the English one; no index at all gives an empty one. */
export function loadSearch(lang) {
  if (!cache.has(lang)) {
    const get = (code) => fetch(new URL(`content/${code}/search.json`, ROOT)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    cache.set(lang, get(lang).then((index) => index || (lang === SOURCE ? null : get(SOURCE))).then((index) => (index && Array.isArray(index.entries) ? index : EMPTY)));
  }
  return cache.get(lang);
}

const KIND = { topic: 0, step: 1, term: 2 };
const titles = new WeakMap();
const titleOf = (entry) => { let t = titles.get(entry); if (t === undefined) { t = normalise(entry.title); titles.set(entry, t); } return t; };

/** How well a word of the query matches a normalised text: 0 = a whole word, 1 = the start of a word, 2 = inside a word, -1 = not at all. */
function hit(text, word) {
  let best = -1;
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
    const starts = at === 0 || text[at - 1] === ' ', ends = at + word.length === text.length || text[at + word.length] === ' ';
    const q = starts ? (ends ? 0 : 1) : 2;
    if (best < 0 || q < best) best = q;
    if (best === 0) break;
  }
  return best;
}

/**
 * Ranked results for a query: the entries of the index (the same objects), best first.
 * Every word of the query must match, as the start of a word or anywhere inside one. Order: matches in the title before
 * matches in the text; topics before steps before terms; Complete topics before the others; then the closer match.
 * Works for queries typed without diacritics ("preco") and for scripts that do not separate words by spaces.
 */
export function search(index, query, { limit = 12 } = {}) {
  const words = normalise(query).split(' ').filter(Boolean);
  if (!words.length || !index || !Array.isArray(index.entries)) return [];
  const found = [];
  index.entries.forEach((entry, order) => {
    const title = titleOf(entry), all = entry.n || title;
    let inTitle = true, quality = 0;
    for (const w of words) {
      const t = hit(title, w);
      if (t >= 0) { quality += t; continue; }
      const x = hit(all, w);
      if (x < 0) return;
      inTitle = false; quality += x + 3;
    }
    // a title that is exactly the query comes before a title that only contains it
    const exact = title === words.join(' ') ? 0 : 1;
    found.push({ entry, key: [inTitle ? 0 : 1, KIND[entry.kind] ?? 3, entry.kind === 'topic' && !entry.complete ? 1 : 0, exact, quality, title.length, order] });
  });
  found.sort((a, b) => { for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return a.key[i] - b.key[i]; return 0; });
  return found.slice(0, limit).map((f) => f.entry);
}
