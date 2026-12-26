import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { SplitRow } from "@/components/kit"
import { CopyIcon, LockIcon, UnlockIcon, ExternalIcon } from "@/components/kit/icons"
import { copyText, relativeTime } from "@/lib/cases"
import type { CaseListItem, CaseStatus } from "@/types/cases"
import { describeAction, describeStatus, rowActions, splitReason } from "./case-appearance"
import { useEntity } from "./use-entity"

interface CaseRowProps {
  item: CaseListItem
  showSubject: boolean
  showType: boolean
  selected: boolean
  checked?: boolean
  onOpen: () => void
  /** Absent en lecture seule. */
  onStatus?: (status: CaseStatus) => void
}

export function CaseRow({ item, showSubject, showType, selected, checked, onOpen, onStatus }: CaseRowProps) {
  const { t, i18n } = useTranslation()
  const subject = useEntity(item.subject_type, item.subject_id)
  // Dans « Mes sanctions », la personne est toujours la même : le lieu renseigne mieux.
  const place = useEntity(item.scope_type === "discord_guild" ? "discord_guild" : "moddy_staff", item.scope_type === "discord_guild" ? item.scope_id : null)
  const who = showSubject ? subject : place

  const actions = rowActions(item).map((a) => describeAction(a, item.type, t))
  const open = item.status === "open"
  const icon = actions[0]
    ? { ...actions[0], tone: item.has_active ? actions[0].tone : ("neutral" as const) }
    : describeStatus(item.status, t)

  const copy = async (value: string) => {
    if (await copyText(value)) toast.success(t("cases.copied"))
  }

  return (
    <SplitRow
      person={who}
      title={splitReason(item.reason).line}
      // L'appel d'abord : la fin de la ligne est coupée dans une liste étroite.
      description={[item.appeal_status && t(`cases.appealTag.${item.appeal_status}`), who.name, ...actions.map((a) => a.label), showType && showSubject && t(`cases.type.${item.type}`)]
        .filter(Boolean)
        .join(" · ")}
      icon={icon}
      meta={relativeTime(item.created_at, i18n.language)}
      muted={!open}
      selected={selected}
      checked={checked}
      onOpen={onOpen}
      menu={[
        { label: t("cases.row.open"), icon: ExternalIcon, onSelect: onOpen },
        { label: t("cases.copyReference"), icon: CopyIcon, onSelect: () => void copy(item.reference) },
        { label: t("cases.copySubjectId"), icon: CopyIcon, onSelect: () => void copy(item.subject_id) },
        ...(onStatus
          ? [
              {
                label: t(open ? "cases.detail.close" : "cases.detail.reopen"),
                icon: open ? LockIcon : UnlockIcon,
                onSelect: () => onStatus(open ? "closed" : "open"),
              },
            ]
          : []),
      ]}
    />
  )
}
