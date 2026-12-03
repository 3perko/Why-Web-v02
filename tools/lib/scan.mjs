// Static reading of JavaScript source for tools/check.mjs: no parser, no dependencies. A small lexer tells code from
// comments, strings, template literals and regular expressions; on top of it: calls with their arguments, the content
// keys an argument can stand for, and the imports of a file. It is deliberately modest: what it cannot decide it
// reports as "dynamic" instead of guessing.

const REGEX_AFTER_WORD = /(?:^|[^\w$.])(?:return|typeof|case|in|of|do|else|void|delete|throw|new|yield|await)$/;

/**
 * Lexes a source text. Returns two texts of the same length as the source, so that positions agree:
 *   code  — comments replaced by spaces (strings intact);
 *   blank — comments, the contents of strings, of template literals (but not their ${…} expressions) and of
 *           regular expressions replaced by spaces: safe for matching brackets and finding calls.
 * and strings: the values of all plain string literals.
 */
export function lex(src) {
  const n = src.length, code = src.split(''), blank = src.split(''), strings = [];
  const wipe = (arr, a, b) => { for (let i = a; i < b; i++) if (arr[i] !== '\n' && arr[i] !== '\r') arr[i] = ' '; };
  const stack = [];                       // open template literals: brace depth of the ${…} expression being read
  let i = 0, last = '';                   // last = previous significant character of code
  const lastWord = () => { let j = i - 1; while (j >= 0 && /\s/.test(src[j])) j--; let k = j; while (k >= 0 && /[\w$.]/.test(src[k])) k--; return src.slice(Math.max(0, k), j + 1); };

  const template = () => {                // i is just after a backtick or after the "}" that ends an expression
    const start = i;
    while (i < n) {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === '`') { wipe(blank, start, i); i++; last = '`'; return; }
      if (src[i] === '$' && src[i + 1] === '{') { wipe(blank, start, i); i += 2; stack.push(0); last = '{'; return; }
      i++;
    }
    wipe(blank, start, n);
  };

  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? n : e; wipe(code, i, end); wipe(blank, i, end); i = end; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; wipe(code, i, end); wipe(blank, i, end); i = end; continue; }
    if (c === '\'' || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      strings.push(unescape(src.slice(i + 1, j)));
      wipe(blank, i + 1, j); i = j + 1; last = c; continue;
    }
    if (c === '`') { i++; template(); continue; }
    if (c === '/') {
      const regex = last === '' || '(,=:[!&|?{};+-*%<>~^'.includes(last) || REGEX_AFTER_WORD.test(lastWord());
      if (regex) {
        let j = i + 1, cls = false;
        while (j < n && src[j] !== '\n') {
          if (src[j] === '\\') { j += 2; continue; }
          if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break;
          j++;
        }
        wipe(blank, i + 1, j); i = j + 1;
        while (i < n && /[a-z]/i.test(src[i])) i++;
        last = '/'; continue;
      }
    }
    if (stack.length) {
      if (c === '{') stack[stack.length - 1]++;
      else if (c === '}') {
        if (stack[stack.length - 1] === 0) { stack.pop(); i++; template(); continue; }
        stack[stack.length - 1]--;
      }
    }
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return { src, code: code.join(''), blank: blank.join(''), strings };
}

function unescape(body) {
  return body.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, e) => {
    if (e[0] === 'u' && e[1] === '{') return String.fromCodePoint(parseInt(e.slice(2, -1), 16));
    if ((e[0] === 'u' || e[0] === 'x') && e.length > 1) return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }[e] ?? e;
  });
}

export const lineOf = (text, index) => { let line = 1; for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++; return line; };

const OPEN = '([{', CLOSE = ')]}';
/** Index of the bracket that closes the one at `open` (in a blanked text), or -1. */
export function matching(blank, open) {
  let depth = 0;
  for (let i = open; i < blank.length; i++) {
    if (OPEN.includes(blank[i])) depth++;
    else if (CLOSE.includes(blank[i]) && --depth === 0) return i;
  }
  return -1;
}

