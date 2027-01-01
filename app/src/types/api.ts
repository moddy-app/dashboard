// Types TypeScript complets basés sur docs/API_ENDPOINTS.md

// ─── Attributs ────────────────────────────────────────────────────────────────

export interface GuildAttributes {
  PREMIUM?: true
  BETA?: true
  BLACKLISTED?: true
  /** Serveur officiel de Moddy */
  OFFICIAL?: true
  /** Serveur d'une organisation vérifiée par Moddy */
  VERIFIED_ORG?: true
}

export interface UserAttributes {
  TEAM?: true
  PREMIUM?: true
  BETA?: true
  BLACKLISTED?: true
  LANG?: 'FR' | 'EN'
}

// ─── Guilds ───────────────────────────────────────────────────────────────────

export interface GuildListItem {
  guild_id: string
  name: string
  icon: string | null
  attributes: GuildAttributes
  data: { modules?: Record<string, ModuleConfig> }
  in_database: boolean
}

export interface GuildDetail {
  guild_id: string
  name: string
  icon: string | null
  banner: string | null
  splash: string | null
  description: string | null
  owner_id: string
  premium_tier: 0 | 1 | 2 | 3
  premium_subscription_count: number
  preferred_locale: string
  verification_level: number
  vanity_url_code: string | null
  features: string[]
  member_count: number
  presence_count: number
  system_channel_id: string | null
  attributes: GuildAttributes
  data: { modules?: Record<string, ModuleConfig> }
  in_database: boolean
}

export interface Channel {
  id: string
  name: string
  type: number
  position: number
  parent_id: string | null
  permission_overwrites: unknown[]
  topic: string | null
}

export const CHANNEL_TYPES = {
  TEXT: 0,
  VOICE: 2,
  CATEGORY: 4,
  ANNOUNCEMENT: 5,
  ANNOUNCEMENT_THREAD: 10,
  PUBLIC_THREAD: 11,
  PRIVATE_THREAD: 12,
  STAGE: 13,
  FORUM: 15,
} as const

/** Fils Discord — acceptés comme destination de logs tant qu'ils sont actifs. */
export const THREAD_CHANNEL_TYPES: number[] = [
  CHANNEL_TYPES.ANNOUNCEMENT_THREAD,
  CHANNEL_TYPES.PUBLIC_THREAD,
  CHANNEL_TYPES.PRIVATE_THREAD,
]

export interface Role {
  id: string
  name: string
  color: number
  position: number
  permissions: string
  mentionable: boolean
  managed: boolean
  hoist: boolean
  /**
   * Objets rôle Discord bruts : `tags` n'est présent que sur les rôles liés à
   * une intégration (`bot_id`), un booster (`premium_subscriber`)…
   */
  tags?: {
    bot_id?: string
    integration_id?: string
    premium_subscriber?: null
  }
}

export function roleColorToHex(color: number): string {
  return color === 0 ? '#99aab5' : `#${color.toString(16).padStart(6, '0')}`
}

export interface GuildEmoji {
  /** `false` : emoji que le serveur ne peut plus utiliser (perte de boost…). */
  available?: boolean
  id: string
  name: string
  animated?: boolean
}

export interface GuildStats {
  guild_id: string
  is_premium: boolean
  total_cases: number
  open_cases: number
}

/** Statut premium d'un serveur (GET /guilds/{id}/premium). is_premium=true même si
 *  l'attribut PREMIUM n'est pas encore positionné mais qu'un abonné actif est lié. */
export interface GuildPremium {
  guild_id: string
  is_premium: boolean
  subscriber_id: string | null
  tier: string | null
  expires_at: string | null
  linked_at: string | null
}

// ─── Modules ──────────────────────────────────────────────────────────────────

export type ModuleId =
  | 'starboard'
  | 'welcome_channel'
  | 'welcome_dm'
  | 'auto_role'
  | 'auto_restore_roles'
  | 'interserver'
  | 'youtube_notifications'
  | 'adaptive_slowmode'
  | 'social_notifications'
  | 'automod_ai'
  | 'bot_customization'
  | 'altguard'
  | 'logs'
  | 'member_applications'
  | 'sanction_appeals'
  | 'surveillance'
  | 'bump_reminder'
  | 'temp_voice'
  | 'levels'
  | 'economy'

export interface StarboardConfig {
  channel_id: string
  reaction_count: number
  emoji: string
}

/**
 * Message de bienvenue (v2). Un message = un salon ; jusqu'à
 * {@link MAX_WELCOME_MESSAGES} par serveur. Plus aucun embed Discord : le bot
 * envoie un Container Components V2 (texte + barre d'accent uniquement).
 */
export interface WelcomeMessage {
  /** `wm_` + 8 hex minuscules, unique dans la guilde. Généré côté client. */
  id: string
  /** Snowflake en chaîne — ne JAMAIS parser en Number. */
  channel_id: string
  /** 1–1500 caractères (trim côté serveur). */
  message: string
  /** Entier décimal 0–0xFFFFFF ; `null` = couleur par défaut (0x5865F2). */
  accent_color: number | null
  enabled: boolean
  /** Toujours servie par le backend ; absente seulement d'une réponse ancienne. */
  image?: WelcomeImage
  /** Informatif seulement (rempli par le backend). */
  created_by: string | null
  /** Informatif seulement, ISO 8601 UTC. */
  created_at: string | null
}

export type WelcomeImageStyle = 'glow' | 'simple' | 'centered' | 'portrait'

/** Image dessinée par Moddy et jointe au message : avatar, pseudo, une ligne de texte. */
export interface WelcomeImage {
  /** `false` garde les autres réglages. */
  enabled: boolean
  style: WelcomeImageStyle
  /** `avatar` : la couleur vient de l'avatar de chaque membre. */
  background_type: 'preset' | 'color' | 'avatar' | 'image'
  background_preset: string
  background_color: number | null
  /** Empreinte sha256 rendue par l'envoi du fond, jamais l'image elle-même. */
  background_image: string | null
  /** ≤ 60 caractères ; vide = le texte de Moddy, dans la langue du serveur. */
  text: string
}

export interface WelcomeChannelConfig {
  version: 2
  messages: WelcomeMessage[]
}

/** Plafond serveur (MAX_WELCOME_MESSAGES) — un dépassement renvoie 422. */
export const MAX_WELCOME_MESSAGES = 5

/** Couleur d'accent appliquée par le bot quand `accent_color` vaut `null`. */
export const WELCOME_DEFAULT_ACCENT = 0x5865f2

