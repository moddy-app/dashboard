import { CHANNEL_TYPES } from '@/types/api'
import type { Channel, Role } from '@/types/api'
import type { AppealSanctionType, SanctionAppealsConfig } from '@/types/sanction-appeals'

// Helpers du module Appels de sanctions (`sanction_appeals`). Les limites sont
// celles du bot, que le backend vérifie aussi. Les snowflakes restent des chaînes.

export const APPEAL_LIMITS = {
  sections: 5,
  questions: 5,
  title: 45,
  question: 100,
  reviewer_roles: 10,
  ping_roles: 5,
} as const

export const APPEAL_SANCTION_TYPES: readonly AppealSanctionType[] = ['ban', 'mute', 'warn']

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

export function emptySanctionAppealsConfig(): SanctionAppealsConfig {
  return {
    forum_channel_id: null,
    sections: [],
    reviewer_role_ids: [],
    ping_role_ids: [],
    sanction_types: ['ban'],
  }
}

export function normalizeSanctionAppealsConfig(raw: unknown): SanctionAppealsConfig {
  const r = asRecord(raw)
  const types = Array.isArray(r.sanction_types)
    ? APPEAL_SANCTION_TYPES.filter((type) => (r.sanction_types as unknown[]).includes(type))
    : []
  return {
    forum_channel_id: asSnowflake(r.forum_channel_id),
    sections: Array.isArray(r.sections)
      ? r.sections.map((section) => {
          const s = asRecord(section)
          return {
            title: typeof s.title === 'string' ? s.title : '',
            questions: Array.isArray(s.questions) ? s.questions.filter((q): q is string => typeof q === 'string') : [],
          }
        })
      : [],
    reviewer_role_ids: asSnowflakes(r.reviewer_role_ids),
    ping_role_ids: asSnowflakes(r.ping_role_ids),
    // Absent ou vide : le bot retient le bannissement seul.
    sanction_types: types.length > 0 ? types : ['ban'],
  }
}

/** Corps du `PUT` : l'objet complet, sans les questions restées vides. */
export function serializeSanctionAppealsConfig(config: SanctionAppealsConfig): SanctionAppealsConfig {
  return {
    forum_channel_id: config.forum_channel_id,
    sections: config.sections.map((s) => ({
      title: s.title.trim(),
      questions: s.questions.map((q) => q.trim()).filter(Boolean),
    })),
    reviewer_role_ids: [...config.reviewer_role_ids],
    ping_role_ids: [...config.ping_role_ids],
    sanction_types: APPEAL_SANCTION_TYPES.filter((type) => config.sanction_types.includes(type)),
  }
}

/** Une étape ajoutée puis laissée vierge : elle ne compte pas. */
export function isBlankSection(section: SanctionAppealsConfig['sections'][number]): boolean {
  return !section.title.trim() && section.questions.every((q) => !q.trim())
}

/** Actif dès qu'un forum et une étape sont configurés : il n'y a pas d'interrupteur. */
export function isSanctionAppealsActive(config: unknown): boolean {
  const c = normalizeSanctionAppealsConfig(config)
  return c.forum_channel_id !== null && c.sections.length > 0
}

export function sanctionAppealsChannels(channels: Channel[]): Channel[] {
  return channels.filter((c) => c.type === CHANNEL_TYPES.FORUM)
}

export function sanctionAppealsRoles(roles: Role[], guildId: string | null): Role[] {
  return roles
    .filter((r) => r.id !== guildId && r.name !== '@everyone')
    .sort((a, b) => b.position - a.position)
}

export type SanctionAppealsField =
  | 'forum_channel_id'
  | 'sections'
  | 'sanction_types'
  | 'reviewer_role_ids'
  | 'ping_role_ids'

export interface SanctionAppealsIssue {
  field: SanctionAppealsField
  /** Clé i18n sous `modules.sanction_appeals.errors`. */
  key: string
  /** Étape fautive. */
  index?: number
}

/** Les contrôles du backend, avant l'appel. */
export function validateSanctionAppeals(config: SanctionAppealsConfig): SanctionAppealsIssue[] {
  const issues: SanctionAppealsIssue[] = []
  const clean = serializeSanctionAppealsConfig(config)
  if (!clean.forum_channel_id) issues.push({ field: 'forum_channel_id', key: 'noForum' })
  if (clean.sections.length === 0) issues.push({ field: 'sections', key: 'noStep' })
  clean.sections.forEach((section, index) => {
    if (!section.title) issues.push({ field: 'sections', key: 'stepTitle', index })
    else if (section.questions.length === 0) issues.push({ field: 'sections', key: 'stepQuestions', index })
  })
  if (clean.sanction_types.length === 0) issues.push({ field: 'sanction_types', key: 'noType' })
  return issues
}
