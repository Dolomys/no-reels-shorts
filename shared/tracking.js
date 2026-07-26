(function exposeTracking(globalScope) {
  "use strict";

  const TRACKING = Object.freeze({
    // Une "visite" est comptée si le site n'était plus actif depuis ce délai.
    visitGapMs: 60 * 1000,
    // Un intervalle clôturé plus long a forcément raté des événements (veille).
    maxIntervalMs: 3 * 60 * 1000,
    heartbeatMinutes: 1,
    idleSeconds: 60,
    retentionDays: 90
  });

  const SUGGESTIONS = Object.freeze({
    observationDays: 3,
    minDaysWithData: 2,
    minAvgSecondsPerDay: 20 * 60,
    minAvgVisitsPerDay: 8,
    dismissCooldownDays: 14,
    maxSuggestions: 3
  });

  const FRICTION = Object.freeze({
    warnRatio: 0.7,
    extensionMinutes: 5,
    maxExtensions: 2,
    interstitialDelaySeconds: 5
  });

  const STORAGE_KEYS = Object.freeze({
    stats: "screenTimeStats",
    watched: "watchedSites",
    dismissed: "dismissedSuggestions",
    overtime: "overtimeExtensions"
  });

  const DEFAULT_BUDGET_MINUTES = 20;

  function dayKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function recentDayKeys(count, reference) {
    const keys = [];

    for (let offset = count - 1; offset >= 0; offset -= 1) {
      const date = new Date(reference);
      date.setDate(date.getDate() - offset);
      keys.push(dayKey(date));
    }

    return keys;
  }

  function normalizeHostname(hostname) {
    return hostname.toLowerCase().replace(/^(www|m|web)\./, "");
  }

  function trackedDomainFromUrl(urlLike) {
    let url;

    try {
      url = new URL(urlLike);
    } catch {
      return null;
    }

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }

    const hostname = normalizeHostname(url.hostname);

    if (
      !hostname.includes(".") ||
      hostname === "localhost" ||
      /^[\d.]+$/.test(hostname)
    ) {
      return null;
    }

    return hostname;
  }

  function emptyDayEntry() {
    return { seconds: 0, visits: 0, hours: {} };
  }

  function dayEntry(stats, day, domain) {
    return stats?.[day]?.[domain] ?? emptyDayEntry();
  }

  function ensureDayEntry(stats, day, domain) {
    stats[day] ??= {};
    stats[day][domain] ??= emptyDayEntry();

    return stats[day][domain];
  }

  // Découpe l'intervalle par heure locale : les compteurs jour et heure
  // restent justes même quand l'intervalle chevauche minuit.
  function recordInterval(stats, domain, startMs, endMs) {
    let cursor = startMs;

    while (cursor < endMs) {
      const current = new Date(cursor);
      const hourEnd = new Date(current);
      hourEnd.setMinutes(60, 0, 0);
      const sliceEnd = Math.min(endMs, hourEnd.getTime());
      const seconds = (sliceEnd - cursor) / 1000;
      const entry = ensureDayEntry(stats, dayKey(current), domain);
      const hour = String(current.getHours());

      entry.seconds += seconds;
      entry.hours[hour] = (entry.hours[hour] ?? 0) + seconds;
      cursor = sliceEnd;
    }

    return stats;
  }

  function recordVisit(stats, domain, atMs) {
    ensureDayEntry(stats, dayKey(new Date(atMs)), domain).visits += 1;

    return stats;
  }

  function pruneStats(stats, reference) {
    const oldestKept = recentDayKeys(TRACKING.retentionDays, reference)[0];

    for (const day of Object.keys(stats)) {
      if (day < oldestKept) {
        delete stats[day];
      }
    }

    return stats;
  }

  function daysBetween(fromDayKey, toDayKey) {
    const [from, to] = [fromDayKey, toDayKey].map((key) => {
      const [year, month, day] = key.split("-").map(Number);

      return new Date(year, month - 1, day);
    });

    return Math.round((to - from) / (24 * 60 * 60 * 1000));
  }

  function computeSuggestions(stats, { watched = {}, dismissed = {}, now }) {
    const days = recentDayKeys(SUGGESTIONS.observationDays, now);
    const today = dayKey(now);
    const totals = new Map();

    for (const day of days) {
      for (const [domain, entry] of Object.entries(stats?.[day] ?? {})) {
        const total = totals.get(domain) ?? { seconds: 0, visits: 0, days: 0 };

        total.seconds += entry.seconds;
        total.visits += entry.visits;
        total.days += entry.seconds > 0 || entry.visits > 0 ? 1 : 0;
        totals.set(domain, total);
      }
    }

    return [...totals.entries()]
      .filter(([domain, total]) => {
        if (watched[domain] || total.days < SUGGESTIONS.minDaysWithData) {
          return false;
        }

        const dismissedOn = dismissed[domain];

        if (
          dismissedOn &&
          daysBetween(dismissedOn, today) < SUGGESTIONS.dismissCooldownDays
        ) {
          return false;
        }

        return (
          total.seconds / total.days >= SUGGESTIONS.minAvgSecondsPerDay ||
          total.visits / total.days >= SUGGESTIONS.minAvgVisitsPerDay
        );
      })
      .map(([domain, total]) => ({
        domain,
        daysObserved: total.days,
        avgSecondsPerDay: Math.round(total.seconds / total.days),
        avgVisitsPerDay: Math.round(total.visits / total.days)
      }))
      .sort(
        (a, b) =>
          b.avgSecondsPerDay +
          b.avgVisitsPerDay * 60 -
          (a.avgSecondsPerDay + a.avgVisitsPerDay * 60)
      )
      .slice(0, SUGGESTIONS.maxSuggestions);
  }

  function watchedKeyForHostname(hostname, watched) {
    const normalized = normalizeHostname(hostname);

    return (
      Object.keys(watched ?? {}).find(
        (domain) =>
          normalized === domain || normalized.endsWith(`.${domain}`)
      ) ?? null
    );
  }

  function frictionStage({ secondsToday, budgetMinutes, extensionsUsed }) {
    const budgetSeconds = budgetMinutes * 60;
    const allowedSeconds =
      budgetSeconds + extensionsUsed * FRICTION.extensionMinutes * 60;

    if (secondsToday >= allowedSeconds) {
      return extensionsUsed >= FRICTION.maxExtensions
        ? "blocked"
        : "interstitial";
    }

    return secondsToday >= FRICTION.warnRatio * budgetSeconds
      ? "warn"
      : "none";
  }

  function formatDuration(totalSeconds) {
    const seconds = Math.round(totalSeconds);

    if (seconds < 60) {
      return `${seconds} s`;
    }

    const minutes = Math.round(seconds / 60);

    if (minutes < 60) {
      return `${minutes} min`;
    }

    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;

    return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
  }

  const publicApi = Object.freeze({
    TRACKING,
    SUGGESTIONS,
    FRICTION,
    STORAGE_KEYS,
    DEFAULT_BUDGET_MINUTES,
    dayKey,
    recentDayKeys,
    normalizeHostname,
    trackedDomainFromUrl,
    dayEntry,
    recordInterval,
    recordVisit,
    pruneStats,
    computeSuggestions,
    watchedKeyForHostname,
    frictionStage,
    formatDuration
  });

  globalScope.NoReelsTracking = publicApi;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = publicApi;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
