(function startFriction() {
  "use strict";

  const {
    FRICTION,
    STORAGE_KEYS,
    dayKey,
    dayEntry,
    watchedKeyForHostname,
    frictionStage,
    formatDuration
  } = NoReelsTracking;

  const HOST_ID = "pause-reels-friction-host";

  if (document.getElementById(HOST_ID)) {
    return;
  }

  let watchedDomain = null;
  let budgetMinutes = 0;
  let currentStage = "none";
  let warnDismissed = false;
  let shadowRoot = null;
  let countdownTimer = null;

  const SHADOW_STYLES = `
    :host {
      all: initial;
    }

    * {
      box-sizing: border-box;
      font-family:
        ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont,
        "Segoe UI", ui-sans-serif, sans-serif;
    }

    .banner {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 2147483646;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 11px 12px 11px 16px;
      color: #1d1d1f;
      border: 1px solid rgba(255, 255, 255, 0.65);
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.82);
      backdrop-filter: blur(20px) saturate(1.6);
      box-shadow: 0 12px 34px rgba(0, 0, 0, 0.22);
      font-size: 13px;
      line-height: 1.4;
    }

    .banner::before {
      width: 7px;
      height: 7px;
      content: "";
      border-radius: 50%;
      background: #ff9500;
    }

    .banner strong {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .banner button {
      padding: 5px 11px;
      cursor: pointer;
      color: #007aff;
      border: none;
      border-radius: 999px;
      background: rgba(0, 122, 255, 0.12);
      font-size: 12px;
      font-weight: 650;
    }

    .banner button:hover {
      background: rgba(0, 122, 255, 0.2);
    }

    .overlay {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: grid;
      place-items: center;
      padding: 24px;
      background:
        radial-gradient(at 82% -6%, rgba(52, 199, 89, 0.22), transparent 52%),
        radial-gradient(at -8% 92%, rgba(0, 122, 255, 0.2), transparent 52%),
        radial-gradient(at 106% 78%, rgba(175, 82, 222, 0.18), transparent 48%),
        rgba(15, 18, 22, 0.88);
      backdrop-filter: blur(12px);
    }

    .card {
      width: min(420px, 100%);
      padding: 32px 28px 24px;
      text-align: center;
      color: #f5f5f7;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 22px;
      background: rgba(28, 28, 30, 0.72);
      backdrop-filter: blur(28px) saturate(1.6);
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.45);
    }

    .ring {
      display: block;
      width: 104px;
      height: 104px;
      margin: 0 auto 18px;
      animation: breathe 4s ease-in-out infinite alternate;
    }

    .ring .track {
      fill: none;
      stroke: rgba(255, 255, 255, 0.16);
      stroke-width: 5;
    }

    .ring .fill {
      fill: none;
      stroke: #34c759;
      stroke-width: 5;
      stroke-linecap: round;
    }

    .ring.done .fill {
      stroke: #ff3b30;
    }

    .ring text {
      fill: #f5f5f7;
      font-size: 30px;
      font-weight: 650;
      text-anchor: middle;
    }

    .ring .pause-bars {
      fill: #f5f5f7;
    }

    @keyframes breathe {
      from {
        transform: scale(1);
      }

      to {
        transform: scale(1.055);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .ring {
        animation: none;
      }
    }

    .eyebrow {
      margin: 0 0 6px;
      color: rgba(245, 245, 247, 0.55);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.14em;
    }

    h1 {
      margin: 0 0 10px;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.015em;
    }

    .detail {
      margin: 0 0 22px;
      color: rgba(245, 245, 247, 0.72);
      font-size: 14px;
      line-height: 1.55;
    }

    .actions {
      display: grid;
      gap: 9px;
    }

    button.primary,
    button.secondary {
      width: 100%;
      min-height: 44px;
      padding: 10px 16px;
      cursor: pointer;
      border-radius: 999px;
      font-size: 14px;
      font-weight: 650;
      transition: opacity 160ms ease, background 160ms ease;
    }

    button.primary {
      color: #1d1d1f;
      border: none;
      background: #f5f5f7;
    }

    button.primary:hover {
      background: #ffffff;
    }

    button.secondary {
      color: #f5f5f7;
      border: none;
      background: rgba(255, 255, 255, 0.12);
    }

    button.secondary:hover {
      background: rgba(255, 255, 255, 0.18);
    }

    button:disabled {
      cursor: default;
      opacity: 0.45;
    }

    button:focus-visible {
      outline: 2px solid #007aff;
      outline-offset: 2px;
    }

    .footnote {
      margin: 16px 0 0;
      color: rgba(245, 245, 247, 0.5);
      font-size: 11px;
    }
  `;

  function ensureShadowRoot() {
    if (shadowRoot) {
      return shadowRoot;
    }

    const host = document.createElement("div");
    host.id = HOST_ID;
    shadowRoot = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = SHADOW_STYLES;
    shadowRoot.append(style);
    document.documentElement.append(host);

    return shadowRoot;
  }

  function clearUi() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }

    if (shadowRoot) {
      shadowRoot.querySelectorAll(".banner, .overlay").forEach((node) => {
        node.remove();
      });
    }

    document.documentElement.style.removeProperty("overflow");
  }

  function makeButton(className, label, onClick) {
    const button = document.createElement("button");
    button.className = className;
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);

    return button;
  }

  function renderBanner(secondsToday) {
    const banner = document.createElement("div");
    banner.className = "banner";

    const text = document.createElement("span");
    const strong = document.createElement("strong");
    strong.textContent = formatDuration(secondsToday);
    text.append(strong, ` sur ${budgetMinutes} min aujourd'hui`);

    banner.append(
      text,
      makeButton("", "OK", () => {
        warnDismissed = true;
        banner.remove();
      })
    );
    ensureShadowRoot().append(banner);
  }

  // L'anneau du cadran : le centre affiche soit un compte à rebours
  // (élément text renvoyé via ring.label), soit le glyphe pause.
  function makeRing({ done = false, withLabel = false } = {}) {
    const svgNs = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNs, "svg");

    svg.setAttribute("viewBox", "0 0 104 104");
    svg.setAttribute("class", `ring${done ? " done" : ""}`);
    svg.setAttribute("aria-hidden", "true");

    for (const className of ["track", "fill"]) {
      const circle = document.createElementNS(svgNs, "circle");
      circle.setAttribute("class", className);
      circle.setAttribute("cx", "52");
      circle.setAttribute("cy", "52");
      circle.setAttribute("r", "47");
      svg.append(circle);
    }

    let label = null;

    if (withLabel) {
      label = document.createElementNS(svgNs, "text");
      label.setAttribute("x", "52");
      label.setAttribute("y", "62");
      svg.append(label);
    } else {
      for (const x of [43, 55]) {
        const bar = document.createElementNS(svgNs, "rect");
        bar.setAttribute("class", "pause-bars");
        bar.setAttribute("x", String(x));
        bar.setAttribute("y", "38");
        bar.setAttribute("width", "6");
        bar.setAttribute("height", "28");
        bar.setAttribute("rx", "3");
        svg.append(bar);
      }
    }

    return { svg, label };
  }

  function renderOverlay({ title, detail, actions, footnote, ring }) {
    const overlay = document.createElement("div");
    overlay.className = "overlay";

    const card = document.createElement("div");
    card.className = "card";

    const eyebrow = document.createElement("p");
    eyebrow.className = "eyebrow";
    eyebrow.textContent = "ÉCHO · MODE CALME";

    const heading = document.createElement("h1");
    heading.textContent = title;

    const detailText = document.createElement("p");
    detailText.className = "detail";
    detailText.textContent = detail;

    const actionsBox = document.createElement("div");
    actionsBox.className = "actions";
    actionsBox.append(...actions);

    card.append(eyebrow);

    if (ring) {
      card.append(ring);
    }

    card.append(heading, detailText, actionsBox);

    if (footnote) {
      const note = document.createElement("p");
      note.className = "footnote";
      note.textContent = footnote;
      card.append(note);
    }

    overlay.append(card);
    ensureShadowRoot().append(overlay);
    document.documentElement.style.setProperty("overflow", "hidden");
  }

  async function grantExtension() {
    const today = dayKey(new Date());
    const { [STORAGE_KEYS.overtime]: overtime = {} } =
      await chrome.storage.local.get(STORAGE_KEYS.overtime);

    overtime[today] ??= {};
    overtime[today][watchedDomain] =
      (overtime[today][watchedDomain] ?? 0) + 1;

    await chrome.storage.local.set({ [STORAGE_KEYS.overtime]: overtime });
  }

  function renderInterstitial(secondsToday, extensionsUsed) {
    const remaining = FRICTION.maxExtensions - extensionsUsed;
    const continueButton = makeButton("secondary", "", async () => {
      await grantExtension();
    });
    continueButton.disabled = true;

    const ring = makeRing({ withLabel: true });
    let countdown = FRICTION.interstitialDelaySeconds;
    const updateLabel = () => {
      continueButton.textContent = `Extension ${FRICTION.extensionMinutes} min`;
      ring.label.textContent = countdown > 0 ? `${countdown}s` : "· ·";
    };

    updateLabel();
    countdownTimer = setInterval(() => {
      countdown -= 1;
      updateLabel();

      if (countdown <= 0) {
        continueButton.disabled = false;
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
    }, 1000);

    renderOverlay({
      title: "Budget de temps atteint",
      detail: `Tu as passé ${formatDuration(secondsToday)} sur ${watchedDomain} aujourd'hui, pour un budget de ${budgetMinutes} min. Respire un instant avant de décider.`,
      actions: [
        makeButton("primary", "Stop pour aujourd'hui", () => {
          chrome.runtime.sendMessage({ type: "close-tab" });
        }),
        continueButton
      ],
      footnote:
        remaining > 1
          ? `Encore ${remaining} rallonges possibles aujourd'hui.`
          : "Dernière rallonge possible aujourd'hui.",
      ring: ring.svg
    });
  }

  function renderBlocked(secondsToday) {
    renderOverlay({
      title: "C'est fini pour aujourd'hui",
      detail: `${formatDuration(secondsToday)} passées sur ${watchedDomain}, rallonges comprises. Le site sera de nouveau accessible demain.`,
      actions: [
        makeButton("primary", "Voir mes statistiques", () => {
          chrome.runtime.sendMessage({ type: "open-stats" });
        }),
        makeButton("secondary", "Fermer l'onglet", () => {
          chrome.runtime.sendMessage({ type: "close-tab" });
        })
      ],
      ring: makeRing({ done: true }).svg
    });
  }

  async function refresh() {
    const today = dayKey(new Date());
    const {
      [STORAGE_KEYS.stats]: stats = {},
      [STORAGE_KEYS.watched]: watched = {},
      [STORAGE_KEYS.overtime]: overtime = {}
    } = await chrome.storage.local.get([
      STORAGE_KEYS.stats,
      STORAGE_KEYS.watched,
      STORAGE_KEYS.overtime
    ]);

    watchedDomain = watchedKeyForHostname(window.location.hostname, watched);

    if (!watchedDomain) {
      clearUi();
      return;
    }

    budgetMinutes = watched[watchedDomain].budgetMinutes;
    const secondsToday = dayEntry(stats, today, watchedDomain).seconds;
    const extensionsUsed = overtime[today]?.[watchedDomain] ?? 0;
    const stage = frictionStage({
      secondsToday,
      budgetMinutes,
      extensionsUsed
    });
    // L'écran d'interruption doit être re-rendu quand une rallonge est
    // consommée, même si le palier reste le même.
    const stageKey = `${stage}:${extensionsUsed}`;

    if (stageKey === currentStage) {
      return;
    }

    currentStage = stageKey;
    clearUi();

    if (stage === "warn" && !warnDismissed) {
      renderBanner(secondsToday);
    } else if (stage === "interstitial") {
      renderInterstitial(secondsToday, extensionsUsed);
    } else if (stage === "blocked") {
      renderBlocked(secondsToday);
    }
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (
      areaName === "local" &&
      (changes[STORAGE_KEYS.stats] ||
        changes[STORAGE_KEYS.watched] ||
        changes[STORAGE_KEYS.overtime])
    ) {
      refresh();
    }
  });

  refresh();
})();
