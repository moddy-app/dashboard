import { hexToInt, intToHex } from "@/lib/color"
import { DEFAULT_CROP, type ImageCrop } from "@/lib/image-crop"
import {
  WELCOME_IMAGE_DEFAULT_PRESET,
  WELCOME_IMAGE_MAX_BYTES,
  WELCOME_IMAGE_PRESETS,
  WELCOME_IMAGE_TEXT_MAX,
  type WelcomeImage,
  type WelcomeImageBackgroundType,
  type WelcomeMessage,
} from "@/types/api"

// Helpers de l'image de bienvenue (module welcome_channel). Le bot dessine la
// bannière ; ces fonctions décrivent le même réglage côté dashboard et en
// reproduisent l'aperçu (couleur du fond, couleur du texte).

const BACKGROUND_TYPES: readonly WelcomeImageBackgroundType[] = ["preset", "color", "image"]
const SHA256_RE = /^[0-9a-f]{64}$/

/** Image désactivée, fond prédéfini par défaut, texte vide. */
export function defaultWelcomeImage(): WelcomeImage {
  return {
    enabled: false,
    background_type: "preset",
    background_preset: WELCOME_IMAGE_DEFAULT_PRESET,
    background_color: null,
    background_image: null,
    text: "",
  }
}

/**
 * Normalise ce que le backend renvoie (objet absent, partiel ou malformé) sans
 * jamais lever : même tolérance que le bot à la lecture.
 */
export function readWelcomeImage(raw: unknown): WelcomeImage {
  const base = defaultWelcomeImage()
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return base
  const r = raw as Record<string, unknown>
  const type = BACKGROUND_TYPES.find((v) => v === r.background_type) ?? base.background_type
  const preset =
    typeof r.background_preset === "string" && r.background_preset in WELCOME_IMAGE_PRESETS
      ? r.background_preset
      : base.background_preset
  const color =
    typeof r.background_color === "number" &&
    Number.isInteger(r.background_color) &&
    r.background_color >= 0 &&
    r.background_color <= 0xffffff
      ? r.background_color
      : null
  const image =
    typeof r.background_image === "string" && SHA256_RE.test(r.background_image)
      ? r.background_image
      : null
  return {
    enabled: r.enabled === true,
    background_type: type,
    background_preset: preset,
    background_color: color,
    background_image: image,
    text: typeof r.text === "string" ? r.text.trim().slice(0, WELCOME_IMAGE_TEXT_MAX) : "",
  }
}

/**
 * Couleur d'un fond « couleur » en hex : le préréglage nommé, la couleur libre,
 * ou le préréglage par défaut. `null` quand le fond est une image.
 */
export function imageColorHex(image: WelcomeImage): string {
  if (image.background_type === "color" && image.background_color !== null) {
    return intToHex(image.background_color)
  }
  return WELCOME_IMAGE_PRESETS[image.background_preset] ?? WELCOME_IMAGE_PRESETS[WELCOME_IMAGE_DEFAULT_PRESET]
}

/**
 * Hex choisi dans le sélecteur → réglage de fond. Une teinte identique à un
 * préréglage devient ce préréglage (le bot l'affiche tel quel dans ses propres
 * écrans) ; toute autre est une couleur libre. `null` = préréglage par défaut.
 */
export function colorToBackground(hex: string | null): Pick<
  WelcomeImage,
  "background_type" | "background_preset" | "background_color"
> {
  if (hex === null) {
    return {
      background_type: "preset",
      background_preset: WELCOME_IMAGE_DEFAULT_PRESET,
      background_color: null,
    }
  }
  const upper = hex.toUpperCase()
  const preset = Object.entries(WELCOME_IMAGE_PRESETS).find(([, value]) => value.toUpperCase() === upper)
  if (preset) {
    return { background_type: "preset", background_preset: preset[0], background_color: null }
  }
  return {
    background_type: "color",
    background_preset: WELCOME_IMAGE_DEFAULT_PRESET,
    background_color: hexToInt(upper),
  }
}

// ── Palette Material (miroir de `tools.welcome_image.palette` côté bot) ────────

type Hls = [number, number, number]

/** `colorsys.rgb_to_hls` de Python : composantes et résultat entre 0 et 1. */
function rgbToHls(r: number, g: number, b: number): Hls {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const sum = max + min
  const l = sum / 2
  if (min === max) return [0, l, 0]
  const range = max - min
  const s = l <= 0.5 ? range / sum : range / (2 - max - min)
  const rc = (max - r) / range
  const gc = (max - g) / range
  const bc = (max - b) / range
  const h = r === max ? bc - gc : g === max ? 2 + rc - bc : 4 + gc - rc
  return [(((h / 6) % 1) + 1) % 1, l, s]
}

/** `colorsys.hls_to_rgb` de Python. */
function hlsToRgb(h: number, l: number, s: number): [number, number, number] {
  if (s === 0) return [l, l, l]
  const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s
  const m1 = 2 * l - m2
  const channel = (hue: number) => {
    const x = ((hue % 1) + 1) % 1
    if (x < 1 / 6) return m1 + (m2 - m1) * x * 6
    if (x < 0.5) return m2
    if (x < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - x) * 6
    return m1
  }
  return [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)]
}

const toHex = (rgb: readonly number[]) =>
  `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("").toUpperCase()}`

