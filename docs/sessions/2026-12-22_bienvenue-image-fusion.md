# 2026-12-22 — Page Bienvenue : image et fusion salon / message privé (MDY-215)

## Objectif
Refaire dans le kit les réglages de l'image de bienvenue (écrits avant la refonte sur
`feature/welcome-image-settings`) et réunir `welcome_channel` et `welcome_dm` sur une
seule page, comme le bot.

## Ce qui a été fait
- `WelcomePage` remplace `WelcomeChannelPage` et `WelcomeDmPage` ; `…/welcome_dm` redirige.
- Registre : une entrée peut couvrir plusieurs configs (`modules`, `getPageStatus`,
  `configuredModules`) ; `ModulePage` et `useSanctionLock` suivent.
- Page d'un message, sous-page « Image de bienvenue », un seul brouillon.
- `WelcomeImagePreview` : les 4 styles du bot en SVG.
- Kit : `ImageRow crop` (fenêtre de cadrage : glisser, flèches, zoom), `ColorRow swatches`.
- `lib/card-color.ts` : calculs de couleur sortis de `rewards/card-preview.tsx`.

## Décisions
- Deux configs séparées en base, inchangées : seul l'écran fusionne.
- Un seul message privé, comme le bot ; le backend réduit les anciennes listes.
- Fichier envoyé à l'enregistrement seulement. Pour un message neuf : message sans image,
  envoi, puis image activée. Un refus ne perd donc pas le message.
- La page image d'un message neuf n'a pas de bouton d'enregistrement : « Ajouter » est
  sur la page du message.

## Vérifié
Navigateur avec API simulée (fr/en, clair/sombre, 390 px) : édition, annulation, refus 422
et 503, création avec et sans image, pause, remise à zéro, suppression, redirection.
Aperçu comparé au rendu réel de `tools/welcome_image.py` (4 styles × 3 fonds).

## Reste à faire
- Essai de bout en bout avec le vrai bot. Ordre de déploiement : bot, backend, dashboard.
- L'aperçu recopie le dessin du bot : le mettre à jour si `welcome_image.py` change.
