# Kit de page et deux pages converties

**Date** : 2026-12-22. **Objectif** : écrire le design une seule fois, pour que les pages ne fassent plus que l'assembler.

## Tâches accomplies
- Kit de page `app/src/components/kit/` et styles `app/src/styles/kit.css`.
- Galerie `/design` (données fictives) : réglages, collection, édition, liste, liste et dossier, catalogue, états.
- Conversion de `AltGuardPage` et `WelcomeChannelPage`, sans changement d'appel à l'API.
- Règles ESLint `KIT_PAGES`.
- Retouches antérieures des composants `ui/*` annulées : elles touchaient tous les modules.

- Cadre allégé : barre latérale et barre du haut (`app-sidebar`, `nav-main`, `team-switcher`, `nav-user`, `DashboardPage`, `ui/sidebar` pour l'icône du bouton), icônes Phosphor dans le registre des modules, liens du fil d'Ariane sans rechargement.
- Dossiers du kit : échanges en `Message` / `Bubble` / `Marker` de shadcn.

## Fichiers
- Créés : `components/kit/*`, `styles/kit.css`, `pages/design/*`, `docs/design-system.md`.
- Modifiés : `AltGuardPage.tsx`, `WelcomeChannelPage.tsx`, `welcome-preview.tsx` (prop `variant`), `GuildContext.tsx` (contexte exporté pour la galerie), `main.tsx` (route), `index.css` (import), traductions, `eslint.config.js`, `package.json` (`@iconify-json/ph`).

## Fonctionnement
- `ModulePage` lit titre, description et état dans `lib/modules.ts` ; pause, simulation et réinitialisation sont dans le menu « … ».
- Messages de bienvenue : l'édition a sa page (`?message=<id>` ou `?message=new`) avec `UnsavedBar` ; l'interrupteur de la liste et la suppression enregistrent tout de suite. La liste complète est toujours renvoyée, les ids sont conservés.
- AltGuard : l'accusé du bot (`_apply`) reste affiché dans un encart.

## Décisions
- Composants shadcn Maia d'origine, non redessinés (demande de Jules après un premier essai aux angles trop carrés).
- Google Sans Text n'est pas embarquée : sa licence ne le permet pas.

## Problèmes rencontrés
- La racine à 106,25 % décale tous les espacements en rem : corrigé dans le périmètre du kit seulement.

## Suite de la session : tout le dashboard
- **Modules** : tous convertis au kit. Automod, Tickets, Logs et Bot Customization découpés en sous-pages courtes, sans onglets.
- **Vue d'ensemble** refaite ; `/servers/:guildId/tickets` sépare les tickets réels de leur configuration.
- **Onglets du cadre** façon navigateur, avec brouillon conservé par onglet.
- **Modération** : liste et dossier côte à côte pour les vues serveur, personnelle et staff ; mesures en carte, contestation, preuves, échanges.
- **Fil d'Ariane** complet dans les sous-pages, cliquable, sans perdre le brouillon.
- **Fenêtres** (`Modal`) pour les actions courtes : nouveau dossier, mesure, motif, choix d'un modèle d'infraction.
- **Compétence** `.claude/skills/moddy-design/` : goûts arrêtés, choix refusés, méthode.
- Supprimés : anciens composants de `cases/` (liste, fil, filtres, fenêtres), `ResponsiveDialog`, `ModuleStatusBadge`, clés de traduction mortes.

## Vérifications
Build passé. Lint propre sur les pages converties ; il reste 18 erreurs dans des fichiers non convertis (`ui/*`, contextes, `HomePage`, `DashboardPage`). Parcours joués dans Chromium avec une API simulée : modules, tickets, logs, automod, onglets, modération (commentaire, mesure, levée, fermeture, création, filtres, sélection, erreurs), en clair, sombre et mobile. Jamais testé contre la vraie API.

## Prochaines étapes
- Essayer avec un vrai serveur, surtout l'écriture des dossiers et des tickets.
- Pages encore à l'ancien design : `/violations`, les autres vues du staff, Brocoli, compte et abonnement, archive de ticket.
