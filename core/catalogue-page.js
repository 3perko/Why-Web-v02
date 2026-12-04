// The catalogue page: the front door of the portal. A top bar (brand, search, level switch, language), all 25 categories
// with their topics, the three levels explained, and the search results. No topic is open when the page loads.
// Address: index.html?lang=<code>&level=1|2|3   (+ shot=1 for screenshots, fx=low for the weak-device path,
// hero=1 puts the featured topic running in 3D on top: tools/cards.mjs takes the level pictures from it)
import { content, initContent, loadContent, setLanguage, ui, format, num, missing, pick, timeOfDay, dayOfYearName } from './content.js';
import { prefs, savePrefs } from './prefs.js';
import { el, icon, brandMark } from './dom.js';
import { loadSearch, search, normalise } from './search.js';
import { categories } from '../catalogue.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') === '1';
const LOW = params.get('fx') === 'low';
const HERO = params.get('hero') === '1';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
// the same boundary as in core/ui.css: below it the picture sits above the text and the search moves under the bar
const NARROW = matchMedia('(max-width: 720px), (orientation: portrait)');

const page = {
  level: 0, texts: null,          // content/<lang>/catalogue.json
  featured: null,                 // the catalogue entry of the topic shown in the hero (the first Complete topic)
  topic: null, topicTexts: null,  // its topic.js and its texts, loaded when the scene is first needed
  stage: null, index: null, query: '', clearUntil: 0,
};
const dom = {};
const topics = new Map();         // topic id -> { id, emoji, complete, accent, category }
for (const c of categories) for (const t of c.topics) topics.set(t.id, { ...t, accent: t.accent || c.accent, category: c });

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (n = 2) => new Promise((r) => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : r()); step(); });
/** A text of the catalogue by path, e.g. txt('topics.seasons.title'). */
const txt = (path) => { const s = pick(page.texts, path); return typeof s === 'string' ? s : missing('catalogue:' + path); };
const GLOBE = '<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
  + '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.5 2.4 3.8 5.300 3.800 8.600s-1.300 6.200-3.800 8.600c-2.500-2.400-3.800-5.300-3.800-8.600s1.300-6.200 3.800-8.600z"/></svg>';

/** The address of a topic at the level chosen here (or at the level a step belongs to). */
function topicUrl(id, { level = page.level, step } = {}) {
  const q = new URLSearchParams({ t: id, level: String(level) });
  if (step) q.set('step', step);
  q.set('lang', content.lang);
  return 'topic.html?' + q;
}

/* ------------------------------------------------------------------ the featured topic, alive */
/** What a scene may ask of its page. Here only the picture is shown: Simulation controls, readouts and widgets go nowhere. */
function hostFor(level) {
  const id = page.featured.id;
  const T = (kind, key, p) => { const s = pick(page.topicTexts, `levels.${level}.${kind}.${key}`); return typeof s === 'string' ? format(s, p) : missing(`${id}:levels.${level}.${kind}.${key}`); };
  const stub = (value) => { const api = { el: document.createElement('div'), value, set(v) { api.value = v; } }; return api; };
  return {
    accent: page.topic.accent, text: T, num, clock: timeOfDay, dayName: dayOfYearName,
    mediaUrl: (file) => new URL(`../topics/${id}/media/${file}`, import.meta.url).href,
    control: (spec) => stub(spec.value), readout: () => stub(''), widget: () => {},
  };
}

/** True when this browser can give the renderer a WebGL 2 context (asked on a throw-away canvas, which is released at once). */
function webglWorks() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    return true;
  } catch { return false; }
}

/** The part of the hero that the text leaves free, in pixels of the stage: the camera centres the picture there. */
function heroFree() {
  const box = dom.stage.getBoundingClientRect(), W = box.width, H = box.height;
  const under = Math.max(0, dom.bar.offsetHeight - (box.top + scrollY));       // how far the bar reaches over the picture
  if (NARROW.matches) return { x: 0, y: under, w: W, h: Math.max(140, H - under - H * .06) };
  const x = Math.min(W - 200, dom.copy.getBoundingClientRect().right - box.left + 16);
  return { x, y: under, w: Math.max(200, W - x - 40), h: Math.max(200, H - under - H * .1) };
}

