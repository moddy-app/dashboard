import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { Action, ChoiceRow, EmojiRow, EmptyState, LinkRow, ModulePage, Section, TextRow } from "@/components/kit"
import { EconomyIcon } from "@/components/kit/icons"
import { OddieIcon } from "@/components/rewards/oddie-icon"
import {
  BalanceCardView,
  EconomyExclusionsView,
  GainsView,
  ItemView,
  ShopView,
  type EconomyViewProps,
} from "@/components/rewards/economy-views"
import { RefusalNotice } from "@/components/rewards/shared-views"
import { LeaderboardView } from "@/components/rewards/leaderboard-view"
import { useRewardConfig } from "@/components/rewards/use-reward-config"
import { useGuildContext } from "@/contexts/GuildContext"
import { logger } from "@/lib/logger"
import { RK, activeSources, currencyName, exclusionsSummary, validateEconomy } from "@/lib/rewards"
import { getShopItemStates } from "@/services/rewards"
import type { EconomyConfig, ItemKind, ShopItemState } from "@/types/rewards"

const MODULE_ID = "economy"
const K = "modules.economy"
const NEW = "new"

const VIEWS = {
  shop: ShopView,
  gains: GainsView,
  card: BalanceCardView,
  exclusions: EconomyExclusionsView,
}
type ViewId = keyof typeof VIEWS

export function EconomyPage() {
  const { selectedGuildId, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady || !selectedGuildId) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }
  return <EconomyHome key={selectedGuildId} guildId={selectedGuildId} />
}

