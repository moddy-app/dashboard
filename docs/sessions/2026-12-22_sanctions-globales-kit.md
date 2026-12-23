# Sanctions globales sur le kit

**Date** : 2026-12-22. **Objectif** : refaire tous les écrans de sanctions globales dans le style du kit.

## Fait
- `/violations` : situation du compte sur une échelle, ce que ça change, infractions en cours et passées. Les filtres ont disparu.
- Détail d'une infraction en sous-page, avec la mesure de chaque sujet visé.
- Écran de compte suspendu : verdict, contester, motif, historique, facturation, déconnexion.
- Fenêtre « Contester » : la référence à donner, puis le serveur de support.
- Avertissements intégrés aux pages (`SanctionNotice`) au lieu d'un bandeau posé au-dessus. Un module bloqué passe en lecture seule (`useSanctionLock`). Un serveur suspendu affiche une explication (`SanctionGuard`).
- Pastilles du kit dans le sélecteur de serveurs et le menu du compte.

## Fichiers
- Créés : `components/violations/{sanction-notice,sanction-guard,contest-dialog,violation-rows}.tsx`, `hooks/useSanctionLock.ts`.
- Refaits : `violation-detail.tsx`, `ViolationsPage.tsx`, `SuspendedPage.tsx`.
- Supprimés : `sanction-banner`, `sanction-scale`, `violation-badges`, `violation-list`, `case-badges`, `entity-ref`, `moddy-logo`, et les couleurs de `lib/cases.ts` devenues inutiles.
- Kit : `Standing`, `CenteredPage`, `FullScreen`, `LinkRow href`, `LauncherPage primary/actions`, `locked.action`, `trail={false}`.

## Problèmes trouvés
- Un échec de `GET /violations` affichait « aucune infraction » : c'est maintenant une erreur.
- L'icône des `Notice` n'avait jamais sa couleur (`Alert` l'écrasait).

## À savoir
- La liste ne donne pas le niveau de chaque serveur : avant le chargement de son statut, un serveur hérite du niveau le plus sévère de l'infraction. À régler côté API.
- Vérifié avec des données fictives uniquement.
