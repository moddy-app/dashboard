# 2026-12-27 — Actualisation des serveurs

## Objectif
Actualiser la liste des serveurs à chaque chargement du dashboard et proposer un bouton visible.

## Fait
- Chargement de la page : la liste enregistrée s'affiche, puis est réalignée sur Discord en arrière-plan. Au plus une fois toutes les 10 s par navigateur, et jamais juste après une installation.
- Accueil : petite icône « Actualiser la liste » après les serveurs (`refresh` de `LauncherGrid`), qui tourne pendant l'actualisation. Un premier bouton avec texte a été jugé trop visible.
- Menu des serveurs, paramètres et écran d'installation : même action, sans recharger la page, donc sans perdre de brouillon. Le résultat est annoncé (actualisée, Discord muet, échec).
- Un serveur ouvert par son adresse et absent de l'ancienne liste se recharge dès qu'il y entre.

## Fichiers
`contexts/GuildContext.tsx` (la logique, `refreshGuildList` et `isRefreshingGuilds`), `lib/auth.ts`, `pages/{GuildSelectionView,GuildOverviewPage,DashboardPage,HomePage}.tsx`, `components/{team-switcher,app-sidebar}.tsx`, `components/settings/views.tsx`, `components/install/install-welcome-dialog.tsx`, traductions, `CLAUDE.md`.

## Vérifications
`tsc -b`, `eslint`, parcours Playwright avec une API simulée (clair, sombre, mobile, aucun serveur, erreurs). Rien n'a été testé contre le vrai backend.

## Suite
Déployer aussi le backend : sans lui, un serveur tout juste ajouté peut rester absent 5 minutes.

## Ajout : plus d'ombre sous les encadrés
À la place, un contour gris très léger (`ring-border/60`), le même partout.

Ombres retirées des cartes, tuiles, encarts et champs posés sur la page (kit, notifications, page introuvable, confirmation de Brocoli). Gardées sur ce qui flotte : menus, fenêtres, barre d'enregistrement, carte qu'on glisse. Règle ajoutée à la compétence `moddy-design`.
