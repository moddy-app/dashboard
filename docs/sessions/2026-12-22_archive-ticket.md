# Refonte de la page d'archive d'un ticket

**Date** : 2026-12-22. **Objectif** : refaire `/transcripts/:key` au style du kit, sans toucher au rendu des messages.

## Tâches accomplies

- Nouvelles briques `ReaderPage` et `StandalonePage` (`components/kit/reader.tsx`), dans la galerie `/design?page=reader`.
- Plus d'encadrés ni d'onglets : une feuille pour la conversation, les informations à droite sans carte.
- Le fil de l'équipe a sa page (`?thread=staff`).
- Recherche dans l'en-tête : le premier résultat s'affiche à la frappe, Entrée ou les flèches passent au suivant.
- Informations sans doublon : taille retirée, chaque personne citée une fois, avec sa photo. « Fermé par »
  s'affiche aussi quand le ticket avait été pris en charge par quelqu'un d'autre.
- Retour : va à l'accueil quand la page a été ouverte depuis Discord.
- Citations : une mention y est nommée au lieu d'afficher `<@identifiant>`.

## Notes

- `[data-kit]` s'arrête à l'en-tête et aux propriétés : l'échelle de texte du kit réduirait les messages.
- `kit.css` ajoute une marge aux voisins d'un `[data-kit]` : dans `ReaderPage`, il est donc posé un niveau plus bas.
- Testé avec des données fictives : recherche, fil d'équipe, téléchargement, 404, archive de 900 messages, mobile, sombre.

## Reste à voir

- `DiscordMarkup` n'affiche pas les retours à la ligne simples dans une archive (défaut antérieur, non modifié).
