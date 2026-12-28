import type { IconComponent } from '@/components/icons'
import {
  AppealIcon,
  AutomodIcon,
  BumpIcon,
  EconomyIcon,
  FingerprintIcon,
  GaugeIcon,
  LevelsIcon,
  LogsIcon,
  PaletteIcon,
  StaffModuleIcon,
  SocialIcon,
  StarIcon,
  TerminalIcon,
  SurveillanceIcon,
  TicketIcon,
  UserAddIcon,
  UsersIcon,
  WelcomeIcon,
  VolumeUpIcon,
} from '@/components/kit/icons'
import type { ModuleState } from '@/types/api'
import { isWelcomeActive } from '@/lib/welcome'
import { isBotCustomizationActive } from '@/lib/bot-customization'
import { isAltGuardActive } from '@/lib/altguard'
import { isLogsActive } from '@/lib/logs'
import { isTicketsActive } from '@/lib/tickets'
import { isMemberApplicationsActive } from '@/lib/member-applications'
import { isBumpReminderActive } from '@/lib/bump-reminder'
import { isSanctionAppealsActive } from '@/lib/sanction-appeals'
import { isTempVoiceActive } from '@/lib/temp-voice'
import { isRecruitmentActive } from '@/lib/recruitment'
import { isSurveillanceActive } from '@/lib/surveillance'

// Registre des modules du dashboard : source unique pour la sidebar, la vue
// d'ensemble et l'en-tête de chaque page de module.

const MODULE_STATES: readonly ModuleState[] = ['active', 'paused', 'simulation']

/** État d'un module : valeur inconnue ou absente = `active` (comme le backend). */
export function readModuleState(raw: unknown): ModuleState {
  return typeof raw === 'string' && (MODULE_STATES as readonly string[]).includes(raw)
    ? (raw as ModuleState)
    : 'active'
}

export type ModuleGroupId = 'moderation' | 'welcome' | 'engagement' | 'customization'

export type ModuleStatus = 'not_configured' | 'active' | 'paused' | 'simulation' | 'incomplete'

export interface ModuleDefinition {
  id: string
  /** Configs réglées sur cette page : la sienne, et celles d'autres modules du bot. */
  modules: readonly string[]
  group: ModuleGroupId
  path: (guildId: string) => string
  icon: IconComponent
  titleKey: string
  descriptionKey: string
  /** Peut être mis en pause (`state: 'paused'`). */
  supportsPause: boolean
  /** Gère `state: 'simulation'` (Automod uniquement). */
  supportsSimulation: boolean
  /** Le module tourne-t-il réellement avec cette config (hors `state`) ? */
  isActive: (config: unknown, moduleId: string) => boolean
}

type Rec = Record<string, unknown>

function asRec(config: unknown): Rec {
  return config !== null && typeof config === 'object' ? (config as Rec) : {}
}

function nonEmptyArray(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0
}

function def(
  id: string,
  group: ModuleGroupId,
  icon: IconComponent,
  isActive: (config: unknown, moduleId: string) => boolean,
  opts: { supportsPause?: boolean; supportsSimulation?: boolean; with?: string[] } = {}
): ModuleDefinition {
  return {
    id,
    modules: [id, ...(opts.with ?? [])],
    group,
    path: (guildId) => `/servers/${guildId}/modules/${id}`,
    icon,
    titleKey: `modules.${id}.name`,
    descriptionKey: `modules.${id}.description`,
    supportsPause: opts.supportsPause ?? true,
    supportsSimulation: opts.supportsSimulation ?? false,
    isActive,
  }
}

