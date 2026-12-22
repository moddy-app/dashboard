# Appels de sanctions (MDY-218)

## Fait
- Module `sanction_appeals` : forum, rôles, formulaire par étapes, sanctions concernées.
- Page « Appels » du serveur (liste filtrable par état, réponses, décision, lien vers le dossier).
- Page d'un dossier : section « Appel de la sanction » quand un appel existe.
- Brique `AnswerCard` ajoutée au kit et à la galerie.

## Choix
- La configuration et les appels sont sur deux pages, comme les tickets.
- Aucune décision depuis le dashboard : seul le bot peut lever une sanction. La page
  renvoie vers le post Discord.

## À savoir
- Demande le backend de la branche `feature/ban-appeals`.
