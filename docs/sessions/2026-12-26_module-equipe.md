# 2026-12-26 — Module Équipe (hiérarchie, rangs, absences, recrutement)

**Fait** : module `modules/staff` (organigramme en glisser-déposer, rangs, absences, recrutement refait), page `team` (membres, fiche, absences, candidatures), briques `Hierarchy` et `FormBuilder` (galerie `/design`), textes fr/en. Anciennes adresses redirigées.

**Décisions** : placement de l'organigramme calculé à la main (SVG + pointer events, pas de librairie) ; les deux modules du bot gardent chacun leur brouillon et leur route.

**Vérifié** : `tsc -b` propre, eslint sans erreur nouvelle, captures 1440 clair et sombre et 390 avec une API fictive. Rien n'a été essayé contre le vrai backend.

**Reste** : essai réel avec le backend et le bot ; glisser au doigt (sur mobile, on passe par les menus).

## Revue finale

- **Configuration et fonctionnel séparés** (demande de Jules) : « Équipe » et « Recrutement » sont au premier niveau de la barre latérale, leur configuration reste dans Modules → « Équipe ». Les candidatures ont leur page, `/servers/:guildId/recruitment` (`GuildRecruitmentPage`).
- **Corrigé** : `server_days` et `account_days` se rangent dans `min` (contrat du bot et de l'API), pas dans `days` ; l'API aurait refusé l'enregistrement.
- Durées affichées en jours dans « Actuellement », texte de l'organigramme adapté au tactile, « Historique » aligné.
- Joué dans le navigateur (API fictive), puis envois passés dans la validation du backend : déplacer un grade, ajouter une condition. Joués aussi : rétrograder, valider une absence, accepter une candidature.

## Icône du module Équipe

À la demande de Jules, le module utilise Material `construction` (deux outils croisés), absent de Lucide : seule exception, dans `components/kit/construction-icon.tsx`.

## 2026-12-27 : la hiérarchie devient une carte mentale

- Fenêtres `GradeModal`, `PoleModal` et `Fiche` supprimées : ajout par « + » autour du grade, barre d'actions, clic droit, pôle renommé sur place, clavier, annuler / rétablir.
- Placement libre : `ladders[].x/y` (facultatifs, acceptés par le backend et le bot). Le premier déplacement fige toutes les cartes (`freeze`), « Ranger automatiquement » les efface (`tidy`), une carte qui grandit pousse celles du dessous (`settle`).
- Testé dans Chromium avec une API fictive (clair, sombre, 390 px), corps du `PUT` contrôlé. Pas testé : vrai serveur, appui long sur un vrai téléphone.
- Déployer bot et backend avant le dashboard, sinon les positions sont perdues à l'enregistrement.
- Alt pendant le glissement : la carte seule, position uniquement. Une branche qui a déjà son pôle le garde quand sa carte mère en change (même règle dans le bot, `rules.set_pole`).
- Sous-pages : blanc réduit au-dessus du lien de retour (`space.pageBack`), pour tout le kit.
- Placement rangé : `landing()` cale sur la grille, `spread()` écarte ce qui gêne (`hierarchy-layout.ts`). 720 opérations au hasard sans superposition, même résultat que `chart.py` sur 60 cartes.
- Rôles communs : à l'équipe (barre du haut) et à un pôle (barre du pôle ou clic droit), 5 au plus.
- Ordre Discord par défaut dans un pôle (`addToPole`, `joinPole`), « Ranger dans l'ordre de Discord » (`sortPole`). Un grade posé à la souris reste où on le pose.
