// Module `sanction_appeals` : la config que le bot lit, et ses appels (lecture seule).

export type AppealSanctionType = 'ban' | 'mute' | 'warn'

/** Une étape du formulaire : une page côté membre, sur le site. */
export interface AppealSection {
  title: string
  questions: string[]
}

export interface SanctionAppealsConfig {
  forum_channel_id: string | null
  sections: AppealSection[]
  reviewer_role_ids: string[]
  ping_role_ids: string[]
  sanction_types: AppealSanctionType[]
}

export type AppealStatus = 'pending' | 'accepted' | 'refused'

export interface SanctionAppeal {
  id: string
  case_id: string
  case_reference: string | null
  user_id: string
  status: AppealStatus
  thread_id: string | null
  decided_by: string | null
  decision_reason: string | null
  decided_at: string | null
  next_appeal_at: string | null
  submitted_at: string | null
  created_at: string
  member_name: string | null
  sanction: {
    action: string | null
    reason: string | null
    moderator_id: string | null
    created_at: string | null
    expires_at: string | null
  }
  sections: (AppealSection & { answers: string[] })[]
}

export interface SanctionAppealList {
  appeals: SanctionAppeal[]
  total: number
  by_status: Record<AppealStatus, number>
}
