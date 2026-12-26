// Couleurs des images dessinées par Moddy (cartes de niveau et de solde, image
// de bienvenue). Mêmes calculs que le bot : les aperçus en dépendent.

/** Fond sombre des images, texte secondaire. */
export const CARD_BASE = "#14151B"
export const CARD_MUTED = "#BABDC9"

type Rgb = [number, number, number]

const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const toHex = (rgb: number[]) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`

/** Clarté perçue, de 0 à 255. */
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex)
  return 0.299 * r + 0.587 * g + 0.114 * b
}

/** Éclaircie jusqu'à ressortir sur le fond sombre. */
export function readable(hex: string): string {
  let color = hex
  while (luminance(color) < 150) color = toHex(toRgb(color).map((c) => Math.min(255, c + Math.floor((255 - c) / 8) + 1)))
  return color
}

/** Mélange : 0 = `a`, 1 = `b`. */
export function mix(a: string, b: string, amount: number): string {
  const to = toRgb(b)
  return toHex(toRgb(a).map((c, i) => c + (to[i] - c) * amount))
}

function toHsv([r, g, b]: Rgb): { h: number; s: number; v: number } {
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  const h =
    range === 0
      ? 0
      : max === r
        ? ((g - b) / range + 6) % 6
        : max === g
          ? (b - r) / range + 2
          : (r - g) / range + 4
  return { h, s: max === 0 ? 0 : range / max, v: max / 255 }
}

function fromHsv(h: number, s: number, v: number): string {
  const channel = (n: number) => {
    const k = (n + h) % 6
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))
  }
  return toHex([channel(5), channel(3), channel(1)])
}

/**
 * La couleur la plus vive qui occupe vraiment une partie de l'image, assez
 * claire pour l'éclairer ; `null` pour une image grise. Le bot regroupe les
 * couleurs un peu autrement : la teinte peut différer légèrement.
 */
export function livelyColor(pixels: Uint8ClampedArray): string | null {
  const groups = new Map<number, { count: number; sum: Rgb }>()
  for (let i = 0; i < pixels.length; i += 4) {
    const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]] as Rgb
    const key = (rgb[0] >> 6) * 16 + (rgb[1] >> 6) * 4 + (rgb[2] >> 6)
    const group = groups.get(key) ?? { count: 0, sum: [0, 0, 0] as Rgb }
    group.count++
    rgb.forEach((c, n) => (group.sum[n] += c))
    groups.set(key, group)
  }
  let best: { score: number; h: number; s: number; v: number } | null = null
  for (const { count, sum } of groups.values()) {
    const { h, s, v } = toHsv(sum.map((c) => c / count) as Rgb)
    if (s < 0.25 || v < 0.25) continue
    const score = Math.sqrt(count) * s * v
    if (!best || score > best.score) best = { score, h, s, v }
  }
  return best && fromHsv(best.h, Math.max(best.s, 0.5), Math.max(best.v, 0.8))
}
