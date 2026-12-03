// The reader: the article of a level's Deep dive (at level 1 the Parent guide) as a page readable without the 3D scene,
// followed by the Glossary terms it uses, the Sources and the Related topics. Also: Glossary pop-overs and figures.
import { content, loadContent, loadJson, ui, sentences, esc } from './content.js';
import { render as renderMarkup, references } from './markup.js';
import { el, icon } from './dom.js';
import { drawFigure } from './figures.js';

let overlay = null, lastFocus = null, popover = null;
export const readerOpen = () => !!overlay;

const glossary = () => loadContent('glossary.json').then((g) => g.terms);
const catalogueData = () => import('../catalogue.js');

/** All long texts of a level in reading order: the steps' deep dives, then the article. */
function longTexts(page) {
  const t = page.levelTexts();
  return [...page.topic.levels[page.level].steps.map((id) => (t.steps[id] || {}).deep || ''), (t.article || {}).body || ''];
}

/** Citation numbers of a level, in order of first appearance. */
export function citations(page) {
  const key = '_cite' + page.level;
  if (!page[key]) { const m = new Map(); for (const id of references(longTexts(page).join('\n')).sources) if (!m.has(id)) m.set(id, m.size + 1); page[key] = m; }
  return page[key];
}

/* ------------------------------------------------------------------ figures */
/** Replaces every <figure data-fig> placeholder under root with the drawn figure and its caption. */
export function mountFigures(root, page) {
  for (const node of root.querySelectorAll('figure[data-fig]:not(.done)')) {
    node.classList.add('done');
    drawFigure(node, page.topic.id, node.dataset.fig, (page.texts.figures || {})[node.dataset.fig]);
  }
}

/* ------------------------------------------------------------------ glossary pop-over */
/** Closes the pop-over; with refocus the focus returns to the term it belongs to. */
function closePopover(refocus = false) {
  if (!popover) return;
  const from = popover._from;
  popover.remove(); popover = null;
  if (refocus && from.isConnected) from.focus({ preventScroll: true });
}

