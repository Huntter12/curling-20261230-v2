// Golden Hour Granite hand-in program. Copies the playable game and its
// screenshots into the output directory and writes the dossier the judge
// reads, using the kit's own dossier builder unchanged.

import {
  chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The repository may be read-only in the grader, and copies inherit its
// modes; normalise everything we write so a second run can clean up.
function normaliseModes(path: string): void {
  const info = statSync(path);
  if (info.isDirectory()) {
    chmodSync(path, 0o755);
    for (const entry of readdirSync(path)) normaliseModes(join(path, entry));
  } else {
    chmodSync(path, 0o644);
  }
}

// Clean only the contents of the output directory, never the directory
// itself: in the grader it is a mount point owned by root.
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  const target = join(outputDir, entry);
  try { normaliseModes(target); } catch { /* best effort before removal */ }
  rmSync(target, { recursive: true, force: true });
}

for (const part of ['game', 'screenshots']) {
  const from = join(repoRoot, part);
  if (!existsSync(from)) throw new Error(`missing ${part}/ in repository`);
  cpSync(from, join(outputDir, part), { recursive: true });
  normaliseModes(join(outputDir, part));
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
chmodSync(join(outputDir, 'dossier.json'), 0o644);
console.log(`Golden Hour Granite handed in: dossier ${dossier.length} bytes`);
