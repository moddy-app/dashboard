# Modules Niveaux et Économie

## 1. Date et objectif

22 décembre 2026. Ajouter au dashboard les deux nouveaux modules du bot : `levels` et `economy`
(MDY-251, MDY-254, MDY-274).

## 2. Tâches accomplies

- Page Niveaux : niveaux et rôles, gains d'XP, multiplicateurs, annonces, carte avec aperçu,
  exclusions, départ et inactivité avec un exemple chiffré.
- Page Économie : choix de la monnaie, gains, boutique (rôle, article livré, contenu caché),
  carte de solde avec aperçu, exclusions.
- Classement des deux modules, avec recherche d'un membre.
- Pièce des Oddies fournie par Jules (`src/assets/oddie.svg`).

## 3. Fichiers

Créés dans `app/src/` : `pages/modules/{LevelsPage,EconomyPage}.tsx`, `components/rewards/*`,
`lib/rewards.ts`, `services/rewards.ts`, `types/rewards.ts`, `hooks/useAssignableRole.ts`,
`assets/oddie.svg`.

Modifiés : kit (`inputs`, `module`, `page`, `icons`), `lib/modules.ts`, `dashboard-routes.tsx`,
`types/api.ts`, traductions, `eslint.config.js`, `docs/design-system.md`, `CLAUDE.md`.

## 4. Structure

`components/rewards/` porte tout ce que les deux modules partagent.

## 5. Fonctionnalités

Voir l'entrée « Modules Niveaux et Économie » de `CLAUDE.md`.

## 6. Documentation technique

- Enregistrer des réglages : image de la carte, puis `PUT` complet, puis retrait de l'image si
  demandé. `state` n'est jamais envoyé.
- Enregistrer un article : `PUT` de la config enregistrée avec l'article, puis contenu caché et
  image avec l'`id` rendu. Si la seconde étape échoue, la page se ferme : l'article existe déjà
  et réessayer en créerait un second.
- API : `docs/LEVELS.md` et `docs/ECONOMY.md` du backend.

## 7. Technologies

Kit de page, React 19, react-i18next. Aucune dépendance ajoutée.

## 8. Décisions

- Un niveau et une source s'éditent dans une fenêtre (deux ou trois champs), un article sur sa page.
- Kit : `NumberRow decimal`, `ModulePage resetNote`, `ListPage form`, icône d'un choix de `ChoiceRow`.
- Le message de niveau affiché en exemple est le vrai texte du bot, qui tutoie.
- En couleur automatique, l'aperçu montre la couleur de repli : la vraie dépend du rôle du membre.

## 9. Vérifications

Vrais routeurs et vraies validations du backend, avec une base et un Discord simulés. Parcours
joués : activer, modifier, saisie invalide, refus du serveur, enregistrer, ajouter un article.
Clair, sombre et 390 px. Rien n'a été essayé contre le vrai bot ni la production.

## 10. Prochaines étapes

- **Modifier l'XP ou le solde depuis le classement** : demandé par les tickets, pas fait. Il faut
  d'abord une tâche `moddy:tasks` dans le bot (rôles de récompense et trace), puis une route
  dans le backend.
- Un écran des achats : la route existe (`GET …/economy/purchases`), pas la page.
- Déployer dans l'ordre : bot, backend, dashboard.
