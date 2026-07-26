"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import {
  launchWithExtension,
  extensionUrl
} from "../scripts/extension-browser.mjs";

// Les redirections declarativeNetRequest s'appliquent avant toute
// requête réseau : même sans connexion, l'URL finale ne doit jamais
// rester sur une route de format court.
const REDIRECT_CASES = [
  {
    from: "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    blockedSegment: "/shorts",
    expectedHost: /(^|\.)youtube\.com$/
  },
  {
    from: "https://www.instagram.com/reels/",
    blockedSegment: "/reel",
    expectedHost: /(^|\.)instagram\.com$/
  },
  {
    from: "https://www.facebook.com/reel/1234567890",
    blockedSegment: "/reel",
    expectedHost: /(^|\.)facebook\.com$/
  }
];

test("extension e2e", { timeout: 120000 }, async (t) => {
  const { browser, extensionId } = await launchWithExtension();

  t.after(async () => {
    await browser.close();
  });

  for (const { from, blockedSegment, expectedHost } of REDIRECT_CASES) {
    await t.test(`redirects ${from}`, async () => {
      const page = await browser.newPage();

      try {
        // La navigation peut échouer côté réseau (consentement, offline) :
        // seule l'URL atteinte nous intéresse.
        await page
          .goto(from, { waitUntil: "domcontentloaded", timeout: 30000 })
          .catch(() => {});

        const finalUrl = new URL(page.url());

        assert.ok(
          !finalUrl.pathname.startsWith(blockedSegment),
          `expected ${finalUrl.href} to leave ${blockedSegment}`
        );
        assert.match(finalUrl.hostname, expectedHost);
      } finally {
        await page.close();
      }
    });
  }

  // Sans ce heartbeat, le service worker MV3 n'est jamais réveillé pendant
  // une longue session : le temps d'écran serait plafonné à quelques minutes.
  await t.test("heartbeat alarm is scheduled", async () => {
    const workerTarget = await browser.waitForTarget(
      (target) =>
        target.type() === "service_worker" &&
        target.url().endsWith("background.js")
    );
    const worker = await workerTarget.worker();
    let alarm = null;

    // La création de l'alarme est asynchrone après l'installation.
    for (let attempt = 0; attempt < 20 && !alarm; attempt += 1) {
      alarm = await worker.evaluate(() =>
        chrome.alarms.get("pause-reels-heartbeat")
      );

      if (!alarm) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    assert.ok(alarm, "heartbeat alarm exists");
    assert.equal(alarm.periodInMinutes, 1);
  });

  await t.test("stats page renders without errors", async () => {
    const page = await browser.newPage();
    const pageErrors = [];

    page.on("pageerror", (error) => pageErrors.push(error));

    try {
      await page.goto(extensionUrl(extensionId, "stats/stats.html"), {
        waitUntil: "networkidle0"
      });

      assert.ok(await page.$("#dailyChart"), "daily chart is present");
      assert.deepEqual(pageErrors, []);
    } finally {
      await page.close();
    }
  });

  await t.test("popup renders without errors", async () => {
    const page = await browser.newPage();
    const pageErrors = [];

    page.on("pageerror", (error) => pageErrors.push(error));

    try {
      await page.goto(extensionUrl(extensionId, "popup/popup.html"), {
        waitUntil: "networkidle0"
      });

      const statusText = await page.$eval("#statusText", (node) =>
        node.textContent.trim()
      );

      assert.ok(statusText.length > 0, "status text is rendered");
      assert.deepEqual(pageErrors, []);
    } finally {
      await page.close();
    }
  });
});
