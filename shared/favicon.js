(function exposeFavicon(globalScope) {
  "use strict";

  // Sert les favicons depuis le cache local de Chrome (permission "favicon") :
  // aucune requête réseau, la liste des sites n'est transmise à aucun tiers.
  // Chrome affiche un globe générique quand l'icône n'est pas en cache.
  function faviconUrl(domain, size) {
    const url = new URL(chrome.runtime.getURL("/_favicon/"));

    url.searchParams.set("pageUrl", `https://${domain}/`);
    url.searchParams.set("size", String(size));

    return url.toString();
  }

  function faviconImage(domain, size = 16) {
    const image = document.createElement("img");

    image.className = "site-favicon";
    // Résolution doublée pour rester net sur écrans Retina.
    image.src = faviconUrl(domain, size * 2);
    image.width = size;
    image.height = size;
    image.alt = "";

    return image;
  }

  globalScope.NoReelsFavicon = Object.freeze({ faviconUrl, faviconImage });
})(typeof globalThis !== "undefined" ? globalThis : this);
