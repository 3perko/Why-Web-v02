// Browser storage of the portal: one key, one object. Nothing leaves the device.
const KEY = 'why:v2';

const DEFAULTS = {
  level: 1,                 // last level shown
  lang: '',                 // chosen language ('' = follow the browser)
  labels: true,             // Labels in the scene on/off
  deep: false,              // per-step Deep dive open in the panel
  narration: { auto: false, cont: false, rate: 1, voices: {} },
  visited: {},              // topic id -> true
  quiz: {},                 // "<topic>:<level>" -> { right, total, at }
  hinted: false,            // the "you can rotate the scene" hint was shown
};

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private mode or broken value */ }
  return { ...DEFAULTS, ...saved, narration: { ...DEFAULTS.narration, ...(saved.narration || {}) } };
}

export const prefs = load();

export function savePrefs() {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private mode */ }
}
