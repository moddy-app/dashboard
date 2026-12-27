import type { TFunction } from "i18next"

import { splitDays } from "@/lib/recruitment"
import type { Requirement } from "@/types/recruitment"

const E = "modules.recruitment.requirements"

/** La condition en une phrase, comme le candidat la lira. */
export function describeRequirement(r: Requirement, t: TFunction, roleName: (id: string) => string, currency?: string): string {
  if (r.type === "custom") return r.text || t(`${E}.types.custom`)
  const duration = (days: number) => {
    const { value, unit } = splitDays(days)
    return t(`${E}.duration.${unit}`, { count: value })
  }
  const roles = (r.role_ids ?? []).map(roleName).join(", ") || "…"
  if (r.type === "no_sanction" && !r.days) return t(`${E}.summary.no_sanction_ever`)
  return t(`${E}.summary.${r.type}`, {
    min: r.min,
    count: r.min,
    duration: duration(r.days ?? r.min ?? 0),
    roles,
    currency: currency ?? t(`${E}.money`),
  })
}
