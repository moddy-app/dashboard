import { api, API_BASE, ApiError } from '@/lib/auth'
import type {
  EconomyCatalog,
  EconomyConfig,
  LevelsCatalog,
  LevelsConfig,
  RewardConfig,
  ShopItemState,
} from '@/types/rewards'

// Niveaux et Économie. La config passe par les routes génériques des modules
// (`PUT` remplace tout) ; images et contenus cachés ont les leurs.

const MODULE = (guildId: string, moduleId: string) => `/guilds/${guildId}/modules/${moduleId}`

export interface RewardModules {
  levels: { config: LevelsConfig; catalog: LevelsCatalog }
  economy: { config: EconomyConfig; catalog: EconomyCatalog }
}
export type RewardModuleId = keyof RewardModules

export async function getRewardCatalog<M extends RewardModuleId>(
  guildId: string,
  moduleId: M
): Promise<RewardModules[M]['catalog']> {
  return (await api(`${MODULE(guildId, moduleId)}/catalog`)) as RewardModules[M]['catalog']
}

export interface LeaderboardMember {
  member_id: string
  rank: number
  /** Niveaux. */
  xp?: number
  level?: number
  level_name?: string | null
  /** Économie. */
  balance?: number
}

export interface Leaderboard {
  page: number
  pages: number
  total: number
  members: LeaderboardMember[]
}

/** `memberIds` (25 au plus) : seulement ces membres, avec leur rang dans tout le classement. */
export async function getLeaderboard(
  guildId: string,
  moduleId: RewardModuleId,
  { page, memberIds }: { page: number; memberIds?: string[] }
): Promise<Leaderboard> {
  const params = new URLSearchParams({ page: String(page) })
  if (memberIds) params.set('member_ids', memberIds.join(','))
  return (await api(`${MODULE(guildId, moduleId)}/leaderboard?${params}`)) as Leaderboard
}

/** Jamais configuré (`404` ou objet vide) → `null`. */
export async function getRewardConfig<M extends RewardModuleId>(
  guildId: string,
  moduleId: M
): Promise<RewardModules[M]['config'] | null> {
  try {
    const config = (await api(MODULE(guildId, moduleId))) as RewardModules[M]['config'] | null
    return config && Object.keys(config).length > 0 ? config : null
  } catch (e) {
    if (e instanceof ApiError && e.isNotFound) return null
    throw e
  }
}

/** La réponse est la config complète, défauts et `id` d'articles compris. */
export async function saveRewardConfig<C extends RewardConfig>(
  guildId: string,
  moduleId: RewardModuleId,
  config: Partial<C>
): Promise<C> {
  return (await api(MODULE(guildId, moduleId), { method: 'PUT', body: JSON.stringify(config) })) as C
}

export async function deleteRewardConfig(guildId: string, moduleId: RewardModuleId): Promise<void> {
  await api(MODULE(guildId, moduleId), { method: 'DELETE' })
}

function imageBody(file: File): RequestInit {
  const body = new FormData()
  body.append('file', file)
  return { method: 'PUT', body }
}

/* ------------------------------------------------- image de fond des cartes */

const CARD_IMAGE = (guildId: string) => `/guilds/${guildId}/card-image`

/** `version` change avec l'image : le navigateur ne ressert pas l'ancienne. */
export function cardImageUrl(guildId: string, version: string): string {
  return `${API_BASE}${CARD_IMAGE(guildId)}?v=${encodeURIComponent(version)}`
}

/** Renvoie la nouvelle version de l'image. */
export async function uploadCardImage(guildId: string, file: File): Promise<string> {
  const res = (await api(CARD_IMAGE(guildId), imageBody(file))) as { image_updated_at: string }
  return res.image_updated_at
}

export async function deleteCardImage(guildId: string): Promise<void> {
  await api(CARD_IMAGE(guildId), { method: 'DELETE' })
}

/* ---------------------------------------------------- articles de boutique */

const ITEM = (guildId: string, itemId: string) => `${MODULE(guildId, 'economy')}/items/${encodeURIComponent(itemId)}`

export async function getShopItemStates(guildId: string): Promise<ShopItemState[]> {
  const res = (await api(`${MODULE(guildId, 'economy')}/items/state`)) as { items: ShopItemState[] }
  return res.items
}

/** Remplace ce qui reste à vendre. Le contenu ne se relit jamais. */
export async function saveShopItemContent(
  guildId: string,
  itemId: string,
  mode: 'shared' | 'codes',
  content: string
): Promise<void> {
  await api(`${ITEM(guildId, itemId)}/content`, { method: 'PUT', body: JSON.stringify({ mode, content }) })
}

export function shopItemImageUrl(guildId: string, itemId: string, version: number): string {
  return `${API_BASE}${ITEM(guildId, itemId)}/image?v=${version}`
}

export async function uploadShopItemImage(guildId: string, itemId: string, file: File): Promise<void> {
  await api(`${ITEM(guildId, itemId)}/image`, imageBody(file))
}

export async function deleteShopItemImage(guildId: string, itemId: string): Promise<void> {
  await api(`${ITEM(guildId, itemId)}/image`, { method: 'DELETE' })
}
