# Appels de sanction dans les dossiers (MDY-192)

## Fait
- Dossier : la section « Appel de la sanction » lit `sanction_appeals` du dossier (plus de
  requête à part) et existe aussi dans « Mes sanctions », avec le lien vers la page d'appel.
- Activité : « a fait appel », « a accepté l'appel », « a refusé l'appel ». Avant, une décision
  s'affichait comme une nouvelle contestation.
- Liste : état du dernier appel en début de ligne, et filtre « Appel ».

## Fichiers
`app/src/components/cases/{case-appeal,case-activity,case-detail,case-row,case-filter}.tsx`,
`case-filters.ts`, `app/src/types/cases.ts`, traductions `en` et `fr`.

## Décisions
- L'état de l'appel passe avant le nom : la fin de la ligne est coupée dans la liste.
- Le motif d'un refus se lit dans la section de l'appel, pas une seconde fois dans l'activité.

## Vérifié
`tsc`, ESLint, captures en clair, sombre et mobile avec une API fictive.
