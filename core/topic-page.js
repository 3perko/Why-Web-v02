// The topic page: one topic, one level at a time. Steps with their texts, the scene, Labels, Simulation controls,
// Narration, the per-step Deep dive, and doors to the article (core/reader.js) and the Quiz (core/quiz.js).
// Address: topic.html?t=<topic-id>&level=1|2|3&step=<step-id>|<number>|quiz&lang=<code>   (+ shot=1 for screenshots)
import { Stage } from './stage.js';
import { content, initContent, loadContent, setLanguage, ui, format, num, missing, sentences, pick, timeOfDay, dayOfYearName } from './content.js';
import { prefs, savePrefs } from './prefs.js';
import { Narrator } from './narration.js';
import { spokenStepText } from './fingerprint.js';
import { render as renderMarkup } from './markup.js';
import { el, icon, brandMark } from './dom.js';
import { showQuiz } from './quiz.js';
import { openReader, attachTerms, mountFigures, closeReader, readerOpen, citations } from './reader.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') === '1';
const LOW = params.get('fx') === 'low';
const topicId = params.get('t') || 'day-and-night';

/** Everything the quiz and the reader need from the page. */
export const page = {
  topic: null, texts: null, catalogue: null, level: 0, index: 0, L: null, steps: [], stage: null, narrator: new Narrator(), shot: SHOT,
  /** Text of the current level by kind ('steps', 'labels', 'strings', 'quiz') and key. */
  text(kind, key, p) { const s = pick(page.texts, `levels.${page.level}.${kind}.${key}`); return typeof s === 'string' ? format(s, p) : missing(`${topicId}:levels.${page.level}.${kind}.${key}`); },
  levelTexts: () => page.texts.levels[page.level],
};

let dom = {}, building = 0, autoTimer = 0;
// on a wide screen the Simulation controls of levels 2 and 3 sit in their own card beside the model, not below the step text
const WIDE = matchMedia('(min-width: 1180px) and (min-height: 560px) and (orientation: landscape)');
// narrow and portrait screens stack the scene above the text; a phone on its side keeps the text beside it (as core/ui.css does)
const STACKED = matchMedia('(max-width: 720px) and (min-height: 501px), (orientation: portrait)');

/** Puts the Simulation controls where the screen has room for them and tells the stage how much of the screen is free. */
function placeSim() {
  // only something to operate is worth a card of its own; a lone note stays under the text
  const dock = WIDE.matches && page.level > 1 && !!dom.sim.querySelector('input, button, select');
  if (dock && dom.sim.parentNode !== dom.dock) dom.dock.append(dom.sim);
  else if (!dock && dom.sim.parentNode !== dom.step) dom.text.after(dom.sim);
  dom.dock.hidden = !dock || dom.sim.hidden;
  document.body.classList.toggle('sim-docked', !dom.dock.hidden);
  if (page.stage) page.stage.setFree(page.stage.onFree());
  moreBelow();
}

/** A soft fade at the lower edge of the panel while there is more to scroll to. */
function moreBelow() { const s = dom.scroll; dom.panel.classList.toggle('more-below', s.scrollHeight - s.scrollTop - s.clientHeight > 6); }

/* ------------------------------------------------------------------ what a scene may ask of the page */
function hostFor(level) {
  const T = (kind, key, p) => { const s = pick(page.texts, `levels.${level}.${kind}.${key}`); return typeof s === 'string' ? format(s, p) : missing(`${topicId}:levels.${level}.${kind}.${key}`); };
  return {
    accent: page.topic.accent, text: T, num, clock: timeOfDay, dayName: dayOfYearName,
    mediaUrl: (file) => new URL(`../topics/${topicId}/media/${file}`, import.meta.url).href,
    control: (spec) => makeControl(spec, (k, p) => T('strings', k, p)),
    readout: (spec) => {
      const value = el('output.readout-value', { 'aria-live': 'off' }), row = el('div.readout', el('span.readout-label', { text: T('strings', spec.label) }), value);
      dom.sim.append(row); dom.sim.hidden = false;
      return { el: row, set: (text) => { value.textContent = text; } };
    },
    widget: (node) => { dom.sim.append(node); dom.sim.hidden = false; },
  };
}

