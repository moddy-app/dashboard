import { CHANNEL_TYPES } from '@/types/api'
import type { Channel, Role } from '@/types/api'
import type {
  DiscordAutomodAction,
  DiscordAutomodAntiraid,
  DiscordAutomodCategory,
  DiscordAutomodConfig,
  DiscordAutomodDetection,
  DiscordAutomodDetectionId,
  DiscordAutomodFilter,
  DiscordAutomodFilterId,
  DiscordAutomodFilters,
  DiscordAutomodProtections,
  DiscordAutomodReaction,
  DiscordAutomodRuleAction,
  DiscordAutomodRuleId,
  DiscordAutomodSanction,
  DiscordAutomodStep,
  DiscordAutomodThreshold,
} from '@/types/discord-automod'

// Helpers du module AutoMod Discord (`discord_automod`). Les limites sont celles
// du bot, que le backend vérifie aussi. Les snowflakes restent des chaînes.

export const DISCORD_AUTOMOD_RULES: readonly DiscordAutomodRuleId[] = [
  'words',
  'invites',
  'links',
  'scams',
  'mentions',
  'spam',
  'presets',
  'profiles',
]

export const DISCORD_AUTOMOD_CATEGORIES: readonly DiscordAutomodCategory[] = ['profanity', 'sexual_content', 'slurs']

export const DISCORD_AUTOMOD_ACTIONS: readonly DiscordAutomodAction[] = ['warn', 'mute', 'kick', 'ban']

export const DISCORD_AUTOMOD_LIMITS = {
  words: 1000,
  word: 58,
  allowed: 100,
  invites: 50,
  domains: 25,
  domain: 40,
  mentions: 50,
  message: 150,
  exempt_roles: 20,
  exempt_channels: 50,
  steps: 5,
  step_count: 50,
  mute_seconds: 28 * 86400,
  ban_seconds: 365 * 86400,
} as const

export const DISCORD_AUTOMOD_RULE_ACTIONS: readonly DiscordAutomodRuleAction[] = [
  'delete',
  'warn',
  'mute',
  'kick',
  'ban',
]

export const DISCORD_AUTOMOD_FILTERS: readonly DiscordAutomodFilterId[] = [
  'flood',
  'duplicate',
  'caps',
  'emojis',
  'repeated',
  'tokens',
  'files',
]

/** Seuil → [défaut, minimum, maximum], comme le bot et le backend. */
export const FILTER_THRESHOLDS: Record<
  DiscordAutomodFilterId,
  Partial<Record<DiscordAutomodThreshold, readonly [number, number, number]>>
> = {
  flood: { messages: [6, 3, 30], seconds: [5, 2, 60] },
  duplicate: { messages: [3, 2, 20], seconds: [30, 5, 600] },
  caps: { percent: [70, 50, 100], min_length: [10, 5, 500] },
  emojis: { max: [10, 1, 100] },
  repeated: { max: [10, 3, 100] },
  tokens: {},
  files: {},
}

export const DANGEROUS_EXTENSIONS = '.exe .scr .bat .cmd .vbs .jar .msi .com .pif .ps1'

export const WINDOW_CHOICES = [10, 60, 360, 1440, 10080] as const

export const DISCORD_AUTOMOD_DETECTIONS: readonly DiscordAutomodDetectionId[] = [
  'mass_join',
  'young_accounts',
  'suspicious',
]

export const DISCORD_AUTOMOD_REACTIONS: readonly DiscordAutomodReaction[] = ['alert', 'kick', 'lockdown']

/** Durées de verrouillage proposées, en minutes ; 0 : à la main. */
export const LOCKDOWN_CHOICES = [10, 30, 60, 360, 1440, 0] as const

export const ANTIRAID_BOUNDS = {
  joins: { mass_join: [3, 100], young_accounts: [1, 100], suspicious: [2, 100] },
  seconds: [5, 600],
  max_age_days: [1, 365],
} as const

const DETECTION_DEFAULTS: Record<DiscordAutomodDetectionId, Omit<DiscordAutomodDetection, 'enabled'>> = {
  mass_join: { joins: 10, seconds: 10, action: 'lockdown' },
  young_accounts: { joins: 5, seconds: 60, action: 'kick', max_age_days: 7 },
  suspicious: { joins: 5, seconds: 60, action: 'alert' },
}

type Raw = Record<string, unknown>

function asRecord(value: unknown): Raw {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {}
}

function asStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

function asIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v) => v !== null && v !== '').map(String) : []
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function normalizeAntiraid(raw: unknown): DiscordAutomodAntiraid {
  const r = asRecord(raw)
  const detection = (id: DiscordAutomodDetectionId): DiscordAutomodDetection => {
    const d = asRecord(r[id])
    const fallback = DETECTION_DEFAULTS[id]
    return {
      enabled: d.enabled === true,
      joins: asNumber(d.joins, fallback.joins),
      seconds: asNumber(d.seconds, fallback.seconds),
      action: DISCORD_AUTOMOD_REACTIONS.find((a) => a === d.action) ?? fallback.action,
      ...(fallback.max_age_days ? { max_age_days: asNumber(d.max_age_days, fallback.max_age_days) } : {}),
    }
  }
  const lockdown = asRecord(r.lockdown)
  return {
    mass_join: detection('mass_join'),
    young_accounts: detection('young_accounts'),
    suspicious: detection('suspicious'),
    lockdown: {
      minutes: asNumber(lockdown.minutes, 30),
      pause_invites: lockdown.pause_invites !== false,
      lock_channels: lockdown.lock_channels !== false,
      kick_new_joins: lockdown.kick_new_joins === true,
    },
    ping_role_id: r.ping_role_id ? String(r.ping_role_id) : null,
  }
}

function normalizeSanction(raw: Raw): DiscordAutomodSanction {
  let action = DISCORD_AUTOMOD_RULE_ACTIONS.find((a) => a === raw.action) ?? 'delete'
  let seconds = asNumber(raw.duration_seconds, 0)
  // Enregistré avant les actions : l'exclusion de Discord est un mute.
  const legacy = asNumber(raw.timeout_seconds, 0)
  if (raw.action === undefined && legacy > 0) {
    action = 'mute'
    seconds = legacy
  }
  if (action === 'mute') seconds = seconds || 3600
  else if (action !== 'ban') seconds = 0
  return {
    action,
    duration_seconds: seconds,
    exempt_role_ids: asIds(raw.exempt_role_ids),
    exempt_channel_ids: asIds(raw.exempt_channel_ids),
  }
}

function normalizeFilters(raw: unknown): DiscordAutomodFilters {
  const r = asRecord(raw)
  return Object.fromEntries(
    DISCORD_AUTOMOD_FILTERS.map((id) => {
      const stored = asRecord(r[id])
      const filter: DiscordAutomodFilter = { enabled: stored.enabled === true, ...normalizeSanction(stored) }
      for (const [name, bounds] of Object.entries(FILTER_THRESHOLDS[id])) {
        filter[name as DiscordAutomodThreshold] = asNumber(stored[name], bounds[0])
      }
      return [id, filter]
    })
  ) as DiscordAutomodFilters
}

export function normalizeDiscordAutomodConfig(raw: unknown): DiscordAutomodConfig {
  const r = asRecord(raw)
  const p = asRecord(r.protections)
  const of = (id: DiscordAutomodRuleId) => asRecord(p[id])
  const base = (id: DiscordAutomodRuleId) => ({
    enabled: of(id).enabled === true,
    message: asText(of(id).message),
    ...normalizeSanction(of(id)),
  })
  const categories = of('presets').categories
  const escalation = asRecord(r.escalation)

  const protections: DiscordAutomodProtections = {
    words: {
      ...base('words'),
      words: asStrings(of('words').words),
      allowed: asStrings(of('words').allowed),
      partial: of('words').partial === true,
      anti_bypass: of('words').anti_bypass === true,
    },
    invites: { ...base('invites'), allowed: asStrings(of('invites').allowed) },
    links: { ...base('links'), allowed: asStrings(of('links').allowed) },
    scams: base('scams'),
    mentions: {
      ...base('mentions'),
      limit: asNumber(of('mentions').limit, 5),
      raid_protection: of('mentions').raid_protection !== false,
    },
    spam: base('spam'),
    presets: {
      ...base('presets'),
      // Absent : les trois listes. Vide : aucune.
      categories: Array.isArray(categories)
        ? DISCORD_AUTOMOD_CATEGORIES.filter((c) => categories.includes(c))
        : [...DISCORD_AUTOMOD_CATEGORIES],
      allowed: asStrings(of('presets').allowed),
    },
    profiles: {
      enabled: of('profiles').enabled === true,
      ...normalizeSanction(of('profiles')),
      words: asStrings(of('profiles').words),
      allowed: asStrings(of('profiles').allowed),
    },
  }

  return {
    alert_channel_id: r.alert_channel_id ? String(r.alert_channel_id) : null,
    exempt_role_ids: asIds(r.exempt_role_ids),
    exempt_channel_ids: asIds(r.exempt_channel_ids),
    protections,
    escalation: {
      window_minutes: asNumber(escalation.window_minutes, 60),
      steps: Array.isArray(escalation.steps)
        ? escalation.steps
            .map((step): DiscordAutomodStep => {
              const s = asRecord(step)
              const count = asNumber(s.count, 1)
              return {
                id: asText(s.id) || `at${count}`,
                count,
                action: DISCORD_AUTOMOD_ACTIONS.find((a) => a === s.action) ?? 'warn',
                duration_seconds: asNumber(s.duration_seconds, 0),
              }
            })
            .sort((a, b) => a.count - b.count)
        : [],
    },
    antiraid: normalizeAntiraid(r.antiraid),
    filters: normalizeFilters(r.filters),
  }
}

