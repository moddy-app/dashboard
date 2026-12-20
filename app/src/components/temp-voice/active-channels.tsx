import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  GroupIcon,
  HourglassIcon,
  LockIcon,
  RefreshIcon,
  VisibilityOffIcon,
  VolumeUpIcon,
} from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Skeleton } from "@/components/ui/skeleton"
import { UserChip } from "@/components/user-chip"
import { logger } from "@/lib/logger"
import { relativeTime } from "@/lib/cases"
import { getTempVoiceChannels, getTempVoiceSummary } from "@/services/temp-voice"
import type { TempVoiceChannel, TempVoiceSummary } from "@/types/temp-voice"

const E = "modules.temp_voice.active"
const PAGE_SIZE = 10

/**
 * Vocaux temporaires vivants. Lecture seule : la ligne d'un vocal en base est ce
 * qui le rend temporaire, et son propriétaire le gère depuis le panneau posté
 * dans le chat du vocal. Un vocal supprimé disparaît à l'actualisation suivante.
 */
export function ActiveChannels({ guildId }: { guildId: string }) {
  const { t, i18n } = useTranslation()
  const [summary, setSummary] = useState<TempVoiceSummary | null>(null)
  const [channels, setChannels] = useState<TempVoiceChannel[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [hasError, setHasError] = useState(false)

  const load = useCallback(
    async (nextOffset: number) => {
      setIsLoading(true)
      setHasError(false)
      try {
        const [page, totals] = await Promise.all([
          getTempVoiceChannels(guildId, { limit: PAGE_SIZE, offset: nextOffset }),
          getTempVoiceSummary(guildId),
        ])
        setChannels(page.channels)
        setTotal(page.total)
        setSummary(totals)
        setOffset(nextOffset)
      } catch (e) {
        logger.warn("module:temp_voice", "Active channels failed", e)
        setHasError(true)
      } finally {
        setIsLoading(false)
      }
    },
    [guildId]
  )

  useEffect(() => {
    void load(0)
  }, [load])

  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1)
  const page = Math.floor(offset / PAGE_SIZE)

  return (
    <div className="flex flex-col gap-4">
      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={t(`${E}.statTotal`)} value={summary.total} />
          <Stat label={t(`${E}.statEmpty`)} value={summary.empty} />
          <Stat label={t(`${E}.statLocked`)} value={summary.locked} />
          <Stat label={t(`${E}.statHidden`)} value={summary.hidden} />
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t(`${E}.readOnlyHint`)}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isLoading}
          onClick={() => void load(offset)}
        >
          <RefreshIcon data-icon="inline-start" />
          {t(`${E}.refresh`)}
        </Button>
      </div>

      {isLoading && channels.length === 0 ? (
        <div className="flex flex-col gap-2" role="status" aria-label={t("modules.loading")}>
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
        </div>
      ) : hasError ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <VolumeUpIcon />
            </EmptyMedia>
            <EmptyTitle>{t(`${E}.errorTitle`)}</EmptyTitle>
            <EmptyDescription>{t(`${E}.errorDescription`)}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : channels.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <VolumeUpIcon />
            </EmptyMedia>
            <EmptyTitle>{t(`${E}.emptyTitle`)}</EmptyTitle>
            <EmptyDescription>{t(`${E}.emptyDescription`)}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ItemGroup className="gap-2">
          {channels.map((channel) => (
            <ChannelRow key={channel.channel_id} channel={channel} locale={i18n.language} />
          ))}
        </ItemGroup>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground tabular-nums">
            {t(`${E}.page`, { page: page + 1, pages: lastPage + 1 })}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={t(`${E}.previous`)}
              disabled={isLoading || page === 0}
              onClick={() => void load(Math.max(0, offset - PAGE_SIZE))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={t(`${E}.next`)}
              disabled={isLoading || page >= lastPage}
              onClick={() => void load(offset + PAGE_SIZE)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  )
}

function ChannelRow({ channel, locale }: { channel: TempVoiceChannel; locale: string }) {
  const { t } = useTranslation()
  const access = channel.invited.length + channel.temporary.length

  return (
    <Item variant="outline">
      <ItemMedia variant="icon">
        <VolumeUpIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="max-w-full">
          <span className="truncate">{channel.name}</span>
        </ItemTitle>
        <ItemDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {t(`${E}.owner`)}
            <UserChip userId={channel.owner_id} />
          </span>
          <span>
            {t(`${E}.createdAt`, { when: relativeTime(channel.created_at, locale) })}
          </span>
        </ItemDescription>
        <div className="flex flex-wrap gap-1.5 pt-1">
          <Badge variant="outline">
            <GroupIcon data-icon="inline-start" />
            {channel.user_limit > 0 ? t(`${E}.limit`, { count: channel.user_limit }) : t(`${E}.unlimited`)}
          </Badge>
          {channel.locked && (
            <Badge variant="secondary">
              <LockIcon data-icon="inline-start" />
              {t(`${E}.locked`)}
            </Badge>
          )}
          {channel.hidden && (
            <Badge variant="secondary">
              <VisibilityOffIcon data-icon="inline-start" />
              {t(`${E}.hidden`)}
            </Badge>
          )}
          {channel.waiting_channel_id && <Badge variant="secondary">{t(`${E}.waitingRoom`)}</Badge>}
          {channel.empty_since && (
            <Badge variant="outline">
              <HourglassIcon data-icon="inline-start" />
              {t(`${E}.emptySince`, { when: relativeTime(channel.empty_since, locale) })}
            </Badge>
          )}
        </div>
      </ItemContent>
      <ItemActions className="flex-col items-end gap-1 text-xs text-muted-foreground max-sm:items-start">
        {access > 0 && <span>{t(`${E}.invited`, { count: access })}</span>}
        {channel.blocked.length > 0 && <span>{t(`${E}.blocked`, { count: channel.blocked.length })}</span>}
      </ItemActions>
    </Item>
  )
}
