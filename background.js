"use strict";

importScripts("shared/rules.js");

const { DEFAULT_SETTINGS } = NoReelsRules;
const { PLATFORM_RULES } = NoReelsRules;
const platformSettingKeys = new Set(
  Object.values(PLATFORM_RULES).map(({ enabledKey }) => enabledKey)
);

async function currentSettings() {
  return chrome.storage.sync.get(DEFAULT_SETTINGS);
}

async function applyRedirectRules() {
  const settings = await currentSettings();
  const platformRules = Object.values(PLATFORM_RULES);
  const addRules = platformRules
    .filter((rule) => settings[rule.enabledKey])
    .map((rule) => ({
      id: rule.redirectRuleId,
      priority: 1,
      action: {
        type: "redirect",
        redirect: { url: rule.safeUrl }
      },
      condition: {
        regexFilter: rule.redirectRegex,
        resourceTypes: ["main_frame"]
      }
    }));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: platformRules.map(({ redirectRuleId }) => redirectRuleId),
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
    Object.keys(changes).some((key) => platformSettingKeys.has(key))
  ) {
    applyRedirectRules();
  }
});
