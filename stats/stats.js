"use strict";

const {
  STORAGE_KEYS,
  DEFAULT_BUDGET_MINUTES,
  dayKey,
  recentDayKeys,
  dayEntry,
  formatDuration
} = NoReelsTracking;

const SVG_NS = "http://www.w3.org/2000/svg";
// Palette du design system : primaire, succès, avertissement, urgent.
const SERIES_COLORS = ["#007aff", "#34c759", "#ff9500", "#ff3b30"];
const OTHER_COLOR = "#8e8e93";
const OTHER_LABEL = "Autres";
const BUDGET_CHOICES = [10, 15, 20, 30, 45, 60];
const MAX_TABLE_ROWS = 15;

// Intensité horaire : gradation de la palette, du calme à l'intense.
const HOUR_INTENSITY = [
  { label: "Calme", color: "#007aff" },
  { label: "Modéré", color: "#34c759" },
  { label: "Soutenu", color: "#ff9500" },
  { label: "Intense", color: "#ff3b30" }
];

const tooltip = document.querySelector("#tooltip");
const dailyChart = document.querySelector("#dailyChart");
const dailyLegend = document.querySelector("#dailyLegend");
const hoursChart = document.querySelector("#hoursChart");
const hoursLegend = document.querySelector("#hoursLegend");
const sitesTableBody = document.querySelector("#sitesTableBody");

let rangeDays = 14;
let data = { stats: {}, watched: {}, overtime: {} };
// L'attribution des couleurs par site est figée pour la durée de la page :
// changer de période ne doit jamais repeindre un site déjà affiché.
let seriesDomains = null;

async function loadData() {
  const stored = await chrome.storage.local.get([
    STORAGE_KEYS.stats,
    STORAGE_KEYS.watched,
    STORAGE_KEYS.overtime
  ]);

  data = {
    stats: stored[STORAGE_KEYS.stats] ?? {},
    watched: stored[STORAGE_KEYS.watched] ?? {},
    overtime: stored[STORAGE_KEYS.overtime] ?? {}
  };

  if (!seriesDomains || seriesDomains.length === 0) {
    seriesDomains = topDomains(30, SERIES_COLORS.length);
  }
}

function topDomains(days, count) {
  const totals = new Map();

  for (const day of recentDayKeys(days, new Date())) {
    for (const [domain, entry] of Object.entries(data.stats[day] ?? {})) {
      totals.set(domain, (totals.get(domain) ?? 0) + entry.seconds);
    }
  }

  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([domain]) => domain);
}

function colorForDomain(domain) {
  const index = seriesDomains.indexOf(domain);

  return index === -1 ? OTHER_COLOR : SERIES_COLORS[index];
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);

  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }

  return element;
}

function niceTickStep(maxMinutes) {
  const candidates = [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720];

  return (
    candidates.find((step) => maxMinutes <= step * 4) ??
    Math.ceil(maxMinutes / 4 / 60) * 60
  );
}

function formatMinutesTick(minutes) {
  return minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`;
}

function showTooltip(event, nodes) {
  tooltip.replaceChildren(...nodes);
  tooltip.hidden = false;

  const { innerWidth, innerHeight } = window;
  const rect = tooltip.getBoundingClientRect();
  const x = Math.min(event.clientX + 14, innerWidth - rect.width - 10);
  const y = Math.min(event.clientY + 14, innerHeight - rect.height - 10);

  tooltip.style.left = `${Math.max(10, x)}px`;
  tooltip.style.top = `${Math.max(10, y)}px`;
}

function hideTooltip() {
  tooltip.hidden = true;
}

function tooltipTitle(text) {
  const node = document.createElement("div");
  node.className = "tooltip-title";
  node.textContent = text;

  return node;
}

function tooltipRow(color, label, valueText) {
  const row = document.createElement("div");
  row.className = "tooltip-row";

  const swatch = document.createElement("span");
  swatch.className = "legend-swatch";
  swatch.style.background = color;

  row.append(swatch, `${label} · ${valueText}`);

  return row;
}

function shortDayLabel(day) {
  const [, month, date] = day.split("-");

  return `${Number(date)}/${Number(month)}`;
}

function drawFrame(svg, { left, right, top, bottom, width, height }, maxMinutes) {
  const innerHeight = height - top - bottom;
  const step = niceTickStep(maxMinutes);
  const tickMax = Math.max(step * Math.ceil(maxMinutes / step), step);

  for (let minutes = 0; minutes <= tickMax; minutes += step) {
    const y = top + innerHeight - (minutes / tickMax) * innerHeight;

    svg.append(
      svgElement("line", {
        x1: left,
        x2: width - right,
        y1: y,
        y2: y,
        stroke: minutes === 0 ? "#d1d1d6" : "#ececf0",
        "stroke-width": 1
      })
    );

    if (minutes > 0) {
      const label = svgElement("text", {
        x: left - 7,
        y: y + 4,
        "text-anchor": "end"
      });
      label.textContent = formatMinutesTick(minutes);
      svg.append(label);
    }
  }

  return tickMax;
}

function roundedTopRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height);

  return [
    `M ${x} ${y + height}`,
    `V ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    `H ${x + width - r}`,
    `Q ${x + width} ${y} ${x + width} ${y + r}`,
    `V ${y + height}`,
    "Z"
  ].join(" ");
}