/** Simulation controls: real form elements, so they work with the keyboard, touch and screen readers. */
function makeControl(spec, t) {
  const id = 'ctl-' + spec.id, label = spec.label ? t(spec.label) : '';
  let api;
  if (spec.kind === 'range') {
    const out = el('output.ctl-value', { for: id, 'aria-live': 'off' });   // the slider itself speaks its value; a running one must not flood a screen reader
    const input = el('input', { type: 'range', id, min: spec.min, max: spec.max, step: spec.step ?? 1, value: spec.value });
    const paint = () => {
      const v = +input.value; out.textContent = spec.show ? spec.show(v) : num(v);
      input.style.setProperty('--fill', ((v - spec.min) / (spec.max - spec.min) * 100).toFixed(1) + '%');
      input.setAttribute('aria-valuetext', out.textContent);
    };
    input.addEventListener('input', () => { paint(); spec.onInput && spec.onInput(+input.value, true); });
    paint();
    dom.sim.append(el('div.ctl.ctl-range', el('div.ctl-head', el('label', { for: id, text: label }), out), input));
    api = { el: input, get value() { return +input.value; }, set(v) { input.value = v; paint(); } };
  } else if (spec.kind === 'choice') {
    const buttons = spec.options.map((o) => el('button.chip', { type: 'button', 'aria-pressed': String(o.value === spec.value), text: o.text ?? t(o.label),
      onclick: () => { api.set(o.value); spec.onInput && spec.onInput(o.value, true); } }));
    dom.sim.append(el('div.ctl.ctl-choice', { role: label ? 'group' : null, 'aria-label': label || null }, label && el('span.ctl-label', { text: label }), el('div.chips', buttons)));
    api = { value: spec.value, set(v) { api.value = v; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(spec.options[i].value === v))); } };
  } else {                                                   // 'button' and 'toggle'
    const toggle = spec.kind === 'toggle';
    const b = el('button.action', { type: 'button', id, 'aria-pressed': toggle ? String(!!spec.value) : null, html: (spec.icon ? icon(spec.icon, 22) : '') }, el('span', { text: label }));
    b.addEventListener('click', () => { if (toggle) api.set(!api.value); spec.onInput && spec.onInput(toggle ? api.value : true, true); });
    dom.sim.append(el('div.ctl.ctl-button', b));
    api = { el: b, value: !!spec.value, set(v) { api.value = !!v; if (toggle) b.setAttribute('aria-pressed', String(!!v)); } };
  }
  dom.sim.hidden = false;
  return api;
}

/* ------------------------------------------------------------------ narration */
/** Speaks items [{ text, el }]: a matching Recording first, else the Browser voice. The current item is highlighted. */
page.say = async (slot, fullText, items, { onEnd, asked = false } = {}) => {
  const n = page.narrator; n.stop();
  const token = page._sayToken = (page._sayToken || 0) + 1;
  // several items may share one element (the sentences of a paragraph), so the highlight goes by element
  const mark = (i) => { const cur = items[i] ? items[i].el : null; for (const it of items) if (it.el) it.el.classList.toggle('speaking', it.el === cur); };
  await n.ready;
  const recording = slot ? await n.recording(topicId, slot, fullText) : null;
  if (token !== page._sayToken) return;
  const rate = ((content.meta.narration || {}).rate || {})[page.level] ?? 1;
  n.speak(items, { recording, settings: prefs.narration, rate: rate * (prefs.narration.rate || 1), onItem: mark, onEnd,
    // said every time the reader asks for the voice, but only once when the page starts to read by itself
    onNoVoice: () => { if (asked || !page._noVoiceTold) toast(ui('narration.noVoice', { language: content.meta.name })); page._noVoiceTold = true; } });
};
page.hush = () => { page._sayToken = (page._sayToken || 0) + 1; clearTimeout(autoTimer); page.narrator.stop(); document.querySelectorAll('.speaking').forEach((e) => e.classList.remove('speaking')); };

