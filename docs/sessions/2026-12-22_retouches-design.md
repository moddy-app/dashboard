# Retouches du design : icônes, typographie, couleurs, accueil, notifications

**Date** : 2026-12-22. **Objectif** : corriger ce que Jules a relevé après la mise en ligne du kit de page.

## Tâches accomplies

- **Icônes** : une seule librairie, Lucide, en noir. Phosphor et Material Symbols sont désinstallés.
- **Chargement** : un simple `Spinner`, sans logo ni délai imposé (`HomePage.tsx`).
- **Avatars** : l'image est demandée à la taille affichée (`lib/discord-image.ts`, `ui/avatar.tsx`).
- **Photos de profil** : `useUserProfile` donne toujours une image (photo, sinon avatar Discord par
  défaut) ; les tickets et avis montrent aussi la photo du membre de l'équipe.
- **Zoom à deux doigts** : `useViewportHeight` ne recalcule plus la hauteur quand la page est zoomée.
- **Couleurs** : fond et gris bleutés, états en pastille teintée, actions en bleu (`--link`, `--tint`).
- **Typographie** : Google Sans variable, taille optique automatique, échelle 13/14/16/18/22/28.
- **Accueil** : `GuildSelectionView` refaite avec `LauncherPage` / `LauncherGrid` / `LauncherTile`.
- **Onglets** : ouverture, fermeture et déplacement animés ; le « + » ouvre la recherche.
- **Barre repliée** : « Modules » s'ouvre en menu.
- **Notifications** : liste par période puis lecture du message, dans une fenêtre au style des pages.

## Notes techniques

- Les anciens woff2 fixes étaient le dessin `opsz` 18 (grands titres), utilisé même à 13 px :
  plus serré et plus petit d'œil. C'était la cause des textes qui paraissaient petits.
- Un onglet fermé reste dans le DOM le temps de son animation (`useShownTabs`), inerte.
- Le déplacement d'un onglet est animé avec l'API Web Animations (`useSlide`).
- `components.json` indique `lucide` : la CLI shadcn pose des imports `lucide-react` à remplacer.

## Vérifications

`tsc`, ESLint (17 erreurs et 1 avertissement, tous antérieurs, hors des fichiers convertis), build, captures en
1440×900 clair et sombre et en 390×844, parcours automatiques. **Données fictives** : rien n'a été
testé avec la vraie API.

## Prochaines étapes

Écrans encore dans l'ancien style : `/violations`, Brocoli, onglets staff, réglages du compte,
abonnement, archive de ticket.
