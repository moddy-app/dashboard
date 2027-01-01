import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import {
  Action,
  EmptyState,
  Figures,
  FilterSelect,
  ListGroup,
  ListPage,
  ListRow,
  MoreMenu,
  Notice,
  Pager,
  Person,
  Status,
} from "@/components/kit"
import { SettingsIcon, StarIcon, TicketIcon, UsersIcon } from "@/components/kit/icons"
import { TicketFilterChips } from "@/components/tickets/ticket-filter-bar"
import {
  ticketFilterValuesToApi,
  ticketFilterValuesToTranscriptApi,
  type TicketFilterKey,
  type TicketFilterValues,
} from "@/components/tickets/ticket-filters"
import { useUserProfile } from "@/hooks/useProfile"
import { relativeTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { formatDuration, ticketState, type TicketState } from "@/lib/tickets"
import { authorName, transcriptDurationSeconds } from "@/lib/transcripts"
import {
  getTicketRatings,
  getTicketRatingsSummary,
  getTickets,
  getTicketStats,
  getTicketTranscripts,
} from "@/services/tickets"
import type { Ticket, TicketPanel, TicketsSettings } from "@/types/api"
import { TICKET_RATING_TRIGGERS, TICKET_SCORE_KEYS } from "@/types/transcripts"
import type { TicketRating, TicketRatingTrigger, TicketStaffRating, TranscriptSummary } from "@/types/transcripts"

export type TicketTab = "open" | "closed" | "ratings" | "team"

interface TicketListProps {
  guildId: string
  panels: TicketPanel[]
  settings: TicketsSettings
  /** L'équipe des tickets par MP est sur un autre serveur. */
  staffGuildId: string | null
  tab: TicketTab
  onTab: (tab: TicketTab) => void
}

const PAGE_SIZE = 50
const WINDOWS = [7, 30, 90, 365]
const ALL = "all"

/** Charge une page de données, et la recharge quand `key` change. */
function useList<T>(key: string, load: () => Promise<T>) {
  const [result, setResult] = useState<{ key: string; data?: T; error?: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    load().then(
      (data) => !cancelled && setResult({ key, data }),
      (e) => {
        logger.error("tickets", "Load failed", e)
        if (!cancelled) setResult({ key, error: e instanceof Error ? e.message : "Failed to load" })
      }
    )
    return () => {
      cancelled = true
    }
    // `load` est recréée à chaque rendu : seul `key` décrit la demande.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])
  const stale = result?.key !== key
  return {
    // Pendant un changement de filtre, la liste précédente reste affichée.
    data: result?.data,
    error: stale ? null : (result?.error ?? null),
    loading: !result || (stale && !result.data),
    busy: stale,
    retry: () => {
      setResult(null)
      setAttempt((n) => n + 1)
    },
  }
}

/** En-tête commun : la liste des tickets, puis les avis, puis l'équipe. */
function usePageProps({ guildId, tab, onTab }: TicketListProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const root = { label: t("modules.tickets.name"), onClick: () => onTab("open") }
  if (tab === "ratings") {
    return {
      title: t("modules.tickets.views.ratings"),
      back: root,
      actions: <Action label={t("modules.tickets.views.team")} icon={UsersIcon} onClick={() => onTab("team")} />,
    }
  }
  if (tab === "team") {
    return {
      title: t("modules.tickets.views.team"),
      back: { label: t("modules.tickets.views.ratings"), onClick: () => onTab("ratings"), parent: root },
    }
  }
  return {
    title: t("modules.tickets.name"),
    actions: (
      <>
        <Action label={t("modules.tickets.views.ratings")} icon={StarIcon} onClick={() => onTab("ratings")} />
        <MoreMenu
          items={[
            {
              label: t("modules.tickets.configure"),
              icon: SettingsIcon,
              onSelect: () => navigate(`/servers/${guildId}/modules/tickets`),
            },
          ]}
        />
      </>
    ),
  }
}

/** Ouverts ou fermés : le premier filtre de la liste. */
function StateFilter({ tab, onTab }: TicketListProps) {
  const { t } = useTranslation()
  return (
    <FilterSelect
      label={t("modules.tickets.list.state")}
      value={tab}
      onChange={(v) => onTab(v as TicketTab)}
      options={[
        { value: "open", label: t("modules.tickets.list.openOnly") },
        { value: "closed", label: t("modules.tickets.list.closedOnly") },
      ]}
    />
  )
}

function useFilters({ guildId, panels, staffGuildId }: TicketListProps, available: TicketFilterKey[]) {
  const [keys, setKeys] = useState<TicketFilterKey[]>([])
  const [values, setValues] = useState<TicketFilterValues>({})
  const [pending, setPending] = useState<TicketFilterKey | null>(null)
  const [page, setPage] = useState(1)
  const categories = useMemo(
    () => panels.flatMap((p) => p.categories.map((c) => ({ ...c, panelName: p.name }))),
    [panels]
  )
  const change = (patch: TicketFilterValues) => {
    setValues((v) => ({ ...v, ...patch }))
    setPage(1)
  }
  return {
    values,
    change,
    page,
    setPage,
    chips: (
      <TicketFilterChips
        activeKeys={keys}
        values={values}
        categories={categories}
        panels={panels.map((p) => ({ id: p.id, name: p.name }))}
        availableKeys={available}
        pendingKey={pending}
        guildId={guildId}
        staffGuildId={staffGuildId}
        onChange={change}
        onRemove={(key) => {
          setKeys((k) => k.filter((x) => x !== key))
          change({ [key]: undefined })
        }}
        onAdd={(key) => {
          setKeys((k) => [...k, key])
          setPending(key)
        }}
      />
    ),
  }
}

const pageCount = (total: number) => Math.max(Math.ceil(total / PAGE_SIZE), 1)

/* --------------------------------------------------------------- ouverts */

/** Ce qui attend quelqu'un d'abord. */
const OPEN_STATES: TicketState[] = ["escalated", "open", "claimed", "waiting"]

export function OpenTickets(props: TicketListProps) {
  const { t } = useTranslation()
  const { guildId } = props
  const page = usePageProps(props)
  const filters = useFilters(props, ["category", "panel", "owner"])
  const query = {
    ...ticketFilterValuesToApi(filters.values),
    status: "open" as const,
    limit: PAGE_SIZE,
    offset: (filters.page - 1) * PAGE_SIZE,
  }
  const list = useList(JSON.stringify([guildId, query]), () => getTickets(guildId, query))
  const stats = useList(guildId, () => getTicketStats(guildId)).data
  const tickets = list.data?.tickets ?? []

  return (
    <ListPage {...page} filters={
        <>
          <StateFilter {...props} />
          {filters.chips}
        </>
      } loading={list.loading} error={list.error} onRetry={list.retry}>
      {stats && (
        <Figures
          items={[
            { label: t("modules.tickets.stats.open"), value: String(stats.open) },
            { label: t("modules.tickets.stats.claimed"), value: String(stats.claimed) },
            { label: t("modules.tickets.stats.escalated"), value: String(stats.escalated) },
            {
              label: t("modules.tickets.stats.avgResolution"),
              // `null` tant qu'aucun ticket n'a été fermé : un zéro serait faux.
              value: formatDuration(stats.avg_resolution_seconds, t("kit.dayShort")) ?? t("modules.tickets.stats.none"),
            },
          ]}
        />
      )}
      {tickets.length === 0 ? (
        <EmptyState
          icon={TicketIcon}
          title={t("modules.tickets.list.noOpenTitle")}
          description={t("modules.tickets.list.noOpenDescription")}
        />
      ) : (
        OPEN_STATES.map((state) => {
          const rows = tickets.filter((ticket) => ticketState(ticket) === state)
          return (
            rows.length > 0 && (
              <ListGroup key={state} label={t(`modules.tickets.list.groups.${state}`)} count={rows.length}>
                {rows.map((ticket) => (
                  <OpenRow key={ticket.id} ticket={ticket} />
                ))}
              </ListGroup>
            )
          )
        })
      )}
      <Pager page={filters.page} pages={pageCount(list.data?.total ?? 0)} onChange={filters.setPage} disabled={list.busy} />
    </ListPage>
  )
}

/** Ouvert en écrivant à Moddy, et non depuis un panneau. */
function ModmailTag() {
  const { t } = useTranslation()
  return <Status label={t("modules.tickets.modmail.badge")} />
}

/** Un ticket ouvert se traite dans Discord : la ligne y mène. */
function OpenRow({ ticket }: { ticket: Ticket }) {
  const { t, i18n } = useTranslation()
  const owner = useUserProfile(ticket.owner_id).data
  const claimer = useUserProfile(ticket.claimed_by).data
  const name = owner?.display_name ?? ticket.owner_id
  return (
    <ListRow
      reference={`#${ticket.number}`}
      person={{ name, image: owner?.avatar_url }}
      title={name}
      tag={ticket.source === "modmail" && <ModmailTag />}
      cells={[
        ticket.close_requested_by && <Status tone="info" label={t("modules.tickets.list.closeRequested")} />,
        ticket.claimed_by && <Person name={claimer?.display_name ?? ticket.claimed_by} image={claimer?.avatar_url} />,
        ticket.category?.name ?? <Status tone="warning" label={t("modules.tickets.list.orphan")} />,
      ]}
      meta={relativeTime(ticket.opened_at, i18n.language)}
      href={`https://discord.com/channels/${ticket.channel_guild_id ?? ticket.guild_id}/${ticket.channel_id}`}
    />
  )
}

/* ---------------------------------------------------------------- fermés */

export function ClosedTickets(props: TicketListProps) {
  const { t, i18n } = useTranslation()
  const { guildId, settings } = props
  const page = usePageProps(props)
  const filters = useFilters(props, ["category", "owner", "staff"])
  const { values } = filters
  const query = {
    ...ticketFilterValuesToTranscriptApi(values),
    limit: PAGE_SIZE,
    offset: (filters.page - 1) * PAGE_SIZE,
  }
  const archived = settings.transcripts_enabled
  const list = useList(JSON.stringify([guildId, query, archived]), async () => {
    const [archives, live] = await Promise.all([
      getTicketTranscripts(guildId, query),
      // Archivage coupé : un ticket fermé n'est plus visible que par son salon.
      archived ? null : getTickets(guildId, { ...ticketFilterValuesToApi(values), status: "closed", limit: PAGE_SIZE }),
    ])
    return { archives, live: live?.tickets ?? [] }
  })
  const transcripts = list.data?.archives.transcripts ?? []
  const numbers = new Set(transcripts.map((x) => x.ticket_number))
  const unarchived = (list.data?.live ?? []).filter(
    (x) => !numbers.has(x.number) && (!values.number || String(x.number) === values.number) && !values.staff
  )
  const days = settings.transcript_retention_days

  return (
    <ListPage
      {...page}
      search={{
        value: values.number ?? "",
        onChange: (v) => filters.change({ number: v.replace(/\D/g, "") || undefined }),
        placeholder: t("modules.tickets.filters.number"),
      }}
      filters={
        <>
          <StateFilter {...props} />
          {filters.chips}
        </>
      }
      loading={list.loading}
      error={list.error}
      onRetry={list.retry}
    >
      {!archived && (
        <Notice tone="warning" title={t("modules.tickets.transcripts.disabledTitle")}>
          {t("modules.tickets.transcripts.disabledDescription")}
        </Notice>
      )}
      {transcripts.length === 0 && unarchived.length === 0 ? (
        <EmptyState
          icon={TicketIcon}
          title={t("modules.tickets.list.noClosedTitle")}
          description={
            archived && days > 0
              ? t("modules.tickets.transcripts.retentionDescription", { days })
              : t("modules.tickets.list.noClosedDescription")
          }
        />
      ) : (
        <>
          {transcripts.length > 0 && (
            <ListGroup>
              {transcripts.map((transcript) => (
                <ArchiveRow key={transcript.key} transcript={transcript} locale={i18n.language} />
              ))}
            </ListGroup>
          )}
          {unarchived.length > 0 && (
            <ListGroup label={t("modules.tickets.list.withoutArchive")} count={unarchived.length}>
              {unarchived.map((ticket) => (
                <OpenRow key={ticket.id} ticket={ticket} />
              ))}
            </ListGroup>
          )}
        </>
      )}
      <Pager
        page={filters.page}
        pages={pageCount(list.data?.archives.total ?? 0)}
        onChange={filters.setPage}
        disabled={list.busy}
      />
    </ListPage>
  )
}

function ArchiveRow({ transcript, locale }: { transcript: TranscriptSummary; locale: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  // Le nom porté au moment de la fermeture, pas celui d'aujourd'hui.
  const owner = transcript.speakers.find((s) => s.author_id === transcript.owner_id)
  const name = authorName(owner, transcript.owner_id)
  // Resté muet, son auteur n'est pas dans l'archive : sa photo vient de son profil.
  const profile = useUserProfile(owner?.avatar_url ? null : transcript.owner_id).data
  return (
    <ListRow
      reference={`#${transcript.ticket_number}`}
      person={{ name, image: owner?.avatar_url ?? profile?.avatar_url }}
      title={name}
      tag={transcript.source === "modmail" && <ModmailTag />}
      cells={[
        transcript.truncated ? (
          <Status tone="warning" label={t("modules.tickets.transcripts.truncated")} />
        ) : (
          t("modules.tickets.list.messages", { count: transcript.message_count })
        ),
        formatDuration(transcriptDurationSeconds(transcript), t("kit.dayShort")),
        transcript.category_name ?? t("modules.tickets.transcripts.noCategory"),
        transcript.rating && t(`modules.tickets.ratings.scores.${transcript.rating.score_key}`),
      ]}
      meta={relativeTime(transcript.closed_at, locale)}
      onOpen={() => navigate(`/transcripts/${transcript.key}`)}
    />
  )
}

/* ------------------------------------------------------------------ avis */

function useWindow() {
  const { t } = useTranslation()
  const [days, setDays] = useState(30)
  const select = (onChange?: () => void): ReactNode => (
    <FilterSelect
      label={t("modules.tickets.ratings.period")}
      value={String(days)}
      onChange={(v) => {
        setDays(Number(v))
        onChange?.()
      }}
      options={WINDOWS.map((d) => ({ value: String(d), label: t("modules.tickets.ratings.window", { days: d }) }))}
    />
  )
  return { days, select }
}

export function TicketRatings(props: TicketListProps) {
  const { t, i18n } = useTranslation()
  const { guildId, panels, settings } = props
  const page = usePageProps(props)
  const period = useWindow()
  const [score, setScore] = useState(ALL)
  const [category, setCategory] = useState(ALL)
  const [trigger, setTrigger] = useState(ALL)
  const [current, setCurrent] = useState(1)

  const query = {
    days: period.days,
    category_id: category === ALL ? undefined : category,
    trigger: trigger === ALL ? undefined : (trigger as TicketRatingTrigger),
    max_score: score === ALL ? undefined : 2,
    limit: PAGE_SIZE,
    offset: (current - 1) * PAGE_SIZE,
  }
  const list = useList(JSON.stringify([guildId, query]), () => getTicketRatings(guildId, query))
  const summary = useList(`${guildId}:${period.days}`, () => getTicketRatingsSummary(guildId, period.days)).data?.guild
  const ratings = list.data?.ratings ?? []
  const filtered = [score, category, trigger].some((v) => v !== ALL)
  const first = () => setCurrent(1)

  return (
    <ListPage
      {...page}
      filters={
        <>
          {period.select(first)}
          <FilterSelect
            label={t("modules.tickets.ratings.title")}
            value={score}
            onChange={(v) => {
              setScore(v)
              first()
            }}
            options={[
              { value: ALL, label: t("modules.tickets.ratings.allScores") },
              { value: "negative", label: t("modules.tickets.ratings.negativeOnly") },
            ]}
          />
          <FilterSelect
            label={t("modules.tickets.filters.category")}
            value={category}
            onChange={(v) => {
              setCategory(v)
              first()
            }}
            options={[
              { value: ALL, label: t("modules.tickets.filters.allCategories") },
              ...panels.flatMap((p) => p.categories.map((c) => ({ value: c.id, label: `${p.name} · ${c.name || c.id}` }))),
            ]}
          />
          <FilterSelect
            label={t("modules.tickets.ratings.moment")}
            value={trigger}
            onChange={(v) => {
              setTrigger(v)
              first()
            }}
            options={[
              { value: ALL, label: t("modules.tickets.ratings.allTriggers") },
              ...TICKET_RATING_TRIGGERS.map((v) => ({ value: v, label: t(`modules.tickets.ratings.triggers.${v}`) })),
            ]}
          />
        </>
      }
      loading={list.loading}
      error={list.error}
      onRetry={list.retry}
    >
      {!settings.rating_enabled && (
        <Notice tone="warning" title={t("modules.tickets.ratings.disabledTitle")}>
          {t("modules.tickets.ratings.disabledDescription")}
        </Notice>
      )}
      {summary && summary.ratings > 0 && (
        <Figures
          items={[
            { label: t("modules.tickets.ratings.count"), value: String(summary.ratings) },
            // De la meilleure à la pire. Jamais « 4/5 » : personne n'a vu de chiffre.
            ...[...TICKET_SCORE_KEYS].reverse().map((key, i) => ({
              label: t(`modules.tickets.ratings.scores.${key}`),
              value: String(summary.distribution[String(TICKET_SCORE_KEYS.length - i)] ?? 0),
            })),
          ]}
        />
      )}
      {ratings.length === 0 ? (
        <EmptyState
          icon={TicketIcon}
          title={t("modules.tickets.ratings.noneTitle")}
          description={t(`modules.tickets.ratings.${filtered ? "empty" : "noneDescription"}`)}
        />
      ) : (
        <ListGroup>
          {ratings.map((rating) => (
            <RatingRow key={rating.id} rating={rating} locale={i18n.language} />
          ))}
        </ListGroup>
      )}
      <Pager page={current} pages={pageCount(list.data?.total ?? 0)} onChange={setCurrent} disabled={list.busy} />
    </ListPage>
  )
}

function RatingRow({ rating, locale }: { rating: TicketRating; locale: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const staff = useUserProfile(rating.rated_staff_id).data
  const { transcript_key: key } = rating
  const tone = rating.score <= 2 ? "danger" : rating.score >= 4 ? "success" : "neutral"
  return (
    <ListRow
      reference={`#${rating.ticket_number}`}
      title={rating.comment || t("modules.tickets.ratings.noComment")}
      wrap
      cells={[
        <Status tone={tone} label={t(`modules.tickets.ratings.scores.${rating.score_key}`)} />,
        // `null` est une vraie réponse : « personne en particulier ».
        rating.rated_staff_id ? (
          <Person name={staff?.display_name ?? rating.rated_staff_id} image={staff?.avatar_url} />
        ) : (
          t("modules.tickets.ratings.noStaff")
        ),
        rating.category_name,
      ]}
      meta={relativeTime(rating.created_at, locale)}
      // Archive effacée : l'avis reste, le lien disparaît.
      onOpen={key ? () => navigate(`/transcripts/${key}`) : undefined}
    />
  )
}

/* ---------------------------------------------------------------- équipe */

export function TicketTeam(props: TicketListProps) {
  const { t } = useTranslation()
  const { guildId } = props
  const page = usePageProps(props)
  const period = useWindow()
  const list = useList(`${guildId}:${period.days}`, () => getTicketRatingsSummary(guildId, period.days))
  const rows = list.data?.by_staff ?? []
  return (
    <ListPage {...page} filters={period.select()} loading={list.loading} error={list.error} onRetry={list.retry}>
      {rows.length === 0 ? (
        <EmptyState
          icon={TicketIcon}
          title={t("modules.tickets.team.emptyTitle")}
          description={t("modules.tickets.team.emptyDescription")}
        />
      ) : (
        // Ordre du serveur (par volume), jamais re-trié par moyenne.
        <ListGroup>
          {rows.map((row) => (
            <StaffRow key={row.staff_id} row={row} />
          ))}
        </ListGroup>
      )}
    </ListPage>
  )
}

function StaffRow({ row }: { row: TicketStaffRating }) {
  const { t, i18n } = useTranslation()
  const profile = useUserProfile(row.staff_id).data
  const name = profile?.display_name ?? row.staff_id
  return (
    <ListRow
      person={{ name, image: profile?.avatar_url }}
      title={name}
      cells={[
        t("modules.tickets.team.handled", { count: row.handled }),
        t("modules.tickets.team.ratings", { count: row.ratings }),
        row.average !== null &&
          t(`modules.tickets.team.${row.low_sample ? "lowSample" : "average"}`, {
            value: row.average.toLocaleString(i18n.language, { maximumFractionDigits: 1 }),
          }),
        row.negative > 0 && (
          <Status tone="danger" label={t("modules.tickets.ratings.negativeCount", { count: row.negative })} />
        ),
      ]}
    />
  )
}
