import { api, ApiError } from '@/lib/auth'
import { normalizeSanctionAppealsConfig, serializeSanctionAppealsConfig } from '@/lib/sanction-appeals'
import type { AppealStatus, SanctionAppeal, SanctionAppealList, SanctionAppealsConfig } from '@/types/sanction-appeals'

const BASE = (guildId: string) => `/guilds/${guildId}/modules/sanction_appeals`

/** Config actuelle ; `null` si le serveur n'a jamais configuré le module (404). */
export async function getSanctionAppealsConfig(guildId: string): Promise<SanctionAppealsConfig | null> {
  try {
    return normalizeSanctionAppealsConfig(await api(BASE(guildId)))
  } catch (e) {
    if (e instanceof ApiError && e.isNotFound) return null
    throw e
  }
}

export async function saveSanctionAppealsConfig(
  guildId: string,
  config: SanctionAppealsConfig
): Promise<SanctionAppealsConfig> {
  return normalizeSanctionAppealsConfig(
    await api(BASE(guildId), { method: 'PUT', body: JSON.stringify(serializeSanctionAppealsConfig(config)) })
  )
}

export async function deleteSanctionAppealsConfig(guildId: string): Promise<void> {
  await api(BASE(guildId), { method: 'DELETE' })
}

export async function listSanctionAppeals(
  guildId: string,
  filters: { status?: AppealStatus; caseId?: string; limit?: number; offset?: number } = {}
): Promise<SanctionAppealList> {
  const query = new URLSearchParams()
  if (filters.status) query.set('status', filters.status)
  if (filters.caseId) query.set('case_id', filters.caseId)
  query.set('limit', String(filters.limit ?? 50))
  query.set('offset', String(filters.offset ?? 0))
  return (await api(`${BASE(guildId)}/appeals?${query}`)) as SanctionAppealList
}

export async function getSanctionAppeal(guildId: string, appealId: string): Promise<SanctionAppeal> {
  return (await api(`${BASE(guildId)}/appeals/${appealId}`)) as SanctionAppeal
}
