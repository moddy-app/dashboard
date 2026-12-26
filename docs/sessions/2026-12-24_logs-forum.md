# 2026-12-24 — Logs : choisir un forum (MDY-209)

## Objectif
Pouvoir envoyer les logs dans un salon forum, où Moddy crée un post par catégorie.

## Fait
- `app/src/pages/modules/LogsPage.tsx`, `app/src/lib/logs.ts` : les forums sont proposés avec
  leur icône, pour une catégorie comme pour « Tout envoyer au même endroit ». Une aide nomme le
  post créé, seulement quand un forum est choisi.
- Diagnostic : les permissions manquantes s'affichaient en brut (`send_messages`). Elles sont
  traduites, et `send_messages` devient « Créer des posts » dans un forum (`is_forum`).
- `app/src/types/api.ts`, textes `en` et `fr`, `CLAUDE.md`.

## Notes
- Rien de nouveau dans la config : l'id du forum va dans `channel_ids`.
- Les salons média ne sont pas proposés, le bot les refuse.
- Déployer après le bot (moddy#463) et le backend (MDY-208).

## Vérifié
`tsc`, `eslint`, build, et parcours dans Chromium avec une API simulée : clair, sombre, mobile,
corps du `PUT`, diagnostic. Pas testé avec un vrai serveur Discord.
