// Takes the screenshots in shots.json from the running app (Node 22+, standard library only), through headless Chrome's
// DevTools protocol so a phone width is emulated exactly. Start `node serve.ts` first, then:
//   node shoot.ts [--only 2-] [--out screenshots] [--base http://localhost:8080/] [--chrome <path>]
// Each shot waits for window.__shotReady, which the router sets once the route's data is on screen.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

type Shot = { file: string; path: string; via?: string; refreshAfter?: number; viewport: { width: number; height: number; scale?: number; mobile?: boolean } };

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const out = arg('--out', 'screenshots');
const base = arg('--base', 'http://localhost:8080/');
const chrome = arg('--chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const only = arg('--only', '');
const shots: Shot[] = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8')).filter((s: Shot) => s.file.startsWith(only));

const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shoot-'))}`, 'about:blank']);
const wsUrl = await new Promise<string>((resolve, reject) => {
  let log = '';
  browser.stderr.on('data', (d) => {
    log += d;
    const m = log.match(/ws:\/\/\S+/);
    if (m) resolve(m[0]);
  });
  browser.on('exit', () => reject(new Error('Chrome exited:\n' + log)));
});

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const waiting = new Map<number, (v: any) => void>();
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(String(e.data));
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)!(msg.error ? Promise.reject(new Error(msg.error.message)) : msg.result);
    waiting.delete(msg.id);
  }
});
const send = (method: string, params = {}, sessionId?: string): Promise<any> =>
  new Promise((resolve) => {
    const id = ++seq;
    waiting.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

mkdirSync(out, { recursive: true });
for (const shot of shots) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const { width, height, scale = 1, mobile = false } = shot.viewport;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile }, sessionId);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }, sessionId);
  await send('Page.enable', {}, sessionId);
  const ready = async () => {
    for (let i = 0; i < 100; i++) {
      const { result } = await send('Runtime.evaluate', { expression: 'window.__shotReady === true' }, sessionId);
      if (result.value) break;
      await sleep(200);
    }
  };
  // `via` opens a first route, then moves to `path` inside the same page so the in-memory cache is reused.
  await send('Page.navigate', { url: new URL(shot.via ?? shot.path, base).href }, sessionId);
  await ready();
  if (shot.via) {
    await send('Runtime.evaluate', { expression: `location.hash = ${JSON.stringify(shot.path)}` }, sessionId);
    await sleep(100);
    await ready();
  }
  // `refreshAfter` waits that many seconds, then presses "Refresh now" (again every 30 s, up to 8 times, while make.fun
  // reports no change): a later real read, so the cover shows a measured diff when there is one.
  if (shot.refreshAfter && !process.argv.includes('--fast')) {
    await sleep(shot.refreshAfter * 1000);
    for (let tries = 0; tries < 8; tries++) {
      await send('Runtime.evaluate', { expression: `document.querySelector('[data-refresh]').click()` }, sessionId);
      await sleep(3000);
      const { result } = await send('Runtime.evaluate', { expression: `/^Since/.test(document.querySelector('.livenote')?.textContent)` }, sessionId);
      if (result.value) break;
      await sleep(27000);
    }
  }
  await sleep(1200); // let avatars finish decoding
  const format = shot.file.endsWith('.png') ? 'png' : 'jpeg';
  const { data } = await send('Page.captureScreenshot', { format, quality: format === 'jpeg' ? 70 : undefined }, sessionId);
  writeFileSync(join(out, shot.file), Buffer.from(data, 'base64'));
  console.log(`${shot.file}  ${shot.path}  ${width}x${height}@${scale}`);
  await send('Target.closeTarget', { targetId });
}
ws.close();
browser.kill();
