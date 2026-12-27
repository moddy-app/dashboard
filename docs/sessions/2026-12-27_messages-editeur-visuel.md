# 2026-12-27 : éditeur visuel des messages (MDY-199)

## Objectif
Refaire la page « Messages » : plus intuitive, plus de possibilités, aperçu fidèle à Discord et cliquable, boutons qui agissent, nom et image d'expéditeur.

## Ce qui a été fait
- **Écriture dans le message** (`components/messages/canvas.tsx`) : textes modifiés sur place, ajout entre deux blocs, glisser-déposer, barre d'outils fixe en haut (posée sur l'élément, elle cachait son voisin).
- **Réglages à droite** (`inspector-views.tsx`), en fenêtre du bas sur mobile.
- **Actions au clic** : rôles, message dans un salon, ticket, réponse privée ; bouton « … » et menus de sélection compris.
- **Essai** (`try-view.tsx`) : tout se clique, rien n'est envoyé ; phrases du bot recopiées sous `messages.bot`.
- **Expéditeur** : nom et adresse d'image (webhook), figé une fois publié.
- **Brouillons** gardés dans le navigateur (`lib/message-drafts.ts`, 10 au plus par serveur), annuler / rétablir, messages de départ (`starters.ts`).
- **Rendu Discord** (`components/discord-message/`, `styles/discord-message.css`) porté de `moddy/devtools/preview`.
- **Kit** : `EditorPage`, `EditorPanel`, `EditorTools`, `EditorFrame`, `EditorNote`, `Segmented`, exemple « Document » dans `/design`.
- Les archives de tickets retrouvent leur rendu d'origine : leurs ajouts ne servaient qu'à l'ancien aperçu.

## Décisions
- Pas d'envoi de fichier pour l'image de l'expéditeur : une adresse, comme les images du message.
- Un rôle qui donne des pouvoirs reste visible, désactivé avec la raison ; le bot refuse aussi.
- discord.builders : inspiration seulement, `components-sdk/` est sous licence PolyForm Noncommercial, aucun code repris.

## Vérifié
Chromium avec une API fictive, clair, sombre, 1440 et 390 px, français et anglais : création, déplacement, réponse, essai, envoi, modification, modèle, brouillon, refus du bot (l'élément fautif est sélectionné), JSON. Le corps envoyé est relu par `core/custommessages/model.py`. **Pas** essayé sur un vrai serveur Discord.

## À savoir
- Déployer le bot, puis le backend, puis le dashboard.
- Discord ne prévient pas quand on reprend le choix déjà sélectionné d'un menu.
