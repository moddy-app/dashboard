import { api } from "@/lib/auth"
import { normalizeStaffConfig } from "@/lib/staff"
import type { RankKind, StaffConfig, TeamAbsence, TeamAccess, TeamEvent, TeamMember } from "@/types/staff"

const BASE = (guildId: string) => `/team/${guildId}`

export async function saveStaffConfig(guildId: string, config: StaffConfig): Promise<StaffConfig> {
  const body = { ...config }
  delete body.state // l'état enregistré est conservé
  return normalizeStaffConfig(
    await api(`/guilds/${guildId}/modules/staff`, { method: "PUT", body: JSON.stringify(body) })
  )
}

export const getTeamAccess = async (guildId: string) => (await api(`${BASE(guildId)}/me`)) as TeamAccess

export const getTeamMembers = async (guildId: string) =>
  ((await api(`${BASE(guildId)}/members`)) as { members: TeamMember[] }).members

export const getTeamEvents = async (guildId: string, userId: string, before?: string) =>
  (await api(
    `${BASE(guildId)}/events?user_id=${userId}&limit=10${before ? `&before=${encodeURIComponent(before)}` : ""}`
  )) as { events: TeamEvent[]; next: string | null }

export const changeRank = (
  guildId: string,
  userId: string,
  body: { kind: RankKind; ladder_id?: string; grade_id?: string; reason?: string }
) => api(`${BASE(guildId)}/members/${userId}/rank`, { method: "POST", body: JSON.stringify(body) })

export const getAbsences = async (guildId: string, status: "pending" | "approved") =>
  ((await api(`${BASE(guildId)}/absences?status=${status}&limit=50`)) as { absences: TeamAbsence[] }).absences

export const decideAbsence = (guildId: string, id: string, accept: boolean, reason?: string) =>
  api(`${BASE(guildId)}/absences/${id}/decision`, { method: "POST", body: JSON.stringify({ accept, reason }) })

export const cancelAbsence = (guildId: string, id: string) =>
  api(`${BASE(guildId)}/absences/${id}/cancel`, { method: "POST" })
