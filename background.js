"use strict";

importScripts("shared/rules.js", "shared/tracking.js");

const { DEFAULT_SETTINGS, PLATFORM_RULES } = NoReelsRules;
const {
  TRACKING,
  STORAGE_KEYS,
  dayKey,
  trackedDomainFromUrl,
  dayEntry,
  recordInterval,
  recordVisit,
  pruneStats,
  watchedKeyForHostname,
  frictionStage
} = NoReelsTracking;

const platformSettingKeys = new Set(
  Object.values(PLATFORM_RULES).map(({ enabledKey }) => enabledKey)
);
const HEARTBEAT_ALARM = "pause-reels-heartbeat";
const FRICTION_SCRIPT_PREFIX = "pause-friction-";
// L'ordre compte : friction.js dépend de tracking.js.
const FRICTION_SCRIPTS = [
  "shared/tracking.js",
  "content/heartbeat.js",
  "content/friction.js"
];
// Palette du design system : temps actif en bleu primaire, puis les
// paliers avertissement et urgent.
const BADGE_COLORS = Object.freeze({
  none: "#007aff",
  warn: "#ff9500",
  interstitial: "#ff3b30",
  blocked: "#ff3b30"
});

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

function frictionOrigins(domain) {
  return [`*://${domain}/*`, `*://*.${domain}/*`];
}

// Sérialise les mises à jour de suivi : les événements d'onglet, de focus
// et d'alarme arrivent en rafale et partagent le même état de session.
let trackingQueue = Promise.resolve();

function enqueueTrackingUpdate() {
  trackingQueue = trackingQueue
    .then(() => updateTrackingState(Date.now()))
    .catch((error) => console.error("Suivi du temps interrompu", error));

  return trackingQueue;
}

async function resolveActiveDomain() {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });

  if (!tab?.url) {
    return null;
  }

  const window = await chrome.windows.getLastFocused();

  if (!window?.focused) {
    return null;
  }

  const idleState = await chrome.idle.queryState(TRACKING.idleSeconds);

  // Une vidéo en cours compte comme du temps actif même sans clavier/souris.
  if (idleState !== "active" && !tab.audible) {
    return null;
  }

  return trackedDomainFromUrl(tab.url);
}

async function updateTrackingState(now) {
  const resolvedDomain = await resolveActiveDomain();
  const { trackingSession = {} } =
    await chrome.storage.session.get("trackingSession");
  const {
    activeDomain = null,
    activeSince = null,
    lastSeen = {}
  } = trackingSession;
  const {
    [STORAGE_KEYS.stats]: stats = {},
    [STORAGE_KEYS.watched]: watched = {}
  } = await chrome.storage.local.get([
    STORAGE_KEYS.stats,
    STORAGE_KEYS.watched
  ]);
  // Le temps passé sur un sous-domaine d'un site surveillé compte pour
  // son budget : on agrège sous la clé surveillée.
  const nextDomain = resolvedDomain
    ? watchedKeyForHostname(resolvedDomain, watched) ?? resolvedDomain
    : null;
  let statsChanged = false;

  if (activeDomain && activeSince) {
    const duration = Math.min(now - activeSince, TRACKING.maxIntervalMs);

    if (duration >= 1000) {
      recordInterval(stats, activeDomain, activeSince, activeSince + duration);
      statsChanged = true;
    }

    lastSeen[activeDomain] = now;
  }

  if (nextDomain && nextDomain !== activeDomain) {
    if (now - (lastSeen[nextDomain] ?? 0) > TRACKING.visitGapMs) {
      recordVisit(stats, nextDomain, now);
      statsChanged = true;
    }

    lastSeen[nextDomain] = now;
  }

  if (statsChanged) {
    await chrome.storage.local.set({ [STORAGE_KEYS.stats]: stats });
  }

  for (const [domain, seenAt] of Object.entries(lastSeen)) {
    if (now - seenAt > 24 * 60 * 60 * 1000) {
      delete lastSeen[domain];
    }
  }

  await chrome.storage.session.set({
    trackingSession: {
      activeDomain: nextDomain,
      activeSince: nextDomain ? now : null,
      lastSeen
    }
  });

  await updateBadge(nextDomain, stats, now);
}

async function updateBadge(domain, stats, now) {
  const { [STORAGE_KEYS.watched]: watched = {} } =
    await chrome.storage.local.get(STORAGE_KEYS.watched);
  const watchedKey = domain ? watchedKeyForHostname(domain, watched) : null;

  if (!watchedKey) {
    await chrome.action.setBadgeText({ text: "" });
    await chrome.action.setTitle({ title: "Pause Reels & Shorts" });
    return;
  }

  const today = dayKey(new Date(now));
  const secondsToday = dayEntry(stats, today, watchedKey).seconds;
  const { [STORAGE_KEYS.overtime]: overtime = {} } =
    await chrome.storage.local.get(STORAGE_KEYS.overtime);
  const stage = frictionStage({
    secondsToday,
    budgetMinutes: watched[watchedKey].budgetMinutes,
    extensionsUsed: overtime[today]?.[watchedKey] ?? 0
  });
  const minutes = Math.floor(secondsToday / 60);

  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLORS[stage] });
  await chrome.action.setBadgeTextColor({ color: "#ffffff" });
  await chrome.action.setBadgeText({
    text: minutes > 999 ? "999+" : String(minutes)
  });
  await chrome.action.setTitle({
    title: `${minutes} min aujourd'hui sur ${watchedKey} (budget ${watched[watchedKey].budgetMinutes} min)`
  });
}

