import { ApiError } from "@/lib/auth"
import { intToHex } from "@/lib/color"
import type { WelcomeImage, WelcomeImageStyle } from "@/types/api"

// Image jointe à un message de bienvenue : réglages stockés dans l'entrée,
// limites et couleurs prêtes à l'emploi recopiées du bot (tools/welcome_image.py).

export const WELCOME_IMAGE_STYLES: readonly WelcomeImageStyle[] = ["glow", "simple", "centered", "portrait"]
export const WELCOME_IMAGE_TEXT_MAX = 60
/** Taille de l'image dessinée, donc du fond envoyé. */
export const WELCOME_IMAGE_SIZE = { width: 1200, height: 420 }
export const WELCOME_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"]
/** `{timestamp}` n'a pas de sens sur une image. */
export const WELCOME_IMAGE_PLACEHOLDERS = ["{display_name}", "{username}", "{server}", "{member_count}"]

/** Couleurs nommées de la config ; le nuancier les propose en premier. */
const PRESETS: Record<string, string> = {
  blurple: "#5865F2",
  dark: "#1E1F22",
  grey: "#4E5058",
  green: "#2D7D46",
  teal: "#1A8C8C",
  yellow: "#F0B232",
  orange: "#E67E22",
  red: "#C0392B",
  pink: "#D65DA4",
  purple: "#8E44AD",
}
export const WELCOME_IMAGE_SWATCHES = Object.values(PRESETS)

const DEFAULTS: WelcomeImage = {
  enabled: false,
  style: "glow",
  background_type: "preset",
  background_preset: "blurple",
  background_color: null,
  background_image: null,
  text: "",
}

export const readWelcomeImage = (raw: Partial<WelcomeImage> | null | undefined): WelcomeImage => ({
  ...DEFAULTS,
  ...raw,
})

/** Couleur du fond ; avec `avatar`, celle des avatars sans couleur. */
export function imageColor(image: WelcomeImage): string {
  return image.background_type !== "preset" && image.background_color !== null
    ? intToHex(image.background_color)
    : (PRESETS[image.background_preset] ?? PRESETS.blurple)
}

/** Ce que l'admin choisit : une couleur nommée reste une couleur. */
export type ImageBackground = "color" | "avatar" | "image"

export const imageBackground = (image: WelcomeImage): ImageBackground =>
  image.background_type === "preset" ? "color" : image.background_type

export function withBackground(image: WelcomeImage, background: ImageBackground): WelcomeImage {
  if (background !== "color") return { ...image, background_type: background }
  return { ...image, background_type: image.background_color === null ? "preset" : "color" }
}

/**
 * Clé i18n (`modules.welcome_channel.image.errors.*`) d'un envoi refusé, `null`
 * quand le refus ne vient pas de l'image.
 */
export function imageUploadErrorKey(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  switch (error.detail) {
    case "image_too_large":
      return "tooLarge"
    case "invalid_image_type":
      return "unreadable"
    case "bot_unavailable":
      return "unavailable"
    case "welcome_image_background_missing":
      return "missing"
    default:
      return error.status === 413 ? "tooLarge" : null
  }
}
