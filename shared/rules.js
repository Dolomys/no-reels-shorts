(function exposeRules(globalScope) {
  "use strict";

  const DEFAULT_SETTINGS = Object.freeze({
    instagramEnabled: true,
    youtubeEnabled: true
  });

  const PLATFORM_RULES = Object.freeze({
    instagram: Object.freeze({
      enabledKey: "instagramEnabled",
      hostnames: Object.freeze(["instagram.com", "www.instagram.com"]),
      blockedPath: /^\/reels?(?:\/|$)/,
      redirectRuleId: 1,
      redirectRegex:
        "^https?://(www\\.)?instagram\\.com/reels?([/?#].*)?$",
      safeUrl: "https://www.instagram.com/"
    }),
    youtube: Object.freeze({
      enabledKey: "youtubeEnabled",
      hostnames: Object.freeze([
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com"
      ]),
      blockedPath: /^\/shorts(?:\/|$)/,
      redirectRuleId: 2,
      redirectRegex:
        "^https?://(www\\.|m\\.)?youtube\\.com/shorts([/?#].*)?$",
      safeUrl: "https://www.youtube.com/"
    })
  });

  function platformForHostname(hostname) {
    const normalizedHostname = hostname.toLowerCase();

    return Object.entries(PLATFORM_RULES).find(([, rule]) =>
      rule.hostnames.includes(normalizedHostname)
    )?.[0] ?? null;
  }

  function blockedDestination(urlLike, settings = DEFAULT_SETTINGS) {
    let url;

    try {
      url = new URL(urlLike);
    } catch {
      return null;
    }

    const platform = platformForHostname(url.hostname);

    if (!platform) {
      return null;
    }

    const rule = PLATFORM_RULES[platform];
    const enabled = settings[rule.enabledKey] ?? true;

    return enabled && rule.blockedPath.test(url.pathname)
      ? rule.safeUrl
      : null;
  }

  const publicApi = Object.freeze({
    DEFAULT_SETTINGS,
    PLATFORM_RULES,
    blockedDestination,
    platformForHostname
  });

  globalScope.NoReelsRules = publicApi;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = publicApi;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