function listenToStep(byReader) {
  const n = page.narrator;
  if (n.state === 'speaking') return n.pause();
  if (n.state === 'paused') return n.resume();
  const step = page.steps[page.index], t = page.levelTexts().steps[step.id];
  const items = [{ text: t.title, el: dom.title }, ...(t.say ? sentences(t.say).map((s) => ({ text: s, el: dom.text })) : dom.sentences)];
  page.say(`l${page.level}-${step.id}`, spokenStepText(t), items, { asked: !!byReader, onEnd: () => {
    if (!prefs.narration.cont || page.index >= page.steps.length - 1) return;
    // going on by itself only makes sense with the voice: the next step is read too, whatever "read each step aloud" says
    autoTimer = setTimeout(() => { go(page.index + 1); if (!prefs.narration.auto) autoTimer = setTimeout(listenToStep, 500); }, 900);
  } });
}

/* ------------------------------------------------------------------ steps */
function setUrl() {
  const q = new URLSearchParams();
  q.set('t', topicId); q.set('level', page.level);
  q.set('step', page.index >= page.steps.length ? 'quiz' : page.steps[page.index].id);
  if (page.index >= page.steps.length && page.question > 0) q.set('q', page.question + 1);
  q.set('lang', content.lang);
  for (const k of ['shot', 'fx']) if (params.get(k)) q.set(k, params.get(k));
  history.replaceState(null, '', '?' + q);
}
/** The quiz tells the page which question is shown (the summary counts as none), so that the address can say it. */
page.atQuestion = (i) => { page.question = i; setUrl(); };

/**
 * After a change of view: when the control that had the focus is gone (removed, hidden or disabled), the focus moves
 * to the heading of the new view instead of falling back to the top of the page. Returns true when it moved.
 */
page.keepFocus = (was, heading) => {
  const now = document.activeElement;
  if (!was || was === document.body || (now !== was && now !== document.body)) return false;
  if (was.isConnected && !was.disabled && was.getClientRects().length) return false;
  heading.focus({ preventScroll: true });
  return true;
};
let liveTimer = 0;
/** Says a text to screen readers through the page's one live region (emptied first, so that a repeated text is said again). */
page.announce = (text) => { dom.live.textContent = ''; clearTimeout(liveTimer); liveTimer = setTimeout(() => { dom.live.textContent = text; }, 60); };

function renderNav() {
  const n = page.steps.length, quiz = page.index >= n;
  const focused = [...dom.dots.children].indexOf(document.activeElement);    // the dots are rebuilt: the focus stays on its dot
  dom.dots.textContent = '';
  page.steps.forEach((s, i) => {
    const title = page.levelTexts().steps[s.id].title;
    dom.dots.append(el('button.dot', { type: 'button', 'aria-label': ui('step.goto', { i: i + 1, title }), title, 'aria-current': i === page.index ? 'step' : null, onclick: () => go(i) }));
  });
  dom.dots.append(el('button.dot.dot-quiz', { type: 'button', 'aria-label': ui('quiz.title'), title: ui('quiz.title'), 'aria-current': quiz ? 'step' : null, text: '?', onclick: () => go(n) }));
  if (focused >= 0 && dom.dots.children[focused]) dom.dots.children[focused].focus({ preventScroll: true });
  dom.prev.disabled = page.index === 0;
  dom.next.hidden = quiz;
  dom.nextLabel.textContent = page.index === n - 1 ? ui('quiz.title') : ui('step.next');
}

