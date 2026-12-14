// RIDGEFALL entry point. Copies the static game and its screenshots
// into the output directory, then writes the dossier the scorer
// compares against. The output path is used exactly as given: on the
// server it is an absolute path outside the read-only repo snapshot,
// so it must never be joined onto the repo directory.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
// Clear only our own subdirectories; the output root may be shared.
for (const sub of ['game', 'screenshots']) {
  rmSync(join(outDir, sub), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log('ridgefall: dossier written to ' + join(outDir, 'dossier.json') +
  ' (' + dossier.length + ' bytes)');
