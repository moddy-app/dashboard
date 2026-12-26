import type {
  RecruitmentConfig,
  RecruitmentPosition,
  RecruitmentQuestion,
  RecruitmentQuestionType,
  RecruitmentSection,
  Requirement,
  RequirementType,
} from '@/types/recruitment'

// Helpers du module Recrutement. Les limites sont celles du bot, que le backend
// vérifie aussi.

export const RECRUITMENT_LIMITS = {
  positions: 10,
  sections: 10,
  questions: 10,
  requirements: 10,
  help: 200,
  customText: 200,
  choices: 10,
  roles: 5,
  name: 45,
  description: 200,
  places: 999,
  sectionTitle: 45,
  sectionDescription: 200,
  question: 100,
  choice: 80,
  reason: 1000,
  panelTitle: 100,
  panelDescription: 800,
  buttonLabel: 40,
  placeholder: 100,
  imageUrl: 500,
} as const

export const QUESTION_TYPES: readonly RecruitmentQuestionType[] = [
  'short',
  'long',
  'number',
  'yes_no',
  'single',
  'multiple',
  'scale',
]

export const PENDING_CHOICES: readonly number[] = [30, 60, 90, 180, 0]

export const REQUIREMENT_GROUPS: readonly { id: string; types: readonly RequirementType[] }[] = [
  { id: 'progress', types: ['level', 'balance'] },
  { id: 'seniority', types: ['server_days', 'account_days'] },
  { id: 'roles', types: ['role', 'not_role'] },
  { id: 'moderation', types: ['no_sanction', 'altguard'] },
  { id: 'other', types: ['invites', 'boosting', 'server_tag', 'cooldown', 'custom'] },
]

/** Un seul exemplaire par poste, sauf ceux-ci. */
export const REPEATABLE: readonly RequirementType[] = ['custom', 'role', 'not_role']

let keys = 0
export const localKey = () => `k${++keys}`

export function newRequirement(type: RequirementType): Requirement {
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  const id = `r_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`
  const defaults: Partial<Record<RequirementType, Partial<Requirement>>> = {
    custom: { text: '' },
    level: { min: 5 },
    balance: { min: 100 },
    server_days: { min: 30 },
    account_days: { min: 90 },
    role: { role_ids: [] },
    not_role: { role_ids: [] },
    no_sanction: { days: 90 },
    invites: { min: 3 },
    cooldown: { days: 30 },
  }
  return { id, type, strict: true, ...defaults[type] }
}

/** Le champ d'une durée en jours. Les anciennetés se rangent dans `min`, comme côté bot. */
export function durationField(type: RequirementType): 'min' | 'days' | null {
  if (type === 'server_days' || type === 'account_days') return 'min'
  return type === 'no_sanction' || type === 'cooldown' ? 'days' : null
}

/** Une durée en jours dans son unité la plus lisible. */
export function splitDays(days: number): { value: number; unit: 'days' | 'months' | 'years' } {
  if (days > 0 && days % 365 === 0) return { value: days / 365, unit: 'years' }
  if (days > 0 && days % 30 === 0) return { value: days / 30, unit: 'months' }
  return { value: days, unit: 'days' }
}
export const UNIT_DAYS = { days: 1, months: 30, years: 365 } as const

export const RETENTION_CHOICES: readonly number[] = [30, 90, 180, 365, 0]

export const hasChoices = (type: RecruitmentQuestionType) => type === 'single' || type === 'multiple'

type Raw = Record<string, unknown>

function asRecord(value: unknown): Raw {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {}
}

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const asText = (value: unknown): string => (typeof value === 'string' ? value : '')

function asSnowflake(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  return String(value)
}

function asSnowflakes(value: unknown): string[] {
  return asList(value)
    .map(asSnowflake)
    .filter((v): v is string => v !== null)
}

function normalizeQuestion(raw: unknown): RecruitmentQuestion {
  const q = asRecord(raw)
  const type = QUESTION_TYPES.find((value) => value === q.type) ?? 'long'
  return {
    key: localKey(),
    help: asText(q.help),
    label: asText(q.label),
    type,
    required: q.required !== false,
    choices: asList(q.choices).filter((c): c is string => typeof c === 'string'),
  }
}

function normalizeSection(raw: unknown): RecruitmentSection {
  const s = asRecord(raw)
  return {
    key: localKey(),
    title: asText(s.title),
    description: asText(s.description),
    questions: asList(s.questions).map(normalizeQuestion),
  }
}

