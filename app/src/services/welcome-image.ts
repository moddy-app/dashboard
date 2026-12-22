import { api, API_BASE, ApiError } from '@/lib/auth'

// Image de fond d'un message de bienvenue. L'envoi exige que le message existe
// déjà dans la config, qui ne garde ensuite que l'empreinte `sha256`.

const path = (guildId: string, entryId: string) =>
  `/guilds/${guildId}/modules/welcome_channel/messages/${entryId}/background`

/** Envoie (ou remplace) le fond d'un message enregistré. Rend son empreinte. */
export async function uploadWelcomeBackground(guildId: string, entryId: string, file: File): Promise<string> {
  const body = new FormData()
  body.append('file', file)
  return ((await api(path(guildId, entryId), { method: 'POST', body })) as { sha256: string }).sha256
}

/** Sans effet quand il n'y en a pas. */
export async function deleteWelcomeBackground(guildId: string, entryId: string): Promise<void> {
  await api(path(guildId, entryId), { method: 'DELETE' })
}

/**
 * Le fond enregistré, en adresse locale (`blob:`), `null` s'il n'y en a pas.
 * L'aperçu en lit les pixels : une image d'un autre domaine ne le permettrait
 * pas. À l'appelant de libérer l'adresse.
 */
export async function fetchWelcomeBackground(
  guildId: string,
  entryId: string,
  signal: AbortSignal
): Promise<string | null> {
  const response = await fetch(`${API_BASE}${path(guildId, entryId)}`, { credentials: 'include', signal })
  if (response.status === 404) return null
  if (!response.ok) throw new ApiError(response.status, `HTTP ${response.status}`)
  return URL.createObjectURL(await response.blob())
}
