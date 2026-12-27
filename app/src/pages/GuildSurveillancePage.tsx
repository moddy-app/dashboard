import { useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { useEntity } from "@/components/cases/use-entity"
import { Action, EmptyState, FilterSelect, ListGroup, ListPage, ListRow, LoadMore, Status } from "@/components/kit"
import { SettingsIcon, SurveillanceIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { logger } from "@/lib/logger"
import { listSurveillances } from "@/services/surveillance"
import type { Surveillance, SurveillanceList, SurveillanceStatus } from "@/types/surveillance"

const PAGE_SIZE = 50
const ALL = "all"
const STATUSES: SurveillanceStatus[] = ["active", "paused", "ended"]
const TONE = { active: "success", paused: "warning", ended: "neutral" } as const

/** Les surveillances d'un serveur. Elles s'ouvrent et se terminent dans Discord. */
export function GuildSurveillancePage() {
  const { t } = useTranslation()
  const { selectedGuildId, guildError, refreshGuildData } = useGuildContext()
  if (guildError) return <ListPage title={t("surveillance.title")} error={guildError} onRetry={refreshGuildData} />
  return selectedGuildId ? <Surveillances key={selectedGuildId} guildId={selectedGuildId} /> : null
}

function Surveillances({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const requested = params.get("status")
  const status = STATUSES.find((s) => s === requested)
  const { items, counts, hasMore, loading, error, reload, loadMore } = useSurveillances(guildId, status)
  const configure = `/servers/${guildId}/modules/surveillance`

  return (
    <ListPage
      title={t("surveillance.title")}
      description={t("surveillance.description")}
      actions={<Action iconOnly label={t("surveillance.configure")} icon={SettingsIcon} to={configure} />}
      filters={
        <FilterSelect
          label={t("surveillance.statusLabel")}
          value={status ?? ALL}
          onChange={(value) => setParams(value === ALL ? {} : { status: value })}
          options={[
            { value: ALL, label: t("surveillance.all") },
            ...STATUSES.map((s) => ({
              value: s,
              label: counts
                ? t("surveillance.withCount", { label: t(`surveillance.status.${s}`), count: counts[s] })
                : t(`surveillance.status.${s}`),
            })),
          ]}
        />
      }
      loading={loading}
      error={error}
      onRetry={reload}
    >
      {items.length === 0 ? (
        <EmptyState
          icon={SurveillanceIcon}
          title={t(status ? "surveillance.noMatchTitle" : "surveillance.emptyTitle")}
          description={t(status ? "surveillance.noMatchDescription" : "surveillance.emptyDescription")}
          action={status ? undefined : <Action label={t("surveillance.configure")} icon={SettingsIcon} to={configure} />}
        />
      ) : (
        <ListGroup>
          {items.map((item) => (
            <SurveillanceRow key={item.id} guildId={guildId} item={item} />
          ))}
          {hasMore && <LoadMore key={items.length} onVisible={loadMore} />}
        </ListGroup>
      )}
    </ListPage>
  )
}

/** Une surveillance : le membre, le motif, qui l'a ouverte et sa fin. S'ouvre dans son post. */
function SurveillanceRow({ guildId, item }: { guildId: string; item: Surveillance }) {
  const { t, i18n } = useTranslation()
  const member = useEntity("discord_user", item.target_id)
  const opener = useEntity("discord_user", item.opened_by)
  const end = new Date(item.ended_at ?? item.ends_at)
  return (
    <ListRow
      person={member}
      title={member.name}
      tag={<Status tone={TONE[item.status]} label={t(`surveillance.status.${item.status}`)} />}
      cells={[item.reason, t("surveillance.openedBy", { name: opener.name })]}
      meta={end.toLocaleDateString(i18n.language, { day: "numeric", month: "short" })}
      href={item.thread_id ? `https://discord.com/channels/${guildId}/${item.thread_id}` : undefined}
    />
  )
}

interface State {
  key: string
  items: Surveillance[]
  total: number
  counts: SurveillanceList["by_status"] | null
  error: string | null
}

/** La liste, page après page ; elle repart du début quand le filtre change. */
function useSurveillances(guildId: string, status: SurveillanceStatus | undefined) {
  const [attempt, setAttempt] = useState(0)
  const key = `${status ?? ALL}:${attempt}`
  const [state, setState] = useState<State>({ key: "", items: [], total: 0, counts: null, error: null })

  const load = useCallback(
    (offset: number, isActive: () => boolean) =>
      listSurveillances(guildId, { status, limit: PAGE_SIZE, offset }).then(
        (page) => {
          if (!isActive()) return
          setState((prev) => ({
            key,
            items: offset === 0 ? page.surveillances : [...prev.items, ...page.surveillances],
            total: page.total,
            counts: page.by_status,
            error: null,
          }))
        },
        (e) => {
          logger.error("surveillance", "Load failed", e)
          if (!isActive()) return
          setState((prev) => ({ ...prev, key, error: e instanceof Error ? e.message : "Failed to load" }))
        }
      ),
    [guildId, status, key]
  )

  useEffect(() => {
    let active = true
    void load(0, () => active)
    return () => {
      active = false
    }
  }, [load])

  const stale = state.key !== key
  // La fin de liste reste visible pendant la requête : une seule page à la fois.
  const busy = useRef(false)
  const loadMore = useCallback(() => {
    if (busy.current) return
    busy.current = true
    void load(state.items.length, () => true).finally(() => {
      busy.current = false
    })
  }, [load, state.items.length])

  return {
    items: stale ? [] : state.items,
    counts: state.counts,
    hasMore: !stale && state.items.length < state.total,
    loading: stale,
    error: stale ? null : state.error,
    reload: () => setAttempt((n) => n + 1),
    loadMore,
  }
}
