(function startHeartbeat() {
  "use strict";

  // Injecté à la fois via le manifeste (plateformes de base) et via
  // l'enregistrement dynamique des sites surveillés : ne tourner qu'une fois.
  if (window.__pauseReelsHeartbeat) {
    return;
  }

  window.__pauseReelsHeartbeat = true;

  const PING_INTERVAL_MS = 30 * 1000;

  // Le service worker MV3 peut être arrêté entre deux alarmes ; un message
  // depuis la page le réveille de façon fiable pour qu'il clôture
  // l'intervalle de temps en cours. Le service worker reste seul juge du
  // temps compté (onglet actif, fenêtre au premier plan, état idle).
  function ping() {
    try {
      chrome.runtime
        .sendMessage({ type: "tracking-heartbeat" })
        .catch(() => {});
    } catch {
      // Extension rechargée : ce contexte est invalidé, plus rien à faire.
    }
  }

  setInterval(() => {
    if (document.visibilityState === "visible") {
      ping();
    }
  }, PING_INTERVAL_MS);

  // Les transitions ferment ou rouvrent un intervalle au bon moment.
  document.addEventListener("visibilitychange", ping);
  window.addEventListener("focus", ping);
  window.addEventListener("pagehide", ping);

  ping();
})();
