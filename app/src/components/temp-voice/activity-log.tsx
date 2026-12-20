import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { ChevronLeftIcon, ChevronRightIcon, HistoryIcon, RefreshIcon } from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item"
import { Skeleton } from "@/components/ui/skeleton"
import { UserChip } from "@/components/user-chip"
import { relativeTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { getTempVoiceLogs } from "@/services/temp-voice"
import type { TempVoiceLogEntry } from "@/types/temp-voice"

const E = "modules.temp_voice.activity"
const PAGE_SIZE = 15

/** Journal d'activité du module, conservé 30 jours par le bot. Lecture seule. */
export function ActivityLog({ guildId }: { guildId: string }) {
  const { t, i18n } = useTranslation()
  const [logs, setLogs] = useState<TempVoiceLogEntry[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [hasError, setHasError] = useState(false)

  const load = useCallback(
    async (nextOffset: number) => {
      setIsLoading(true)
      setHasError(false)
      try {
        const page = await getTempVoiceLogs(guildId, { limit: PAGE_SIZE, offset: nextOffset })
        setLogs(page.logs)
        setTotal(page.total)
        setOffset(nextOffset)
      } catch (e) {
        logger.warn("module:temp_voice", "Activity log failed", e)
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
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t(`${E}.hint`)}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isLoading}
          onClick={() => void load(offset)}
        >
          <RefreshIcon data-icon="inline-start" />
          {t("modules.temp_voice.active.refresh")}
        </Button>
      </div>

      {isLoading && logs.length === 0 ? (
        <div className="flex flex-col gap-2" role="status" aria-label={t("modules.loading")}>
          <Skeleton className="h-14 rounded-xl" />
          <Skeleton className="h-14 rounded-xl" />
        </div>
      ) : hasError || logs.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HistoryIcon />
            </EmptyMedia>
            <EmptyTitle>{t(hasError ? `${E}.errorTitle` : `${E}.emptyTitle`)}</EmptyTitle>
            <EmptyDescription>{t(hasError ? `${E}.errorDescription` : `${E}.emptyDescription`)}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ItemGroup className="gap-2">
          {logs.map((entry) => (
            <Item key={entry.id} variant="outline" size="sm">
              <ItemContent>
                <ItemTitle className="flex-wrap">
                  {t(`${E}.actions.${entry.action}`, { defaultValue: entry.action })}
                  {entry.group && <Badge variant="outline">{t(`${E}.groups.${entry.group}`)}</Badge>}
                </ItemTitle>
                <ItemDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {entry.actor_id && <UserChip userId={entry.actor_id} />}
                  {entry.target_id && entry.target_id !== entry.actor_id && (
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      {t(`${E}.target`)}
                      <UserChip userId={entry.target_id} />
                    </span>
                  )}
                  <span>{relativeTime(entry.created_at, i18n.language)}</span>
                </ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground tabular-nums">
            {t("modules.temp_voice.active.page", { page: page + 1, pages: lastPage + 1 })}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={t("modules.temp_voice.active.previous")}
              disabled={isLoading || page === 0}
              onClick={() => void load(Math.max(0, offset - PAGE_SIZE))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={t("modules.temp_voice.active.next")}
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
