import { intToHex } from "@/lib/color"
import {
  MAX_WELCOME_DMS,
  MAX_WELCOME_MESSAGES,
  WELCOME_DEFAULT_ACCENT,
  type WelcomeChannelConfig,
  type WelcomeDmConfig,
  type WelcomeDmMessage,
  type WelcomeMessage,
} from "@/types/api"

// Page Bienvenue : deux modules du bot sur un même écran, `welcome_channel` (un
// message par salon) et `welcome_dm` (un seul message privé). Leurs configs
// restent séparées, et chaque écriture renvoie la liste complète.

export const WELCOME_KINDS = {
  channel: { moduleId: "welcome_channel", prefix: "wm_", max: MAX_WELCOME_MESSAGES },
  dm: { moduleId: "welcome_dm", prefix: "wdm_", max: MAX_WELCOME_DMS },
} as const

export type WelcomeKind = keyof typeof WELCOME_KINDS

/** Un message, d'un côté ou de l'autre : sans `channel_id`, il part en privé. */
export type WelcomeEntry = WelcomeDmMessage & Partial<Pick<WelcomeMessage, "channel_id" | "image">>

/** Longueur maximale d'un message, après `trim()`. */
export const WELCOME_MESSAGE_MAX = 1500

/** Variables remplacées littéralement à l'envoi. `{timestamp}` : `<t:{timestamp}:R>`. */
export const WELCOME_PLACEHOLDERS = [
  "{server}",
  "{user}",
  "{display_name}",
  "{username}",
  "{member_count}",
  "{timestamp}",
] as const

/**
 * Identifiant d'une nouvelle entrée : préfixe + 8 hex **minuscules**. Tiré une
 * seule fois, jamais régénéré : le bot reconnaît les entrées par leur id.
 */
export function generateWelcomeId(kind: WelcomeKind, existing: readonly { id: string }[]): string {
  const taken = new Set(existing.map((m) => m.id))
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.getRandomValues(new Uint8Array(4))
    const id = WELCOME_KINDS[kind].prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
    if (!taken.has(id)) return id
  }
  throw new Error("Could not generate a unique welcome message id")
}

/** `null` → la couleur que Moddy applique faute de choix. */
export const accentToHex = (color: number | null): string => intToHex(color ?? WELCOME_DEFAULT_ACCENT)

/** Messages d'une config absente ou incomplète, snowflakes en chaînes. */
export function readWelcomeEntries(
  config: WelcomeChannelConfig | WelcomeDmConfig | null | undefined
): WelcomeEntry[] {
  if (!config || !Array.isArray(config.messages)) return []
  return config.messages.map((m: WelcomeEntry) => ({
    ...m,
    ...(m.channel_id != null ? { channel_id: String(m.channel_id) } : {}),
    created_by: m.created_by != null ? String(m.created_by) : null,
  }))
}

/** Actif dès qu'un message l'est (et, côté salons, qu'il a son salon). */
export function isWelcomeActive(kind: WelcomeKind, config: unknown): boolean {
  return readWelcomeEntries(config as WelcomeChannelConfig).some(
    (m) => m.enabled && (kind === "dm" || !!m.channel_id)
  )
}

/** Remplacement littéral, comme le bot : une variable inconnue reste visible. */
export function fillPlaceholders(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((out, [key, value]) => out.split(`{${key}}`).join(value), template)
}