/**
 * Message privé de bienvenue (welcome_dm, v2). Jumeau de {@link WelcomeMessage}
 * sans `channel_id` (le message part en DM) ni image. Préfixe d'id `wdm_`, plafond {@link MAX_WELCOME_DMS} — à ne jamais
 * croiser avec ceux de `welcome_channel`.
 */
export interface WelcomeDmMessage {
  /** `wdm_` + 8 hex minuscules, unique dans la guilde. Généré côté client. */
  id: string
  /** 1–1500 caractères (trim côté serveur). */
  message: string
  /** Entier décimal 0–0xFFFFFF ; `null` = couleur par défaut (0x5865F2). */
  accent_color: number | null
  enabled: boolean
  /** Informatif seulement (rempli par le backend), snowflake en chaîne. */
  created_by: string | null
  /** Informatif seulement, ISO 8601 UTC. */
  created_at: string | null
}

export interface WelcomeDmConfig {
  version: 2
  messages: WelcomeDmMessage[]
}

/** Plafond serveur (MAX_WELCOME_DMS) — un dépassement renvoie 422. */
export const MAX_WELCOME_DMS = 1

export interface AutoRoleConfig {
  /** Rôles donnés aux membres (≤ 25). */
  member_roles?: string[]
  /** Rôles donnés aux bots (≤ 25). */
  bot_roles?: string[]
  /** Rôles donnés tant que le membre affiche le tag du serveur (≤ 25, absent = []). */
  tag_roles?: string[]
  /** Ancien format, lu comme `member_roles`. */
  role_ids?: string[]
}

export interface AutoRestoreRolesConfig {
  enabled: boolean
  ignored_role_ids: string[]
}

export interface InterserverConfig {
  channel_id: string
  network_id: string
  webhook_url: string
}

export type Sensitivity = 'low' | 'medium' | 'high'

export interface ChannelSlowmodeConfig {
  min_delay: number
  max_delay: number
  sensitivity: Sensitivity
}

export interface AdaptiveSlowmodeConfig {
  channels: Record<string, ChannelSlowmodeConfig>
}

// ─── Social Notifications ──────────────────────────────────────────────────────

export type SocialPlatform = 'youtube' | 'twitch' | 'bluesky' | 'rss' | 'instagram'

/** Config globale du module (endpoint générique des modules) */
export interface SocialNotificationsConfig {
  /** Ancien interrupteur : remplacé par `state` (peut être absent). */
  enabled?: boolean
  default_message?: string | null
  /** Config minimale `{configured: true, state}` : peut exister sans aucun abonnement. */
  configured?: boolean
  state?: ModuleState
}

/** Ce que permet une plateforme (`GET …/social_notifications/catalog`). */
export interface SocialPlatformCatalog {
  /** Noms sans accolades, dans l'ordre d'affichage. */
  variables: string[]
  content_types: string[]
}

export interface SocialCatalog {
  max_message_length: number
  min_description_length: number
  default_description_length: number
  max_description_length: number
  platforms: Partial<Record<SocialPlatform, SocialPlatformCatalog>>
}

/** Un abonnement (ligne de la table social_subscriptions) */
export interface SocialSubscription {
  id: number
  guild_id?: string
  platform: SocialPlatform
  target_id: string
  identifier: string
  display_name: string | null
  avatar_url: string | null
  channel_id: string
  message: string | null
  mention_role_ids: string[]
  poll_interval?: number
  enabled: boolean
  embed_color: number | null
  show_avatar: boolean
  show_media: boolean
  /** Types annoncés ; vide ou absent = tous. */
  content_types?: string[]
  description_length?: number
  created_by?: string
  created_at: string
  updated_at?: string
}

/** Corps d'un POST /subscriptions (création) */
export interface SocialSubscriptionCreate {
  platform: SocialPlatform
  identifier: string
  channel_id: string
  message: string | null
  mention_role_ids: string[]
  embed_color: number | null
  show_avatar: boolean
  show_media: boolean
  /** Types annoncés ; vide ou absent = tous. */
  content_types?: string[]
  description_length?: number
}

/** Corps d'un PATCH /subscriptions/{platform}/{target_id} (tous optionnels) */
export interface SocialSubscriptionUpdate {
  channel_id?: string
  message?: string | null
  mention_role_ids?: string[]
  enabled?: boolean
  embed_color?: number | null
  show_avatar?: boolean
  show_media?: boolean
  content_types?: string[]
  description_length?: number
}

/** Réponse résolue par le bot lors d'un ajout */
export interface SocialSubscribeResult {
  ok: boolean
  platform: SocialPlatform
  target_id: string
  display_name: string | null
  avatar_url: string | null
  error?: string
  limit?: number
}

// ─── Automod AI ────────────────────────────────────────────────────────────────

export type AutomodMaxAction = 'warn' | 'mute' | 'ban'

/**
 * État générique d'un module (`guilds.data.modules.<id>.state`). `simulation`
 * n'est gérée que par Automod : ailleurs elle se lit comme `active`.
 */
export type ModuleState = 'active' | 'paused' | 'simulation'

/** Action cumulable d'un plan de sanction Automod. */
export type AutomodAction = 'delete' | 'warn' | 'timeout' | 'kick' | 'ban'

/**
 * Un détecteur. `features` porte cinq blocs connus — `content` (texte),
 * `image_nsfw` (images explicites), `image_gore` (images choquantes),
 * `image_scam` (captures d'arnaque) et `profile` (profils des membres) —,
 * tous de cette forme. Un id inconnu du backend est refusé en `422`.
 */
export interface AutomodFeature {
  enabled: boolean
  /** Snowflakes en chaînes — ne jamais passer par Number() (> 2^53). */
  exempt_roles: string[]
  exempt_channels: string[]
  /**
   * `image_scam` seulement : OCR de **toutes** les images plutôt que des
   * seules images jugées risquées (quota de 300 lectures / jour / serveur).
   * Ignoré sur les autres blocs. Champ ops : renvoyé tel que lu.
   */
  scan_all?: boolean
  /** `profile` seulement : ce qui est vérifié sur le profil d'un membre. */
  avatar?: boolean
  banner?: boolean
  pseudo?: boolean
  /** Clés ajoutées plus tard côté backend, renvoyées telles quelles. */
  [key: string]: unknown
}

