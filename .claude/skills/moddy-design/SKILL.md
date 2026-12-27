---
name: moddy-design
description: Design obligatoire du dashboard Moddy. À lire AVANT de créer, modifier ou restyler le moindre écran, module, formulaire, liste, carte, menu ou texte d'interface dans app/src (pages, composants, i18n visible), même pour « juste un champ » ou une correction de mise en page. Explique comment concevoir une page avec le kit, les goûts arrêtés de Jules, les pièges déjà rencontrés et la façon de vérifier le rendu.
---

# Design Moddy

Le style visé : **la sobriété de Linear avec les composants shadcn Maia** (très
arrondis). Jules a validé ce design et veut qu'il reste identique partout. Vous
n'avez pas à inventer un style : vous assemblez des briques, et votre travail
porte sur ce que la page dit et dans quel ordre.

Références, à ouvrir selon le besoin :

- `docs/design-system.md` : quelle brique pour quel besoin, règles, cadre ;
- `/design` (`npm run dev`, sans connexion) : toutes les briques en vrai ;
- `app/src/components/kit/index.ts` : l'API, `kit/space.ts` : les distances ;
- `app/src/pages/modules/AutomodAiPage.tsx` : le modèle d'un gros module découpé,
  `WelcomePage.tsx` : une collection, `GuildOverviewPage.tsx` : un accueil ;
- `app/src/components/cases/` : des dossiers en liste et détail.

## Ce qui est refusé

Chacun de ces points a été rejeté par Jules sur une vraie page.

| Refusé | À la place |
|---|---|
| Onglets dans une page | `LinkRow` avec un résumé, vers une sous-page. Les seuls onglets sont ceux du cadre, façon navigateur |
| Page de quatre écrans, ou réglages sans rapport réunis | Une page, un sujet : environ 8 lignes, 3 sections au plus |
| Cartes à contour marqué, cadres dans des cadres | Carte blanche sur fond gris léger, contour gris à peine visible (`ring-border/60`) |
| Ombre portée sous un encadré posé sur la page, même légère ou au survol | Aucune ombre : le contour léger suffit. Seul ce qui flotte (menu, fenêtre, élément qu'on glisse) en garde une |
| Pastilles d'icônes colorées, chiffres en grosses cartes, bandeaux promotionnels | Icône neutre, `Figures`, simple ligne |
| Configuration et données réelles sur le même écran | Deux pages (« Tickets » et « Tickets (réglages) ») |
| Composants shadcn redessinés, angles carrés | Les composants tels quels |
| Cadre épais, chargé, multiplication des traits | Barre latérale, onglets et feuille d'un seul tenant |
| Champ sous son nom | Champ à droite de son nom |
| Bouton plein ou grand à côté d'un titre de section (« Tout voir ») | Action petite, en texte bleu, posée par le kit |
| Barre « Modifications non enregistrées » posée sur un éditeur de document | « Enregistrer » dans l'en-tête (`form` d'`EditorPage`) |
| Squelette de chargement d'une autre forme que la page | Les mêmes boîtes aux mêmes places (`shape` de `CatalogPage` et `ListPage`) |
| Petits textes gris empilés sous un nom, avec une action en texte (« Sans fin », note, « Lever ») | `RecordRow` : nom et note à gauche, durée et bouton à droite |
| Page presque vide pour un simple choix ou un petit formulaire | Fenêtre (`Modal`). Jules les encourage pour les actions courtes |
| Fenêtre remplie comme une page (titres de section, compteurs), ou au contraire à plat, sans encadrés | Fond gris léger, `ModalText` encadré, réglages regroupés dans la carte de `ModalFields`, page floutée derrière |
| Fenêtre à rallonge, ou panneau latéral, pour régler un élément complet | Sa propre page, avec retour |
| Sur un schéma (organigramme), une fenêtre pour chaque action, un placement imposé | Agir directement dessus, comme dans un outil de carte mentale : « + » autour de l'élément, clic droit, nom modifiable sur place, position libre mais rangée (grille, rien ne se superpose, les voisins s'écartent, comme les icônes d'Apple) |
| Éditeur de formulaire façon Google Forms (cartes de questions éditées sur place) | Les briques des réglages : une `Section` par étape, une `ItemRow` par question, sa page avec les seuls réglages de son type |
| Promouvoir / rétrograder / ajouter un poste en trois boutons avec des grades à choisir | Un seul sélecteur de rôle, Moddy en déduit le changement et le dit |
| Bouton avec texte, bien en vue, pour une action d'appoint (« Actualiser la liste ») | Petite icône sans contour près de ce qu'elle concerne, avec son infobulle |
| Écran de chargement travaillé (logo, phrases) | Un simple `Spinner` centré |
| Icônes grises, ou venant de plusieurs librairies | Lucide, noires |
| Paramètres du compte en onglets | `SettingsWindow` : menu à gauche, une section à droite (modèle shadcn `sidebar-13`) |
| Fil d'Ariane arrêté au module sur une sous-page | `back`, et `back.parent` au-delà d'un niveau |

## Concevoir une page

À faire avant d'écrire du code :

1. **Écrire la question de la page** en une phrase (« Où vont les alertes, et que
   surveille-t-on ? »). Deux questions, deux pages.