export const emptyDiscordAutomodConfig = () => normalizeDiscordAutomodConfig({})

/** Une liste tapée : lignes vides et doublons retirés, comme le bot. */
export function cleanEntries(values: string[]): string[] {
  const out: string[] = []
  for (const value of values) {
    const text = value
      .replace(/\s+/g, ' ')
      .replace(/^[ *]+|[ *]+$/g, '')
      .toLowerCase()
    if (text && !out.includes(text)) out.push(text)
  }
  return out
}

/** Corps du `PUT` : l'objet complet, listes nettoyées. */
export function serializeDiscordAutomodConfig(config: DiscordAutomodConfig): DiscordAutomodConfig {
  const p = config.protections
  return {
    ...config,
    protections: {
      ...p,
      words: { ...p.words, words: cleanEntries(p.words.words), allowed: cleanEntries(p.words.allowed) },
      invites: { ...p.invites, allowed: cleanEntries(p.invites.allowed) },
      links: { ...p.links, allowed: cleanEntries(p.links.allowed) },
      presets: { ...p.presets, allowed: cleanEntries(p.presets.allowed) },
      profiles: { ...p.profiles, words: cleanEntries(p.profiles.words), allowed: cleanEntries(p.profiles.allowed) },
    },
  }
}

/** Allumée mais rien à bloquer : aucune règle n'est créée. */
export function isRuleEmpty(protections: DiscordAutomodProtections, id: DiscordAutomodRuleId): boolean {
  if (id === 'words') return cleanEntries(protections.words.words).length === 0
  if (id === 'profiles') return cleanEntries(protections.profiles.words).length === 0
  if (id === 'presets') return protections.presets.categories.length === 0
  return false
}

export function isDiscordAutomodActive(config: unknown): boolean {
  const { protections, antiraid, filters } = normalizeDiscordAutomodConfig(config)
  return (
    DISCORD_AUTOMOD_RULES.some((id) => protections[id].enabled && !isRuleEmpty(protections, id)) ||
    DISCORD_AUTOMOD_FILTERS.some((id) => filters[id].enabled) ||
    DISCORD_AUTOMOD_DETECTIONS.some((id) => antiraid[id].enabled)
  )
}

export interface DiscordAutomodIssue {
  rule: DiscordAutomodRuleId | DiscordAutomodDetectionId | DiscordAutomodFilterId
  field:
    | 'words'
    | 'allowed'
    | 'message'
    | 'limit'
    | 'joins'
    | 'seconds'
    | 'max_age_days'
    | 'duration'
    | 'exemptions'
    | DiscordAutomodThreshold
  /** Clé i18n sous `modules.discord_automod.errors`. */
  key: string
  params?: Record<string, unknown>
}

function inviteCode(entry: string): string {
  return entry.replace(/\/+$/, '').split('/').pop() ?? ''
}

