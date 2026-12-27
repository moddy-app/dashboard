# Messages : éditeur plus simple, animé et manipulable

**Date** : 2026-12-27. **Ticket** : MDY-199. **Branche** : `feature/custom-messages`.

## Objectif

Demandes de Jules : une interface plus jolie et animée, « Messages » au-dessus des
modules dans la barre latérale, des éléments à droite d'un texte comme dans les vrais
composants V2, un panneau « Modifier » plus clair mais tout aussi réglable, le
glisser-déposer, le clic droit, et la correction de la vue téléphone.

## Fait

- **Navigation** : entrée « Messages » entre Modération et Tickets ; retirée des modules
  de la barre et de la vue d'ensemble.
- **Accueil** : vignettes du vrai message réduit (`Tiles`, `MessageThumb`), modèles de
  départ montrés en images, clic droit sur chaque vignette.
- **Éditeur** : en-tête d'une ligne, le message seul sur le fond de Discord,
  palette d'éléments en bas (clic ou glisser).
- **À droite d'un texte** : depuis le panneau, le « + » du texte, le clic droit, ou en y
  glissant une image ou un bouton. C'est le bloc `section`, déjà géré par le bot.
- **Glisser-déposer** : blocs, boutons, images et parties repliables. `use-editor.ts`
  décrit une place par un `Spot` ; `accepts` dit si elle convient, `drop` déplace. Un
  bouton sorti de sa rangée forme la sienne ; une rangée vidée disparaît.
- **Clic droit** : `node-menu.tsx`. Dans un texte en cours d'écriture, le menu du
  navigateur reste (coller, orthographe).
- **Panneau** : ce que fait un clic se choisit dans une grille, puis seuls les réglages de
  ce choix s'affichent. Mise en forme du texte en boutons (`text-format.ts`).
- **Essayer** : salon Discord autour du message (`discord-window.tsx`), seulement ici : Jules
  n'en veut pas dans « Modifier ». Trois points avant la réponse, réponses et parties repliables animées. Un
  bouton sans réglage le dit au lieu de ne rien faire.
- **Téléphone** : une image pas encore choisie avait une largeur fixe de 350 px et débordait
  du cadre. Elle suit la largeur du message.

## Kit

Nouveau : `Tiles`, `Tile`, `Reveal`, `PickGrid`, `Steps`, `StepCard`, `SwatchRow`,
`ModalPreview`, `EditorStage` (remplace `EditorFrame`), `EditorDock`, `DockItem`.

## Vérifié

TypeScript, ESLint, build, parité des traductions, et parcours Playwright avec de fausses
données (clair, sombre, 390 px). Le format envoyé ne change pas. Pas essayé sur un vrai Discord.

## Limites

Le glisser-déposer du navigateur ne marche pas au doigt sur tous les téléphones : les
flèches et le menu restent là pour ça.

## Suite : enregistrement

« Enregistrer » et « Annuler les modifications » sont dans l'en-tête d'`EditorPage`, sans barre
flottante (demande de Jules). La protection du brouillon est dans `hooks/use-unsaved-guard.ts`,
partagée avec `UnsavedBar`. « Voir dans Discord » est passé dans le menu « … ».

## Suite : chargement

Le squelette a la forme de la page qui arrive (`shape` de `CatalogPage` et `ListPage`,
`FiguresSkeleton`) : accueil de Messages, messages envoyés, vue d'ensemble du serveur. Une
adresse d'éditeur montre l'éditeur en chargement, plus l'accueil.
