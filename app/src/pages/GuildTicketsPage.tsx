import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { Action, EmptyState, ListPage } from "@/components/kit"
import { TicketIcon } from "@/components/kit/icons"
import {
  ClosedTickets,
  OpenTickets,
  TicketRatings,
  TicketTeam,
  type TicketTab,
} from "@/components/tickets/ticket-lists"
import { useGuildContext } from "@/contexts/GuildContext"
import { logger } from "@/lib/logger"
import { getTicketsConfig } from "@/services/tickets"
import type { TicketsConfig } from "@/types/api"

const VIEWS = { open: OpenTickets, closed: ClosedTickets, ratings: TicketRatings, team: TicketTeam }

/** Les vrais tickets d'un serveur. Leur configuration vit dans le module. */
export function GuildTicketsPage() {
  const { selectedGuildId } = useGuildContext()
  return selectedGuildId ? <GuildTickets key={selectedGuildId} guildId={selectedGuildId} /> : null
}

function GuildTickets({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const [config, setConfig] = useState<TicketsConfig | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    getTicketsConfig(guildId).then(
      (c) => !cancelled && setConfig(c),
      (e) => {
        logger.error("tickets", "Config failed", e)
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load")
      }
    )
    return () => {
      cancelled = true
    }
  }, [guildId, attempt])

  if (!config) {
    return (
      <ListPage
        title={t("modules.tickets.name")}
        loading={config === undefined && !error}
        error={error}
        onRetry={() => {
          setError(null)
          setAttempt((n) => n + 1)
        }}
      >
        <EmptyState
          icon={TicketIcon}
          title={t("modules.tickets.list.notConfiguredTitle")}
          description={t("modules.tickets.list.notConfiguredDescription")}
          action={<Action label={t("modules.tickets.configure")} to={`/servers/${guildId}/modules/tickets`} />}
        />
      </ListPage>
    )
  }

  const requested = params.get("tab")
  const tab: TicketTab = requested && requested in VIEWS ? (requested as TicketTab) : "open"
  const View = VIEWS[tab]
  // Les MP se filtrent comme un panneau, dès qu'ils servent ou ont servi.
  const { modmail } = config
  const panels =
    modmail.enabled || modmail.categories.length > 0
      ? [...config.panels, { ...modmail, name: t("modules.tickets.modmail.name") }]
      : config.panels
  return (
    <View
      guildId={guildId}
      panels={panels}
      settings={config.settings}
      staffGuildId={modmail.staff_guild_id}
      tab={tab}
      onTab={(v) => setParams(v === "open" ? {} : { tab: v })}
    />
  )
}
