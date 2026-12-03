// The translation workflow. English is the source language; a translation is produced by an LLM and nobody reviews it,
// so every file goes through the back-translation safeguard before it counts (proposal, section 7).
//
//   node tools/i18n.mjs status [lang]                              what each file of a language still needs
//   node tools/i18n.mjs export  <lang> <file> [--all] [--only=levels.1,figures] [--out=job.json]
//   node tools/i18n.mjs import  <lang> <file> <result.json>        validates, writes the file, stores the source fingerprints
//   node tools/i18n.mjs back    <lang> <file> [--only=…] [--out=back-job.json]      a job WITHOUT the English text
//   node tools/i18n.mjs compare <lang> <file> <back-result.json> [--out=compare.json]
//   node tools/i18n.mjs record  <lang> <file> <findings.json> [--apply]             writes the safeguard record
//
// <file> is ui.json, catalogue.json, glossary.json or topics/<id>.json ("ui", "topics/day-and-night" and
// "day-and-night" are understood too). lang.json of a language is written by hand: it holds settings, not prose.
//
// One round for one file:
//   1. export   -> a translator (an LLM instance) answers with { "entries": [{ "key", "text" }] }
//   2. import   -> content/<lang>/<file> and content/<lang>/.i18n.json
//   3. back     -> a second translator, who must not see the English, translates it back into English
//   4. compare  -> a reviewer judges, key by key, whether the meaning survived, and answers with
//                  { "findings": [{ "key", "problem", "fix" }] }   (fix = the corrected translation of that key)
//   5. record --apply   -> the fixes are written, and content/<lang>/<file minus .json>.safeguard.json says "passed"
// tools/check.mjs fails while a translation is missing or stale, or was changed after its safeguard record.
import { readFileSync } from 'node:fs';
import { args, die, exists, isFile, languages, readJson, readJsonOr, rel, SOURCE, today, writeJson } from './lib/site.mjs';
import {
  compareWithEnglish, contentFiles, contentPath, contextFor, fileName, fileState, fingerprint, languageName, loadTrack, ordered,
  rebuild, safeguardPath, safeguardState, trackPath, translatorBrief,
} from './lib/texts.mjs';

const USAGE = `The translation workflow of Why? (English is the source language).

  node tools/i18n.mjs status [lang]
      Per file: translated, missing, stale (English changed since), untracked, extra, and the state of the safeguard.

  node tools/i18n.mjs export <lang> <file> [--all] [--only=<key prefix>,…] [--out=job.json]
      A translation job: { language, file, brief, entries: [{ key, context, english, current? }] }.
      Only missing and stale keys unless --all. Without --out the job is printed.

  node tools/i18n.mjs import <lang> <file> <result.json>
      result.json: { "entries": [{ "key", "text" }] } or { "key": "text", … }. Entries that break placeholders, plural
      syntax or markup ids are refused one by one; the rest is written. May be run again with further parts.

  node tools/i18n.mjs back <lang> <file> [--only=<key prefix>,…] [--out=back-job.json]
      A back-translation job without any English: { language, file, instructions, entries: [{ key, text }] }.

  node tools/i18n.mjs compare <lang> <file> <back-result.json> [--out=compare.json]
      Pairs English and back-translation for the reviewer: entries: [{ key, context, english, translation, back }].

  node tools/i18n.mjs record <lang> <file> <findings.json> [--apply]
      findings.json: { "findings": [{ "key", "problem", "fix" }] } (an empty list when nothing was found).
      --apply writes each fix into the translation first. Writes <file minus .json>.safeguard.json: status "passed"
      when every finding is fixed in the translation, otherwise "open".

  <file>: ui.json | catalogue.json | glossary.json | topics/<topic-id>.json
`;

const [command, langArg, fileArg, inputArg] = args.positional;
if (!command || command === 'help' || args.flag('help')) { console.log(USAGE); process.exit(command ? 0 : 1); }

