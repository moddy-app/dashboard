import { CHANNEL_TYPES } from '@/types/api'
import type { Channel, Role } from '@/types/api'
import type {
  TempVoiceAction,
  TempVoiceCatalog,
  TempVoiceChannel,
  TempVoiceChannelPage,
  TempVoiceConfig,
  TempVoiceDiagnostics,
  TempVoiceLogEntry,
  TempVoiceLogGroup,
  TempVoiceLogPage,
  TempVoiceOwnerLeft,
  TempVoiceSummary,
  TempVoiceWaitingRoom,
} from '@/types/temp-voice'

// Helpers du module Vocaux temporaires (`temp_voice`). Les snowflakes restent
// des chaînes de bout en bout : aucun `Number()` ici, ils seraient arrondis
// au-delà de 2^53. Les règles ci-dessous sont celles du backend
// (`app/modules/specs/temp_voice.py`) et du bot (`tempvoice/config.py`).

// ─── Lecture défensive ────────────────────────────────────────────────────────

type Raw = Record<string, unknown>

function asRecord(value: unknown): Raw {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {}
}

function asSnowflake(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  return String(value)
}

function asSnowflakes(value: unknown): string[] {
  return Array.isArray(value) ? value.map(asSnowflake).filter((v): v is string => v !== null) : []
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asChoice<T extends string | number>(value: unknown, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly unknown[]).includes(value) ? (value as T) : fallback
}

// ─── Catalogue ────────────────────────────────────────────────────────────────

export const TEMP_VOICE_ACTIONS: readonly TempVoiceAction[] = [
  'rename',
  'limit',
  'lock',
  'hide',
  'settings',
  'invite',
  'kick',
  'block',
  'access',
  'transfer',
  'waiting_room',
  'delete',
]

export const TEMP_VOICE_OWNER_LEFT: readonly TempVoiceOwnerLeft[] = ['claim', 'transfer', 'keep']
export const TEMP_VOICE_WAITING_ROOM: readonly TempVoiceWaitingRoom[] = ['off', 'optional', 'auto']

export const DEFAULT_NAME_TEMPLATE = '{user}'
export const MAX_CHANNEL_NAME = 100

/**
 * Valeurs de repli, **uniquement** si `/catalog` n'a pas répondu : la source de
 * vérité est le backend.
 */
export const FALLBACK_TEMP_VOICE_CATALOG: TempVoiceCatalog = {
  creators_max: 5,
  manager_roles_max: 5,
  name_template_max: 80,
  placeholders: ['user', 'username', 'count'],
  limit_min_max: 2,
  limit_max: 99,
  actions: [...TEMP_VOICE_ACTIONS],
  empty_delays: [0, 30, 60, 300, 600, 1800, 3600],
  max_per_user: [1, 2, 3, 5],
  owner_left: [...TEMP_VOICE_OWNER_LEFT],
  waiting_room: [...TEMP_VOICE_WAITING_ROOM],
  log_actions: [],
}

export function normalizeTempVoiceCatalog(raw: unknown): TempVoiceCatalog {
  const r = asRecord(raw)
  const fb = FALLBACK_TEMP_VOICE_CATALOG
  const list = <T extends string | number>(value: unknown, allowed: readonly T[] | null, fallback: T[]): T[] => {
    if (!Array.isArray(value)) return fallback
    const items = value.filter((v): v is T => allowed === null || (allowed as readonly unknown[]).includes(v))
    return items.length > 0 ? items : fallback
  }
  const template = asRecord(r.name_template)
  const limits = asRecord(r.limits)
  return {
    creators_max: asNumber(asRecord(r.creators).max, fb.creators_max),
    manager_roles_max: asNumber(asRecord(r.manager_roles).max, fb.manager_roles_max),
    name_template_max: asNumber(template.max_length, fb.name_template_max),
    placeholders: list<string>(template.placeholders, null, fb.placeholders),
    limit_min_max: asNumber(limits.min_max_limit, fb.limit_min_max),
    limit_max: asNumber(limits.max, fb.limit_max),
    actions: list<TempVoiceAction>(r.actions, TEMP_VOICE_ACTIONS, fb.actions),
    empty_delays: list<number>(r.empty_delays, null, fb.empty_delays),
    max_per_user: list<number>(r.max_per_user, null, fb.max_per_user),
    owner_left: list<TempVoiceOwnerLeft>(r.owner_left, TEMP_VOICE_OWNER_LEFT, fb.owner_left),
    waiting_room: list<TempVoiceWaitingRoom>(r.waiting_room, TEMP_VOICE_WAITING_ROOM, fb.waiting_room),
    log_actions: Array.isArray(r.log_actions)
      ? r.log_actions
          .map((entry) => asRecord(entry))
          .filter((e) => typeof e.action === 'string' && isLogGroup(e.group))
          .map((e) => ({ action: e.action as string, group: e.group as TempVoiceLogGroup }))
      : [],
  }
}