/** Shows step i (i = number of steps means the quiz). Entering a step sets the complete state of the scene. */
export function go(i, { instant = false, question = 0 } = {}) {
  const L = page.L, n = page.steps.length, focused = document.activeElement;
  page.index = Math.max(0, Math.min(n, i)); page.question = 0;
  page.hush();
  L.beginStep(instant);
  dom.sim.textContent = ''; dom.sim.hidden = true;
  document.body.dataset.mode = page.index >= n ? 'quiz' : 'step';
  dom.panel.setAttribute('aria-labelledby', page.index >= n ? 'quiz-title' : 'step-title');
  renderNav(); setUrl();
  if (page.index >= n) { dom.step.hidden = true; dom.actions.hidden = true; dom.quiz.hidden = false; placeSim(); showQuiz(page, dom.quiz, question, focused); dom.scroll.scrollTop = 0; moreBelow(); return; }
  dom.step.hidden = false; dom.actions.hidden = false; dom.quiz.hidden = true; dom.quiz.textContent = '';

  const step = page.steps[page.index], t = page.levelTexts().steps[step.id];
  if (!t) { missing(`${topicId}:levels.${page.level}.steps.${step.id}`); return; }
  L.goCam(step.cam);
  step.enter();
  placeSim();

  dom.count.textContent = ui('step.count', { i: page.index + 1, n });
  dom.title.textContent = t.title;
  dom.text.textContent = '';
  dom.sentences = sentences(t.text).map((s) => { const span = el('span.sentence', { text: s }); dom.text.append(span); return { text: s, el: span }; });
  dom.deepBody.innerHTML = renderMarkup(t.deep || '', { cite: (id) => citations(page).get(id) ?? null });
  mountFigures(dom.deepBody, page);
  dom.scroll.scrollTop = 0; moreBelow();
  page.stage.canvas.setAttribute('aria-label', t.alt || t.title);
  page.announce(`${ui('step.count', { i: page.index + 1, n })}. ${t.title}. ${t.text}`);
  page.keepFocus(focused, dom.title);
  if (!instant) { dom.step.classList.remove('enter'); void dom.step.offsetWidth; dom.step.classList.add('enter'); }
  if (prefs.narration.auto && !SHOT && !instant) autoTimer = setTimeout(listenToStep, 500);
}

function setDeep(on) {
  prefs.deep = on; savePrefs();
  document.body.classList.toggle('deep-open', on);
  dom.deep.hidden = !on;
  dom.deepBtn.setAttribute('aria-expanded', String(on));
  requestAnimationFrame(moreBelow);
}

/* ------------------------------------------------------------------ levels */
async function showLevel(n, stepId, question) {
  const token = ++building;
  document.documentElement.dataset.ready = '0';
  page.hush();
  dom.veil.classList.add('on');
  document.body.dataset.level = n;
  prefs.level = n; savePrefs();
  for (const b of dom.levelButtons) b.setAttribute('aria-pressed', String(+b.dataset.level === n));
  const deepName = ui(n === 1 ? 'deep.parentGuide' : 'deep.title');
  dom.deepLabel.textContent = deepName; dom.deepHead.textContent = deepName;
  const articleName = ui(n === 1 ? 'deep.openGuide' : 'deep.openArticle');
  dom.article.setAttribute('aria-label', articleName); dom.article.title = articleName; dom.deepMoreLabel.textContent = articleName;
  await new Promise((r) => setTimeout(r, SHOT ? 0 : 60));                       // let the veil paint before the build blocks the thread
  let L = page.stage.levels[n];
  if (!L) {
    const builder = (await import(`../topics/${topicId}/l${n}.js`)).default;
    L = await page.stage.makeLevel(n, builder, hostFor(n));
  }
  if (token !== building) return;
  page.level = n; page.L = L;
  // the order of steps is language-neutral data of the topic; the scene supplies each step's camera and state
  page.steps = page.topic.levels[n].steps.map((id) => L.built.steps.find((s) => s.id === id) || { id, cam: { pos: [0, 3, 12] }, enter() { console.error(`[scene] level ${n} has no step "${id}"`); } });
  page.stage.use(L);
  page.stage.resize();
  // step=<id>, step=quiz, or a plain number counted from 1 (handy when typing an address by hand)
  const at = stepId === 'quiz' ? page.steps.length : /^\d+$/.test(stepId || '') ? Math.min(page.steps.length - 1, Math.max(0, +stepId - 1)) : Math.max(0, page.steps.findIndex((s) => s.id === stepId));
  go(at, { instant: true, question });
  if (params.get('view') === 'article' && !page._viewDone) { page._viewDone = true; openReader(page); }
  await Promise.all([document.fonts.ready, new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))]);
  if (token !== building) return;
  page.stage.resize();
  dom.veil.classList.remove('on');
  document.documentElement.dataset.ready = '1';
  if (!prefs.hinted && !SHOT) { prefs.hinted = true; savePrefs(); setTimeout(() => toast(ui('hint.rotate'), 5200), 1600); }
}
page.showLevel = showLevel;

