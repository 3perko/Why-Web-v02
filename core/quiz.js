// The Quiz at the end of a level. Never graded; the result stays in the browser.
//   level 1: "tap" questions answered by picking an object in the scene (real buttons over the canvas), narrated;
//   level 2: multiple choice with an explanation;  level 3: the same plus a numeric estimate.
// Which answer is right is language-neutral data in topics/<id>/topic.js; the texts come from the content file.
import { ui, num, sentences } from './content.js';
import { prefs, savePrefs } from './prefs.js';
import { el, icon } from './dom.js';
import { openReader, relatedTopics } from './reader.js';

const state = { key: '', firstTry: [] };

function celebrate(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = el('div.confetti', { 'aria-hidden': 'true' });
  for (let i = 0; i < 26; i++) {
    const s = el('i'); const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 190;
    s.style.cssText = `--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d - 60).toFixed(0)}px;--h:${Math.floor(Math.random() * 360)};--r:${(Math.random() * 540 - 270).toFixed(0)}deg;animation-delay:${(Math.random() * .12).toFixed(2)}s`;
    box.append(s);
  }
  root.append(box); setTimeout(() => box.remove(), 1900);
}

export function showQuiz(page, root, index = 0, focused = document.activeElement) {
  const { topic, level, L } = page, defs = topic.levels[level].quiz, texts = page.levelTexts().quiz;
  const key = `${topic.id}:${level}`;
  if (state.key !== key || index === 0) { state.key = key; state.firstTry = []; }
  root.textContent = '';
  page.atQuestion(index < defs.length ? index : 0);
  if (index >= defs.length) return summary(page, root, defs, focused);

  const def = defs[index], t = texts[def.id], scene = (L.built.quiz || {})[def.id] || L.built.quizScene;
  L.beginStep(false);
  if (scene) { L.goCam(scene.cam); scene.enter(); }
  const q = el('h2.step-title.quiz-q', { id: 'quiz-title', tabindex: '-1', text: t.q });
  const feedback = el('div.feedback', { hidden: true });                          // announced through the page's live region
  const next = el('button.action.primary.quiz-next', { type: 'button', hidden: true, onclick: () => showQuiz(page, root, index + 1) },
    el('span', { text: ui(index === defs.length - 1 ? 'quiz.finish' : 'quiz.next') }), el('span', { html: icon('arrow', 20) }));
  const body = el('div.quiz-body');
  const count = ui('quiz.count', { i: index + 1, n: defs.length });
  root.append(el('div.kicker', { text: count }), q, body, feedback, next);
  page.stage.canvas.setAttribute('aria-label', t.q);
  // the button that brought the reader here is gone: the focus goes to the question, otherwise the question is announced
  if (!page.keepFocus(focused, q)) page.announce(`${count}. ${t.q}`);
  const say = (slot, text, node) => { if (level === 1 && !page.shot) page.say(slot, text, sentences(text).map((s) => ({ text: s, el: node }))); };

  const settle = (right, text, tried) => {
    if (state.firstTry[index] === undefined) state.firstTry[index] = right && !tried;
    feedback.hidden = false; feedback.dataset.right = String(right);
    feedback.textContent = '';
    feedback.append(el('span.feedback-mark', { html: icon(right ? 'check' : 'cross', 20) }), el('p', el('strong', { text: ui(right ? 'quiz.right' : 'quiz.notQuite') + ' ' }), text));
    feedback.scrollIntoView({ block: 'nearest' }); page.announce(feedback.textContent);
  };

  if (def.type === 'tap') {
    let tried = false;
    body.append(el('p.quiz-hint', { html: icon('hand', 22) }, el('span', { text: ui('quiz.tapHint') })));
    const spots = {};
    for (const id of def.targets) {
      const target = scene && scene.targets && scene.targets[id];
      if (!target) { console.error(`[quiz] the scene gives no target "${id}" for question "${def.id}"`); continue; }
      spots[id] = L.hotspot(target.anchor, { r: target.r, name: t.targets[id], onPick: () => {
        const right = id === def.answer;
        scene.onAnswer && scene.onAnswer(id, right);
        feedback.hidden = false; feedback.dataset.right = String(right); feedback.textContent = '';
        const p = el('p', { text: right ? t.right : t.wrong });
        feedback.append(el('span.feedback-mark', { html: icon(right ? 'star' : 'retry', 22) }), p); page.announce(p.textContent);
        say(`l1-quiz-${def.id}-${right ? 'right' : 'wrong'}`, right ? t.right : t.wrong, p);
        if (state.firstTry[index] === undefined) state.firstTry[index] = right && !tried;
        tried = true;
        if (right) { celebrate(page.stage.container); for (const s of Object.values(spots)) s.remove(); next.hidden = false; next.focus({ preventScroll: true }); }
        else { spots[id].el.classList.remove('nope'); void spots[id].el.offsetWidth; spots[id].el.classList.add('nope'); }
      } });
    }
    say(`l1-quiz-${def.id}`, t.q, q);
  } else if (def.type === 'estimate') {
    const start = Math.round((def.min + def.max) / 2 / def.step) * def.step;
    const out = el('output.estimate-value', { for: 'estimate', 'aria-live': 'off' });
    const input = el('input', { type: 'range', id: 'estimate', min: def.min, max: def.max, step: def.step, value: start, 'aria-label': ui('quiz.estimate.label') });
    const paint = () => { out.textContent = `${num(+input.value)} ${t.unit || ''}`; input.style.setProperty('--fill', ((+input.value - def.min) / (def.max - def.min) * 100).toFixed(1) + '%'); input.setAttribute('aria-valuetext', out.textContent); };
    input.addEventListener('input', paint); paint();
    const checkBtn = el('button.action.primary', { type: 'button', text: ui('quiz.estimate.check'), onclick: () => {
      const guess = +input.value, close = Math.abs(guess - def.answer) <= def.answer * def.tolerance;
      input.disabled = true; checkBtn.hidden = true;
      const mark = el('i.estimate-answer'); mark.style.left = ((def.answer - def.min) / (def.max - def.min) * 100).toFixed(1) + '%';
      input.parentNode.append(mark);
      if (state.firstTry[index] === undefined) state.firstTry[index] = close;
      feedback.hidden = false; feedback.dataset.right = String(close); feedback.textContent = '';
      feedback.append(el('span.feedback-mark', { html: icon(close ? 'check' : 'tag', 20) }),
        el('p', el('strong', { text: ui(close ? 'quiz.estimate.close' : 'quiz.estimate.far', { answer: num(def.answer), unit: t.unit || '' }) + ' ' }), t.explain));
      next.hidden = false; next.focus({ preventScroll: true }); feedback.scrollIntoView({ block: 'nearest' }); page.announce(feedback.textContent);
    } });
    body.append(el('div.estimate', out, el('div.estimate-track', input)), checkBtn);
  } else {
    const buttons = t.options.map((text, k) => el('button.option', { type: 'button', onclick: () => {
      const right = k === def.answer;
      buttons.forEach((b, j) => { b.disabled = true; if (j === def.answer) b.dataset.state = 'right'; else if (j === k) b.dataset.state = 'wrong'; });
      settle(right, t.explain, false);
      if (right && level < 3) celebrate(page.stage.container);
      next.hidden = false; next.focus({ preventScroll: true });
    } }, el('span.option-letter', { text: String.fromCharCode(65 + k) }), el('span', { text })));
    body.append(el('div.options', { role: 'group', 'aria-label': ui('quiz.options') }, buttons));
  }
}

