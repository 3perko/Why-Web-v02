// Content and structure checks of the whole site. One command; exit code 1 on any error.
//   node tools/check.mjs [--lang=sk] [--topic=day-and-night] [--quiet] [--verbose]
//     --lang=sk        check only this translation (English, the source, is always checked)
//     --topic=<id>     check only this topic, and check it strictly even when the catalogue does not call it complete yet
//     --quiet          errors and the summary only        --verbose   every key of a long list instead of the first few
// It reads the site statically (nothing is rendered): content keys used in code, the structure of every topic, references
// inside texts, the catalogue, translations and their safeguard records, Recordings, media credits, vendored files,
// the import rule, third-party URLs, JSON and JavaScript syntax, and whether the search index is up to date.
// A topic that the catalogue does not mark complete is work in progress: its problems are listed as warnings.
// What it cannot decide statically (a key computed at run time) it says so; the page reports a missing key on the
// console, where tools/shots.mjs catches it.
import { execFile } from 'node:child_process';
import { dirname, extname, join, resolve } from 'node:path';
import { spokenStepText } from '../core/fingerprint.js';
import { args, at, exists, importSite, isDir, isFile, languages, list, posix, read, readJson, rel, ROOT, size, SOURCE, walk } from './lib/site.mjs';
import { calls, definitions, elements, enclosingDestructure, enclosingFunction, imports, iterated, keysOf, lex, lineOf, matching, properties, returned } from './lib/scan.mjs';
import {
  blockShape, compareWithEnglish, contentFiles, contentPath, fileState, fingerprint, flatten, isMarkupKey, loadTrack, merge, parseText,
  references, safeguardPath, safeguardState,
} from './lib/texts.mjs';
import { buildIndex, serialise } from './lib/search-index.mjs';

const onlyLang = args.opt('lang', ''), onlyTopic = args.opt('topic', ''), quiet = args.flag('quiet'), verbose = args.flag('verbose');

/* ------------------------------------------------------------------ report */
const found = [];                        // { severity, group, message }
const groups = [];
function scope(group, soft = false) {
  if (!groups.includes(group)) groups.push(group);
  return {
    error: (message) => found.push({ severity: soft ? 'warning' : 'error', group, message }),
    warn: (message) => found.push({ severity: 'warning', group, message }),
  };
}
/** "3 keys: a, b, c" — long lists are cut unless --verbose. */
function some(items, n = 8) {
  const all = [...items];
  return verbose || all.length <= n ? all.join(', ') : `${all.slice(0, n).join(', ')}, … (+${all.length - n} more, --verbose lists all)`;
}
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const quote = (s) => `"${s}"`;

/* ------------------------------------------------------------------ the files of the site */
const OUTSIDE = new Set(['docs', 'tools', 'shots', 'node_modules']);
const siteFiles = walk(ROOT, (path, dir) => {
  const top = path.split('/')[0];
  return path.split('/').some((p) => p.startsWith('.')) || (dir && (OUTSIDE.has(top) || path === 'vendor/three'));
});
const byExt = (...exts) => siteFiles.filter((f) => exts.includes(extname(f).toLowerCase()));
const lexed = new Map();
function source(file) {
  if (!lexed.has(file)) { let lx = null; try { lx = lex(read(file)); } catch { /* unreadable */ } lexed.set(file, lx); }
  return lexed.get(file);
}
const jsonCache = new Map();
/** A JSON file of the site, or null (the syntax pass reports why). */
function json(file) {
  if (!jsonCache.has(file)) { let data = null; try { data = readJson(file); } catch { /* reported by checkSyntax */ } jsonCache.set(file, data); }
  return jsonCache.get(file);
}
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ------------------------------------------------------------------ 9. JSON parses, JavaScript parses */
async function checkSyntax() {
  const R = scope('Files');
  for (const file of byExt('.json')) {
    try { readJson(file); } catch (e) { R.error(e.message); }
  }
  const scripts = byExt('.js', '.mjs');
  const run = (file) => new Promise((done) => execFile(process.execPath, ['--check', file], { windowsHide: true }, (err, _out, stderr) => {
    if (err) { const lines = String(stderr).split(/\r?\n/).filter(Boolean); const what = lines.find((l) => /Error/.test(l)) || 'does not parse'; const where = (lines[0] || '').match(/:(\d+)$/); R.error(`${rel(file)}${where ? `:${where[1]}` : ''}: ${what}`); }
    done();
  }));
  for (let i = 0; i < scripts.length; i += 8) await Promise.all(scripts.slice(i, i + 8).map(run));
}

/* ------------------------------------------------------------------ 4. catalogue */
let catalogue = { categories: [], topics: new Map() };       // topics: id -> { id, complete, category, accent }
async function checkCatalogue() {
  const R = scope('Catalogue');
  let categories = [];
  try { categories = (await importSite(at('catalogue.js'))).categories; } catch (e) { R.error(`catalogue.js cannot be loaded: ${e.message}`); }
  if (!Array.isArray(categories)) { R.error('catalogue.js must export "categories", a list'); categories = []; }
  const texts = json(at('content', SOURCE, 'catalogue.json')) || {};
  const catTexts = texts.categories || {}, topicTexts = texts.topics || {};
  if (categories.length !== 25) R.error(`catalogue.js has ${categories.length} categories; the portal has 25`);
  const seenCat = new Set();
  for (const c of categories) {
    if (seenCat.has(c.id)) R.error(`category id "${c.id}" is used twice`);
    seenCat.add(c.id);
    const t = catTexts[c.id] || {};
    for (const field of ['name', 'blurb']) if (!isText(t[field])) R.error(`content/en/catalogue.json: categories.${c.id}.${field} is missing`);
    if (!Array.isArray(c.topics) || !c.topics.length) { R.warn(`category "${c.id}" has no topics`); continue; }
    for (const t2 of c.topics) {
      if (catalogue.topics.has(t2.id)) R.error(`topic id "${t2.id}" is used twice (in "${catalogue.topics.get(t2.id).category}" and "${c.id}")`);
      catalogue.topics.set(t2.id, { ...t2, category: c.id, accent: t2.accent || c.accent });
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t2.id)) R.error(`topic id "${t2.id}" is not kebab-case`);
      if (!isText((topicTexts[t2.id] || {}).title)) R.error(`content/en/catalogue.json: topics.${t2.id}.title is missing`);
      if (t2.complete && !isText((topicTexts[t2.id] || {}).short)) R.warn(`content/en/catalogue.json: the complete topic "${t2.id}" has no short answer (topics.${t2.id}.short)`);
    }
  }
  catalogue.categories = categories;
  for (const id of Object.keys(catTexts)) if (!seenCat.has(id)) R.error(`content/en/catalogue.json: categories.${id} has texts but catalogue.js has no such category`);
  for (const id of Object.keys(topicTexts)) if (!catalogue.topics.has(id)) R.error(`content/en/catalogue.json: topics.${id} has texts but catalogue.js has no such topic`);
  for (const [id, t] of catalogue.topics) {
    if (t.complete && !isDir(at('topics', id))) R.error(`"${id}" is marked complete but topics/${id}/ does not exist`);
    if (t.complete && !isFile(at('content', SOURCE, 'topics', `${id}.json`))) R.error(`"${id}" is marked complete but content/en/topics/${id}.json does not exist`);
  }
  for (const id of list(at('topics')).filter((d) => isDir(at('topics', d)))) if (!catalogue.topics.has(id)) R.error(`topics/${id}/ exists but catalogue.js does not list "${id}"`);
  for (const f of list(at('content', SOURCE, 'topics')).filter((n) => n.endsWith('.json'))) {
    const id = f.slice(0, -5);
    if (!isDir(at('topics', id))) R.warn(`content/en/topics/${f} has no topics/${id}/ directory`);
  }
}

/* ------------------------------------------------------------------ scenes: which files belong to a level, which keys they use */
const sceneFilesOf = (topicId, n) => list(at('topics', topicId)).filter((f) => new RegExp(`^l${n}(\\D.*)?\\.js$`).test(f)).map((f) => at('topics', topicId, f));

/** A relative import resolved to a file of the site, or null for "three" and other bare specifiers. */
const resolveImport = (from, spec) => (spec.startsWith('.') ? resolve(dirname(from), spec) : null);

/** The scene files of a level and every Asset file they reach through relative imports (the core is not followed). */
function levelFiles(topicId, n) {
  const out = [], queue = sceneFilesOf(topicId, n);
  while (queue.length) {
    const file = queue.shift();
    if (out.includes(file)) continue;
    const lx = source(file);
    if (!lx) continue;
    out.push(file);
    for (const im of imports(lx)) {
      const to = resolveImport(file, im.spec);
      if (to && isFile(to) && (rel(to).startsWith('assets/') || rel(to).startsWith(`topics/${topicId}/`)) && !rel(to).startsWith(`topics/${topicId}/figures/`)) queue.push(to);
    }
  }
  return out;
}

