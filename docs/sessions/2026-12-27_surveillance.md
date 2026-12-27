# 2026-12-27 — Surveillance (MDY-198 / MDY-236)

## Objectif
Ajouter au dashboard les réglages du module Surveillance et la liste des surveillances.

## Fait
- Page de module `/servers/:guildId/modules/surveillance` : forum, rôles mentionnés, rôles autorisés, durée maximale, conservation ; rappel des obligations avant la première activation.
- Page `/servers/:guildId/surveillance` : liste en lecture seule, filtre par état.
- Registre `MODULES`, barre latérale, recherche, fil d'Ariane, i18n en et fr (libellés des 4 événements de logs repris du bot).

## Fichiers
- Créés : `pages/modules/SurveillancePage.tsx`, `pages/GuildSurveillancePage.tsx`, `types/surveillance.ts`, `lib/surveillance.ts`, `services/surveillance.ts`.
- Modifiés : `lib/modules.ts`, `dashboard-routes.tsx`, `components/app-sidebar.tsx`, `components/kit/icons.ts`, `hooks/useSearchPages.ts`, `hooks/useCrumbs.ts`, `types/api.ts`, traductions, `eslint.config.js`, `CLAUDE.md`.

## Décisions
- Les actions suivies et la mention se choisissent par surveillance dans Discord, pas dans la config : MDY-236 parle des événements dans la config, le bot n'en a pas.
- Aucune action sur une surveillance depuis le dashboard : la table appartient au bot.

## Vérifications
`tsc -b`, `eslint`, captures Playwright avec une API simulée (clair, sombre, mobile), enregistrement, refus 422 et menu de la page. Rien n'a été testé contre le vrai backend.

## Suite
Déployer le bot, puis le backend, puis le dashboard.
