import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

if (outputDir === resolve('/') || outputDir === root) {
  throw new Error(`refusing to use ${outputDir} as the output directory`);
}

function copyEntryDirectory(name: string): void {
  const destination = join(outputDir, name);
  rmSync(destination, { recursive: true, force: true });
  cpSync(join(root, name), destination, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyEntryDirectory('game');
copyEntryDirectory('screenshots');

try {
  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}