/**
 * Config du module `automod_ai`. Identique en lecture et en écriture : le PUT
 * remplace l'objet entier, on repart donc toujours de l'objet reçu.
 *
 * L'index signature permet de préserver les champs ajoutés plus tard côté
 * backend et inconnus de ce front.
 */
export interface AutomodAiConfig {
  /** Absent = `active`. Remplace les anciens `enabled` / `dry_run`. */
  state?: ModuleState
  notify_channel_id: string | null
  ignore_moderators: boolean
  /** 1 (permissif) → 5 (strict) */
  severity: number
  max_action: AutomodMaxAction
  /** Les décisions humaines du serveur (appels, annotations en simulation) guident l'IA. Booléen strict, vrai par défaut. */
  use_precedents: boolean
  /** Barème par infraction, indexé par id d'infraction (`perso:<id>` pour les personnalisées). Clé absente = réglage Moddy. */
  sanctions: Record<string, AutomodSanction>
  /** ≤ 10 infractions personnalisées. */
  infractions_perso: AutomodCustomInfraction[]
  features: Record<string, AutomodFeature>
  [key: string]: unknown
}

export type AutomodGravity = 'basse' | 'moyenne' | 'haute' | 'critique'

/** Cran de l'échelle 0..7 par gravité. */
export type AutomodCrans = Record<AutomodGravity, number>

export type AutomodProfileAction = 'hold' | 'rename_warn' | 'alert' | 'bareme'

/** Réglage de sanction d'une infraction. Tout champ absent = réglage Moddy. */
export interface AutomodSanction {
  /** `false` = suppression du message seule. */
  enabled?: boolean
  mode?: 'auto' | 'perso'
  /** Ancien format, converti à la lecture par l'API et jamais réécrit (retiré à l'écriture). */
  crans?: AutomodCrans
  /** Actions cumulables (mode `perso`). Liste vide = `['delete']`. */
  actions?: AutomodAction[]
  /** 60..2419200, seulement avec `timeout` (3600 si absent). */
  timeout_seconds?: number
  recidive?: boolean
  /** Un modérateur valide la sanction avant application. */
  require_approval?: boolean
  /** Produit par la conversion d'anciennes configs ; supprimé dès qu'on réécrit `actions`. */
  by_gravity?: Partial<Record<AutomodGravity, AutomodGravityPlan>>
  action_profil?: AutomodProfileAction
  [key: string]: unknown
}

/** Plan propre à une gravité (conversion d'un ancien barème par crans). */
export interface AutomodGravityPlan {
  actions: AutomodAction[]
  timeout_seconds?: number
}

/**
 * Politique effective d'une infraction (`GET .../policies`), défauts de Moddy
 * compris : ce que le bot appliquera réellement.
 */
export interface AutomodPolicy {
  mode: 'auto' | 'perso'
  enabled: boolean
  recidive: boolean
  require_approval: boolean
  family: AutomodInfractionFamily | (string & {}) | null
  by_gravity: Partial<Record<AutomodGravity, AutomodGravityPlan>>
}

/** Règle de substitution du catalogue : `supersedes` remplace les actions listées. */
export interface AutomodActionRule {
  action: AutomodAction
  supersedes: AutomodAction[]
}

export type AutomodCustomInfractionTemplate =
  | 'pub_serveur'
  | 'spoilers'
  | 'politique_religion'
  | 'demande_dm'
  | 'langue'
  | 'liens'

/** Infraction personnalisée (≤ 10 par serveur). */
export interface AutomodCustomInfraction {
  id: string
  /** 1..40 caractères. */
  nom: string
  /** 1..300 caractères. */
  description: string
  /** ≤ 5 × 200 caractères. */
  exemples: string[]
  /** ≤ 20 × 60 caractères. */
  mots_cles: string[]
  modele: AutomodCustomInfractionTemplate | (string & {}) | null
  [key: string]: unknown
}

export type AutomodWarning =
  | 'missing_notify_channel'
  | 'no_feature_enabled'
  | 'simulation'
  | 'blocked_by_global_sanction'
  | (string & {})

/** État *réel* du module : `running` ≠ `enabled` (voir GET /status). */
export interface AutomodAiStatus {
  guild_id: string
  module_id: string
  running: boolean
  state: ModuleState
  notify_channel_id: string | null
  /** Détecteurs actifs, dans l'ordre `content`, `image_nsfw`, `image_gore`, `image_scam`, `profile`. */
  active_features: string[]
  warnings: AutomodWarning[]
  /** Serveur sous sanction globale « limité » : toute écriture renvoie un `403`. */
  blocked_by_global_sanction?: boolean
}

/** Libellé multilingue : clés `fr`, `en-US`, `es-ES`, `pt-BR`, `de` (toujours complètes, sauf mention). */
export type AutomodLocalized = Record<string, string>

export type AutomodInfractionFamily = 'message' | 'image' | 'profile'

export interface AutomodCatalogInfraction {
  id: string
  family: AutomodInfractionFamily
  name: AutomodLocalized
  description: AutomodLocalized
  /** Ancien format (planchers par cran) : absent depuis la refonte des actions. */
  default_crans?: AutomodCrans
  /** Informatif : pas de clémence d'ancienneté dès la gravité haute. */
  sensitive: boolean
  /** Informatif : ban immédiat, sans plafond de confiance ni clémence. */
  ban_on_sight: boolean
  /** Infractions de profil : actions permises (ids de `profile_actions`). */
  profile_actions?: string[]
  default_action_profil?: string
  [key: string]: unknown
}

export interface AutomodCatalogFamily {
  id: AutomodInfractionFamily | 'custom' | (string & {})
  name: AutomodLocalized
}

export interface AutomodCatalogGravity {
  id: AutomodGravity
  name: AutomodLocalized
  label: AutomodLocalized
  description: AutomodLocalized
}

export interface AutomodCatalogLadderStep {
  cran: number
  action: 'delete' | 'warn' | 'mute' | 'ban'
  duration_hours: number | null
  name: AutomodLocalized
}

export interface AutomodCatalogAction {
  id: AutomodAction | (string & {})
  name: AutomodLocalized
  description: AutomodLocalized | null
}

export interface AutomodCatalogProfileAction {
  id: AutomodProfileAction | (string & {})
  name: AutomodLocalized
  description: AutomodLocalized
}

export interface AutomodCatalogFeature {
  id: string
  name: AutomodLocalized
  /** Seul libellé nullable du catalogue (`profile`). */
  description: AutomodLocalized | null
}

export interface AutomodCatalogTemplate {
  id: string
  nom: AutomodLocalized
  description: AutomodLocalized
  exemples: string[]
  mots_cles: string[]
}

