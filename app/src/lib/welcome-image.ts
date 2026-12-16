import { hexToInt, intToHex } from "@/lib/color"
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
  /** Fichier choisi, pas encore envoyé. */
  file: File | null
}

export function emptyImageDraft(): ImageDraft {
  return { enabled: false, mode: "color", color: null, text: "", storedImage: null, file: null }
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
