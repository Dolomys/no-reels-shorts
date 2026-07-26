import { readFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = join(projectRoot, "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

if (manifest.manifest_version !== 3) {
  throw new Error("manifest.json doit utiliser Manifest V3");
}

// Fichiers non référencés par le manifest : page de stats (ouverte via
// runtime.getURL) et script de friction (enregistré dynamiquement).
const dynamicFiles = [
  "shared/tracking.js",
  "content/friction.js",
  "popup/popup.js",
  "stats/stats.html",
  "stats/stats.css",
  "stats/stats.js"
];

const referencedFiles = [
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  ...manifest.content_scripts.flatMap((script) => [
    ...(script.css ?? []),
    ...(script.js ?? [])
  ]),
  ...dynamicFiles
].filter(Boolean);

await Promise.all(
  referencedFiles.map(async (relativePath) => {
    await access(join(projectRoot, relativePath));
  })
);

const sourceFiles = referencedFiles.filter((path) => path.endsWith(".js"));
const remoteCodePattern = /(?:src|href)\s*=\s*["']https?:\/\//i;

for (const relativePath of sourceFiles) {
  const source = await readFile(join(projectRoot, relativePath), "utf8");

  if (remoteCodePattern.test(source)) {
    throw new Error(`Code distant détecté dans ${relativePath}`);
  }
}

console.log(
  `Manifest V3 valide · ${referencedFiles.length} fichiers référencés présents`
);
