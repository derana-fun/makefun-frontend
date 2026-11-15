// Hands the frontend in (Node 22, standard library only): copies app/ and screenshots/ next to this file into the
// output directory and writes dossier.json there with the vendored make.fun library, unchanged, so the gate rebuilds
// the same bytes. MAKEFUN_OUTPUT_DIR stands in for /output outside the grader. Both runs write identical bytes:
// nothing here reads the clock, the network or the environment beyond that one variable.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
for (const dir of ['app', 'screenshots']) {
  cpSync(join(root, dir), join(out, dir), { recursive: true });
}

// The scorer's caps: text_max_bytes shapes the text; the others make this run refuse what the gate would refuse.
const caps = { text_max_bytes: 163840, screenshots: { max: 3, max_bytes: 262144 }, app_max_files: 993, app_max_bytes: 16777216 };
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