export interface AutomodCatalogPreset {
  id: 'light' | 'balanced' | 'strict' | (string & {})
  name: AutomodLocalized
  description: AutomodLocalized
  /** Détecteurs activés par ce niveau. */
  features: string[]
  severity: number
  sanctions: Record<string, AutomodSanction>
  /** Config complète obtenue en partant d'un serveur vierge. */
  config: AutomodAiConfig
}

/** Catalogue du module : source de vérité (infractions, échelle, limites, modèles). Statique. */
export interface AutomodCatalog {
  infractions: AutomodCatalogInfraction[]
  custom_infraction: {
    id_prefix: string
    family: 'custom'
    name: AutomodLocalized
    description: AutomodLocalized
    default_crans?: AutomodCrans
  }
  families: AutomodCatalogFamily[]
  gravities: AutomodCatalogGravity[]
  /** Ancienne échelle de crans : absente depuis la refonte. */
  cran_ladder?: AutomodCatalogLadderStep[]
  /** Actions disponibles pour un plan de sanction. */
  actions?: AutomodCatalogAction[]
  /** Règles de substitution entre actions (ban remplace kick…). */
  action_rules?: AutomodActionRule[]
  profile_actions: AutomodCatalogProfileAction[]
  features: AutomodCatalogFeature[]
  limits: {
    infractions_perso: number
    nom: number
    description: number
    exemples: number
    exemple: number
    mots_cles: number
    mot_cle: number
    exemptions: number
    timeout_seconds_min?: number
    timeout_seconds_max?: number
    perso_id_pattern: string
    [key: string]: unknown
  }
  templates: AutomodCatalogTemplate[]
  presets: AutomodCatalogPreset[]
  [key: string]: unknown
}

/** Budget IA quotidien (staff uniquement). */
export interface AutomodBudget {
  guild_id: string
  cap: number
  cap_overridden: boolean
  default_cap: number
  used_today: number
  /** Jour de comptage, format YYYYMMDD. */
  day: string
}

// ─── Bot Customization ─────────────────────────────────────────────────────────

/**
 * Style du pseudo (police / effet / couleurs). Toujours des **entiers 24-bit**
 * en lecture ; l'écriture accepte aussi des `"#RRGGBB"`.
 */
export interface BotCustomizationStyle {
  font_id: number | null
  effect_id: number | null
  colors: number[]
}

/**
 * Bloc stocké, `{}` si la guilde n'a jamais rien personnalisé. Les hashes
 * viennent de Discord (aucune image n'est stockée côté Moddy) — l'aperçu passe
 * par `avatar_url` / `banner_url`, à la racine de {@link BotCustomizationState}.
 */
export interface BotCustomizationConfig {
  nickname?: string | null
  bio?: string | null
  avatar_hash?: string | null
  banner_hash?: string | null
  /** URL source de la dernière image envoyée au bot (informative). */
  avatar_source?: string | null
  banner_source?: string | null
  style?: BotCustomizationStyle | null
  updated_at?: string | null
  /** Snowflake en **chaîne** — ne jamais passer dans `Number()`. */
  updated_by?: string | null
}

/**
 * Limites et listes pilotant le formulaire. À lire depuis l'API à chaque
 * chargement : polices, effets et plafonds peuvent bouger côté backend.
 */
export interface BotCustomizationLimits {
  nickname_max_length: number
  /** Ne compte **que** la partie serveur : le bot ajoute `bio_attribution`. */
  bio_max_length: number
  /** Dernière ligne ajoutée par le bot, au format markup Discord. */
  bio_attribution: string
  image_max_bytes: number
  image_content_types: string[]
  font_ids: number[]
  effect_ids: number[]
  /** Effet « dégradé » — le seul qui exige exactement 2 couleurs. */
  gradient_effect_id: number
}

export interface BotCustomizationState {
  guild_id: string
  config: BotCustomizationConfig
  /** URL CDN Discord de l'avatar de guilde, `null` sans hash. */
  avatar_url: string | null
  banner_url: string | null
  is_premium: boolean
  limits: BotCustomizationLimits
  /** Champs réservés au premium (les autres restent toujours modifiables). */
  premium_fields: string[]
}

/**
 * Corps du `PUT`/`PATCH` : **c'est la présence de la clé qui fait foi**.
 * Clé absente = inchangé, clé à `null` = réinitialisé. N'envoyer que le diff.
 */
export interface BotCustomizationUpdate {
  nickname?: string | null
  bio?: string | null
  avatar_url?: string | null
  banner_url?: string | null
  style?: {
    font_id: number | null
    effect_id: number | null
    /** `"#RRGGBB"` — le backend normalise en entiers. */
    colors: string[]
  } | null
}

/** Réponse de `POST .../uploads` — l'URL expire (`expires_in`, secondes). */
export interface BotCustomizationUpload {
  url: string
  content_type: string
  size: number
  expires_in: number
}

/**
 * Profil Discord **global** du bot (`GET /bot/profile`), lu en direct.
 *
 * À ne pas confondre avec le module `bot_customization`, qui personnalise le
 * bot **par guilde**. Celui-ci est ce que Discord affiche partout où aucune
 * personnalisation de guilde ne s'applique — donc la valeur de repli de
 * l'aperçu pour chaque champ laissé vide.
 */
export interface BotProfile {
  /** ID Discord du bot (= `DISCORD_CLIENT_ID`). */
  id: string
  username: string
  avatar_url: string | null
  banner_url: string | null
  /** Couleur d'accent, utilisée par Discord en fond quand il n'y a pas de bannière. */
  accent_color: number | null
  /** `null` si le RPC Discord est injoignable — best-effort, l'appel n'échoue pas. */
  bio: string | null
}

// ─── Langue du serveur ────────────────────────────────────────────────────────

/**
 * Repli si l'API ne sert pas `choices` — **la liste servie fait foi**, c'est
 * elle qu'on itère dans le sélecteur. Ces valeurs ne sont là que pour ne pas
 * rendre un `<select>` vide.
 */
export const GUILD_LANGUAGE_CHOICES = ['auto', 'en-US', 'fr', 'es-ES', 'pt-BR', 'de'] as const

export type GuildLanguage = (typeof GUILD_LANGUAGE_CHOICES)[number]

