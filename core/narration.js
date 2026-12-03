// Narration: a text spoken aloud. Two sources for the same text, tried in this order:
//   1. a Recording (audio file) whose stored fingerprint matches the exact text shown;
//   2. the Browser voice (Web Speech API).
// The text is always read sentence by sentence and the current sentence is reported for highlighting.
import { content, loadJson } from './content.js';
import { fingerprint } from './fingerprint.js';

const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
const ROOT = new URL('../', import.meta.url);

/** Symbols and units are rewritten into words with the language's pronunciation list (content/<lang>/lang.json). */
export function pronounce(text) {
  let t = String(text).replace(/[­⁠]/g, '');   // soft hyphens and word joiners are for the eye only
  for (const [pattern, to] of content.meta.pronunciation || []) t = t.replace(new RegExp(pattern, 'gu'), to);
  return t.replace(/\s+/g, ' ').trim();
}

// A voice on the device comes first: with it nothing leaves the device. An online voice sends the text to its maker
// to be spoken, so it is used only when the device has no voice of the language, or when the reader picks it in the settings.
function score(v) {
  let s = 0;
  if (v.localService !== false) s += 100;
  if (/natural|neural|premium|enhanced|wavenet/i.test(v.name)) s += 10;
  if (v.default) s += 1;
  return s;
}

export class Narrator {
  constructor() {
    this.supported = !!synth;
    this.state = 'idle';              // idle | speaking | paused
    this.level = 0;                   // loudness 0…1 right now; faces at level 1 open their mouths by it
    this.source = '';                 // 'recording' | 'browser' while speaking
    this.onState = () => {};
    this._gen = 0; this._audio = null; this._needGesture = null; this._pulse = 0;
    this.ready = this._loadVoices();
    this._manifests = new Map();
    if (this.supported) addEventListener('pagehide', () => this.stop());
    const unlock = () => { if (this._needGesture) { const f = this._needGesture; this._needGesture = null; f(); } };
    addEventListener('pointerdown', unlock, true); addEventListener('keydown', unlock, true);
  }

  /* --- browser voices: the list arrives late, so wait for the event and poll as well --- */
  _loadVoices() {
    if (!this.supported) return Promise.resolve();
    return new Promise((done) => {
      let tries = 0;
      const take = () => { this._all = synth.getVoices(); if (this._all.length || tries++ > 25) { done(); return true; } return false; };
      if (take()) return;
      const iv = setInterval(() => { if (take()) clearInterval(iv); }, 120);
      synth.addEventListener('voiceschanged', () => { if (take()) clearInterval(iv); });
    });
  }
  /** Voices of the current language, best first. A text is never read by a voice of another language. */
  voices() {
    const want = (content.meta.voices || [content.lang]).map((w) => w.toLowerCase());
    // the first prefix in the language file is the preferred accent: it wins between voices of about the same quality
    const rank = (v) => want.findIndex((w) => v.lang.toLowerCase().replace('_', '-').startsWith(w));
    const worth = (v) => score(v) + (rank(v) === 0 ? 2 : 0);
    return (this._all || []).filter((v) => v.lang && rank(v) >= 0).sort((a, b) => worth(b) - worth(a));
  }
  pick(settings = {}) {
    const pool = this.voices(), want = (settings.voices || {})[content.lang];
    return pool.find((v) => v.voiceURI === want) || pool[0] || null;
  }

  /* --- recordings --- */
  /** The manifest of a topic's recordings in the current language, or null. audio/index.json says which exist. */
  async manifest(topicId) {
    const key = content.lang + '/' + topicId;
    if (!this._manifests.has(key)) {
      this._manifests.set(key, (async () => {
        const index = await loadJson('audio/index.json', { optional: true });
        if (!index || !(index[content.lang] || []).includes(topicId)) return null;
        return loadJson(`audio/${content.lang}/${topicId}/manifest.json`, { optional: true });
      })());
    }
    return this._manifests.get(key);
  }
  /** A recording for this exact text, or null. A recording made from an older text is stale and is not used. */
  async recording(topicId, slot, text) {
    const m = await this.manifest(topicId), entry = m && m.recordings && m.recordings[slot];
    if (!entry || entry.fingerprint !== fingerprint(text)) return null;
    return { url: new URL(`audio/${content.lang}/${topicId}/${entry.file}`, ROOT).href, sentences: entry.sentences || null, voice: entry.voice };
  }

  /**
   * Speaks items [{ text, el? }] one sentence at a time. opts: settings (voice choice), rate, recording, onItem(i), onEnd(), onNoVoice().
   * With a recording the whole audio plays and items are highlighted by its sentence start times (or in proportion to length).
   */
  speak(items, opts = {}) {
    this.stop();
    if (opts.recording) return this._playRecording(items, opts);
    return this._speakBrowser(items, opts);
  }

