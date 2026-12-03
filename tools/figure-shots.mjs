// Screenshots of the figures of a topic's Deep dive, each one clipped to the figure, with a check of the browser console.
//   node tools/figure-shots.mjs <topic-id> [--lang=en,sk] [--only=top-view,shadow-stick] [--mobile] [--long] [--scale=2] [--out=shots]
// Where a figure appears is read from the source texts (content/en/topics/<topic-id>.json): a {{fig:id}} line in a step's
// deep dive is photographed in the per-step Deep dive panel ("panel"), one in an article in the reader ("article").
// Files: shots/<topic-id>/<lang>/figures/<figure-id>-<context>.png, with --mobile <figure-id>-<context>-mobile.png (390×844 phone).
// --long is a test of the room left for translations: every label of the figures is served about 40 % longer than the English
// one (formulas and bare symbols excepted) and the pictures are saved as …-long.png. Nothing is written to the content files.
// It starts its own server on a free port and uses the Chrome or Edge installed on the machine.
// Exit code 1 when anything was reported on the console, a request failed, a figure was not drawn or is not referenced anywhere.
// Screenshots must be looked at, not only produced.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startServer, ROOT } from './serve.mjs';
import { launch } from './lib/browser.mjs';

const args = process.argv.slice(2), target = args.find((a) => !a.startsWith('--')) || 'day-and-night';
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const langs = opt('lang', 'en').split(',');
const only = opt('only', '') ? opt('only', '').split(',') : null;
const mobile = args.includes('--mobile'), long = args.includes('--long');
const scale = +opt('scale', 2);
const [width, height] = mobile ? [390, 844] : [1280, 1100];
const outRoot = resolve(ROOT, opt('out', 'shots'));

const topic = (await import(pathToFileURL(join(ROOT, 'topics', target, 'topic.js')).href)).default;
const source = JSON.parse(readFileSync(join(ROOT, 'content', 'en', 'topics', `${target}.json`), 'utf8'));
const figuresIn = (markup) => [...String(markup || '').matchAll(/^\s*\{\{fig:([\w-]+)\}\}\s*$/gm)].map((m) => m[1]);

// the pages to open: one per step whose deep dive holds a figure, one per article that holds a figure
const visits = [];
for (const [level, def] of Object.entries(topic.levels)) {
  const texts = (source.levels || {})[level] || {};
  for (const id of def.steps) {
    const figs = figuresIn(((texts.steps || {})[id] || {}).deep);
    if (figs.length) visits.push({ level, context: 'panel', figs, query: `step=${id}&deep=1`, root: '#deep', label: `level ${level} · ${id}` });
  }
  const figs = figuresIn((texts.article || {}).body);
  if (figs.length) visits.push({ level, context: 'article', figs, query: `step=${def.steps[0]}&deep=0&view=article`, root: '.article-body', label: `level ${level} · article` });
}

const server = await startServer(0, { quiet: true });
let base = `http://localhost:${server.address().port}/`, proxy = null;
if (long) {
  // a server in front of the real one that lengthens the labels of the figures in the topic's source texts
  const origin = base, file = `/content/en/topics/${target}.json`;
  const stretch = (text) => {
    if (/[=×≈]/.test(text) || !/\p{L}{3}/u.test(text)) return text;                   // a formula or a bare symbol stays as it is
    const extra = Math.ceil(text.length * .4);
    return /\s/.test(text) ? `${text} ${('m'.repeat(7) + ' ').repeat(Math.ceil(extra / 8)).slice(0, extra - 1).trim()}` : text + 'm'.repeat(extra);
  };
  proxy = createServer(async (req, res) => {
    try {
      const r = await fetch(new URL(req.url, origin));
      let body = Buffer.from(await r.arrayBuffer());
      if (r.ok && new URL(req.url, origin).pathname === file) {
        const data = JSON.parse(body.toString('utf8'));
        for (const fig of Object.values(data.figures || {})) for (const [k, v] of Object.entries(fig)) if (k !== 'caption' && k !== 'alt' && typeof v === 'string') fig[k] = stretch(v);
        body = Buffer.from(JSON.stringify(data));
      }
      res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(502); res.end(); }
  });
  await new Promise((ok) => proxy.listen(0, '127.0.0.1', ok));
  base = `http://localhost:${proxy.address().port}/`;
}
const browser = await launch();
let problems = 0, count = 0;
const seen = new Set();
const note = (text) => { problems++; console.log('    ' + text); };