function isLogGroup(value: unknown): value is TempVoiceLogGroup {
  return value === 'lifecycle' || value === 'settings' || value === 'members'
}

// ─── Config ───────────────────────────────────────────────────────────────────

/** Formulaire vierge, avec les valeurs par défaut du bot. */
export function emptyTempVoiceConfig(): TempVoiceConfig {
  return {
    creator_channel_ids: [],
    category_id: null,
    name_template: DEFAULT_NAME_TEMPLATE,
    default_limit: 0,
    max_limit: FALLBACK_TEMP_VOICE_CATALOG.limit_max,
    default_locked: false,
    actions: [...TEMP_VOICE_ACTIONS],
    empty_delay: 30,
    max_per_user: 1,
    owner_left: 'claim',
    waiting_room: 'optional',
    manager_role_ids: [],
    logs_channel_id: null,
    log_lifecycle: true,
    log_settings: true,
    log_members: true,
  }
}

/** Toute clé absente prend la valeur par défaut du bot. */
export function normalizeTempVoiceConfig(raw: unknown): TempVoiceConfig {
  const r = asRecord(raw)
  const d = emptyTempVoiceConfig()
  const actions = Array.isArray(r.actions)
    ? TEMP_VOICE_ACTIONS.filter((a) => (r.actions as unknown[]).includes(a))
    : d.actions
  return {
    creator_channel_ids: asSnowflakes(r.creator_channel_ids),
    category_id: asSnowflake(r.category_id),
    name_template: asString(r.name_template, d.name_template) || DEFAULT_NAME_TEMPLATE,
    default_limit: asNumber(r.default_limit, d.default_limit),
    max_limit: asNumber(r.max_limit, d.max_limit),
    default_locked: asBool(r.default_locked, d.default_locked),
    actions,
    empty_delay: asNumber(r.empty_delay, d.empty_delay),
    max_per_user: asNumber(r.max_per_user, d.max_per_user),
    owner_left: asChoice(r.owner_left, TEMP_VOICE_OWNER_LEFT, d.owner_left),
    waiting_room: asChoice(r.waiting_room, TEMP_VOICE_WAITING_ROOM, d.waiting_room),
    manager_role_ids: asSnowflakes(r.manager_role_ids),
    logs_channel_id: asSnowflake(r.logs_channel_id),
    log_lifecycle: asBool(r.log_lifecycle, d.log_lifecycle),
    log_settings: asBool(r.log_settings, d.log_settings),
    log_members: asBool(r.log_members, d.log_members),
  }
}

/**
 * Corps du `PUT` : **l'objet complet**, toujours (un champ omis reprendrait sa
 * valeur par défaut), **sans `enabled`** (le module n'en a pas) ni `state`
 * (le backend conserve l'état enregistré quand l'écriture ne le porte pas).
 * Le modèle de nom est normalisé comme le fait le bot : espaces repliés, et
 * `{user}` s'il est vide.
 */
export function serializeTempVoiceConfig(config: TempVoiceConfig): TempVoiceConfig {
  const template = config.name_template.split(/\s+/).filter(Boolean).join(' ')
  return {
    creator_channel_ids: [...config.creator_channel_ids],
    category_id: config.category_id || null,
    name_template: template || DEFAULT_NAME_TEMPLATE,
    default_limit: config.default_limit,
    max_limit: config.max_limit,
    default_locked: config.default_locked,
    actions: TEMP_VOICE_ACTIONS.filter((a) => config.actions.includes(a)),
    empty_delay: config.empty_delay,
    max_per_user: config.max_per_user,
    owner_left: config.owner_left,
    waiting_room: config.waiting_room,
    manager_role_ids: [...config.manager_role_ids],
    logs_channel_id: config.logs_channel_id || null,
    log_lifecycle: config.log_lifecycle,
    log_settings: config.log_settings,
    log_members: config.log_members,
  }
}

