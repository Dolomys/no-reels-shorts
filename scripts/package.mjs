"use strict";

// Construit l'archive zip prête pour le Chrome Web Store : uniquement
// les fichiers exécutés par l'extension, rien de l'outillage.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(
  readFileSync(path.join(root, "manifest.json"), "utf8")
);
const outputDir = path.join(root, "dist");
const outputFile = path.join(
  outputDir,
  `pause-reels-shorts-v${manifest.version}.zip`
);

const INCLUDED = [
  "manifest.json",
  "background.js",
  "shared",
  "content",
  "popup",
  "stats",
  "assets"
];

mkdirSync(outputDir, { recursive: true });
execFileSync("zip", ["-r", "-X", "-FS", outputFile, ...INCLUDED], {
  cwd: root,
  stdio: "inherit"
});
console.log(`\nArchive prête : ${outputFile}`);