try {
  const page = await browser.newPage({ width, height, scale, mobile });
  for (const lang of langs) {
    const dir = join(outRoot, target, lang, 'figures');
    mkdirSync(dir, { recursive: true });
    for (const v of visits) {
      const wanted = v.figs.filter((id) => !only || only.includes(id));
      if (!wanted.length) continue;
      await page.goto(`${base}topic.html?t=${target}&level=${v.level}&lang=${lang}&shot=1&${v.query}`);
      const ready = await page.waitFor('document.documentElement.dataset.ready === "1"', 45000);
      const drawn = await page.waitFor(`(() => { const all = [...document.querySelectorAll(${JSON.stringify(v.root + ' figure.fig')})]; return all.length > 0 && all.every((n) => n.querySelector('svg')); })()`, 12000);
      await browser.sleep(350);
      console.log(`${lang} · ${v.label}`);
      if (!ready) note('the page did not report ready within 45 s');
      if (!drawn) note('not every figure of this page was drawn');
      for (const id of wanted) {
        seen.add(id);
        const sel = JSON.stringify(`${v.root} figure.fig[data-fig="${id}"]`);
        const measure = () => page.eval(`(() => {
          const n = document.querySelector(${sel});
          if (!n || !n.querySelector('svg')) return null;
          n.scrollIntoView({ block: 'center' });
          const r = n.getBoundingClientRect();
          let top = 0, bottom = innerHeight;                                   // the part its scrolling ancestors leave visible
          for (let p = n.parentElement; p; p = p.parentElement) {
            if (!/(auto|scroll)/.test(getComputedStyle(p).overflowY)) continue;
            const q = p.getBoundingClientRect(); top = Math.max(top, q.top); bottom = Math.min(bottom, q.bottom);
          }
          return { x: r.left, y: r.top, width: r.width, height: r.height, cut: r.top < top - 1 || r.bottom > bottom + 1 };
        })()`);
        let box = await measure(), tall = false;
        if (box && box.cut) {                                                  // taller than the panel shows at once: lend the page a taller window
          tall = true;
          await page.resize(width, height * 2.5);
          await browser.sleep(400);
          box = await measure();
        }
        if (!box) { console.log(`  ✗ ${id}`); note(`figure "${id}" was not drawn`); continue; }
        await browser.sleep(150);
        const shot = await page.cmd('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 } });
        const file = join(dir, `${id}-${v.context}${mobile ? '-mobile' : ''}${long ? '-long' : ''}.png`);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        count++;
        if (tall) { await page.resize(width, height); await browser.sleep(250); }
        console.log(`  ${box.cut ? '!' : '✓'} ${id} · ${v.context} · ${Math.round(box.width)}×${Math.round(box.height)} px${box.cut ? ' (taller than the visible part: the picture is cut)' : tall ? ' (taller than the panel shows at once: the reader scrolls)' : ''}`);
      }
      for (const b of page.problems) note(b);
    }
  }
  for (const id of topic.figures || []) if ((!only || only.includes(id)) && !seen.has(id)) { console.log(`✗ ${id}`); note(`figure "${id}" is listed in topic.js but no text refers to it`); }
} finally {
  await browser.close();
  server.close();
  if (proxy) proxy.close();
}
console.log(`\n${count} figure screenshots in ${join(outRoot, target)}`);
console.log(problems ? `Problems reported: ${problems}` : 'The console is clean.');
process.exit(problems ? 1 : 0);
