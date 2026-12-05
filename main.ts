// main.ts — the hand-in program for STARLIGHT SURVEY.
// Run with Node 22+ from anywhere: it finds the repository root from its
// own location, stages game/ and screenshots/ into the output directory
// (MAKEFUN_OUTPUT_DIR, else /output), and writes the entry's dossier.json
// there with the vendored buildDossier.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

// The gate's own caps, so the dossier written here is byte for byte the
// one the scorer writes from the same files.
const DOSSIER_CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

const PARTS = ["game", "screenshots"];

function repoRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function outputDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR || "/output";
}

function stagePart(root: string, out: string, part: string): void {
  const from = join(root, part);
  if (!existsSync(from)) throw new Error("missing " + part + "/ in the repository");
  cpSync(from, join(out, part), { recursive: true });
}

function main(): void {
  const root = repoRoot();
  const out = outputDir();
  mkdirSync(out, { recursive: true });
  for (const part of PARTS) stagePart(root, out, part);
  // Build the dossier from the staged tree, so what is handed in is
  // exactly what was measured — never the working copy's word for it.
  const dossier = buildDossier(out, DOSSIER_CAPS);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log("starlight-survey: staged " + PARTS.join(" + ") + " -> " + out + ", dossier.json " + dossier.length + " bytes");
}

try {
  main();
} catch (err) {
  console.error("starlight-survey: hand-in failed: " + (err instanceof Error ? err.message : String(err)));
  process.exit(1);
}
