import { api, ApiError } from '@/lib/auth'
import { normalizeSurveillanceConfig } from '@/lib/surveillance'
import type { SurveillanceConfig, SurveillanceList, SurveillanceStatus } from '@/types/surveillance'

const BASE = (guildId: string) => `/guilds/${guildId}/modules/surveillance`

/** Config actuelle ; `null` si le serveur n'a jamais configuré le module (404). */
export async function getSurveillanceConfig(guildId: string): Promise<SurveillanceConfig | null> {
  try {
    return normalizeSurveillanceConfig(await api(BASE(guildId)))
  } catch (e) {
    if (e instanceof ApiError && e.isNotFound) return null
    throw e
  }
}

export async function saveSurveillanceConfig(guildId: string, config: SurveillanceConfig): Promise<SurveillanceConfig> {
  return normalizeSurveillanceConfig(await api(BASE(guildId), { method: 'PUT', body: JSON.stringify(config) }))
}

export async function deleteSurveillanceConfig(guildId: string): Promise<void> {
  await api(BASE(guildId), { method: 'DELETE' })
}

export async function listSurveillances(
  guildId: string,
  filters: { status?: SurveillanceStatus; limit: number; offset: number }
): Promise<SurveillanceList> {
  const query = new URLSearchParams({ limit: String(filters.limit), offset: String(filters.offset) })
  if (filters.status) query.set('status', filters.status)
  return (await api(`${BASE(guildId)}/surveillances?${query}`)) as SurveillanceList
}
