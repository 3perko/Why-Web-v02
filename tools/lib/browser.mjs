// A tiny driver for a locally installed Chrome or Edge over the DevTools protocol.
// No dependencies: Node's built-in WebSocket talks to the browser. Used by tools/shots.mjs.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CANDIDATES = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ args = [] } = {}) {
  const exe = CANDIDATES.find((p) => p && existsSync(p));
  if (!exe) throw new Error('No Chrome or Edge found. Set the BROWSER environment variable to the browser executable.');
  const profile = mkdtempSync(join(tmpdir(), 'why-browser-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--force-color-profile=srgb', ...args, 'about:blank'], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 100 && !wsUrl; i++) {
    await sleep(100);
    try { const [port, path] = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').trim().split('\n'); wsUrl = `ws://127.0.0.1:${port}${path}`; } catch { /* not written yet */ }
  }
  if (!wsUrl) { proc.kill(); throw new Error('The browser did not open its debugging port.'); }

  const ws = new WebSocket(wsUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error('Cannot connect to the browser.')); });
  let nextId = 1; const pending = new Map(), listeners = new Set();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { ok, fail } = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) fail(new Error(msg.error.message)); else ok(msg.result);
    } else if (msg.method) for (const fn of listeners) fn(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
    const id = nextId++; pending.set(id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  /** Opens a page. Console errors, uncaught exceptions, failed requests and requests to other hosts are collected in page.problems. */
  async function newPage({ width = 1280, height = 800, scale = 1, mobile = false, reducedMotion = false, allowHosts = ['localhost', '127.0.0.1'] } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cmd = (method, params) => send(method, params, sessionId);
    const page = { problems: [], requests: [], cmd };
    const onEvent = (msg) => {
      if (msg.sessionId !== sessionId) return;
      const p = msg.params;
      if (msg.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning' || p.type === 'assert')) {
        page.problems.push(`console.${p.type}: ${p.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = p.exceptionDetails; page.problems.push(`exception: ${(d.exception && d.exception.description) || d.text}`);
      } else if (msg.method === 'Log.entryAdded' && p.entry.level === 'error') {
        page.problems.push(`log: ${p.entry.text} ${p.entry.url || ''}`);
      } else if (msg.method === 'Network.requestWillBeSent') {
        const u = p.request.url; page.requests.push(u);
        if (/^https?:/.test(u) && !allowHosts.includes(new URL(u).hostname)) page.problems.push(`third-party request: ${u}`);
      } else if (msg.method === 'Network.loadingFailed' && !p.canceled) {
        page.problems.push(`request failed: ${p.errorText} (${p.type})`);
      }
    };
    listeners.add(onEvent);
    await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Log.enable'); await cmd('Network.enable');
    await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    if (mobile) await cmd('Emulation.setTouchEmulationEnabled', { enabled: true });
    if (reducedMotion) await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

    page.goto = async (url) => { page.problems.length = 0; page.requests.length = 0; await cmd('Page.navigate', { url }); };
    page.eval = async (expression) => {
      const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    /** Waits until the expression is truthy; returns false on timeout. */
    page.waitFor = async (expression, timeout = 30000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        try { if (await page.eval(expression)) return true; } catch { /* the page is still loading */ }
        await sleep(120);
      }
      return false;
    };
    page.screenshot = async () => Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    page.resize = (w, h, s = scale, m = mobile) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: s, mobile: m });
    page.key = async (key, code = key, keyCode = 0) => {
      await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
      await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
    };
    page.click = async (x, y) => {
      await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    };
    page.close = async () => { listeners.delete(onEvent); await send('Target.closeTarget', { targetId }); };
    return page;
  }

  async function close() {
    try { await send('Browser.close'); } catch { /* already gone */ }
    await sleep(300); try { proc.kill(); } catch { /* gone */ }
    for (let i = 0; i < 10; i++) { try { rmSync(profile, { recursive: true, force: true }); break; } catch { await sleep(200); } }
  }
  return { newPage, close, sleep };
}