/** Splits the range [a, b) at top-level commas. Returns [[start, end], …]. */
function splitTop(blank, a, b, isSeparator = (i) => blank[i] === ',') {
  const parts = [];
  let depth = 0, start = a;
  for (let i = a; i < b; i++) {
    const c = blank[i];
    if (OPEN.includes(c)) depth++;
    else if (CLOSE.includes(c)) depth--;
    else if (depth === 0) {
      const len = isSeparator(i);
      if (len) { parts.push([start, i]); start = i + (len === true ? 1 : len); i = start - 1; }
    }
  }
  parts.push([start, b]);
  return parts;
}

/**
 * Every call whose callee matches `callee` (a regular expression source that ends before the "(").
 * Returns [{ index, line, args: [{ a, b }], open, close }]; an argument is a range of the source.
 */
export function calls(lx, callee) {
  const out = [], re = new RegExp(`${callee}\\s*\\(`, 'g');
  for (let m; (m = re.exec(lx.blank));) {
    const open = m.index + m[0].length - 1, close = matching(lx.blank, open);
    if (close < 0) continue;
    const inner = lx.blank.slice(open + 1, close).trim() ? splitTop(lx.blank, open + 1, close) : [];
    out.push({ index: m.index, line: lineOf(lx.src, m.index), open, close, args: inner.map(([a, b]) => ({ a, b })) });
  }
  return out;
}

const trimRange = (text, a, b) => { while (a < b && /\s/.test(text[a])) a++; while (b > a && /\s/.test(text[b - 1])) b--; return [a, b]; };

/**
 * What content keys can the expression in [a, b) stand for?
 *   { exact: ['key', …], patterns: [RegExp, …], dynamic: boolean }
 * A string literal is exact; a ternary or "a || b" gives the keys of its branches; a template literal with ${…} or a
 * concatenation gives a pattern; null, undefined and '' give nothing; anything else is dynamic (not decidable here).
 */