let LANGS;
try { LANGS = languages(); } catch (e) { die(e.message); }
const language = (code) => {
  if (!code) die(`Which language? One of: ${LANGS.filter((l) => l.code !== SOURCE).map((l) => l.code).join(', ')}\n\n${USAGE}`);
  if (code === SOURCE) die('English is the source language: it is written, not translated.');
  const known = LANGS.find((l) => l.code === code);
  if (!known) console.error(`Note: "${code}" is not listed in content/languages.json yet; the page will not offer it.`);
  return known || { code, name: code };
};
/** The locale of a language decides its plural categories; lang.json may not exist yet. */
const localeOf = (lang) => (readJsonOr(contentPath(lang, 'lang.json'), {}) || {}).locale || lang;

function target(lang, given) {
  if (!given) die(`Which file? One of: ${contentFiles().join(', ')}`);
  const file = fileName(given);
  if (file === 'lang.json') die('lang.json is written by hand (name, locale, voices, fonts, subsets, narration rate, pronunciation list): it is not translated by this tool.');
  const enPath = contentPath(SOURCE, file);
  if (!isFile(enPath)) die(`There is no English file ${rel(enPath)}. Files: ${contentFiles().join(', ')}`);
  let english, translation = null;
  try { english = readJson(enPath); } catch (e) { die(e.message); }
  const path = contentPath(lang, file);
  if (exists(path)) { try { translation = readJson(path); } catch (e) { die(e.message); } }
  const track = loadTrack(lang);
  return { file, english, translation, path, track, state: fileState(english, translation, track.files[file]) };
}

const prefixes = () => (args.opt('only', '') ? args.opt('only', '').split(',').filter(Boolean) : null);
const wanted = (key, only) => !only || only.some((p) => key === p || key.startsWith(p.endsWith('.') ? p : `${p}.`));

function output(data, what) {
  const out = args.opt('out', '');
  if (!out) { console.log(JSON.stringify(data, null, 2)); return; }
  writeJson(out, data);
  console.error(`${what}: ${data.entries.length} ${data.entries.length === 1 ? 'entry' : 'entries'} -> ${out}`);
}

const readFileSyncText = (path) => readFileSync(path, 'utf8').replace(/^﻿/, '');

/** Result files come from an LLM: accept { entries: [{ key, text }] }, a bare list, or a flat { key: text } map. */
function readEntries(path, field = 'text') {
  if (!path) die(`Which result file?\n\n${USAGE}`);
  let data;
  try { data = JSON.parse(readFileSyncText(path)); } catch (e) { die(`${path}: cannot be read as JSON (${e.message})`); }
  const list = Array.isArray(data) ? data : Array.isArray(data.entries) ? data.entries : null;
  if (list) return list.filter((e) => e && typeof e.key === 'string').map((e) => ({ key: e.key, text: e[field] ?? e.text ?? e.translation ?? e.back }));
  if (data && typeof data === 'object') return Object.entries(data).filter(([, v]) => typeof v === 'string').map(([key, text]) => ({ key, text }));
  return die(`${path}: expected { "entries": [{ "key", "${field}" }] }`);
}

/** Texts arrive from a model: composed characters, and no stray space around a text whose English has none. */
const tidy = (text, english) => { const t = String(text).normalize('NFC').replace(/\r\n/g, '\n'); return english === english.trim() ? t.trim() : t; };