async function syncFrictionScripts() {
  const { [STORAGE_KEYS.watched]: watched = {} } =
    await chrome.storage.local.get(STORAGE_KEYS.watched);
  const desired = new Map();

  for (const domain of Object.keys(watched)) {
    const granted = await chrome.permissions.contains({
      origins: frictionOrigins(domain)
    });

    if (granted) {
      desired.set(`${FRICTION_SCRIPT_PREFIX}${domain}`, domain);
    }
  }

  const registered = await chrome.scripting.getRegisteredContentScripts();
  // Une inscription dont la liste de scripts a changé (mise à jour de
  // l'extension) doit être refaite : elle persiste d'une session à l'autre.
  const staleIds = registered
    .filter(
      ({ id, js }) =>
        id.startsWith(FRICTION_SCRIPT_PREFIX) &&
        (!desired.has(id) || js.join() !== FRICTION_SCRIPTS.join())
    )
    .map(({ id }) => id);

  if (staleIds.length > 0) {
    await chrome.scripting.unregisterContentScripts({ ids: staleIds });
  }

  const registeredIds = new Set(
    registered.map(({ id }) => id).filter((id) => !staleIds.includes(id))
  );
  const missing = [...desired.entries()]
    .filter(([id]) => !registeredIds.has(id))
    .map(([id, domain]) => ({
      id,
      matches: frictionOrigins(domain),
      js: FRICTION_SCRIPTS,
      runAt: "document_idle"
    }));

  if (missing.length > 0) {
    await chrome.scripting.registerContentScripts(missing);
  }
}

async function pruneStatsIfNeeded(now) {
  const today = dayKey(new Date(now));
  const { lastPruneDay } = await chrome.storage.local.get("lastPruneDay");

  if (lastPruneDay === today) {
    return;
  }

  const { [STORAGE_KEYS.stats]: stats = {} } = await chrome.storage.local.get(
    STORAGE_KEYS.stats
  );

  pruneStats(stats, new Date(now));
  await chrome.storage.local.set({
    [STORAGE_KEYS.stats]: stats,
    lastPruneDay: today
  });
}

// Les alarmes peuvent disparaître (mise à jour de l'extension, redémarrage
// du navigateur sans onStartup, aléas MV3) : sans heartbeat, le temps n'est
// enregistré qu'aux événements d'onglet et chaque intervalle est plafonné à
// maxIntervalMs — une longue session se réduit alors à quelques minutes.
// On revérifie donc à chaque réveil du service worker.
async function ensureHeartbeatAlarm() {
  const existing = await chrome.alarms.get(HEARTBEAT_ALARM);

  if (!existing) {
    await chrome.alarms.create(HEARTBEAT_ALARM, {
      periodInMinutes: TRACKING.heartbeatMinutes
    });
  }
}

async function startTracking() {
  await chrome.alarms.create(HEARTBEAT_ALARM, {
    periodInMinutes: TRACKING.heartbeatMinutes
  });
  await syncFrictionScripts();
  await enqueueTrackingUpdate();
}

ensureHeartbeatAlarm();

chrome.idle.setDetectionInterval(TRACKING.idleSeconds);

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === "install") {
    const storedSettings = await chrome.storage.sync.get();
    await chrome.storage.sync.set({
      ...DEFAULT_SETTINGS,
      ...storedSettings
    });
  }

  await applyRedirectRules();
  await startTracking();
});

chrome.runtime.onStartup.addListener(async () => {
  await applyRedirectRules();
  await startTracking();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (
    areaName === "sync" &&
    Object.keys(changes).some((key) => platformSettingKeys.has(key))
  ) {
    applyRedirectRules();
  }

  if (areaName === "local" && changes[STORAGE_KEYS.watched]) {
    syncFrictionScripts();
    enqueueTrackingUpdate();
  }
});

chrome.tabs.onActivated.addListener(enqueueTrackingUpdate);
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url && tab.active) {
    enqueueTrackingUpdate();
  }
});
chrome.windows.onFocusChanged.addListener(enqueueTrackingUpdate);
chrome.idle.onStateChanged.addListener(enqueueTrackingUpdate);
chrome.permissions.onRemoved.addListener(syncFrictionScripts);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === HEARTBEAT_ALARM) {
    enqueueTrackingUpdate();
    pruneStatsIfNeeded(Date.now());
  }
});

chrome.runtime.onMessage.addListener((message, sender) => {
  // Filet de sécurité : les pages des sites suivis réveillent le service
  // worker même si l'alarme heartbeat s'est perdue en route.
  if (message?.type === "tracking-heartbeat") {
    enqueueTrackingUpdate();
  }

  if (message?.type === "open-stats" && sender.tab?.id != null) {
    chrome.tabs.update(sender.tab.id, {
      url: chrome.runtime.getURL("stats/stats.html")
    });
  }

  if (message?.type === "close-tab" && sender.tab?.id != null) {
    chrome.tabs.remove(sender.tab.id);
  }
});