export function keysOf(lx, a, b, out = { exact: [], patterns: [], dynamic: false }) {
  [a, b] = trimRange(lx.src, a, b);
  if (a >= b) return out;
  const { src, blank } = lx;
  while (blank[a] === '(' && matching(blank, a) === b - 1) [a, b] = trimRange(src, a + 1, b - 1);
  const text = src.slice(a, b);

  // cond ? x : y
  let depth = 0, q = -1, colon = -1, nested = 0;
  for (let i = a; i < b; i++) {
    const c = blank[i];
    if (OPEN.includes(c)) depth++; else if (CLOSE.includes(c)) depth--;
    else if (depth === 0 && c === '?') {
      if (blank[i + 1] === '?') { i++; continue; }
      if (blank[i + 1] === '.' && !/\d/.test(blank[i + 2] || '')) continue;
      if (q < 0) q = i; else nested++;
    } else if (depth === 0 && c === ':' && q >= 0) { if (nested) nested--; else { colon = i; break; } }
  }
  if (q >= 0 && colon >= 0) { keysOf(lx, q + 1, colon, out); keysOf(lx, colon + 1, b, out); return out; }

  // x || y,  x ?? y
  const alt = splitTop(blank, a, b, (i) => ((blank[i] === '|' && blank[i + 1] === '|') || (blank[i] === '?' && blank[i + 1] === '?') ? 2 : 0));
  if (alt.length > 1) { for (const [s, e] of alt) keysOf(lx, s, e, out); return out; }

  if (/^(null|undefined|false|void 0|''|""|``)$/.test(text)) return out;
  if (/^(['"])(?:\\.|(?!\1)[^\\\n])*\1$/.test(text)) { out.exact.push(unescape(text.slice(1, -1))); return out; }
  if (text[0] === '`' && text[text.length - 1] === '`' && !/`/.test(blank.slice(a + 1, b - 1))) {
    if (!text.includes('${')) { out.exact.push(unescape(text.slice(1, -1))); return out; }
    // static parts stay, each ${…} becomes a wildcard
    let source = '^', i = a + 1, numeric = 0;
    while (i < b - 1) {
      if (src[i] === '$' && src[i + 1] === '{') { const close = matching(blank, i + 1); if (close < 0) break; source += '(.+)'; numeric++; i = close + 1; } else { source += src[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); i++; }
    }
    const re = new RegExp(source + '$'); re.holes = numeric; re.template = text;
    out.patterns.push(re); return out;
  }
  // 'prefix' + x
  const sum = splitTop(blank, a, b, (i) => blank[i] === '+' && blank[i + 1] !== '+' && blank[i - 1] !== '+');
  if (sum.length > 1) {
    let source = '^', literal = false;
    for (const [s0, e0] of sum) {
      const [s, e] = trimRange(src, s0, e0), part = src.slice(s, e);
      if (/^(['"])(?:\\.|(?!\1)[^\\\n])*\1$/.test(part)) { literal = true; source += unescape(part.slice(1, -1)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); } else source += '(.+)';
    }
    if (literal) { const re = new RegExp(source + '$'); re.template = text; out.patterns.push(re); return out; }
  }
  out.dynamic = true;
  return out;
}

/**
 * The values of every `name: <expression>` property inside the range [a, b), at any depth (a control spec and the
 * options inside it). Returns ranges; a shorthand property ({ label }) is returned as the range of the name itself.
 */
export function properties(lx, a, b, name) {
  const out = [], re = new RegExp(`(?<![\\w$.])${name}\\s*(:|,|\\})`, 'g');
  re.lastIndex = a;
  for (let m; (m = re.exec(lx.blank)) && m.index < b;) {
    if (m[1] !== ':') {                                       // shorthand, only when it sits where a property can
      const before = lx.blank.slice(a, m.index).trimEnd().slice(-1);
      if (before === '{' || before === ',') out.push({ a: m.index, b: m.index + name.length, line: lineOf(lx.src, m.index) });
      continue;
    }
    const before = lx.blank.slice(a, m.index).trimEnd().slice(-1);
    if (before !== '{' && before !== ',' && before !== '') continue;       // "cond ? label : x" is not a property
    const start = m.index + m[0].length;
    let depth = 0, i = start;
    for (; i < b; i++) {
      const c = lx.blank[i];
      if (OPEN.includes(c)) depth++;
      else if (CLOSE.includes(c)) { if (depth === 0) break; depth--; } else if (c === ',' && depth === 0) break;
    }
    out.push({ a: start, b: i, line: lineOf(lx.src, m.index) });
    re.lastIndex = start;
  }
  return out;
}

/** Module specifiers a file imports: [{ spec, line, dynamic }]. A dynamic import with a computed specifier is left out. */
export function imports(lx) {
  const out = [], seen = new Set();
  const add = (m, spec, dynamic) => {
    if (lx.blank.slice(m.index, m.index + 6) !== m[0].slice(0, 6) || seen.has(m.index)) return;       // inside a string
    seen.add(m.index); out.push({ spec, line: lineOf(lx.src, m.index), dynamic });
  };
  for (const m of lx.code.matchAll(/(?<![\w$.])import\s*(?:[\w$*{}\s,]+?\s*from\s*)?(['"])([^'"\n]+)\1/g)) add(m, m[2], false);
  for (const m of lx.code.matchAll(/(?<![\w$.])export\s*(?:\*(?:\s*as\s+[\w$]+)?|\{[^}]*\})\s*from\s*(['"])([^'"\n]+)\1/g)) add(m, m[2], false);
  for (const m of lx.code.matchAll(/(?<![\w$.])import\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g)) add(m, m[2], true);
  return out;
}

/** Where the statement that starts at `start` ends: after the "}" of its block, or at its ";" (or "," for a property). */
function statementEnd(blank, start, comma) {
  let depth = 0;
  for (let i = start; i < blank.length; i++) {
    const c = blank[i];
    if (OPEN.includes(c)) depth++;
    else if (CLOSE.includes(c)) { depth--; if (depth < 0) return i; if (depth === 0 && c === '}') return i + 1; } else if (depth === 0 && (c === ';' || (comma && c === ','))) return i;
  }
  return blank.length;
}

/**
 * The source of everything declared under `name` in a file: function name() {…}, const name = …, a method
 * name() {…} and a property name: … (the last two only with members: true). Used to follow a step's enter() into
 * the helpers it calls.
 */
export function definitions(lx, name, { members = true } = {}) {
  const id = name.replace(/[$]/g, '\\$&'), not = '(?<![\\w$.])';
  const forms = [
    [new RegExp(`${not}function\\s*\\*?\\s*${id}\\s*\\(`, 'g'), false],
    [new RegExp(`${not}(?:const|let|var)\\s+${id}\\s*=(?!=)`, 'g'), false],
    [new RegExp(`,\\s*${id}\\s*=(?![=>])`, 'g'), true],                    // a further declarator: const a = 1, name = …
  ];
  if (members) forms.push(
    [new RegExp(`${not}(?:async\\s+)?${id}\\s*\\([^()]*\\)\\s*\\{`, 'g'), false],
    [new RegExp(`(?<![\\w$.?])${id}\\s*:(?!:)`, 'g'), true],
  );
  let text = '';
  const seen = new Set();
  for (const [re, comma] of forms) {
    for (let m; (m = re.exec(lx.blank));) {
      if (seen.has(m.index)) continue;
      seen.add(m.index);
      const from = comma ? m.index + m[0].length : m.index;
      text += lx.code.slice(m.index, statementEnd(lx.blank, from, comma)) + '\n';
    }
  }
  return text;
}

/**
 * When `param` is a parameter of the function that encloses position `index`, says which: { name, position }.
 * Lets a wrapper such as  const pinLabel = (key, dx, dy) => L.label(anchor, key, …)  be followed to its callers.
 */
export function enclosingFunction(lx, index, param) {
  const heads = [
    /(?:const|let|var|,)\s*([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(([^()]*)\)\s*=>/g,
    /(?:const|let|var|,)\s*([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?([A-Za-z_$][\w$]*)\s*=>/g,
    /(?<![\w$.])function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(([^()]*)\)/g,
  ];
  let best = null;
  for (const re of heads) {
    for (let m; (m = re.exec(lx.blank)) && m.index < index;) {
      const bodyStart = m.index + m[0].length;
      if (index < bodyStart || index >= statementEnd(lx.blank, bodyStart, true)) continue;
      const params = m[2].split(',').map((p) => p.split('=')[0].replace(/^\s*\.\.\./, '').trim());
      const position = params.indexOf(param);
      if (position >= 0 && (!best || m.index > best.at)) best = { name: m[1], position, at: m.index };
    }
  }
  return best;
}

const FUNCTION_HEADS = (name) => {
  const id = name.replace(/[$]/g, '\\$&');
  return [
    new RegExp(`(?:const|let|var|,)\\s*${id}\\s*=\\s*(?:async\\s*)?\\([^()]*\\)\\s*=>`, 'g'),
    new RegExp(`(?:const|let|var|,)\\s*${id}\\s*=\\s*(?:async\\s*)?[A-Za-z_$][\\w$]*\\s*=>`, 'g'),
    new RegExp(`(?<![\\w$.])function\\s*\\*?\\s*${id}\\s*\\([^()]*\\)`, 'g'),
  ];
};

/**
 * The expressions a function called `name` can return, as ranges: the body of an expression arrow, or what follows
 * each `return` of a block body. Lets  L.t(phaseOf(height))  be followed into  const phaseOf = (h) => h > 0 ? 'day' : 'night'.
 */
export function returned(lx, name) {
  const out = [];
  for (const re of FUNCTION_HEADS(name)) {
    for (let m; (m = re.exec(lx.blank));) {
      let start = m.index + m[0].length;
      while (/\s/.test(lx.blank[start] || '')) start++;
      if (lx.blank[start] !== '{') { out.push({ a: start, b: statementEnd(lx.blank, start, true) }); continue; }
      const close = matching(lx.blank, start);
      if (close < 0) continue;
      const ret = /(?<![\w$.])return(?![\w$])/g;
      ret.lastIndex = start;
      for (let r; (r = ret.exec(lx.blank)) && r.index < close;) out.push({ a: r.index + 6, b: Math.min(close, statementEnd(lx.blank, r.index + 6, false)) });
    }
  }
  return out;
}

/** Index of the bracket that opens the one closing at `close` (in a blanked text), or -1. */
export function matchingOpen(blank, close) {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (CLOSE.includes(blank[i])) depth++;
    else if (OPEN.includes(blank[i]) && --depth === 0) return i;
  }
  return -1;
}

/**
 * When `name` is destructured in the parameter of an anonymous arrow function around `index`, says how:
 *   ([value, label]) => …   { kind: 'array', position: 1, head }        ({ key }) => …   { kind: 'object', prop: 'key', head }
 */
export function enclosingDestructure(lx, index, name) {
  const re = /\(\s*([[{])([^()]*?)[\]}]\s*(?:,[^()]*)?\)\s*=>/g;
  let best = null;
  for (let m; (m = re.exec(lx.blank)) && m.index < index;) {
    const bodyStart = m.index + m[0].length;
    if (index < bodyStart || index >= statementEnd(lx.blank, bodyStart, true)) continue;
    const parts = m[2].split(',').map((p) => p.trim());
    if (m[1] === '[') {
      const position = parts.map((p) => p.split('=')[0].trim()).indexOf(name);
      if (position >= 0) best = { kind: 'array', position, head: m.index };
    } else {
      for (const p of parts) { const [prop, alias] = p.split(':').map((x) => x.split('=')[0].trim()); if ((alias || prop) === name) best = { kind: 'object', prop, head: m.index }; }
    }
  }
  return best;
}

/**
 * The array literal that an arrow function at `head` is applied to: the receiver of  [ … ].map(  or, for  NAME.map( ,
 * the literal NAME is declared with in one of `files` ([{ lx }]). Returns { lx, a, b } (the range with its brackets) or null.
 */
export function iterated(lx, head, files = [{ lx }]) {
  const m = /\.\s*(?:map|forEach|flatMap|filter|some|every|find)\s*\(\s*$/.exec(lx.blank.slice(0, head));
  if (!m) return null;
  let end = m.index;
  while (end > 0 && /\s/.test(lx.blank[end - 1])) end--;
  if (lx.blank[end - 1] === ']') { const open = matchingOpen(lx.blank, end - 1); return open < 0 ? null : { lx, a: open, b: end }; }
  const id = /([A-Za-z_$][\w$]*)$/.exec(lx.blank.slice(0, end));
  if (!id) return null;
  const decl = new RegExp(`(?:const|let|var|,)\\s*${id[1].replace(/[$]/g, '\\$&')}\\s*=\\s*\\[`);
  for (const f of files) {
    const d = decl.exec(f.lx.blank);
    if (!d) continue;
    const open = d.index + d[0].length - 1, close = matching(f.lx.blank, open);
    if (close > 0) return { lx: f.lx, a: open, b: close + 1 };
  }
  return null;
}

/** The elements of the array literal in [a, b) (brackets included), as trimmed ranges. */
export function elements(lx, a, b) {
  return splitTop(lx.blank, a + 1, b - 1).map(([s, e]) => trimRange(lx.src, s, e)).filter(([s, e]) => e > s).map(([s, e]) => ({ a: s, b: e }));
}
