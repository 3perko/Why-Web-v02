// Content loader: languages, interface texts, topic texts, fonts, placeholders and plurals.
// English is the source language; a translation overrides it key by key, and a missing key shows the English text.
import { prefs, savePrefs } from './prefs.js';

const ROOT = new URL('../', import.meta.url);
const SOURCE = 'en';

export const content = {
  lang: SOURCE,       // current language code
  langs: [],          // [{ code, name }] from content/languages.json
  meta: {},           // content/<lang>/lang.json (merged over English)
  ui: {},             // content/<lang>/ui.json (merged over English)
};

const jsonCache = new Map();
/** Loads a JSON file relative to the site root. A missing file resolves to null (translations may be partial). */
export function loadJson(path, { optional = false } = {}) {
  if (!jsonCache.has(path)) {
    jsonCache.set(path, fetch(new URL(path, ROOT)).then((r) => {
      if (!r.ok) { if (optional) return null; throw new Error(`${path}: HTTP ${r.status}`); }
      return r.json();
    }));
  }
  return jsonCache.get(path);
}

/** Deep merge: values of `over` win when they are non-empty; arrays are merged by index. */
export function merge(base, over) {
  if (over == null || over === '') return base;
  if (typeof base !== 'object' || base === null || typeof over !== 'object') return over;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k of Object.keys(over)) out[k] = merge(base[k], over[k]);
  return out;
}

/** Loads content/<lang>/<file>, merged over the English file. */
export async function loadContent(file) {
  const en = await loadJson(`content/${SOURCE}/${file}`);
  if (content.lang === SOURCE) return en;
  // a translation that does not exist yet is not an error at run time: English shows instead
  const has = content.meta.files ? content.meta.files.includes(file) : true;
  const tr = has ? await loadJson(`content/${content.lang}/${file}`, { optional: true }) : null;
  return typeset(merge(en, tr));
}

/**
 * Typography a language asks for in lang.json. `typography.keepWithNext` lists short words that must not end a line
 * (Slovak one-letter prepositions and conjunctions); the space after each becomes a no-break space, so translators
 * need not type them.
 */
export function typeset(tree) {
  const words = content.meta.typography?.keepWithNext;
  if (!words?.length) return tree;
  const re = new RegExp(`(^|[\\s(„‚«])(${words.join('|')}) (?=\\S)`, 'giu');
  const bind = (s) => s.replace(re, '$1$2\u00a0').replace(re, '$1$2\u00a0');   // twice: two short words in a row
  const walk = (x) => (typeof x === 'string' ? bind(x) : Array.isArray(x) ? x.map(walk)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : x);
  return walk(tree);
}

function pickLanguage(langs) {
  const codes = langs.map((l) => l.code);
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (codes.includes(fromUrl)) return fromUrl;
  if (codes.includes(prefs.lang)) return prefs.lang;
  for (const want of navigator.languages || [navigator.language || '']) {
    const short = String(want).toLowerCase().split('-')[0];
    if (codes.includes(short)) return short;
  }
  return SOURCE;
}

/** Call once per page before anything shows text. */
export async function initContent() {
  content.langs = (await loadJson('content/languages.json')).languages;
  content.lang = pickLanguage(content.langs);
  const [enMeta, enUi, fonts] = await Promise.all([loadJson(`content/${SOURCE}/lang.json`), loadJson(`content/${SOURCE}/ui.json`), loadJson('fonts/fonts.json')]);
  content.meta = enMeta; content.ui = enUi;
  if (content.lang !== SOURCE) {
    content.meta = await loadJson(`content/${content.lang}/lang.json`);     // settings stand alone: nothing is taken from English
    content.ui = typeset(merge(enUi, await loadJson(`content/${content.lang}/ui.json`, { optional: true })));
  }
  document.documentElement.lang = content.lang;
  installFonts(fonts);
  return content;
}

/** Switching the language reloads the page: every text, font and number format may change. */
export function setLanguage(code) {
  prefs.lang = code; savePrefs();
  const q = new URLSearchParams(location.search); q.set('lang', code);
  location.search = '?' + q;
}

/* ------------------------------------------------------------------ fonts */
// A language names one family per role in lang.json; the files come from fonts/fonts.json.
function installFonts(reg) {
  const roles = content.meta.fonts || {}, subsets = content.meta.subsets || ['latin'];
  const families = [...new Set(Object.values(roles))];
  let css = '';
  for (const name of families) {
    const f = reg.families[name];
    if (!f) continue;
    for (const style of f.styles) for (const sub of subsets) {
      if (!f.subsets.includes(sub)) continue;
      const url = new URL(`fonts/${f.dir}/${f.dir}-${sub}-wght-${style}.woff2`, ROOT);
      css += `@font-face{font-family:"${name}";font-style:${style};font-weight:${f.weight};font-display:swap;src:url("${url}") format("woff2");unicode-range:${reg.subsets[sub]}}\n`;
    }
  }
  const fallback = content.meta.fallbackFonts || 'system-ui, "Segoe UI", Roboto, sans-serif';
  const vars = Object.entries(roles).map(([role, name]) => `--font-${role}:"${name}", ${role === 'reading' ? 'Georgia, "Times New Roman", serif' : fallback};`).join('');
  const el = document.createElement('style');
  el.textContent = `${css}:root{${vars}}`;
  document.head.append(el);
}