2. **Lister ce que la personne vient faire**, du plus fréquent au plus rare. Le
   fréquent est sur l'accueil du module ; le rare s'ouvre par un `LinkRow`.
3. **Donner à chaque `LinkRow` une valeur qui évite d'ouvrir** : « 3 détecteurs »,
   « 1 rôle, 2 salons », « Réglage Moddy ». « Configurer » n'apprend rien.
4. **Retirer** tout réglage sans effet dans l'état actuel, toute description qui
   répète son titre, tout chiffre qui n'amène à aucune décision.
5. **Prévoir les autres états** : jamais configuré, vide, chargement, erreur,
   refus d'enregistrement, lecture seule, mobile, sombre. Un état vide dit à quoi
   ça sert et porte l'action pour commencer.

Une sous-page vit dans l'URL (`?view=`, `?family=`, `?item=`) : le retour du
navigateur marche et le brouillon est gardé, car il appartient à la page du module.
Une erreur sur une sous-page se signale aussi sur la ligne qui y mène.

## Règles qui font la différence

- **Proximité** : plus deux choses sont liées, plus elles sont proches. Les
  distances viennent toutes de `space.ts`. Si une page semble mal espacée, c'est
  que le mauvais niveau est utilisé, pas qu'il manque une marge.
- **Une seule ligne de départ** : titre de page, titres de section et texte des
  lignes s'alignent à gauche au pixel près.
- **Hiérarchie par la taille et le gris** : graisse 500 pour les titres et le nom des
  lignes, normale ailleurs. Jules trouve vite les textes trop petits : 16 px pour ce
  qu'on lit d'abord, 14 pour le reste, jamais moins de 13.
- **La couleur est une information** (actif, à corriger, danger). Mais une
  page toute noire et grise « fait triste » : état en pastille teintée, action en bleu,
  fond légèrement bleuté.
- **Une seule librairie d'icônes, Lucide**, en noir, jamais en gris.
- **Animations** : celles de shadcn (fondu, léger zoom, 100 à 200 ms), déjà dans le kit.
  Dans un éditeur, Jules en veut davantage : un élément glisse vers sa nouvelle place,
  un réglage se déplie (`Reveal`), le panneau glisse vers la sous-page. Toujours pour
  montrer ce qui vient de changer, jamais en décor, et rien si la personne a réduit
  les animations.
- **Un éditeur se manipule** : tout se glisse, et le clic droit propose les mêmes
  actions que le panneau. Pour choisir parmi des actions, une grille d'icônes
  (`PickGrid`), puis seulement les réglages de ce qui est choisi : jamais une pile
  d'interrupteurs.
- **Un état s'écrit** : point et mot (`Status`), jamais un point seul, sauf
  dans la barre latérale.
- **Une seule action principale**, et le danger en dernier, seul dans sa carte,
  avec une confirmation qui dit ce qui sera perdu.
- **Ce qui demande un geste passe devant** : dans une liste d'états, « à compléter »
  avant « actif ».
- **Textes** : vouvoiement, mots de l'utilisateur, phrases courtes, aucun détail
  technique, pas de majuscules. Une contrainte se dit quand elle bloque. Le texte se
  relit dans l'interface : un bouton dit le résultat (« Supprimer »), pas « OK ».

## Il manque une brique

Vérifier d'abord la galerie. Sinon, l'ajouter dans `components/kit`, à partir d'un
composant shadcn, avec les distances de `space.ts`, sans prop `className`, puis
dans `/design` et dans `docs/design-system.md`. Jamais dans la page. Toute page
convertie entre dans `KIT_PAGES` (`app/eslint.config.js`), qui bloque le reste.
Ne pas désactiver ces règles ESLint pour aller plus vite.

## Vérifier : toujours regarder

Du code propre peut donner une page laide. Avant de dire que c'est fini :

1. Ouvrir la page dans Chromium (Playwright est préinstallé), en remplaçant
   `api.moddy.app` par des réponses fictives **crédibles** : noms longs, plusieurs
   éléments, une erreur, une liste vide.
2. Capturer en 1440×900 clair et sombre, puis en 390×844, et **regarder** les
   images : alignements, textes coupés, retours à la ligne, traits en trop, page
   trop longue, boutons isolés.
3. Se demander : qu'est-ce que je peux enlever ? Est-ce que cet écran pourrait
   venir d'un générateur quelconque (grille de cartes identiques, icônes colorées,
   texte creux) ?
4. Jouer le parcours : modifier, enregistrer, annuler, refus du serveur, retour.
   Contrôler le corps envoyé, pas seulement l'écran.
5. `npx tsc -b` et `npx eslint` sur les fichiers touchés.

Dire à Jules ce qui a été testé avec de fausses données.

## Quand Jules réagit

Un retour comme « c'est bof » vise en général la structure (trop de choses, mauvais
ordre, traits superflus), rarement une couleur. Reprendre la structure. Un exemple
qu'il donne est un exemple : appliquer l'idée partout où elle vaut. Un goût nouveau
s'ajoute au tableau « Ce qui est refusé » ou aux règles ci-dessus, dans la même
session, pour que la suivante le connaisse.
