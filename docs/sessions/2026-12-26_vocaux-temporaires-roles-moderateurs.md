# Vocaux temporaires : alignement sur le bot (MDY-195)

## Contexte
La revue du bot a placé les rôles modérateurs sur la vue principale de `/config` et
changé leur effet. La branche avait aussi du retard sur `main`.

## Fait
- Fusion de `main` (conflits dans `eslint.config.js` et `lib/modules.ts`).
- « Rôles gestionnaires » devient « Rôles modérateurs », déplacé de la sous-page
  Fonctionnement vers l'accueil du module, section « Gestion des vocaux ».
- Textes mis à jour (en, fr), « Vers … » remplacé par « Concerne … » dans l'activité.

## Vérifié
`tsc`, `eslint` sur les fichiers du module, build, captures avec de fausses données
(clair, sombre, mobile, jamais configuré) et un enregistrement (corps du `PUT`).
