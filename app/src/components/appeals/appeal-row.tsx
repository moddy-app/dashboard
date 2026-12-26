import { useTranslation } from "react-i18next"

import { SplitRow } from "@/components/kit"
import { useEntity } from "@/components/cases/use-entity"
import { relativeTime } from "@/lib/cases"
import type { SanctionAppeal } from "@/types/sanction-appeals"
import { describeAppeal } from "./appeal-appearance"

interface AppealRowProps {
  appeal: SanctionAppeal
  selected: boolean
  onOpen: () => void
}

export function AppealRow({ appeal, selected, onOpen }: AppealRowProps) {
  const { t, i18n } = useTranslation()
  const member = useEntity("discord_user", appeal.user_id)
  // Le nom enregistré avec l'appel, tant que Discord n'a pas répondu (ou plus).
  const name = member.name === "…" || member.name === appeal.user_id ? (appeal.member_name ?? member.name) : member.name
  const firstAnswer = appeal.sections.flatMap((s) => s.answers).find(Boolean)
  return (
    <SplitRow
      person={{ ...member, name }}
      title={name}
      description={firstAnswer ?? appeal.sanction.reason ?? ""}
      icon={describeAppeal(appeal.status, t)}
      meta={relativeTime(appeal.submitted_at ?? appeal.created_at, i18n.language)}
      selected={selected}
      muted={appeal.status !== "pending"}
      onOpen={onOpen}
    />
  )
}