function domain(entry: string): string {
  const host = entry.replace(/^[a-z]+:\/\//, '').split('/')[0].split('?')[0]
  return host.startsWith('www.') ? host.slice(4) : host
}

/** Les contrôles du backend, avant l'appel. */
export function validateDiscordAutomod(config: DiscordAutomodConfig): DiscordAutomodIssue[] {
  const issues: DiscordAutomodIssue[] = []
  const p = serializeDiscordAutomodConfig(config).protections
  const L = DISCORD_AUTOMOD_LIMITS

  const list = (rule: DiscordAutomodRuleId, field: 'words' | 'allowed', values: string[], max: number) => {
    if (values.length > max) issues.push({ rule, field, key: 'tooMany', params: { max } })
    const long = values.find((v) => v.length > L.word)
    if (long) issues.push({ rule, field, key: 'tooLong', params: { max: L.word, value: long.slice(0, 30) } })
  }
  list('words', 'words', p.words.words, L.words)
  list('words', 'allowed', p.words.allowed, L.allowed)
  list('presets', 'allowed', p.presets.allowed, L.allowed)
  list('profiles', 'words', p.profiles.words, L.words)
  list('profiles', 'allowed', p.profiles.allowed, L.allowed)

  if (p.invites.allowed.length > L.invites) {
    issues.push({ rule: 'invites', field: 'allowed', key: 'tooMany', params: { max: L.invites } })
  }
  const badInvite = p.invites.allowed.find((v) => !/^[a-z0-9-]{2,32}$/.test(inviteCode(v)))
  if (badInvite) issues.push({ rule: 'invites', field: 'allowed', key: 'notInvite', params: { value: badInvite } })

  if (p.links.allowed.length > L.domains) {
    issues.push({ rule: 'links', field: 'allowed', key: 'tooMany', params: { max: L.domains } })
  }
  const badSite = p.links.allowed.find((v) => {
    const host = domain(v)
    return !host.includes('.') || host.includes(' ') || host.length > L.domain
  })
  if (badSite) issues.push({ rule: 'links', field: 'allowed', key: 'notSite', params: { value: badSite } })

  const { limit } = p.mentions
  if (!Number.isInteger(limit) || limit < 1 || limit > L.mentions) {
    issues.push({ rule: 'mentions', field: 'limit', key: 'limit', params: { max: L.mentions } })
  }
  const sanction = (rule: DiscordAutomodIssue['rule'], value: DiscordAutomodSanction) => {
    const seconds = value.duration_seconds
    if (value.action === 'mute' && !(seconds >= 60 && seconds <= L.mute_seconds)) {
      issues.push({ rule, field: 'duration', key: 'mute' })
    }
    if (value.action === 'ban' && !(seconds === 0 || (seconds >= 60 && seconds <= L.ban_seconds))) {
      issues.push({ rule, field: 'duration', key: 'ban' })
    }
    if (value.exempt_role_ids.length > L.exempt_roles) {
      issues.push({ rule, field: 'exemptions', key: 'tooMany', params: { max: L.exempt_roles } })
    }
    if (value.exempt_channel_ids.length > L.exempt_channels) {
      issues.push({ rule, field: 'exemptions', key: 'tooMany', params: { max: L.exempt_channels } })
    }
  }
  for (const id of DISCORD_AUTOMOD_RULES) sanction(id, p[id])
  for (const id of DISCORD_AUTOMOD_FILTERS) {
    const filter = config.filters[id]
    sanction(id, filter)
    for (const [name, [, min, max]] of Object.entries(FILTER_THRESHOLDS[id])) {
      const value = filter[name as DiscordAutomodThreshold] ?? 0
      if (!Number.isInteger(value) || value < min || value > max) {
        issues.push({ rule: id, field: name as DiscordAutomodThreshold, key: 'range', params: { min, max } })
      }
    }
  }
  for (const id of DISCORD_AUTOMOD_DETECTIONS) {
    const detection = config.antiraid[id]
    const check = (field: 'joins' | 'seconds' | 'max_age_days', value: number, [min, max]: readonly [number, number]) => {
      if (!Number.isInteger(value) || value < min || value > max) {
        issues.push({ rule: id, field, key: 'range', params: { min, max } })
      }
    }
    check('joins', detection.joins, ANTIRAID_BOUNDS.joins[id])
    check('seconds', detection.seconds, ANTIRAID_BOUNDS.seconds)
    if (detection.max_age_days !== undefined) {
      check('max_age_days', detection.max_age_days, ANTIRAID_BOUNDS.max_age_days)
    }
  }
  return issues
}

export function discordAutomodRoles(roles: Role[], guildId: string | null): Role[] {
  return roles
    .filter((r) => r.id !== guildId && r.name !== '@everyone')
    .sort((a, b) => b.position - a.position)
}

const EXEMPT_TYPES: readonly number[] = [
  CHANNEL_TYPES.TEXT,
  CHANNEL_TYPES.VOICE,
  CHANNEL_TYPES.CATEGORY,
  CHANNEL_TYPES.ANNOUNCEMENT,
  CHANNEL_TYPES.FORUM,
]

export function discordAutomodExemptChannels(channels: Channel[]): Channel[] {
  return channels.filter((c) => EXEMPT_TYPES.includes(c.type))
}