function wireStage(stage) {
  stage.labelsOn = false;                                   // the hero is a picture, not a lesson
  stage.onFree = heroFree;
  new ResizeObserver(() => { stage.setFree(heroFree()); measure(); }).observe(dom.copy);
  // a picture nobody sees is not drawn: the stage rests while the hero is scrolled away
  if (!SHOT && 'IntersectionObserver' in window) new IntersectionObserver((list) => stage.run(list[list.length - 1].isIntersecting)).observe(dom.stage);
  // the canvas takes no pointer events (the page must scroll under a finger), so the pointer is handed to the scene from here:
  // level 1 characters glance towards it
  dom.hero.addEventListener('pointermove', (e) => {
    const L = stage.cur; if (!L || e.pointerType === 'touch') return;
    const r = dom.stage.getBoundingClientRect();
    L.pointer = { x: (e.clientX - r.left - stage.off.x) / r.width * 2 - 1, y: -((e.clientY - r.top - stage.off.y) / r.height * 2 - 1) };
  });
  dom.hero.addEventListener('pointerleave', () => { if (stage.cur) stage.cur.pointer = null; });
}

let chain = Promise.resolve();
const levelsBuilt = {};
/** Builds the scene of a level once, exactly as the topic page does; builds run one after another and share one Stage. */
function levelFor(n) {
  if (!levelsBuilt[n]) {
    levelsBuilt[n] = chain = chain.catch(() => {}).then(async () => {
      const id = page.featured.id;
      if (!page.topic) [page.topic, page.topicTexts] = await Promise.all([import(`../topics/${id}/topic.js`).then((m) => m.default), loadContent(`topics/${id}.json`)]);
      const builder = (await import(`../topics/${id}/l${n}.js`)).default;
      if (!page.stage) {
        // the Stage is made here rather than by miniStage(), so that it survives a level whose scene fails to build
        const { Stage } = await import('./stage.js');
        page.stage = new Stage(dom.stage, { shot: SHOT, lowFx: LOW });
        wireStage(page.stage);
      }
      const L = await page.stage.makeLevel(n, builder, hostFor(n));
      const first = page.topic.levels[n].steps[0];
      L.heroStep = L.built.steps && L.built.steps.find((s) => s.id === first);
      if (!L.heroStep) throw new Error(`[scene] level ${n} of "${id}" has no step "${first}"`);
      return L;
    });
  }
  return levelsBuilt[n];
}

/** 'loading' (first build of a level), 'swap' (a short fade to a level built before), 'live', or 'static' (no 3D). */
function setHero(state) { dom.hero.dataset.state = state; }

/** True while any part of the hero's picture is on screen. */
function heroInView() { const r = dom.stage.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }

let showing = 0;
/**
 * Shows the first step of the featured topic at level n. Without WebGL, or when the scene fails, a static panel stands in.
 * A scene that nobody can see is not built: when the level changes while the hero is scrolled away, the build waits
 * until the hero comes back into view.
 */
async function showScene(n) {
  const token = ++showing;
  if (!page.featured || page.noWebgl) return setHero('static');
  const ready = page.stage && page.stage.levels[n];
  setHero(ready ? 'swap' : 'loading');
  page.waiting = !heroInView();
  if (page.waiting) return;
  await pause(SHOT ? 0 : ready ? 190 : 60);                  // let the fade paint before a build blocks the thread
  let L;
  try { L = await levelFor(n); } catch (e) { console.error(e); if (token === showing) setHero('static'); return; }
  if (token !== showing) return;
  const stage = page.stage, step = L.heroStep;
  stage.use(L);
  L.controls.enabled = false;                                // no wheel zoom, no drag: this picture must not trap the page
  stage.canvas.style.touchAction = '';
  stage.resize();
  L.beginStep(true); L.goCam(step.cam); step.enter();
  const alt = pick(page.topicTexts, `levels.${n}.steps.${step.id}.alt`);
  stage.canvas.setAttribute('aria-label', typeof alt === 'string' ? alt : txt(`topics.${page.featured.id}.title`));
  await frames(2);
  if (token !== showing) return;
  setHero('live');
  // once the reader can see it, the step is entered again with its animation, so the scene greets them
  if (!SHOT) setTimeout(() => { if (token === showing) { L.beginStep(false); step.enter(); } }, 900);
}

