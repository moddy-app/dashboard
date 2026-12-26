# Tickets par MP dans le dashboard (MDY-203)

## 1. Date et objectif
2026-12-22. Rendre configurables les tickets ouverts en écrivant à Moddy (modmail), et les distinguer dans les listes. Suite de MDY-201 (bot) et MDY-202 (backend).

## 2. Tâches accomplies
- Page « Tickets par MP » : activation, message de contact, catégories (mêmes réglages que celles d'un panneau).
- Pastille « MP » sur les tickets ouverts et les archives, filtre « Tickets par MP ».
- Archive : origine, et « Messages internes » sur sa propre page, pour l'équipe seulement.

## 3. Fichiers
- Créé : `app/src/components/tickets/config/modmail-views.tsx`.
- Modifiés : `app/src/lib/tickets.ts`, `app/src/lib/transcripts.ts`, `app/src/types/{api,transcripts}.ts`, `app/src/services/tickets.ts`, `app/src/hooks/useTicketsConfig.ts`, `app/src/pages/modules/TicketsPage.tsx`, `app/src/pages/GuildTicketsPage.tsx`, `app/src/components/tickets/{panel-preview,ticket-lists,transcript-view}.tsx`, `app/src/components/tickets/config/{panel,category}-views.tsx`, `app/src/components/kit/{data,reader}.tsx`, `kit/icons.ts`, galerie `/design`, traductions fr et en.

## 4. Structure
Aucun nouveau dossier ni nouvelle route.

## 5. Fonctionnalités
`modmail` est traité comme un panneau à id réservé : brouillon, validation, erreurs et enregistrement sont communs.

## 6. Documentation technique
- `allPanels()` pour tout ce qui parcourt les catégories ; `panels` seul pour le quota.
- Kit : `ListRow` gagne `tag`, `ReaderPage.related` devient une liste. Sous 960 px, la recherche et `related` passent sous le titre pour ne pas le couper.

## 7. Technologies
Existant uniquement (kit, Lucide, i18next).

## 8. Décisions
- Pas de limite par membre : le bot n'autorise qu'une conversation à la fois et ignore le champ.
- Les textes du message de contact n'apparaissent qu'une fois un salon choisi, sans quoi ils n'ont aucun effet.
- « Aucun bouton » ne renvoie plus aux commandes : le bot range désormais les actions dans le menu « … ».

## 9. Problèmes rencontrés
Le titre d'une archive était coupé sur téléphone avec deux boutons : corrigé dans `ReaderPage`.

## 10. Vérification et suite
Types, lint des fichiers touchés, build, et parcours dans Chromium avec une **API fictive** (clair, sombre, mobile, anglais, refus du serveur). Non testé contre le vrai backend ni Discord. Déployer dans l'ordre bot, backend, dashboard. Un modmail déplacé vers une catégorie de panneau apparaît sans pastille dans la liste des archives, tant que le bot ne stocke pas l'origine dans l'archive.
