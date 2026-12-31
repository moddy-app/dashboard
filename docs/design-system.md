# Kit de page

Une page est un assemblage de briques de `@/components/kit`. Le design (marges,
tailles, titres, mobile, chargement, erreurs) est écrit une seule fois, dans le
kit. Une page ne contient que ses données et ses textes.

Galerie en direct, sans connexion : `/design`. Pages converties : la liste
`KIT_PAGES` de `app/eslint.config.js` (tous les modules, la vue d'ensemble, les
réglages du serveur, les tickets, la modération).

## Rapport à shadcn

Les briques assemblent les composants shadcn (style Maia) **tels quels** :
boutons et champs en pilule, cartes très arrondies, badges. Le kit ne
redessine aucun composant. `styles/kit.css` ne fait que remettre les tailles sur
une grille de 4 px (la racine est à 106,25 %) et poser un fond gris léger.

## Choisir sa page

| Besoin | Brique |
|---|---|
| Configurer un module | `ModulePage` (titre, état, pause et réinitialisation viennent du registre ; `resetNote` dit ce que la réinitialisation ne supprime pas) |
| Autres réglages, page d'édition (`back`) | `SettingsPage` |
| Consulter des données | `ListPage` + `ListGroup` / `ListRow` (`tag` : ce qui distingue une ligne, à côté du titre ; `form` sur la page si elle s'ouvre depuis des réglages : leur brouillon reste signalé) |
| Modifier un document tel qu'il sera vu (message Discord) | `EditorPage` + `EditorPanel` : le document à gauche, les réglages de l'élément choisi à droite (fenêtre du bas sur petit écran) ; en-tête d'une ligne : `mode` (`Segmented`, façon de voir) et `tools` (`EditorTools`, `Action iconOnly`) ; `EditorStage` porte le document (`narrow` : largeur d'un téléphone) et sa palette (`EditorDock` / `DockItem`) ; `panelAt` dit de quel côté le panneau glisse ; `form` met « Enregistrer » dans l'en-tête, jamais une barre posée sur le document |
| Reconnaître des documents à leur allure (messages, modèles) | `CatalogPage` + `Tiles` / `Tile` (`preview` : le document en petit, `menu` : clic droit) ; `shape="tiles"` pour que le chargement leur ressemble |
| Traiter des dossiers un par un | `SplitPage` + `SplitRow` / `Detail` (voir « Dossiers ») |
| Paramètres de la personne connectée | `SettingsWindow` |
| Lire un document hors du cadre (archive de ticket) | `ReaderPage` + `Property` (`related` : ses autres parties, chacune sur sa page) ; `StandalonePage` pour le chargement et les erreurs |
| Arriver sur le dashboard, choisir un serveur | `LauncherPage` + `LauncherGrid` (`refresh` : icône discrète après la dernière tuile) / `LauncherTile` |
| Dire où en est un compte | `SettingsPage` + `Standing` (une phrase, puis une échelle de quelques étapes) |
| Expliquer pourquoi il n'y a rien à montrer | `CenteredPage` + `EmptyState` dans le cadre, `StandalonePage` dehors |
| Afficher une page du kit hors du cadre (compte suspendu) | `FullScreen` autour de la page |
| Choisir parmi des éléments | `CatalogPage` + `CatalogGrid` / `CatalogCard` |

Dans une page de réglages : `Section`, puis des lignes `SwitchRow`, `SelectRow`,
`TextRow`, `ChannelRow(s)`, `RoleRow(s)`, `ColorRow`, `MessageRow`,
`DiscordMessageRow`, `PreviewRow`, `InfoRow`, `LinkRow`, `ItemRow`, `DangerRow`.
Un réglage qui en ouvre d'autres les déplie avec `Reveal`. Quelques couleurs fixes :
`SwatchRow`. Plusieurs choses possibles, dont on ne prend que certaines (ce que fait
un bouton) : `PickGrid` pour choisir, puis une `StepCard` par choix, avec ses seuls
réglages, dans `Steps`. Une fenêtre qui montre un document : `ModalPreview`.
Un aperçu qui suit la saisie (profil du bot) passe par la prop `preview` de la page.

Dans une page de données : `Figures` pour deux à quatre chiffres (`to` ouvre leur
page), `FilterSelect` pour un filtre, `Pager` pour les pages.

## Règles

1. Carte blanche sans contour, titre de section au-dessus.
2. Le champ est à droite de son nom ; sur mobile, un champ large passe dessous.
3. Une page configure **ou** montre des données réelles, jamais les deux.
4. Une seule action principale par page, en haut à droite.
5. La couleur porte un sens (état, danger), jamais un décor.
6. Trois niveaux de titre au plus.
7. Les distances viennent toutes de `kit/space.ts` : 2, 8, 12, 16, 40, 48.
8. Une action courte (créer, ajouter, choisir, modifier un texte) s'ouvre dans une
   fenêtre (`Modal`) qui tient sans défiler. Ce qui se règle dans le temps a sa page.
9. Icônes : `@/components/kit/icons`. **Une seule librairie, Lucide**, dans tout le dashboard,
   en couleur de texte normale (jamais grises). Seuls les logos de marque sont des SVG à part.
