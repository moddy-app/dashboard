import { useTranslation } from "react-i18next"

import type { ModuleStatus } from "@/lib/modules"
import { cn } from "@/lib/utils"

const DOT_CLASS: Record<ModuleStatus, string> = {
  active: "bg-success",
  paused: "bg-muted-foreground",
  simulation: "bg-warning",
  incomplete: "bg-warning",
  not_configured: "bg-muted-foreground/40",
}

/** Petit point de statut, discret (sidebar). Le libellé est dans `aria-label`. */
export function ModuleStatusDot({
  status,
  className,
}: {
  status: ModuleStatus
  className?: string
}) {
  const { t } = useTranslation()
  const label = t(`modules.status.${status}`)
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn("size-2 shrink-0 rounded-full", DOT_CLASS[status], className)}
    />
  )
}
