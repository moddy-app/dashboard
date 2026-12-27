// Module Équipe (`staff`) et données réelles (`/team`). Les snowflakes restent des chaînes.

export interface StaffPole {
  id: string
  name: string
  color: number | null
  /** Donnés à toute personne qui a un poste dans le pôle. */
  role_ids: string[]
}

export interface StaffGrade {
  id: string
  role_id: string
}

export interface StaffLadder {
  id: string
  pole_id: string | null
  /** Grade qui gère cette progression ; `null` : personne. */
  manager_grade_id: string | null
  /** Du plus haut au plus bas. */
  grades: StaffGrade[]
  /** Position sur la carte ; absente tant que le placement est automatique. */
  x?: number
  y?: number
}

export interface StaffConfig {
  poles: StaffPole[]
  ladders: StaffLadder[]
  /** Donnés à toute personne qui a un poste. */
  staff_role_ids: string[]
  ranks: {
    enabled: boolean
    announce_channel_id: string | null
    log_channel_id: string | null
    notify_member: boolean
    reason_required: boolean
  }
  absences: {
    enabled: boolean
    channel_id: string | null
    approval_required: boolean
    absent_role_id: string | null
    max_days: number
    notify_managers: boolean
  }
  state?: string
}

export interface TeamAccess {
  manage_guild: boolean
  manageable_grade_ids: string[]
  functions: { ranks: boolean; absences: boolean; recruitment: boolean }
}

export interface TeamMember {
  user_id: string
  name: string
  username: string
  avatar_url: string | null
  joined_at: string | null
  posts: { ladder_id: string; grade_id: string; manageable: boolean }[]
  absence: { id: string; ends_at: string } | null
  can_dismiss: boolean
}

export interface TeamEvent {
  id: string
  user_id: string
  actor_id: string | null
  kind: string
  from_name: string | null
  to_name: string | null
  reason: string | null
  source: string
  created_at: string
}

export type AbsenceStatus = "pending" | "approved" | "refused" | "cancelled" | "ended"

export interface TeamAbsence {
  id: string
  user_id: string
  starts_at: string
  ends_at: string
  reason: string | null
  status: AbsenceStatus
  member: { name: string | null; avatar_url: string | null }
}

export type RankKind = "add_post" | "promote" | "demote" | "remove_post" | "dismiss"