function summary(page, root, defs, focused) {
  const { topic, level, L } = page, right = state.firstTry.filter(Boolean).length, total = defs.length;
  prefs.quiz[`${topic.id}:${level}`] = { right, total, at: Date.now() }; savePrefs();
  const scene = L.built.quizScene || L.built.steps[L.built.steps.length - 1];
  L.beginStep(page.shot);
  if (scene) { L.goCam(scene.cam); scene.enter(); }
  const stars = el('div.quiz-stars', { 'aria-hidden': 'true', html: Array.from({ length: total }, (_, i) => `<span class="${i < right ? 'on' : ''}">${icon('star', level === 1 ? 40 : 26)}</span>`).join('') });
  const title = el('h2.step-title', { id: 'quiz-title', tabindex: '-1', text: ui(level === 1 ? 'quiz.done.title1' : 'quiz.done.title') });
  const text = el('p.step-text', { text: level === 1 ? ui('quiz.done.text1') : ui('quiz.done.score', { right, total }) });
  root.append(
    el('div.kicker', { text: ui('quiz.title') }),
    title,
    stars,
    text,
    el('div.quiz-end',
      level < 3 && el('button.action.primary', { type: 'button', onclick: () => page.showLevel(level + 1) }, el('span', { text: ui('quiz.done.nextLevel', { name: ui(`level.${level + 1}.name`) }) }), el('span', { html: icon('arrow', 20) })),
      el('button.action', { type: 'button', onclick: () => openReader(page), html: icon('book', 20) }, el('span', { text: ui(level === 1 ? 'deep.openGuide' : 'deep.openArticle') })),
      el('button.action', { type: 'button', onclick: () => showQuiz(page, root, 0), html: icon('retry', 20) }, el('span', { text: ui('quiz.again') }))),
    el('div.related-mini', el('div.kicker', { text: ui('related.title') }), relatedTopics(page, 'chips')));
  const moved = page.keepFocus(focused, title);
  page.announce(moved ? text.textContent : `${title.textContent}. ${text.textContent}`);
  if (!page.shot && right === total) celebrate(page.stage.container);
}
