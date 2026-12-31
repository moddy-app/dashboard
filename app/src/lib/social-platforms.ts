import { intToHex as colorIntToHex } from '@/lib/color'
import type { SocialPlatform } from '@/types/api'

// ─── Métadonnées par plateforme ────────────────────────────────────────────────
// Couleurs de marque et capacités. Les variables et les types de contenu viennent du
// catalogue du backend (`getSocialCatalog`), jamais d'ici.

export interface PlatformMeta {
  /** Couleur de marque (hex) — utilisée comme valeur par défaut du picker (embed_color null). */
  brandColor: string
  /** Le module supporte le toggle "afficher l'avatar" pour cette plateforme. */
  supportsAvatar: boolean
  /** Le module supporte le toggle "afficher le média" pour cette plateforme. */
  supportsMedia: boolean
  /** Plateforme désactivée côté backend (ex: Instagram réservé). */
  disabled: boolean
}

export const PLATFORM_META: Record<SocialPlatform, PlatformMeta> = {
  youtube: {
    brandColor: '#FF0000',
    supportsAvatar: true,
    supportsMedia: true,
    disabled: false,
  },
  twitch: {
    brandColor: '#9146FF',
    supportsAvatar: true,
    supportsMedia: true,
    disabled: false,
  },
  bluesky: {
    brandColor: '#1185FE',
    supportsAvatar: true,
    supportsMedia: false,
    disabled: false,
  },
  rss: {
    brandColor: '#EE802F',
    supportsAvatar: false,
    supportsMedia: false,
    disabled: false,
  },
  instagram: {
    brandColor: '#E1306C',
    supportsAvatar: true,
    supportsMedia: true,
    disabled: true,
  },
}

/** Ordre d'affichage des plateformes (instagram en dernier car désactivée). */
export const PLATFORM_ORDER: SocialPlatform[] = ['youtube', 'twitch', 'bluesky', 'rss', 'instagram']

// ─── Messages par défaut ─────────────────────────────────────────────────────────
// Texte que le bot utilise quand `message` est null (`DEFAULT_MESSAGES` et
// `TYPE_MESSAGES` de modules/social_notifications.py) : à garder identiques.

const DEFAULT_MESSAGES: Record<SocialPlatform, string> = {
  youtube:
    "## <:youtube:1515511923066671185> New video!\n{author} just posted a new video on {platform}: « {title} »\n{url}\n-# <t:{timestamp}:R>",
  bluesky:
    "## <:bluesky:1515511920235516024> New post!\n{author} just posted on {platform}.\n{url}\n-# <t:{timestamp}:R>",
  twitch:
    "## <:twitch:1515511921938399343> Live now!\n{author} is now live on {platform}: « {title} »\n{url}\n-# <t:{timestamp}:R>",
  rss:
    "## <:rss:1515511923951534160> New article!\nA new article was published: « {title} »\n{url}\n-# <t:{timestamp}:R>",
  instagram:
    "## <:instagram:0> New post!\n{author} just posted on {platform}.\n{url}\n-# <t:{timestamp}:R>",
}

/** Types dont le texte par défaut diffère de celui de la plateforme. */
const TYPE_MESSAGES: Partial<Record<string, string>> = {
  'youtube:short':
    "## <:youtube:1515511923066671185> New short!\n{author} just posted a new short on {platform}: « {title} »\n{url}\n-# <t:{timestamp}:R>",
  'youtube:live':
    "## <:youtube:1515511923066671185> Live now!\n{author} is now live on {platform}: « {title} »\n{url}\n-# <t:{timestamp}:R>",
}

export const defaultMessage = (platform: SocialPlatform, kind?: string): string =>
  TYPE_MESSAGES[`${platform}:${kind}`] ?? DEFAULT_MESSAGES[platform]

/** `null` si le texte est vide ou l'un des textes par défaut, qui suivent alors le type publié. */
export function customMessage(platform: SocialPlatform, message: string | null): string | null {
  const text = message?.trim()
  if (!text) return null
  const defaults = [defaultMessage(platform), defaultMessage(platform, 'short'), defaultMessage(platform, 'live')]
  return defaults.includes(text) ? null : message
}

// ─── Conversion couleur ─────────────────────────────────────────────────────────

/** `#FF0000` → `16711680`. */
export { hexToInt } from '@/lib/color'

/** `16711680` → `#ff0000`. */
export function intToHex(color: number): string {
  return colorIntToHex(color).toLowerCase()
}
