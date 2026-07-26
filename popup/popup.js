"use strict";

const { DEFAULT_SETTINGS } = NoReelsRules;
const {
  STORAGE_KEYS,
  DEFAULT_BUDGET_MINUTES,
  dayKey,
  dayEntry,
  computeSuggestions,
  frictionStage,
  formatDuration
} = NoReelsTracking;

const inputs = [...document.querySelectorAll('input[type="checkbox"]')];
const status = document.querySelector(".status");
const statusText = document.querySelector("#statusText");
const screenTimeSection = document.querySelector("#screenTimeSection");
const heroDial = document.querySelector("#heroDial");
const watchedList = document.querySelector("#watchedList");
const suggestionsSection = document.querySelector("#suggestionsSection");
const suggestionsList = document.querySelector("#suggestionsList");
const statsLink = document.querySelector("#statsLink");
const settingsStorage = globalThis.chrome?.storage?.sync ?? {
  get: async (defaults) => defaults,
  set: async () => {}
};
const localStorageArea = globalThis.chrome?.storage?.local ?? {
  get: async () => ({}),
  set: async () => {}
};
const BUDGET_CHOICES = [10, 15, 20, 30, 45, 60];

function renderStatus() {
  const enabledCount = inputs.filter((input) => input.checked).length;

  status.classList.toggle("inactive", enabledCount === 0);
  statusText.textContent =
    enabledCount === 0
      ? "Protection en pause"
      : enabledCount === inputs.length
        ? "Protection active"
        : `Protection active sur ${enabledCount} plateforme${
            enabledCount > 1 ? "s" : ""
          }`;
}

async function loadSettings() {
  const settings = await settingsStorage.get(DEFAULT_SETTINGS);

  for (const input of inputs) {
    input.checked = settings[input.id];
  }

  renderStatus();
}

// Cadran circulaire : l'anneau se remplit avec le temps passé sur le
// budget du jour, le chiffre central affiche les minutes consommées.
function createDial(ratio, minutes, stage) {
  const svgNs = "http://www.w3.org/2000/svg";
  const radius = 15.5;
  const circumference = 2 * Math.PI * radius;
  const svg = document.createElementNS(svgNs, "svg");

  svg.setAttribute("viewBox", "0 0 40 40");
  svg.setAttribute("class", `dial${
    stage === "warn" ? " warn" : stage === "none" ? "" : " over"
  }`);
  svg.setAttribute("aria-hidden", "true");

  const track = document.createElementNS(svgNs, "circle");
  track.setAttribute("class", "track");
  track.setAttribute("cx", "20");
  track.setAttribute("cy", "20");
  track.setAttribute("r", String(radius));

  const fill = document.createElementNS(svgNs, "circle");
  fill.setAttribute("class", "fill");
  fill.setAttribute("cx", "20");
  fill.setAttribute("cy", "20");
  fill.setAttribute("r", String(radius));
  fill.setAttribute(
    "stroke-dasharray",
    `${Math.max(circumference * Math.min(ratio, 1), 0.1)} ${circumference}`
  );

  const label = document.createElementNS(svgNs, "text");
  label.setAttribute("x", "20");
  label.setAttribute("y", "24.5");
  label.textContent = minutes > 99 ? "99+" : String(minutes);

  svg.append(track, fill, label);

  return svg;
}

// Cadran héro : signature circulaire du design system — temps actif
// cumulé du jour face au budget total des sites surveillés.
function renderHeroDial(totalSeconds, totalBudgetMinutes) {
  const svgNs = "http://www.w3.org/2000/svg";
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const ratio =
    totalBudgetMinutes > 0 ? totalSeconds / (totalBudgetMinutes * 60) : 0;
  const stage = ratio >= 1 ? " over" : ratio >= 0.7 ? " warn" : "";

  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("class", `hero-ring${stage}`);
  svg.setAttribute("aria-hidden", "true");

  const track = document.createElementNS(svgNs, "circle");
  track.setAttribute("class", "track");

  const fill = document.createElementNS(svgNs, "circle");
  fill.setAttribute("class", "fill");
  fill.setAttribute(
    "stroke-dasharray",
    `${Math.max(circumference * Math.min(ratio, 1), 0.1)} ${circumference}`
  );

  for (const circle of [track, fill]) {
    circle.setAttribute("cx", "60");
    circle.setAttribute("cy", "60");
    circle.setAttribute("r", String(radius));
  }

  const clock = document.createElementNS(svgNs, "g");
  clock.setAttribute("class", "hero-clock");
  const clockFace = document.createElementNS(svgNs, "circle");
  clockFace.setAttribute("cx", "60");
  clockFace.setAttribute("cy", "36");
  clockFace.setAttribute("r", "5.5");
  const hands = document.createElementNS(svgNs, "path");
  hands.setAttribute("d", "M60 33.5 V36 H62.5");
  clock.append(clockFace, hands);

  const value = document.createElementNS(svgNs, "text");
  value.setAttribute("class", "hero-value");
  value.setAttribute("x", "60");
  value.setAttribute("y", "66");
  value.textContent = formatDuration(totalSeconds);

  const caption = document.createElementNS(svgNs, "text");
  caption.setAttribute("class", "hero-caption");
  caption.setAttribute("x", "60");
  caption.setAttribute("y", "82");
  caption.textContent = "Actif";

  svg.append(track, fill, clock, value, caption);

  const legend = document.createElement("div");
  legend.className = "hero-legend";

  const activeItem = document.createElement("span");
  activeItem.className = `legend-item active${stage}`;
  activeItem.textContent = "Actif";

  const remainingMinutes = Math.max(
    0,
    totalBudgetMinutes - Math.floor(totalSeconds / 60)
  );
  const budgetItem = document.createElement("span");
  budgetItem.className = "legend-item rest";
  budgetItem.textContent = `Budget restant ${remainingMinutes} min`;

  legend.append(activeItem, budgetItem);
  heroDial.replaceChildren(svg, legend);
}