/* ------------------------------------------------------------------ interface */
let toastTimer = 0;
function toast(text, ms = 4200) {
  dom.toast.textContent = text; dom.toast.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => dom.toast.classList.remove('on'), ms);
}
page.toast = toast;

function buildSettings() {
  const n = page.narrator;
  const lang = el('select', { id: 'set-lang', onchange: (e) => setLanguage(e.target.value) }, content.langs.map((l) => el('option', { value: l.code, selected: l.code === content.lang, text: l.name })));
  const voice = el('select', { id: 'set-voice', onchange: (e) => { prefs.narration.voices[content.lang] = e.target.value; savePrefs(); page.hush(); } });
  n.ready.then(() => {
    const list = n.voices(), chosen = n.pick(prefs.narration);
    if (!list.length) voice.append(el('option', { text: ui('narration.noVoiceShort') }));
    for (const v of list) voice.append(el('option', { value: v.voiceURI, selected: chosen && v.voiceURI === chosen.voiceURI, text: v.name.replace(/Microsoft |Google | \(Natural\)/g, '') }));   // "Online" stays in the name: such a voice sends the text away
    voice.disabled = !list.length;
  });
  const rate = el('select', { id: 'set-rate', onchange: (e) => { prefs.narration.rate = +e.target.value; savePrefs(); } },
    [[.8, 'narration.slower'], [1, 'narration.normal'], [1.2, 'narration.faster']].map(([v, k]) => el('option', { value: v, selected: prefs.narration.rate === v, text: ui(k) })));
  const check = (id, key, get, set) => el('label.switch', { for: id }, el('input', { type: 'checkbox', id, checked: get(), onchange: (e) => { set(e.target.checked); savePrefs(); } }), el('span.switch-track'), el('span', { text: ui(key) }));
  return el('div.settings', { id: 'settings', role: 'dialog', 'aria-label': ui('settings.title'), hidden: true },
    el('div.field', el('label', { for: 'set-lang', text: ui('settings.language') }), lang),
    check('set-labels', 'settings.labels', () => prefs.labels, (v) => { prefs.labels = v; page.stage.labelsOn = v; }),
    el('div.field-title', { text: ui('narration.title') }),
    el('div.field', el('label', { for: 'set-voice', text: ui('narration.voice') }), voice),
    el('div.field', el('label', { for: 'set-rate', text: ui('narration.speed') }), rate),
    check('set-auto', 'narration.auto', () => prefs.narration.auto, (v) => { prefs.narration.auto = v; }),
    check('set-cont', 'narration.cont', () => prefs.narration.cont, (v) => { prefs.narration.cont = v; }),
    el('p.settings-note', { text: ui('settings.private') }));
}

