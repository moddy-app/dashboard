import { api, ApiError } from '@/lib/auth'
import {
  normalizeTempVoiceCatalog,
  normalizeTempVoiceChannelPage,
  normalizeTempVoiceConfig,
  normalizeTempVoiceDiagnostics,
  normalizeTempVoiceLogPage,
  normalizeTempVoiceSummary,
  serializeTempVoiceConfig,
} from '@/lib/temp-voice'
import type {
  TempVoiceCatalog,
  TempVoiceChannelPage,
  TempVoiceConfig,
  TempVoiceDiagnostics,
  TempVoiceLogGroup,
  TempVoiceLogPage,
  TempVoiceSummary,
} from '@/types/temp-voice'

const BASE = (guildId: string) => `/guilds/${guildId}/modules/temp_voice`

/**
 * Config actuelle. Un `404` veut dire « jamais configuré » : on renvoie `null`
 * et l'appelant part d'un formulaire vierge.
 */
export async function getTempVoiceConfig(guildId: string): Promise<TempVoiceConfig | null> {
  try {
    return normalizeTempVoiceConfig(await api(BASE(guildId)))
  } catch (e) {
    if (e instanceof ApiError && e.isNotFound) return null
    throw e
  }
}

/**
 * `PUT` avec l'**objet complet**. Le backend vérifie en plus, si Discord répond,
 * le type de chaque salon, les permissions du bot là où Discord les vérifie et
 * l'existence des rôles (422 lisible sinon). Le bot recharge la config à la
 * notification : les vocaux déjà créés gardent leurs réglages.
 */
export async function saveTempVoiceConfig(
  guildId: string,
  config: TempVoiceConfig
): Promise<TempVoiceConfig> {
  return normalizeTempVoiceConfig(
    await api(BASE(guildId), {
      method: 'PUT',
      body: JSON.stringify(serializeTempVoiceConfig(config)),
    })
  )
}

/** Supprime la config : plus aucun vocal n'est créé, ceux qui existent disparaissent en se vidant. */
export async function deleteTempVoiceConfig(guildId: string): Promise<void> {
  await api(BASE(guildId), { method: 'DELETE' })
}

export async function getTempVoiceCatalog(guildId: string): Promise<TempVoiceCatalog> {
  return normalizeTempVoiceCatalog(await api(`${BASE(guildId)}/catalog`))
}

/** À appeler à l'ouverture et après chaque sauvegarde : les permissions bougent. */
export async function getTempVoiceDiagnostics(guildId: string): Promise<TempVoiceDiagnostics> {
  return normalizeTempVoiceDiagnostics(await api(`${BASE(guildId)}/diagnostics`))
}

export async function getTempVoiceSummary(guildId: string): Promise<TempVoiceSummary> {
  return normalizeTempVoiceSummary(await api(`${BASE(guildId)}/summary`))
}

export async function getTempVoiceChannels(
  guildId: string,
  { limit = 25, offset = 0 }: { limit?: number; offset?: number } = {}
): Promise<TempVoiceChannelPage> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  return normalizeTempVoiceChannelPage(await api(`${BASE(guildId)}/channels?${query}`))
}

export async function getTempVoiceLogs(
  guildId: string,
  { limit = 25, offset = 0, action }: { limit?: number; offset?: number; action?: string } = {}
): Promise<TempVoiceLogPage> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  if (action) query.set('action', action)
  return normalizeTempVoiceLogPage(await api(`${BASE(guildId)}/logs?${query}`))
}

export type { TempVoiceLogGroup }
