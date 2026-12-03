// Rebuilds the search index of every language:  node tools/search.mjs [--lang=sk,de] [--try="why night"]
// Writes content/<lang>/search.json for every language of content/languages.json that has a directory. English texts
// fill the gaps of a partial translation, exactly as the page does. The index holds every topic of the catalogue
// (title, short answer, category name) and, for Complete topics, their step titles and Glossary terms.
// The file is generated and committed; tools/check.mjs reports it when it no longer matches the texts.
//   --try="words"   also prints what the search finds for a query in each language (matching runs in core/search.js)
import { search } from '../core/search.js';
import { args, at, die, isDir, languages, read, rel, writeText } from './lib/site.mjs';
import { buildIndex, serialise } from './lib/search-index.mjs';

const only = args.opt('lang', '') ? args.opt('lang', '').split(',') : null;
const query = args.opt('try', '');
let langs;
try { langs = languages(); } catch (e) { die(e.message); }
let failed = 0;

for (const { code } of langs) {
  if (only && !only.includes(code)) continue;
  if (!isDir(at('content', code))) { console.log(`- ${code}: content/${code}/ does not exist yet, no index written`); continue; }
  let index;
  try { index = await buildIndex(code); } catch (e) { console.error(`✗ ${code}: ${e.message}`); failed++; continue; }
  const file = at('content', code, 'search.json'), text = serialise(index);
  let before = null;
  try { before = read(file).replace(/\r\n/g, '\n'); } catch { /* first time */ }
  if (before !== text) writeText(file, text);
  const count = (kind) => index.entries.filter((e) => e.kind === kind).length;
  console.log(`✓ ${code}: ${rel(file)} · ${count('topic')} topics, ${count('step')} steps, ${count('term')} terms · ${(Buffer.byteLength(text) / 1024).toFixed(1)} kB${before === text ? ' (unchanged)' : ''}`);
  if (query) {
    const hits = search(index, query, { limit: 8 });
    console.log(`  "${query}": ${hits.length ? '' : 'nothing found'}`);
    for (const h of hits) console.log(`    ${h.kind.padEnd(5)} ${h.title}${h.kind === 'step' ? `  (${h.topic}, level ${h.level})` : ''}${h.kind === 'topic' && !h.complete ? '  (coming soon)' : ''}`);
  }
}
process.exit(failed ? 1 : 0);