const L_CALL = (name) => `(?<![\\w$.])L\\s*\\.\\s*${name}`;
/**
 * Collects the keys an argument stands for into
 *   use = { exact: Map(key -> where), patterns: [{ re, where }], table: Map(key -> where), dynamic: [where] }.
 * Two common indirections are followed through the files of the level (`all`):
 *   a wrapper   const pinLabel = (key, dx) => L.label(anchor, key)      -> the argument of every call of pinLabel
 *   a table     CITIES = [{ key: 'cityTokyo', … }]; L.t(c.key)           -> every key: '…' of the level's files
 */
function collect(use, lx, range, where, all = [], depth = 0) {
  const k = keysOf(lx, range.a, range.b);
  for (const key of k.exact) if (!use.exact.has(key)) use.exact.set(key, where);
  for (const re of k.patterns) use.patterns.push({ re, where });
  if (!k.dynamic) return;
  const text = lx.src.slice(range.a, range.b).trim(), nameOf = (other) => other.name;
  /** every `prop: 'literal'` of the level's files is a candidate key */
  const fromTable = (prop) => {
    let n = 0;
    for (const other of all) for (const p of properties(other.lx, 0, other.lx.src.length, prop)) {
      for (const key of keysOf(other.lx, p.a, p.b).exact) { if (!use.table.has(key)) use.table.set(key, `${nameOf(other)}:${p.line}, read as ${text} at ${where}`); n++; }
    }
    return n;
  };
  if (depth < 4 && /^[A-Za-z_$][\w$]*$/.test(text)) {
    const fn = enclosingFunction(lx, range.a, text), des = enclosingDestructure(lx, range.a, text);
    if (des && (!fn || des.head > fn.at)) {
      if (des.kind === 'object' && fromTable(des.prop)) return;
      const arr = des.kind === 'array' ? iterated(lx, des.head, all) : null;
      if (arr) {
        let n = 0;
        const file = (all.find((o) => o.lx === arr.lx) || {}).name || where;
        for (const el of elements(arr.lx, arr.a, arr.b)) {
          if (arr.lx.blank[el.a] !== '[') continue;
          const inner = elements(arr.lx, el.a, el.b);
          if (inner.length > des.position) { collect(use, arr.lx, inner[des.position], `${file}:${lineOf(arr.lx.src, el.a)}`, all, depth + 1); n++; }
        }
        if (n) return;
      }
    } else if (fn) {
      let n = 0;
      for (const other of all) for (const c of calls(other.lx, `(?<![\\w$.])${escapeRe(fn.name)}`)) {
        if (/function\s*\*?\s*$/.test(other.lx.blank.slice(Math.max(0, c.index - 12), c.index)) || c.args.length <= fn.position) continue;
        collect(use, other.lx, c.args[fn.position], `${nameOf(other)}:${c.line}`, all, depth + 1); n++;
      }
      if (n) return;
    }
  }
  const member = /^[A-Za-z_$][\w$]*\??\.([A-Za-z_$][\w$]*)$/.exec(text);
  if (member && fromTable(member[1])) return;
  const call = depth < 4 ? /^([A-Za-z_$][\w$]*)\s*\(/.exec(text) : null;
  if (call && matching(lx.blank, range.a + lx.src.slice(range.a).indexOf('(')) === range.a + lx.src.slice(range.a, range.b).trimEnd().length - 1) {
    let n = 0;
    for (const other of all) for (const r of returned(other.lx, call[1])) { collect(use, other.lx, r, `${nameOf(other)}:${lineOf(other.lx.src, r.a)}`, all, depth + 1); n++; }
    if (n) return;
  }
  use.dynamic.push(`${where} (${text.slice(0, 40)})`);
}
const newUse = () => ({ exact: new Map(), patterns: [], table: new Map(), dynamic: [] });

function scanLevel(files) {
  const labels = newUse(), strings = newUse(), loose = new Map(), media = [], literals = new Set();
  let code = '', controls = 0;
  const all = files.map((file) => ({ lx: source(file), name: rel(file) })).filter((f) => f.lx);
  for (const { lx, name } of all) {
    code += lx.code + '\n';
    for (const s of lx.strings) literals.add(s);
    for (const c of calls(lx, L_CALL('label'))) if (c.args.length >= 2) collect(labels, lx, c.args[1], `${name}:${c.line}`, all);
    for (const c of calls(lx, L_CALL('t'))) if (c.args.length) collect(strings, lx, c.args[0], `${name}:${c.line}`, all);
    for (const c of calls(lx, L_CALL('media'))) if (c.args.length) { const k = keysOf(lx, c.args[0].a, c.args[0].b); for (const f of k.exact) media.push({ file: f, where: `${name}:${c.line}` }); }
    const inside = [];
    for (const c of calls(lx, L_CALL('(?:control|readout)'))) {
      if (/control\s*\($/.test(lx.blank.slice(c.index, c.open + 1))) controls++;
      inside.push([c.open, c.close]);
      if (!c.args.length) continue;
      const a = c.args[0], text = lx.blank.slice(a.a, a.b).trim();
      if (!text.startsWith('{')) { strings.dynamic.push(`${name}:${c.line} (the spec is not written out in the call)`); continue; }
      for (const p of properties(lx, a.a, a.b, 'label')) collect(strings, lx, p, `${name}:${p.line}`, all);
    }
    // "label: 'key'" written outside the call (a table of options, a spec kept in a constant)
    for (const p of properties(lx, 0, lx.src.length, 'label')) {
      if (inside.some(([s, e]) => p.a > s && p.a < e)) continue;
      const k = keysOf(lx, p.a, p.b);
      for (const key of k.exact) if (!loose.has(key)) loose.set(key, `${name}:${p.line}`);
    }
  }
  return { labels, strings, loose, media, literals, code, controls };
}

/** Compares the keys used in code with the English keys of one kind (labels, strings, a figure's texts). */
function checkKeys(R, use, english, path, { literals = new Set(), code = '', reserved = [], what = 'key' } = {}) {
  const have = new Set(Object.keys(english || {}).filter((k) => typeof english[k] === 'string')), used = new Set(reserved);
  for (const [key, where] of use.exact) {
    if (have.has(key)) used.add(key); else R.error(`${where}: ${what} "${key}" is not in ${path}`);
  }
  for (const { re, where } of use.patterns) {
    const hits = [...have].filter((k) => re.test(k));
    if (hits.length) hits.forEach((k) => used.add(k)); else R.error(`${where}: no key of ${path} matches ${re.template}`);
  }
  for (const [key, where] of use.table || []) {
    if (have.has(key)) used.add(key); else R.warn(`${where}: "${key}" is not in ${path} (ignore this if it is not used as ${what})`);
  }
  if (use.dynamic.length) R.warn(`${path}: ${count(use.dynamic.length, 'key is', 'keys are')} computed at run time and cannot be checked here: ${some(use.dynamic, 4)}`);
  const unused = [...have].filter((k) => !used.has(k) && !literals.has(k) && !(use.dynamic.length && new RegExp(`(?<![\\w$])${escapeRe(k)}(?![\\w$])`).test(code)));
  if (unused.length) R.warn(`${path}: ${count(unused.length, 'key')} no code uses: ${some(unused)}`);
}

/** The source of the step object `{ id: '<step>', … }` in a scene file, or null. */
function stepObject(lx, stepId) {
  const m = new RegExp(`(?<![\\w$])id\\s*:\\s*(['"\`])${escapeRe(stepId)}\\1`).exec(lx.code);
  if (!m) return null;
  let depth = 0, open = -1;
  for (let i = m.index - 1; i >= 0; i--) {
    const c = lx.blank[i];
    if (')]}'.includes(c)) depth++;
    else if ('([{'.includes(c)) { if (depth === 0) { open = i; break; } depth--; }
  }
  const close = open >= 0 ? matching(lx.blank, open) : -1;
  return { line: lineOf(lx.src, m.index), text: close > 0 ? lx.code.slice(open, close + 1) : '' };
}

const WORDS = new Set(['enter', 'id', 'cam', 'if', 'for', 'while', 'switch', 'return', 'function', 'const', 'let', 'var', 'new', 'L', 'Math', 'true', 'false', 'null', 'undefined']);
/** Does this piece of scene code create a Simulation control, itself or through the helpers it calls? */
function reachesControl(text, lexes, seen = new Set(), depth = 0) {
  if (/(?<![\w$.])L\s*\.\s*control\s*\(/.test(text)) return true;
  if (depth > 5) return false;
  for (const m of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)(?!\s*:)/g)) {
    const name = m[1];
    if (WORDS.has(name) || seen.has(name)) continue;
    seen.add(name);
    const body = lexes.map((lx) => definitions(lx, name, { members: false })).join('\n');
    if (body && reachesControl(body, lexes, seen, depth + 1)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ 1–3, 7. one topic */
const topicData = new Map();             // id -> topic.js default export (for translations, recordings)
async function checkTopic(id) {
  const entry = catalogue.topics.get(id), soft = !(entry && entry.complete) && onlyTopic !== id;
  const title = `Topic ${id}${soft ? ' (not marked complete: its problems are warnings)' : ''}`;
  const S = scope(`${title} · structure`, soft);
  const dir = at('topics', id);
  let topic;
  try { topic = (await importSite(join(dir, 'topic.js'))).default; } catch (e) { S.error(`topics/${id}/topic.js cannot be loaded: ${e.message.split('\n')[0]}`); return; }
  if (!topic || typeof topic !== 'object') { S.error(`topics/${id}/topic.js has no default export`); return; }
  topicData.set(id, topic);
  const texts = json(at('content', SOURCE, 'topics', `${id}.json`));
  if (!texts) { S.error(`content/en/topics/${id}.json is missing or does not parse`); return; }
  const glossaryFile = json(at('content', SOURCE, 'glossary.json')), glossary = (glossaryFile || {}).terms || {};
  const knownTerm = (term) => !glossaryFile || !!glossary[term];          // a glossary that does not parse is one error, not one per link

  /* --- topic.js --- */
  if (topic.id !== id) S.error(`topic.js: id is "${topic.id}", the directory is "${id}"`);
  if (entry && topic.category !== entry.category) S.error(`topic.js: category is "${topic.category}", catalogue.js lists the topic under "${entry.category}"`);
  if (entry && topic.accent && entry.accent && String(topic.accent).toLowerCase() !== String(entry.accent).toLowerCase()) S.warn(`topic.js: accent ${topic.accent} differs from the catalogue's ${entry.accent}`);
  for (const field of ['title', 'short']) if (!isText(texts[field])) S.error(`content: "${field}" is missing`);
  const catTexts = ((json(at('content', SOURCE, 'catalogue.json')) || {}).topics || {})[id] || {};
  for (const field of ['title', 'short']) if (isText(catTexts[field]) && isText(texts[field]) && catTexts[field] !== texts[field]) S.warn(`"${field}" differs between content/en/catalogue.json and content/en/topics/${id}.json`);
  if (!Array.isArray(topic.related) || !topic.related.length) S.error('topic.js: no related topics');
  for (const r of topic.related || []) {
    if (r === id) S.error('topic.js: the topic lists itself as related');
    else if (!catalogue.topics.has(r)) S.error(`topic.js: related topic "${r}" is not in the catalogue`);
  }
  for (const key of Object.keys(flatten(texts))) if (key.split('.').some((p) => p === '')) S.error(`content: key "${key}" has an empty part`);
  const dotted = [];
  (function findDots(o, path) { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k.includes('.')) dotted.push(`${path}${k}`); findDots(v, `${path}${k}.`); } })(texts, '');
  if (dotted.length) S.error(`content: a key must not contain a dot (keys are addressed as "a.b.c"): ${some(dotted)}`);

  /* --- levels: steps, scene, quiz, article, simulation --- */
  const used = { terms: new Set(), figures: new Map(), sources: new Set() };      // figures: id -> Set of levels
  const R = scope(`${title} · references in texts`, soft);
  const sources = json(join(dir, 'sources.json')), sourceById = new Map();
  if (!sources || !Array.isArray(sources.sources)) S.error(`topics/${id}/sources.json is missing or has no "sources" list`);
  else for (const s of sources.sources) {
    if (sourceById.has(s.id)) S.error(`sources.json: source id "${s.id}" is used twice`);
    sourceById.set(s.id, s);
    if (!isText(s.title)) S.error(`sources.json: source "${s.id}" has no title`);
    if (!Array.isArray(s.levels) || !s.levels.length) S.error(`sources.json: source "${s.id}" lists no level`);
  }
  if (sourceById.size === 0 && sources) S.error('sources.json: a topic needs sources');

  for (const n of [1, 2, 3]) {
    const def = (topic.levels || {})[n], t = (texts.levels || {})[n];
    if (!def) { S.error(`topic.js: level ${n} is missing`); continue; }
    if (!t) { S.error(`content: levels.${n} is missing`); continue; }
    const steps = Array.isArray(def.steps) ? def.steps : [];
    if (!steps.length) S.error(`topic.js: level ${n} has no steps`);
    if (new Set(steps).size !== steps.length) S.error(`topic.js: level ${n} lists a step twice`);
    const files = levelFiles(id, n), scenes = sceneFilesOf(id, n), sceneLexes = scenes.map(source).filter(Boolean);
    if (!isFile(join(dir, `l${n}.js`))) S.error(`topics/${id}/l${n}.js is missing`);

    // steps: texts and a scene step
    const absent = [], unconfirmed = [];
    for (const step of steps) {
      const st = (t.steps || {})[step];
      if (!st) S.error(`level ${n}: step "${step}" has no texts (levels.${n}.steps.${step})`);
      else for (const field of ['title', 'text', 'alt', 'deep']) if (!isText(st[field])) S.error(`level ${n}: step "${step}" has no "${field}"`);
      if (sceneLexes.length && !sceneLexes.some((lx) => stepObject(lx, step))) (sceneLexes.some((lx) => lx.strings.includes(step)) ? unconfirmed : absent).push(step);
    }
    const inFiles = scenes.map(rel).join(', ');
    if (absent.length) S.error(`level ${n}: no scene step with id: '…' for ${some(absent.map(quote))} in ${inFiles}`);
    if (unconfirmed.length) S.warn(`level ${n}: ${count(unconfirmed.length, 'step is', 'steps are')} named in ${inFiles} only as a string, not as id: '…', so the scene step could not be confirmed: ${some(unconfirmed)}`);
    const extraSteps = Object.keys(t.steps || {}).filter((s) => !steps.includes(s));
    if (extraSteps.length) S.warn(`level ${n}: texts for steps that topic.js does not list: ${some(extraSteps)}`);

    // article
    for (const field of ['title', 'lead', 'body']) if (!isText((t.article || {})[field])) S.error(`level ${n}: the article has no "${field}" (levels.${n}.article.${field})`);

    // quiz
    const quiz = Array.isArray(def.quiz) ? def.quiz : [];
    if (!quiz.length) S.error(`topic.js: level ${n} has no quiz`);
    const qids = new Set();
    for (const q of quiz) {
      if (qids.has(q.id)) S.error(`level ${n}: quiz question "${q.id}" is listed twice`);
      qids.add(q.id);
      const qt = (t.quiz || {})[q.id], at2 = `level ${n}: quiz question "${q.id}"`;
      if (!qt) { S.error(`${at2} has no texts (levels.${n}.quiz.${q.id})`); continue; }
      if (!isText(qt.q)) S.error(`${at2} has no "q"`);
      if (q.type === 'choice') {
        const options = Array.isArray(qt.options) ? qt.options : [];
        if (options.length < 2) S.error(`${at2} needs at least two "options"`);
        options.forEach((o, i) => { if (!isText(o)) S.error(`${at2}: option ${i + 1} is empty`); });
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= options.length) S.error(`${at2}: the answer index ${q.answer} is outside the ${options.length} options`);
        if (!isText(qt.explain)) S.error(`${at2} has no "explain"`);
      } else if (q.type === 'tap') {
        const targets = Array.isArray(q.targets) ? q.targets : [];
        if (targets.length < 2) S.error(`${at2} needs at least two targets`);
        for (const target of targets) if (!isText((qt.targets || {})[target])) S.error(`${at2}: target "${target}" has no name (targets.${target})`);
        if (!targets.includes(q.answer)) S.error(`${at2}: the answer "${q.answer}" is not one of its targets`);
        for (const field of ['right', 'wrong']) if (!isText(qt[field])) S.error(`${at2} has no "${field}"`);
        const extra = Object.keys(qt.targets || {}).filter((k) => !targets.includes(k));
        if (extra.length) S.warn(`${at2}: texts for targets that topic.js does not list: ${some(extra)}`);
      } else if (q.type === 'estimate') {
        for (const field of ['unit', 'explain']) if (!isText(qt[field])) S.error(`${at2} has no "${field}"`);
        for (const field of ['answer', 'min', 'max', 'step', 'tolerance']) if (typeof q[field] !== 'number') S.error(`${at2}: topic.js gives no number for "${field}"`);
        if (typeof q.answer === 'number' && (q.answer < q.min || q.answer > q.max)) S.error(`${at2}: the answer ${q.answer} is outside ${q.min}…${q.max}`);
      } else S.error(`${at2}: unknown type "${q.type}" (tap, choice or estimate)`);
    }
    const extraQuiz = Object.keys(t.quiz || {}).filter((q) => !qids.has(q));
    if (extraQuiz.length) S.warn(`level ${n}: texts for quiz questions that topic.js does not list: ${some(extraQuiz)}`);
    const types = quiz.map((q) => q.type);
    if (n === 1 && (quiz.length < 2 || quiz.length > 3 || types.some((x) => x !== 'tap'))) S.warn(`level 1: the quiz should have 2–3 "tap" questions (it has ${quiz.length}: ${types.join(', ')})`);
    if (n === 2 && (quiz.length < 4 || quiz.length > 5)) S.warn(`level 2: the quiz should have 4–5 questions (it has ${quiz.length})`);
    if (n === 3 && (quiz.length !== 5 || types.filter((x) => x === 'estimate').length !== 1)) S.warn(`level 3: the quiz should have 5 questions, one of them an "estimate" (it has ${quiz.length}, ${types.filter((x) => x === 'estimate').length} estimate)`);

    // simulations
    const sims = Array.isArray(def.simulations) ? def.simulations : [];
    if (n === 3 && !sims.length) S.error('level 3 needs at least one Simulation step (topic.js: levels.3.simulations)');
    const allLexes = files.map(source).filter(Boolean);
    const anyControl = allLexes.some((lx) => /(?<![\w$.])L\s*\.\s*control\s*\(/.test(lx.blank));
    if (sims.length && !anyControl) S.error(`level ${n}: topic.js names the Simulation ${count(sims.length, 'step')} ${some(sims.map(quote))}, but the level's scene code never calls L.control(`);
    for (const sim of sims) {
      if (!steps.includes(sim)) { S.error(`level ${n}: the Simulation "${sim}" is not one of the level's steps`); continue; }
      if (!anyControl) continue;
      const obj = sceneLexes.map((lx) => stepObject(lx, sim)).find(Boolean);
      if (!obj) S.warn(`level ${n}: could not find the scene code of the Simulation step "${sim}" to confirm that it calls L.control(`);
      else if (!reachesControl(obj.text, allLexes)) S.warn(`level ${n}: the scene code of the Simulation step "${sim}" does not seem to call L.control( (looked into the helpers it calls)`);
    }

    // 1. keys used in scene code
    if (files.length) {
      const K = scope(`${title} · keys used in code`, soft), scan = scanLevel(files);
      for (const [key, where] of scan.loose) {
        if (typeof (t.strings || {})[key] === 'string') { if (!scan.strings.exact.has(key)) scan.strings.exact.set(key, where); } else K.warn(`${where}: label: '${key}' is not a key of levels.${n}.strings (ignore this if it is not a control label)`);
      }
      checkKeys(K, scan.labels, t.labels, `levels.${n}.labels`, { literals: scan.literals, code: scan.code, what: 'the Label key' });
      checkKeys(K, scan.strings, t.strings, `levels.${n}.strings`, { literals: scan.literals, code: scan.code, what: 'the string key' });
      for (const m of scan.media) {
        if (n !== 3) K.error(`${m.where}: L.media('${m.file}') at level ${n}: third-party media are allowed at level 3 only`);
        else if (!isFile(join(dir, 'media', m.file))) K.error(`${m.where}: topics/${id}/media/${m.file} does not exist`);
      }
      if (n !== 3 && /(?<![\w$.])L\s*\.\s*media\s*\(/.test(scan.code) && !scan.media.length) K.error(`level ${n} calls L.media(: third-party media are allowed at level 3 only`);
    }

    // 3. references inside the level's texts
    for (const [key, text] of Object.entries(flatten(t))) {
      const full = `levels.${n}.${key}`, refs = references(text), markup = isMarkupKey(`topics/${id}.json`, full);
      if (!markup && (refs.terms.length || refs.figures.length || refs.sources.length)) {
        if (n === 1 && refs.terms.length && /^steps\.[^.]+\.(title|text|alt|say)$/.test(key)) R.error(`${full}: level 1 step texts must not link to the Glossary ([[${refs.terms[0]}|…]])`);
        else R.error(`${full}: markup ([[…]], {{fig:…}}, [^…]) is rendered only in "deep" texts and article bodies; here it would be shown as it is written`);
        continue;
      }
      if (!markup) continue;
      for (const term of refs.terms) {
        used.terms.add(term);
        if (!knownTerm(term)) R.error(`${full}: [[${term}|…]] is not a term of content/en/glossary.json`);
        else if (!(topic.glossary || []).includes(term)) R.error(`${full}: [[${term}|…]] is not listed in the "glossary" of topic.js`);
      }
      for (const fig of refs.figures) {
        if (!used.figures.has(fig)) used.figures.set(fig, new Set());
        used.figures.get(fig).add(n);
        if (!(topic.figures || []).includes(fig)) R.error(`${full}: {{fig:${fig}}} is not listed in the "figures" of topic.js`);
      }
      for (const m of text.matchAll(/\{\{fig:[\w-]+\}\}/g)) {
        const before = text.slice(0, m.index).split('\n').pop(), after = text.slice(m.index + m[0].length).split('\n')[0];
        if (before.trim() || after.trim()) R.error(`${full}: ${m[0]} must stand on a line of its own`);
      }
      for (const src of refs.sources) {
        used.sources.add(src);
        const s = sourceById.get(src);
        if (!s) R.error(`${full}: [^${src}] is not a source of topics/${id}/sources.json`);
        else if (!(s.levels || []).includes(n)) R.error(`${full}: [^${src}] is cited at level ${n}, but the source lists only level${(s.levels || []).length === 1 ? '' : 's'} ${(s.levels || []).join(', ')}`);
      }
    }
    for (const kind of ['labels', 'strings']) for (const [key, text] of Object.entries(t[kind] || {})) {
      if (typeof text !== 'string') continue;
      const p = parseText(text);
      for (const e of p.errors) R.error(`levels.${n}.${kind}.${key}: ${e}`);
    }
  }

  /* --- glossary terms and figures of the topic --- */
  for (const term of topic.glossary || []) {
    if (!knownTerm(term)) R.error(`topic.js lists the Glossary term "${term}", which content/en/glossary.json does not have`);
    else if (!used.terms.has(term)) R.warn(`topic.js lists the Glossary term "${term}", but no text of the topic links to it`);
  }
  const F = scope(`${title} · figures`, soft), figDir = join(dir, 'figures'), figTexts = texts.figures || {};
  for (const fig of topic.figures || []) {
    const file = join(figDir, `${fig}.js`), ft = figTexts[fig];
    if (!isFile(file)) F.error(`figure "${fig}" is listed in topic.js but topics/${id}/figures/${fig}.js does not exist`);
    if (!ft) F.error(`figure "${fig}" has no texts (figures.${fig})`);
    else for (const field of ['caption', 'alt']) if (!isText(ft[field])) F.error(`figure "${fig}" has no "${field}" (figures.${fig}.${field})`);
    if (!used.figures.has(fig)) F.warn(`figure "${fig}" is listed in topic.js but no text shows it ({{fig:${fig}}})`);
    const lx = isFile(file) ? source(file) : null;
    if (!lx || !ft) continue;
    const param = (/export\s+default\s+(?:async\s+)?function\s*[\w$]*\s*\(\s*([A-Za-z_$][\w$]*)/.exec(lx.code) || /export\s+default\s+(?:async\s+)?\(?\s*([A-Za-z_$][\w$]*)\s*\)?\s*=>/.exec(lx.code) || [])[1] || 'f';
    const use = newUse(), name = rel(file), callee = (m) => `(?<![\\w$.])${escapeRe(param)}\\s*\\.\\s*${m}`, all = [{ lx, name }];
    for (const c of calls(lx, callee('text'))) {
      if (c.args.length < 3) continue;
      if (c.args[3] && properties(lx, c.args[3].a, c.args[3].b, 'raw').length) continue;        // { raw: 'ready text' } replaces the key
      collect(use, lx, c.args[2], `${name}:${c.line}`, all);
    }
    for (const c of calls(lx, callee('(?:t|measure)'))) if (c.args.length) collect(use, lx, c.args[0], `${name}:${c.line}`, all);
    checkKeys(F, use, ft, `figures.${fig}`, { literals: new Set(lx.strings), code: lx.code, reserved: ['caption', 'alt'], what: 'the figure key' });
    for (const [key, text] of Object.entries(ft)) if (typeof text === 'string') for (const e of parseText(text).errors) F.error(`figures.${fig}.${key}: ${e}`);
  }
  for (const f of list(figDir).filter((n) => n.endsWith('.js') && !n.startsWith('_'))) if (!(topic.figures || []).includes(f.slice(0, -3))) F.warn(`topics/${id}/figures/${f} is not listed in the "figures" of topic.js`);
  for (const fig of Object.keys(figTexts)) if (!(topic.figures || []).includes(fig)) F.warn(`figures.${fig} has texts but topic.js does not list the figure`);
  for (const s of sourceById.values()) for (const lv of s.levels || []) if (![1, 2, 3].includes(lv)) S.error(`sources.json: source "${s.id}" lists level ${lv}`);

  /* --- 7. media --- */
  const M = scope(`${title} · media`, soft), mediaDir = join(dir, 'media');
  if (isDir(mediaDir)) {
    const files = walk(mediaDir).map((f) => posix(f.slice(mediaDir.length + 1))).filter((f) => f !== 'credits.json');
    const credits = json(join(mediaDir, 'credits.json')), listed = new Map();
    if (files.length && (!credits || !Array.isArray(credits.files))) M.error(`topics/${id}/media/credits.json is missing or has no "files" list`);
    for (const c of (credits && credits.files) || []) {
      if (listed.has(c.file)) M.error(`credits.json lists "${c.file}" twice`);
      listed.set(c.file, c);
      if (!files.includes(c.file)) M.error(`credits.json lists "${c.file}", which is not in topics/${id}/media/`);
      const lacking = ['origin', 'author', 'licence', 'retrieved'].filter((k) => !isText(c[k]));
      if (lacking.length) M.error(`credits.json: "${c.file}" has no ${lacking.join(', ')}`);
      if (isText(c.retrieved) && !/^\d{4}-\d{2}-\d{2}$/.test(c.retrieved)) M.warn(`credits.json: "${c.file}": "retrieved" should be a date written as YYYY-MM-DD`);
      if (c.source && !sourceById.has(c.source)) M.error(`credits.json: "${c.file}" names the source "${c.source}", which sources.json does not have`);
    }
    for (const f of files) if (!listed.has(f)) M.error(`topics/${id}/media/${f} is not listed in credits.json (origin, author, licence, retrieved)`);
    const total = files.reduce((sum, f) => sum + size(join(mediaDir, f)), 0);
    if (total > 5 * 1024 * 1024) M.warn(`topics/${id}/media/ holds ${(total / 1048576).toFixed(2)} MB; the budget is 5 MB per topic`);
  }
}

/* ------------------------------------------------------------------ 1. interface keys used by the core */
function checkUiKeys() {
  const R = scope('Interface texts (content/en/ui.json)');
  const ui = json(at('content', SOURCE, 'ui.json'));
  if (!ui) return;
  const flat = flatten(ui), have = new Set(Object.keys(flat)), used = new Set(), literals = new Set();
  const files = [...list(at('core')).filter((f) => f.endsWith('.js')).map((f) => at('core', f)), ...list(ROOT).filter((f) => f.endsWith('.js')).map((f) => at(f))];
  for (const file of files) {
    const lx = source(file);
    if (!lx) continue;
    for (const s of lx.strings) literals.add(s);
    for (const c of calls(lx, '(?<![\\w$.])ui')) {
      if (!c.args.length || /function\s*$/.test(lx.blank.slice(Math.max(0, c.index - 12), c.index))) continue;
      const k = keysOf(lx, c.args[0].a, c.args[0].b), where = `${rel(file)}:${c.line}`;
      for (const key of k.exact) {
        if (have.has(key)) used.add(key);
        else R.error(`${where}: ui('${key}') ${Object.keys(flat).some((x) => x.startsWith(`${key}.`)) ? 'names a group, not a text' : 'is not in content/en/ui.json'}`);
      }
      for (const re of k.patterns) {
        // `level.${n}.name`: the obvious expansion is n = 1, 2, 3
        const text = re.template, one = re.holes === 1 && text.startsWith('`');
        const expanded = one ? [1, 2, 3].map((n) => text.slice(1, -1).replace(/\$\{[^}]*\}/, String(n))) : [];
        if (one && expanded.some((key) => have.has(key))) {
          for (const key of expanded) { if (have.has(key)) used.add(key); else R.error(`${where}: ui(${text}) needs "${key}", which is not in content/en/ui.json`); }
        } else for (const key of have) if (re.test(key)) used.add(key);
      }
    }
  }
  const unused = [...have].filter((k) => !used.has(k) && !literals.has(k));
  if (unused.length) R.warn(`${count(unused.length, 'key')} of ui.json that no code in core/ uses: ${some(unused)}`);
  for (const [key, text] of Object.entries(flat)) for (const e of parseText(text).errors) R.error(`ui.json: ${key}: ${e}`);
}

/* ------------------------------------------------------------------ glossary */
function checkGlossary() {
  const R = scope('Glossary (content/en/glossary.json)');
  const g = json(at('content', SOURCE, 'glossary.json'));
  if (!g || !g.terms || typeof g.terms !== 'object') { R.error('content/en/glossary.json has no "terms"'); return; }
  const usedBy = new Set();
  for (const t of topicData.values()) for (const id of t.glossary || []) usedBy.add(id);
  for (const [id, term] of Object.entries(g.terms)) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) R.error(`term id "${id}" is not kebab-case`);
    for (const field of ['term', 'l2', 'l3']) if (!isText(term[field])) R.error(`terms.${id}.${field} is missing (a term has a level 2 and a level 3 definition)`);
    for (const field of ['l2', 'l3']) { const r = references(term[field]); if (r.terms.length || r.figures.length || r.sources.length) R.error(`terms.${id}.${field}: a definition is plain text; markup would be shown as it is written`); }
    if (!onlyTopic && !usedBy.has(id)) R.warn(`term "${id}" is not listed in the glossary of any topic`);
  }
}

/* ------------------------------------------------------------------ 8. import rule, styles, third-party URLs */
function checkImports() {
  const R = scope('Imports');
  for (const file of byExt('.js', '.mjs')) {
    const lx = source(file), from = rel(file);
    if (!lx) continue;
    const scene = /^topics\/([^/]+)\/l(\d)[^/]*\.js$/.exec(from), asset = /^assets\/l(\d)\//.exec(from), shared = from.startsWith('assets/shared/');
    const n = scene ? scene[2] : asset ? asset[1] : null;
    for (const im of imports(lx)) {
      const where = `${from}:${im.line}`, spec = im.spec;
      if (/^[a-z][a-z0-9+.-]*:/i.test(spec) || spec.startsWith('/')) { R.error(`${where}: imports "${spec}": only relative paths and "three" are allowed`); continue; }
      if (!spec.startsWith('.')) {
        if (spec !== 'three' && !spec.startsWith('three/addons/')) R.error(`${where}: imports "${spec}": the import map knows only "three" and "three/addons/"`);
        continue;
      }
      const to = resolveImport(file, spec), target = rel(to);
      if (target.startsWith('..')) { R.error(`${where}: imports "${spec}", which is outside the site`); continue; }
      if (!isFile(to)) { R.error(`${where}: imports "${spec}", but ${target} does not exist`); continue; }
      if (target.startsWith('styles/') && !from.startsWith('core/') && !from.startsWith('styles/')) R.error(`${where}: imports ${target}: only core/ may import from styles/`);
      if (n) {
        const ok = target.startsWith(`assets/l${n}/`) || target.startsWith('assets/shared/') || target.startsWith('core/')
          || (scene && new RegExp(`^topics/${escapeRe(scene[1])}/l${n}[^/]*\\.js$`).test(target));
        if (!ok) R.error(`${where}: ${scene ? 'a level ' + n + ' scene' : 'an Asset of level ' + n} imports ${target}; allowed are assets/l${n}/, assets/shared/, core/ and three${scene ? ' (and the other scene files of the same level)' : ''}`);
      } else if (shared) {
        if (!(target.startsWith('assets/shared/') || target.startsWith('core/'))) R.error(`${where}: assets/shared/ is look-neutral and imports only from assets/shared/, core/ and three, not ${target}`);
      }
    }
  }
}

function checkUrls() {
  const R = scope('Third-party URLs');
  const ALLOWED_FILES = new Set(['sources.json', 'credits.json', 'fonts.json']);
  for (const file of byExt('.html', '.css', '.js', '.mjs', '.json')) {
    const name = rel(file), base = name.split('/').pop();
    if (ALLOWED_FILES.has(base) || name.startsWith('content/')) continue;           // references, credits, and texts the reader reads
    let text;
    try { text = read(file); } catch { continue; }
    if (/\.m?js$/.test(base)) { const lx = source(file); if (lx) text = lx.code; }
    else if (base.endsWith('.css')) text = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
    else if (base.endsWith('.html')) text = text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
    for (const m of text.matchAll(/(?:https?:)?\/\/[a-z0-9][a-z0-9.-]*\.[a-z]{2,}[^\s'"`)<>]*/gi)) {
      const url = m[0], before = text.slice(Math.max(0, m.index - 48), m.index);
      if (!/^https?:/i.test(url) && !/(?:src|href|url\()\s*[=:]?\s*["'(]?\s*$/i.test(before)) continue;      // "//" that is not a protocol-relative address
      if (/^https?:\/\/www\.w3\.org\//i.test(url)) continue;                           // XML namespaces are names, never requested
      if (/\bhref\s*[=:]\s*["'`]?\s*$/i.test(before) && !/<link\b[^>]*$/i.test(before)) continue;     // a link the reader clicks
      R.warn(`${name}:${lineOf(text, m.index)}: ${url.slice(0, 90)} — the site must not request anything from another host at run time`);
    }
  }
}

/* ------------------------------------------------------------------ 7. vendor and fonts */
function parseRanges(spec) {
  return String(spec || '').split(',').map((r) => r.trim().replace(/^U\+/i, '')).filter(Boolean).map((r) => {
    const [a, b] = r.split('-'); return [parseInt(a, 16), parseInt(b || a, 16)];
  });
}
function checkVendorAndFonts() {
  const V = scope('Vendored code (vendor/)');
  const credits = json(at('vendor', 'credits.json'));
  if (!credits || !Array.isArray(credits.code)) V.error('vendor/credits.json is missing or has no "code" list');
  const entries = (credits && credits.code) || [];
  for (const c of entries) {
    const dir = posix(c.directory || '').replace(/\/$/, '');
    const lacking = ['name', 'version', 'origin', 'author', 'licence', 'retrieved'].filter((k) => !isText(c[k]));
    if (lacking.length) V.error(`vendor/credits.json: "${c.name || dir}" has no ${lacking.join(', ')}`);
    if (!dir || !isDir(at(...dir.split('/')))) V.error(`vendor/credits.json: the directory "${c.directory}" does not exist`);
    else if (!list(at(...dir.split('/'))).some((f) => /^LICEN[CS]E/i.test(f))) V.error(`${dir}/ has no LICENSE file`);
  }
  for (const name of list(at('vendor'))) {
    if (name === 'credits.json' || (isDir(at('vendor', name)) && !walk(at('vendor', name)).length)) continue;   /* an empty directory holds no code */
    if (!entries.some((c) => posix(c.directory || '').replace(/\/$/, '') === `vendor/${name}`)) V.error(`vendor/${name} is not covered by vendor/credits.json`);
  }

  const F = scope('Fonts (fonts/)');
  const reg = json(at('fonts', 'fonts.json'));
  if (!reg || !reg.families || !reg.subsets) { F.error('fonts/fonts.json is missing or has no "families" and "subsets"'); return null; }
  const dirs = new Map();
  for (const [family, f] of Object.entries(reg.families)) {
    const lacking = ['dir', 'weight', 'author', 'licence', 'origin', 'retrieved'].filter((k) => !isText(f[k]));
    if (lacking.length) F.error(`fonts.json: "${family}" has no ${lacking.join(', ')}`);
    if (!Array.isArray(f.styles) || !f.styles.length || !Array.isArray(f.subsets) || !f.subsets.length) { F.error(`fonts.json: "${family}" needs "styles" and "subsets"`); continue; }
    dirs.set(f.dir, family);
    if (!isDir(at('fonts', f.dir))) { F.error(`fonts.json: "${family}": fonts/${f.dir}/ does not exist`); continue; }
    if (!list(at('fonts', f.dir)).some((n) => /^LICEN[CS]E/i.test(n))) F.error(`fonts/${f.dir}/ has no LICENSE file`);
    const expected = new Set();
    for (const sub of f.subsets) {
      if (!reg.subsets[sub]) F.error(`fonts.json: "${family}" names the subset "${sub}", which has no unicode range`);
      for (const style of f.styles) { const file = `${f.dir}-${sub}-wght-${style}.woff2`; expected.add(file); if (!isFile(at('fonts', f.dir, file))) F.error(`fonts/${f.dir}/${file} is missing ("${family}", subset ${sub}, ${style})`); }
    }
    for (const n of list(at('fonts', f.dir))) if (!expected.has(n) && !/^LICEN[CS]E/i.test(n)) F.error(`fonts/${f.dir}/${n} is not covered by fonts.json`);
  }
  for (const name of list(at('fonts'))) if (name !== 'fonts.json' && !dirs.has(name)) F.error(`fonts/${name} is not covered by fonts.json`);
  return reg;
}

/* ------------------------------------------------------------------ 5. languages: settings, fonts, translations, safeguard */
/** The font roles in which a text is shown (see core/ui.css): l1, l2, l3 = interface font of a level, reading, brand. */
function rolesOf(file, key, figureLevels) {
  const ALL = ['l1', 'l2', 'l3'], p = key.split('.');
  if (file === 'ui.json') return key === 'brand' ? [...ALL, 'brand'] : ALL;
  if (file === 'catalogue.json') return ALL;
  if (file === 'glossary.json') return p[2] === 'l3' ? ['l3'] : p[2] === 'l2' ? ['l1', 'l2'] : ALL;
  if (p[0] === 'levels') {
    const role = `l${p[1]}`;
    if (p[2] === 'steps') return p[4] === 'alt' || p[4] === 'say' ? [] : p[4] === 'deep' ? [role, 'reading'] : [role];
    if (p[2] === 'article') return p[3] === 'title' ? ['brand', role] : p[3] === 'lead' ? ['reading'] : ['reading', role];
    return [role];
  }
  if (p[0] === 'figures') return p[2] === 'alt' ? [] : [...(figureLevels.get(p[1]) || [1, 2, 3])].map((n) => `l${n}`);
  return ALL;
}

function checkLanguageSettings(lang, reg, enMeta) {
  const R = scope(`Language ${lang.code} · settings and fonts`), en = lang.code === SOURCE;
  const file = at('content', lang.code, 'lang.json');
  if (!isFile(file)) { R.error(`content/${lang.code}/lang.json is missing (name, locale, voices, fonts, subsets, narration rate, pronunciation list; written by hand)`); return null; }
  const own = json(file);
  if (!own) return null;
  const meta = en ? own : merge(enMeta || {}, own);
  for (const field of ['name', 'locale', 'voices']) if (own[field] == null || own[field] === '' || (Array.isArray(own[field]) && !own[field].length)) R.error(`lang.json has no "${field}"${en ? '' : ' (it would be taken from English)'}`);
  if (isText(own.name) && own.name !== lang.name) R.warn(`lang.json calls the language "${own.name}", content/languages.json calls it "${lang.name}"`);
  if (isText(own.locale)) { try { new Intl.NumberFormat(own.locale); } catch { R.error(`lang.json: "${own.locale}" is not a locale`); } }
  if (!en && enMeta) {
    // core/content.js merges lang.json over the English one key by key, and arrays index by index
    if (Array.isArray(own.voices) && Array.isArray(enMeta.voices) && own.voices.length && own.voices.length < enMeta.voices.length) {
      R.error(`lang.json: "voices" has ${count(own.voices.length, 'entry', 'entries')}, the English list has ${enMeta.voices.length}; lists are merged index by index, so the page would also accept the voice${enMeta.voices.length - own.voices.length > 1 ? 's' : ''} ${enMeta.voices.slice(own.voices.length).map(quote).join(', ')}. Give at least ${enMeta.voices.length} entries (for example ["${lang.code}-${lang.code.toUpperCase()}", "${lang.code}"])`);
    }
    if (!Array.isArray(own.pronunciation)) R.warn('lang.json has no "pronunciation" list: the Browser voice would use the English one (units and symbols spoken in English words)');
    else if (Array.isArray(enMeta.pronunciation) && own.pronunciation.length < enMeta.pronunciation.length) R.warn(`lang.json: "pronunciation" has ${own.pronunciation.length} entries, the English list has ${enMeta.pronunciation.length}; lists are merged index by index, so the English entries ${own.pronunciation.length + 1}–${enMeta.pronunciation.length} stay active`);
  }
  for (const [pattern] of Array.isArray(own.pronunciation) ? own.pronunciation.filter(Array.isArray) : []) { try { new RegExp(pattern, 'gu'); } catch (e) { R.error(`lang.json: pronunciation pattern ${JSON.stringify(pattern)} is not a regular expression (${e.message})`); } }
  if (!reg) return meta;
  const subsets = Array.isArray(meta.subsets) && meta.subsets.length ? meta.subsets : ['latin'];
  for (const sub of subsets) if (!reg.subsets[sub]) R.error(`lang.json names the subset "${sub}", which fonts/fonts.json does not have`);
  for (const role of ['l1', 'l2', 'l3', 'reading', 'brand']) {
    const family = (meta.fonts || {})[role];
    if (!family) { R.error(`lang.json names no font for the role "${role}"`); continue; }
    const f = reg.families[family];
    if (!f) { R.error(`lang.json: the font "${family}" (role ${role}) is not in fonts/fonts.json`); continue; }
    const usable = subsets.filter((s) => (f.subsets || []).includes(s));
    if (!usable.length) R.error(`lang.json: "${family}" (role ${role}) has none of the subsets ${subsets.join(', ')}`);
  }
  // lang.json may name the files that exist ("files"): the page then never asks for the others
  if (!en && Array.isArray(own.files)) {
    for (const f of own.files) if (!isFile(contentPath(lang.code, f))) R.error(`lang.json: "files" lists ${f}, which content/${lang.code}/ does not have`);
    for (const f of contentFiles()) if (f !== 'ui.json' && isFile(contentPath(lang.code, f)) && !own.files.includes(f)) R.error(`lang.json: "files" does not list ${f}, so the page never loads this translation`);
  }
  return meta;
}

/** Characters that the fonts of a language do not cover, per role: the page shows them in a system font. */
function checkCoverage(lang, meta, reg, filesOf) {
  if (!meta || !reg) return;
  const R = scope(`Language ${lang.code} · settings and fonts`);
  const subsets = Array.isArray(meta.subsets) && meta.subsets.length ? meta.subsets : ['latin'];
  const figureLevels = new Map(), need = new Map();              // need: role -> Map(char -> first key)
  for (const [file, data] of filesOf) {
    if (!file.startsWith('topics/')) continue;
    for (const [key, text] of Object.entries(flatten(data))) { const m = /^levels\.(\d)\./.exec(key); if (m) for (const fig of references(text).figures) { const k = `${file}|${fig}`; if (!figureLevels.has(k)) figureLevels.set(k, new Set()); figureLevels.get(k).add(+m[1]); } }
  }
  for (const [file, data] of filesOf) {
    const figs = new Map([...figureLevels].filter(([k]) => k.startsWith(`${file}|`)).map(([k, v]) => [k.split('|')[1], v]));
    for (const [key, text] of Object.entries(flatten(data))) {
      for (const role of rolesOf(file, key, figs)) {
        if (!need.has(role)) need.set(role, new Map());
        const chars = need.get(role);
        for (const ch of text.normalize('NFC')) if (!chars.has(ch) && !/\s/.test(ch)) chars.set(ch, `${file} ${key}`);
      }
    }
  }
  for (const [role, chars] of [...need].sort()) {
    const family = (meta.fonts || {})[role], f = reg.families[family];
    if (!f) continue;
    const usable = subsets.filter((s) => (f.subsets || []).includes(s)), ranges = usable.flatMap((s) => parseRanges(reg.subsets[s]));
    const missing = [...chars].filter(([ch]) => { const cp = ch.codePointAt(0); return !ranges.some(([a, b]) => cp >= a && cp <= b); });
    if (!missing.length) continue;
    const shown = missing.map(([ch, where]) => `${ch} U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')} (${where})`);
    R.warn(`role ${role}, "${family}" (${usable.join(' + ') || 'no subset'}): ${count(missing.length, 'character')} outside its unicode ranges, shown in a system font: ${some(shown, 6)}`);
  }
}

function checkTranslation(lang, meta) {
  const code = lang.code, R = scope(`Language ${code} · translation`);
  const track = loadTrack(code), locale = (meta && meta.locale) || code;
  const files = contentFiles().filter((f) => !onlyTopic || !f.startsWith('topics/') || f === `topics/${onlyTopic}.json`);
  const loaded = [];
  for (const file of files) {
    const english = json(contentPath(SOURCE, file));
    if (!english) continue;
    const topicId = file.startsWith('topics/') ? file.slice(7, -5) : null;
    const complete = !topicId || (catalogue.topics.get(topicId) || {}).complete || onlyTopic === topicId;
    const problem = complete ? R.error : R.warn, path = contentPath(code, file);
    if (!isFile(path)) { problem(`content/${code}/${file} does not exist: ${count(Object.keys(flatten(english)).length, 'text')} to translate (node tools/i18n.mjs export ${code} ${file})`); continue; }
    const translation = json(path);
    if (!translation) continue;                                  // the syntax pass reported it
    loaded.push([file, translation]);
    const s = fileState(english, translation, track.files[file]);
    if (s.missing.length) problem(`${file}: ${count(s.missing.length, 'key')} not translated: ${some(s.missing)}`);
    if (s.stale.length) problem(`${file}: ${count(s.stale.length, 'key')} stale (the English text changed after the translation was made): ${some(s.stale)}`);
    if (s.untracked.length) problem(`${file}: ${count(s.untracked.length, 'key')} translated without tools/i18n.mjs, so nobody knows from which English text: ${some(s.untracked)}`);
    if (s.extra.length) R.warn(`${file}: ${count(s.extra.length, 'key')} that English does not have: ${some(s.extra)}`);
    for (const key of s.translated) {
      for (const p of compareWithEnglish(file, key, s.en[key], s.tr[key], locale)) problem(`${file}: ${key}: ${p}`);
      if (isMarkupKey(file, key)) {
        const a = blockShape(s.en[key]), b = blockShape(s.tr[key]), diff = Object.keys(a).filter((k) => a[k] !== b[k]);
        if (diff.length) R.warn(`${file}: ${key}: the structure differs from English (${diff.map((k) => `${k}s ${a[k]} → ${b[k]}`).join(', ')})`);
      }
    }
    // safeguard record
    if (!s.translated.length) continue;
    const recordFile = safeguardPath(code, file), record = isFile(recordFile) ? json(recordFile) : null;
    const g = safeguardState(record, s.tr, s.translated), name = rel(recordFile);
    if (g.status === 'none') (topicId ? problem : R.warn)(`${file}: no safeguard record (${name}): run the back-translation safeguard (node tools/i18n.mjs back → compare → record)`);
    else {
      if (record.language !== code || record.file !== file) problem(`${name}: the record is for ${record.language}/${record.file}`);
      if (record.status !== 'passed') problem(`${name}: the safeguard is "${record.status}": ${count((record.findings || []).length, 'finding')}, not all fixed`);
      if (g.changed.length) problem(`${file}: ${count(g.changed.length, 'text')} changed after the safeguard run of ${record.date}; a new run is needed: ${some(g.changed)}`);
      if (g.uncovered.length) problem(`${file}: ${count(g.uncovered.length, 'text')} translated after the safeguard run of ${record.date}; a new run is needed: ${some(g.uncovered)}`);
    }
  }
  const known = new Set([...contentFiles(), 'lang.json', 'search.json', '.i18n.json']);
  for (const f of walk(at('content', code)).map((x) => posix(x.slice(at('content', code).length + 1)))) {
    if (!known.has(f) && !known.has(f.replace(/\.safeguard\.json$/, '.json'))) R.warn(`content/${code}/${f} has no English counterpart`);
  }
  return loaded;
}

function checkLanguages(reg) {
  let langs = [];
  const R = scope('Languages');
  try { langs = languages(); } catch (e) { R.error(e.message); return; }
  if (!langs.some((l) => l.code === SOURCE)) R.error('content/languages.json does not list English, the source language');
  if (new Set(langs.map((l) => l.code)).size !== langs.length) R.error('content/languages.json lists a language twice');
  if (onlyLang && !langs.some((l) => l.code === onlyLang)) R.error(`--lang=${onlyLang}: content/languages.json has no such language`);
  for (const d of list(at('content')).filter((n) => isDir(at('content', n)))) if (!langs.some((l) => l.code === d)) R.warn(`content/${d}/ exists but content/languages.json does not offer "${d}"`);
  const enMeta = json(at('content', SOURCE, 'lang.json'));
  for (const lang of langs) {
    if (!isText(lang.code) || !isText(lang.name)) { R.error('content/languages.json: every language needs "code" and "name"'); continue; }
    const en = lang.code === SOURCE;
    if (!en && onlyLang && onlyLang !== lang.code) continue;
    const wanted = contentFiles(), texts = wanted.reduce((sum, f) => sum + Object.keys(flatten(json(contentPath(SOURCE, f)) || {})).length, 0);
    const start = `Write content/${lang.code}/lang.json by hand, then: node tools/i18n.mjs export ${lang.code} <file>`;
    if (!isDir(at('content', lang.code))) { scope(`Language ${lang.code} · translation`).error(`content/${lang.code}/ does not exist: ${lang.name} is offered in content/languages.json but nothing is translated yet (${wanted.length} files, ${texts} texts). ${start}`); continue; }
    if (!en && !isFile(at('content', lang.code, 'lang.json')) && !wanted.some((f) => isFile(contentPath(lang.code, f)))) {
      scope(`Language ${lang.code} · translation`).error(`content/${lang.code}/ is empty: ${lang.name} is offered in content/languages.json but nothing is translated yet (lang.json and ${wanted.join(', ')}: ${texts} texts). ${start}`);
      continue;
    }
    const meta = checkLanguageSettings(lang, reg, enMeta);
    const loaded = en ? contentFiles().map((f) => [f, json(contentPath(SOURCE, f))]).filter(([, d]) => d) : (onlyLang === SOURCE ? [] : checkTranslation(lang, meta));
    checkCoverage(lang, meta, reg, loaded);
  }
}

/* ------------------------------------------------------------------ 6. recordings */
function checkRecordings() {
  const R = scope('Recordings (audio/)');
  const indexFile = at('audio', 'index.json');
  if (!isFile(indexFile)) { if (isDir(at('audio'))) R.warn('audio/index.json does not exist: no Recording is ever played'); return; }
  const index = json(indexFile);
  if (!index || typeof index !== 'object') return;
  const langs = new Set();
  try { for (const l of languages()) langs.add(l.code); } catch { /* reported elsewhere */ }
  const listed = new Set();
  for (const [code, topics] of Object.entries(index)) {
    if (code === 'note') continue;
    if (!langs.has(code)) { R.error(`audio/index.json lists the language "${code}", which content/languages.json does not offer`); continue; }
    if (!Array.isArray(topics)) { R.error(`audio/index.json: "${code}" must be a list of topic ids`); continue; }
    if (onlyLang && code !== onlyLang) continue;
    for (const id of topics) {
      listed.add(`${code}/${id}`);
      if (onlyTopic && id !== onlyTopic) continue;
      const dir = at('audio', code, id), manifest = isFile(join(dir, 'manifest.json')) ? json(join(dir, 'manifest.json')) : null;
      if (!manifest) { R.error(`audio/index.json lists ${code}/${id}, but audio/${code}/${id}/manifest.json is missing or does not parse`); continue; }
      const en = json(at('content', SOURCE, 'topics', `${id}.json`)), topic = topicData.get(id);
      if (!en || !topic) { R.error(`audio/${code}/${id}: there is no such topic`); continue; }
      const own = code === SOURCE ? null : (isFile(contentPath(code, `topics/${id}.json`)) ? json(contentPath(code, `topics/${id}.json`)) : null);
      const texts = merge(en, own), recordings = manifest.recordings || {}, files = new Set(['manifest.json']);
      for (const [slot, r] of Object.entries(recordings)) {
        const where = `audio/${code}/${id}: "${slot}"`;
        if (!isText(r.file) || !isFile(join(dir, r.file))) R.error(`${where}: the file ${r.file || '(none)'} does not exist`); else files.add(r.file);
        if (!['human', 'generated'].includes(r.voice)) R.warn(`${where}: "voice" should be "human" or "generated"`);
        const m = /^l([123])-(.+)$/.exec(slot);
        let text = null, items = null;
        if (m) {
          const level = (texts.levels || {})[m[1]] || {}, rest = m[2];
          const step = (level.steps || {})[rest];
          if (step && (((topic.levels || {})[m[1]] || {}).steps || []).includes(rest)) { text = spokenStepText(step); items = 1 + sentenceCount(step.say || step.text, code); }
          else if (rest.startsWith('quiz-')) {
            const q = rest.slice(5), quiz = level.quiz || {}, tail = /^(.*)-(right|wrong)$/.exec(q);
            if (quiz[q] && isText(quiz[q].q)) { text = quiz[q].q; items = sentenceCount(text, code); }
            else if (tail && quiz[tail[1]] && isText(quiz[tail[1]][tail[2]])) { text = quiz[tail[1]][tail[2]]; items = sentenceCount(text, code); }
          }
        }
        if (text == null) { R.error(`${where}: no text has this slot (l<level>-<step-id>, l1-quiz-<question-id>, …-right, …-wrong)`); continue; }
        if (r.fingerprint !== fingerprint(text)) R.error(`${where}: stale recording: the text changed after it was recorded (the page falls back to the Browser voice)`);
        else if (Array.isArray(r.sentences) && r.sentences.length !== items) R.warn(`${where}: ${r.sentences.length} sentence start times for ${items} spoken parts; the highlighting falls back to an estimate`);
      }
      for (const f of list(dir)) if (!files.has(f)) R.warn(`audio/${code}/${id}/${f} is not in the manifest`);
    }
  }
  for (const code of list(at('audio')).filter((n) => isDir(at('audio', n)))) for (const id of list(at('audio', code))) {
    if (isFile(at('audio', code, id, 'manifest.json')) && !listed.has(`${code}/${id}`)) R.warn(`audio/${code}/${id}/manifest.json exists but audio/index.json does not list it: its Recordings are never played`);
  }
}
function sentenceCount(text, lang) {
  try { return [...new Intl.Segmenter(lang, { granularity: 'sentence' }).segment(String(text))].filter((s) => s.segment.trim()).length; } catch { return 1; }
}

/* ------------------------------------------------------------------ search index */
async function checkSearchIndex() {
  const R = scope('Search index');
  let langs = [];
  try { langs = languages(); } catch { return; }
  for (const { code } of langs) {
    if ((onlyLang && code !== onlyLang && code !== SOURCE) || !isDir(at('content', code))) continue;
    const file = at('content', code, 'search.json');
    let fresh;
    try { fresh = serialise(await buildIndex(code)); } catch (e) { R.error(`content/${code}/search.json cannot be built: ${e.message.split('\n')[0]}`); continue; }
    if (!isFile(file)) R.error(`content/${code}/search.json does not exist: run node tools/search.mjs`);
    else if (read(file).replace(/\r\n/g, '\n') !== fresh) R.error(`content/${code}/search.json is out of date: run node tools/search.mjs`);
  }
}

/* ------------------------------------------------------------------ run */
if (!exists(at('catalogue.js')) || !isDir(at('content', SOURCE))) { console.error(`${ROOT} does not look like the site (no catalogue.js, no content/en/).`); process.exit(1); }
/** A check that trips over something unforeseen must not take the others down with it: it becomes an error of its own. */
async function guarded(name, fn) {
  try { return await fn(); } catch (e) { scope('Files').error(`the check "${name}" stopped on something it did not expect: ${String((e && e.stack) || e).split('\n').slice(0, 2).join(' ').trim()}`); return null; }
}
await guarded('syntax', checkSyntax);
await guarded('catalogue', checkCatalogue);
const topicIds = list(at('topics')).filter((d) => isDir(at('topics', d)));
if (onlyTopic && !topicIds.includes(onlyTopic)) scope('Catalogue').error(`--topic=${onlyTopic}: topics/${onlyTopic}/ does not exist`);
for (const id of topicIds) {
  if (onlyTopic && id !== onlyTopic) { try { topicData.set(id, (await importSite(at('topics', id, 'topic.js'))).default); } catch { /* reported when checked */ } continue; }
  await guarded(`topic ${id}`, () => checkTopic(id));
}
await guarded('interface keys', checkUiKeys);
await guarded('glossary', checkGlossary);
await guarded('imports', checkImports);
await guarded('urls', checkUrls);
const registry = await guarded('vendor and fonts', checkVendorAndFonts);
await guarded('languages', () => checkLanguages(registry));
await guarded('recordings', checkRecordings);
await guarded('search index', checkSearchIndex);

const errors = found.filter((f) => f.severity === 'error'), warnings = found.filter((f) => f.severity === 'warning');
function print(heading, items, mark) {
  if (!items.length) return;
  console.log(`\n${heading}`);
  for (const group of groups) {
    const mine = items.filter((f) => f.group === group);
    if (!mine.length) continue;
    console.log(`\n  ${group}`);
    for (const f of mine) console.log(`    ${mark} ${f.message}`);
  }
}
console.log(`Why? check · ${ROOT}${onlyTopic ? ` · topic ${onlyTopic}` : ''}${onlyLang ? ` · language ${onlyLang}` : ''}`);
print('ERRORS', errors, '✗');
if (!quiet) print('WARNINGS', warnings, '!');
console.log(`\ncheck: ${errors.length ? 'FAILED' : 'passed'} · ${count(errors.length, 'error')}, ${count(warnings.length, 'warning')}${quiet && warnings.length ? ' (not shown: --quiet)' : ''}`);
process.exit(errors.length ? 1 : 0);