function renderDailyLegend() {
  dailyLegend.replaceChildren();

  const entries = [
    ...seriesDomains.map((domain) => [domain, colorForDomain(domain)]),
    [OTHER_LABEL, OTHER_COLOR]
  ];

  for (const [label, color] of entries) {
    const item = document.createElement("span");
    item.className = "legend-item";

    const swatch = document.createElement("span");
    swatch.className = "legend-swatch";
    swatch.style.background = color;

    item.append(swatch, label);
    dailyLegend.append(item);
  }
}

function renderDailyChart() {
  const frame = { width: 720, height: 250, left: 48, right: 8, top: 12, bottom: 26 };
  const days = recentDayKeys(rangeDays, new Date());
  const perDay = days.map((day) => {
    const entries = Object.entries(data.stats[day] ?? {});
    const bySeries = new Map(seriesDomains.map((domain) => [domain, 0]));
    let other = 0;

    for (const [domain, entry] of entries) {
      if (bySeries.has(domain)) {
        bySeries.set(domain, entry.seconds);
      } else {
        other += entry.seconds;
      }
    }

    return { day, bySeries, other };
  });

  const maxMinutes = Math.max(
    1,
    ...perDay.map(
      ({ bySeries, other }) =>
        ([...bySeries.values()].reduce((sum, s) => sum + s, 0) + other) / 60
    )
  );

  const svg = svgElement("svg", {
    viewBox: `0 0 ${frame.width} ${frame.height}`,
    role: "img",
    "aria-label": "Temps d'écran par jour et par site"
  });
  const tickMax = drawFrame(svg, frame, maxMinutes);
  const innerWidth = frame.width - frame.left - frame.right;
  const innerHeight = frame.height - frame.top - frame.bottom;
  const band = innerWidth / days.length;
  const barWidth = Math.min(24, band * 0.55);
  const baseline = frame.top + innerHeight;
  const labelEvery = Math.ceil(days.length / 10);

  perDay.forEach(({ day, bySeries, other }, index) => {
    const segments = [
      ...seriesDomains.map((domain) => ({
        label: domain,
        color: colorForDomain(domain),
        seconds: bySeries.get(domain)
      })),
      { label: OTHER_LABEL, color: OTHER_COLOR, seconds: other }
    ].filter(({ seconds }) => seconds > 0);
    const x = frame.left + band * index + (band - barWidth) / 2;
    let cursor = baseline;

    segments.forEach((segment, segmentIndex) => {
      const isTop = segmentIndex === segments.length - 1;
      const fullHeight = (segment.seconds / 60 / tickMax) * innerHeight;
      const gap = isTop ? 0 : 2;
      const height = Math.max(fullHeight - gap, 1);
      const y = cursor - fullHeight;

      if (isTop) {
        svg.append(
          svgElement("path", {
            d: roundedTopRect(x, y, barWidth, height, 4),
            fill: segment.color
          })
        );
      } else {
        svg.append(
          svgElement("rect", {
            x,
            y,
            width: barWidth,
            height,
            fill: segment.color
          })
        );
      }

      cursor = y;
    });

    if (index % labelEvery === 0) {
      const label = svgElement("text", {
        x: frame.left + band * index + band / 2,
        y: frame.height - 8,
        "text-anchor": "middle"
      });
      label.textContent = shortDayLabel(day);
      svg.append(label);
    }

    const hoverBand = svgElement("rect", {
      class: "hover-band",
      x: frame.left + band * index,
      y: frame.top,
      width: band,
      height: innerHeight
    });
    const totalSeconds =
      segments.reduce((sum, { seconds }) => sum + seconds, 0);

    hoverBand.addEventListener("mousemove", (event) => {
      showTooltip(event, [
        tooltipTitle(`${shortDayLabel(day)} · ${formatDuration(totalSeconds)}`),
        ...segments
          .slice()
          .reverse()
          .map(({ color, label, seconds }) =>
            tooltipRow(color, label, formatDuration(seconds))
          )
      ]);
    });
    hoverBand.addEventListener("mouseleave", hideTooltip);
    svg.append(hoverBand);
  });

  dailyChart.replaceChildren(svg);
  renderDailyLegend();
}