function hexToUnit(hex: string): [number, number, number] {
  const value = hexToInt(hex)
  return [((value >> 16) & 0xff) / 255, ((value >> 8) & 0xff) / 255, (value & 0xff) / 255]
}

/** Les couleurs d'une bannière, toutes dérivées d'une seule teinte (`#RRGGBB`). */
export interface ImagePalette {
  primary: string
  onPrimary: string
  /** Carte. */
  container: string
  /** Nom. */
  onContainer: string
  /** Ligne de texte. */
  onVariant: string
  /** Autour de la carte et anneau de l'avatar. */
  surface: string
  /** Ombre de la carte. */
  shadow: string
}

/**
 * Palette tonale d'une couleur de fond : surface claire, carte douce, encre
 * foncée. Une teinte presque grise (préréglages `dark` et `grey`) reste neutre.
 */
export function imagePalette(seedHex: string): ImagePalette {
  const [h, lightness, saturation] = rgbToHls(...hexToUnit(seedHex))
  const neutral = saturation < 0.15
  const tonal = neutral ? 0.08 : Math.min(Math.max(saturation, 0.45), 0.75)
  const tone = (l: number, s: number = saturation) => toHex(hlsToRgb(h, l, s))
  const primary = tone(lightness > 0.5 ? 0.4 : Math.min(lightness, 0.42), neutral ? 0.08 : saturation)
  return {
    primary,
    onPrimary: imageTextColor(primary),
    container: tone(0.9, tonal),
    onContainer: tone(0.12, tonal),
    onVariant: tone(0.3, neutral ? 0.12 : 0.25),
    surface: tone(0.965, neutral ? 0.1 : 0.35),
    shadow: tone(0.2, 0.3),
  }
}

/** Luminance relative WCAG, 0 (noir) à 1 (blanc). */
function luminance(hex: string): number {
  const value = hexToInt(hex)
  const channel = (shift: number) => {
    const c = ((value >> shift) & 0xff) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
}

/** Texte sombre sur un fond clair, blanc sinon — même seuil que le bot. */
export function imageTextColor(backgroundHex: string): string {
  return luminance(backgroundHex) > 0.4 ? "#1A1A1E" : "#FFFFFF"
}

/**
 * Les champs de l'image qui comptent pour savoir si deux réglages sont
 * identiques (le texte est comparé rogné, comme le bot le stocke).
 */
export function sameWelcomeImage(a: WelcomeImage, b: WelcomeImage): boolean {
  return (
    a.enabled === b.enabled &&
    a.background_type === b.background_type &&
    a.background_preset === b.background_preset &&
    a.background_color === b.background_color &&
    a.background_image === b.background_image &&
    a.text.trim() === b.text.trim()
  )
}

/** Brouillon des réglages d'image, tel que le formulaire le manipule. */
export interface ImageDraft {
  enabled: boolean
  mode: "color" | "image"
  /** `#RRGGBB`, `null` = préréglage par défaut. Conservé quand on passe en mode image. */
  color: string | null
  text: string
  /** Empreinte de l'image déjà stockée pour ce message. */
  storedImage: string | null
  /** Fichier à envoyer, pas encore envoyé : le choix recadré, ou tel quel tant qu'on n'a pas touché au cadrage. */
  file: File | null
  /** Fichier choisi, avant recadrage : le cadrage repart toujours de lui. */
  source: File | null
  crop: ImageCrop
}

export function emptyImageDraft(): ImageDraft {
  return {
    enabled: false,
    mode: "color",
    color: null,
    text: "",
    storedImage: null,
    file: null,
    source: null,
    crop: DEFAULT_CROP,
  }
}

export function imageDraftFromMessage(message: WelcomeMessage): ImageDraft {
  const image = readWelcomeImage(message.image)
  let color: string | null = null
  if (image.background_type === "color" && image.background_color !== null) {
    color = intToHex(image.background_color)
  } else if (image.background_preset !== WELCOME_IMAGE_DEFAULT_PRESET) {
    color = WELCOME_IMAGE_PRESETS[image.background_preset]
  }
  return {
    enabled: image.enabled,
    mode: image.background_type === "image" ? "image" : "color",
    color,
    text: image.text,
    storedImage: image.background_image,
    file: null,
    source: null,
    crop: DEFAULT_CROP,
  }
}

/**
 * Réglages à écrire dans la config. `sha256` est l'empreinte de l'image de fond
 * à référencer (celle qui vient d'être envoyée, ou celle déjà stockée).
 */
export function buildImage(draft: ImageDraft, sha256: string | null): WelcomeImage {
  const background = colorToBackground(draft.color)
  const isPicture = draft.mode === "image" && sha256 !== null
  return {
    enabled: draft.enabled,
    ...background,
    background_type: isPicture ? "image" : background.background_type,
    background_image: isPicture ? sha256 : null,
    text: draft.text.trim(),
  }
}

/** Fichier choisi à rejeter avant l'envoi : clé d'erreur, ou `null` s'il convient. */
export function imageFileError(file: File): "notAnImage" | "tooLarge" | null {
  if (!file.type.startsWith("image/")) return "notAnImage"
  if (file.size > WELCOME_IMAGE_MAX_BYTES) return "tooLarge"
  return null
}
