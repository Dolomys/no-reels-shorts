(function exposeRules(globalScope) {
  "use strict";

  const DEFAULT_SETTINGS = Object.freeze({
    instagramEnabled: true,
    youtubeEnabled: true,
    facebookEnabled: true
  });

  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function createPlatformRule({
    enabledKey,
    hostnames,
    redirectRuleId,
    routePattern,
    safeUrl
  }) {
    const hostnamePattern = hostnames.map(escapeRegex).join("|");

    return Object.freeze({
      enabledKey,
      hostnames: Object.freeze(hostnames),
      blockedPath: new RegExp(`^/${routePattern}(?:/|$)`),
      redirectRuleId,
      redirectRegex:
        `^https?://(${hostnamePattern})/${routePattern}([/?#].*)?$`,
      safeUrl
    });
  }

  const PLATFORM_RULES = Object.freeze({
    instagram: createPlatformRule({
      enabledKey: "instagramEnabled",
      hostnames: ["instagram.com", "www.instagram.com"],
      redirectRuleId: 1,
      routePattern: "reels?",
      safeUrl: "https://www.instagram.com/"
    }),
    youtube: createPlatformRule({
      enabledKey: "youtubeEnabled",
      hostnames: ["youtube.com", "www.youtube.com", "m.youtube.com"],
      redirectRuleId: 2,
      routePattern: "shorts",
      safeUrl: "https://www.youtube.com/"
    }),
    facebook: createPlatformRule({
      enabledKey: "facebookEnabled",
      hostnames: [
        "facebook.com",
        "www.facebook.com",
        "m.facebook.com",
        "web.facebook.com"
      ],
      redirectRuleId: 3,
      routePattern: "reels?",
      safeUrl: "https://www.facebook.com/"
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