function intensityForRatio(ratio) {
  return HOUR_INTENSITY[Math.min(3, Math.floor(ratio * 4))];
}

function polarPoint(cx, cy, radius, angle) {
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
}

// Secteur annulaire entre deux rayons et deux angles (radians).
function annularSector(cx, cy, r0, r1, a0, a1) {
  const [x0, y0] = polarPoint(cx, cy, r1, a0);
  const [x1, y1] = polarPoint(cx, cy, r1, a1);
  const [x2, y2] = polarPoint(cx, cy, r0, a1);
  const [x3, y3] = polarPoint(cx, cy, r0, a0);

  return [
    `M ${x0} ${y0}`,
    `A ${r1} ${r1} 0 0 1 ${x1} ${y1}`,
    `L ${x2} ${y2}`,
    `A ${r0} ${r0} 0 0 0 ${x3} ${y3}`,
    "Z"
  ].join(" ");
}

function renderHoursLegend() {
  hoursLegend.replaceChildren();

  for (const { label, color } of HOUR_INTENSITY) {
    const item = document.createElement("span");
    item.className = "legend-item";

    const swatch = document.createElement("span");
    swatch.className = "legend-swatch";
    swatch.style.background = color;

    item.append(swatch, label);
    hoursLegend.append(item);
  }
}

