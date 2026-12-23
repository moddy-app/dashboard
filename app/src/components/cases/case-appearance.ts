import type { TFunction } from "i18next"

import { AccessIcon, BanIcon, CheckIcon, KickIcon, LimitIcon, MuteIcon, OpenIcon, WarningIcon } from "@/components/kit/icons"
import type { KitIcon, Tone } from "@/components/kit"
import { actionLabelKey } from "@/lib/cases"
import type { CaseListItem, CaseStatus, CaseType, SanctionAction } from "@/types/cases"

const ACTION: Record<SanctionAction, { icon: KitIcon; tone: Tone }> = {
  warn: { icon: WarningIcon, tone: "warning" },
  mute: { icon: MuteIcon, tone: "info" },
  ban: { icon: BanIcon, tone: "danger" },
  kick: { icon: KickIcon, tone: "warning" },
  restrict: { icon: LimitIcon, tone: "warning" },
  revoke_access: { icon: AccessIcon, tone: "neutral" },
}

/** Mesures qui peuvent avoir une fin. */
export const TEMPORARY: SanctionAction[] = ["mute", "ban", "restrict"]

/** Icône, couleur et nom d'une mesure. Un `ban` global se dit « suspension ». */
export function describeAction(action: SanctionAction, type: CaseType | null | undefined, t: TFunction) {
  return { ...(ACTION[action] ?? { icon: WarningIcon, tone: "neutral" as Tone }), label: t(actionLabelKey(action, type)) }
}

export function describeStatus(status: CaseStatus, t: TFunction) {
  const open = status === "open"
  return { icon: open ? OpenIcon : CheckIcon, tone: (open ? "success" : "neutral") as Tone, label: t(`cases.status.${status}`) }
}

/** Mesures d'un dossier, sans répétition. */
export function rowActions(item: CaseListItem): SanctionAction[] {
  return [...new Set(item.actions)].filter((a): a is SanctionAction => a in ACTION)
}

const TITLE_MAX = 100

/** Un motif court fait un bon titre ; un long se lit mieux en texte. */
export function splitReason(reason: string): { short: boolean; line: string } {
  const text = reason.trim()
  return { short: text.length <= TITLE_MAX && !text.includes("\n"), line: text.replace(/\s+/g, " ") }
}