function EconomyHome({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const state = useRewardConfig(guildId, MODULE_ID, validateEconomy)
  const { catalog, saved, draft, errors, form, patch } = state
  const [itemStates, setItemStates] = useState<ShopItemState[] | null>(null)
  const [imageVersion, setImageVersion] = useState(() => Date.now())

  const loadItemStates = useCallback(async () => {
    try {
      setItemStates(await getShopItemStates(guildId))
      setImageVersion(Date.now())
    } catch (e) {
      // Complément : sans lui, la boutique reste modifiable.
      logger.warn(`module:${MODULE_ID}`, "Item states failed", e)
      setItemStates([])
    }
  }, [guildId])

  useEffect(() => {
    let cancelled = false
    getShopItemStates(guildId)
      .then((items) => !cancelled && setItemStates(items))
      .catch((e) => {
        logger.warn(`module:${MODULE_ID}`, "Item states failed", e)
        if (!cancelled) setItemStates([])
      })
    return () => {
      cancelled = true
    }
  }, [guildId])

  const notice = <RefusalNotice message={state.refusal} />

  if (state.loadError || state.loading || !catalog) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!state.loadError} error={state.loadError} onRetry={() => window.location.reload()}>
        {null}
      </ModulePage>
    )
  }

  if (!draft || !saved) {
    return (
      <ModulePage moduleId={MODULE_ID} notice={notice}>
        <Section>
          <EmptyState
            icon={EconomyIcon}
            title={t(`${K}.startTitle`)}
            description={t(`${K}.startDescription`)}
            action={<Action label={t(`${RK}.activate`)} onClick={() => void state.activate()} pending={state.saving} />}
          />
        </Section>
      </ModulePage>
    )
  }

  const open = (next: Record<string, string>) => {
    state.setRefusal(null)
    setParams(next)
  }

  /** Un article s'enregistre seul : le brouillon des autres réglages reste tel quel. */
  const writeItems = async (next: EconomyConfig) => {
    const result = await state.write(next)
    const { items, orders_channel_id } = result
    state.setDraft((prev) => (prev ? { ...prev, items, orders_channel_id } : result))
    state.setRefusal(null)
    return result
  }

  const itemId = params.get("item")
  const source = saved.items.find((i) => i.id === itemId) ?? null
  const newKind = catalog.item_kinds.find((k) => k === params.get("kind"))
  // L'état d'abord : il décide du mode du contenu caché.
  if (itemId && itemStates && (source || (itemId === NEW && newKind))) {
    const here: Record<string, string> = { view: "shop", item: itemId, ...(newKind ? { kind: newKind } : {}) }
    return (
      <ItemView
        key={itemId}
        guildId={guildId}
        catalog={catalog}
        config={saved}
        source={source}
        kind={source?.kind ?? (newKind as ItemKind)}
        state={itemStates.find((s) => s.id === itemId)}
        imageVersion={imageVersion}
        notice={notice}
        limitsOpen={params.get("sub") === "limits"}
        onOpenLimits={(limits) => setParams(limits ? { ...here, sub: "limits" } : here)}
        onWrite={writeItems}
        onError={state.fail}
        onStateChange={() => void loadItemStates()}
        onClose={() => setParams({ view: "shop" })}
      />
    )
  }

  if (params.get("view") === "leaderboard") {
    return (
      <LeaderboardView
        guildId={guildId}
        moduleId={MODULE_ID}
        // Les soldes sont ceux de la monnaie enregistrée, pas du brouillon.
        currency={currencyName(saved)}
        form={form}
        back={{ label: t(`${K}.name`), onClick: () => open({}) }}
      />
    )
  }

  const View = VIEWS[params.get("view") as ViewId]
  if (View) {
    const props: EconomyViewProps = {
      guildId,
      catalog,
      config: draft,
      patch,
      errors,
      image: state.image,
      itemStates,
      imageVersion,
      onOpenItem: (id) => open({ view: "shop", item: id }),
      onAddItem: (kind) => open({ view: "shop", item: NEW, kind }),
      page: { back: { label: t(`${K}.name`), onClick: () => open({}) }, form, notice },
    }
    return <View {...props} />
  }

  /** Une ligne vers une sous-page ; une erreur de celle-ci s'y signale. */
  const row = (view: ViewId, label: string, value: string) => (
    <LinkRow
      label={label}
      value={value}
      error={Object.keys(errors).some((path) => path.startsWith(`${view}.`)) ? t(`${RK}.toFix`) : undefined}
      onClick={() => open({ view })}
    />
  )
  const own = draft.currency === "server"
  return (
    <ModulePage moduleId={MODULE_ID} form={form} notice={notice} onReset={state.reset} resetNote={t(`${K}.resetNote`)}>
      <Section>
        <ChoiceRow
          label={t(`${K}.currency.label`)}
          description={t(draft.currency === saved.currency ? `${K}.currency.${draft.currency}Hint` : `${K}.currency.switchHint`)}
          value={draft.currency}
          onChange={(currency) => patch({ currency })}
          options={catalog.currencies.map((value) => ({ value, label: t(`${K}.currency.${value}`), icon: value === "oddies" ? OddieIcon : undefined }))}
        />
        {own && (
          <>
            <TextRow
              label={t(`${K}.currency.name`)}
              value={draft.currency_name ?? ""}
              onChange={(name) => patch({ currency_name: name || null })}
              placeholder={t(`${K}.currency.defaultName`)}
              maxLength={catalog.limits.currency_name}
            />
            <EmojiRow
              label={t(`${K}.currency.emoji`)}
              description={t(`${K}.currency.emojiHint`)}
              value={draft.currency_emoji}
              onChange={(currency_emoji) => patch({ currency_emoji })}
              optional
            />
          </>
        )}
      </Section>
      <Section>
        {row("shop", t(`${K}.views.shop`), t(`${K}.itemsCount`, { count: draft.items.length }))}
        {row(
          "gains",
          t(`${K}.views.gains`),
          own ? t(`${RK}.sourcesCount`, { count: activeSources(catalog.sources, draft).length }) : t(`${K}.gainsFixed`)
        )}
      </Section>
      <Section>
        <LinkRow label={t(`${RK}.leaderboard.title`)} onClick={() => open({ view: "leaderboard" })} />
        {row("card", t(`${K}.views.card`), t(`${RK}.card.backgrounds.${draft.card_background}`))}
        {row("exclusions", t(`${RK}.exclusions`), exclusionsSummary(draft))}
      </Section>
    </ModulePage>
  )
}
