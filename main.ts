// RIDGEFALL hand-in program: copies the static game and its screenshots
// into the output directory and writes the dossier the judge reads.
// MAKEFUN_OUTPUT_DIR stands in for /output outside the grader; the path
// is used exactly as given, never joined onto the repository, because
// the grader mounts it read-write while the repo snapshot is read-only.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });

// Clear only our own two subdirectories so a re-run never leaves stale
// files behind, and never touch anything else the grader placed there.
for (const sub of ['game', 'screenshots']) {
  rmSync(join(outDir, sub), { recursive: true, force: true });
  cpSync(join(repoDir, sub), join(outDir, sub), { recursive: true });
}

const caps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(outDir, caps);
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log('ridgefall: game + screenshots copied, dossier.json written (' +
  Buffer.byteLength(dossier) + ' bytes)');
