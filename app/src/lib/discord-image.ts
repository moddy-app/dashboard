/** Tailles que le CDN de Discord sait servir. */
const SIZES = [16, 32, 64, 128, 256, 512, 1024]

/**
 * Adresse d'une image Discord à la taille où elle s'affiche. Une autre adresse
 * (aperçu local, avatar par défaut) est rendue telle quelle.
 */
export function discordImageAt(src: string, cssWidth: number): string {
  if (!/^https:\/\/(cdn|media)\.discordapp\.(com|net)\/(avatars|icons|guilds)\//.test(src)) return src
  const pixels = cssWidth * (window.devicePixelRatio || 1)
  const url = new URL(src)
  url.searchParams.set("size", String(SIZES.find((s) => s >= pixels) ?? 1024))
  return url.href
}
