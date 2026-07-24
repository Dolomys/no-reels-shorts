# Pause Reels & Shorts

Extension Chrome Manifest V3 qui bloque les Reels Instagram et les Shorts
YouTube, sans serveur, compte ou collecte de données.

## Installation

1. Ouvre `chrome://extensions` dans Chrome.
2. Active le **Mode développeur** en haut à droite.
3. Clique sur **Charger l’extension non empaquetée**.
4. Sélectionne le dossier `no-reels-shorts`.
5. Épingle l’extension depuis le menu des extensions pour accéder aux réglages.

## Fonctionnement

- Les pages `/reel`, `/reels` et `/shorts` sont redirigées vers l’accueil.
- Les liens, cartes et rayons de formats courts sont masqués dans les fils.
- Instagram et YouTube peuvent être activés séparément dans le popup.
- Les réglages utilisent `chrome.storage.sync`.
- Aucune donnée de navigation n’est enregistrée ou transmise.

Après une modification du code, clique sur le bouton **Actualiser** de
l’extension dans `chrome://extensions`, puis recharge les onglets Instagram et
YouTube déjà ouverts.

## Vérification

```sh
npm run check
```
