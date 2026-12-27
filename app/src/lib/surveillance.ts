// Helpers du module Surveillance. Les bornes sont celles du bot et du backend.

import type { SurveillanceConfig } from '@/types/surveillance'

export const SURVEILLANCE_LIMITS = { ping_roles: 5, staff_roles: 10, days: 90 } as const
const DEFAULT_DAYS = 30

export function emptySurveillanceConfig(): SurveillanceConfig {
  return {
    forum_channel_id: null,
    ping_role_ids: [],
    staff_role_ids: [],
    max_duration_days: DEFAULT_DAYS,
    retention_days: DEFAULT_DAYS,
  }
}

function ids(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).filter((id) => /^\d+$/.test(id)) : []
}

export function normalizeSurveillanceConfig(raw: unknown): SurveillanceConfig {
  const r = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    forum_channel_id: r.forum_channel_id ? String(r.forum_channel_id) : null,
    ping_role_ids: ids(r.ping_role_ids),
    staff_role_ids: ids(r.staff_role_ids),
    max_duration_days: typeof r.max_duration_days === 'number' ? r.max_duration_days : DEFAULT_DAYS,
    retention_days: typeof r.retention_days === 'number' ? r.retention_days : DEFAULT_DAYS,
  }
}

export function isSurveillanceActive(config: unknown): boolean {
  const c = normalizeSurveillanceConfig(config)
  return c.forum_channel_id !== null || c.ping_role_ids.length > 0
}

export type SurveillanceField = 'forum_channel_id' | 'max_duration_days' | 'retention_days'

export interface SurveillanceIssue {
  field: SurveillanceField
  /** Clé i18n sous `modules.surveillance.errors`. */
  key: 'nothing_set' | 'days'
}

export function validateSurveillance(config: SurveillanceConfig): SurveillanceIssue[] {
  const issues: SurveillanceIssue[] = []
  if (!isSurveillanceActive(config)) issues.push({ field: 'forum_channel_id', key: 'nothing_set' })
  for (const field of ['max_duration_days', 'retention_days'] as const) {
    const days = config[field]
    if (!Number.isInteger(days) || days < 1 || days > SURVEILLANCE_LIMITS.days) issues.push({ field, key: 'days' })
  }
  return issues
}