10. Jamais d'onglets dans une page : un `LinkRow` avec son résumé, vers une sous-page.
11. À côté d'un titre de section, une `Action` est petite, bleue et sans fond. C'est
    automatique : ne pas chercher à la rendre plus visible.

## Le cadre

Barre latérale à gauche et fil d'Ariane en haut, toujours. Ils accompagnent la
page sans la dominer :

- les onglets du haut fonctionnent comme ceux d'un navigateur : chacun garde sa page
  et son brouillon (`lib/workspace-tabs.ts`). Ce sont les seuls onglets du dashboard ;
- la page est une feuille claire aux angles arrondis, posée sur le fond de la barre
  latérale ; l'onglet actif et la feuille ne font qu'un, sans trait ;
- le fil d'Ariane va jusqu'à la sous-page ouverte. Il se remplit seul depuis `title` et
  `back` ; au-delà d'un niveau, donner `back.parent` ;
- entrées de 32 px (40 au doigt), graisse 500, page ouverte sur fond bleu clair ;
- barre repliée, une section (« Modules ») s'ouvre en menu à côté de son icône ;
- le « + » ouvre la recherche : la page choisie prend un nouvel onglet, ou affiche
  celui où elle est déjà ouverte ;
- les animations reprennent celles de shadcn (fondu et léger zoom, 100 à 200 ms ; dans un
  éditeur, jusqu'à 320 ms pour un élément qui change de place) et
  s'effacent si la personne a réduit les animations de son système ;
- au zoom à deux doigts, le cadre ne se recalcule pas (`useViewportHeight`) ;
- les modules n'ont pas d'icône dans la barre, et un point n'apparaît que pour
  un état à signaler (en pause, simulation, à compléter) ;
- la liste se termine en fondu au-dessus du pied, sans trait ;
- le pied ne garde que Moddy Max et la recherche. Aide et documentation sont dans
  le menu du compte, l'actualisation dans le menu des serveurs.

## Texte et couleur

Google Sans est une police **variable** : graisse 400 à 700, taille optique 17 à 18, `GRAD`.
Le navigateur choisit seul le dessin adapté à la taille (`font-optical-sizing: auto`) : ne
jamais fixer `opsz` à la main. En sombre, `GRAD` à -20 évite que le texte clair bave.

| Taille | Emploi |
|---|---|
| 28 / 500 | Titre de page |
| 22 / 500 | Titre d'un dossier ou d'une fenêtre de lecture |
| 18 / 500 | Titre de section |
| 16 / 500 | Nom d'un réglage, d'une ligne |
| 14 / 400 | Description, valeur, bouton |
| 13 / 400 | Date, étiquette. Rien en dessous |

Le fond et les gris sont légèrement bleutés. La couleur vient des états (`Status`, en
pastille teintée), des actions en texte (`text-link`), de la page ouverte et des fonds
d'avatar ou d'icône (`bg-tint`). Une page sans aucune couleur paraît triste ; une couleur
différente par ligne paraît générée.

## Notifications

Fenêtre avec le même fond que les pages : messages groupés par période, l'expéditeur en
image, un point bleu si non lu. Ouvrir un message le marque lu et l'affiche à la place de
la liste. Sur mobile, un tiroir (`notification-drawer.tsx`).

## Dossiers

`SplitPage` : la liste à gauche, le dossier à droite ; sur mobile, l'un puis l'autre.

| Besoin | Brique |
|---|---|
| Recherche, plusieurs filtres | `search`, `FilterMenu` et `FilterTags` (dans `toolbar`) |
| Liste longue | `LoadMore` en fin de liste |
| Agir sur plusieurs lignes | `SplitRow checked` et `SelectionBar` |
| Faits courts (statut, membre, date) | `Property` : une valeur, jamais d'action ni de texte long |
| Décisions que l'on peut annuler (mesures) | `RecordCard` / `RecordRow` : nom, note, durée à droite, bouton |
| Message cité, image, fichier | `QuoteCard`, `MediaCard` |
| Réponses à un formulaire | `AnswerCard` |
| Échanges et historique | `Timeline`, `TimelineEvent`, `Comment`, puis `Composer` |
| Créer ou modifier depuis le dossier | `Modal` |
| Confirmer en laissant une raison | `ConfirmDialog note` |

Ordre dans un dossier : ce qui a été décidé, ce qui est contesté, ce qui le prouve,
puis ce qui s'est dit.

Les échanges utilisent `Message`, `Bubble` et `Marker` de shadcn
(`Comment` et `TimelineEvent` du kit).

## Fenêtres

Une fenêtre est toujours centrée dans l'écran, en largeur comme en hauteur.

`Modal` : on écrit d'abord, dans un champ encadré (`ModalText`), puis les
réglages suivent dans un encadré blanc (`ModalFields`, avec les lignes habituelles), puis
un complément facultatif (`ModalText secondary`). Pour un simple choix, des
`ModalOption` dans un `ModalFields`, et pas de bouton. Pas de titre de section, cinq lignes au plus, la page
floutée derrière. Une confirmation passe par `ConfirmDialog`.

`SettingsWindow` est réservée aux paramètres de la personne connectée, ouverts de partout
sans quitter sa page : sections à gauche, une seule à droite, chaque choix appliqué tout de
suite. Elle contient des `ModalFields`, qui peuvent ici porter un titre. Les réglages d'un
serveur gardent leurs pages. Lignes utiles : `ActionRow` (un bouton à droite),
`ShortcutRow` (touches), `GuildAddRow` (ajouter un de ses serveurs).

## Une page, un sujet, courte

- Une page ne mélange jamais des réglages sans rapport. Ce qui répond à une autre
  question part sur sa propre page, ouverte par un `LinkRow` qui affiche son résumé
  (« Tout le monde », « 3 rôles », « Par défaut »).
- Repère : la page tient dans un écran d'ordinateur (900 px) ou presque, soit 8 lignes
  environ et 3 sections au plus. Au-delà, découper. Seule exception : une vraie liste
  d'éléments de même nature.
- Un réglage sans effet n'apparaît pas (la durée de conservation quand l'archivage
  est coupé).

