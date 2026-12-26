import type { AppealStatus, CaseFilters, CaseStatus, SanctionAction } from "@/types/cases"

export const DATE_PRESETS = ["today", "yesterday", "thisWeek", "last7", "last30", "thisMonth"] as const
export type DatePreset = (typeof DATE_PRESETS)[number]

export interface CaseFilterValues {
  subject?: string
  issuer?: string
  status?: CaseStatus
  action?: SanctionAction
  /** État du dernier appel. */
  appeal?: AppealStatus
  /** Période choisie. `custom` lit `from` et `to`. */
  date?: DatePreset | "custom"
  /** Jours au format `aaaa-mm-jj`, bornes comprises. */
  from?: string
  to?: string
}

const DAY = 86_400_000

function presetRange(preset: DatePreset): { since: string; until?: string } {
  const midnight = new Date()
  midnight.setHours(0, 0, 0, 0)
  const from = (days: number) => {
    const d = new Date(midnight)
    d.setDate(d.getDate() - days)
    return d.toISOString()
  }
  switch (preset) {
    case "today":
      return { since: from(0) }
    case "yesterday":
      return { since: from(1), until: new Date(midnight.getTime() - 1).toISOString() }
    case "thisWeek":
      // La semaine commence le lundi.
      return { since: from((midnight.getDay() + 6) % 7) }
    case "last7":
      return { since: new Date(Date.now() - 7 * DAY).toISOString() }
    case "last30":
      return { since: new Date(Date.now() - 30 * DAY).toISOString() }
    case "thisMonth":
      return { since: from(midnight.getDate() - 1) }
  }
}

/** À calculer quand le filtre change, pas à chaque rendu : les bornes contiennent l'heure. */
export function filterValuesToApi(v: CaseFilterValues): CaseFilters {
  const range =
    v.date === "custom"
      ? {
          since: v.from ? new Date(`${v.from}T00:00:00`).toISOString() : undefined,
          until: v.to ? new Date(`${v.to}T23:59:59`).toISOString() : undefined,
        }
      : v.date
        ? presetRange(v.date)
        : {}
  return {
    ...(v.subject ? { subject_type: "discord_user" as const, subject_id: v.subject } : {}),
    ...(v.issuer ? { issuer_id: v.issuer } : {}),
    ...(v.status ? { status: v.status } : {}),
    ...(v.action ? { action: v.action } : {}),
    ...(v.appeal ? { appeal: v.appeal } : {}),
    ...(range.since ? { since: range.since } : {}),
    ...(range.until ? { until: range.until } : {}),
  }
}