/* ------------------------------------------------------------------ levels */
function setLevel(n, { first = false } = {}) {
  if (n === page.level) return Promise.resolve();
  page.level = n;
  document.body.dataset.level = n;
  prefs.level = n; savePrefs();
  for (const b of [...dom.levelButtons, ...dom.levelCards]) b.setAttribute('aria-pressed', String(+b.dataset.level === n));
  dom.heroLevel.textContent = ui('level.switch', { n, name: ui(`level.${n}.name`), age: ui(`level.${n}.age`) });
  for (const a of document.querySelectorAll('a[data-topic]')) a.href = topicUrl(a.dataset.topic);
  if (!first) {
    const q = new URLSearchParams(location.search); q.set('level', n);
    history.replaceState(null, '', '?' + q);
  }
  requestAnimationFrame(measure);
  return showScene(n);
}

/* ------------------------------------------------------------------ search */
/** The text with the words of the query marked; like the search itself, insensitive to case and diacritics. */
function marked(text, words) {
  let norm = ''; const at = [];                              // at[i] = [start, end] in `text` of the character behind norm[i]
  let i = 0;
  for (const ch of String(text)) {
    const end = i + ch.length;
    if (/\p{M}/u.test(ch)) { if (at.length) at[at.length - 1][1] = end; i = end; continue; }
    for (const c of normalise(ch) || ' ') { norm += c; at.push([i, end]); }
    i = end;
  }
  const spans = [];
  for (const w of words) for (let k = norm.indexOf(w); k >= 0; k = norm.indexOf(w, k + 1)) spans.push([at[k][0], at[k + w.length - 1][1]]);
  spans.sort((a, b) => a[0] - b[0]);
  const out = []; let pos = 0;
  for (const [a, b] of spans) {
    if (b <= pos) continue;
    const from = Math.max(a, pos);
    if (from > pos) out.push(text.slice(pos, from));
    out.push(el('mark', { text: text.slice(from, b) }));
    pos = b;
  }
  if (pos < text.length) out.push(text.slice(pos));
  return out;
}

function resultItem(e, words) {
  const kind = (text) => el('span.result-kind', { text });
  const title = el('span.result-title', marked(e.title, words));
  if (e.kind === 'term') {
    return el('li.result', { 'data-kind': 'term' }, el('div.result-card',
      el('span.result-icon', { 'aria-hidden': 'true', html: icon('tag', 24) }),
      el('span.result-body', kind(ui('catalogue.search.term')), title, e.text && el('span.result-text', marked(e.text, words)))));
  }
  const step = e.kind === 'step', id = step ? e.topic : e.id, t = topics.get(id);
  if (!t) return null;                                       // the index knows a topic that the catalogue no longer has
  const emoji = el('span.result-icon.emoji', { 'aria-hidden': 'true', text: t.emoji });
  const style = `--card:${t.accent}`;
  if (step) {
    const level = ui('level.switch', { n: e.level, name: ui(`level.${e.level}.name`), age: ui(`level.${e.level}.age`) });
    return el('li.result', { 'data-kind': 'step' }, el('a.result-card', { href: topicUrl(id, { level: e.level, step: e.step }), style },
      emoji, el('span.result-body', kind(ui('catalogue.search.step', { topic: txt(`topics.${id}.title`) })), title, el('span.result-text', { text: level })),
      el('span.result-go', { html: icon('arrow', 18) })));
  }
  const body = el('span.result-body', kind(ui('catalogue.search.topic')), title, e.text && el('span.result-text', marked(e.text, words)),
    el('span.result-note', { text: txt(`categories.${t.category.id}.name`) }));
  if (t.complete) {
    return el('li.result', { 'data-kind': 'topic' }, el('a.result-card', { href: topicUrl(id), 'data-topic': id, title: ui('catalogue.open', { title: e.title }), style },
      emoji, body, el('span.result-go', { html: icon('arrow', 18) })));
  }
  return el('li.result.is-soon', { 'data-kind': 'topic' }, el('div.result-card', { style }, emoji, body, el('span.badge', { text: ui('catalogue.soon') })));
}

