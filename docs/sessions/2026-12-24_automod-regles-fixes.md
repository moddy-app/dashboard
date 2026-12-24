# 2026-12-24 — Règles fixes dans « AutoMod Discord » (MDY-230)

Branche `feature/automod-rules`.

## Fait

- Page « Filtres de messages » (7 filtres, une sous-page chacun).
- Sanction et exceptions par règle, à la place de « Exclusion temporaire » ;
  une valeur enregistrée s'affiche en mute. fr et en.

## Fichiers

`app/src/pages/modules/DiscordAutomodPage.tsx`, `lib/` et
`types/discord-automod.ts`, `locales/{fr,en}/translation.json`,
`docs/API_ENDPOINTS.md`.

## Vérifications

`tsc -b` et ESLint passent. Regardé avec de fausses données : bureau clair,
390 px sombre, enregistrement ; le corps envoyé est accepté par le schéma du
backend et relu à l'identique par le bot. Pas essayé avec le vrai backend.
