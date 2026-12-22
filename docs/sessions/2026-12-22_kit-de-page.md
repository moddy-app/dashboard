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

## Vérifications
Build passé. Parcours joués dans Chromium avec une API simulée : ajout, modification, pause, suppression, erreur de saisie, sortie avec modifications, enregistrement AltGuard avec permission manquante. Jamais testé contre la vraie API.

## Prochaines étapes
- Faire valider les deux pages et les icônes Phosphor, puis convertir les autres modules.
- Cases : reprendre la vue « Liste et dossier » de la galerie.
- Tickets : séparer la configuration des tickets, archives et avis.
