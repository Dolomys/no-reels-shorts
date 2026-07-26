# Privacy Policy — Pause Reels & Shorts

_Last updated: 2026-07-26_

Pause Reels & Shorts is a local-only browser extension. It has no server,
no account system, and collects no data.

## What the extension stores

- **Blocking settings** (which platforms are blocked) in
  `chrome.storage.sync`, so your preferences follow your Chrome profile.
- **Screen-time statistics** (seconds and visit counts per site, per day and
  per hour) and **site budgets** in `chrome.storage.local`, on your device
  only. Statistics older than 90 days are deleted automatically.

## What the extension never does

- It never transmits any data off your device. There are no analytics, no
  telemetry, no remote requests of any kind made by the extension code.
- It never reads page content beyond what is needed to hide short-form
  elements and display budget reminders.
- It never sells, shares, or monetizes any information.

## Permissions

- `declarativeNetRequest` — redirect Reels/Shorts routes at the network
  layer.
- `storage` — store settings and local statistics.
- `tabs` — identify the domain of the active tab for time tracking. URLs
  are reduced to their hostname; full URLs are not persisted.
- `idle` — pause time tracking when you are away from the keyboard.
- `alarms` — periodic heartbeat for the tracking loop and data pruning.
- `scripting` — register friction scripts on sites you chose to monitor.
- Host access to instagram.com, youtube.com and facebook.com — hide
  short-form content in feeds. Any other site requires an explicit,
  per-site optional permission that you grant when you decide to monitor
  it, and that you can revoke at any time in `chrome://extensions`.

## Data export and deletion

You can export your statistics as JSON from the stats page at any time.
Removing the extension deletes all locally stored data.

## Contact

Alexandre Florent — alexandreflo13@gmail.com