export function isSameTempVoiceConfig(a: TempVoiceConfig, b: TempVoiceConfig): boolean {
  return JSON.stringify(serializeTempVoiceConfig(a)) === JSON.stringify(serializeTempVoiceConfig(b))
}

/** Actif dès qu'un salon créateur est configuré — il n'y a pas d'interrupteur. */
export function isTempVoiceActive(config: unknown): boolean {
  if (!config) return false
  return normalizeTempVoiceConfig(config).creator_channel_ids.length > 0
}

// ─── Sélecteurs ───────────────────────────────────────────────────────────────

/** Rôles gestionnaires : tout sauf `@everyone`. */
export function tempVoiceRoles(roles: Role[], guildId: string | null): Role[] {
  return roles
    .filter((r) => r.id !== guildId && r.name !== '@everyone')
    .sort((a, b) => b.position - a.position)
}

/** Salons vocaux (pas les scènes : le bot crée des vocaux). */
export function tempVoiceCreatorChannels(channels: Channel[]): Channel[] {
  return channels.filter((c) => c.type === CHANNEL_TYPES.VOICE)
}

// ─── Aperçu du nom (miroir de `tempvoice/template.py`) ────────────────────────

// Contrôles C0/C1, caractères de largeur nulle et surcharges bidirectionnelles
// qui feraient lire un nom à l'envers : retirés comme le fait le bot.
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g
const PLACEHOLDER = /\{(user|username|display_name|count|number)\}/g
const ALIASES: Record<string, 'user' | 'username' | 'count'> = {
  display_name: 'user',
  number: 'count',
  user: 'user',
  username: 'username',
  count: 'count',
}

/** Un nom de salon que Discord acceptera, ou `''` s'il ne reste rien. */
export function cleanChannelName(text: string, limit = MAX_CHANNEL_NAME): string {
  return text.replace(INVISIBLE, '').split(/\s+/).filter(Boolean).join(' ').slice(0, limit).trim()
}

export interface NamePreviewMember {
  displayName: string
  username: string
}

/**
 * Nom du salon d'un membre. Un seul passage de remplacement : un pseudo qui
 * contient `{count}` s'affiche tel quel. Résultat vide : nom du compte, puis
 * « voice » (même repli que le bot).
 */
export function resolveChannelName(
  template: string,
  member: NamePreviewMember,
  count: number
): string {
  const values = {
    user: member.displayName || member.username,
    username: member.username,
    count: String(count),
  }
  const filled = (template || DEFAULT_NAME_TEMPLATE).replace(
    PLACEHOLDER,
    (_, key: string) => values[ALIASES[key]]
  )
  return cleanChannelName(filled) || cleanChannelName(member.username) || 'voice'
}

// ─── Validation (miroir du backend) ───────────────────────────────────────────

export type TempVoiceField =
  | 'creator_channel_ids'
  | 'category_id'
  | 'name_template'
  | 'default_limit'
  | 'max_limit'
  | 'default_locked'
  | 'actions'
  | 'empty_delay'
  | 'max_per_user'
  | 'owner_left'
  | 'waiting_room'
  | 'manager_role_ids'
  | 'logs_channel_id'

export const TEMP_VOICE_FIELDS: readonly TempVoiceField[] = [
  'creator_channel_ids',
  'category_id',
  'name_template',
  'default_limit',
  'max_limit',
  'default_locked',
  'actions',
  'empty_delay',
  'max_per_user',
  'owner_left',
  'waiting_room',
  'manager_role_ids',
  'logs_channel_id',
]

export interface TempVoiceIssue {
  field: TempVoiceField
  /** Clé i18n sous `modules.temp_voice.errors`. */
  key: string
  params?: Record<string, unknown>
}