## Choisir la bonne ligne

| Besoin | Brique |
|---|---|
| Oui / non | `SwitchRow` |
| 2 à 5 choix courts | `ChoiceRow` (`icon` sur un choix : seulement une image que l'on reconnaît, comme la pièce des Oddies) |
| Plus de choix | `SelectRow` |
| Texte court, lien | `TextRow` |
| Nombre, durée (en secondes) | `NumberRow` (`decimal` pour un nombre à virgule), `DurationRow` |
| Émoji, couleur | `EmojiRow`, `ColorRow` (`swatches` pour d'autres couleurs proposées) |
| Salon(s), rôle(s), personne | `ChannelRow`, `ChannelsRow`, `RoleRow`, `RolesRow`, `UserRow` |
| Un serveur de la personne connectée | `GuildRow` |
| Liste de textes courts | `TextListRow` |
| Cases d'une longue liste, plusieurs choix courts | `CheckRow`, `ChecksRow` (`required` : la dernière case cochée ne se décoche pas) |
| Image envoyée | `ImageRow` (`wide` pour une image en largeur, `crop={{ width, height }}` pour la faire cadrer avant l'envoi) |
| Valeur à lire, non modifiable | `InfoRow` |
| Texte long, message Discord | `MessageRow`, `DiscordMessageRow` |
| Réglage trop grand pour une ligne | `LinkRow` vers sa propre page |

Élément d'une collection : `ItemRow`, qui ouvre sa page (`?item=<id>`). À la
création, le bouton principal « Ajouter » en haut à droite (`primary`), sans barre
d'enregistrement. À la modification, `form` (la barre apparaît seule).

## Schémas et éditeurs

- `Hierarchy` : carte mentale (pôles colorés, traits « qui gère qui », grades d'une même carte = progression). Tout se fait dessus, sans fenêtre : clic = « + » autour du grade et petite barre d'actions, clic droit = tout le reste, pôle renommé sur place, molette et fond pour se déplacer, Tab / Entrée / Suppr / flèches / Ctrl+Z. Une carte se cale sur une grille, son emplacement en pointillés, et les autres s'écartent : rien ne se superpose. Elle se pose avec celles qu'elle gère, ou seule avec Alt (la position change, rien d'autre) (`x`/`y` sur la progression ; absents = placement automatique) ou sur un grade pour changer la hiérarchie ; la poignée d'une ligne sort ce seul grade. Le bot dessine la même carte (`moddy/core/staff/chart.py`) : changer les deux ensemble. Se place dans `SettingsPage width="wide"`.
- Construire un formulaire : pas d'éditeur à part, les briques des réglages (`Section` par étape, `ItemRow` par question, `AddRow` pour ajouter, une page par question). Modèle : `components/recruitment/form-views.tsx`.
- `SurveyPage`, `Questions`, `QuestionField` : un formulaire à **remplir** par quelqu'un d'extérieur, hors du cadre, une étape à la fois (`/job/…`). La question s'y lit au-dessus de sa réponse. `cover` pour la première page (le serveur en grand, l'essentiel sous le titre), `mark` pour l'état d'une démarche, `SurveyCheck` pour ce que la personne certifie. `hint` dit ce qui est accepté avant l'erreur.
- `useSort()` sur les `ItemRow` : ordre d'une collection en glissant la ligne, poignée dans la marge au survol, trait à l'endroit de la chute. Garder « Monter » et « Descendre » dans le menu de l'élément, pour le clavier et le doigt.
- `PrimaryAction` : le bouton plein d'un état vide. `ModalOption disabled` : un choix indisponible, sa description dit pourquoi.

## Garde-fous

Aucune brique n'accepte `className`. Dans les fichiers listés dans `KIT_PAGES`
(`eslint.config.js`), ESLint refuse `className`, `style`, les balises HTML et
les imports directs de `ui/*`. Convertir une page, c'est aussi l'ajouter à cette
liste. S'il manque une brique, on l'ajoute au kit et à la galerie, jamais dans la
page.
