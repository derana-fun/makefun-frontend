// Wanted · screenshot shooter. Starts serve.ts and a headless Chrome, drives each view over the DevTools protocol and
// writes screenshots/ from the live app. It waits for the app's data and for every visible <img> to finish, records
// every console error and every host the page talked to, and exits 1 if there was an error or a host other than
// localhost and make.fun. Usage: node shoot.mjs [--only 2] [--out screenshots]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8123, CDP = 9333;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const flag = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const only = flag('--only'), out = flag('--out', 'screenshots');
const VIEWS = [
  { file: '1-board-and-bounty.jpg', hash: '#/b/makefun-frontend-01', w: 1280, h: 800, refresh: true },
  { file: '2-leaderboard.jpg', hash: '#/b/makefun-frontend-01/leaders', w: 1280, h: 800 },
  { file: '3-profile-phone.jpg', hash: '#/u/superskie', w: 375, h: 812, phone: true },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });

const server = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], { stdio: 'ignore' });
const profile = mkdtempSync(join(tmpdir(), 'wanted-shoot-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const stop = () => { chrome.kill(); server.kill(); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Chrome may still hold the temp profile; the OS clears it */ } };

let page;
for (let i = 0; i < 80 && !page; i++) {
  await sleep(250);
  try { page = (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).find((t) => t.type === 'page'); } catch { /* chrome still starting */ }
}
if (!page) { stop(); throw new Error('Chrome did not start; set CHROME to its binary'); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));

const problems = [], hosts = new Set(), waiting = new Map();
let seq = 0;
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); return; }
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push('console: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  if (m.method === 'Runtime.exceptionThrown') problems.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Network.requestWillBeSent') hosts.add(new URL(m.params.request.url).host);
  if (m.method === 'Network.loadingFailed' && !m.params.canceled) problems.push('request failed: ' + m.params.errorText);
};
const cdp = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq;
  waiting.set(id, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result)));
  ws.send(JSON.stringify({ id, method, params }));
});
const run = async (expression) => (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
const until = async (expression, what) => { for (let i = 0; i < 150; i++) { if (await run(expression)) return; await sleep(200); } throw new Error('timed out waiting for ' + what); };
// Every <img> in the document (the list is virtual, so these are the visible ones) has settled.
const IMAGES_DONE = `[...document.images].every((i) => i.complete)`;

await Promise.all([cdp('Log.enable'), cdp('Runtime.enable'), cdp('Network.enable')]);
for (const v of VIEWS) {
  if (only && !v.file.startsWith(only)) continue;
  await cdp('Emulation.setDeviceMetricsOverride', { width: v.w, height: v.h, deviceScaleFactor: 1, mobile: !!v.phone });
  await cdp('Page.navigate', { url: `http://localhost:${PORT}/${v.hash}` });
  await until('window.__ready === true', v.file + ' data');
  await until(IMAGES_DONE, v.file + ' images');
  if (v.refresh) {
    const before = await run('document.querySelector("#ev").textContent');
    await run('document.querySelector("#refresh").click()');
    await until(`document.querySelector("#ev").textContent !== ${JSON.stringify(before)} && !document.querySelector("#refresh").disabled`, 'the second board read');
    await until(IMAGES_DONE, 'images after refresh');
  }
  await sleep(1200);
  await until(IMAGES_DONE, v.file + ' images, settled');
  const evidence = await run('document.querySelector("#ev").textContent');
  const wide = await run('document.documentElement.scrollWidth > innerWidth');
  if (wide) problems.push(`${v.file}: horizontal overflow at ${v.w}px`);
  const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 68 });
  writeFileSync(join(out, v.file), Buffer.from(data, 'base64'));
  console.log(v.file, Buffer.from(data, 'base64').length, 'B |', evidence);
}
const foreign = [...hosts].filter((h) => h !== `localhost:${PORT}` && h !== 'make.fun');
if (foreign.length) problems.push('other hosts: ' + foreign.join(', '));
console.log('hosts:', [...hosts].join(', '));
ws.close(); stop();
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