/** Resolves when the font of a role is usable, e.g. before text is drawn onto a canvas. */
export async function fontReady(role, weight = 700) {
  const name = (content.meta.fonts || {})[role];
  if (!name || !document.fonts) return;
  try { await document.fonts.load(`${weight} 32px "${name}"`); } catch { /* the fallback font is used */ }
}
export const fontFamily = (role) => `"${(content.meta.fonts || {})[role] || 'sans-serif'}", system-ui, sans-serif`;

/* ------------------------------------------------------------------ numbers, placeholders, plurals */
const locale = () => content.meta.locale || content.lang;
const nf = new Map();
/** A number in the language's own format: num(1670) -> "1,670" / "1 670" / "1.670". */
export function num(x, digits = 0) {
  const key = locale() + digits;
  if (!nf.has(key)) nf.set(key, new Intl.NumberFormat(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  return nf.get(key).format(x);
}

function closing(str, open) {
  let depth = 0;
  for (let i = open; i < str.length; i++) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

function plural(n, body, params) {
  const forms = {};
  for (let i = 0; i < body.length;) {
    const m = /\s*(=\d+|\w+)\s*\{/y; m.lastIndex = i;
    const hit = m.exec(body);
    if (!hit) break;
    const open = m.lastIndex - 1, end = closing(body, open);
    if (end < 0) break;
    forms[hit[1]] = body.slice(open + 1, end);
    i = end + 1;
  }
  const rule = new Intl.PluralRules(locale()).select(Number(n));
  const chosen = forms['=' + n] ?? forms[rule] ?? forms.other ?? '';
  return format(chosen.replace(/#/g, num(Number(n))), params);
}

/**
 * Fills a text: "{name}" placeholders, "{n, number}" and "{n, plural, one {# hour} few {…} other {# hours}}".
 * Plural categories are those of Intl.PluralRules for the current language, so three- and four-form languages work.
 */
export function format(str, params = {}) {
  if (typeof str !== 'string' || str.indexOf('{') < 0) return str;
  let out = '';
  for (let i = 0; i < str.length;) {
    if (str[i] !== '{') { out += str[i++]; continue; }
    const end = closing(str, i);
    if (end < 0) { out += str.slice(i); break; }
    const body = str.slice(i + 1, end), m = /^\s*(\w+)\s*(?:,\s*(\w+)\s*(?:,([\s\S]*))?)?$/.exec(body);
    if (!m) out += '{' + body + '}';
    else if (m[2] === 'plural') out += plural(params[m[1]], m[3] || '', params);
    else if (m[2] === 'number') out += num(Number(params[m[1]]));
    else { const v = params[m[1]]; out += v == null ? '' : typeof v === 'number' ? num(v) : String(v); }
    i = end + 1;
  }
  return out;
}

const reported = new Set();
/** A missing key is a defect: it is reported once on the console (the screenshot tool fails on it) and shown as the key. */
export function missing(key) {
  if (!reported.has(key)) { reported.add(key); console.error(`[content] missing key: ${key}`); }
  return `⟦${key}⟧`;
}

/** Reads "a.b.c" from an object. */
export function pick(obj, path) {
  let o = obj;
  for (const k of path.split('.')) { if (o == null) return undefined; o = o[k]; }
  return o;
}

/** Interface text by key, e.g. ui('step.count', { i: 2, n: 6 }). */
export function ui(key, params) {
  const s = pick(content.ui, key);
  return typeof s === 'string' ? format(s, params) : missing('ui.' + key);
}

/* ------------------------------------------------------------------ sentences */
/** Splits a text into sentences with Intl.Segmenter, which also works for languages without spaces. */
export function sentences(text) {
  const s = String(text);
  if (typeof Intl.Segmenter === 'function') {
    return [...new Intl.Segmenter(content.lang, { granularity: 'sentence' }).segment(s)].map((x) => x.segment).filter((x) => x.trim());
  }
  return s.match(/[^.!?…]+(?:[.!?…]+["”]?|$)\s*/g) || [s];
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ESC[c]);

/** A time of day from hours (14.5 -> "14:30"), written in the language's own way. */
export function timeOfDay(hours) {
  const h = ((hours % 24) + 24) % 24;
  return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1) + Math.round(h * 60) * 60000));
}

/** A date of a non-leap year from its day number (1…365), written in the language's own way. */
export function dayOfYearName(n) {
  const d = new Date(Date.UTC(2023, 0, Math.round(n)));
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d);
}
