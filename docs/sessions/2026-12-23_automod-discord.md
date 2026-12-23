# Page AutoMod Discord (MDY-228)

## Fait
- Module `discord_automod` : page d'accueil (huit protections, salon d'alertes),
  une page par protection, sanctions progressives et exceptions.
- État de chaque règle lu dans Discord, et accusé du bot après enregistrement.
- Textes français et anglais.

## Vérifié
`tsc -b`, `eslint`, rendu 1440×900 clair et 390×844 sombre avec de fausses
données (aucune connexion Discord), et le corps envoyé à l'enregistrement.
