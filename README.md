# Pause Reels & Shorts

> A Manifest V3 Chrome extension that blocks Instagram/Facebook Reels and
> YouTube Shorts, measures your _actually active_ screen time, and adds
> progressive friction on the sites you open on reflex — with no server, no
> account, and no data collection.

[![CI](https://github.com/dolomys/no-reels-shorts/actions/workflows/ci.yml/badge.svg)](https://github.com/dolomys/no-reels-shorts/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

🇫🇷 [Version française](README.fr.md)

<p align="center">
  <img src="docs/screenshots/popup.png" alt="Extension popup: platform toggles, daily screen-time dial and reflex-site suggestions" width="360">
</p>

## What it does

**Blocks short-form feeds.** `/reel`, `/reels` and `/shorts` routes on
Instagram, Facebook and YouTube redirect to the home feed before a single
network request leaves the browser, and short-form cards, shelves and links
are hidden inside regular feeds. Each platform can be toggled independently.

**Measures real screen time.** Time only counts when the tab is foreground,
the window is focused and you are not idle (unless media is playing). It is
recorded per site and per hour, sliced across hour boundaries so intervals
crossing midnight stay accurate.

**Detects reflex sites and adds friction.** Sites with high multi-day time
or open counts are _suggested_ in the popup. Accepting one requests host
permission **for that site only** and assigns it a daily budget. Friction is
progressive: a discreet reminder at 70 % of budget, an interruption screen
on overrun (two 5-minute extensions max), then a block until the next day.

**Shows you the data.** The toolbar badge displays today's minutes on the
current site. A stats page charts time per day, per site and per hour over
7/14/30 days, with JSON export.

<p align="center">
  <img src="docs/screenshots/stats.png" alt="Stats page: stacked time-per-day chart and hourly activity dial" width="720">
</p>

## Privacy

- Everything is stored locally: stats in `chrome.storage.local` (pruned
  after 90 days), blocking settings in `chrome.storage.sync`. Nothing is
  ever transmitted anywhere.
- The `tabs` permission is used solely to identify the site of the active
  tab for time tracking.
- Host access beyond the three blocked platforms is requested **site by
  site**, at the moment you choose to monitor a site — via
  `optional_host_permissions`, never up front.

See [PRIVACY.md](PRIVACY.md) for the full policy.

## Architecture

Vanilla JavaScript, zero runtime dependencies, no build step.

```
background.js        MV3 service worker: tracking loop, badge, dynamic rules
shared/rules.js      Single source of truth for platform blocking rules
shared/tracking.js   Pure time-tracking domain logic (fully unit-tested)
content/blocker.js   Hides short-form content inside feeds (all platforms)
content/friction.js  Budget reminders, interstitial and daily block
popup/               Toggles, daily dials, reflex-site suggestions
stats/               Charts: per-day, per-site, per-hour + JSON export
```

Design decisions worth noting:

- **`declarativeNetRequest` over content-script redirects** — blocked
  routes redirect at the network layer, before any page code runs, and the
  rules are toggled dynamically when settings change.
- **`chrome.storage.session` for tracking state** — the MV3 service worker
  can be killed at any time; session storage keeps the open interval and
  visit-gap state alive across restarts without touching disk.
- **Serialized tracking updates** — tab, focus, idle and alarm events
  arrive in bursts and share state, so updates go through a promise queue
  instead of racing.
- **Dynamically registered content scripts** — friction scripts are
  registered with `chrome.scripting` only for sites whose host permission
  was actually granted, and unregistered when permission is revoked.
- **Shared rule/domain modules** — the same `shared/*.js` files run in the
  service worker, the content scripts, the extension pages and the Node
  test runner, so blocking and budget logic is tested once and used
  everywhere.

## Install (developer mode)

1. Clone the repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the repository folder.
4. Pin the extension to reach the settings popup.

After editing the code, hit the extension's **Reload** button in
`chrome://extensions`, then reload any open Instagram/YouTube/Facebook tabs.

## Development

```sh
npm install        # dev tooling only (Puppeteer for e2e & screenshots)
npm run check      # unit tests (node:test) + manifest validation
npm run test:e2e   # loads the extension in headless Chrome, verifies redirects
npm run screenshots  # regenerates docs/screenshots from seeded demo data
npm run package    # builds the Chrome Web Store zip into dist/
```

The unit suite covers the domain logic (blocking rules, hour-slicing,
friction stages, reflex-site suggestions); the e2e suite asserts the real
redirect behaviour in a live Chrome with the extension loaded.

## License

[MIT](LICENSE) — © Alexandre Florent