function renderWatchedSites(stats, watched, overtime, today) {
  const domains = Object.keys(watched).sort();

  screenTimeSection.hidden = domains.length === 0;
  watchedList.replaceChildren();

  let totalSeconds = 0;
  let totalBudgetMinutes = 0;

  for (const domain of domains) {
    totalSeconds += dayEntry(stats, today, domain).seconds;
    totalBudgetMinutes += watched[domain].budgetMinutes;
  }

  renderHeroDial(totalSeconds, totalBudgetMinutes);

  for (const domain of domains) {
    const { budgetMinutes } = watched[domain];
    const entry = dayEntry(stats, today, domain);
    const extensionsUsed = overtime[today]?.[domain] ?? 0;
    const stage = frictionStage({
      secondsToday: entry.seconds,
      budgetMinutes,
      extensionsUsed
    });
    const ratio = entry.seconds / (budgetMinutes * 60);

    const item = document.createElement("li");
    item.className = "watched-site";

    const dial = createDial(ratio, Math.floor(entry.seconds / 60), stage);

    const copy = document.createElement("div");
    copy.className = "watched-copy";
    const name = document.createElement("strong");
    name.append(NoReelsFavicon.faviconImage(domain, 14), domain);
    const visits = document.createElement("small");
    visits.textContent =
      entry.visits === 0
        ? "Pas encore ouvert aujourd'hui"
        : `Ouvert ${entry.visits} fois aujourd'hui`;
    copy.append(name, visits);

    const budget = document.createElement("span");
    budget.className = "watched-budget";
    budget.textContent = `/ ${budgetMinutes} min`;

    item.append(dial, copy, budget);
    watchedList.append(item);
  }
}

async function watchDomain(domain, budgetMinutes) {
  let granted = false;

  try {
    granted = await chrome.permissions.request({
      origins: [`*://${domain}/*`, `*://*.${domain}/*`]
    });
  } catch (error) {
    console.error(`Permission refusée pour ${domain}`, error);
  }

  if (!granted) {
    return;
  }

  const { [STORAGE_KEYS.watched]: watched = {} } = await localStorageArea.get(
    STORAGE_KEYS.watched
  );

  watched[domain] = {
    budgetMinutes,
    addedAt: dayKey(new Date())
  };

  await localStorageArea.set({ [STORAGE_KEYS.watched]: watched });
  await loadTracking();
}

async function dismissDomain(domain) {
  const { [STORAGE_KEYS.dismissed]: dismissed = {} } =
    await localStorageArea.get(STORAGE_KEYS.dismissed);

  dismissed[domain] = dayKey(new Date());
  await localStorageArea.set({ [STORAGE_KEYS.dismissed]: dismissed });
  await loadTracking();
}

function renderSuggestions(suggestions) {
  suggestionsSection.hidden = suggestions.length === 0;
  suggestionsList.replaceChildren();

  for (const suggestion of suggestions) {
    const item = document.createElement("li");
    item.className = "suggestion";

    const name = document.createElement("strong");
    name.append(NoReelsFavicon.faviconImage(suggestion.domain, 14), suggestion.domain);

    const detail = document.createElement("small");
    detail.textContent =
      `Ouvert ${suggestion.avgVisitsPerDay} fois et ` +
      `${formatDuration(suggestion.avgSecondsPerDay)} par jour ` +
      `(${suggestion.daysObserved} derniers jours)`;

    const actions = document.createElement("div");
    actions.className = "actions";

    const budgetSelect = document.createElement("select");
    budgetSelect.setAttribute(
      "aria-label",
      `Budget quotidien pour ${suggestion.domain}`
    );

    for (const minutes of BUDGET_CHOICES) {
      const option = document.createElement("option");
      option.value = String(minutes);
      option.textContent = `${minutes} min/j`;
      option.selected = minutes === DEFAULT_BUDGET_MINUTES;
      budgetSelect.append(option);
    }

    const watchButton = document.createElement("button");
    watchButton.className = "watch";
    watchButton.type = "button";
    watchButton.textContent = "Surveiller";
    watchButton.addEventListener("click", () => {
      watchDomain(suggestion.domain, Number(budgetSelect.value));
    });

    const dismissButton = document.createElement("button");
    dismissButton.className = "dismiss";
    dismissButton.type = "button";
    dismissButton.textContent = "Ignorer";
    dismissButton.addEventListener("click", () => {
      dismissDomain(suggestion.domain);
    });

    actions.append(budgetSelect, watchButton, dismissButton);
    item.append(name, detail, actions);
    suggestionsList.append(item);
  }
}

async function loadTracking() {
  const {
    [STORAGE_KEYS.stats]: stats = {},
    [STORAGE_KEYS.watched]: watched = {},
    [STORAGE_KEYS.dismissed]: dismissed = {},
    [STORAGE_KEYS.overtime]: overtime = {}
  } = await localStorageArea.get([
    STORAGE_KEYS.stats,
    STORAGE_KEYS.watched,
    STORAGE_KEYS.dismissed,
    STORAGE_KEYS.overtime
  ]);
  const now = new Date();

  renderWatchedSites(stats, watched, overtime, dayKey(now));
  renderSuggestions(computeSuggestions(stats, { watched, dismissed, now }));
}

for (const input of inputs) {
  input.addEventListener("change", async () => {
    await settingsStorage.set({ [input.id]: input.checked });
    renderStatus();
  });
}

statsLink.addEventListener("click", (event) => {
  event.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL("stats/stats.html") });
});

loadSettings();
loadTracking();
