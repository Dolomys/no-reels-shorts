# Pause Reels & Shorts

> Extension Chrome Manifest V3 qui bloque les Reels Instagram/Facebook et
> les Shorts YouTube, mesure le temps d'écran *réellement actif* et ajoute
> une friction progressive sur les sites ouverts par réflexe — sans serveur,
> sans compte, sans collecte de données.

🇬🇧 [English version](README.md)

<p align="center">
  <img src="docs/screenshots/popup.png" alt="Popup de l'extension : interrupteurs par plateforme, cadran du temps d'écran et suggestions de sites réflexes" width="360">
</p>

## Fonctionnement

**Blocage des formats courts.** Les routes `/reel`, `/reels` et `/shorts`
sur Instagram, Facebook et YouTube sont redirigées vers l'accueil avant
toute requête réseau, et les cartes, rayons et liens de formats courts sont
masqués dans les fils. Chaque plateforme s'active séparément.

**Temps d'écran réel.** Le temps ne compte que si l'onglet est au premier
plan, la fenêtre a le focus et l'utilisateur n'est pas inactif (sauf vidéo
en cours). Il est mesuré par site et par heure, découpé aux frontières
horaires pour rester juste même en chevauchant minuit.

**Sites réflexes et friction.** Les sites au temps ou aux ouvertures élevés
sur plusieurs jours sont *suggérés* dans le popup ; en accepter un demande
la permission **pour ce site uniquement** et lui fixe un budget quotidien.
La friction est progressive : rappel discret à 70 % du budget, écran
d'interruption au dépassement (2 rallonges de 5 min maximum), puis blocage
jusqu'au lendemain.

**Visualisation.** Le badge de l'icône affiche les minutes du jour sur le
site courant. La page Statistiques montre le temps par jour, par site et
par heure sur 7/14/30 jours, avec export JSON.

<p align="center">
  <img src="docs/screenshots/stats.png" alt="Page statistiques : temps par jour empilé par site et cadran d'activité horaire" width="720">
</p>

## Vie privée

- Tout est stocké localement : statistiques dans `chrome.storage.local`
  (purge après 90 jours), réglages dans `chrome.storage.sync`. Rien n'est
  transmis nulle part.
- La permission `tabs` sert uniquement à identifier le site de l'onglet
  actif.
- L'accès aux sites au-delà des trois plateformes bloquées est demandé
  **site par site**, au moment où tu choisis de surveiller un site.

Politique complète : [PRIVACY.md](PRIVACY.md).

## Installation (mode développeur)

1. Clone le dépôt.
2. Ouvre `chrome://extensions` et active le **Mode développeur**.
3. Clique sur **Charger l'extension non empaquetée** et sélectionne le
   dossier du dépôt.
4. Épingle l'extension pour accéder aux réglages.

Après une modification du code, clique sur **Actualiser** dans
`chrome://extensions`, puis recharge les onglets Instagram/YouTube/Facebook
ouverts.

## Développement

```sh
npm install          # outillage de dev uniquement (Puppeteer)
npm run check        # tests unitaires (node:test) + validation du manifest
npm run test:e2e     # charge l'extension dans Chrome headless, vérifie les redirections
npm run screenshots  # régénère docs/screenshots avec des données de démo
npm run package      # construit le zip Chrome Web Store dans dist/
```

L'architecture et les choix techniques sont détaillés dans le
[README anglais](README.md#architecture).

## Licence

[MIT](LICENSE) — © Alexandre Florent
