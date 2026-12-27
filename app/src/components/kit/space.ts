/**
 * Toutes les distances du kit. Aucune brique n'en invente une autre.
 *
 * Une seule idée : plus deux éléments sont liés, plus ils sont proches. Chaque
 * niveau est nettement plus grand que celui qu'il contient :
 *
 *   2 titre → aide   8 dans un groupe   12 titre de section → carte
 *   16 bord de carte → texte   40 section → section   48 haut de page (16 avec un retour)
 *
 * Et une seule ligne de départ : titre de page, titres de section et textes des
 * lignes commencent tous à `inset` du bord de la carte.
 */
export const space = {
  /** Marge de la page. */
  page: "px-3 pt-8 pb-28 @[640px]/kit:px-6 @[640px]/kit:pt-12",
  /** Sous-page : le lien de retour suit de près le fil d'Ariane. */
  pageBack: "pt-4 @[640px]/kit:pt-4",
  /** Marge d'une page large : son contenu n'a pas de carte, `inset` y est inclus. */
  pageWide: "px-4 pt-8 pb-28 @[640px]/kit:px-10 @[640px]/kit:pt-10",
  /** Bord de carte → texte. */
  inset: "px-4",
  /** Titre → texte d'aide. */
  hint: "gap-0.5",
  /** Éléments d'un même groupe. */
  group: "gap-2",
  /** Titre de section → sa carte. */
  heading: "gap-3",
  /** Section → section. */
  sections: "gap-10",
  /** En-tête de page → contenu. */
  header: "gap-8",
  /** Hauteur d'une ligne de réglage. */
  row: "min-h-15 py-3",
} as const
