// Module Vocaux temporaires (`temp_voice`).
//
// Le dashboard **configure** et **consulte** : il ne crée, ne renomme et ne
// supprime aucun vocal. La ligne d'un vocal en base est ce qui le rend
// temporaire, et le propriétaire le gère depuis le panneau posté dans le chat
// du vocal. Les snowflakes restent des chaînes de bout en bout.

export type TempVoiceAction =
  | 'rename'
  | 'limit'
  | 'lock'
  | 'hide'
  | 'settings'
  | 'invite'
  | 'kick'
  | 'block'
  | 'access'
  | 'transfer'
  | 'waiting_room'
  | 'delete'

export type TempVoiceOwnerLeft = 'claim' | 'transfer' | 'keep'
export type TempVoiceWaitingRoom = 'off' | 'optional' | 'auto'

/**
 * Config éditable. **Pas de clé `enabled`** : le module est actif dès qu'un
 * salon créateur est configuré, et se met en pause par `state`.
 */
export interface TempVoiceConfig {
  creator_channel_ids: string[]
  category_id: string | null
  name_template: string
  /** `0` = illimité. */
  default_limit: number
  max_limit: number
  default_locked: boolean
  actions: TempVoiceAction[]
  /** Secondes avant la suppression d'un vocal vide. */
  empty_delay: number
  max_per_user: number
  owner_left: TempVoiceOwnerLeft
  waiting_room: TempVoiceWaitingRoom
  manager_role_ids: string[]
  logs_channel_id: string | null
  log_lifecycle: boolean
  log_settings: boolean
  log_members: boolean
}

export type TempVoiceLogGroup = 'lifecycle' | 'settings' | 'members'

export interface TempVoiceCatalog {
  creators_max: number
  manager_roles_max: number
  name_template_max: number
  placeholders: string[]
  limit_min_max: number
  limit_max: number
  actions: TempVoiceAction[]
  empty_delays: number[]
  max_per_user: number[]
  owner_left: TempVoiceOwnerLeft[]
  waiting_room: TempVoiceWaitingRoom[]
  log_actions: { action: string; group: TempVoiceLogGroup }[]
}

export interface TempVoiceChannelCheck {
  /** `creator_channel_ids`, `category_id` ou `logs_channel_id`. */
  field: string
  channel_id: string
  exists: boolean
  unsupported_type: boolean
  /** `view_channel`, `connect`, `move_members`… */
  missing: string[]
}

export interface TempVoiceDiagnostics {
  guild_id: string
  configured: boolean
  active: boolean
  required_guild_permissions: string[]
  /** `false` = Discord n'a pas répondu : aucune alerte, ce n'est pas une erreur. */
  checked: boolean
  missing_guild_permissions: string[]
  channels: TempVoiceChannelCheck[]
}

export interface TempVoiceSummary {
  total: number
  /** Vocaux dont le compte à rebours de suppression tourne. */
  empty: number
  locked: number
  hidden: number
  with_waiting_room: number
  owners: number
}

export interface TempVoiceChannel {
  channel_id: string
  owner_id: string
  creator_channel_id: string | null
  waiting_channel_id: string | null
  name: string
  /** `0` = illimité. */
  user_limit: number
  locked: boolean
  hidden: boolean
  created_at: string | null
  /** Début du compte à rebours de suppression ; `null` = occupé. */
  empty_since: string | null
  invited: string[]
  blocked: string[]
  temporary: string[]
}

export interface TempVoiceChannelPage {
  channels: TempVoiceChannel[]
  total: number
}

export interface TempVoiceLogEntry {
  id: string
  channel_id: string | null
  actor_id: string | null
  target_id: string | null
  action: string
  group: TempVoiceLogGroup | null
  details: Record<string, unknown>
  created_at: string | null
}

export interface TempVoiceLogPage {
  logs: TempVoiceLogEntry[]
  total: number
}
