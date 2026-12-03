// Screenshots of every step of a topic, with a check of the browser console.
//   node tools/shots.mjs <topic-id>            every step of every level, English, desktop
//   node tools/shots.mjs index                 the catalogue page in its three themes; --sections also scrolls through
//                                              the levels, the categories, the footer and a search (--query=sun)
// Options:
//   --levels=1,3        --steps=spin,clock      --lang=en,sk,de     --mobile (390×844 phone)     --size=1280x800
//   --quiz              also every quiz question                    --article   also the deep-dive article
//   --deep              steps with the per-step deep dive open      --live      without shot=1 (transitions and loading veil on)
//   --wait=800          extra milliseconds before each picture      --out=shots
// It starts its own server on a free port and uses the Chrome or Edge installed on the machine.
// Exit code 1 when anything was reported on the console, a request failed or went to another host.
// Screenshots must be looked at, not only produced.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startServer, ROOT } from './serve.mjs';
import { launch } from './lib/browser.mjs';

const args = process.argv.slice(2), target = args.find((a) => !a.startsWith('--')) || 'day-and-night';
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => args.includes(`--${k}`);
const levels = opt('levels', '1,2,3').split(',').map(Number);
const onlySteps = opt('steps', '') ? opt('steps', '').split(',') : null;
const langs = opt('lang', 'en').split(',');
const mobile = flag('mobile'), live = flag('live');
const [width, height] = (mobile ? '390x844' : opt('size', '1280x800')).split('x').map(Number);
const wait = +opt('wait', live ? 4500 : 700);
const outRoot = resolve(ROOT, opt('out', 'shots'));
const server = await startServer(0, { quiet: true });
const base = `http://localhost:${server.address().port}/`;
const browser = await launch();
let problems = 0, count = 0;

async function shoot(page, url, file, label) {
  await page.goto(url);
  const ready = await page.waitFor('document.documentElement.dataset.ready === "1"', 45000);
  await browser.sleep(wait);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, await page.screenshot());
  count++;
  const bad = [...page.problems];
  if (!ready) bad.unshift('the page did not report ready within 45 s');
  if (live) { const veil = await page.eval('!!document.querySelector(".veil.on")'); if (veil) bad.push('the loading veil is still shown'); }
  problems += bad.length;
  console.log(`${bad.length ? '✗' : '✓'} ${label}${bad.length ? '' : ''}`);
  for (const b of bad) console.log('    ' + b);
}

/** The catalogue page below its first screen: the levels, the category grid, the footer and two searches. */
async function sections(page, dir, lv) {
  const snap = async (name) => { await browser.sleep(live ? 1200 : 350); writeFileSync(join(dir, `index-l${lv}-${name}.png`), await page.screenshot()); count++; };
  const scrollTo = (sel, dy = 0) => page.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); scrollTo(0, e.getBoundingClientRect().top + scrollY + ${dy}); })()`);
  const type = (q) => page.eval(`(() => { const i = document.querySelector('#search'); i.focus(); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await scrollTo('.about', -40); await snap('2-levels');
  await scrollTo('.browse', 40); await snap('3-categories');
  await scrollTo('.cat-grid', height * .9); await snap('4-categories');
  await page.eval('scrollTo(0, document.documentElement.scrollHeight)'); await snap('5-footer');
  await page.eval('scrollTo(0, 0)');
  for (const [name, q] of [['found', opt('query', 'e')], ['nothing', 'qwzzk']]) { await type(q); await snap(`6-search-${name}`); await type(''); await browser.sleep(150); await page.eval('scrollTo(0, 0)'); }
  for (const p of page.problems.splice(0)) { console.log('    ' + p); problems++; }
}

try {
  const page = await browser.newPage({ width, height, scale: mobile ? 2 : 1, mobile });
  const size = mobile ? 'mobile' : `${width}x${height}`;
  for (const lang of langs) {
    const dir = join(outRoot, target, lang, size + (live ? '-live' : ''));
    const common = `lang=${lang}${live ? '' : '&shot=1'}`;
    if (target === 'index' || target === 'glossary') {
      for (const lv of levels) {
        await shoot(page, `${base}${target}.html?${common}&level=${lv}`, join(dir, `${target}-l${lv}.png`), `${target} · ${lang} · level ${lv}`);
        if (flag('sections') && target === 'index') await sections(page, dir, lv);
      }
      continue;
    }
    const topic = (await import(pathToFileURL(join(ROOT, 'topics', target, 'topic.js')).href)).default;
    for (const lv of levels) {
      const def = topic.levels[lv], q = `${base}topic.html?t=${target}&level=${lv}&${common}`;
      let i = 0;
      for (const id of def.steps) {
        i++;
        if (onlySteps && !onlySteps.includes(id)) continue;
        const name = `l${lv}-${String(i).padStart(2, '0')}-${id}${flag('deep') ? '-deep' : ''}.png`;
        await shoot(page, `${q}&step=${id}${flag('deep') ? '&deep=1' : '&deep=0'}`, join(dir, name), `${lang} · level ${lv} · ${id}${flag('deep') ? ' (deep dive)' : ''}`);
      }
      if (flag('quiz')) for (let k = 0; k < def.quiz.length; k++) {
        await shoot(page, `${q}&step=quiz&q=${k + 1}`, join(dir, `l${lv}-quiz-${k + 1}-${def.quiz[k].id}.png`), `${lang} · level ${lv} · quiz ${def.quiz[k].id}`);
      }
      if (flag('article')) await shoot(page, `${q}&step=${def.steps[0]}&view=article`, join(dir, `l${lv}-article.png`), `${lang} · level ${lv} · article`);
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${count} screenshots in ${outRoot}`);
console.log(problems ? `Problems reported: ${problems}` : 'The console is clean.');
process.exit(problems ? 1 : 0);
