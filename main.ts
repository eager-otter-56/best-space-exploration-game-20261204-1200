// STARLIGHT SURVEY — hand-in program.
//
// Run by the grader (and by hand) as `node main.ts` from anywhere.
// It stages the entry into the output directory and writes the dossier
// the judges read:
//
//   1. game/        copied across, file for file
//   2. screenshots/ copied across, file for file
//   3. dossier.json written from those staged copies by the vendored
//      make.fun library, so the bytes are exactly what the scorer
//      rebuilds from the same tree.
//
// The output directory is $MAKEFUN_OUTPUT_DIR when set, else /output.
// Nothing here depends on the caller's working directory: every path is
// anchored to this file's own location.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier } from './vendor/makefun-game.ts';

// The two halves of the entry, in the order they are staged.
const PARTS = ['game', 'screenshots'] as const;

// Caps handed to the dossier builder. These mirror the bounty's gate:
// the source text is capped, at most four screenshots of at most
// 256 KiB each, and the game tree is bounded in entries, bytes and
// path length. Only the text cap shapes the dossier's bytes; the rest
// make this program refuse exactly what the scorer would refuse.
const DOSSIER_CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
} as const;

function repoRoot(): string {
  // import.meta.url points at this file; its directory is the repo root.
  return dirname(fileURLToPath(import.meta.url));
}

function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  return fromEnv && fromEnv.length > 0 ? fromEnv : '/output';
}

function stagePart(root: string, out: string, part: string): void {
  const from = join(root, part);
  if (!existsSync(from)) {
    throw new Error(`main.ts: the repository has no ${part}/ directory to hand in`);
  }
  // cpSync with recursive copies the whole tree, preserving relative
  // paths; force overwrites a stale staging so a re-run is clean.
  cpSync(from, join(out, part), { recursive: true, force: true });
}

function main(): void {
  const root = repoRoot();
  const out = outputDir();

  mkdirSync(out, { recursive: true });
  for (const part of PARTS) stagePart(root, out, part);

  // The dossier is built from the staged copies, not the repo, so what
  // is written is provably the dossier of what was handed in.
  const dossier = buildDossier(out, DOSSIER_CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);

  console.log(`main.ts: staged game/ and screenshots/ into ${out}`);
  console.log(`main.ts: dossier.json written (${dossier.byteLength} bytes)`);
}

// A refused hand-in (a missing tree, a cap the dossier builder trips)
// should fail loudly with its reason, never half-stage in silence.
try {
  main();
} catch (err) {
  console.error(`main.ts: hand-in failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
