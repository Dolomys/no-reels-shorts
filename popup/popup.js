"use strict";

const { DEFAULT_SETTINGS } = NoReelsRules;
const inputs = [...document.querySelectorAll('input[type="checkbox"]')];
const status = document.querySelector(".status");
const statusText = document.querySelector("#statusText");
const settingsStorage = globalThis.chrome?.storage?.sync ?? {
  get: async (defaults) => defaults,
  set: async () => {}
};

function renderStatus() {
  const enabledCount = inputs.filter((input) => input.checked).length;

  status.classList.toggle("inactive", enabledCount === 0);
  statusText.textContent =
    enabledCount === 0
      ? "Protection en pause"
      : enabledCount === inputs.length
        ? "Protection active"
        : `Protection active sur ${enabledCount} plateforme`;
}

async function loadSettings() {
  const settings = await settingsStorage.get(DEFAULT_SETTINGS);

  for (const input of inputs) {
    input.checked = settings[input.id];
  }

  renderStatus();
}

for (const input of inputs) {
  input.addEventListener("change", async () => {
    await settingsStorage.set({ [input.id]: input.checked });
    renderStatus();
  });
}

loadSettings();