let asked = 0;
async function runSearch(scroll = true) {
  const q = dom.input.value.trim(), was = page.query, token = ++asked;
  dom.clear.hidden = !dom.input.value;
  dom.search.classList.toggle('has-query', !!dom.input.value);
  if (q && !page.index) page.index = await loadSearch(content.lang);
  if (token !== asked) return;
  page.query = q;
  if (!q) {
    dom.results.hidden = true; dom.cats.hidden = false; dom.browse.classList.remove('has-results');
    dom.line.textContent = ''; dom.list.textContent = '';
    return;
  }
  const words = normalise(q).split(' ').filter(Boolean);
  const items = search(page.index, q, { limit: 40 }).map((e) => resultItem(e, words)).filter(Boolean);
  dom.line.textContent = ui('catalogue.search.results', { n: items.length, query: q });
  dom.hint.hidden = items.length > 0;
  dom.list.replaceChildren(...items);
  dom.list.hidden = !items.length;
  dom.results.hidden = false;
  dom.cats.hidden = items.length > 0;                        // nothing found: the categories stay below the hint
  dom.browse.classList.toggle('has-results', items.length > 0);
  if (!was && scroll) dom.browse.scrollIntoView({ behavior: SHOT || REDUCED ? 'auto' : 'smooth', block: 'start' });
}

function clearSearch() { dom.input.value = ''; runSearch(); dom.input.focus(); }

/* ------------------------------------------------------------------ the page */
function topicRow(t) {
  const title = txt(`topics.${t.id}.title`), emoji = el('span.topic-emoji.emoji', { 'aria-hidden': 'true', text: t.emoji });
  if (!t.complete) return el('li.topic.is-soon', emoji, el('span.topic-title', { text: title }), el('span.badge', { text: ui('catalogue.soon') }));
  return el('li.topic.is-open', el('a.topic-link', { href: topicUrl(t.id), 'data-topic': t.id, title: ui('catalogue.open', { title }), style: `--topic:${topics.get(t.id).accent}` },
    emoji, el('span.topic-title', { text: title }), el('span.topic-go', { html: icon('arrow', 18) })));
}

function categoryCard(c, i) {
  const name = `cat-${c.id}-name`;
  const wide = page.featured && page.featured.category === c;      // the category of the featured topic opens the grid at full width
  return el(`article.cat-card.reveal${wide ? '.is-wide' : ''}`, { id: `cat-${c.id}`, 'aria-labelledby': name, style: `--cat:${c.accent};--i:${i % 3}` },
    el('header.cat-head', el('span.cat-emoji.emoji', { 'aria-hidden': 'true', text: c.emoji }),
      el('div.cat-title', el('h3.cat-name', { id: name, text: txt(`categories.${c.id}.name`) }), el('p.cat-count', { text: ui('catalogue.topicCount', { n: c.topics.length }) }))),
    el('p.cat-blurb', { text: txt(`categories.${c.id}.blurb`) }),
    el('ul.cat-topics', c.topics.map(topicRow)));
}

function buildBar() {
  dom.brand = el('a.brand', { href: '#top', 'aria-label': ui('brand'), html: brandMark(36), onclick: (e) => { e.preventDefault(); scrollTo({ top: 0, behavior: SHOT || REDUCED ? 'auto' : 'smooth' }); } },
    el('span.brand-name', { text: ui('brand') }));
  dom.input = el('input', { type: 'search', id: 'search', name: 'q', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: ui('catalogue.search.placeholder'), 'aria-controls': 'results',
    oninput: () => runSearch(), onfocus: () => { if (!page.index) loadSearch(content.lang).then((index) => { page.index = index; }); } });
  dom.clear = el('button.search-clear', { type: 'button', hidden: true, 'aria-label': ui('catalogue.search.clear'), title: ui('catalogue.search.clear'), html: icon('close', 18), onclick: clearSearch });
  dom.search = el('form.search', { role: 'search', onsubmit: (e) => { e.preventDefault(); const a = dom.list.querySelector('a'); if (a) a.focus(); } },
    el('label.search-label', { for: 'search', html: icon('search', 20) }, el('span.sr-only', { text: ui('catalogue.search.label') })),
    dom.input, el('kbd.search-key', { 'aria-hidden': 'true', text: '/' }), dom.clear);
  dom.levelButtons = [1, 2, 3].map((n) => el('button.level-tab', { type: 'button', 'data-level': n, 'aria-pressed': 'false', title: `${ui(`level.${n}.name`)} · ${ui(`level.${n}.age`)}`,
    'aria-label': ui('level.switch', { n, name: ui(`level.${n}.name`), age: ui(`level.${n}.age`) }), onclick: () => setLevel(n) },
  el('span.level-num', { text: String(n) }), el('span.level-name', { text: ui(`level.${n}.name`) })));
  const current = content.langs.find((l) => l.code === content.lang) || { code: content.lang, name: content.lang };
  dom.lang = el('label.lang', { title: ui('settings.language') },
    el('span.lang-show', { 'aria-hidden': 'true', html: GLOBE }, el('span.lang-name', { text: current.name }), el('span.lang-code', { text: current.code }), el('span.lang-more', { html: icon('more', 16) })),
    el('select', { 'aria-label': ui('settings.language'), onchange: (e) => setLanguage(e.target.value) }, content.langs.map((l) => el('option', { value: l.code, lang: l.code, selected: l.code === content.lang, text: l.name }))));
  dom.bar = el('header.bar.cat-bar', dom.brand, dom.search, el('div.levels', { role: 'group', 'aria-label': ui('level.label') }, dom.levelButtons), dom.lang);
}

