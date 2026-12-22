import { useTranslation } from "react-i18next"
import { LockIcon } from '@/components/icons'
import { cn } from "@/lib/utils"
import {
  actionAppearance,
  actionLabelKey,
} from "@/lib/cases"
import type {
  SanctionAction,
  CaseType,
  CaseStatus,
} from "@/types/cases"

// ─── Statut de case ───────────────────────────────────────────────────────────

export function CaseStatusPill({
  status,
  locked = false,
  className,
}: {
  status: CaseStatus
  locked?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  const open = status === "open"
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium",
        open
          ? "border-success/30 bg-success/10 text-success"
          : "border-border bg-muted text-muted-foreground",
        className
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          open ? "bg-success" : "bg-muted-foreground/50"
        )}
      />
      {t(`cases.status.${status}`)}
      {locked && <LockIcon className="size-3 opacity-70" />}
    </span>
  )
}

// ─── Type de case ─────────────────────────────────────────────────────────────

// ─── Action de sanction (chip avec icône) ─────────────────────────────────────

export function ActionChip({
  action,
  size = "sm",
  muted = false,
  className,
  /**
   * Portée du dossier. Sur un dossier `global`/`network`, l'action prend le
   * vocabulaire des sanctions globales (« suspension » plutôt que « bannir ») —
   * c'est la même sanction que celle affichée sur `/violations`.
   */
  caseType,
}: {
  action: SanctionAction
  size?: "sm" | "xs"
  muted?: boolean
  className?: string
  caseType?: CaseType | null
}) {
  const { t } = useTranslation()
  // Ton + icône suivent la portée : sur un dossier global, une mesure prend
  // l'apparence de son niveau (cf. `actionAppearance`).
  const { tone, icon: Icon } = actionAppearance(action, caseType)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-medium",
        size === "xs" ? "px-1 py-0.5 text-[10px]" : "px-1.5 py-0.5 text-[11px]",
        muted
          ? "border-border bg-muted text-muted-foreground"
          : cn(tone.border, tone.softBg, tone.text),
        className
      )}
    >
      <Icon className={size === "xs" ? "size-2.5" : "size-3"} />
      {t(actionLabelKey(action, caseType))}
    </span>
  )
}

// ─── Statut de sanction ───────────────────────────────────────────────────────

