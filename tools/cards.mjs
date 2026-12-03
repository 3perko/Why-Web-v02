// Pictures for the three level cards of the catalogue ("Who is reading?"): the scene of the featured topic as each
// level draws it, without any interface.
//   node tools/cards.mjs            -> core/cards/level-1.webp, level-2.webp, level-3.webp
// Run it again after the look of a level or the scene of the featured topic changes. Needs a local Chrome or Edge.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, startServer } from './serve.mjs';
import { launch } from './lib/browser.mjs';

const W = 800, H = 866, OUT = join(ROOT, 'core', 'cards');        // a portrait window: the catalogue puts the picture on top
const HIDE = '.cat-bar, .hero-shade, .hero-wait { visibility: hidden !important; } .hero-stage { border-radius: 0 !important; }';
const PX = 960;                                                    // width of the saved picture, 16 : 9
// the part of the hero picture that is kept: zoom (1 = the whole width) and its centre as fractions of the picture
const CROP = { 1: { zoom: 1.2, cx: .5, cy: .54 }, 2: { zoom: 1.5, cx: .5, cy: .5 }, 3: { zoom: 1.42, cx: .5, cy: .5 } };

const server = await startServer(0, { quiet: true });
const browser = await launch();
const page = await browser.newPage({ width: W, height: H, scale: 1 });
mkdirSync(OUT, { recursive: true });
let failed = false;
for (const level of [1, 2, 3]) {
  await page.goto(`http://localhost:${server.address().port}/index.html?level=${level}&lang=en&shot=1&hero=1`);
  const ready = await page.waitFor('document.documentElement.dataset.ready === "1"', 45000);
  await page.eval(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(HIDE)} }))`);
  await browser.sleep(900);
  const r = await page.eval('(() => { const b = document.querySelector(".hero-stage").getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()');
  const c = CROP[level], w = r.w / c.zoom, h = Math.min(r.h, w * 9 / 16);
  const clip = { x: r.x + Math.min(Math.max(0, r.w * c.cx - w / 2), r.w - w), y: r.y + Math.min(Math.max(0, r.h * c.cy - h / 2), r.h - h), width: w, height: h, scale: 1 };
  await page.resize(W, H, PX / w);
  await browser.sleep(500);
  const shot = await page.cmd('Page.captureScreenshot', { format: 'webp', quality: 86, clip });
  const file = join(OUT, `level-${level}.webp`), data = Buffer.from(shot.data, 'base64');
  writeFileSync(file, data);
  const bad = [...page.problems]; if (!ready) bad.unshift('the page did not report ready within 45 s');
  failed ||= bad.length > 0;
  console.log(`${bad.length ? '✗' : '✓'} level ${level} · ${Math.round(clip.width * PX / w)}×${Math.round(clip.height * PX / w)} · ${(data.length / 1024).toFixed(0)} KB`);
  await page.resize(W, H, 1);
  for (const b of bad) console.log('    ' + b);
}
await page.close(); await browser.close(); server.close();
process.exit(failed ? 1 : 0);
