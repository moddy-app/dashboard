# 2026-12-23 — Fenêtres centrées en hauteur

## Objectif
Les fenêtres du dashboard n'étaient jamais centrées verticalement.

## Cause et correction
- `kit/modal.tsx` était accrochée à 14 % du haut (`sm:top-[14vh] sm:translate-y-0`) pour que
  son titre ne bouge pas quand elle grandit. Retiré : elle suit le centrage de `DialogContent`.
- `ui/command.tsx` (recherche ⌘K) était au tiers de l'écran et dépassait en bas à 600 px de
  haut. Centrée ; `command-menu.tsx` donne à la liste une hauteur fixe, sinon le champ
  sauterait pendant la frappe.
- Règle ajoutée dans `docs/design-system.md`.

## Vérifié
Marges haute et basse mesurées égales en 1440 × 900, 1280 × 600 et 390 × 844 : `Modal`,
confirmation, recherche (vide et filtrée), paramètres (API simulée).
