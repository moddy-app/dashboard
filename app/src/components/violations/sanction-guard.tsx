import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useLocation } from "react-router-dom"

import { Action, CenteredPage, EmptyState } from "@/components/kit"
import { BanIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { violationsPath } from "@/lib/sanctions"

/** Un serveur suspendu n'a plus rien à montrer : une explication prend la place de ses pages. */
export function SanctionGuard({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { guilds } = useGuildContext()
  const id = useLocation().pathname.match(/^\/servers\/(\d+)/)?.[1] ?? null
  const gates = useSanctionGates(id)
  if (!id || !gates.guildSuspended) return children

  const guild = guilds.find((g) => String(g.id) === id)?.name ?? t("violations.subject.guild")
  return (
    <CenteredPage>
      <EmptyState
        icon={BanIcon}
        title={t("violations.banner.guildSuspendedTitle")}
        description={t("violations.banner.guildSuspendedDescription", { guild })}
        action={<Action label={t("violations.banner.seeDetails")} to={violationsPath(gates.guild)} />}
      />
    </CenteredPage>
  )
}