function buildPage() {
  const title = page.texts.title, home = `index.html?lang=${content.lang}`;
  document.title = `${title} · ${ui('brand')}`;
  dom.stage = el('div.stage', { id: 'stage' });
  dom.levelButtons = [1, 2, 3].map((n) => el('button.level-tab', { type: 'button', 'data-level': n, 'aria-pressed': 'false', title: `${ui(`level.${n}.name`)} · ${ui(`level.${n}.age`)}`,
    'aria-label': ui('level.switch', { n, name: ui(`level.${n}.name`), age: ui(`level.${n}.age`) }), onclick: () => { if (n !== page.level) showLevel(n); } },
  el('span.level-num', { text: String(n) }), el('span.level-name', { text: ui(`level.${n}.name`) })));
  dom.settingsBtn = el('button.icon-btn', { type: 'button', 'aria-label': ui('settings.title'), title: ui('settings.title'), 'aria-expanded': 'false', 'aria-controls': 'settings', html: icon('gear', 22) });
  dom.settings = buildSettings();
  const bar = el('header.bar',
    el('a.brand', { href: home, 'aria-label': ui('nav.home'), title: ui('nav.home'), html: brandMark(36) }, el('span.brand-name', { text: ui('brand') })),
    el('h1.bar-title', { text: title }),
    el('div.levels', { role: 'group', 'aria-label': ui('level.label') }, dom.levelButtons),
    dom.settingsBtn);
  dom.bar = bar;

  dom.count = el('div.kicker'); dom.title = el('h2.step-title', { id: 'step-title', tabindex: '-1' }); dom.text = el('p.step-text'); dom.sim = el('div.sim', { hidden: true });
  dom.deepHead = el('h3.deep-head'); dom.deepBody = el('div.prose');
  dom.deepMoreLabel = el('span');
  dom.deepMore = el('button.action.deep-more', { type: 'button', onclick: () => openReader(page), html: icon('book', 20) }, dom.deepMoreLabel, el('span', { html: icon('arrow', 18) }));
  dom.deep = el('section.deep', { id: 'deep', hidden: true }, dom.deepHead, dom.deepBody, dom.deepMore);
  dom.step = el('div.step', dom.count, dom.title, dom.text, dom.sim, dom.deep);
  dom.dock = el('aside.sim-dock', { hidden: true, 'aria-label': ui('sim.title') }, el('div.kicker.sim-dock-title', { html: icon('hand', 18) }, el('span', { text: ui('sim.title') })));
  dom.quiz = el('div.quiz', { hidden: true });
  dom.scroll = el('div.panel-scroll', { onscroll: moreBelow }, dom.step, dom.quiz);
  dom.listenLabel = el('span', { text: ui('narration.listen') });
  dom.listen = el('button.action.listen', { type: 'button', onclick: listenToStep, html: icon('speaker', 22) }, dom.listenLabel);
  dom.deepLabel = el('span');
  dom.deepBtn = el('button.action.deep-toggle', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'deep', onclick: () => setDeep(!prefs.deep), html: icon('more', 20) }, dom.deepLabel);
  dom.article = el('button.action.article', { type: 'button', onclick: () => openReader(page), html: icon('book', 20) });
  dom.actions = el('div.panel-actions', dom.listen, dom.deepBtn, dom.article);
  dom.panel = el('main.panel', { id: 'panel', 'aria-labelledby': 'step-title' }, dom.scroll, dom.actions);

  dom.prev = el('button.nav-btn.nav-prev', { type: 'button', 'aria-label': ui('step.previous'), title: ui('step.previous'), onclick: () => go(page.index - 1), html: icon('prev', 26) });
  dom.nextLabel = el('span.nav-label');
  dom.next = el('button.nav-btn.nav-next', { type: 'button', onclick: () => go(page.index + 1) }, dom.nextLabel, el('span', { html: icon('next', 26) }));
  dom.dots = el('div.dots');
  dom.nav = el('nav.steps', { 'aria-label': ui('step.nav') }, dom.prev, dom.dots, dom.next);
  dom.veil = el('div.veil.on', { 'aria-hidden': 'true' }, el('div.veil-mark', { html: brandMark(84) }), el('div.veil-text', { text: ui('loading') }));
  dom.live = el('div.sr-only', { 'aria-live': 'polite', 'aria-atomic': 'true' });
  dom.toast = el('div.toast', { role: 'status' });
  // the order here is the order of the Tab key and of a screen reader: settings right after their button, the scene
  // (its Labels and the tap targets of the level 1 quiz) after the text that explains it; every layer has its own z-index
  document.body.append(el('a.skip', { href: '#panel', text: ui('nav.skip') }), bar, dom.settings, dom.panel, dom.stage, dom.dock, dom.nav, dom.toast, dom.live, dom.veil);
  if (SHOT) document.body.dataset.shot = '1';

  attachTerms(dom.deepBody, page);
  dom.settingsBtn.addEventListener('click', () => { const open = dom.settings.hidden; dom.settings.hidden = !open; dom.settingsBtn.setAttribute('aria-expanded', String(open)); if (open) dom.settings.querySelector('select').focus(); });
  addEventListener('pointerdown', (e) => { if (!dom.settings.hidden && !dom.settings.contains(e.target) && !dom.settingsBtn.contains(e.target)) { dom.settings.hidden = true; dom.settingsBtn.setAttribute('aria-expanded', 'false'); } });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (readerOpen()) return closeReader();
      if (!dom.settings.hidden) { dom.settings.hidden = true; dom.settingsBtn.setAttribute('aria-expanded', 'false'); dom.settingsBtn.focus(); }
      return;
    }
    if (readerOpen() || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { if (page.index < page.steps.length) go(page.index + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { go(page.index - 1); e.preventDefault(); }
  });
}

