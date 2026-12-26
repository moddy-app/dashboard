// Modules Niveaux (`levels`) et Économie (`economy`) : ils partagent leurs
// sources de gains et le fond de leurs cartes. Identifiants Discord en chaînes.

export type SourceConfig = Record<string, number>

export interface SourceField {
  key: string
  default: number
  min: number
  max: number
}

export interface SourceMeta {
  key: string
  /** Gain tiré entre `min` et `max`, sinon `amount`. */
  ranged: boolean
  /** Module dont la source dépend, `null` si aucun. */
  module: string | null
  /** `false` : ce module ne tourne pas, la source ne rapporte rien. */
  fields: SourceField[]
}

export type CardBackground = 'avatar' | 'color' | 'image'
export type CardShade = 'light' | 'medium' | 'strong'
export type CardPart = 'username' | 'rank' | 'total_xp'

export interface CardConfig {
  card_background: CardBackground
  card_shade: CardShade
  /** Entier Discord ; `null` = couleur automatique. */
  card_color: number | null
}

export interface CardCatalog {
  backgrounds: CardBackground[]
  shades: CardShade[]
  /** `null` : aucune image enregistrée. Sert aussi de paramètre anti-cache. */
  image_updated_at: string | null
  image_types: string[]
  image_max_bytes: number
  image_size: [number, number]
}

/** Ce que les deux modules ont en commun. */
export interface RewardConfig extends CardConfig {
  sources: Record<string, SourceConfig>
  excluded_channel_ids: string[]
  excluded_role_ids: string[]
  state?: string
}

export interface RewardCatalog {
  sources: SourceMeta[]
  card: CardCatalog
  limits: { excluded: number }
}

/* ---------------------------------------------------------------- niveaux */

export type AnnounceMode = 'same' | 'channel' | 'dm' | 'reaction'

export interface Level {
  xp: number
  name: string | null
  role_ids: string[]
}

export interface LevelsConfig extends RewardConfig {
  announce: AnnounceMode[]
  announce_channel_id: string | null
  /** `null` = le texte de Moddy, dans la langue du serveur. */
  announce_message: string | null
  announce_card: boolean
  card_show: CardPart[]
  levels: Level[]
  rewards_stack: boolean
  rewards_removed_on_drop: boolean
  multipliers: { role_id: string; multiplier: number }[]
  reset_on_leave: boolean
  decay_enabled: boolean
  decay_after_days: number
  decay_unit: 'xp' | 'percent'
  decay_amount: number
  decay_floor_level: number
}

export interface LevelsCatalog extends RewardCatalog {
  announce_modes: AnnounceMode[]
  decay_units: ('xp' | 'percent')[]
  placeholders: string[]
  card: CardCatalog & { parts: CardPart[] }
  /** XP d'un exemple de niveaux. */
  example_levels: number[]
  limits: {
    excluded: number
    levels: number
    level_roles: number
    level_name: number
    xp: number
    multipliers: number
    multiplier_min: number
    multiplier_max: number
    message: number
    decay_days: number
    decay_xp: number
  }
}

/* --------------------------------------------------------------- économie */

export type ItemKind = 'role' | 'custom' | 'secret'

export interface ShopItem {
  /** Stable à vie : achats, contenus et image y sont rattachés. Absent = nouveau. */
  id?: string
  kind: ItemKind
  name: string
  description: string | null
  price: number
  role_id: string | null
  /** 0 = pour toujours. */
  days: number
  question: string | null
  /** 0 = sans limite, articles déjà vendus compris. */
  stock: number
  per_member: number
  required_role_id: string | null
}

export interface EconomyConfig extends RewardConfig {
  /** `oddies` : la monnaie de Moddy, commune à tous les serveurs. */
  currency: 'oddies' | 'server'
  currency_name: string | null
  currency_emoji: string | null
  daily_amount: number
  daily_streak: boolean
  level_up_amount: number
  items: ShopItem[]
  orders_channel_id: string | null
}

export interface EconomyCatalog extends RewardCatalog {
  currencies: ('oddies' | 'server')[]
  oddies: { sources: Record<string, SourceConfig>; daily_limit: number; daily_amount: number }
  item_kinds: ItemKind[]
  limits: {
    excluded: number
    items: number
    name: number
    description: number
    question: number
    price: number
    days: number
    stock: number
    currency_name: number
    amount: number
    content: number
    codes: number
  }
}

export interface ShopItemState {
  id: string
  sold: number
  /** Codes encore à vendre ; `null` si le texte est commun à tous. */
  contents_left: number | null
  shared: boolean
  has_image: boolean
}
