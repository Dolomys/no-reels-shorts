(function startBlocker() {
  "use strict";

  const {
    DEFAULT_SETTINGS,
    PLATFORM_RULES,
    blockedDestination,
    platformForHostname
  } = NoReelsRules;

  const platform = platformForHostname(window.location.hostname);

  if (!platform) {
    return;
  }

  let settings = null;
  let scanScheduled = false;

  function isEnabled() {
    if (!settings) {
      return false;
    }

    return settings[PLATFORM_RULES[platform].enabledKey] ?? true;
  }

  function updateDocumentState() {
    if (!document.documentElement) {
      return;
    }

    document.documentElement.dataset[currentBehavior.datasetKey] = isEnabled()
      ? "on"
      : "off";
  }

  function redirectBlockedRoute() {
    if (!settings) {
      return false;
    }

    const destination = blockedDestination(window.location.href, settings);

    if (destination) {
      window.location.replace(destination);
      return true;
    }

    return false;
  }

  function markInstagramReels() {
    document.querySelectorAll("article time").forEach((timestamp) => {
      const permalink = timestamp.closest(
        'a[href^="/reel/"], a[href^="/reels/"]'
      );

      permalink
        ?.closest("article")
        ?.setAttribute("data-pause-reels-blocked", "");
    });
  }

  function markYouTubeShorts() {
    document.querySelectorAll('a[href^="/shorts/"]').forEach((link) => {
      const container = link.closest(
        "ytd-video-renderer, ytd-grid-video-renderer, ytd-rich-item-renderer"
      );
      container?.setAttribute("data-pause-reels-blocked", "");
    });
  }

  // Le fil Facebook est découpé en unités data-pagelet="FeedUnit_n" :
  // une unité contenant un lien de Reel est une étagère ou un Reel partagé.
  function markFacebookReels() {
    document
      .querySelectorAll('a[href^="/reel/"], a[href^="/reels/"]')
      .forEach((link) => {
        link
          .closest('[data-pagelet^="FeedUnit"]')
          ?.setAttribute("data-pause-reels-blocked", "");
      });
  }

  const platformBehaviors = Object.freeze({
    instagram: Object.freeze({
      datasetKey: "pauseReelsInstagram",
      markBlockedContent: markInstagramReels
    }),
    youtube: Object.freeze({
      datasetKey: "pauseReelsYoutube",
      markBlockedContent: markYouTubeShorts
    }),
    facebook: Object.freeze({
      datasetKey: "pauseReelsFacebook",
      markBlockedContent: markFacebookReels
    })
  });
  const currentBehavior = platformBehaviors[platform];

  function scanPage() {
    scanScheduled = false;
    updateDocumentState();

    if (!isEnabled() || redirectBlockedRoute()) {
      return;
    }

    currentBehavior.markBlockedContent();
  }

  function scheduleScan() {
    if (!scanScheduled) {
      scanScheduled = true;
      window.requestAnimationFrame(scanPage);
    }
  }

  chrome.storage.sync.get(DEFAULT_SETTINGS).then((storedSettings) => {
    settings = storedSettings;
    scanPage();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") {
      return;
    }

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (changes[key]) {
        settings = { ...settings, [key]: changes[key].newValue };
      }
    }

    scanPage();
  });

  window.addEventListener("popstate", scanPage);

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document, { childList: true, subtree: true });

  updateDocumentState();
  redirectBlockedRoute();
})();