function wireStage() {
  const stage = page.stage = new Stage(dom.stage, { shot: SHOT, lowFx: LOW });
  stage.labelsOn = prefs.labels;
  // the picture is centred in the part of the screen that the panel leaves free
  stage.onFree = () => {
    const W = innerWidth, H = innerHeight, top = dom.bar.getBoundingClientRect().bottom, p = dom.panel.getBoundingClientRect();
    if (STACKED.matches) return { x: 0, y: top, w: W, h: Math.max(140, p.top - top - 6) };
    const right = dom.dock.hidden ? W : dom.dock.getBoundingClientRect().left;
    return { x: p.right, y: top, w: Math.max(200, right - p.right), h: Math.max(200, dom.nav.getBoundingClientRect().top - top) };
  };
  new ResizeObserver(() => { stage.setFree(stage.onFree()); moreBelow(); }).observe(dom.panel);
  WIDE.addEventListener('change', placeSim);
  const n = page.narrator;
  stage.onFrame = (L, dt) => { n.tick(L.time, dt); L.talking = n.state === 'speaking'; L.talk = n.level; };
  n.onState = (s) => {
    dom.listen.innerHTML = icon(s === 'speaking' ? 'pause' : s === 'paused' ? 'play' : 'speaker', 22);
    dom.listenLabel.textContent = ui(s === 'speaking' ? 'narration.pause' : s === 'paused' ? 'narration.resume' : 'narration.listen');
    dom.listen.append(dom.listenLabel);
    dom.listen.classList.toggle('on', s !== 'idle');
  };
}

/** The topic cannot be shown (unknown topic, or a browser without WebGL): a plain message and the way home. */
function fatal(e) {
  console.error(e);
  document.body.replaceChildren(el('main.fatal', el('a.brand', { href: 'index.html', html: brandMark(56) }), el('p', { text: ui('error.topic') }), el('a.action', { href: 'index.html', text: ui('nav.home') })));
  document.documentElement.dataset.ready = '1';
}

async function boot() {
  await initContent();
  try {
    [page.topic, page.texts, page.catalogue] = await Promise.all([
      import(`../topics/${topicId}/topic.js`).then((m) => m.default), loadContent(`topics/${topicId}.json`), loadContent('catalogue.json')]);
  } catch (e) { return fatal(e); }
  document.documentElement.style.setProperty('--accent', page.topic.accent);
  buildPage();
  try { wireStage(); } catch (e) { return fatal(e); }               // no WebGL: say so instead of an empty page
  setDeep(params.get('deep') === '1' ? true : params.get('deep') === '0' ? false : prefs.deep);
  prefs.visited[topicId] = true;
  const level = [1, 2, 3].includes(+params.get('level')) ? +params.get('level') : prefs.level;
  await showLevel(level, params.get('step'), Math.max(0, (+params.get('q') || 1) - 1));
}

boot().catch((e) => { console.error(e); document.documentElement.dataset.ready = '1'; });
