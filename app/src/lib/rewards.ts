import i18n from '@/i18n'
import { ApiError } from '@/lib/auth'
import type {
  CardCatalog,
  EconomyCatalog,
  EconomyConfig,
  Level,
  LevelsCatalog,
  LevelsConfig,
  RewardConfig,
  ShopItem,
  SourceConfig,
  SourceMeta,
} from '@/types/rewards'

/** Clé i18n commune aux deux modules. */
export const RK = 'modules.rewards'

/**
 * Erreurs de saisie, par chemin. Le premier segment est la sous-page qui porte
 * le champ : la ligne qui y mène se signale aussi.
 */
export type RewardErrors = Record<string, string>

const t = i18n.t.bind(i18n)

export function formatNumber(value: number): string {
  return value.toLocaleString(i18n.language)
}

export function rangeError(value: number, min: number, max: number, integer = true): string | null {
  if (value >= min && value <= max && (!integer || Number.isInteger(value))) return null
  return t(`${RK}.errors.range`, { min: formatNumber(min), max: formatNumber(max) })
}

/* ---------------------------------------------------------------- sources */

export function sourceValues(meta: SourceMeta, config: SourceConfig | undefined): SourceConfig {
  return Object.fromEntries(meta.fields.map((f) => [f.key, config?.[f.key] ?? f.default]))
}

export function isSourceOn(values: SourceConfig): boolean {
  return (values.max ?? values.amount ?? 0) > 0
}

export const isAmountField = (key: string) => key === 'min' || key === 'max' || key === 'amount'

/** « 10 à 20 par message » */
export function sourceSummary(meta: SourceMeta, values: SourceConfig): string {
  if (!isSourceOn(values)) return t(`${RK}.off`)
  const { min, max, amount } = values
  const gain = meta.ranged
    ? min === max
      ? formatNumber(max)
      : t(`${RK}.between`, { min: formatNumber(min), max: formatNumber(max) })
    : formatNumber(amount)
  return t(`${RK}.sources.${meta.key}.per`, { gain, defaultValue: gain })
}

export function validateSource(meta: SourceMeta, values: SourceConfig): RewardErrors {
  const errors: RewardErrors = {}
  for (const f of meta.fields) {
    const error = rangeError(values[f.key], f.min, f.max)
    if (error) errors[f.key] = error
  }
  if (meta.ranged && !errors.min && !errors.max && values.max < values.min) {
    errors.max = t(`${RK}.errors.maxBelowMin`)
  }
  return errors
}

export function activeSources(sources: SourceMeta[], config: RewardConfig): SourceMeta[] {
  return sources.filter((s) => isSourceOn(sourceValues(s, config.sources[s.key])))
}

export function exclusionsSummary(config: RewardConfig): string {
  const { excluded_channel_ids: channels, excluded_role_ids: roles } = config
  return (
    [
      channels.length > 0 && t(`${RK}.channelsCount`, { count: channels.length }),
      roles.length > 0 && t(`${RK}.rolesCount`, { count: roles.length }),
    ]
      .filter(Boolean)
      .join(', ') || t(`${RK}.noExclusion`)
  )
}

/** Refus immédiat d'une image ; le serveur recadre et vérifie le reste. */
export function cardImageError(file: File, card: CardCatalog): string | null {
  if (!card.image_types.includes(file.type)) return t(`${RK}.errors.image_invalid`)
  if (file.size > card.image_max_bytes) return t(`${RK}.errors.image_too_large`)
  return null
}

/* ---------------------------------------------------------------- niveaux */

export const sortLevels = (levels: Level[]) => [...levels].sort((a, b) => a.xp - b.xp)

/** XP proposée pour le niveau suivant : l'écart grandit doucement. */
export function nextLevelXp(levels: Level[], ceiling: number): number {
  const xp = sortLevels(levels).map((l) => l.xp)
  const last = xp.at(-1)
  if (last === undefined) return 100
  const gap = last - (xp.at(-2) ?? 0)
  return Math.min(ceiling, last + Math.max(50, Math.round((gap * 1.25) / 50) * 50))
}

/** XP restante après `days` jours de perte, calculée comme Moddy. */
export function xpAfterDecay(xp: number, days: number, config: LevelsConfig): number {
  const { decay_amount, decay_unit, decay_floor_level, levels } = config
  // Un plancher au-dessus du dernier niveau vaut le dernier niveau.
  const floor = sortLevels(levels)[Math.min(decay_floor_level, levels.length) - 1]?.xp ?? 0
  for (let day = 0; day < days && xp > floor; day++) {
    const lost = decay_unit === 'percent' ? Math.max(1, Math.floor((xp * decay_amount) / 100)) : decay_amount
    xp = Math.max(floor, xp - lost)
  }
  return xp
}

