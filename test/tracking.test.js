"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  SUGGESTIONS,
  dayKey,
  recentDayKeys,
  normalizeHostname,
  trackedDomainFromUrl,
  recordInterval,
  recordVisit,
  pruneStats,
  computeSuggestions,
  watchedKeyForHostname,
  frictionStage,
  formatDuration
} = require("../shared/tracking.js");

test("normalizes hostnames by stripping common prefixes", () => {
  assert.equal(normalizeHostname("www.Facebook.com"), "facebook.com");
  assert.equal(normalizeHostname("m.youtube.com"), "youtube.com");
  assert.equal(normalizeHostname("web.whatsapp.com"), "whatsapp.com");
  assert.equal(normalizeHostname("news.ycombinator.com"), "news.ycombinator.com");
});

test("extracts trackable domains from URLs only", () => {
  assert.equal(
    trackedDomainFromUrl("https://www.facebook.com/feed"),
    "facebook.com"
  );
  assert.equal(trackedDomainFromUrl("chrome://extensions"), null);
  assert.equal(trackedDomainFromUrl("http://localhost:3000/"), null);
  assert.equal(trackedDomainFromUrl("https://127.0.0.1/"), null);
  assert.equal(trackedDomainFromUrl("not a URL"), null);
});

test("records intervals per day and per hour, across boundaries", () => {
  const stats = {};
  const start = new Date(2026, 6, 24, 23, 59, 0);
  const end = new Date(2026, 6, 25, 0, 1, 0);

  recordInterval(stats, "facebook.com", start.getTime(), end.getTime());

  assert.equal(stats["2026-07-24"]["facebook.com"].seconds, 60);
  assert.equal(stats["2026-07-24"]["facebook.com"].hours["23"], 60);
  assert.equal(stats["2026-07-25"]["facebook.com"].seconds, 60);
  assert.equal(stats["2026-07-25"]["facebook.com"].hours["0"], 60);
});

test("counts visits on the interval's day", () => {
  const stats = {};
  const at = new Date(2026, 6, 25, 9, 30).getTime();

  recordVisit(stats, "facebook.com", at);
  recordVisit(stats, "facebook.com", at + 1000);

  assert.equal(stats["2026-07-25"]["facebook.com"].visits, 2);
});

test("prunes days older than the retention window", () => {
  const reference = new Date(2026, 6, 25);
  const stats = {
    "2026-01-01": { "facebook.com": { seconds: 10, visits: 1, hours: {} } },
    "2026-07-20": { "facebook.com": { seconds: 10, visits: 1, hours: {} } }
  };

  pruneStats(stats, reference);

  assert.equal(stats["2026-01-01"], undefined);
  assert.ok(stats["2026-07-20"]);
});

test("suggests sites opened reflexively even with little time spent", () => {
  const now = new Date(2026, 6, 25, 12, 0);
  const [dayA, dayB] = recentDayKeys(2, now);
  const entry = (visits, seconds = 30) => ({ seconds, visits, hours: {} });
  const stats = {
    [dayA]: { "facebook.com": entry(10), "example.com": entry(1) },
    [dayB]: { "facebook.com": entry(12), "example.com": entry(2) }
  };

  const suggestions = computeSuggestions(stats, { now });

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].domain, "facebook.com");
  assert.equal(suggestions[0].avgVisitsPerDay, 11);
});

test("suggests sites by time spent and skips watched or dismissed ones", () => {
  const now = new Date(2026, 6, 25, 12, 0);
  const [dayA, dayB] = recentDayKeys(2, now);
  const heavy = { seconds: 30 * 60, visits: 2, hours: {} };
  const stats = {
    [dayA]: { "x.com": heavy, "reddit.com": heavy, "netflix.com": heavy },
    [dayB]: { "x.com": heavy, "reddit.com": heavy, "netflix.com": heavy }
  };

  const suggestions = computeSuggestions(stats, {
    watched: { "x.com": { budgetMinutes: 20 } },
    dismissed: { "reddit.com": dayKey(now) },
    now
  });

  assert.deepEqual(
    suggestions.map(({ domain }) => domain),
    ["netflix.com"]
  );
});

test("re-suggests a dismissed site after the cooldown", () => {
  const now = new Date(2026, 6, 25, 12, 0);
  const [dayA, dayB] = recentDayKeys(2, now);
  const heavy = { seconds: 30 * 60, visits: 2, hours: {} };
  const stats = {
    [dayA]: { "reddit.com": heavy },
    [dayB]: { "reddit.com": heavy }
  };
  const longAgo = new Date(now);
  longAgo.setDate(longAgo.getDate() - SUGGESTIONS.dismissCooldownDays);

  const suggestions = computeSuggestions(stats, {
    dismissed: { "reddit.com": dayKey(longAgo) },
    now
  });

  assert.equal(suggestions.length, 1);
});

test("requires at least two days of data before suggesting", () => {
  const now = new Date(2026, 6, 25, 12, 0);
  const today = dayKey(now);
  const stats = {
    [today]: { "reddit.com": { seconds: 3 * 60 * 60, visits: 40, hours: {} } }
  };

  assert.deepEqual(computeSuggestions(stats, { now }), []);
});

test("matches watched keys including subdomains", () => {
  const watched = { "facebook.com": { budgetMinutes: 20 } };

  assert.equal(
    watchedKeyForHostname("www.facebook.com", watched),
    "facebook.com"
  );
  assert.equal(
    watchedKeyForHostname("business.facebook.com", watched),
    "facebook.com"
  );
  assert.equal(watchedKeyForHostname("twitter.com", watched), null);
});

test("walks the friction stages: none, warn, interstitial, blocked", () => {
  const base = { budgetMinutes: 20, extensionsUsed: 0 };

  assert.equal(frictionStage({ ...base, secondsToday: 5 * 60 }), "none");
  assert.equal(frictionStage({ ...base, secondsToday: 14 * 60 }), "warn");
  assert.equal(
    frictionStage({ ...base, secondsToday: 20 * 60 }),
    "interstitial"
  );
  assert.equal(
    frictionStage({ secondsToday: 25 * 60, budgetMinutes: 20, extensionsUsed: 1 }),
    "interstitial"
  );
  assert.equal(
    frictionStage({ secondsToday: 24 * 60, budgetMinutes: 20, extensionsUsed: 1 }),
    "warn"
  );
  assert.equal(
    frictionStage({ secondsToday: 30 * 60, budgetMinutes: 20, extensionsUsed: 2 }),
    "blocked"
  );
});

test("formats durations for humans", () => {
  assert.equal(formatDuration(42), "42 s");
  assert.equal(formatDuration(14 * 60), "14 min");
  assert.equal(formatDuration(60 * 60), "1 h");
  assert.equal(formatDuration(84 * 60), "1 h 24 min");
});
