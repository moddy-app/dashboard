# 2026-12-26 — Module Équipe (hiérarchie, rangs, absences, recrutement)

**Fait** : module `modules/staff` (organigramme en glisser-déposer, rangs, absences, recrutement refait), page `team` (membres, fiche, absences, candidatures), briques `Hierarchy` et `FormBuilder` (galerie `/design`), textes fr/en. Anciennes adresses redirigées.

**Décisions** : placement de l'organigramme calculé à la main (SVG + pointer events, pas de librairie) ; les deux modules du bot gardent chacun leur brouillon et leur route.

**Vérifié** : `tsc -b` propre, eslint sans erreur nouvelle, captures 1440 clair et sombre et 390 avec une API fictive. Rien n'a été essayé contre le vrai backend.

**Reste** : essai réel avec le backend et le bot ; glisser au doigt (sur mobile, on passe par les menus).
