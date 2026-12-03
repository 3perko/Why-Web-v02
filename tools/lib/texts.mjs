// What the tools know about the texts of the portal: the key space of a content file, placeholders and plurals,
// markup references, how a translation is compared with its English source, and the context a translator needs.
// Used by tools/check.mjs and tools/i18n.mjs, so that "import refuses it" and "check reports it" mean the same thing.
import { fingerprint, flatten } from '../../core/fingerprint.js';
import { at, exists, isDir, list, readJsonOr, SOURCE } from './site.mjs';

export { fingerprint, flatten };

// core/markup.js is the authority on what a reference is. It is loaded lazily and guarded: when somebody is in the
// middle of editing the core, the tools still run with the same three patterns.
let coreReferences = null;
try { coreReferences = (await import('../../core/markup.js')).references; } catch { /* fallback below */ }
export function references(markup) {
  if (coreReferences) return coreReferences(markup);
  const s = String(markup || ''), all = (re) => [...s.matchAll(re)].map((m) => m[1]);
  return { terms: all(/\[\[([\w-]+)\|/g), figures: all(/\{\{fig:([\w-]+)\}\}/g), sources: all(/\[\^([\w-]+)\]/g) };
}

/** Deep merge with the rules of core/content.js: a non-empty value of the translation wins, arrays merge by index. */
export function merge(base, over) {
  if (over == null || over === '') return base;
  if (typeof base !== 'object' || base === null || typeof over !== 'object') return over;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k of Object.keys(over)) out[k] = merge(base[k], over[k]);
  return out;
}

/** Reads "a.b.c" from an object. */
export function pick(obj, path) {
  let o = obj;
  for (const k of String(path).split('.')) { if (o == null) return undefined; o = o[k]; }
  return o;
}

/* ------------------------------------------------------------------ files of a language */
/** The translatable files of the portal, as they are named on the command line and in .i18n.json. */
export function contentFiles() {
  const topics = list(at('content', SOURCE, 'topics')).filter((f) => f.endsWith('.json') && !f.endsWith('.safeguard.json'));
  return ['ui.json', 'catalogue.json', 'glossary.json', ...topics.map((f) => `topics/${f}`)];
}
/** "ui", "topics/day-and-night", "topics\\day-and-night.json" and "day-and-night" all name a file. */
export function fileName(given) {
  let f = String(given || '').replace(/\\/g, '/').replace(/^content\/[\w-]+\//, '');
  if (!f.endsWith('.json')) f += '.json';
  if (!f.includes('/') && !['ui.json', 'catalogue.json', 'glossary.json', 'lang.json'].includes(f) && exists(at('content', SOURCE, 'topics', f))) f = `topics/${f}`;
  return f;
}
export const contentPath = (lang, file) => at('content', lang, ...file.split('/'));
export const safeguardPath = (lang, file) => at('content', lang, ...file.replace(/\.json$/, '.safeguard.json').split('/'));
export const trackPath = (lang) => at('content', lang, '.i18n.json');
export const hasLanguageDir = (lang) => isDir(at('content', lang));

/** content/<lang>/.i18n.json: for every file and flat key, the fingerprint of the English text the translation was made from. */
export function loadTrack(lang) {
  const t = readJsonOr(trackPath(lang), null) || {};
  return {
    note: 'Written by tools/i18n.mjs. For every translated key: the fingerprint of the English text the translation was made from. When the English text changes, the translation is stale. Do not edit by hand.',
    source: SOURCE,
    files: (t.files && typeof t.files === 'object') ? t.files : {},
  };
}

/** The flat texts of a translation file; empty strings count as "not translated" (they show English at run time). */
export function flatTexts(obj) {
  const out = {};
  for (const [k, v] of Object.entries(flatten(obj || {}))) if (v.trim() !== '') out[k] = v;
  return out;
}

/**
 * Builds the nested object of a translation file from flat texts, in the key order of the English file.
 * Keys the translation does not have are left out (an array keeps its length: a missing element is ""), so the page
 * shows English for them. Keys that English does not have are kept at the end, where check reports them as extra.
 */
export function rebuild(english, flat) {
  const walkEn = (en, prefix) => {
    if (typeof en === 'string') return flat[prefix];
    if (Array.isArray(en)) {
      const arr = en.map((v, i) => walkEn(v, `${prefix}.${i}`));
      return arr.every((v) => v === undefined) ? undefined : arr.map((v) => (v === undefined ? '' : v));
    }
    if (en && typeof en === 'object') {
      const out = {};
      for (const k of Object.keys(en)) { const v = walkEn(en[k], prefix ? `${prefix}.${k}` : k); if (v !== undefined) out[k] = v; }
      return Object.keys(out).length ? out : undefined;
    }
    return undefined;
  };
  const out = walkEn(english, '') || {};
  const known = flatten(english);
  for (const [key, text] of Object.entries(flat)) {
    if (key in known) continue;
    const parts = key.split('.');
    let o = out, ok = true;
    for (let i = 0; i < parts.length - 1 && ok; i++) {
      if (o[parts[i]] === undefined) o[parts[i]] = {};
      if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) ok = false; else o = o[parts[i]];
    }
    if (ok && typeof o[parts[parts.length - 1]] !== 'object') o[parts[parts.length - 1]] = text;
  }
  return out;
}

/** The entries of an object in the order of a reference list of keys; unknown keys follow in alphabetical order. */
export function ordered(obj, order) {
  const out = {}, rest = new Set(Object.keys(obj));
  for (const k of order) if (rest.delete(k)) out[k] = obj[k];
  for (const k of [...rest].sort()) out[k] = obj[k];
  return out;
}

/* ------------------------------------------------------------------ placeholders and plurals (mirrors format() in core/content.js) */
function closing(str, open) {
  let depth = 0;
  for (let i = open; i < str.length; i++) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/**
 * Reads a text the way format() does: { placeholders: Set of names, plurals: [{ arg, forms: [names] }], errors: [..] }.
 * Placeholders inside plural forms count. Braces that format() would print as they are ("{{fig:x}}") are not placeholders.
 */
export function parseText(text, out = { placeholders: new Set(), plurals: [], errors: [] }) {
  const str = String(text);
  for (let i = 0; i < str.length;) {
    if (str[i] !== '{') { i++; continue; }
    const end = closing(str, i);
    if (end < 0) { out.errors.push('a "{" is never closed'); break; }
    const body = str.slice(i + 1, end), m = /^\s*(\w+)\s*(?:,\s*(\w+)\s*(?:,([\s\S]*))?)?$/.exec(body);
    if (m) {
      out.placeholders.add(m[1]);
      if (m[2] === 'plural') {
        const forms = [], rest = m[3] || '';
        let j = 0;
        for (; j < rest.length;) {
          const re = /\s*(=\d+|\w+)\s*\{/y; re.lastIndex = j;
          const hit = re.exec(rest);
          if (!hit) break;
          const open = re.lastIndex - 1, close = closing(rest, open);
          if (close < 0) { out.errors.push(`the plural form "${hit[1]}" of {${m[1]}} is never closed`); j = rest.length; break; }
          forms.push(hit[1]);
          parseText(rest.slice(open + 1, close), out);
          j = close + 1;
        }
        if (rest.slice(j).trim()) out.errors.push(`the plural of {${m[1]}} has text outside its forms: "${rest.slice(j).trim().slice(0, 30)}"`);
        if (!forms.includes('other')) out.errors.push(`the plural of {${m[1]}} has no "other" form`);
        out.plurals.push({ arg: m[1], forms });
      } else if (m[2] && m[2] !== 'number') {
        out.errors.push(`{${m[1]}, ${m[2]}} is not understood: only "plural" and "number" exist`);
      }
    }
    i = end + 1;
  }
  return out;
}

const categoryCache = new Map();
/** The plural categories a language needs for whole numbers (the counts the portal shows), e.g. sk: one, few, other. */
export function pluralCategories(locale) {
  if (!categoryCache.has(locale)) {
    let rules;
    try { rules = new Intl.PluralRules(locale); } catch { rules = new Intl.PluralRules(SOURCE); }
    const set = new Set(['other']);
    for (let n = 0; n <= 200; n++) set.add(rules.select(n));
    categoryCache.set(locale, [...set]);
  }
  return categoryCache.get(locale);
}

const multiset = (list) => list.slice().sort().join(' ');
const describe = (list) => (list.length ? list.join(', ') : 'none');

/** Is this key a Label of the 3D scene? Its line break starts the smaller second line. */
export const isLabelKey = (file, key) => file.startsWith('topics/') && /^levels\.\d+\.labels\./.test(key);
/** Texts that are rendered as markup; everywhere else "[[…]]" would be shown as it is written. */
export const isMarkupKey = (file, key) => file.startsWith('topics/') && (/^levels\.\d+\.steps\.[^.]+\.deep$/.test(key) || /^levels\.\d+\.article\.body$/.test(key));

/**
 * Everything mechanical that can be wrong with one translated text, compared with its English source.
 * Returns a list of sentences (empty = fine). `locale` decides which plural categories are needed.
 */
export function compareWithEnglish(file, key, english, translated, locale) {
  const problems = [];
  if (typeof translated !== 'string' || !translated.trim()) return ['the text is empty'];
  const en = parseText(english), tr = parseText(translated);
  const a = [...en.placeholders].sort(), b = [...tr.placeholders].sort();
  if (a.join(' ') !== b.join(' ')) problems.push(`placeholders differ: English has ${describe(a.map((p) => `{${p}}`))}, the translation has ${describe(b.map((p) => `{${p}}`))}`);
  if (!en.errors.length) for (const e of tr.errors) problems.push(e);
  if (tr.plurals.length) {
    const need = pluralCategories(locale);
    for (const p of tr.plurals) {
      const lacking = need.filter((c) => !p.forms.includes(c));
      if (lacking.length && p.forms.includes('other')) problems.push(`the plural of {${p.arg}} lacks the form${lacking.length > 1 ? 's' : ''} ${lacking.map((c) => `"${c}"`).join(', ')} that ${locale} needs`);
    }
  }
  const re = references(english), rt = references(translated);
  for (const [kind, name] of [['terms', 'glossary links [[id|…]]'], ['figures', 'figures {{fig:id}}'], ['sources', 'citations [^id]']]) {
    if (multiset(re[kind]) !== multiset(rt[kind])) problems.push(`${name} differ: English has ${describe(re[kind])}; the translation has ${describe(rt[kind])}`);
  }
  for (const m of translated.matchAll(/\{\{fig:[\w-]+\}\}/g)) {
    const before = translated.slice(0, m.index).split('\n').pop(), after = translated.slice(m.index + m[0].length).split('\n')[0];
    if (before.trim() || after.trim()) problems.push(`${m[0]} must stand on a line of its own`);
  }
  if (isLabelKey(file, key)) {
    const ne = english.split('\n').length - 1, nt = translated.split('\n').length - 1;
    if (ne !== nt) problems.push(`a Label must keep its line breaks: English has ${ne}, the translation has ${nt}`);
  }
  return problems;
}

/** A rough picture of the block structure of a markup text, to notice a table row or a heading lost in translation. */
export function blockShape(markup) {
  const count = { heading: 0, item: 0, row: 0, formula: 0, callout: 0 };
  for (const line of String(markup).split('\n').map((l) => l.trim())) {
    if (/^#{2,3} /.test(line)) count.heading++;
    else if (/^- /.test(line) || /^\d+\. /.test(line)) count.item++;
    else if (/^\|.*\|$/.test(line)) count.row++;
    else if (/^= /.test(line)) count.formula++;
    else if (/^> /.test(line)) count.callout++;
  }
  return count;
}

/* ------------------------------------------------------------------ state of one translation file */
/**
 * Compares a translation file with English: which keys are translated, missing, stale (English changed since the
 * translation was made), untracked (no record of the English they were made from) and extra (unknown to English).
 */
export function fileState(english, translation, tracked = {}) {
  const en = flatten(english || {}), tr = flatTexts(translation);
  const state = { en, tr, translated: [], missing: [], stale: [], untracked: [], extra: [] };
  for (const key of Object.keys(en)) {
    if (!(key in tr)) { state.missing.push(key); continue; }
    state.translated.push(key);
    if (!tracked[key]) state.untracked.push(key);
    else if (tracked[key] !== fingerprint(en[key])) state.stale.push(key);
  }
  for (const key of Object.keys(flatten(translation || {}))) if (!(key in en)) state.extra.push(key);
  return state;
}

/** How a safeguard record stands against the translation as it is now. */
export function safeguardState(record, translatedFlat, keys) {
  if (!record) return { status: 'none', changed: [], uncovered: [] };
  const prints = record.fingerprints || {}, changed = [], uncovered = [];
  for (const key of keys) {
    if (!(key in prints)) uncovered.push(key);
    else if (prints[key] !== fingerprint(translatedFlat[key])) changed.push(key);
  }
  const status = record.status !== 'passed' ? 'open' : (changed.length || uncovered.length) ? 'outdated' : 'passed';
  return { status, changed, uncovered };
}

/* ------------------------------------------------------------------ context for the translator */
const AUDIENCE = {
  1: 'Level 1, ages 3–6: spoken to a small child who cannot read yet (a parent sits alongside); short sentences, informal address, only words a five-year-old knows',
  2: 'Level 2, ages 7–15: school language for ages 8–11, informal address',
  3: 'Level 3, ages 16 and up: adult non-fiction, precise and dense',
};
const DEEP = {
  1: 'Parent guide of level 1: written for the adult who sits with the child, not for the child. Warm, practical, adult language',
  2: 'Deep dive of level 2: lower-secondary school material for ages 13–15',
  3: 'Deep dive of level 3: for adults, with numbers, derivations, history and citations',
};
const MARKUP_NOTE = 'Uses the portal\'s markup: keep line structure, "## " headings, "- " lists, "| a | b |" tables, "= " formula lines, "> " call-outs, **strong**, *emphasis*, and every [[id|shown text]], {{fig:id}} and [^id] (translate only the shown text of a glossary link)';

function notes(english) {
  const p = parseText(english), out = [];
  if (p.plurals.length) out.push(`Contains a plural on {${p.plurals.map((x) => x.arg).join('}, {')}}: write one form for every plural category of your language; "#" stands for the number`);
  const plain = [...p.placeholders].filter((n) => !p.plurals.some((x) => x.arg === n));
  if (plain.length) out.push(`Keep the placeholder${plain.length > 1 ? 's' : ''} {${plain.join('}, {')}} exactly; ${plain.length > 1 ? 'they are' : 'it is'} replaced by a value when the text is shown`);
  return out;
}

/** What a translator has to know about one key: who reads it, what kind of text it is, where it appears. */
export function contextFor(file, key, english = '', all = {}) {
  const parts = key.split('.'), out = [];
  if (file === 'ui.json') {
    const group = parts[0];
    if (key === 'brand') out.push('The name of the portal, shown in the header of every page. It is translated: Why? / Prečo? / Warum?');
    else if (key === 'tagline') out.push('The portal\'s tagline under its name on the catalogue page: one short, inviting sentence');
    else if (/^level\.\d\.name$/.test(key)) out.push(`Name of level ${parts[1]} on the level switch (${(AUDIENCE[parts[1]] || '').split(':')[0]}): one or two words, used as a button`);
    else if (/^level\.\d\.age$/.test(key)) out.push(`Age range of level ${parts[1]}, shown beside its name: very short`);
    else if (/^level\.\d\.blurb$/.test(key)) out.push(`One-sentence description of level ${parts[1]} on the catalogue page`);
    else {
      const where = {
        nav: 'navigation', error: 'error message', level: 'the level switch', step: 'moving between the steps of a topic', deep: 'the Deep dive (longer reading) and the Parent guide of level 1',
        narration: 'reading aloud (Narration) and its settings', settings: 'the settings panel', hint: 'a short hint shown once', quiz: 'the Quiz at the end of a level (never graded; friendly tone)',
        glossary: 'the Glossary', sources: 'the Sources (references) of a topic', related: 'Related topics', catalogue: 'the catalogue page (all topics)', search: 'the search box of the catalogue page',
      }[group];
      out.push(`Interface text${where ? ` (${where})` : ''}: a button, heading, label or short message, shown at all three levels to children and adults alike. Short, plain and conventional for software in your language`);
    }
  } else if (file === 'catalogue.json') {
    if (parts[0] === 'categories' && parts[2] === 'name') out.push('Name of a Category (a themed set of topics) on the catalogue page: a short heading');
    else if (parts[0] === 'categories' && parts[2] === 'blurb') out.push(`One-sentence description of the category "${pick(all, `categories.${parts[1]}.name`) || parts[1]}", shown under its name; a child of eight should understand it`);
    else if (parts[0] === 'topics' && parts[2] === 'title') out.push('Title of a Topic: a "why" question the way a curious child would ask it. Shown on the catalogue page, in search results and as the page heading');
    else if (parts[0] === 'topics' && parts[2] === 'short') out.push(`The short answer to "${pick(all, `topics.${parts[1]}.title`) || parts[1]}", shown on the catalogue page and in search results: plain words, school language`);
    else out.push('Text of the catalogue page');
  } else if (file === 'glossary.json') {
    const term = pick(all, `terms.${parts[1]}.term`) || parts[1];
    if (parts[2] === 'term') out.push('Glossary headword, capitalised the way a dictionary entry is in your language. Use the established scientific term');
    else if (parts[2] === 'l2') out.push(`Glossary definition of "${term}" for level 2 (ages 7–15; parents see it at level 1 as well): two or three plain sentences in school language, shown in a small pop-over`);
    else if (parts[2] === 'l3') out.push(`Glossary definition of "${term}" for level 3 (adults): precise, with numbers and technical terms; keep every number and unit`);
    else out.push('Glossary text');
  } else {                                                     // topics/<id>.json
    const topic = all.title ? `Topic "${all.title}"` : 'Topic';
    if (key === 'title') out.push('Title of the Topic: a "why" question the way a curious child would ask it. Page heading at all three levels');
    else if (key === 'short') out.push('The short answer to the topic\'s question: plain words, school language');
    else if (parts[0] === 'levels') {
      const n = parts[1], kind = parts[2], aud = AUDIENCE[n] || `Level ${n}`;
      if (kind === 'steps') {
        const field = parts[4], title = pick(all, `levels.${n}.steps.${parts[3]}.title`);
        const step = `step "${parts[3]}"${title && field !== 'title' ? ` ("${title}")` : ''}`;
        if (field === 'title') out.push(`${aud}. Title of ${step}: a short heading, shown above the step text and read aloud before it`);
        else if (field === 'text') out.push(`${aud}. Text of ${step}: shown beside the 3D scene and read aloud (Narration), so it must sound natural when spoken${n === '1' ? '. Two or three short sentences' : n === '2' ? '. About four sentences' : '. A dense paragraph with numbers and mechanism'}`);
        else if (field === 'say') out.push(`${aud}. Spoken version of the text of ${step}: what the Narration says instead of the shown text (symbols and units written out as words)`);
        else if (field === 'alt') out.push(`${aud}. Text alternative of the 3D scene of ${step} for screen readers: one plain sentence that says what the picture shows`);
        else if (field === 'deep') out.push(`${DEEP[n] || aud}. Longer reading for ${step}, 2–4 paragraphs. ${MARKUP_NOTE}`);
        else out.push(`${aud}. Text of ${step}`);
      } else if (kind === 'labels') {
        out.push(`${aud}. Label in the 3D scene (a caption attached to a part of the picture): keep it very short, it floats over the scene and must not grow longer than the English. A line break starts a smaller second line: keep the same number of line breaks`);
      } else if (kind === 'strings') {
        out.push(`${aud}. Short text in the Simulation panel beside the scene: the name of a control, a button, a value or a note. Keep it short`);
      } else if (kind === 'article') {
        const what = n === '1' ? 'the Parent guide (the article of level 1, written for the adult, not for the child)' : `the article of the Deep dive (${(DEEP[n] || '').replace(/^Deep dive of level \d: /, '')})`;
        if (parts[3] === 'title') out.push(`Title of ${what}: an inviting headline`);
        else if (parts[3] === 'lead') out.push(`Lead paragraph of ${what}: one or two sentences under the headline`);
        else out.push(`Body of ${what}, readable without the 3D scene. ${MARKUP_NOTE}`);
      } else if (kind === 'quiz') {
        const field = parts[4], q = pick(all, `levels.${n}.quiz.${parts[3]}.q`);
        const about = q && field !== 'q' ? ` Question: "${q}"` : '';
        if (field === 'q') out.push(`${aud}. Quiz question${n === '1' ? ', read aloud to the child, who answers by tapping something in the picture' : ''}. The quiz is never graded: friendly tone`);
        else if (field === 'options') out.push(`${aud}. Quiz answer option ${+parts[5] + 1} of ${(pick(all, `levels.${n}.quiz.${parts[3]}.options`) || []).length}. The order of the options must not change (the right answer is known by its position).${about}`);
        else if (field === 'explain') out.push(`${aud}. Explanation shown after the reader answered, whatever the answer was.${about}`);
        else if (field === 'targets') out.push(`${aud}. Name of a thing in the picture that the child can tap as an answer (also the accessible name of the button): one or two words.${about}`);
        else if (field === 'right') out.push(`${aud}. Praise spoken and shown after the right answer: warm, short.${about}`);
        else if (field === 'wrong') out.push(`${aud}. Gentle hint spoken and shown after a wrong answer; the child tries again. Never discouraging.${about}`);
        else if (field === 'unit') out.push(`${aud}. Unit shown after the number of an estimate question (metric).${about}`);
        else out.push(`${aud}. Quiz text.${about}`);
      } else out.push(`${aud}. Text of the level`);
    } else if (parts[0] === 'figures') {
      const caption = pick(all, `figures.${parts[1]}.caption`);
      if (parts[2] === 'caption') out.push(`Caption under the diagram "${parts[1]}" in the Deep dive: one or two sentences`);
      else if (parts[2] === 'alt') out.push(`Text alternative of the diagram "${parts[1]}" for screen readers: says what the drawing shows`);
      else out.push(`Label inside the diagram "${parts[1]}"${caption ? ` (caption: "${caption}")` : ''}: very short, it has to fit into the drawing where the English does`);
    } else out.push('Text of the topic');
    out.unshift(topic);
  }
  out.push(...notes(english));
  return out.map((x) => (/[.?!]$/.test(x) ? x : `${x}.`)).join(' ');
}

/** The English name of a language ("Slovak"), for instructions written in English; falls back to its own name or code. */
export function languageName(language) {
  let english = '';
  try { english = new Intl.DisplayNames(['en'], { type: 'language' }).of(language.code) || ''; } catch { /* an unusual code */ }
  return english && english !== language.code ? english : (language.name || language.code);
}

/** The translator brief that travels with every job (proposal, section 7). */
export function translatorBrief(language) {
  const name = languageName(language);
  const who = `${name} (${[language.name, language.code].filter((x) => x && x !== name).join(', ')})`;
  return [
    `You are translating "Why?", an interactive 3D encyclopedia that answers "why" questions for children, teenagers and adults, from English into ${who}. Nobody reviews your translation before it is published, so it has to be right, natural and complete. Translate the meaning, never word for word; write the way a good author of children's and popular-science books writes in ${name}.`,
    'REGISTER. Every entry has a "context" that says who reads it. Register is the first thing a translation gets wrong; follow it strictly.',
    '- Level 1 (ages 3–6) is spoken aloud to a small child who cannot read yet: short sentences, informal address (the familiar "you"), only words a five-year-old knows, warm and playful. Read each sentence aloud in your head: it must sound like a person talking to a child. The Parent guide of level 1 (the "deep" texts and the article) is different: it addresses the adult, in relaxed adult language.',
    '- Level 2 (ages 7–15) is school language: clear, concrete, friendly, informal address. Step texts suit ages 8–11; the Deep dive ("deep" texts and the article) suits ages 13–15 and may use the terms of lower-secondary school science.',
    '- Level 3 (16 and up) is adult non-fiction: precise, dense, confident, with the established scientific terminology of your language. Do not simplify it and do not make it stiff.',
    '- Interface texts (buttons, headings, messages) are short and conventional: use the words that software in your language normally uses. Labels in the 3D scene and inside diagrams must stay very short.',
    'KEEP UNTOUCHED.',
    '- Placeholders in braces such as {city} or {n}: keep the name exactly, move the placeholder where your grammar needs it.',
    '- Plurals: "{n, plural, one {# hour} other {# hours}}". Keep the syntax, translate only the text inside the inner braces, keep "#" (it becomes the number), and give a form for EVERY plural category your language has (for example Slovak and Czech: one, few, other; Polish and Russian: one, few, many, other; German and English: one, other). The form "other" is always required. Forms such as "=0" are kept.',
    '- Markup of long texts: a blank line separates blocks; "## Heading", "### Sub-heading", "- item", "1. item", "> call-out", "= formula", "| a | b |" table rows, **strong**, *emphasis*. Keep the structure line by line; never merge or split table rows or list items.',
    '- Glossary links "[[term-id|shown text]]": never change the id before the bar; translate the shown text and inflect it the way the sentence needs (case, number). Figures "{{fig:figure-id}}" stay exactly as they are, alone on their line. Citations "[^source-id]" stay exactly as they are, attached to the same statement.',
    '- Line breaks inside Labels: the same number as in English (the text after the break is the smaller second line).',
    '- Numbers and facts: never change a value. Units are metric everywhere; write numbers, decimal marks, thousands separators, dates and times of day the way your language does (for example 1,670 km/h becomes 1 670 km/h in Slovak and 1.670 km/h in German). Mathematical symbols and formulas stay as they are.',
    'NAMES. The portal\'s name is translated: Why? / Prečo? / Warum? Names of people keep their usual spelling in your language; places, planets and scientific terms take their established names in your language. The titles of the sources are not part of the job.',
    'CONSISTENCY. Use one word for one thing throughout: Level, Topic, Step, Label, Deep dive, Parent guide, Quiz, Glossary, Sources, Narration. A term that the glossary defines must be translated the same way wherever it appears.',
    'ANSWER FORMAT. Return JSON only: { "entries": [ { "key": "<the key, unchanged>", "text": "<your translation>" } ] } with one entry for every entry of the job, in the same order. Where an entry has "current", that is the existing translation, made from an older English text: revise it to match the English as it is now.',
  ].join('\n');
}
