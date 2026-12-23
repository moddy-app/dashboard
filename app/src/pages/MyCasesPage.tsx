import { useTranslation } from "react-i18next"

import { CasesBrowser } from "@/components/cases/cases-browser"
import { useGuildContext } from "@/contexts/GuildContext"

/** Dossiers qui visent la personne connectée : lecture seule, on ne se sanctionne pas soi-même. */
export function MyCasesPage() {
  const { t } = useTranslation()
  const { user } = useGuildContext()
  return (
    <CasesBrowser
      title={t("cases.my.title")}
      baseFilters={{ subject_type: "discord_user", subject_id: user.user_id }}
      canModerate={false}
      showSubject={false}
      showType
      emptyTitle={t("cases.my.emptyTitle")}
      emptyDescription={t("cases.my.emptyDescription")}
    />
  )
}
