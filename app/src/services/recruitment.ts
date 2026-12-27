import { api } from '@/lib/auth'
import { normalizeRecruitmentConfig, normalizeSection } from '@/lib/recruitment'
import type { Channel, Role } from '@/types/api'
import type {
  Answer,
  ApplicationStatus,
  JobPage,
  RecruitmentAccess,
  RecruitmentApplication,
  RecruitmentApplicationList,
  RecruitmentConfig,
  RequirementTypes,
} from '@/types/recruitment'

const BASE = (guildId: string) => `/recruitment/${guildId}`

export async function getRecruitmentAccess(guildId: string): Promise<RecruitmentAccess> {
  return (await api(`${BASE(guildId)}/me`)) as RecruitmentAccess
}

export async function getRecruitmentConfig(guildId: string): Promise<RecruitmentConfig> {
  return normalizeRecruitmentConfig(await api(`${BASE(guildId)}/config`))
}

export async function saveRecruitmentConfig(
  guildId: string,
  config: RecruitmentConfig
): Promise<RecruitmentConfig> {
  return normalizeRecruitmentConfig(
    await api(`${BASE(guildId)}/config`, { method: 'PUT', body: JSON.stringify(config, (k, v) => (k === 'key' ? undefined : v)) })
  )
}

export async function getRecruitmentDiscord(
  guildId: string
): Promise<{ channels: Channel[]; roles: Role[] }> {
  return (await api(`${BASE(guildId)}/discord`)) as { channels: Channel[]; roles: Role[] }
}

export async function listApplications(
  guildId: string,
  filters: { status?: ApplicationStatus; positionId?: string; limit?: number; offset?: number } = {}
): Promise<RecruitmentApplicationList> {
  const query = new URLSearchParams()
  if (filters.status) query.set('status', filters.status)
  if (filters.positionId) query.set('position_id', filters.positionId)
  query.set('limit', String(filters.limit ?? 50))
  query.set('offset', String(filters.offset ?? 0))
  return (await api(`${BASE(guildId)}/applications?${query}`)) as RecruitmentApplicationList
}

export async function getApplication(guildId: string, id: string): Promise<RecruitmentApplication> {
  return (await api(`${BASE(guildId)}/applications/${encodeURIComponent(id)}`)) as RecruitmentApplication
}

export async function decideApplication(
  guildId: string,
  id: string,
  accept: boolean,
  reason: string
): Promise<RecruitmentApplication> {
  return (await api(`${BASE(guildId)}/applications/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify({ accept, reason: reason.trim() || null }),
  })) as RecruitmentApplication
}

export const getRequirementTypes = async (guildId: string) =>
  (await api(`${BASE(guildId)}/requirement-types`)) as RequirementTypes

/** Page de candidature : le lien est au nom du membre, le backend vérifie que c'est bien lui. */
export interface JobRef {
  guildId: string
  slug: string
  userId: string
}

const JOB = ({ guildId, slug, userId }: JobRef) => `/jobs/${guildId}/${encodeURIComponent(slug)}/${userId}`

export async function getJob(ref: JobRef): Promise<JobPage> {
  const page = (await api(JOB(ref))) as JobPage
  return {
    ...page,
    requirements: page.requirements ?? [],
    can_apply: page.can_apply !== false,
    form: page.form && { ...page.form, sections: page.form.sections.map(normalizeSection) },
  }
}

export async function sendApplication(ref: JobRef, body: { version: string; answers: Answer[][]; confirmed: string[] }): Promise<void> {
  await api(JOB(ref), { method: 'POST', body: JSON.stringify(body) })
}

export async function withdrawApplication(ref: JobRef): Promise<void> {
  await api(JOB(ref), { method: 'DELETE' })
}
