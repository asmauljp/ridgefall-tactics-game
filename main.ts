// RIDGEFALL entry builder. Copies the static game and its screenshots
// into the output directory the host provides, then writes the dossier
// describing the entry. The output path is used exactly as given: on
// the scoring host it is an absolute path outside the (read-only) repo
// snapshot, so it must never be joined onto the repo directory.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });

// Clear only our own subdirectories; never the output root itself.
for (const sub of ['game', 'screenshots']) {
  rmSync(join(outDir, sub), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 1048576,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log('ridgefall: wrote game, screenshots and dossier.json to ' + outDir);