export const MODULES: readonly ModuleDefinition[] = [
  def('automod_ai', 'moderation', AutomodIcon, (c) => {
    const r = asRec(c)
    const features = asRec(r.features)
    return (
      Object.values(features).some((f) => asRec(f).enabled === true) &&
      Boolean(r.notify_channel_id)
    )
  }, { supportsSimulation: true }),
  def('altguard', 'moderation', FingerprintIcon, (c) => isAltGuardActive(asRec(c))),
  def('adaptive_slowmode', 'moderation', GaugeIcon, (c) => {
    const channels = asRec(c).channels
    return channels !== null && typeof channels === 'object' && Object.keys(channels).length > 0
  }),
  def('command_only', 'moderation', TerminalIcon, (c) => nonEmptyArray(asRec(c).channel_ids)),
  def('logs', 'moderation', LogsIcon, (c) => isLogsActive(asRec(c))),
  def('surveillance', 'moderation', SurveillanceIcon, isSurveillanceActive),
  def('sanction_appeals', 'moderation', AppealIcon, isSanctionAppealsActive),

  // Une seule page « Bienvenue » : les salons et le message privé.
  def('welcome_channel', 'welcome', WelcomeIcon, (c, id) => isWelcomeActive(id === 'welcome_dm' ? 'dm' : 'channel', c), {
    with: ['welcome_dm'],
  }),
  // Le bot lit `member_roles` / `bot_roles` / `tag_roles` ; `role_ids` est l'ancien format.
  def('auto_role', 'welcome', UsersIcon, (c) => {
    const r = asRec(c)
    return (
      nonEmptyArray(r.member_roles) ||
      nonEmptyArray(r.bot_roles) ||
      nonEmptyArray(r.tag_roles) ||
      nonEmptyArray(r.role_ids)
    )
  }),
  def('member_applications', 'welcome', UserAddIcon, isMemberApplicationsActive),

  // Configuré = actif : la config minimale `{configured: true}` suffit.
  def('social_notifications', 'engagement', SocialIcon, () => true),
  // Actifs dès que leur config existe : Moddy a des valeurs par défaut pour tout.
  def('levels', 'engagement', LevelsIcon, () => true),
  def('economy', 'engagement', EconomyIcon, () => true),
  def('starboard', 'engagement', StarIcon, (c) => Boolean(asRec(c).channel_id)),
  def('bump_reminder', 'engagement', BumpIcon, isBumpReminderActive),
  def('tickets', 'engagement', TicketIcon, (c) => isTicketsActive(asRec(c))),
  def('temp_voice', 'engagement', VolumeUpIcon, isTempVoiceActive),
  // Une seule page « Équipe » : la hiérarchie et le recrutement, deux modules du bot.
  def('staff', 'engagement', StaffModuleIcon, (c, id) => (id === 'recruitment' ? isRecruitmentActive(c) : nonEmptyArray(asRec(c).ladders)), {
    with: ['recruitment'],
  }),

  def('bot_customization', 'customization', PaletteIcon, (c) => isBotCustomizationActive(c as never), {
    supportsPause: false,
  }),
]

export const MODULE_GROUPS: readonly ModuleGroupId[] = [
  'moderation',
  'welcome',
  'engagement',
  'customization',
]

const BY_ID = new Map(MODULES.flatMap((m) => m.modules.map((id) => [id, m] as const)))

export function getModuleDefinition(id: string): ModuleDefinition | undefined {
  return BY_ID.get(id)
}

/**
 * Statut affiché d'un module. `config` absent ou `{}` = jamais configuré ;
 * `paused` prime ; `simulation` n'existe que pour les modules qui la gèrent ;
 * une config qui ne suffit pas à faire tourner le module est « incomplète ».
 */
export function getModuleStatus(id: string, config: unknown): ModuleStatus {
  const def = BY_ID.get(id)
  if (!config || typeof config !== 'object' || Object.keys(config).length === 0) {
    return 'not_configured'
  }
  const state = readModuleState((config as Rec).state)
  if (state === 'paused' && def?.supportsPause !== false) return 'paused'
  if (!def?.isActive(config, id)) return 'incomplete'
  if (state === 'simulation' && def.supportsSimulation) return 'simulation'
  return 'active'
}

/**
 * Statut d'une page qui peut régler plusieurs configs : active dès que l'une
 * l'est, sinon la première qui a quelque chose à dire. Même règle que `/config`.
 */
export function getPageStatus(def: ModuleDefinition, modules: Record<string, unknown>): ModuleStatus {
  const known = def.modules
    .map((id) => getModuleStatus(id, modules[id]))
    .filter((status) => status !== 'not_configured')
  return known.includes('active') ? 'active' : (known[0] ?? 'not_configured')
}

/** Configs de la page qui existent déjà : les seules qu'une pause ou une remise à zéro touche. */
export function configuredModules(def: ModuleDefinition, modules: Record<string, unknown>): string[] {
  return def.modules.filter((id) => getModuleStatus(id, modules[id]) !== 'not_configured')
}