export function validateLevel(level: Level, others: Level[], limits: LevelsCatalog['limits']): RewardErrors {
  const xp =
    rangeError(level.xp, 1, limits.xp) ??
    (others.some((l) => l.xp === level.xp) ? t('modules.levels.errors.sameXp') : null)
  return xp ? { xp } : {}
}

export function validateLevels(config: LevelsConfig, catalog: LevelsCatalog): RewardErrors {
  const { limits } = catalog
  const errors: RewardErrors = {}
  const add = (path: string, error: string | null) => {
    if (error) errors[path] = error
  }
  for (const m of config.multipliers) {
    add(`multipliers.${m.role_id}`, rangeError(m.multiplier, limits.multiplier_min, limits.multiplier_max, false))
  }
  if (config.announce.includes('channel') && !config.announce_channel_id) {
    add('announce.channel', t('modules.levels.errors.announceChannel'))
  }
  if (config.decay_enabled) {
    add('activity.days', rangeError(config.decay_after_days, 1, limits.decay_days))
    add('activity.amount', rangeError(config.decay_amount, 1, config.decay_unit === 'percent' ? 100 : limits.decay_xp))
    add('activity.floor', rangeError(config.decay_floor_level, 0, limits.levels))
  }
  return errors
}

/* --------------------------------------------------------------- économie */

export function currencyName(config: EconomyConfig): string {
  if (config.currency === 'oddies') return 'Oddies'
  return config.currency_name?.trim() || t('modules.economy.currency.defaultName')
}

export function priceLabel(price: number, config: EconomyConfig): string {
  return `${formatNumber(price)} ${currencyName(config)}`
}

export function newShopItem(kind: ShopItem['kind']): ShopItem {
  return {
    kind,
    name: '',
    description: null,
    price: NaN,
    role_id: null,
    days: 0,
    question: null,
    stock: 0,
    per_member: 0,
    required_role_id: null,
  }
}

export function validateShopItem(item: ShopItem, limits: EconomyCatalog['limits']): RewardErrors {
  const errors: RewardErrors = {}
  const add = (path: string, error: string | null) => {
    if (error) errors[path] = error
  }
  if (!item.name.trim()) add('name', t('modules.economy.errors.name'))
  add('price', rangeError(item.price, 1, limits.price))
  if (item.kind === 'role') {
    if (!item.role_id) add('role', t('modules.economy.errors.role'))
    add('days', rangeError(item.days, 0, limits.days))
  }
  add('limits.stock', rangeError(item.stock, 0, limits.stock))
  add('limits.per_member', rangeError(item.per_member, 0, limits.stock))
  return errors
}

export function validateEconomy(config: EconomyConfig, catalog: EconomyCatalog): RewardErrors {
  const errors: RewardErrors = {}
  const add = (path: string, error: string | null) => {
    if (error) errors[path] = error
  }
  if (config.currency === 'server') {
    add('gains.daily', rangeError(config.daily_amount, 0, catalog.limits.amount))
    add('gains.level_up', rangeError(config.level_up_amount, 0, catalog.limits.amount))
  }
  if (!config.orders_channel_id && config.items.some((i) => i.kind === 'custom')) {
    add('shop.orders', t('modules.economy.errors.ordersChannel'))
  }
  return errors
}

/* ------------------------------------------------------ refus du serveur */

const KNOWN = [
  'announce_channel_required',
  'announce_channel_invalid',
  'orders_channel_required',
  'orders_channel_invalid',
  'missing_permission',
  'missing_manage_guild',
  'role_everyone',
  'role_managed',
  'role_too_high',
  'content_empty',
  'content_too_long',
  'too_many_codes',
  'image_too_large',
  'image_invalid',
]

/** Refus lisible d'une écriture (422 à code), `null` pour toute autre erreur. */
export function rewardRefusal(e: unknown, roleName: (id: string) => string): string | null {
  if (!(e instanceof ApiError) || e.status !== 422 || e.validationIssues.length > 0) return null
  const code = String(e.body?.code ?? '').replace(/^(levels|economy)_/, '')
  if (!KNOWN.includes(code)) return e.message
  const ids = Array.isArray(e.body?.role_ids) ? e.body.role_ids.map(String) : []
  return t(`${RK}.errors.${code}`, { roles: ids.map((id) => `@${roleName(id)}`).join(', '), count: ids.length })
}