/**
 * Réglage de langue du serveur — **un seul pour tout le bot**, stocké hors des
 * modules dans `guilds.data.settings.language`. Il décide de ce que Moddy dit
 * *collectivement* (panneaux, logs, bienvenue, tickets…) ; tout ce qui
 * s'adresse à une personne en privé reste dans la langue Discord de celle-ci,
 * et le dashboard reste dans la langue de l'utilisateur connecté — ne jamais
 * choisir la langue de l'UI avec ce réglage.
 *
 * Deux valeurs à ne pas confondre :
 * - `language` — ce qui est **stocké** (le choix de l'admin), peut valoir `auto`
 * - `effective_language` — ce que le bot **parle**, jamais `auto`
 */
export interface GuildLanguageSettings {
  guild_id: string
  /**
   * Déjà normalisée par le backend (`en-GB` → `en-US`, `es-419` → `es-ES`,
   * `pt-PT` → `pt-BR`, le reste → `auto`) : toujours une valeur de `choices`,
   * jamais à nettoyer ici.
   */
  language: string
  /**
   * Langue réellement parlée. **`null` quand Discord est injoignable** — le
   * backend ne devine pas, le dashboard non plus : on masque le badge.
   */
  effective_language: string | null
  /** `guild.preferred_locale` Discord, pour l'explication seulement. */
  preferred_locale: string | null
  /** Feature `COMMUNITY`. `null` si Discord est injoignable. */
  is_community: boolean | null
  /** **Source unique** de la liste du sélecteur. */
  choices: string[]
}

// ─── AltGuard ─────────────────────────────────────────────────────────────────

/**
 * Config du module AltGuard. Tous les snowflakes sont des **chaînes** : un id de
 * 19 chiffres dépasse `Number.MAX_SAFE_INTEGER`, le passer par `Number()` le
 * corromprait.
 */
export interface AltGuardConfig {
  /** Salon de vérification — seul salon visible par le rôle non vérifié. */
  channel_id: string | null
  /** Rôle donné au join, qui bloque l'accès. */
  unverified_role_id: string | null
  /** Rôle donné quand la vérification passe. */
  verified_role_id: string | null
  /** Verdicts et décisions manuelles. Optionnel. */
  log_channel_id: string | null
  /**
   * Bookkeeping du bot (id du panneau posté). **Jamais affiché ni envoyé** —
   * présent uniquement parce que le `GET` le renvoie.
   */
  message_id?: string | null
  /**
   * **Lecture seule** : calculé côté serveur (salon + les deux rôles). L'envoyer
   * est sans effet ; il n'existe pas d'interrupteur d'activation.
   */
  enabled?: boolean
}

/**
 * Accusé du bot renvoyé sous `_apply` par le `PUT` et le `DELETE` : une
 * sauvegarde peut réussir en base et échouer à moitié dans Discord.
 * Ce n'est **pas** de la config — à ne jamais stocker dans le formulaire ni
 * renvoyer dans le body suivant.
 */
export interface AltGuardApply {
  ok: boolean
  action?: 'updated' | 'deleted'
  enabled?: boolean
  panel?: 'posted' | 'failed' | 'deleted'
  panel_message_id?: string
  permissions?: { updated: number; failed: number; skipped: number }
  /** `bot_timeout`, `task_transport_unavailable`, `invalid_config`… */
  error?: string
  /** Le côté Discord a planté ; la config reste stockée et chargée. */
  hook_error?: string
  /** `DELETE` uniquement : `false` = le bot n'a pas retrouvé le panneau. */
  cleaned?: boolean
}

/** Réponse d'une écriture AltGuard : la config persistée + l'accusé du bot. */
export interface AltGuardSaveResult {
  config: AltGuardConfig
  apply: AltGuardApply | null
}

// ─── Logs ─────────────────────────────────────────────────────────────────────
//
// L'ancien module `logging` (endpoints `/guilds/{id}/logging`) n'est plus exposé
// par le dashboard : `logs` est le seul écran de logs.

/**
 * Une catégorie du catalogue reliée à ses salons. Le routage se fait **par
 * catégorie**, jamais par événement.
 */
export interface LogCategoryConfig {
  /** Snowflakes en chaînes. Limite lue dans `LogsCatalog.limits`. */
  channel_ids: string[]
  /**
   * **Exclusions uniquement** : ce qui est *coupé*, tout le reste de la
   * catégorie est actif. Stocker la liste des activés casserait la propriété
   * voulue — un événement ajouté plus tard au registre démarre allumé.
   */
  disabled_events: string[]
}

/**
 * Document de configuration du module. Il est lu et réécrit **en entier** :
 * `PUT` comme `PATCH` remplacent tout, il n'existe pas de patch partiel.
 */
export interface LogsConfig {
  categories: Record<string, LogCategoryConfig>
  ignored_channel_ids: string[]
  ignored_role_ids: string[]
  ignore_bots: boolean
  /** `false` → les `.txt` (transcripts, contenus débordants) sont retirés. */
  attach_transcripts: boolean
  /** Un log par *acte* plutôt qu'un par événement du registre (délai ~3 s). */
  merge_duplicates: boolean
  /**
   * **Lecture seule** : calculé côté serveur (`any(categories[*].channel_ids)`).
   * Ne jamais l'envoyer — il n'y a pas d'interrupteur d'activation.
   */
  enabled?: boolean
}

/** Une catégorie du catalogue : ses événements, dans l'ordre du registre du bot. */
export interface LogsCatalogCategory {
  events: string[]
  /**
   * Déclarés au registre mais qu'aucune source n'émet aujourd'hui. Configurables
   * (ils s'allumeront tout seuls) : à **griser**, jamais à masquer.
   */
  unimplemented: string[]
}

/**
 * Source de vérité du formulaire : catégories, limites et locales viennent
 * d'ici. Rien de tout ça ne doit être codé en dur côté dashboard — ce sont des
 * valeurs de travail susceptibles de bouger.
 */
export interface LogsCatalog {
  categories: Record<string, LogsCatalogCategory>
  category_count: number
  event_count: number
  locales: string[]
  /** Gabarits de clés i18n des libellés, servis par les locales du bot. */
  locale_keys: { event: string; title: string }
  limits: {
    channels_per_category: number
    ignored_channels: number
    ignored_roles: number
  }
  required_channel_permissions: string[]
  recommended_channel_permissions: string[]
}

export interface LogsChannelDiagnostic {
  channel_id: string
  exists: boolean
  is_thread: boolean
  is_forum: boolean
  unsupported_type: boolean
  ok: boolean
  /** Bloquant : rien ne sera logué dans ce salon. */
  missing_permissions: string[]
  /** Avertissement seulement (`manage_webhooks`) — la config reste valide. */
  degraded_permissions: string[]
  /** Catégories qui routent vers ce salon. */
  categories: string[]
}

