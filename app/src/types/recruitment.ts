// Module Recrutement (`recruitment`). Les snowflakes restent des chaînes.

export type RecruitmentQuestionType = 'short' | 'long' | 'number' | 'yes_no' | 'single' | 'multiple'

export interface RecruitmentQuestion {
  label: string
  type: RecruitmentQuestionType
  required: boolean
  choices: string[]
}

export interface RecruitmentSection {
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
  conditions: string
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
}

export type ApplicationStatus = 'pending' | 'accepted' | 'refused'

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