/**
 * Refait les contrôles du backend avant l'appel : le 422 reste le filet, pas
 * l'expérience. La limite de départ au-dessus du maximum est refusée ici comme
 * côté serveur (le bot la ramènerait au maximum sans rien dire).
 */
export function validateTempVoice(
  config: TempVoiceConfig,
  catalog: TempVoiceCatalog,
  guildId: string | null
): TempVoiceIssue[] {
  const issues: TempVoiceIssue[] = []

  if (config.creator_channel_ids.length === 0) {
    issues.push({ field: 'creator_channel_ids', key: 'creatorRequired' })
  }
  if (config.creator_channel_ids.length > catalog.creators_max) {
    issues.push({ field: 'creator_channel_ids', key: 'tooManyCreators', params: { max: catalog.creators_max } })
  }
  if (config.manager_role_ids.length > catalog.manager_roles_max) {
    issues.push({ field: 'manager_role_ids', key: 'tooManyRoles', params: { max: catalog.manager_roles_max } })
  }
  if (guildId && config.manager_role_ids.includes(guildId)) {
    issues.push({ field: 'manager_role_ids', key: 'everyoneRole' })
  }

  const template = config.name_template.split(/\s+/).filter(Boolean).join(' ')
  if (template.length > catalog.name_template_max) {
    issues.push({ field: 'name_template', key: 'templateTooLong', params: { max: catalog.name_template_max } })
  }

  if (
    !Number.isInteger(config.max_limit) ||
    config.max_limit < catalog.limit_min_max ||
    config.max_limit > catalog.limit_max
  ) {
    issues.push({
      field: 'max_limit',
      key: 'maxLimitRange',
      params: { min: catalog.limit_min_max, max: catalog.limit_max },
    })
  } else if (
    !Number.isInteger(config.default_limit) ||
    config.default_limit < 0 ||
    config.default_limit > config.max_limit
  ) {
    issues.push({ field: 'default_limit', key: 'defaultLimitRange', params: { max: config.max_limit } })
  }
  return issues
}

// ─── Diagnostic ───────────────────────────────────────────────────────────────

export function normalizeTempVoiceDiagnostics(raw: unknown): TempVoiceDiagnostics {
  const r = asRecord(raw)
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : [])
  return {
    guild_id: String(r.guild_id ?? ''),
    configured: r.configured === true,
    active: r.active === true,
    required_guild_permissions: list(r.required_guild_permissions),
    checked: r.checked === true,
    missing_guild_permissions: list(r.missing_guild_permissions),
    channels: Array.isArray(r.channels)
      ? r.channels.map((entry) => {
          const c = asRecord(entry)
          return {
            field: String(c.field ?? ''),
            channel_id: String(c.channel_id ?? ''),
            exists: c.exists !== false,
            unsupported_type: c.unsupported_type === true,
            missing: list(c.missing),
          }
        })
      : [],
  }
}

export interface TempVoiceNotice {
  /** Clé i18n sous `modules.temp_voice.diagnostics` (titre = `<key>Title`). */
  key: string
  level: 'error' | 'warning'
  params?: Record<string, unknown>
}

/**
 * Alertes à afficher. `checked: false` veut dire « pas pu vérifier » : ce n'est
 * **pas** une erreur, rien n'est affiché. Une alerte par salon fautif, avec les
 * permissions qui lui manquent.
 */
export function tempVoiceNotices(diagnostics: TempVoiceDiagnostics | null): TempVoiceNotice[] {
  if (!diagnostics || !diagnostics.checked || !diagnostics.configured) return []
  const notices: TempVoiceNotice[] = []

  if (diagnostics.missing_guild_permissions.length > 0) {
    notices.push({
      key: 'missingGuildPermissions',
      level: 'error',
      params: { permissions: diagnostics.missing_guild_permissions.join(', ') },
    })
  }
  for (const channel of diagnostics.channels) {
    const params = { channel: channel.channel_id, permissions: channel.missing.join(', ') }
    if (!channel.exists) {
      notices.push({ key: `${channel.field === 'creator_channel_ids' ? 'creator' : channel.field === 'category_id' ? 'category' : 'logs'}Deleted`, level: 'error', params })
    } else if (channel.unsupported_type) {
      notices.push({ key: 'channelUnsupported', level: 'error', params })
    } else if (channel.missing.length > 0) {
      notices.push({
        key: channel.field === 'creator_channel_ids' ? 'creatorMissingPermissions'
          : channel.field === 'category_id' ? 'categoryMissingPermissions'
          : 'logsMissingPermissions',
        level: 'error',
        params,
      })
    }
  }
  return notices
}