/**
 * Inspecte la config **en base**, pas le brouillon. Seul endroit qui remonte les
 * problèmes non bloquants (permissions perdues après coup, `manage_webhooks`).
 */
export interface LogsDiagnostics {
  guild_id: string
  enabled: boolean
  /** `false` = Discord injoignable : rien à conclure, surtout pas une alerte. */
  checked: boolean
  channels: LogsChannelDiagnostic[]
}

export type ModuleConfig =
  | StarboardConfig
  | WelcomeChannelConfig
  | WelcomeDmConfig
  | AutoRoleConfig
  | AutoRestoreRolesConfig
  | InterserverConfig
  | AdaptiveSlowmodeConfig
  | SocialNotificationsConfig
  | AutomodAiConfig
  | BotCustomizationConfig
  | AltGuardConfig
  | LogsConfig

// ─── Staff ────────────────────────────────────────────────────────────────────

export type StaffRole =
  | 'Dev'
  | 'Manager'
  | 'Product_Manager'
  | 'Team_Manager'
  | 'Community_Manager'
  | 'Moderator'
  | 'Communication'
  | 'Support'

export interface GlobalStats {
  total_users: number
  premium_users: number
  blacklisted_users: number
  stripe_users: number
  total_guilds: number
  premium_guilds: number
  total_staff: number
  open_cases: number
}

export interface UserFullProfile {
  user_id: string
  attributes: Record<string, boolean | string>
  stripe_customer_id: string | null
  email: string | null
  created_at: string
  staff_roles: string[]
  denied_commands: string[]
  total_cases: number
  open_cases: number
}

export interface ModerationCase {
  case_id: string
  case_type: 'global' | 'interserver'
  sanction_type: string
  entity_type: 'user' | 'guild'
  entity_id: string
  status: 'open' | 'closed'
  reason: string
  evidence: string | null
  duration: number | null
  staff_notes: { staff_id: string; note: string; timestamp: string }[]
  created_by: string
  created_at: string
  updated_by: string | null
  updated_at: string
  closed_by: string | null
  closed_at: string | null
  close_reason: string | null
}

export interface BlacklistEntry {
  case_id: string
  entity_type: 'user' | 'guild'
  entity_id: string
  reason?: string
  sanction_type: 'global_blacklist' | 'guild_blacklist'
  created_at: string
}

/** Un shard Discord tel que le rapporte l'API interne du bot. */
export interface BotShardStatus {
  id: number
  /** Latence de la passerelle, en millisecondes. */
  latency: number
  is_closed: boolean
}

/** Réponse de `GET /staff/bot/status` (relayée telle quelle depuis `/status` du bot). */
/** Une personne de l'équipe Moddy (`/staff/team`). */
export interface StaffTeamMember {
  user_id: string
  username: string | null
  name: string | null
  avatar_url: string
  roles: string[]
  /** Portée (`common` ou un rôle) → permissions. */
  permissions: Record<string, string[]>
  is_developer: boolean
  /** Faux : plus haut placé, soi-même ou l'équipe développeur. */
  can_edit: boolean
}

export interface StaffTeam {
  members: StaffTeamMember[]
  roles: string[]
  badge_only_roles: string[]
  /** Les rôles que l'on peut soi-même donner et retirer. */
  assignable_roles: string[]
  permissions: Record<string, string[]>
}

export interface BotStatus {
  status: string
  guilds: number
  users: number
  shards: BotShardStatus[]
  latency_ms: number
  uptime_seconds: number
  memory_mb: number
}

/** Une ligne de `GET /staff/guilds` : la liste ne porte pas la config des modules. */
export interface StaffGuildRow {
  guild_id: string
  attributes: Record<string, unknown>
  created_at: string | null
  updated_at: string | null
  modules_count: number
}

// ─── Stripe / Abonnement ──────────────────────────────────────────────────────

export interface SubscriptionServer {
  server_id: string
  added_at: string
}

export interface SubscriptionData {
  user_id: string
  tier: 'monthly' | 'yearly' | 'free_trial' | null
  expires_at: string | null
  is_active: boolean
  stripe_customer_id: string | null
  servers: SubscriptionServer[]
  max_servers: number
  /**
   * `true` quand l'abonnement existe et est payé mais rendu **inopérant** par
   * une sanction globale (`is_active` vaut alors `false`). À afficher comme
   * « suspendu par une sanction », jamais comme « aucun abonnement ».
   */
  blocked_by_global_sanction?: boolean
}

export interface SubscriptionServersResponse {
  servers: SubscriptionServer[]
  count: number
  max_servers: number
}

// ─── Tally (Formulaires/Candidatures) ────────────────────────────────────────

export type TallySubmissionStatus = 'pending' | 'done' | 'rejected'

export interface TallyForm {
  form_id: string
  title: string
  created_at: string
  submission_count: number
}

export interface TallySubmissionItem {
  submission_id: string
  form_id: string
  discord_id: string
  status: TallySubmissionStatus
  note: string | null
  created_at: string
}

export interface TallySubmissionsResponse {
  total: number
  limit: number
  offset: number
  items: TallySubmissionItem[]
}

export interface TallyAnswer {
  id: number
  submission_id: string
  form_id: string
  key: string
  type: string
  label: string
  value: string
}

export interface TallySubmissionDetail extends TallySubmissionItem {
  answers: TallyAnswer[]
}

// ─── Tickets ─────────────────────────────────────────────────────────────────
//
// Module `tickets` : des **panneaux** (un message posté par le bot dans un
// salon) portant chacun des **catégories** (un bouton ou une option de menu qui
// ouvre un ticket). La config est un document unique, réécrit **en entier** à
// chaque sauvegarde — `PUT` et `PATCH` ont la même sémantique, il n'y a pas de
// patch partiel.

/** Boutons proposés dans le salon du ticket. */
export const TICKET_BUTTONS = [
  'close',
  'claim',
  'escalate',
  'staff_thread',
  'participants',
  'nudge',
  'close_request',
] as const
export type TicketButton = (typeof TICKET_BUTTONS)[number]

/**
 * Ce que le bot pose quand `buttons` vaut `null`. `close_request` n'en fait
 * volontairement pas partie (il vit dans `/ticket close-request`), mais reste
 * cochable.
 */
