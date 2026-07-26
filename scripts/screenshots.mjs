"use strict";

// Génère les captures d'écran du README (docs/screenshots) dans un
// Chrome headless avec l'extension chargée et des statistiques de
// démonstration déterministes.

import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  launchWithExtension,
  extensionUrl
} from "./extension-browser.mjs";

const OUTPUT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "docs",
  "screenshots"
);

// Générateur pseudo-aléatoire à graine fixe : les captures restent
// identiques d'une exécution à l'autre.
function mulberry32(seed) {
  let state = seed;

  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dayKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

const PROFILES = [
  { domain: "instagram.com", avgMinutes: 22, visits: 9, hours: [8, 12, 19, 21, 22] },
  { domain: "reddit.com", avgMinutes: 14, visits: 7, hours: [9, 13, 18, 23] },
  { domain: "youtube.com", avgMinutes: 28, visits: 5, hours: [12, 20, 21, 22] },
  { domain: "x.com", avgMinutes: 25, visits: 12, hours: [8, 10, 14, 17, 19] },
  { domain: "lemonde.fr", avgMinutes: 9, visits: 3, hours: [7, 8, 12] }
];

function buildDemoData() {
  const random = mulberry32(20260726);
  const stats = {};
  const now = new Date();

  for (let offset = 29; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setDate(date.getDate() - offset);
    const key = dayKey(date);
    stats[key] = {};

    for (const profile of PROFILES) {
      // Aujourd'hui : journée en cours, environ deux tiers du volume.
      const scale = offset === 0 ? 0.65 : 0.7 + random() * 0.6;
      const seconds = Math.round(profile.avgMinutes * 60 * scale);
      const visits = Math.max(1, Math.round(profile.visits * scale));
      const hours = {};
      let remaining = seconds;

      for (const [index, hour] of profile.hours.entries()) {
        const isLast = index === profile.hours.length - 1;
        const slice = isLast
          ? remaining
          : Math.round(remaining * (0.2 + random() * 0.3));

        hours[String(hour)] = slice;
        remaining -= slice;
      }

      stats[key][profile.domain] = { seconds, visits, hours };
    }
  }

  const today = dayKey(now);
  // Instagram juste sous le rappel des 70 % : anneau bien rempli, état sain.
  stats[today]["instagram.com"].seconds = 13 * 60 + 30;
  stats[today]["instagram.com"].visits = 6;
  stats[today]["reddit.com"].seconds = 6 * 60;
  stats[today]["reddit.com"].visits = 3;

  const addedAt = dayKey(new Date(now.getTime() - 12 * 24 * 60 * 60 * 1000));

  return {
    screenTimeStats: stats,
    watchedSites: {
      "instagram.com": { budgetMinutes: 20, addedAt },
      "reddit.com": { budgetMinutes: 15, addedAt }
    },
    overtimeExtensions: {}
  };
}

async function seedStorage(browser, extensionId, data) {
  const page = await browser.newPage();

  await page.goto(extensionUrl(extensionId, "stats/stats.html"), {
    waitUntil: "domcontentloaded"
  });
  await page.evaluate((seeded) => chrome.storage.local.set(seeded), data);
  await page.close();
}

async function captureBody(page, filePath) {
  const body = await page.$("body");

  await body.screenshot({ path: filePath });
}

async function capturePopup(browser, extensionId) {
  const page = await browser.newPage();

  await page.setViewport({ width: 400, height: 700, deviceScaleFactor: 2 });
  await page.goto(extensionUrl(extensionId, "popup/popup.html"), {
    waitUntil: "networkidle0"
  });
  await new Promise((resolve) => setTimeout(resolve, 400));
  await captureBody(page, path.join(OUTPUT_DIR, "popup.png"));
  await page.close();
}

async function captureStats(browser, extensionId) {
  const page = await browser.newPage();

  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
  await page.goto(extensionUrl(extensionId, "stats/stats.html"), {
    waitUntil: "networkidle0"
  });
  await new Promise((resolve) => setTimeout(resolve, 400));
  await page.screenshot({ path: path.join(OUTPUT_DIR, "stats.png") });
  await page.close();
}

await mkdir(OUTPUT_DIR, { recursive: true });

const { browser, extensionId } = await launchWithExtension();

try {
  await seedStorage(browser, extensionId, buildDemoData());
  await capturePopup(browser, extensionId);
  await captureStats(browser, extensionId);
  console.log(`Captures écrites dans ${OUTPUT_DIR}`);
} finally {
  await browser.close();
}
