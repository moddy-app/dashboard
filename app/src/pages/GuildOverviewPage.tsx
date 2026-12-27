import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import {
  Action,
  CatalogCard,
  CatalogGrid,
  CatalogPage,
  Figures,
  FiguresSkeleton,
  LinkRow,
  ListRow,
  Person,
  Section,
  Status,
  Tag,
  type Tone,
} from "@/components/kit"
import { CrownIcon } from "@/components/kit/icons"
import { DebugErrorOverlay } from "@/components/debug-error-overlay"
import { ErrorPage } from "@/components/error-state"
import { SanctionNotice } from "@/components/violations/sanction-notice"
import { VerifiedBadge } from "@/components/verified-badge"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { useGuildAttributes } from "@/hooks/useGuildAttributes"
import { useUserProfile } from "@/hooks/useProfile"
import { getGuildIconUrl } from "@/lib/auth"
import { actionLabelKey, relativeTime } from "@/lib/cases"
import { handleSaveError } from "@/lib/handle-error"
import { MODULES, getPageStatus, type ModuleStatus } from "@/lib/modules"
import { resolveVerifiedKind } from "@/lib/verified"
import { getCases } from "@/services/cases"
import { createCheckout } from "@/services/guilds"
import { getTicketStats } from "@/services/tickets"
import type { CaseListItem, SanctionAction } from "@/types/cases"

const TONE: Record<ModuleStatus, Tone> = {
  active: "success",
  paused: "neutral",
  simulation: "warning",
  incomplete: "warning",
  not_configured: "neutral",
}

// Ce qui demande un geste d'abord, ce qui tourne ensuite.
const ORDER: ModuleStatus[] = ["incomplete", "simulation", "paused", "active"]

const RECENT = 3