// Cadran radial 24 h : minuit en haut, chaque barre rayonne selon le
// temps cumulé de l'heure, colorée par intensité relative au pic.
function renderHoursChart() {
  const size = 260;
  const center = size / 2;
  const innerRadius = 46;
  const outerRadius = 108;
  const days = recentDayKeys(rangeDays, new Date());
  const perHour = Array.from({ length: 24 }, () => 0);

  for (const day of days) {
    for (const entry of Object.values(data.stats[day] ?? {})) {
      for (const [hour, seconds] of Object.entries(entry.hours)) {
        perHour[Number(hour)] += seconds;
      }
    }
  }

  const maxSeconds = Math.max(1, ...perHour);
  const totalSeconds = perHour.reduce((sum, seconds) => sum + seconds, 0);
  const svg = svgElement("svg", {
    viewBox: `0 0 ${size} ${size}`,
    role: "img",
    "aria-label": "Temps d'écran cumulé par heure de la journée"
  });

  for (const radius of [innerRadius, outerRadius]) {
    svg.append(
      svgElement("circle", {
        cx: center,
        cy: center,
        r: radius,
        fill: "none",
        stroke: "#ececf0",
        "stroke-width": 1
      })
    );
  }

  const step = (2 * Math.PI) / 24;
  const gap = 0.025;

  perHour.forEach((seconds, hour) => {
    const a0 = -Math.PI / 2 + step * hour + gap;
    const a1 = -Math.PI / 2 + step * (hour + 1) - gap;
    const ratio = seconds / maxSeconds;

    if (seconds > 0) {
      const length = Math.max(ratio * (outerRadius - innerRadius), 3);

      svg.append(
        svgElement("path", {
          d: annularSector(
            center,
            center,
            innerRadius,
            innerRadius + length,
            a0,
            a1
          ),
          fill: intensityForRatio(ratio).color
        })
      );
    }

    const hoverBand = svgElement("path", {
      class: "hover-band",
      d: annularSector(center, center, innerRadius, outerRadius, a0, a1)
    });

    hoverBand.addEventListener("mousemove", (event) => {
      showTooltip(event, [
        tooltipTitle(`${hour} h – ${hour + 1} h`),
        tooltipRow(
          intensityForRatio(ratio).color,
          "Temps cumulé",
          formatDuration(seconds)
        )
      ]);
    });
    hoverBand.addEventListener("mouseleave", hideTooltip);
    svg.append(hoverBand);
  });

  for (const hour of [0, 6, 12, 18]) {
    const angle = -Math.PI / 2 + step * hour;
    const [x, y] = polarPoint(center, center, outerRadius + 12, angle);
    const label = svgElement("text", {
      x,
      y,
      "text-anchor": "middle",
      "dominant-baseline": "middle"
    });

    label.textContent = `${hour} h`;
    svg.append(label);
  }

  const centerValue = svgElement("text", {
    class: "center-value",
    x: center,
    y: center - 2,
    "text-anchor": "middle"
  });
  centerValue.textContent = formatDuration(totalSeconds);

  const centerCaption = svgElement("text", {
    class: "center-caption",
    x: center,
    y: center + 16,
    "text-anchor": "middle"
  });
  centerCaption.textContent = `sur ${rangeDays} jours`;

  svg.append(centerValue, centerCaption);
  hoursChart.replaceChildren(svg);
  renderHoursLegend();
}

function frictionOrigins(domain) {
  return [`*://${domain}/*`, `*://*.${domain}/*`];
}

async function updateWatched(mutate) {
  const { [STORAGE_KEYS.watched]: watched = {} } =
    await chrome.storage.local.get(STORAGE_KEYS.watched);

  mutate(watched);
  await chrome.storage.local.set({ [STORAGE_KEYS.watched]: watched });
  await refresh();
}

function renderTable() {
  const days = recentDayKeys(rangeDays, new Date());
  const today = dayKey(new Date());
  const totals = new Map();

  for (const day of days) {
    for (const [domain, entry] of Object.entries(data.stats[day] ?? {})) {
      const total = totals.get(domain) ?? { seconds: 0, visits: 0 };

      total.seconds += entry.seconds;
      total.visits += entry.visits;
      totals.set(domain, total);
    }
  }

  for (const domain of Object.keys(data.watched)) {
    if (!totals.has(domain)) {
      totals.set(domain, { seconds: 0, visits: 0 });
    }
  }

  const rows = [...totals.entries()]
    .sort((a, b) => b[1].seconds - a[1].seconds)
    .filter(
      ([domain], index) => index < MAX_TABLE_ROWS || data.watched[domain]
    );

  sitesTableBody.replaceChildren();

  for (const [domain, total] of rows) {
    const watchedEntry = data.watched[domain];
    const row = document.createElement("tr");

    const siteCell = document.createElement("td");
    const site = document.createElement("span");
    site.className = "site-cell";
    const dot = document.createElement("span");
    dot.className = "site-dot";
    dot.style.background = colorForDomain(domain);
    site.append(dot, domain);
    siteCell.append(site);

    const todayCell = document.createElement("td");
    todayCell.className = "num";
    todayCell.textContent = formatDuration(
      dayEntry(data.stats, today, domain).seconds
    );

    const averageCell = document.createElement("td");
    averageCell.className = "num";
    averageCell.textContent = formatDuration(total.seconds / rangeDays);

    const visitsCell = document.createElement("td");
    visitsCell.className = "num";
    visitsCell.textContent = (total.visits / rangeDays).toFixed(1);

    const budgetCell = document.createElement("td");
    const actionCell = document.createElement("td");
    const select = document.createElement("select");
    select.setAttribute("aria-label", `Budget quotidien pour ${domain}`);

    for (const minutes of BUDGET_CHOICES) {
      const option = document.createElement("option");
      option.value = String(minutes);
      option.textContent = `${minutes} min/j`;
      option.selected =
        minutes === (watchedEntry?.budgetMinutes ?? DEFAULT_BUDGET_MINUTES);
      select.append(option);
    }

    budgetCell.append(select);

    if (watchedEntry) {
      select.addEventListener("change", () => {
        updateWatched((watched) => {
          watched[domain].budgetMinutes = Number(select.value);
        });
      });

      const unwatch = document.createElement("button");
      unwatch.className = "action unwatch";
      unwatch.type = "button";
      unwatch.textContent = "Ne plus surveiller";
      unwatch.addEventListener("click", async () => {
        await updateWatched((watched) => {
          delete watched[domain];
        });
        chrome.permissions.remove({ origins: frictionOrigins(domain) });
      });
      actionCell.append(unwatch);
    } else {
      const watch = document.createElement("button");
      watch.className = "action watch";
      watch.type = "button";
      watch.textContent = "Surveiller";
      watch.addEventListener("click", async () => {
        try {
          const granted = await chrome.permissions.request({
            origins: frictionOrigins(domain)
          });

          if (granted) {
            await updateWatched((watched) => {
              watched[domain] = {
                budgetMinutes: Number(select.value),
                addedAt: dayKey(new Date())
              };
            });
          }
        } catch (error) {
          console.error(`Permission refusée pour ${domain}`, error);
        }
      });
      actionCell.append(watch);
    }

    row.append(
      siteCell,
      todayCell,
      averageCell,
      visitsCell,
      budgetCell,
      actionCell
    );
    sitesTableBody.append(row);
  }
}

