import { api, ApiError } from '@/lib/auth'
import { normalizeDiscordAutomodConfig, serializeDiscordAutomodConfig } from '@/lib/discord-automod'
import type {
  DiscordAutomodApply,
  DiscordAutomodConfig,
  DiscordAutomodLockdown,
  DiscordAutomodRuleStatuses,
} from '@/types/discord-automod'

const BASE = (guildId: string) => `/guilds/${guildId}/modules/discord_automod`

/** Config actuelle ; `null` si le serveur n'a jamais configuré le module (404). */
export async function getDiscordAutomodConfig(guildId: string): Promise<DiscordAutomodConfig | null> {
  try {
    return normalizeDiscordAutomodConfig(await api(BASE(guildId)))
  } catch (e) {
    if (e instanceof ApiError && e.isNotFound) return null
    throw e
  }
}

/**
 * Sauvegarde. La réponse peut mettre quelques secondes : le backend attend que
 * le bot ait écrit les règles, et renvoie sous `_apply` ce que Discord a pris.
 * `_apply` n'est pas de la config.
 */
export async function saveDiscordAutomodConfig(
  guildId: string,
  config: DiscordAutomodConfig
): Promise<{ config: DiscordAutomodConfig; apply: DiscordAutomodApply | null }> {
  const body = await api(BASE(guildId), {
    method: 'PUT',
    body: JSON.stringify(serializeDiscordAutomodConfig(config)),
  })
  return {
    config: normalizeDiscordAutomodConfig(body),
    apply: (body as { _apply?: DiscordAutomodApply } | null)?._apply ?? null,
  }
}

export async function deleteDiscordAutomodConfig(guildId: string): Promise<void> {
  await api(BASE(guildId), { method: 'DELETE' })
}

/**
 * État des règles dans Discord (`rules` à `null` quand il n'est pas lisible) et
 * verrouillage anti-raid en cours.
 */
export async function getDiscordAutomodStatus(
  guildId: string
): Promise<{ rules: DiscordAutomodRuleStatuses | null; lockdown: DiscordAutomodLockdown | null }> {
  const body = (await api(`${BASE(guildId)}/status`)) as {
    readable?: boolean
    rules?: DiscordAutomodRuleStatuses
    lockdown?: DiscordAutomodLockdown | null
  }
  return { rules: body.readable ? (body.rules ?? {}) : null, lockdown: body.lockdown ?? null }
}

/** Le bot rouvre ce que le verrouillage a fermé ; `failed` : salons restés fermés. */
export async function liftDiscordAutomodLockdown(guildId: string): Promise<{ reopened: number; failed: number }> {
  return (await api(`${BASE(guildId)}/lockdown/lift`, { method: 'POST' })) as { reopened: number; failed: number }
}
