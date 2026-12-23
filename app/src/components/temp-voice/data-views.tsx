import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  Action,
  EmptyState,
  Figures,
  ListGroup,
  ListPage,
  ListRow,
  Pager,
  type KitBack,
  type KitForm,
} from "@/components/kit"
import { HistoryIcon, RefreshIcon, VolumeUpIcon } from "@/components/kit/icons"
import { useUserProfile } from "@/hooks/useProfile"
import { relativeTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { getTempVoiceChannels, getTempVoiceLogs, getTempVoiceSummary } from "@/services/temp-voice"
import type { TempVoiceChannel, TempVoiceLogEntry } from "@/types/temp-voice"

const E = "modules.temp_voice"
const CHANNELS_PER_PAGE = 10
const LOGS_PER_PAGE = 15

interface DataViewProps {
  guildId: string
  back: KitBack
  /** Brouillon des réglages, toujours signalé depuis cette page. */
  form: KitForm
}

interface Result<T> {
  /** Demande à laquelle il répond : une autre est en cours si elle a changé. */
  key: string
  data?: T
  failed?: boolean
}

/** Une liste paginée par le backend, avec actualisation à la demande. */
function usePaged<T extends { total: number }>(load: (offset: number) => Promise<T>, size: number) {
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result<T> | null>(null)
  const key = `${page}|${attempt}`

  useEffect(() => {
    let cancelled = false
    load((page - 1) * size)
      .then((data): Result<T> => {
        // La page a disparu entre-temps (vocaux supprimés) : revenir à la dernière.
        const last = Math.max(1, Math.ceil(data.total / size))
        if (!cancelled && page > last) setPage(last)
        return { key, data }
      })
      .catch((e): Result<T> => {
        logger.warn("module:temp_voice", "List failed", e)
        return { key, failed: true }
      })
      .then((next) => !cancelled && setResult(next))
    return () => {
      cancelled = true
    }
  }, [load, size, page, key])

  return {
    data: result?.data,
    page,
    pages: Math.max(1, Math.ceil((result?.data?.total ?? 0) / size)),
    setPage,
    pending: result?.key !== key,
    loading: !result || (Boolean(result.failed) && result.key !== key),
    failed: Boolean(result?.failed) && result?.key === key,
    reload: () => setAttempt((n) => n + 1),
  }
}

/* ----------------------------------------------------------- vocaux actifs */

/**
 * Vocaux temporaires vivants. Lecture seule : la ligne d'un vocal en base est ce
 * qui le rend temporaire, et son propriétaire le gère depuis le panneau posté
 * dans le chat du vocal. Un vocal supprimé disparaît à l'actualisation suivante.
 */
export function ActiveView({ guildId, back, form }: DataViewProps) {
  const { t } = useTranslation()
  const load = useCallback(
    async (offset: number) => {
      const [list, summary] = await Promise.all([
        getTempVoiceChannels(guildId, { limit: CHANNELS_PER_PAGE, offset }),
        getTempVoiceSummary(guildId),
      ])
      return { ...list, summary }
    },
    [guildId]
  )
  const list = usePaged(load, CHANNELS_PER_PAGE)
  const { data } = list

  return (
    <ListPage
      title={t(`${E}.active.title`)}
      description={t(`${E}.active.readOnlyHint`)}
      back={back}
      form={form}
      actions={<Action label={t(`${E}.active.refresh`)} icon={RefreshIcon} pending={list.pending} onClick={list.reload} />}
      loading={list.loading}
      error={list.failed ? t(`${E}.active.errorTitle`) : null}
      onRetry={list.reload}
    >
      {data && data.total > 0 && (
        <Figures
          items={[
            { label: t(`${E}.active.statTotal`), value: String(data.summary.total) },
            { label: t(`${E}.active.statEmpty`), value: String(data.summary.empty) },
            { label: t(`${E}.active.statLocked`), value: String(data.summary.locked) },
            { label: t(`${E}.active.statHidden`), value: String(data.summary.hidden) },
          ]}
        />
      )}
      {data && data.channels.length === 0 ? (
        <EmptyState
          icon={VolumeUpIcon}
          title={t(`${E}.active.emptyTitle`)}
          description={t(`${E}.active.emptyDescription`)}
        />
      ) : (
        <ListGroup>
          {data?.channels.map((channel) => (
            <VoiceRow key={channel.channel_id} channel={channel} />
          ))}
        </ListGroup>
      )}
      <Pager page={list.page} pages={list.pages} onChange={list.setPage} disabled={list.pending} />
    </ListPage>
  )
}

function useMemberName(userId: string | null) {
  const profile = useUserProfile(userId).data
  return { name: profile?.global_name ?? profile?.username ?? userId ?? "", image: profile?.avatar_url }
}

function VoiceRow({ channel }: { channel: TempVoiceChannel }) {
  const { t, i18n } = useTranslation()
  const owner = useMemberName(channel.owner_id)
  const access = channel.invited.length + channel.temporary.length
  const details = [
    channel.locked && t(`${E}.active.locked`),
    channel.hidden && t(`${E}.active.hidden`),
    channel.waiting_channel_id && t(`${E}.active.waitingRoom`),
    access > 0 && t(`${E}.active.invited`, { count: access }),
    channel.blocked.length > 0 && t(`${E}.active.blocked`, { count: channel.blocked.length }),
    channel.empty_since && t(`${E}.active.emptySince`, { when: relativeTime(channel.empty_since, i18n.language) }),
  ].filter(Boolean)

  return (
    <ListRow
      person={owner}
      title={channel.name}
      cells={[
        owner.name,
        channel.user_limit > 0 ? t(`${E}.active.limit`, { count: channel.user_limit }) : t(`${E}.active.unlimited`),
        details.join(" · "),
      ]}
      meta={relativeTime(channel.created_at, i18n.language)}
    />
  )
}

/* ---------------------------------------------------------------- activité */

/** Journal d'activité du module, conservé 30 jours par le bot. Lecture seule. */
export function ActivityView({ guildId, back, form }: DataViewProps) {
  const { t } = useTranslation()
  const load = useCallback(
    (offset: number) => getTempVoiceLogs(guildId, { limit: LOGS_PER_PAGE, offset }),
    [guildId]
  )
  const list = usePaged(load, LOGS_PER_PAGE)
  const { data } = list

  return (
    <ListPage
      title={t(`${E}.activity.title`)}
      description={t(`${E}.activity.hint`)}
      back={back}
      form={form}
      actions={<Action label={t(`${E}.active.refresh`)} icon={RefreshIcon} pending={list.pending} onClick={list.reload} />}
      loading={list.loading}
      error={list.failed ? t(`${E}.activity.errorTitle`) : null}
      onRetry={list.reload}
    >
      {data && data.logs.length === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title={t(`${E}.activity.emptyTitle`)}
          description={t(`${E}.activity.emptyDescription`)}
        />
      ) : (
        <ListGroup>
          {data?.logs.map((entry) => (
            <LogRow key={entry.id} entry={entry} />
          ))}
        </ListGroup>
      )}
      <Pager page={list.page} pages={list.pages} onChange={list.setPage} disabled={list.pending} />
    </ListPage>
  )
}

function LogRow({ entry }: { entry: TempVoiceLogEntry }) {
  const { t, i18n } = useTranslation()
  const actor = useMemberName(entry.actor_id)
  const target = useMemberName(entry.target_id !== entry.actor_id ? entry.target_id : null)

  return (
    <ListRow
      person={entry.actor_id ? actor : { name: "", icon: VolumeUpIcon }}
      title={t(`${E}.activity.actions.${entry.action}`, { defaultValue: entry.action })}
      cells={[
        actor.name,
        target.name && t(`${E}.activity.targetName`, { name: target.name }),
        entry.group && t(`${E}.activity.groups.${entry.group}`),
      ]}
      meta={relativeTime(entry.created_at, i18n.language)}
    />
  )
}