function renderTiles() {
  const today = dayKey(new Date());
  const weekDays = recentDayKeys(7, new Date());
  const sumDay = (day) =>
    Object.values(data.stats[day] ?? {}).reduce(
      (sum, entry) => sum + entry.seconds,
      0
    );
  const todaySeconds = sumDay(today);
  const weekSeconds = weekDays.reduce((sum, day) => sum + sumDay(day), 0);
  const watchedDomains = Object.keys(data.watched);
  const watchedVisits = watchedDomains.reduce(
    (sum, domain) => sum + dayEntry(data.stats, today, domain).visits,
    0
  );

  document.querySelector("#tileToday").textContent =
    formatDuration(todaySeconds);
  document.querySelector("#tileTodayNote").textContent =
    "sur tous les sites observés";
  document.querySelector("#tileWeek").textContent =
    formatDuration(weekSeconds);
  document.querySelector("#tileWeekNote").textContent = `soit ${formatDuration(
    weekSeconds / 7
  )} par jour en moyenne`;

  const visitsTile = document.querySelector("#tileVisits");
  const visitsNote = document.querySelector("#tileVisitsNote");

  if (watchedDomains.length === 0) {
    visitsTile.textContent = "—";
    visitsNote.textContent = "aucun site surveillé pour l'instant";
  } else {
    visitsTile.textContent = String(watchedVisits);
    visitsNote.textContent = `sur ${watchedDomains.length} site${
      watchedDomains.length > 1 ? "s" : ""
    } surveillé${watchedDomains.length > 1 ? "s" : ""}`;
  }
}

function exportData() {
  const payload = {
    exportedAt: new Date().toISOString(),
    stats: data.stats,
    watched: data.watched,
    overtime: data.overtime
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `pause-reels-stats-${dayKey(new Date())}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function refresh() {
  await loadData();
  renderTiles();
  renderDailyChart();
  renderHoursChart();
  renderTable();
}

for (const button of document.querySelectorAll(".filters .range")) {
  button.addEventListener("click", () => {
    rangeDays = Number(button.dataset.days);

    for (const other of document.querySelectorAll(".filters .range")) {
      other.classList.toggle("selected", other === button);
      other.setAttribute("aria-pressed", String(other === button));
    }

    renderDailyChart();
    renderHoursChart();
    renderTable();
  });
}

document.querySelector("#exportButton").addEventListener("click", exportData);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes[STORAGE_KEYS.stats]) {
    refresh();
  }
});

refresh();
