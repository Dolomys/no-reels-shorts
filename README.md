# Pause Reels & Shorts

Extension Chrome Manifest V3 qui bloque les Reels Instagram et les Shorts
YouTube, mesure le temps d'écran et aide à réduire les sites « réflexes » —
sans serveur, compte ou collecte de données.

## Installation

1. Ouvre `chrome://extensions` dans Chrome.
2. Active le **Mode développeur** en haut à droite.
3. Clique sur **Charger l’extension non empaquetée**.
4. Sélectionne le dossier `no-reels-shorts`.
5. Épingle l’extension depuis le menu des extensions pour accéder aux réglages.

## Fonctionnement

### Blocage des formats courts

- Les pages `/reel`, `/reels` et `/shorts` sont redirigées vers l’accueil.
- Les liens, cartes et rayons de formats courts sont masqués dans les fils.
- Instagram et YouTube peuvent être activés séparément dans le popup.

### Temps d’écran

- Le temps **réellement actif** (onglet au premier plan, fenêtre focus,
  utilisateur non inactif — sauf vidéo en cours) est mesuré par site et par
  heure, ainsi que le nombre d’ouvertures.
- Les sites ouverts par réflexe (temps ou ouvertures élevés sur plusieurs
  jours) sont **suggérés** dans le popup ; en accepter un demande la
  permission pour ce site uniquement et lui fixe un budget quotidien.
- Sur un site sous budget, la friction est progressive : rappel discret à
  70 % du budget, écran d’interruption au dépassement (2 rallonges de 5 min
  maximum), puis blocage jusqu’au lendemain.
- Le badge de l’icône affiche les minutes du jour sur le site courant.
- La page **Statistiques** (lien dans le popup) montre le temps par jour,
  par site et par heure sur 7/14/30 jours, et permet d’exporter les données
  en JSON.

### Vie privée

- Tout est stocké localement (`chrome.storage.local`, purge après 90 jours) ;
  les réglages de blocage utilisent `chrome.storage.sync`.
- La permission `tabs` sert uniquement à identifier le site de l’onglet
  actif ; aucune donnée n’est transmise nulle part.
- Les permissions d’accès aux sites sont demandées site par site, au moment
  où tu choisis de les surveiller.

Après une modification du code, clique sur le bouton **Actualiser** de
l’extension dans `chrome://extensions`, puis recharge les onglets Instagram et
YouTube déjà ouverts.

## Vérification

```sh
npm run check
```