function buildHero() {
  const f = page.featured, id = f && f.id;
  dom.stage = el('div.hero-stage',
    el('div.hero-art', { 'aria-hidden': 'true' }, el('div.hero-art-disc', el('span.emoji', { text: f ? f.emoji : '' }))),
    el('div.hero-shade', { 'aria-hidden': 'true' }),
    el('div.hero-wait', { 'aria-hidden': 'true' }, el('div.veil-mark', { html: brandMark(64) }), el('div.veil-text', { text: ui('loading') })));
  dom.heroLevel = el('span.hero-level');
  dom.copy = el('div.hero-copy',
    el('p.kicker.hero-kicker', el('span.hero-kicker-dot.emoji', { 'aria-hidden': 'true', text: f ? f.emoji : '' }), el('span', { text: f ? ui('catalogue.featured') : ui('brand') })),
    el('h1.hero-title', { text: f ? txt(`topics.${id}.title`) : ui('tagline') }),
    el('p.hero-short', { text: f ? txt(`topics.${id}.short`) : ui('catalogue.intro') }),
    f && el('div.hero-go',
      el('a.action.primary.hero-cta', { href: topicUrl(id), 'data-topic': id }, el('span', { text: ui('catalogue.explore') }), el('span.hero-cta-arrow', { html: icon('arrow', 22) })),
      dom.heroLevel));
  dom.hero = el('section.hero', { 'data-state': 'loading', 'aria-labelledby': 'hero-title' }, dom.stage, dom.copy);
  dom.copy.querySelector('h1').id = 'hero-title';
}