/** Accueil d'un serveur : où il en est, ce qui vient de s'y passer, et ses modules. */
export function GuildOverviewPage() {
  const { t, i18n } = useTranslation()
  const {
    guildDetail,
    guilds,
    stats,
    modules,
    isPremium,
    isLoadingGuild,
    guildError,
    refreshGuildData,
    refreshGuildList,
    selectedGuildId,
  } = useGuildContext()
  const navigate = useNavigate()
  const attributes = useGuildAttributes()
  const gates = useSanctionGates(selectedGuildId)
  const [upgrading, setUpgrading] = useState(false)
  const hasTickets = Boolean(modules.tickets)
  const activity = useActivity(isLoadingGuild ? null : selectedGuildId, hasTickets)

  if (guildError) {
    return (
      <>
        <ErrorPage
          error={guildError}
          onRetry={refreshGuildData}
          onSecondaryAction={() => {
            void refreshGuildList()
            navigate("/")
          }}
          secondaryActionLabel={t("errors.refreshServers")}
        />
        <DebugErrorOverlay error={guildError} context="guild/load" />
      </>
    )
  }

  // `selectedGuildId` et non `guildDetail.guild_id` : l'id enregistré en base a
  // pu perdre sa précision (snowflake lu en nombre).
  const listed = guilds.find((g) => String(g.id) === selectedGuildId)
  const name = guildDetail?.name ?? listed?.name ?? t("dashboard.breadcrumb.overview")
  if (isLoadingGuild || !guildDetail || !selectedGuildId) return <CatalogPage title={name} image={{ src: selectedGuildId ? getGuildIconUrl(selectedGuildId, listed?.icon ?? null) : null }} figures={<FiguresSkeleton count={2} />} loading />

  const base = `/servers/${selectedGuildId}`
  // `/discord` ne renvoie pas les attributs : ils viennent de la liste des serveurs.
  const verified = resolveVerifiedKind(attributes.get(selectedGuildId) ?? guildDetail.attributes, guildDetail.features)
  const count = (n: number | null | undefined) => n?.toLocaleString(i18n.language)

  const figures = [
    { label: t("guildOverview.stats.members"), value: count(guildDetail.member_count) },
    { label: t("guildOverview.stats.online"), value: count(guildDetail.presence_count) },
    { label: t("guildOverview.stats.cases"), value: count(stats?.open_cases), to: `${base}/cases` },
    { label: t("guildOverview.stats.tickets"), value: count(activity.openTickets), to: `${base}/tickets` },
  ].filter((f): f is { label: string; value: string; to?: string } => f.value !== undefined)

  const all = MODULES.map((def) => ({ def, status: getPageStatus(def, modules) }))
  const yours = all
    .filter((m) => m.status !== "not_configured")
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
  const others = all.filter((m) => m.status === "not_configured")

  const upgrade = async () => {
    if (upgrading) return
    setUpgrading(true)
    try {
      window.location.href = await createCheckout("monthly")
    } catch (e) {
      handleSaveError(e, { title: t("guildOverview.premium.checkoutError") })
      setUpgrading(false)
    }
  }

  return (
    <CatalogPage
      title={name}
      image={{ src: getGuildIconUrl(selectedGuildId, listed?.icon ?? guildDetail.icon ?? null) }}
      description={guildDetail.description ?? undefined}
      status={
        <>
          {verified && <VerifiedBadge kind={verified} />}
          {/* Un serveur officiel n'affiche rien de l'offre payante. */}
          {isPremium && verified !== "official" && <Tag icon={CrownIcon} label={t("guildOverview.premium.title")} />}
          {guildDetail.attributes?.BLACKLISTED === true && (
            <Status tone="danger" label={t("guildOverview.blacklisted")} />
          )}
        </>
      }
      figures={<Figures items={figures} />}
    >
      <SanctionNotice guildId={selectedGuildId} />
      {activity.cases.length > 0 && (
        <Section
          title={t("guildOverview.recentCases")}
          action={<Action label={t("guildOverview.allCases")} to={`${base}/cases`} />}
        >
          {activity.cases.map((item) => (
            <RecentCase key={item.id} item={item} base={base} />
          ))}
        </Section>
      )}

      {yours.length > 0 && (
      <CatalogGrid title={t("guildOverview.modules.yours")}>
          {yours.map(({ def, status }) => (
            <CatalogCard
              key={def.id}
              to={def.path(selectedGuildId)}
              icon={def.icon}
              title={t(def.titleKey)}
              status={<Status tone={TONE[status]} label={t(`modules.status.${status}`)} />}
            />
          ))}
      </CatalogGrid>
      )}

      {others.length > 0 && (
        <CatalogGrid title={t("guildOverview.modules.discover")}>
          {others.map(({ def }) => (
            <CatalogCard
              key={def.id}
              to={def.path(selectedGuildId)}
              icon={def.icon}
              title={t(def.titleKey)}
              description={t(def.descriptionKey)}
            />
          ))}
        </CatalogGrid>
      )}

      {/* Sous sanction, la ligne disparaît : l'abonnement serait refusé. */}
      {!isPremium && verified !== "official" && gates.canLinkGuild && (
        <Section>
          <LinkRow
            label={t("guildOverview.premium.title")}
            description={t("guildOverview.premium.description")}
            value={t("guildOverview.premium.cta")}
            onClick={() => void upgrade()}
          />
        </Section>
      )}
    </CatalogPage>
  )
}

function RecentCase({ item, base }: { item: CaseListItem; base: string }) {
  const { t, i18n } = useTranslation()
  const { data } = useUserProfile(item.subject_type === "discord_user" ? item.subject_id : null)
  const name = data?.global_name ?? data?.username
  return (
    <ListRow
      title={item.reason}
      cells={[
        name && <Person name={name} image={data?.avatar_url} />,
        item.actions[0] && t(actionLabelKey(item.actions[0] as SanctionAction, item.type)),
      ]}
      meta={relativeTime(item.created_at, i18n.language)}
      to={`${base}/cases?case=${item.reference}`}
    />
  )
}

interface Activity {
  key: string | null
  cases: CaseListItem[]
  openTickets?: number
}

/** Derniers dossiers et tickets ouverts. Un échec est silencieux : la page reste utile sans. */
function useActivity(guildId: string | null, hasTickets: boolean): Activity {
  const [state, setState] = useState<Activity>({ key: null, cases: [] })
  useEffect(() => {
    if (!guildId) return
    let cancelled = false
    void Promise.all([
      getCases({ scope_type: "discord_guild", scope_id: guildId, limit: RECENT }).catch(() => []),
      hasTickets ? getTicketStats(guildId).catch(() => null) : null,
    ]).then(([cases, tickets]) => {
      if (!cancelled) setState({ key: guildId, cases: cases.slice(0, RECENT), openTickets: tickets?.open })
    })
    return () => {
      cancelled = true
    }
  }, [guildId, hasTickets])
  return state.key === guildId ? state : { key: null, cases: [] }
}