export const TICKET_DEFAULT_BUTTONS: readonly TicketButton[] = [
  'close',
  'claim',
  'escalate',
  'staff_thread',
  'participants',
  'nudge',
]

/**
 * Permissions par rôle **et par catégorie**. `admin` implique toutes les autres.
 * L'ordre est celui de l'API et il est stable — `stats` (lire les notes de prise
 * en charge) a été ajoutée en avant-dernier, jamais au milieu.
 */
export const TICKET_PERMISSIONS = [
  'view',
  'close',
  'claim',
  'unclaim_others',
  'staff_thread',
  'rename',
  'move',
  'participants',
  'stats',
  'admin',
] as const
export type TicketPermission = (typeof TICKET_PERMISSIONS)[number]


export const TICKET_BUTTON_STYLES = ['primary', 'secondary', 'success', 'danger'] as const
export type TicketButtonStyle = (typeof TICKET_BUTTON_STYLES)[number]

export const TICKET_PANEL_STYLES = ['buttons', 'select'] as const
export type TicketPanelStyle = (typeof TICKET_PANEL_STYLES)[number]

/** Longueurs maximales validées par l'API (rejouées côté formulaire). */
export const TICKET_TEXT_LIMITS = {
  name: 60,
  emoji: 64,
  categoryDescription: 100,
  title: 100,
  description: 2000,
  placeholder: 150,
  message: 2000,
  nameFormat: 90,
} as const

export const TICKET_DEFAULT_NAME_FORMAT = 'ticket-{number}'
export const TICKET_OPEN_PER_USER = { min: 1, max: 10 } as const
export const TICKET_DEFAULT_MAX_OPEN_PER_USER = 1

/**
 * Relance automatique : Moddy attend une vraie réponse du membre avant de
 * mentionner l'équipe. Délai en minutes ; `choices` est ce qu'on propose, toute
 * valeur entre `min` et `max` reste valable.
 */
export const TICKET_FOLLOW_UP_DELAY = {
  min: 5,
  max: 10080,
  default: 1440,
  choices: [5, 10, 15, 30, 60, 120, 360, 720, 1440, 2880, 4320, 10080],
} as const
export const TICKET_FOLLOW_UP_ATTEMPTS = { min: 2, max: 10, default: 3 } as const

/**
 * Plafonds Discord utilisés **en dernier recours** : la vraie source est
 * `discord_max_categories_per_panel` de `GET /modules/tickets/limits`, qui
 * bouge avec les plateformes. Ne jamais s'en servir quand `/limits` a répondu.
 */
export const TICKET_DISCORD_CATEGORY_CAPS: Record<TicketPanelStyle, number> = {
  buttons: 15,
  select: 25,
}

/** Placeholders substitués par le bot dans `open_message` / `close_message`. */
export const TICKET_PLACEHOLDERS = [
  '{user}',
  '{number}',
  '{category}',
  '{server}',
  '{username}',
  '{display_name}',
  '{ticket}',
] as const

export interface TicketCategory {
  /** `c_` + 6 hex — généré côté dashboard, **stable** dans le temps. */
  id: string
  name: string
  emoji: string | null
  /** Description de l'option, visible uniquement en style `select`. */
  description: string | null
  button_style: TicketButtonStyle
  /** Catégorie Discord (type 4) où créer le salon du ticket. */
  discord_category_id: string | null
  /** Vide = tout le monde peut ouvrir un ticket (ce n'est pas « personne »). */
  allowed_role_ids: string[]
  /** Gagne toujours, y compris sur un administrateur du serveur. */
  denied_role_ids: string[]
  ping_role_ids: string[]
  /** Clé = id de rôle **en chaîne**. Un rôle sans permission est retiré. */
  permissions: Record<string, TicketPermission[]>
  ping_staff_roles: boolean
  claim_enabled: boolean
  claim_lock: boolean
  /** `null` ≠ `[]` : `null` = défauts du bot, `[]` = aucun bouton. */
  buttons: TicketButton[] | null
  /** Le message d'ouverture **entier** (titre et pied compris) — ou `null`. */
  open_message: string | null
  close_message: string | null
  name_format: string
  max_open_per_user: number
  /** À l'ouverture, seul le membre est mentionné ; l'équipe l'est à sa réponse. */
  follow_up_enabled: boolean
  /** Le minuteur part à la prise en charge, pas à l'ouverture. Demande `claim_enabled`. */
  follow_up_on_claim: boolean
  /** Minutes sans vraie réponse avant chaque relance. */
  follow_up_delay: number
  /** Silences ou simples « Bonjour » avant la fermeture. */
  follow_up_attempts: number
  enabled: boolean
}

export interface TicketPanel {
  /** `p_` + 6 hex — généré côté dashboard, **stable** dans le temps. */
  id: string
  /** Nom interne du panneau (sert de titre par défaut). */
  name: string
  /** `null` = brouillon valide : un panneau sans salon s'enregistre. */
  channel_id: string | null
  /** Propriété du bot : lu et renvoyé tel quel, jamais inventé. */
  message_id: string | null
  title: string | null
  description: string | null
  accent_color: number | null
  style: TicketPanelStyle
  /** Style `select` uniquement. */
  placeholder: string | null
  enabled: boolean
  categories: TicketCategory[]
}

/** Tickets par MP : un panneau, dont l'équipe peut répondre depuis un autre serveur. */
export interface TicketModmail extends TicketPanel {
  /**
   * Serveur de l'équipe, `null` = celui-ci. Sur un autre, `discord_category_id`,
   * `permissions` et `ping_role_ids` des catégories sont des ids **de ce serveur-là**.
   */
  staff_guild_id: string | null
}

/** Le serveur de l'équipe **enregistré**, vu par la personne connectée. */
export interface TicketsStaffServer {
  staff_guild_id: string | null
  /** Au-dessus de zéro, le serveur ne peut pas changer. */
  open_conversations: number
  name: string | null
  icon: string | null
  /** `null` = Discord n'a pas répondu. */
  bot_present: boolean | null
  /** La personne gère aussi ce serveur. */
  editable: boolean
  /** Seulement ce que la configuration cite. */
  roles: Pick<Role, 'id' | 'name' | 'color'>[]
  categories: Pick<Channel, 'id' | 'name'>[]
}