function buildPage() {
  document.title = `${ui('brand')} · ${ui('tagline')}`;
  const description = el('meta', { name: 'description', content: ui('catalogue.intro') });
  document.head.append(description);
  buildBar();
  buildHero();

  dom.levelCards = [1, 2, 3].map((n) => el('button.level-card.reveal', { type: 'button', 'data-level': n, 'aria-pressed': 'false', style: `--i:${n - 1}`, onclick: () => setLevel(n) },
    el('span.level-card-art', { 'aria-hidden': 'true' }),
    el('span.level-card-body',
      el('span.level-card-head', el('span.level-card-num', { text: String(n) }), el('span.level-card-name', { text: ui(`level.${n}.name`) })),
      el('span.level-card-age', { text: ui(`level.${n}.age`) }),
      el('span.level-card-blurb', { text: ui(`level.${n}.blurb`) })),
    el('span.level-card-check', { 'aria-hidden': 'true', html: icon('check', 18) })));
  const about = el('section.about', { 'aria-labelledby': 'about-title' },
    el('div.about-head.reveal', el('div.about-mark', { 'aria-hidden': 'true', html: brandMark(54) }), el('h2.section-title', { id: 'about-title', text: ui('tagline') }), el('p.section-lead', { text: ui('catalogue.intro') })),
    el('h3.about-choose.reveal', { id: 'choose-title', text: ui('catalogue.chooseLevel') }),
    el('div.level-cards', { role: 'group', 'aria-labelledby': 'choose-title' }, dom.levelCards),
    el('p.about-note.reveal', { text: ui('catalogue.levelNote') }));

  dom.line = el('p.results-line', { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  dom.hint = el('p.results-hint', { hidden: true, text: ui('catalogue.search.hint') });
  dom.list = el('ol.result-list');
  dom.results = el('div.results', { id: 'results', hidden: true }, el('h2.sr-only', { text: ui('catalogue.search.label') }), dom.line, dom.hint, dom.list);
  dom.cats = el('div.cats',
    el('div.browse-head.reveal', el('h2.section-title', { id: 'browse-title', text: ui('catalogue.categories') }), el('p.section-lead', { text: ui('catalogue.growing', { n: [...topics.values()].filter((t) => t.complete).length }) })),
    el('div.cat-grid', categories.map(categoryCard)));
  dom.browse = el('section.browse', { id: 'browse', 'aria-labelledby': 'browse-title' }, dom.results, dom.cats);

  const foot = el('footer.foot',
    el('div.foot-brand', { html: brandMark(40) }, el('span.brand-name', { text: ui('brand') }), el('span.foot-tagline', { text: ui('tagline') })),
    el('div.foot-text', el('p', { text: ui('catalogue.footer.about') }), el('p', { text: ui('catalogue.footer.imagery') })));
  dom.veil = el('div.veil.on', { 'aria-hidden': 'true' }, el('div.veil-mark', { html: brandMark(84) }), el('div.veil-text', { text: ui('loading') }));
  document.body.append(el('a.skip', { href: '#main', text: ui('nav.skip') }), dom.bar, el('main', { id: 'main', tabindex: '-1' }, ...(HERO ? [dom.hero, about, dom.browse] : [el('h1.sr-only', { text: ui('tagline') }), dom.browse, about])), foot, dom.veil);
  if (SHOT) document.body.dataset.shot = '1';

  addEventListener('keydown', (e) => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
    if (e.key === 'Escape' && (page.query || dom.input.value)) { clearSearch(); e.preventDefault(); }
    else if (e.key === '/' && !typing && !e.altKey && !e.ctrlKey && !e.metaKey) { dom.input.focus(); dom.input.select(); e.preventDefault(); }
    else if (e.key === 'ArrowDown' && e.target === dom.input) { const a = dom.list.querySelector('a'); if (a) { a.focus(); e.preventDefault(); } }
  });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', measure);
  NARROW.addEventListener('change', placeSearch);
  placeSearch();
}

/** On a narrow screen the search has its own row under the bar; it is moved, so that the keyboard order stays the visual order. */
function placeSearch() {
  const focused = document.activeElement === dom.input;
  if (NARROW.matches) dom.bar.append(dom.search); else dom.brand.after(dom.search);
  if (focused) dom.input.focus();
  measure();
}

/** The bar floats over the hero's picture and gets a backdrop of its own as soon as other content passes under it. */
function measure() {
  if (!dom.stage || !dom.stage.isConnected) { page.clearUntil = 2; return onScroll(); }   /* no hero: the categories open the page */
  const top = dom.stage.getBoundingClientRect().top + scrollY, bar = dom.bar.offsetHeight;
  page.clearUntil = top < bar - 1 ? top + dom.stage.offsetHeight - bar - 16 : 2;
  onScroll();
}
function onScroll() {
  document.body.classList.toggle('scrolled', scrollY > page.clearUntil);
  if (page.waiting && heroInView()) showScene(page.level);     // the level was changed while the hero was out of sight
}

/** Sections rise into view once, when they are first scrolled to. Not in screenshots, not under "reduce motion". */
function revealOnScroll() {
  if (SHOT || REDUCED || !('IntersectionObserver' in window)) return;
  document.body.classList.add('motion');
  const io = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -5% 0px' });
  for (const node of document.querySelectorAll('.reveal')) io.observe(node);
}

async function boot() {
  await initContent();
  page.texts = await loadContent('catalogue.json');
  page.featured = [...topics.values()].find((t) => t.complete) || null;
  if (page.featured) document.documentElement.style.setProperty('--accent', page.featured.accent);
  page.noWebgl = !webglWorks();
  buildPage();
  revealOnScroll();
  const level = [1, 2, 3].includes(+params.get('level')) ? +params.get('level') : [1, 2, 3].includes(prefs.level) ? prefs.level : 1;
  // the veil lifts when the fonts and the first scene are there; a scene that takes too long must not hold the page back
  await Promise.all([document.fonts.ready, Promise.race([setLevel(level, { first: true }), pause(15000)])]);
  await frames(2);
  measure();
  dom.veil.classList.remove('on');
  dom.copy.classList.add('enter');
  document.documentElement.dataset.ready = '1';
}

boot().catch((e) => {
  console.error(e);
  if (dom.veil) dom.veil.classList.remove('on');
  document.documentElement.dataset.ready = '1';
});
