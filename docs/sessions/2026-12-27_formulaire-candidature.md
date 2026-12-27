# 2026-12-27 : formulaire de candidature, conditions, rangs

**Fait**
- Formulaire configuré avec les briques du dashboard (`components/recruitment/form-views.tsx`), `FormBuilder` supprimé.
- Sept types de question : texte, nombre, choix, oui ou non, date ou heure, échelle, lien ; le détail est dans les réglages (`format`, `min`, `max`, `low`, `high`). Les anciens types sont convertis à la lecture.
- Conditions en deux sections : vérifiées par Moddy, à cocher par le candidat.
- Page de candidature `/job/:guildId/:slug/:userId` (`pages/JobPage.tsx`, briques `kit/survey.tsx`), qui remplace celle du site.
- Rang : un sélecteur de rôle, le changement est déduit (`deduceRank`). Vue « Rôles communs ».

**À savoir** : déployer le bot, puis le backend, puis le dashboard, puis le site. Vérifié avec une API simulée, pas sur un vrai serveur.

## Deuxième passe : design

- **Candidature** : première page avec le serveur en grand et l'essentiel (questions, places, date) ; réponses en lignes à toucher, échelle sur toute la largeur, aide avant l'erreur (« 34 / 100 caractères minimum ») ; page d'état refaite.
- **Éditeur** : questions déplacées à la souris, d'une étape à l'autre (`kit/sort.ts`) ; « Aperçu » du formulaire entier ; chaque page de question montre en direct ce que voit le candidat, titre « Question 2 » pour ne pas répéter l'énoncé.
- **Conditions** : une icône par type.
- `color-scheme: dark` posé sur le thème sombre : l'icône des champs de date y était noire.
