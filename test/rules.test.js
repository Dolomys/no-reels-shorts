"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DEFAULT_SETTINGS,
  PLATFORM_RULES,
  blockedDestination,
  platformForHostname
} = require("../shared/rules.js");

test("recognizes supported platform hostnames", () => {
  assert.equal(platformForHostname("www.instagram.com"), "instagram");
  assert.equal(platformForHostname("m.youtube.com"), "youtube");
  assert.equal(platformForHostname("example.com"), null);
});

test("blocks direct Instagram Reel routes by default", () => {
  assert.equal(
    blockedDestination("https://www.instagram.com/reel/ABC123/"),
    "https://www.instagram.com/"
  );
  assert.equal(
    blockedDestination("https://www.instagram.com/reels/"),
    "https://www.instagram.com/"
  );
});

test("blocks direct YouTube Shorts routes by default", () => {
  assert.equal(
    blockedDestination("https://www.youtube.com/shorts/ABC123"),
    "https://www.youtube.com/"
  );
  assert.equal(
    blockedDestination("https://m.youtube.com/shorts/ABC123?feature=share"),
    "https://www.youtube.com/"
  );
});

test("leaves regular pages untouched", () => {
  assert.equal(
    blockedDestination("https://www.youtube.com/watch?v=ABC123"),
    null
  );
  assert.equal(
    blockedDestination("https://www.instagram.com/p/ABC123/"),
    null
  );
  assert.equal(blockedDestination("not a URL"), null);
});

test("respects per-platform settings", () => {
  const settings = {
    ...DEFAULT_SETTINGS,
    instagramEnabled: false,
    youtubeEnabled: true
  };

  assert.equal(
    blockedDestination("https://www.instagram.com/reel/ABC123/", settings),
    null
  );
  assert.equal(
    blockedDestination("https://www.youtube.com/shorts/ABC123", settings),
    "https://www.youtube.com/"
  );
});

test("network redirect patterns match every supported short-form hostname", () => {
  const instagramRedirect = new RegExp(PLATFORM_RULES.instagram.redirectRegex);
  const youtubeRedirect = new RegExp(PLATFORM_RULES.youtube.redirectRegex);

  assert.equal(
    instagramRedirect.test("https://www.instagram.com/reel/ABC123/"),
    true
  );
  assert.equal(
    instagramRedirect.test("https://instagram.com/reels/"),
    true
  );
  assert.equal(
    youtubeRedirect.test("https://m.youtube.com/shorts/ABC123"),
    true
  );
  assert.equal(
    youtubeRedirect.test("https://www.youtube.com/watch?v=ABC123"),
    false
  );
});
