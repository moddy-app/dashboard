import { useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { AppealDetailView } from "@/components/appeals/appeal-detail"
import { AppealRow } from "@/components/appeals/appeal-row"
import { Action, EmptyState, FilterSelect, ListPage, LoadMore, SplitPage } from "@/components/kit"
import { AppealIcon, SettingsIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { logger } from "@/lib/logger"
import { listSanctionAppeals } from "@/services/sanction-appeals"
import type { AppealStatus, SanctionAppeal, SanctionAppealList } from "@/types/sanction-appeals"

const PAGE_SIZE = 50
const ALL = "all"
const STATUSES: AppealStatus[] = ["pending", "accepted", "refused"]

/** Les appels reçus par un serveur. La décision se prend dans Discord. */
export function GuildAppealsPage() {
  const { t } = useTranslation()
  const { selectedGuildId, guildError, refreshGuildData } = useGuildContext()
  if (guildError) return <ListPage title={t("appeals.title")} error={guildError} onRetry={refreshGuildData} />
  return selectedGuildId ? <GuildAppeals key={selectedGuildId} guildId={selectedGuildId} /> : null
}

function GuildAppeals({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const openId = params.get("appeal")
  const requested = params.get("status")
  const status = STATUSES.find((s) => s === requested)
  const { items, counts, hasMore, loading, error, reload, loadMore } = useAppeals(guildId, status)

  const go = (next: { appeal?: string; status?: string }) =>
    setParams((prev) => {
      const p = new URLSearchParams(prev)
      for (const [key, value] of Object.entries(next)) {
        if (value) p.set(key, value)
        else p.delete(key)
      }
      return p
    })

  const configure = (
    <Action label={t("appeals.configure")} icon={SettingsIcon} to={`/servers/${guildId}/modules/sanction_appeals`} />
  )

  const settings = (
    <Action iconOnly label={t("appeals.configure")} icon={SettingsIcon} to={`/servers/${guildId}/modules/sanction_appeals`} />
  )

  // Aucun appel du tout : pas de colonnes, la barre ne séparerait rien.
  if (!loading && !error && !status && !openId && items.length === 0) {
    return (
      <ListPage title={t("appeals.title")} actions={settings}>
        <EmptyState
          icon={AppealIcon}
          title={t("appeals.emptyTitle")}
          description={t("appeals.emptyDescription")}
          action={configure}
        />
      </ListPage>
    )
  }

  return (
    <SplitPage
      title={t("appeals.title")}
      actions={settings}
      filter={
        <FilterSelect
          label={t("appeals.detail.status")}
          value={status ?? ALL}
          onChange={(value) => go({ status: value === ALL ? undefined : value })}
          options={[
            { value: ALL, label: t("appeals.all") },
            ...STATUSES.map((s) => ({
              value: s,
              label: counts ? t("appeals.withCount", { label: t(`appeals.status.${s}`), count: counts[s] }) : t(`appeals.status.${s}`),
            })),
          ]}
        />
      }
      loading={loading}
      error={error}
      onRetry={reload}
      list={
        items.length === 0 ? (
          <EmptyState
            icon={AppealIcon}
            title={t(status ? "appeals.noMatchTitle" : "appeals.emptyTitle")}
            description={t(status ? "appeals.noMatchDescription" : "appeals.emptyDescription")}
            action={status ? undefined : configure}
          />
        ) : (
          <>
            {items.map((appeal) => (
              <AppealRow key={appeal.id} appeal={appeal} selected={appeal.id === openId} onOpen={() => go({ status, appeal: appeal.id })} />
            ))}
            {hasMore && <LoadMore key={items.length} onVisible={loadMore} />}
          </>
        )
      }
      placeholder={
        items.length > 0 && (
          <EmptyState icon={AppealIcon} title={t("appeals.pick")} description={t("appeals.pickDescription")} />
        )
      }
      onBack={() => go({ status })}
      detail={openId ? <AppealDetailView key={openId} guildId={guildId} appealId={openId} /> : null}
    />
  )
}

interface State {
  key: string
  items: SanctionAppeal[]
  total: number
  counts: SanctionAppealList["by_status"] | null
  error: string | null
}

/** La liste, page après page ; elle repart du début quand le filtre change. */
function useAppeals(guildId: string, status: AppealStatus | undefined) {
  const [attempt, setAttempt] = useState(0)
  const key = `${status ?? ALL}:${attempt}`
  const [state, setState] = useState<State>({ key: "", items: [], total: 0, counts: null, error: null })

  const load = useCallback(
    (offset: number, isActive: () => boolean) => {
      return listSanctionAppeals(guildId, { status, limit: PAGE_SIZE, offset }).then(
        (page) => {
          if (!isActive()) return
          setState((prev) => ({
            key,
            items: offset === 0 ? page.appeals : [...prev.items, ...page.appeals],
            total: page.total,
            counts: page.by_status,
            error: null,
          }))
        },
        (e) => {
          logger.error("appeals", "Load failed", e)
          if (!isActive()) return
          setState((prev) => ({ ...prev, key, error: e instanceof Error ? e.message : "Failed to load" }))
        }
      )
    },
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
