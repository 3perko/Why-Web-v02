// Shared by tools/check.mjs, tools/i18n.mjs and tools/search.mjs: where the site is, reading and writing its files,
// command-line arguments. No dependencies.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
/** --key=value options, --flags and the remaining positional arguments of the command line. */
export const args = {
  positional: argv.filter((a) => !a.startsWith('--')),
  opt(key, fallback) { const a = argv.find((x) => x.startsWith(`--${key}=`)); return a ? a.slice(key.length + 3) : fallback; },
  flag(key) { return argv.includes(`--${key}`); },
};

/** The site the tool works on. --root=<dir> (or the environment variable WHY_ROOT) points a tool at a copy, for trying things out. */
export const ROOT = resolve(args.opt('root') || process.env.WHY_ROOT || fileURLToPath(new URL('../..', import.meta.url)));
export const SOURCE = 'en';

/** Absolute path of a site file from its parts. */
export const at = (...parts) => join(ROOT, ...parts);
/** Path relative to the site root with forward slashes, as it is printed and as it is stored in files. */
export const rel = (file) => relative(ROOT, file).split(sep).join('/');
export const posix = (p) => String(p).replace(/\\/g, '/');
export const exists = (file) => existsSync(file);
export const isDir = (file) => { try { return statSync(file).isDirectory(); } catch { return false; } };
export const isFile = (file) => { try { return statSync(file).isFile(); } catch { return false; } };
export const size = (file) => { try { return statSync(file).size; } catch { return 0; } };
export const read = (file) => readFileSync(file, 'utf8').replace(/^﻿/, '');

/** Names in a directory (sorted); nothing when it does not exist. */
export function list(dir) {
  try { return readdirSync(dir).sort(); } catch { return []; }
}

/** All files under a directory, as absolute paths. `skip(relativePath, isDirectory)` leaves things out. */
export function walk(dir, skip = () => false, out = []) {
  for (const name of list(dir)) {
    const file = join(dir, name), d = isDir(file);
    if (skip(rel(file), d)) continue;
    if (d) walk(file, skip, out); else out.push(file);
  }
  return out;
}

/** Parses a JSON file. Throws an Error whose message names the file. */
export function readJson(file) {
  let text;
  try { text = read(file); } catch { throw new Error(`${rel(file)}: the file does not exist`); }
  try { return JSON.parse(text); } catch (e) { throw new Error(`${rel(file)}: not valid JSON (${e.message})`); }
}
/** Like readJson, but a missing or broken file gives the fallback. */
export function readJsonOr(file, fallback = null) {
  try { return readJson(file); } catch { return fallback; }
}
/** Writes JSON the one way every tool does: 2 spaces, trailing newline, LF. */
export function writeJson(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}
export function writeText(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** Imports a module of the site (catalogue.js, topics/<id>/topic.js): plain data, safe to load in Node. */
export async function importSite(file) {
  return import(pathToFileURL(file).href);
}

/** The languages offered: [{ code, name }]. English first. */
export function languages() {
  const data = readJson(at('content', 'languages.json'));
  return Array.isArray(data.languages) ? data.languages : [];
}

/** Today's date as YYYY-MM-DD. */
export const today = () => new Date().toISOString().slice(0, 10);

/** Stops the tool with a message for the person at the terminal. */
export function die(message, code = 1) {
  console.error(message);
  process.exit(code);
}