async function showTerm(button, page) {
  closePopover();
  const terms = await glossary(), entry = terms[button.dataset.term];
  if (!entry) { console.error(`[glossary] unknown term: ${button.dataset.term}`); return; }
  const def = (page.level === 3 ? entry.l3 : entry.l2) || entry.l2;
  popover = el('div.term-pop', { role: 'dialog', 'aria-label': entry.term },
    el('button.icon-btn.term-close', { type: 'button', 'aria-label': ui('close'), html: icon('close', 16), onclick: () => closePopover(true) }),
    el('div.kicker', { text: ui('glossary.title') }), el('strong.term-name', { text: entry.term }), el('p', { text: def }));
  popover._from = button;
  document.body.append(popover);
  const r = button.getBoundingClientRect(), w = popover.offsetWidth, h = popover.offsetHeight;
  const x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
  const y = r.bottom + h + 12 < innerHeight ? r.bottom + 8 : Math.max(8, r.top - h - 8);
  popover.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`;
  popover.querySelector('button').focus({ preventScroll: true });
}

/** Makes [[term|text]] links and citation numbers under root work. */
export function attachTerms(root, page) {
  root.addEventListener('click', (e) => {
    const term = e.target.closest('.term'), cite = e.target.closest('a[data-source]');
    if (term) { e.stopPropagation(); showTerm(term, page); }
    else if (cite) {
      e.preventDefault();
      // from a step's Deep dive the reader opens first (it loads the Sources), then the source is shown
      const show = () => requestAnimationFrame(() => { const item = document.getElementById('source-' + cite.dataset.source); if (item) { item.scrollIntoView({ block: 'center' }); item.classList.add('flash'); setTimeout(() => item.classList.remove('flash'), 1800); } });
      if (overlay) show(); else openReader(page).then(show);
    }
  });
}
addEventListener('pointerdown', (e) => { if (popover && !popover.contains(e.target)) closePopover(); }, true);
// Escape closes only the pop-over, not the reader or the settings behind it
addEventListener('keydown', (e) => { if (e.key === 'Escape' && popover) { closePopover(true); e.stopPropagation(); } }, true);
addEventListener('scroll', () => closePopover(), true);

/* ------------------------------------------------------------------ related topics */
/** Related topics as chips or cards. A topic that is not complete yet is shown as "coming soon" and is not a link. */
export function relatedTopics(page, mode = 'cards') {
  const box = el(mode === 'chips' ? 'div.chips' : 'div.related-cards');
  catalogueData().then(({ categories }) => {
    const all = new Map(categories.flatMap((c) => c.topics.map((t) => [t.id, { ...t, accent: t.accent || c.accent }])));
    for (const id of page.topic.related) {
      const data = all.get(id), text = ((page.catalogue || {}).topics || {})[id];
      if (!data || !text) { console.error(`[catalogue] related topic "${id}" is not in the catalogue`); continue; }
      const inner = [el('span.related-emoji', { 'aria-hidden': 'true', text: data.emoji || '' }), el('span.related-title', { text: text.title }), !data.complete && el('span.badge', { text: ui('catalogue.soon') })];
      const node = data.complete ? el('a.related', { href: `topic.html?t=${id}&level=${page.level}&lang=${content.lang}` }, inner) : el('div.related.soon', inner);
      node.style.setProperty('--card', data.accent || '#888');
      box.append(node);
    }
  });
  return box;
}

/* ------------------------------------------------------------------ the article */
function sourceItem(s, n) {
  const parts = [s.authors && `${s.authors}${s.year ? ` (${s.year})` : ''}.`, `<cite>${esc(s.title)}</cite>${s.edition ? `, ${esc(s.edition)}` : ''}.`, [s.journal, s.volume, s.pages].filter(Boolean).join(' '), s.publisher && `${s.publisher}.`]
    .filter(Boolean).map((p) => (p.startsWith('<cite>') ? p : esc(p))).join(' ');
  const li = el('li', { id: 'source-' + s.id, html: parts });
  if (n) li.value = n;
  if (s.url) li.append(' ', el('a', { href: s.url, rel: 'noopener noreferrer', target: '_blank', text: new URL(s.url).hostname.replace(/^www\./, '') }));
  return li;
}

export async function openReader(page) {
  if (overlay) return;
  page.hush();
  const level = page.level, t = page.levelTexts(), article = t.article || {}, cite = citations(page);
  const [terms, sourceFile, credits] = await Promise.all([glossary(), loadJson(`topics/${page.topic.id}/sources.json`),
    level === 3 ? loadJson(`topics/${page.topic.id}/media/credits.json`, { optional: true }) : null]);
  if (overlay) return;
  lastFocus = document.activeElement;

  const body = el('div.prose.article-body', { html: renderMarkup(article.body, { cite: (id) => cite.get(id) ?? null }) });
  const used = [...new Set(references(longTexts(page).join('\n')).terms)].filter((id) => terms[id]).sort((a, b) => terms[a].term.localeCompare(terms[b].term, content.lang));
  const words = used.length > 0 && el('section.reader-section', el('h3', { text: ui('glossary.inTopic') }),
    el('dl.words', used.flatMap((id) => [el('dt', { text: terms[id].term }), el('dd', { text: (level === 3 ? terms[id].l3 : terms[id].l2) || terms[id].l2 })])));

  const listed = sourceFile.sources.filter((s) => s.levels.includes(level));
  const cited = listed.filter((s) => cite.has(s.id)).sort((a, b) => cite.get(a.id) - cite.get(b.id)), further = listed.filter((s) => !cite.has(s.id));
  const sources = el('section.reader-section.sources', el('h3', { text: ui('sources.title') }),
    cited.length > 0 && el('ol', cited.map((s) => sourceItem(s, cite.get(s.id)))),
    further.length > 0 && [el('h4', { text: ui('sources.further') }), el('ul', further.map((s) => sourceItem(s)))],
    credits && [el('h4', { text: ui('sources.imagery') }), el('ul', credits.files.map((f) => el('li', `${f.author}. `, el('a', { href: f.page || f.origin, rel: 'noopener noreferrer', target: '_blank', text: f.shows }), `. ${f.licence}.`)))]);

  const listen = el('button.action', { type: 'button', 'aria-pressed': 'false', html: icon('speaker', 20) }, el('span', { text: ui('narration.listen') }));
  const close = el('button.icon-btn', { type: 'button', 'aria-label': ui('close'), title: ui('close'), html: icon('close', 22), onclick: closeReader });
  const head = el('header.article-head',
    el('div.kicker', { text: `${page.texts.title} · ${ui(level === 1 ? 'deep.parentGuide' : 'deep.title')}` }),
    el('h2', { id: 'reader-title', tabindex: '-1', text: article.title }), el('p.lead', { text: article.lead }));
  const sheet = el('article.reader-page', head, body, words, sources,
    el('section.reader-section', el('h3', { text: ui('related.title') }), relatedTopics(page)));
  overlay = el('div.reader', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'reader-title' },
    el('div.reader-bar', el('span.reader-level', { text: `${ui(`level.${level}.name`)} · ${ui(`level.${level}.age`)}` }), listen, close), el('div.reader-scroll', sheet));
  overlay._hush = page.hush;
  document.body.append(overlay);
  document.body.classList.add('reading');
  mountFigures(body, page);
  attachTerms(sheet, page);

  // the article is read by the Browser voice on request, block by block
  const lit = (on) => listen.setAttribute('aria-pressed', String(on));
  listen.addEventListener('click', async () => {
    const n = page.narrator, mine = overlay;
    clearInterval(mine._follow);
    if (n.state !== 'idle') { page.hush(); lit(false); return; }
    const blocks = [head.querySelector('h2'), head.querySelector('.lead'), ...body.querySelectorAll('p, li, h3, h4, th, td')];
    const items = blocks.flatMap((node) => sentences(node.textContent).map((s) => ({ text: s, el: node })));
    await page.say(null, '', items, { asked: true, onEnd: () => lit(false) });
    if (overlay !== mine || n.state === 'idle') return;                              // closed meanwhile, or no voice
    lit(true);
    mine._follow = setInterval(() => { const cur = mine.querySelector('.speaking'); if (cur) cur.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 1500);
  });
  overlay.addEventListener('keydown', (e) => {                                       // keep the focus inside the dialog
    if (e.key !== 'Tab') return;
    const f = [...overlay.querySelectorAll('a[href], button:not([disabled])')].filter((x) => x.offsetParent);
    if (e.shiftKey && document.activeElement === f[0]) { f[f.length - 1].focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { f[0].focus(); e.preventDefault(); }
  });
  // the focus goes to the title inside the scrolling part, so that the arrow keys, Page Down and Space scroll the article at once
  head.querySelector('h2').focus({ preventScroll: true });
}

export function closeReader() {
  if (!overlay) return;
  clearInterval(overlay._follow); overlay._hush();
  overlay.remove(); overlay = null; closePopover();
  document.body.classList.remove('reading');
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}
