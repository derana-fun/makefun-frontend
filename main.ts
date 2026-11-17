// A working makefun-frontend-01 entry (Node 22, standard library only): the frontend is this directory's app/
// folder, plain static files a browser opens at app/index.html (ES modules, CSS, no build step), reading make.fun's
// public API at https://make.fun/api. The program hands it in: it copies app/ and screenshots/ from beside this file
// to /output and writes /output/dossier.json, the summary the judge reads (your screenshots, the first load's files
// and bytes, and your source), with the vendored make.fun library. Leave vendor/makefun-frontend.ts as it is: the
// scorer requires dossier.json to be byte for byte what its own copy writes.
//
// A starting point, not a winner: a plain board of open bounties and a page for each. Build your frontend in app/
// (a leaderboard, profiles, speed, ease of use), put 3 PNG or JPEG screenshots of it running on live data in
// screenshots/ (the first by name is the cover; shots.json says which views this starter's were taken of), and run it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { buildDossier } from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Wanted's own gate, run before anything is written: the screenshots must be what the scorer will accept, and the
// first load (index.html plus any file it names by src or href, never an import()) must stay inside its byte budget.
const SHOT_MAX_BYTES = 262144, SHOT_LONG_MAX = 1280, SHOT_SHORT_MIN = 360, FIRST_LOAD_MAX = 350;

/** Width and height of a PNG (IHDR) or JPEG (first SOFn marker). */
function imageSize(buf: Buffer, name: string): [number, number] {
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    for (let i = 2; i + 9 < buf.length; ) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  throw new Error(`${name}: not a PNG or JPEG`);
}

function checkShots(dir: string): string {
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort() : [];
  if (files.length !== 3) throw new Error(`screenshots/ must hold exactly 3 PNG or JPEG files, found ${files.length}`);
  const parts = files.map((f) => {
    const buf = readFileSync(join(dir, f)), [w, h] = imageSize(buf, f);
    if (buf.length > SHOT_MAX_BYTES) throw new Error(`${f}: ${buf.length} B is over ${SHOT_MAX_BYTES}`);
    if (Math.max(w, h) > SHOT_LONG_MAX || Math.min(w, h) < SHOT_SHORT_MIN) throw new Error(`${f}: ${w}x${h} is outside ${SHOT_SHORT_MIN} to ${SHOT_LONG_MAX} px`);
    return `${w}x${h}:${buf.length}`;
  });
  return parts.join(',');
}

function firstLoad(dir: string): number {
  const page = readFileSync(join(dir, 'index.html'), 'utf8');
  const named = [...page.matchAll(/\b(?:src|href)=["']?([^"'\s>]+)/g)].map((m) => m[1]).filter((u) => !/^(?:[a-z]+:|\/\/|#)/i.test(u));
  const bytes = [page, ...named.map((u) => readFileSync(join(dir, u)))].reduce((sum, part) => sum + gzipSync(part, { level: 9 }).length, 0);
  if (bytes > FIRST_LOAD_MAX) throw new Error(`first load is ${bytes} B gzip, over the ${FIRST_LOAD_MAX} B budget`);
  return bytes;
}

const shots = checkShots(join(here, 'screenshots'));
const first = firstLoad(join(here, 'app'));

mkdirSync(out, { recursive: true });
cpSync(join(here, 'app'), join(out, 'app'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 3 screenshots or one over 256 KiB; more than 993 files and directories in app/ or
// 16 MiB of app files: app/ counts beside /output's own 1000-entry cap, its screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: 163840, screenshots: { max: 3, max_bytes: 262144 }, app_max_files: 993, app_max_bytes: 16777216 }),
);

// One deterministic line: no clock, no paths, only the figures the checks above just proved.
console.log(`wanted: first load ${first} B gzip, 3 screenshots ${shots}`);
