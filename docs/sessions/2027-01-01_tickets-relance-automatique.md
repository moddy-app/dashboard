# 2027-01-01 : tickets, relance automatique

## Objectif
Régler la relance automatique des membres qui ouvrent un ticket sans rien dire, et proposer le bouton « Relancer » du bot.

## Fait
- Sous-page « Relance automatique » dans une catégorie : interrupteur, délai, essais avant la fermeture.
- Dans « Équipe et permissions », les mentions passent sous « Quand la demande est décrite » si la relance est activée.
- Bouton « Relancer » ajouté au catalogue et aux boutons par défaut. Avant, le dashboard le retirait d'une liste personnalisée à l'enregistrement.

## Fichiers
`types/api.ts`, `lib/tickets.ts`, `components/tickets/config/category-views.tsx`, `pages/modules/TicketsPage.tsx`, traductions, `CLAUDE.md`.

## Vérifications
`tsc -b`, `eslint`, build, captures Playwright avec une API simulée (clair, sombre, mobile), corps envoyé contrôlé. Rien n'a été testé contre le vrai backend.

## Suite
Déployer le backend, puis le bot, puis le dashboard.

## État « en attente du membre »

Les tickets dont la relance automatique attend le membre (`follow_up_since` non nul)
ont leur propre groupe, en dernier : ils n'attendent personne dans l'équipe.

Délai minimum ramené de 10 à 5 minutes : avec deux relances, fermeture au bout de 10.

`follow_up_on_claim` : le minuteur peut partir à la prise en charge plutôt qu'à l'ouverture
(demande d'un serveur). Un ticket pris en charge peut alors être « en attente du membre ».
