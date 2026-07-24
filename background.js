"use strict";

importScripts("shared/rules.js");

const { DEFAULT_SETTINGS } = NoReelsRules;

const REDIRECT_RULES = Object.freeze({
  instagram: {
    id: 1,
    priority: 1,
    action: {
      type: "redirect",
      redirect: { url: "https://www.instagram.com/" }
    },
    condition: {
      regexFilter: "^https?://(www\\.)?instagram\\.com/reels?([/?#].*)?$",
      resourceTypes: ["main_frame"]
    }
  },
  youtube: {
    id: 2,
    priority: 1,
    action: {
      type: "redirect",
      redirect: { url: "https://www.youtube.com/" }
    },
    condition: {
      regexFilter: "^https?://(www\\.|m\\.)?youtube\\.com/shorts([/?#].*)?$",
      resourceTypes: ["main_frame"]
    }
  }
});

async function currentSettings() {
  return chrome.storage.sync.get(DEFAULT_SETTINGS);
}

async function applyRedirectRules() {
  const settings = await currentSettings();
  const addRules = [];

  if (settings.instagramEnabled) {
    addRules.push(REDIRECT_RULES.instagram);
  }

  if (settings.youtubeEnabled) {
    addRules.push(REDIRECT_RULES.youtube);
  }

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: Object.values(REDIRECT_RULES).map(({ id }) => id),
    addRules
  });
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === "install") {
    const storedSettings = await chrome.storage.sync.get();
    await chrome.storage.sync.set({
      ...DEFAULT_SETTINGS,
      ...storedSettings
    });
  }

  await applyRedirectRules();
});

chrome.runtime.onStartup.addListener(applyRedirectRules);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (
    areaName === "sync" &&
    (changes.instagramEnabled || changes.youtubeEnabled)
  ) {
    applyRedirectRules();
  }
});
