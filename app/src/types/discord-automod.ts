// Module `discord_automod` : des règles écrites par Moddy dans l'AutoMod de Discord.

export type DiscordAutomodRuleId =
  | 'words'
  | 'invites'
  | 'links'
  | 'scams'
  | 'mentions'
  | 'spam'
  | 'presets'
  | 'profiles'

export type DiscordAutomodCategory = 'profanity' | 'sexual_content' | 'slurs'

export type DiscordAutomodAction = 'warn' | 'mute' | 'kick' | 'ban'

/** `delete` : le message est bloqué ou retiré, sans sanction. */
export type DiscordAutomodRuleAction = 'delete' | DiscordAutomodAction

/** Ce que porte chaque règle : son action et ses propres exceptions. */
export interface DiscordAutomodSanction {
  action: DiscordAutomodRuleAction
  /** `mute` et `ban` ; 0 pour un ban : définitif. */
  duration_seconds: number
  exempt_role_ids: string[]
  exempt_channel_ids: string[]
}

/** Toutes les protections partagent cette forme ; chacune n'utilise que ses champs. */
export interface DiscordAutomodProtections {
  words: DiscordAutomodSanction & {
    enabled: boolean
    message: string
    words: string[]
    allowed: string[]
    partial: boolean
    anti_bypass: boolean
  }
  invites: DiscordAutomodSanction & { enabled: boolean; message: string; allowed: string[] }
  links: DiscordAutomodSanction & { enabled: boolean; message: string; allowed: string[] }
  scams: DiscordAutomodSanction & { enabled: boolean; message: string }
  mentions: DiscordAutomodSanction & { enabled: boolean; message: string; limit: number; raid_protection: boolean }
  spam: DiscordAutomodSanction & { enabled: boolean; message: string }
  presets: DiscordAutomodSanction & { enabled: boolean; message: string; categories: DiscordAutomodCategory[]; allowed: string[] }
  profiles: DiscordAutomodSanction & { enabled: boolean; words: string[]; allowed: string[] }
}

/** Les règles que Moddy applique lui-même en lisant les messages. */
export type DiscordAutomodFilterId =
  | 'flood'
  | 'duplicate'
  | 'caps'
  | 'emojis'
  | 'repeated'
  | 'tokens'
  | 'files'

export type DiscordAutomodThreshold = 'messages' | 'seconds' | 'percent' | 'min_length' | 'max'

/** Chaque filtre n'utilise que ses seuils. */
export type DiscordAutomodFilter = DiscordAutomodSanction & { enabled: boolean } & Partial<
    Record<DiscordAutomodThreshold, number>
  >

export type DiscordAutomodFilters = Record<DiscordAutomodFilterId, DiscordAutomodFilter>

export interface DiscordAutomodStep {
  id: string
  count: number
  action: DiscordAutomodAction
  /** 0 : sans durée (avertissement, expulsion, ban définitif). */
  duration_seconds: number
}

export type DiscordAutomodDetectionId = 'mass_join' | 'young_accounts' | 'suspicious'

export type DiscordAutomodReaction = 'alert' | 'kick' | 'lockdown'

export interface DiscordAutomodDetection {
  enabled: boolean
  joins: number
  seconds: number
  action: DiscordAutomodReaction
  /** `young_accounts` seulement. */
  max_age_days?: number
}

export interface DiscordAutomodAntiraid {
  mass_join: DiscordAutomodDetection
  young_accounts: DiscordAutomodDetection
  suspicious: DiscordAutomodDetection
  lockdown: {
    /** 0 : jusqu'à la levée à la main. */
    minutes: number
    pause_invites: boolean
    lock_channels: boolean
    kick_new_joins: boolean
  }
  ping_role_id: string | null
}

/** Le verrouillage en cours, écrit par le bot. */
export interface DiscordAutomodLockdown {
  reason: string | null
  started_at: string | null
  /** `null` : jusqu'à la levée à la main. */
  until: string | null
  channels: number
  invites_paused: boolean
}

export interface DiscordAutomodConfig {
  alert_channel_id: string | null
  exempt_role_ids: string[]
  exempt_channel_ids: string[]
  protections: DiscordAutomodProtections
  escalation: { window_minutes: number; steps: DiscordAutomodStep[] }
  antiraid: DiscordAutomodAntiraid
  filters: DiscordAutomodFilters
}

/**
 * Où en est une règle dans Discord. `forbidden` et `rejected` ne sont connus
 * que du bot, à l'enregistrement.
 */
export type DiscordAutomodRuleStatus =
  | 'off'
  | 'empty'
  | 'paused'
  | 'active'
  | 'limit'
  | 'missing'
  | 'forbidden'
  | 'rejected'

export type DiscordAutomodRuleStatuses = Partial<Record<DiscordAutomodRuleId, DiscordAutomodRuleStatus>>

/** Accusé du bot renvoyé sous `_apply` par le `PUT` et le `DELETE`. */
export interface DiscordAutomodApply {
  ok?: boolean
  error?: string
  rules?: DiscordAutomodRuleStatuses
}
