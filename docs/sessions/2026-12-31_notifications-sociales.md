# 2026-12-31 : notifications sociales (MDY-206, MDY-261)

## Objectif
Choisir les contenus annoncés, insérer les nouvelles variables et voir le résultat.

## Fait
- Cases « Contenus annoncés » à l'ajout et à la modification (YouTube seulement) ; la dernière ne se décoche pas. Le choix apparaît dans la liste.
- Variables de la plateforme sous l'éditeur, insérées au curseur, lues dans le catalogue du backend.
- Aperçu rendu comme Discord, avec une publication d'exemple et un choix du type.
- L'éditeur affiche le message par défaut ; non modifié, il reste `null` et suit le type publié.
- Correction : un émoji dans un texte passait à la ligne dans les aperçus Discord (page Messages comprise).

## Fichiers
- Créés : `components/social/message-preview.tsx`, `lib/social-message.ts`.
- Modifiés : `pages/modules/SocialNotificationsPage.tsx`, `lib/social-platforms.ts`, `services/guilds.ts`, `types/api.ts`, `components/kit/inputs.tsx`, `styles/discord-message.css`, traductions, `CLAUDE.md`, `docs/design-system.md`.

## Vérifications
`tsc -b`, `eslint`, build, captures Playwright avec une API simulée (clair, sombre, mobile), corps envoyés contrôlés. `fillTemplate` comparé au code du bot sur 3 000 messages tirés au hasard : résultats identiques. Rien n'a été testé contre le vrai backend.

## Suite
Déployer moddy-feeds, le bot, le backend, puis le dashboard.

## Ajout : longueur de la description
Champ « Longueur maximale de la description » (20 à 1500, 500 par défaut) sous l'éditeur, visible dès que le message contient `{description}`. L'aperçu suit.