function saveTranslation(lang, t) {
  writeJson(t.path, rebuild(t.english, t.state.tr));
  const order = Object.keys(t.state.en);
  t.track.files[t.file] = ordered(Object.fromEntries(Object.entries(t.track.files[t.file] || {}).filter(([k]) => k in t.state.tr)), order);
  t.track.files = ordered(t.track.files, contentFiles());
  writeJson(trackPath(lang), t.track);
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const some = (keys, n = 6) => keys.slice(0, n).join(', ') + (keys.length > n ? `, … (+${keys.length - n})` : '');

/* ------------------------------------------------------------------ status */
function status() {
  const langs = langArg ? [language(langArg)] : LANGS.filter((l) => l.code !== SOURCE);
  let open = 0;
  for (const lang of langs) {
    console.log(`\n${lang.name} (${lang.code})${isFile(contentPath(lang.code, 'lang.json')) ? '' : `   content/${lang.code}/lang.json is missing: write it by hand first`}`);
    console.log(`  ${'file'.padEnd(30)} ${['translated', 'missing', 'stale', 'untracked', 'extra'].map((h) => h.padStart(10)).join(' ')}   safeguard`);
    const track = loadTrack(lang.code);
    for (const file of contentFiles()) {
      let english, translation = null, note = '';
      try { english = readJson(contentPath(SOURCE, file)); } catch (e) { console.log(`  ${file.padEnd(30)} ${e.message}`); open++; continue; }
      if (exists(contentPath(lang.code, file))) { try { translation = readJson(contentPath(lang.code, file)); } catch { note = '  (the file is not valid JSON)'; } }
      const s = fileState(english, translation, track.files[file]);
      const record = readJsonOr(safeguardPath(lang.code, file), null), g = safeguardState(record, s.tr, s.translated);
      const guard = !s.translated.length ? '-' : g.status === 'none' ? 'not run' : g.status === 'open' ? `open (${plural((record.findings || []).length, 'finding')})`
        : g.status === 'outdated' ? `outdated (${plural(g.changed.length + g.uncovered.length, 'key')} changed since ${record.date})` : `passed ${record.date}`;
      console.log(`  ${file.padEnd(30)} ${[s.translated, s.missing, s.stale, s.untracked, s.extra].map((k) => String(k.length).padStart(10)).join(' ')}   ${guard}${note}`);
      if (s.missing.length || s.stale.length || s.untracked.length || (s.translated.length && g.status !== 'passed')) open++;
    }
  }
  console.log(open ? '\nstale = the English text changed after the translation was made; untracked = translated without this tool, so nobody knows from which English text.\nNext: export -> import -> back -> compare -> record (node tools/i18n.mjs help).' : '\nEvery file is translated, up to date and safeguarded.');
  process.exit(0);
}

/* ------------------------------------------------------------------ export */
function exportJob() {
  const lang = language(langArg), t = target(lang.code, fileArg), only = prefixes(), all = args.flag('all');
  const stale = new Set([...t.state.stale, ...t.state.untracked]);
  const keys = Object.keys(t.state.en).filter((k) => wanted(k, only) && (all || !(k in t.state.tr) || stale.has(k)));
  const entries = keys.map((key) => {
    const e = { key, context: contextFor(t.file, key, t.state.en[key], t.english), english: t.state.en[key] };
    if (key in t.state.tr) e.current = t.state.tr[key];
    return e;
  });
  output({ language: lang.code, file: t.file, brief: translatorBrief(lang), entries }, `Translation job for ${lang.code}/${t.file}`);
  if (!entries.length) console.error(all ? 'The English file has no texts under that prefix.' : 'Nothing is missing or stale. Use --all to export every key.');
}

/* ------------------------------------------------------------------ import */
function importResult() {
  const lang = language(langArg), t = target(lang.code, fileArg), locale = localeOf(lang.code);
  const entries = readEntries(inputArg), refused = [];
  let written = 0, same = 0;
  t.track.files[t.file] = t.track.files[t.file] || {};
  for (const { key, text } of entries) {
    if (!(key in t.state.en)) { refused.push([key, 'English has no such key']); continue; }
    if (typeof text !== 'string') { refused.push([key, 'the entry has no "text"']); continue; }
    const clean = tidy(text, t.state.en[key]), problems = compareWithEnglish(t.file, key, t.state.en[key], clean, locale);
    if (problems.length) { refused.push([key, problems.join('; ')]); continue; }
    if (t.state.tr[key] === clean) same++; else written++;
    t.state.tr[key] = clean;
    t.track.files[t.file][key] = fingerprint(t.state.en[key]);
  }
  saveTranslation(lang.code, t);
  const after = fileState(t.english, readJson(t.path), t.track.files[t.file]);
  console.log(`${lang.code}/${t.file}: ${plural(written, 'text')} written${same ? `, ${same} unchanged` : ''}, ${refused.length} refused.`);
  for (const [key, why] of refused) console.log(`  ✗ ${key}: ${why}`);
  console.log(`Now: ${after.translated.length} translated, ${after.missing.length} missing, ${after.stale.length} stale${after.untracked.length ? `, ${after.untracked.length} untracked` : ''}${after.extra.length ? `, ${after.extra.length} extra` : ''}.`);
  const record = readJsonOr(safeguardPath(lang.code, t.file), null);
  if (written && record) console.log('The translation changed after its safeguard record: run back -> compare -> record again.');
  else if (!after.missing.length && !after.stale.length && !record) console.log(`Next: node tools/i18n.mjs back ${lang.code} ${t.file} --out=back-job.json`);
  process.exit(refused.length ? 1 : 0);
}

/* ------------------------------------------------------------------ back-translation */
function backJob() {
  const lang = language(langArg), t = target(lang.code, fileArg), only = prefixes();
  const keys = t.state.translated.filter((k) => wanted(k, only));
  if (!keys.length) die(`${lang.code}/${t.file} has no translated texts${only ? ' under that prefix' : ''}.`);
  const name = `${languageName(lang)} (${lang.code})`;
  const instructions = [
    `Each entry is a text in ${name} from an interactive encyclopedia for children, teenagers and adults. Translate every text into English.`,
    'Translate what the text says, as literally as English allows: do not improve it, do not correct it, do not smooth over anything odd, and do not guess what an original might have said. If a sentence is ambiguous, clumsy, childish or wrong, the English must be ambiguous, clumsy, childish or wrong in the same way. Keep the register (a text spoken to a small child stays that way; a technical text stays technical).',
    'Copy unchanged: placeholders in braces such as {city}; plural blocks such as "{n, plural, one {…} few {…} other {…}}" keep their syntax and every form, with the text inside each form translated; markup (##, -, |, =, >, **, *); the id before the bar in [[id|shown text]] (translate the shown text); {{fig:id}}; [^id]; line breaks; numbers and units exactly as written.',
    'You are given no source text and must not look for one. Answer with JSON only: { "entries": [ { "key": "<the key, unchanged>", "text": "<your English translation>" } ] }, one entry for every entry of the job, in the same order.',
  ].join('\n');
  output({ language: lang.code, file: t.file, instructions, entries: keys.map((key) => ({ key, text: t.state.tr[key] })) }, `Back-translation job for ${lang.code}/${t.file} (contains no English)`);
  if (t.state.missing.length) console.error(`Note: ${plural(t.state.missing.length, 'key')} of ${t.file} ${t.state.missing.length === 1 ? 'is' : 'are'} not translated yet and not in the job.`);
}

function compare() {
  const lang = language(langArg), t = target(lang.code, fileArg);
  const back = new Map(readEntries(inputArg, 'back').map((e) => [e.key, e.text]));
  const entries = [], notBack = [];
  for (const key of t.state.translated) {
    if (typeof back.get(key) !== 'string' || !back.get(key).trim()) { notBack.push(key); continue; }
    entries.push({ key, context: contextFor(t.file, key, t.state.en[key], t.english), english: t.state.en[key], translation: t.state.tr[key], back: back.get(key) });
  }
  const unknown = [...back.keys()].filter((k) => !(k in t.state.tr));
  const instructions = [
    `Translation safeguard for ${lang.code}/${t.file}. Each entry holds the English source ("english"), its translation ("translation") and an English back-translation of that translation ("back"), made by a translator who never saw the source.`,
    'Compare "english" with "back" for meaning, entry by entry. Report an entry only when the meaning did not survive: a fact, number, unit, name or direction changed; something was added or left out; a term was translated as a different thing; the instruction to the reader changed; the register is wrong for the audience named in "context" (for example adult vocabulary in a text spoken to a small child). Differences of wording that mean the same are not findings; the back-translation is deliberately literal.',
    'Before reporting, read "translation" itself: the fault may lie in the back-translation. Report only real faults of the translation.',
    'Answer with JSON only: { "findings": [ { "key": "<key>", "problem": "<what is wrong, in one or two sentences>", "fix": "<the complete corrected translation of this key, in the target language>" } ] }. The fix replaces the whole text of the key, so it must keep placeholders, plural syntax, markup, ids and line breaks. An empty list means that every entry passed.',
  ].join('\n');
  const data = { language: lang.code, file: t.file, instructions, entries };
  if (notBack.length) data.notBackTranslated = notBack;
  output(data, `Comparison for ${lang.code}/${t.file}`);
  if (notBack.length) console.error(`✗ ${plural(notBack.length, 'translated key')} missing from the back-translation: ${some(notBack)}\n  The safeguard covers a file only when every key was translated back. Run "back" for them (--only=…) and compare again.`);
  if (unknown.length) console.error(`Note: the back-translation has ${plural(unknown.length, 'key')} that the translation does not have: ${some(unknown)}`);
  process.exit(notBack.length ? 1 : 0);
}

/* ------------------------------------------------------------------ safeguard record */
function record() {
  const lang = language(langArg), t = target(lang.code, fileArg), locale = localeOf(lang.code);
  if (!inputArg) die(`Which findings file?\n\n${USAGE}`);
  let data;
  try { data = JSON.parse(readFileSyncText(inputArg)); } catch (e) { die(`${inputArg}: cannot be read as JSON (${e.message})`); }
  const list = Array.isArray(data) ? data : data && Array.isArray(data.findings) ? data.findings : null;
  if (!list) die(`${inputArg}: expected { "findings": [{ "key", "problem", "fix" }] } (an empty list when nothing was found)`);
  if (!t.state.translated.length) die(`${lang.code}/${t.file} has no translated texts: there is nothing to record.`);

  const findings = [], unresolved = [];
  let applied = 0;
  for (const f of list) {
    const key = String(f.key ?? ''), problem = String(f.problem ?? ''), fix = typeof f.fix === 'string' ? f.fix : '';
    findings.push({ key, problem, fix });
    if (!(key in t.state.en)) { unresolved.push([key, 'English has no such key']); continue; }
    if (!fix.trim()) { unresolved.push([key, 'the finding has no fix']); continue; }
    const clean = tidy(fix, t.state.en[key]);
    if (args.flag('apply') && t.state.tr[key] !== clean) {
      const problems = compareWithEnglish(t.file, key, t.state.en[key], clean, locale);
      if (problems.length) { unresolved.push([key, `the fix was refused: ${problems.join('; ')}`]); continue; }
      t.state.tr[key] = clean; applied++;
      t.track.files[t.file] = t.track.files[t.file] || {};
      t.track.files[t.file][key] = fingerprint(t.state.en[key]);
    }
    if (fingerprint(t.state.tr[key] ?? '') !== fingerprint(clean)) unresolved.push([key, 'the translation does not contain the fix (import it, or run record with --apply)']);
  }
  if (applied) saveTranslation(lang.code, t);

  const keys = Object.keys(t.state.en).filter((k) => k in t.state.tr);
  const out = {
    file: t.file,
    language: lang.code,
    date: today(),
    method: 'back-translation by an independent LLM instance that did not see the English source, compared for meaning',
    entries: keys.length,
    findings,
    status: unresolved.length ? 'open' : 'passed',
    fingerprints: Object.fromEntries(keys.map((k) => [k, fingerprint(t.state.tr[k])])),
  };
  writeJson(safeguardPath(lang.code, t.file), out);
  console.log(`${rel(safeguardPath(lang.code, t.file))}: ${out.status} · ${plural(out.entries, 'text')} covered, ${plural(findings.length, 'finding')}${applied ? `, ${plural(applied, 'fix', 'fixes')} written into the translation` : ''}.`);
  for (const [key, why] of unresolved) console.log(`  ✗ ${key}: ${why}`);
  const missing = Object.keys(t.state.en).length - keys.length;
  if (missing) console.log(`Note: ${plural(missing, 'key')} of ${t.file} ${missing === 1 ? 'is' : 'are'} not translated yet; ${missing === 1 ? 'it' : 'they'} will need a safeguard run of ${missing === 1 ? 'its' : 'their'} own.`);
  process.exit(unresolved.length ? 1 : 0);
}

const commands = { status, export: exportJob, import: importResult, back: backJob, compare, record };
if (!commands[command]) die(`Unknown command "${command}".\n\n${USAGE}`);
commands[command]();
