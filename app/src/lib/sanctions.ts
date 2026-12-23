import type { Tone } from '@/components/kit'
import { ApiError } from '@/lib/auth'
import type {
  SanctionErrorPayload,
  SanctionLevel,
  SubjectSanctionStatus,
  ViolationGroup,
} from '@/types/violations'

/**
 * Serveur de support Moddy — c'est là, et nulle part ailleurs, qu'un appel se
 * dépose : il n'existe aucun endpoint d'appel côté API.
 */
export const APPEAL_URL = 'https://moddy.app/support'

/** Conditions d'utilisation — ce qu'une sanction globale sanctionne. */
export const TERMS_URL = 'https://moddy.app/terms'

/** Route interne de la page des infractions. */
export const VIOLATIONS_PATH = '/violations'

// ─── Sévérité ─────────────────────────────────────────────────────────────────

const RANK: Record<SanctionLevel, number> = {
  none: 0,
  warn: 1,
  limited: 2,
  suspended: 3,
}

export function levelRank(level: SanctionLevel | null | undefined): number {
  return RANK[level ?? 'none'] ?? 0
}

/**
 * Niveau effectif d'une action dans un serveur : **le plus sévère** entre le
 * compte connecté et le serveur. Un compte sain dans un serveur limité est
 * traité comme limité, et inversement.
 */
export function effectiveStatus(
  user: SubjectSanctionStatus | null,
  guild: SubjectSanctionStatus | null
): SubjectSanctionStatus | null {
  if (!user) return guild
  if (!guild) return user
  return levelRank(user.level) >= levelRank(guild.level) ? user : guild
}

/** Statut neutre — sert de valeur par défaut tant que rien n'est chargé. */
export function noSanction(
  subject_type: SubjectSanctionStatus['subject_type'],
  subject_id: string
): SubjectSanctionStatus {
  return {
    subject_type,
    subject_id,
    level: 'none',
    action: null,
    suspended: false,
    restricted: false,
    sanctions: [],
  }
}

// ─── Apparence ────────────────────────────────────────────────────────────────

/** Couleur d'un niveau. L'avertissement et la limitation se distinguent par leur nom. */
export const LEVEL_TONE: Record<SanctionLevel, Tone> = {
  none: 'success',
  warn: 'warning',
  limited: 'warning',
  suspended: 'danger',
}

// ─── 403 de sanction ──────────────────────────────────────────────────────────

/**
 * Un 403 de sanction se reconnaît à son champ `error` **objet** (les autres 403
 * gardent `{"error": "message"}`). Retourne le payload, ou `null` si l'erreur
 * n'en est pas un — le handler générique reste intact.
 */
export function asSanctionError(error: unknown): SanctionErrorPayload | null {
  if (!(error instanceof ApiError)) return null
  const detail = error.detail
  if (typeof detail !== 'object' || detail === null || Array.isArray(detail)) return null
  const payload = detail as Partial<SanctionErrorPayload>
  if (typeof payload.code !== 'string' || !payload.code) return null
  return {
    code: payload.code,
    level: payload.level ?? 'limited',
    subject_type: payload.subject_type ?? 'discord_user',
    subject_id: payload.subject_id != null ? String(payload.subject_id) : '',
    references: Array.isArray(payload.references) ? payload.references.map(String) : [],
    expires_at: payload.expires_at ?? null,
    message: payload.message ?? error.message,
    violations_url: payload.violations_url ?? APPEAL_URL,
  }
}

/**
 * Erreur levée **côté client** quand l'UI sait déjà qu'une action est refusée
 * (bouton contourné, formulaire soumis au clavier…). Elle emprunte la forme
 * d'un 403 de sanction pour traverser `handleSaveError` sans cas particulier.
 */
export function sanctionBlockedError(
  code: SanctionErrorPayload['code'],
  status: SubjectSanctionStatus
): ApiError {
  const payload: SanctionErrorPayload = {
    code,
    level: status.level,
    subject_type: status.subject_type,
    subject_id: status.subject_id,
    references: status.sanctions.map((s) => s.reference),
    expires_at: status.sanctions[0]?.expires_at ?? null,
    message: '',
    violations_url: VIOLATIONS_PATH,
  }
  return new ApiError(403, code, payload)
}

// ─── Resynchronisation après un 403 ───────────────────────────────────────────

/**
 * Un 403 de sanction signifie que l'UI a une longueur de retard (sanction posée
 * entre-temps). Plutôt que de coupler le handler d'erreur au contexte React, on
 * émet un évènement : `SanctionProvider` l'écoute et recharge le statut.
 */
export const SANCTION_REFRESH_EVENT = 'moddy:sanction-refresh'

export function notifySanctionChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(SANCTION_REFRESH_EVENT))
}

// ─── Formatage ────────────────────────────────────────────────────────────────

/** Date + heure locales lisibles (« 17 août 2026, 14:00 »). */
export function formatDeadline(iso: string | null | undefined, locale = 'en'): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Décompose une durée en jours / heures / minutes pour un compte à rebours.
 * Retourne `null` si l'échéance est passée ou absente.
 */
export function remainingParts(
  iso: string | null | undefined
): { days: number; hours: number; minutes: number; total: number } | null {
  if (!iso) return null
  const ms = new Date(iso).getTime() - Date.now()
  if (Number.isNaN(ms) || ms <= 0) return null
  const totalMinutes = Math.floor(ms / 60000)
  return {
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
    total: ms,
  }
}

// ─── Agrégats de liste ────────────────────────────────────────────────────────

/**
 * Niveau par serveur déduit de la liste `GET /violations` : un seul appel suffit
 * à marquer le sélecteur de serveurs, là où `/violations/status` exigerait une
 * requête par guilde. Seuls les groupes **actifs** comptent.
 */
export function guildLevelsFromGroups(groups: ViolationGroup[]): Map<string, SanctionLevel> {
  const levels = new Map<string, SanctionLevel>()
  for (const group of groups) {
    if (!group.active || group.level === 'none') continue
    for (const subject of group.subjects) {
      if (subject.subject_type !== 'discord_guild') continue
      const id = String(subject.subject_id)
      const current = levels.get(id)
      if (!current || levelRank(group.level) > levelRank(current)) {
        levels.set(id, group.level)
      }
    }
  }
  return levels
}

/** Page où lire la sanction : la bonne infraction s'il n'y en a qu'une, sinon la liste. */
export function violationsPath(status: SubjectSanctionStatus | null | undefined): string {
  const groups = new Set(status?.sanctions.map((s) => s.group_id))
  return groups.size === 1 ? `${VIOLATIONS_PATH}?group=${[...groups][0]}` : VIOLATIONS_PATH
}