// ─── État du bot (lecture seule) ──────────────────────────────────────────────

export function normalizeTempVoiceSummary(raw: unknown): TempVoiceSummary {
  const r = asRecord(raw)
  return {
    total: asNumber(r.total),
    empty: asNumber(r.empty),
    locked: asNumber(r.locked),
    hidden: asNumber(r.hidden),
    with_waiting_room: asNumber(r.with_waiting_room),
    owners: asNumber(r.owners),
  }
}

function asIso(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

export function normalizeTempVoiceChannel(raw: unknown): TempVoiceChannel {
  const r = asRecord(raw)
  const access = asRecord(r.access)
  return {
    channel_id: String(r.channel_id ?? ''),
    owner_id: String(r.owner_id ?? ''),
    creator_channel_id: asSnowflake(r.creator_channel_id),
    waiting_channel_id: asSnowflake(r.waiting_channel_id),
    name: asString(r.name),
    user_limit: asNumber(r.user_limit),
    locked: r.locked === true,
    hidden: r.hidden === true,
    created_at: asIso(r.created_at),
    empty_since: asIso(r.empty_since),
    invited: asSnowflakes(access.invited),
    blocked: asSnowflakes(access.blocked),
    temporary: asSnowflakes(access.temporary),
  }
}

export function normalizeTempVoiceChannelPage(raw: unknown): TempVoiceChannelPage {
  const r = asRecord(raw)
  return {
    channels: Array.isArray(r.channels) ? r.channels.map(normalizeTempVoiceChannel) : [],
    total: asNumber(r.total),
  }
}

export function normalizeTempVoiceLogEntry(raw: unknown): TempVoiceLogEntry {
  const r = asRecord(raw)
  return {
    id: String(r.id ?? ''),
    channel_id: asSnowflake(r.channel_id),
    actor_id: asSnowflake(r.actor_id),
    target_id: asSnowflake(r.target_id),
    action: asString(r.action),
    group: isLogGroup(r.group) ? r.group : null,
    details: asRecord(r.details),
    created_at: asIso(r.created_at),
  }
}

export function normalizeTempVoiceLogPage(raw: unknown): TempVoiceLogPage {
  const r = asRecord(raw)
  return {
    logs: Array.isArray(r.logs) ? r.logs.map(normalizeTempVoiceLogEntry) : [],
    total: asNumber(r.total),
  }
}

/** Les secondes d'un délai, dites en une durée courte (« 30 s », « 5 min », « 1 h »). */
export function delayParts(seconds: number): { unit: 'now' | 'seconds' | 'minutes' | 'hours'; value: number } {
  if (seconds <= 0) return { unit: 'now', value: 0 }
  if (seconds < 60) return { unit: 'seconds', value: seconds }
  if (seconds < 3600) return { unit: 'minutes', value: Math.round(seconds / 60) }
  return { unit: 'hours', value: Math.round(seconds / 3600) }
}

// ─── Sous-pages de réglages ───────────────────────────────────────────────────

export type TempVoiceView = 'name' | 'limits' | 'actions' | 'behaviour' | 'logs'

/** Les champs réglés sur chaque sous-page : une erreur se signale aussi sur la ligne qui y mène. */
export const TEMP_VOICE_VIEW_FIELDS: Record<TempVoiceView, TempVoiceField[]> = {
  name: ['name_template'],
  limits: ['default_limit', 'max_limit', 'default_locked'],
  actions: ['actions'],
  behaviour: ['owner_left', 'waiting_room', 'max_per_user', 'empty_delay', 'manager_role_ids'],
  logs: ['logs_channel_id'],
}

/** Nom qu'aurait un vocal avec un membre d'exemple : celui d'un vrai membre n'est pas connu ici. */
export function exampleChannelName(template: string): string {
  return resolveChannelName(template, { displayName: 'Camille', username: 'camille_92' }, 3)
}
