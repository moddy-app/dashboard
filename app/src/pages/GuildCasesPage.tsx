import { useTranslation } from "react-i18next"

import { CasesBrowser } from "@/components/cases/cases-browser"
import { ListPage } from "@/components/kit"
import { useGuildContext } from "@/contexts/GuildContext"
import { canModerateCases } from "@/lib/cases"

export function GuildCasesPage() {
  const { t } = useTranslation()
  const { user, selectedGuildId, guildError, refreshGuildData } = useGuildContext()
  const title = t("cases.guild.title")

  if (guildError) return <ListPage title={title} error={guildError} onRetry={refreshGuildData} />
  if (!selectedGuildId) return null

  const canModerate = canModerateCases(user)
  return (
    <CasesBrowser
      key={selectedGuildId}
      title={title}
      baseFilters={{ scope_type: "discord_guild", scope_id: selectedGuildId }}
      canModerate={canModerate}
      canCreate={canModerate}
      emptyTitle={t("cases.guild.emptyTitle")}
      emptyDescription={t("cases.guild.emptyDescription")}
      createDefaults={{
        case_type: "network",
        subject_type: "discord_user",
        scope_type: "discord_guild",
        scope_id: selectedGuildId,
      }}
    />
  )
}
