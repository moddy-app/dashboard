import type {
  RecruitmentConfig,
  RecruitmentPosition,
  RecruitmentQuestion,
  RecruitmentQuestionType,
  RecruitmentSection,
} from '@/types/recruitment'

// Helpers du module Recrutement. Les limites sont celles du bot, que le backend
// vérifie aussi.

export const RECRUITMENT_LIMITS = {
  positions: 10,
  sections: 5,
  questions: 5,
  choices: 10,
  roles: 5,
  name: 45,
  description: 200,
  conditions: 1000,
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
]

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
    label: asText(q.label),
    type,
    required: q.required !== false,
    choices: asList(q.choices).filter((c): c is string => typeof c === 'string'),
  }
}

function normalizeSection(raw: unknown): RecruitmentSection {
  const s = asRecord(raw)
  return {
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
    conditions: asText(p.conditions),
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
    if (!position.open) return
    if (!position.forum_channel_id) issues.push({ key: 'openNoForum', position: index })
    if (questionCount(position) === 0) issues.push({ key: 'openNoQuestion', position: index })
  })
  return issues
}
