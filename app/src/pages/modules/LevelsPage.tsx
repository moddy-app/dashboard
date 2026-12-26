import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { Action, EmptyState, LinkRow, ModulePage, Notice, Section } from "@/components/kit"
import { LevelsIcon } from "@/components/kit/icons"
import {
  ActivityView,
  AnnounceView,
  CardView,
  ExclusionsView,
  LevelListView,
  MultipliersView,
  SourcesView,
  type LevelsViewProps,
} from "@/components/rewards/levels-views"
import { RefusalNotice } from "@/components/rewards/shared-views"
import { LeaderboardView } from "@/components/rewards/leaderboard-view"
import { useRewardConfig } from "@/components/rewards/use-reward-config"
import { useGuildContext } from "@/contexts/GuildContext"
import { RK, activeSources, exclusionsSummary, formatNumber, validateLevels } from "@/lib/rewards"
import type { LevelsConfig } from "@/types/rewards"

const MODULE_ID = "levels"
const K = "modules.levels"

const VIEWS = {
  sources: SourcesView,
  levels: LevelListView,
  multipliers: MultipliersView,
  announce: AnnounceView,
  card: CardView,
  exclusions: ExclusionsView,
  activity: ActivityView,
}
type ViewId = keyof typeof VIEWS

export function LevelsPage() {
  const { selectedGuildId, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady || !selectedGuildId) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }
  return <LevelsHome key={selectedGuildId} guildId={selectedGuildId} />
}

function LevelsHome({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const { channels } = useGuildContext()
  const [params, setParams] = useSearchParams()
  const state = useRewardConfig(guildId, MODULE_ID, validateLevels)
  const { catalog, draft, errors, form } = state
  const notice = <RefusalNotice message={state.refusal} />

  if (state.loadError || state.loading || !catalog) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!state.loadError} error={state.loadError} onRetry={() => window.location.reload()}>
        {null}
      </ModulePage>
    )
  }

  if (!draft) {
    return (
      <ModulePage moduleId={MODULE_ID} notice={notice}>
        <Section>
          <EmptyState
            icon={LevelsIcon}
            title={t(`${K}.startTitle`)}
            description={t(`${K}.startDescription`)}
            action={<Action label={t(`${RK}.activate`)} onClick={() => void state.activate()} pending={state.saving} />}
          />
        </Section>
      </ModulePage>
    )
  }

  const open = (view: ViewId | null) => setParams(view ? { view } : {})
  if (params.get("view") === "leaderboard") {
    return <LeaderboardView guildId={guildId} moduleId={MODULE_ID} form={form} back={{ label: t(`${K}.name`), onClick: () => open(null) }} />
  }
  const View = VIEWS[params.get("view") as ViewId]
  if (View) {
    const props: LevelsViewProps = {
      guildId,
      catalog,
      config: draft,
      patch: state.patch,
      errors,
      image: state.image,
      page: { back: { label: t(`${K}.name`), onClick: () => open(null) }, form, notice },
    }
    return <View {...props} />
  }

  /** Une ligne vers une sous-page ; une erreur de celle-ci s'y signale. */
  const row = (view: ViewId, label: string, value: string) => (
    <LinkRow
      label={label}
      value={value}
      error={Object.keys(errors).some((path) => path.startsWith(`${view}.`)) ? t(`${RK}.toFix`) : undefined}
      onClick={() => open(view)}
    />
  )
  const sources = activeSources(catalog.sources, draft).length
  return (
    <ModulePage
      moduleId={MODULE_ID}
      form={form}
      onReset={state.reset}
      resetNote={t(`${K}.resetNote`)}
      notice={
        <>
          {notice}
          {draft.levels.length === 0 && (
            <Notice
              tone="warning"
              title={t(`${K}.noLevelTitle`)}
              action={{ label: t(`${K}.createLevels`), onClick: () => open("levels") }}
            >
              {t(`${K}.noLevelDescription`)}
            </Notice>
          )}
        </>
      }
    >
      <Section>
        {row("levels", t(`${K}.views.levels`), t(`${K}.levelsCount`, { count: draft.levels.length }))}
        {row("sources", t(`${K}.views.sources`), t(`${RK}.sourcesCount`, { count: sources }))}
        {row("multipliers", t(`${K}.views.multipliers`), t(`${RK}.rolesCount`, { count: draft.multipliers.length }))}
      </Section>
      <Section title={t(`${RK}.display`)}>
        <LinkRow label={t(`${RK}.leaderboard.title`)} onClick={() => setParams({ view: "leaderboard" })} />
        {row("announce", t(`${K}.views.announce`), announceSummary(draft))}
        {row("card", t(`${K}.views.card`), t(`${RK}.card.backgrounds.${draft.card_background}`))}
      </Section>
      <Section title={t(`${RK}.rules`)}>
        {row("exclusions", t(`${RK}.exclusions`), exclusionsSummary(draft))}
        {row("activity", t(`${K}.views.activity`), activitySummary(draft))}
      </Section>
    </ModulePage>
  )

  function announceSummary({ announce, announce_channel_id }: LevelsConfig): string {
    if (announce.length === 0) return t(`${K}.announceNone`)
    return announce
      .map((mode) => {
        const channel = mode === "channel" && channels.find((c) => c.id === announce_channel_id)
        return channel ? `#${channel.name}` : t(`${K}.announceShort.${mode}`)
      })
      .join(", ")
  }

  function activitySummary(config: LevelsConfig): string {
    const parts = [
      config.decay_enabled &&
        t(`${K}.decaySummary`, {
          amount: `${formatNumber(config.decay_amount)} ${config.decay_unit === "percent" ? "%" : "XP"}`,
        }),
      config.reset_on_leave && t(`${K}.resetSummary`),
    ].filter(Boolean)
    return parts.join(", ") || t(`${K}.xpKept`)
  }
}
