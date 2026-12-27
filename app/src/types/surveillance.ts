// Module `surveillance` : la config que le bot lit, et les surveillances (lecture seule).

export interface SurveillanceConfig {
  forum_channel_id: string | null
  ping_role_ids: string[]
  staff_role_ids: string[]
  max_duration_days: number
  retention_days: number
}

export type SurveillanceStatus = 'active' | 'paused' | 'ended'

export interface Surveillance {
  id: string
  target_id: string
  opened_by: string
  ended_by: string | null
  reason: string
  status: SurveillanceStatus
  mode: 'ping' | 'forum'
  thread_id: string | null
  started_at: string
  ends_at: string
  ended_at: string | null
}

export interface SurveillanceList {
  surveillances: Surveillance[]
  total: number
  by_status: Record<SurveillanceStatus, number>
}