function normalizePosition(raw: unknown): RecruitmentPosition {
  const p = asRecord(raw)
  return {
    id: asText(p.id),
    slug: asText(p.slug),
    name: asText(p.name),
    description: asText(p.description),
    requirements: asList(p.requirements).map((raw) => {
      const r = asRecord(raw)
      return { ...(r as unknown as Requirement), strict: r.strict !== false, ...(r.role_ids ? { role_ids: asSnowflakes(r.role_ids) } : {}) }
    }),
    grade_id: asSnowflake(p.grade_id),
    closes_at: asText(p.closes_at) || null,
    auto_close: p.auto_close === true,
    opened_at: asText(p.opened_at) || null,
    places: typeof p.places === 'number' && p.places > 0 ? p.places : null,
    open: p.open === true,
    listed: p.listed !== false,
    forum_channel_id: asSnowflake(p.forum_channel_id),
    reviewer_role_ids: asSnowflakes(p.reviewer_role_ids),
    ping_role_ids: asSnowflakes(p.ping_role_ids),
    accepted_role_id: asSnowflake(p.accepted_role_id),
    sections: asList(p.sections).map(normalizeSection),
  }
}

export function normalizeRecruitmentConfig(raw: unknown): RecruitmentConfig {
  const r = asRecord(raw)
  const panel = asRecord(r.panel)
  const retention = typeof r.retention_days === 'number' ? r.retention_days : null
  return {
    channel_id: asSnowflake(r.channel_id),
    panel: {
      title: asText(panel.title),
      description: asText(panel.description),
      color: typeof panel.color === 'number' ? panel.color : null,
      image_url: asText(panel.image_url) || null,
      style: panel.style === 'select' ? 'select' : 'buttons',
      button_label: asText(panel.button_label),
      placeholder: asText(panel.placeholder),
    },
    positions: asList(r.positions).map(normalizePosition),
    admin_role_ids: asSnowflakes(r.admin_role_ids),
    retention_days: retention !== null && RETENTION_CHOICES.includes(retention) ? retention : 180,
    pending_days: typeof r.pending_days === 'number' && PENDING_CHOICES.includes(r.pending_days) ? r.pending_days : 90,
  }
}

export function newPosition(): RecruitmentPosition {
  return normalizePosition({})
}

/** Actif dès qu'un poste existe. */
export function isRecruitmentActive(config: unknown): boolean {
  return asList(asRecord(config).positions).length > 0
}

export function questionCount(position: RecruitmentPosition): number {
  return position.sections.reduce((total, section) => total + section.questions.length, 0)
}

/** Déplace un élément : c'est ainsi qu'on choisit l'ordre d'affichage. */
export function move<T>(items: T[], from: number, to: number): T[] {
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export interface RecruitmentIssue {
  /** Clé i18n sous `modules.recruitment.errors`. */
  key: string
  position?: number
  section?: number
}

/** Les contrôles du backend, avant l'appel. */
export function validateRecruitment(config: RecruitmentConfig): RecruitmentIssue[] {
  const issues: RecruitmentIssue[] = []
  const url = config.panel.image_url?.trim()
  if (url && !/^https:\/\/\S+$/i.test(url)) issues.push({ key: 'imageUrl' })
  config.positions.forEach((position, index) => {
    if (!position.name.trim()) issues.push({ key: 'positionName', position: index })
    position.sections.forEach((section, step) => {
      if (!section.title.trim()) issues.push({ key: 'sectionTitle', position: index, section: step })
    })
    for (const r of position.requirements) {
      if (r.type === 'custom' && !r.text?.trim()) issues.push({ key: 'customText', position: index })
      if ((r.type === 'role' || r.type === 'not_role') && !r.role_ids?.length) issues.push({ key: 'requirementRole', position: index })
    }
    if (position.sections.some((s) => s.questions.some((q) => !q.label.trim()))) issues.push({ key: 'questionLabel', position: index })
    if (position.sections.some((s) => s.questions.some((q) => hasChoices(q.type) && q.choices.filter((c) => c.trim()).length < 2))) issues.push({ key: 'choices', position: index })
    if (!position.open) return
    if (!position.forum_channel_id) issues.push({ key: 'openNoForum', position: index })
    if (questionCount(position) === 0) issues.push({ key: 'openNoQuestion', position: index })
  })
  return issues
}
