# Publier sur le Chrome Web Store

Checklist pour la première publication, puis pour chaque mise à jour.

## Une seule fois

1. Créer un [compte développeur Chrome Web Store](https://chrome.google.com/webstore/devconsole)
   (5 $ US, paiement unique) avec le compte Google souhaité.
2. Vérifier l'adresse e-mail de contact dans la console développeur.
3. Publier la politique de confidentialité à une URL publique — le plus
   simple : pousser ce dépôt sur GitHub et utiliser l'URL de `PRIVACY.md`.

## À chaque version

1. Incrémenter `version` dans `manifest.json` **et** `package.json`.
2. `npm run check && npm run test:e2e` — tout doit passer.
3. `npm run package` → `dist/pause-reels-shorts-v<version>.zip`.
4. Téléverser le zip dans la console développeur.

## Fiche du store (première soumission)

- **Description courte / longue** : reprendre la section « What it does »
  du README.
- **Captures d'écran** : `docs/screenshots/` (1280×800 exigé par le store —
  `npm run screenshots` produit déjà du 2× ; recadrer si besoin).
- **Icône** : `assets/icon128.png`.
- **Catégorie** : Productivité.
- **Single purpose** (exigé par la review) : « Aider l'utilisateur à réduire
  le temps passé sur les contenus courts et les sites ouverts par réflexe,
  en bloquant Reels/Shorts et en appliquant des budgets de temps locaux. »
- **Justification des permissions** : reprendre la section « Permissions »
  de `PRIVACY.md` (une justification par permission est demandée, y compris
  pour `optional_host_permissions` — préciser qu'elles sont demandées site
  par site à l'initiative de l'utilisateur).
- **Usage des données** : déclarer « ne collecte aucune donnée » — c'est
  vrai et vérifiable, tout est en `chrome.storage`.

## Après soumission

- La review prend généralement de quelques heures à quelques jours ; les
  permissions larges (`optional_host_permissions: *://*/*`) peuvent
  déclencher une review manuelle — la justification ci-dessus y répond.
- Une fois publié, ajouter le lien du store + le compteur d'utilisateurs
  dans le README.
