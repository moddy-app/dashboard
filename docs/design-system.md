# Kit de page

Une page est un assemblage de briques de `@/components/kit`. Le design (marges,
tailles, titres, mobile, chargement, erreurs) est écrit une seule fois, dans le
kit. Une page ne contient que ses données et ses textes.

Galerie en direct, sans connexion : `/design`. Pages réelles converties :
`AltGuardPage` (réglages) et `WelcomeChannelPage` (collection et édition).

## Rapport à shadcn

Les briques assemblent les composants shadcn (style Maia) **tels quels** :
boutons et champs en pilule, cartes très arrondies, badges, onglets. Le kit ne
redessine aucun composant. `styles/kit.css` ne fait que remettre les tailles sur
une grille de 4 px (la racine est à 106,25 %) et poser un fond gris léger.

## Choisir sa page

| Besoin | Brique |
|---|---|
| Configurer un module | `ModulePage` (titre, état, pause et réinitialisation viennent du registre) |
| Autres réglages, page d'édition (`back`) | `SettingsPage` |
| Consulter des données | `ListPage` + `ListGroup` / `ListRow` |
| Traiter des dossiers un par un | `SplitPage` + `SplitRow` / `Detail` |
| Choisir parmi des éléments | `CatalogPage` + `CatalogGrid` / `CatalogCard` |

Dans une page de réglages : `Section`, puis des lignes `SwitchRow`, `SelectRow`,
`TextRow`, `ChannelRow(s)`, `RoleRow(s)`, `ColorRow`, `MessageRow`,
`DiscordMessageRow`, `PreviewRow`, `LinkRow`, `ItemRow`, `DangerRow`.

## Règles

1. Carte blanche sans contour, titre de section au-dessus.
2. Le champ est à droite de son nom ; sur mobile, un champ large passe dessous.
3. Une page configure **ou** montre des données réelles, jamais les deux.
4. Une seule action principale par page, en haut à droite.
5. La couleur porte un sens (état, danger), jamais un décor.
6. Trois niveaux de titre au plus.
7. Les distances viennent toutes de `kit/space.ts` : 2, 8, 12, 16, 40, 48.
8. Un élément de collection se modifie sur sa page, pas dans une fenêtre.
9. Icônes : `@/components/kit/icons` (Phosphor).

## Le cadre

Barre latérale à gauche et fil d'Ariane en haut, toujours. Ils accompagnent la
page sans la dominer :

- barre du haut de 44 px, du même fond que la page, avec un simple filet ;
- entrées de 32 px (40 au doigt), graisse normale, icônes Phosphor adoucies ;
- les modules n'ont pas d'icône dans la barre, et un point n'apparaît que pour
  un état à signaler (en pause, simulation, à compléter) ;
- le pied ne garde que Moddy Max et la recherche. Aide et documentation sont dans
  le menu du compte, l'actualisation dans le menu des serveurs.

La graisse 500 est réservée au titre de page et aux titres de section.

Dans un dossier, les échanges utilisent `Message`, `Bubble` et `Marker` de shadcn
(`Comment` et `TimelineEvent` du kit).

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
| 2 à 5 choix courts | `ChoiceRow` |
| Plus de choix | `SelectRow` |
| Texte court, lien | `TextRow` |
| Nombre, durée (en secondes) | `NumberRow`, `DurationRow` |
| Émoji, couleur | `EmojiRow`, `ColorRow` |
| Salon(s), rôle(s) | `ChannelRow`, `ChannelsRow`, `RoleRow`, `RolesRow` |
| Liste de textes courts | `TextListRow` |
| Cases d'une longue liste | `CheckRow` |
| Texte long, message Discord | `MessageRow`, `DiscordMessageRow` |
| Réglage trop grand pour une ligne | `LinkRow` vers sa propre page |

Élément d'une collection : `ItemRow`, qui ouvre sa page (`?item=<id>`). À la
création, le bouton principal « Ajouter » en haut à droite (`primary`), sans barre
d'enregistrement. À la modification, `form` (la barre apparaît seule).

## Garde-fous

Aucune brique n'accepte `className`. Dans les fichiers listés dans `KIT_PAGES`
(`eslint.config.js`), ESLint refuse `className`, `style`, les balises HTML et
les imports directs de `ui/*`. Convertir une page, c'est aussi l'ajouter à cette
liste. S'il manque une brique, on l'ajoute au kit et à la galerie, jamais dans la
page.
