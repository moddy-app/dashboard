# Tickets par MP : l'équipe sur un autre serveur

## 1. Date et objectif
2026-12-24. Suivre le bot et le backend : les membres écrivent depuis un serveur, l'équipe répond depuis un autre.

## 2. Tâches accomplies
- « Serveur de l'équipe » sur la page des tickets par MP, avec confirmation quand des réglages seront à refaire.
- Rôles de l'équipe, mentions et catégorie Discord pris sur le serveur de l'équipe ; qui peut ouvrir et message de contact, sur celui-ci.
- États : sans accès (lecture seule, noms affichés), Moddy parti, conversations ouvertes, Discord injoignable, refus du serveur.
- Suppression des tickets par MP.
- Liens « ouvrir dans Discord » vers le bon serveur ; filtre « Pris en charge par » cherchant sur les deux.

## 3. Fichiers
- Créé : `app/src/hooks/useStaffServer.ts`.
- Modifiés : `app/src/hooks/useTicketsConfig.ts`, `app/src/lib/{tickets,transcripts}.ts`, `app/src/services/tickets.ts`, `app/src/types/{api,transcripts}.ts`, `app/src/pages/{GuildTicketsPage,modules/TicketsPage}.tsx`, `app/src/components/tickets/{message-context-menu,ticket-filter-bar,ticket-lists}.tsx`, `app/src/components/tickets/config/{category,modmail}-views.tsx`, `app/src/components/pickers/guild-picker.tsx`, `app/src/components/kit/section.tsx`, galerie, traductions, `CLAUDE.md`, `docs/design-system.md`.

## 4. Structure
Aucun nouveau dossier ni route. Kit : `GuildRow`.

## 5. Fonctionnalités
Voir « Tickets par MP : l'équipe sur un autre serveur » dans `CLAUDE.md`.

## 6. Documentation technique
`useStaffServer(brouillon, enregistré)` rend `{ channels, roles, editable, gone, loading, failed }`. Une réponse arrivée pour un autre serveur est ignorée. Tant que les listes manquent, un nom inconnu n'est pas affiché « Rôle supprimé », et la validation ne contrôle pas la destination.

## 7. Technologies
Existant uniquement.

## 8. Décisions
- Les ids de l'ancien serveur sont vidés dans le brouillon : le backend les refuserait.
- Le serveur enregistré reste proposé à qui ne le gère pas, pour pouvoir y revenir avant d'enregistrer.

## 9. Problèmes rencontrés
Les listes étaient demandées avant de savoir si la personne y avait droit (403 inutile) : la lecture attend maintenant `staff-server`.

## 10. Vérification et suite
Types, lint, build, et parcours dans Chromium avec une **API fictive** (clair, sombre, mobile, anglais). Non testé contre le vrai backend ni Discord. Déployer dans l'ordre bot, backend, dashboard.
