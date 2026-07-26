"use strict";

import { fileURLToPath } from "node:url";
import path from "node:path";
import puppeteer from "puppeteer";

const EXTENSION_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

// Lance Chrome (nouveau mode headless, compatible extensions) avec
// l'extension chargée depuis la racine du dépôt, et résout son ID via
// le service worker de fond.
export async function launchWithExtension() {
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      `--disable-extensions-except=${EXTENSION_ROOT}`,
      `--load-extension=${EXTENSION_ROOT}`,
      "--no-first-run",
      "--no-default-browser-check"
    ]
  });

  const workerTarget = await browser.waitForTarget(
    (target) =>
      target.type() === "service_worker" &&
      target.url().endsWith("background.js"),
    { timeout: 15000 }
  );
  const extensionId = new URL(workerTarget.url()).host;

  return { browser, extensionId };
}

export function extensionUrl(extensionId, pagePath) {
  return `chrome-extension://${extensionId}/${pagePath}`;
}
