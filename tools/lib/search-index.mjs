// Builds the search index of one language (see core/search.js for the format). Used by tools/search.mjs, which writes
// it, and by tools/check.mjs, which notices when the written file no longer matches the texts.
import { normalise } from '../../core/search.js';
import { at, importSite, isFile, readJson, readJsonOr, SOURCE } from './site.mjs';
import { merge } from './texts.mjs';

/** A content file of a language merged over English, as the page shows it: English fills the gaps of a translation. */
export function merged(lang, file) {
  const en = readJson(at('content', SOURCE, ...file.split('/')));
  return lang === SOURCE ? en : merge(en, readJsonOr(at('content', lang, ...file.split('/')), null));
}

export async function buildIndex(lang) {
  const { categories } = await importSite(at('catalogue.js'));
  const catalogue = merged(lang, 'catalogue.json'), glossary = merged(lang, 'glossary.json').terms || {};
  const entries = [], usedTerms = new Map();
  const text = (v) => (typeof v === 'string' ? v.trim() : '');

  for (const category of categories) {
    const categoryName = text(((catalogue.categories || {})[category.id] || {}).name);
    for (const topic of category.topics) {
      const texts = (catalogue.topics || {})[topic.id] || {};
      let content = null, data = null;
      if (topic.complete && isFile(at('content', SOURCE, 'topics', `${topic.id}.json`)) && isFile(at('topics', topic.id, 'topic.js'))) {
        content = merged(lang, `topics/${topic.id}.json`);
        data = (await importSite(at('topics', topic.id, 'topic.js'))).default;
      }
      const title = text(texts.title) || text(content && content.title) || topic.id, short = text(texts.short) || text(content && content.short);
      const entry = { kind: 'topic', id: topic.id, title };
      if (short) entry.text = short;
      if (categoryName) entry.category = categoryName;
      if (topic.complete) entry.complete = true;
      entry.n = normalise([title, short, categoryName].filter(Boolean).join(' '));
      entries.push(entry);
      if (!content || !data) continue;

      for (const level of [1, 2, 3]) {
        const steps = ((content.levels || {})[level] || {}).steps || {};
        for (const step of ((data.levels || {})[level] || {}).steps || []) {
          const stepTitle = text((steps[step] || {}).title);
          if (stepTitle) entries.push({ kind: 'step', id: `${topic.id}/${level}/${step}`, topic: topic.id, level, step, title: stepTitle, n: normalise(stepTitle) });
        }
      }
      for (const id of data.glossary || []) { if (!usedTerms.has(id)) usedTerms.set(id, []); usedTerms.get(id).push(topic.id); }
    }
  }
  for (const [id, term] of Object.entries(glossary)) {
    if (!usedTerms.has(id) || !text(term.term)) continue;
    const entry = { kind: 'term', id, title: text(term.term) };
    if (text(term.l2)) entry.text = text(term.l2);
    entry.topics = usedTerms.get(id);
    entry.n = normalise(entry.title);
    entries.push(entry);
  }
  return { v: 1, entries };
}

/** The file as it is written: one entry per line, so that it stays small and a change shows as one changed line. */
export function serialise(index) {
  return `{"v":${index.v},"entries":[\n${index.entries.map((e) => JSON.stringify(e)).join(',\n')}\n]}\n`;
}
