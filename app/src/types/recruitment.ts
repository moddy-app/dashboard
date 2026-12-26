// Module Recrutement (`recruitment`). Les snowflakes restent des chaînes.

export type RecruitmentQuestionType = 'short' | 'long' | 'number' | 'yes_no' | 'single' | 'multiple' | 'scale'

export type RequirementType =
  | 'custom' | 'level' | 'balance' | 'server_days' | 'account_days' | 'role' | 'not_role'
  | 'no_sanction' | 'invites' | 'boosting' | 'server_tag' | 'altguard' | 'cooldown'

export interface Requirement {
  id: string
  type: RequirementType
  strict: boolean
  text?: string
  min?: number
  days?: number
  role_ids?: string[]
}

export interface RequirementTypes {
  types: Partial<Record<RequirementType, { available: boolean; reason: 'module_off' | 'no_tag' | 'not_tracked' | null }>>
  currency: { name: string; emoji: string | null } | null
}

/** Condition telle qu'elle a été vérifiée à l'envoi d'une candidature. */
export type CheckedRequirement = Requirement & {
  status: 'met' | 'unmet' | 'confirm' | 'unknown'
  current?: number | null
  label?: string | null
  role_names?: string[]
}

export interface RecruitmentQuestion {
  /** Identité locale pour l'éditeur, jamais envoyée. */
  key?: string
  help: string
  label: string
  type: RecruitmentQuestionType
  required: boolean
  choices: string[]
}

export interface RecruitmentSection {
  key?: string
  title: string
  description: string
  questions: RecruitmentQuestion[]
}

export interface RecruitmentPosition {
  /** Vide tant que le backend ne l'a pas attribué. */
  id: string
  slug: string
  name: string
  description: string
  requirements: Requirement[]
  grade_id: string | null
  closes_at: string | null
  auto_close: boolean
  opened_at: string | null
  places: number | null
  open: boolean
  /** Montré dans l'annonce. */
  listed: boolean
  forum_channel_id: string | null
  reviewer_role_ids: string[]
  ping_role_ids: string[]
  accepted_role_id: string | null
  sections: RecruitmentSection[]
}

export type RecruitmentPanelStyle = 'buttons' | 'select'

export interface RecruitmentPanel {
  title: string
  description: string
  color: number | null
  image_url: string | null
  style: RecruitmentPanelStyle
  button_label: string
  placeholder: string
}

export interface RecruitmentConfig {
  channel_id: string | null
  panel: RecruitmentPanel
  positions: RecruitmentPosition[]
  admin_role_ids: string[]
  retention_days: number
  pending_days: number
}

export type ApplicationStatus = 'pending' | 'accepted' | 'refused' | 'expired' | 'withdrawn'

export interface RecruitmentApplication {
  id: string
  user_id: string
  position_id: string
  position_name: string | null
  status: ApplicationStatus
  member: { name: string | null; avatar_url: string | null }
  sections: {
    title: string
    description: string | null
    questions: RecruitmentQuestion[]
    answers: (string | string[] | null)[]
  }[]
  decided_by: string | null
  decision_reason: string | null
  decided_at: string | null
  submitted_at: string | null
  created_at: string
  thread_id: string | null
  requirements?: CheckedRequirement[] | null
  form?: { requirements?: CheckedRequirement[] | null } | null
}

export interface RecruitmentApplicationList {
  applications: RecruitmentApplication[]
  total: number
  by_status: Record<ApplicationStatus, number>
}

export interface RecruitmentAccess {
  admin: boolean
  manage_guild: boolean
  guild: { id: string; name: string | null; icon_url: string | null }
  positions: { id: string; slug: string; name: string; open: boolean }[]
}