  _playRecording(items, { recording, rate = 1, onItem = () => {}, onEnd = () => {} }) {
    const gen = ++this._gen, audio = new Audio(recording.url);
    this._audio = audio; this.source = 'recording';
    audio.playbackRate = Math.min(1.4, Math.max(.7, rate));
    const total = items.reduce((n, it) => n + it.text.length, 0) || 1;
    let starts = recording.sentences, current = -1;
    audio.addEventListener('loadedmetadata', () => {
      if (!starts || starts.length !== items.length) {            // no timing stored: split the duration by text length
        let acc = 0; starts = items.map((it) => { const s = acc / total * audio.duration; acc += it.text.length; return s; });
      }
    });
    audio.addEventListener('timeupdate', () => {
      if (gen !== this._gen || !starts) return;
      let i = 0; while (i + 1 < starts.length && audio.currentTime >= starts[i + 1]) i++;
      if (i !== current) { current = i; onItem(i); }
    });
    audio.addEventListener('ended', () => { if (gen === this._gen) { this._audio = null; this._set('idle'); onItem(-1); onEnd(); } });
    audio.addEventListener('error', () => { if (gen === this._gen) { this._audio = null; this._set('idle'); onItem(-1); } });
    this._set('speaking');
    audio.play().catch(() => {                                      // autoplay refused: start on the first tap or key
      if (gen !== this._gen) return;
      this._set('idle'); this._needGesture = () => this._playRecording(items, { recording, rate, onItem, onEnd });
    });
    this._listen(audio);
  }

  /** Follows the loudness of a recording so that a talking face can move its mouth in time. */
  _listen(audio) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this._ctx || (this._ctx = new AC());
      const src = ctx.createMediaElementSource(audio), an = ctx.createAnalyser();
      an.fftSize = 256; src.connect(an); an.connect(ctx.destination);
      this._analyser = { an, data: new Uint8Array(an.frequencyBinCount), audio };
      if (ctx.state === 'suspended') ctx.resume();
    } catch { this._analyser = null; }
  }

  _speakBrowser(items, { settings, rate = 1, onItem = () => {}, onEnd = () => {}, onNoVoice = () => {} }) {
    if (!this.supported) return onNoVoice();
    const voice = this.pick(settings);
    if (!voice) return onNoVoice();
    const gen = ++this._gen;
    this.source = 'browser';
    let i = 0;
    const next = () => {
      if (gen !== this._gen) return;
      if (i >= items.length) { this._set('idle'); onItem(-1); onEnd(); return; }
      const idx = i++, text = pronounce(items[idx].text);
      if (!text) return next();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = voice.lang; u.rate = rate; u.pitch = 1;
      u.onstart = () => { if (gen === this._gen) { this._set('speaking'); onItem(idx); } };
      u.onboundary = () => { this._pulse = 1; };
      u.onend = () => { if (gen === this._gen) next(); };
      u.onerror = (e) => {
        if (gen !== this._gen) return;
        if (e.error === 'not-allowed') {                           // the browser waits for a first tap or key
          this._set('idle'); onItem(-1);
          this._needGesture = () => this._speakBrowser(items.slice(idx), { settings, rate, onItem: (k) => onItem(k < 0 ? k : k + idx), onEnd, onNoVoice });
        } else if (e.error !== 'interrupted' && e.error !== 'canceled') next();
      };
      this._utterance = u;                                         // keep a reference, or Chrome may drop onend
      synth.speak(u);
    };
    this._set('speaking');
    next();
  }

  /** Call every frame: updates this.level (0…1), the momentary loudness of the voice. */
  tick(time, dt) {
    let target = 0;
    if (this.state === 'speaking') {
      const a = this._analyser;
      if (this._audio && a && a.audio === this._audio) {
        a.an.getByteTimeDomainData(a.data);
        let sum = 0; for (const v of a.data) sum += (v - 128) * (v - 128);
        target = Math.min(1, Math.sqrt(sum / a.data.length) / 28);
      } else {
        // the browser voice gives no loudness: a syllable-like rhythm, kicked by word boundaries
        this._pulse = Math.max(0, this._pulse - dt * 5);
        target = .3 + .5 * Math.abs(Math.sin(time * 9.2) * Math.sin(time * 5.3)) + .2 * this._pulse;
      }
    }
    this.level += (target - this.level) * Math.min(1, dt * 18);
  }

  pause() {
    if (this.state !== 'speaking') return;
    if (this._audio) this._audio.pause(); else synth.pause();
    this._set('paused');
  }
  resume() {
    if (this.state !== 'paused') return;
    if (this._audio) this._audio.play(); else synth.resume();
    this._set('speaking');
  }
  stop() {
    this._gen++; this._needGesture = null;
    if (this._audio) { this._audio.pause(); this._audio = null; }
    if (this.supported) synth.cancel();
    this._set('idle');
  }
  _set(s) { if (s !== this.state) { this.state = s; if (s === 'idle') this.source = ''; this.onState(s); } }
}
