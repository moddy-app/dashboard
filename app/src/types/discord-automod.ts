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

/** Toutes les protections partagent cette forme ; chacune n'utilise que ses champs. */
export interface DiscordAutomodProtections {
  words: {
    enabled: boolean
    message: string
    timeout_seconds: number
    words: string[]
    allowed: string[]
    partial: boolean
    anti_bypass: boolean
  }
  invites: { enabled: boolean; message: string; timeout_seconds: number; allowed: string[] }
  links: { enabled: boolean; message: string; timeout_seconds: number; allowed: string[] }
  scams: { enabled: boolean; message: string; timeout_seconds: number }
  mentions: { enabled: boolean; message: string; timeout_seconds: number; limit: number; raid_protection: boolean }
  spam: { enabled: boolean; message: string }
  presets: { enabled: boolean; message: string; categories: DiscordAutomodCategory[]; allowed: string[] }
  profiles: { enabled: boolean; words: string[]; allowed: string[] }
}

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