/**
 * Réglages du module — ils vivent dans **la config du module**, pas derrière un
 * endpoint dédié : ils partent dans le même `PUT` que les panneaux, sous la clé
 * `settings`. Les omettre les remet aux défauts ci-dessous.
 *
 * Le bot accepte encore ces cinq clés à plat à la racine ; le backend les remonte
 * dans `settings` à la lecture (où `settings` gagne sur la clé plate) et n'écrit
 * plus que la forme groupée. Côté dashboard : écrire sous `settings`, point.
 */
export interface TicketsSettings {
  /** Salon du journal des tickets (fiche de fermeture + lien d'archive). */
  log_channel_id: string | null
  /** Archiver la conversation à la fermeture. */
  transcripts_enabled: boolean
  /** `0..3650`, `0` = illimité. **Purge faite par le bot** : l'abaisser efface. */
  transcript_retention_days: number
  /** Détection IA d'une conversation terminée — consomme du quota IA. */
  closure_detection_enabled: boolean
  /** Proposer un avis à la fermeture. */
  rating_enabled: boolean
  /**
   * Conserver la ligne interne du ticket à la fermeture (le salon Discord
   * n'est jamais supprimé, dans un cas comme dans l'autre) — elle ne
   * disparaît alors que lorsque le salon est supprimé après coup. `false`
   * (défaut) : la ligne disparaît immédiatement à la fermeture. N'affecte
   * ni les archives (`ticket_transcripts`/`ticket_ratings`) ni le salon.
   */
  keep_channel_on_close: boolean
}

export const TICKET_SETTINGS_DEFAULTS: TicketsSettings = {
  log_channel_id: null,
  transcripts_enabled: true,
  transcript_retention_days: 0,
  closure_detection_enabled: false,
  rating_enabled: true,
  keep_channel_on_close: false,
}

/** Bornes de `transcript_retention_days` — hors de cet intervalle, c'est un 422. */
export const TICKET_RETENTION_RANGE = { min: 0, max: 3650 } as const

/** Durées proposées dans l'UI. `0` = illimité, et reste le défaut. */
export const TICKET_RETENTION_PRESETS = [0, 7, 30, 90, 180, 365, 730] as const

/**
 * Les tickets par MP : un panneau unique, à id réservé côté bot. Même forme qu'un
 * panneau, mais éteint par défaut, `channel_id` facultatif (salon du message de
 * contact) et `name` / `style` / `placeholder` figés.
 */
export const MODMAIL_PANEL_ID = 'modmail'

/** Par où un ticket a été ouvert : un panneau, ou un message privé à Moddy. */
export type TicketSource = 'panel' | 'modmail'

export interface TicketsConfig {
  panels: TicketPanel[]
  /** À renvoyer à chaque écriture, comme le reste du document. */
  modmail: TicketModmail
  settings: TicketsSettings
  /** Calculé côté serveur : lecture seule, jamais envoyé. */
  enabled?: boolean
}

/**
 * Accusé du **bot** joint à la réponse d'une écriture. Un `200` ne veut pas
 * dire que Discord a suivi : `panels_failed > 0` = la config est enregistrée
 * mais le panneau reste invisible dans le salon.
 */
export interface TicketsApply {
  type?: string
  ok?: boolean
  action?: string
  enabled?: boolean
  panels?: number
  panels_posted?: number
  panels_failed?: number
  panels_deleted?: number
  error?: string
  hook_error?: string | boolean | null
}

export interface TicketsSaveResult {
  config: TicketsConfig
  apply: TicketsApply | null
}

export interface TicketsLimits {
  guild_id: string
  /** Tient compte des sanctions globales : un serveur sanctionné n'est plus premium. */
  premium: boolean
  enabled: boolean
  max_panels: number
  max_categories_per_panel: number
  discord_max_categories_per_panel: Record<TicketPanelStyle, number>
  /** Consommation actuelle. */
  panels: number
  /** Nombre de catégories par panneau, indexé par id de panneau. */
  categories: Record<string, number>
}

export type TicketStatus = 'open' | 'closed'

/** Catégorie résolue jointe à un ticket. `null` = catégorie supprimée (orphelin). */
export interface TicketCategoryRef {
  name: string
  panel_id: string
  panel_name: string
}

export interface Ticket {
  id: number
  guild_id: string
  channel_id: string
  /** Serveur du salon quand ce n'est pas `guild_id` (MP suivis depuis un autre serveur). */
  channel_guild_id: string | null
  panel_id: string | null
  category_id: string | null
  /** Le numéro que citent les humains — à afficher plutôt que le snowflake. */
  number: number
  owner_id: string
  source: TicketSource
  status: TicketStatus
  escalated: boolean
  claimed_by: string | null
  claimed_at: string | null
  /** Claim mis de côté pendant une escalade — jamais avec `claimed_by`. */
  pre_escalation_claim: string | null
  escalation_mute: boolean
  staff_thread_id: string | null
  participants: string[]
  participant_roles: string[]
  /** Suivent la conversation en MP, sans voir le salon. */
  dm_participants: string[]
  /** Non nul : la relance automatique attend la réponse du membre. */
  follow_up_since: string | null
  close_requested_by: string | null
  close_request_reason: string | null
  opened_at: string
  closed_at: string | null
  closed_by: string | null
  close_reason: string | null
  category: TicketCategoryRef | null
}

export interface TicketListResponse {
  tickets: Ticket[]
  total: number
  limit: number
  offset: number
}

export interface TicketListFilters {
  status?: TicketStatus
  panel_id?: string
  category_id?: string
  owner_id?: string
  limit?: number
  offset?: number
}

export interface TicketStatsCategory {
  panel_id: string
  category_id: string
  total: number
  category: TicketCategoryRef | null
}

export interface TicketStats {
  guild_id: string
  total: number
  open: number
  closed: number
  escalated: number
  close_requested: number
  /** Tickets **ouverts** actuellement pris en charge. */
  claimed: number
  /** `null` tant qu'aucun ticket n'a été fermé. */
  avg_resolution_seconds: number | null
  window_days: number
  by_category: TicketStatsCategory[]
}

export interface TicketOrphansResponse {
  guild_id: string
  tickets: Ticket[]
  count: number
}

/**
 * Comment le serveur appelle Moddy en texte (`guilds.data.settings.text_commands`,
 * aussi réglable depuis `/config`). `mention` : @Moddy seulement ; `custom` : le
 * préfixe et la mention ; `disabled` : aucune commande texte.
 */
export type TextCommandsMode = 'mention' | 'custom' | 'disabled'

export interface TextCommandsSettings {
  guild_id: string
  mode: TextCommandsMode
  prefix: string | null
  max_prefix_length: number
}
