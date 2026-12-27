# 2026-12-27 : formulaire de candidature, conditions, rangs

**Fait**
- Formulaire configuré avec les briques du dashboard (`components/recruitment/form-views.tsx`), `FormBuilder` supprimé.
- Sept types de question : texte, nombre, choix, oui ou non, date ou heure, échelle, lien ; le détail est dans les réglages (`format`, `min`, `max`, `low`, `high`). Les anciens types sont convertis à la lecture.
- Conditions en deux sections : vérifiées par Moddy, à cocher par le candidat.
- Page de candidature `/job/:guildId/:slug/:userId` (`pages/JobPage.tsx`, briques `kit/survey.tsx`), qui remplace celle du site.
- Rang : un sélecteur de rôle, le changement est déduit (`deduceRank`). Vue « Rôles communs ».

**À savoir** : déployer le bot, puis le backend, puis le dashboard, puis le site. Vérifié avec une API simulée, pas sur un vrai serveur.
