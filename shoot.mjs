// Takes the three screenshots of the running app (served by `node serve.ts --port 8123`) in headless Chrome over the DevTools protocol.
// Usage: node shoot.mjs [--only 1] [--out dir]. Waits for window.__shotReady; the cover also waits for a second real board read (Refresh now).
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = process.env.BASE || 'http://localhost:8123/';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('--only'), out = arg('--out', 'screenshots'), wait = +arg('--wait', 35);
const shots = [
  { file: '1-board-and-bounty.jpg', path: '#/bounty/makefun-frontend-01', refresh: true, w: 1280, h: 800 },
  { file: '2-leaderboard.jpg', path: '#/bounty/threejs-fps-02/leaderboard', w: 1280, h: 800 },
  { file: '3-profile-phone.jpg', path: '#/u/ryanp1632-netizen', w: 390, h: 844, mobile: true },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = mkdtempSync(join(tmpdir(), 'shoot-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${dir}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let tabs = []; for (let i = 0; i < 80 && !tabs.some((t) => t.type === 'page'); i++) { await sleep(250); try { tabs = await (await fetch('http://127.0.0.1:9333/json')).json(); } catch {} }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') console.log('CONSOLE ERROR', d.params.entry.text, d.params.entry.url || ''); if (d.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', JSON.stringify(d.params.exceptionDetails).slice(0, 300)); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, (d) => (d.error ? rej(new Error(d.error.message)) : res(d.result))); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result.value;
const ready = async () => { for (let i = 0; i < 300; i++) { if (await ev('window.__shotReady === true')) return; await sleep(200); } throw new Error('not ready'); };

await cdp('Log.enable'); await cdp('Runtime.enable');
for (const s of shots) {
  if (only && !s.file.startsWith(only)) continue;
  await cdp('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: !!s.mobile });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await cdp('Page.navigate', { url: BASE });
  await sleep(500);
  await ev(`location.hash = ${JSON.stringify(s.path)}`);
  await cdp('Page.reload');
  await sleep(800); await ready(); await sleep(1500);
  if (s.refresh) { await sleep(wait * 1000); await ev(`document.querySelector('#refresh').click()`); await sleep(6000); }
  if (!s.mobile && s.path.endsWith('leaderboard')) { await ev(`document.querySelector('.vbox').scrollTop = 0`); await sleep(300); }
  const errs = await ev('0');
  const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 72 });
  writeFileSync(join(out, s.file), Buffer.from(data, 'base64'));
  console.log('wrote', s.file, Buffer.from(data, 'base64').length);
}
ws.close(); chrome.kill();
