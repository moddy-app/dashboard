import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ChoiceRow,
  DangerRow,
  DurationRow,
  EmptyState,
  ItemRow,
  ModulePage,
  Section,
  SettingsPage,
} from "@/components/kit"
import { AddIcon, GaugeIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { deleteSlowmodeChannel, getAdaptiveSlowmodeConfig, upsertSlowmodeChannel } from "@/services/guilds"
import { CHANNEL_TYPES } from "@/types/api"
import type { Channel, ChannelSlowmodeConfig, ModuleConfig, Sensitivity } from "@/types/api"

// Slowmode adaptatif : la liste des salons, et la page d'édition d'un salon
// (`?item=<channelId>`, ou `?item=new`). Chaque salon s'écrit seul.

const MODULE_ID = "adaptive_slowmode"
const K = "modules.adaptive_slowmode"
const NEW = "new"
const SENSITIVITIES: Sensitivity[] = ["low", "medium", "high"]

/** Bornes de l'API (secondes). */
const MIN_DELAY_RANGE = { min: 0, max: 21600 }
const MAX_DELAY_RANGE = { min: 1, max: 21600 }

type ChannelConfigs = Record<string, ChannelSlowmodeConfig>

/** Champ fautif et clé i18n de l'erreur de plage, `null` si valide. */
function delayError(c: ChannelSlowmodeConfig): { field: "min" | "max"; key: string } | null {
  const inRange = (v: number, r: { min: number; max: number }) => Number.isFinite(v) && v >= r.min && v <= r.max
  if (!inRange(c.min_delay, MIN_DELAY_RANGE)) return { field: "min", key: `${K}.errorMinRange` }
  if (!inRange(c.max_delay, MAX_DELAY_RANGE)) return { field: "max", key: `${K}.errorMaxRange` }
  if (c.max_delay <= c.min_delay) return { field: "max", key: `${K}.errorMaxMin` }
  return null
}

function formatDelay(seconds: number, off: string): string {
  if (seconds === 0) return off
  if (seconds < 60) return `${seconds} s`
  if (seconds < 3600) return `${Math.round((seconds / 60) * 10) / 10} min`
  return `${Math.round((seconds / 3600) * 10) / 10} h`
}

export function AdaptiveSlowmodePage() {
  const { selectedGuildId, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady || !selectedGuildId) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }

  return <SlowmodeView key={selectedGuildId} guildId={selectedGuildId} />
}

function SlowmodeView({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const { channels, modules, syncModule, disableModule } = useGuildContext()
  const [searchParams, setSearchParams] = useSearchParams()
  /** `null` tant que la configuration n'est pas lue. */
  const [configs, setConfigs] = useState<ChannelConfigs | null>(null)

  useEffect(() => {
    let cancelled = false
    void getAdaptiveSlowmodeConfig(guildId).then((cfg) => {
      if (!cancelled) setConfigs(cfg?.channels ?? {})
    })
    return () => {
      cancelled = true
    }
  }, [guildId])

  const textChannels = channels.filter(
    (c) => c.type === CHANNEL_TYPES.TEXT || c.type === CHANNEL_TYPES.ANNOUNCEMENT
  )
  const used = Object.keys(configs ?? {})
  const available = textChannels.filter((c) => !used.includes(c.id))
  const channelName = (id: string) => textChannels.find((c) => c.id === id)?.name ?? id

  const open = (id: string | null) => setSearchParams(id ? { item: id } : {})

  /** Met à jour la liste, puis le statut montré dans l'en-tête et la barre latérale. */
  const apply = (next: ChannelConfigs) => {
    setConfigs(next)
    syncModule(MODULE_ID, { ...(modules[MODULE_ID] as ModuleConfig | undefined), channels: next })
  }

  const save = async (channelId: string, config: ChannelSlowmodeConfig) => {
    logger.event(`module:${MODULE_ID}`, "Save channel", { channelId, config })
    try {
      await upsertSlowmodeChannel(guildId, channelId, config)
      apply({ ...configs, [channelId]: config })
      toast.success(t("modules.saved"))
      logger.success(`module:${MODULE_ID}`, "Channel saved")
      return true
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Channel save failed", e)
      handleSaveError(e, { title: t("modules.saveError") })
      return false
    }
  }

  const remove = async (channelId: string) => {
    logger.event(`module:${MODULE_ID}`, "Delete channel", { channelId })
    try {
      await deleteSlowmodeChannel(guildId, channelId)
      const next = { ...configs }
      delete next[channelId]
      apply(next)
      toast.success(t(`${K}.channelRemoved`))
      logger.success(`module:${MODULE_ID}`, "Channel deleted")
      open(null)
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Delete failed", e)
      handleSaveError(e, { title: t("modules.saveError") })
    }
  }

  const reset = async () => {
    await disableModule(MODULE_ID)
    setConfigs({})
  }

  const openId = searchParams.get("item")
  const source = openId ? (configs?.[openId] ?? null) : null

  if (configs && openId && (source || (openId === NEW && available.length > 0))) {
    return (
      <ChannelEditorPage
        key={openId}
        channelId={source ? openId : null}
        source={source}
        channelName={source ? channelName(openId) : ""}
        available={available}
        onSave={save}
        onRemove={remove}
        onClose={() => open(null)}
      />
    )
  }

  const add = () => open(NEW)
  const addLabel = t(`${K}.addChannel`)
  const full = available.length === 0

  return (
    <ModulePage
      moduleId={MODULE_ID}
      loading={!configs}
      onReset={reset}
    >
      <Section
        title={t(`${K}.listTitle`)}
        action={used.length > 0 && <Action label={addLabel} icon={AddIcon} onClick={add} disabled={full} />}
      >
        {used.length === 0 ? (
          <EmptyState
            icon={GaugeIcon}
            title={t(`${K}.empty`)}
            action={<Action label={addLabel} icon={AddIcon} onClick={add} disabled={full} />}
          />
        ) : (
          used.map((id) => {
            const config = (configs ?? {})[id]
            return (
              <ItemRow
                key={id}
                title={`# ${channelName(id)}`}
                description={t(`${K}.summary`, {
                  min: formatDelay(config.min_delay, t(`${K}.delayOff`)),
                  max: formatDelay(config.max_delay, t(`${K}.delayOff`)),
                  sensitivity: t(`${K}.sensitivity_${config.sensitivity}`).toLowerCase(),
                })}
                onOpen={() => open(id)}
              />
            )
          })
        )}
      </Section>
    </ModulePage>
  )
}

// ─── Édition d'un salon ───────────────────────────────────────────────────────

interface ChannelEditorPageProps {
  /** `null` = nouveau salon. */
  channelId: string | null
  source: ChannelSlowmodeConfig | null
  channelName: string
  /** Salons pas encore configurés. */
  available: Channel[]
  onSave: (channelId: string, config: ChannelSlowmodeConfig) => Promise<boolean>
  onRemove: (channelId: string) => Promise<void>
  onClose: () => void
}

function ChannelEditorPage({
  channelId,
  source,
  channelName,
  available,
  onSave,
  onRemove,
  onClose,
}: ChannelEditorPageProps) {
  const { t } = useTranslation()
  const saved: ChannelSlowmodeConfig = source ?? { min_delay: 0, max_delay: 30, sensitivity: "medium" }
  const [draft, setDraft] = useState(saved)
  const [picked, setPicked] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const patch = (changes: Partial<ChannelSlowmodeConfig>) => setDraft((prev) => ({ ...prev, ...changes }))
  const error = delayError(draft)
  const dirty =
    !Object.is(draft.min_delay, saved.min_delay) ||
    !Object.is(draft.max_delay, saved.max_delay) ||
    draft.sensitivity !== saved.sensitivity

  const save = async () => {
    const target = channelId ?? picked
    if (!target) return
    if (error) {
      toast.error(t(error.key))
      return
    }
    setSaving(true)
    const ok = await onSave(target, draft)
    setSaving(false)
    if (ok && !channelId) onClose()
  }

  // « saving » levé pendant la suppression : un brouillon modifié ne doit pas
  // retenir le retour à la liste.
  const remove = async (id: string) => {
    setSaving(true)
    await onRemove(id)
    setSaving(false)
  }

  return (
    <SettingsPage
      title={channelId ? `# ${channelName}` : t(`${K}.addChannelTitle`)}
      back={{ label: t(`${K}.name`), onClick: onClose }}
      primary={
        channelId
          ? undefined
          : { label: t(`${K}.add`), onClick: () => void save(), pending: saving, disabled: !picked || error !== null }
      }
      form={channelId ? { dirty, saving, onSave: save, onDiscard: () => setDraft(saved) } : undefined}
    >
      <Section>
        {!channelId && (
          <ChannelRow
            label={t(`${K}.channel`)}
            value={picked}
            onChange={setPicked}
            channels={available}
            placeholder={t("modules.selectChannel")}
          />
        )}
        <DurationRow
          label={t(`${K}.delayMin`)}
          error={error?.field === "min" ? t(error.key) : undefined}
          value={draft.min_delay}
          onChange={(min_delay) => patch({ min_delay })}
        />
        <DurationRow
          label={t(`${K}.delayMax`)}
          error={error?.field === "max" ? t(error.key) : undefined}
          value={draft.max_delay}
          onChange={(max_delay) => patch({ max_delay })}
        />
        <ChoiceRow
          label={t(`${K}.sensitivity`)}
          description={t(`${K}.sensitivity_${draft.sensitivity}_desc`)}
          value={draft.sensitivity}
          onChange={(sensitivity) => patch({ sensitivity })}
          options={SENSITIVITIES.map((s) => ({ value: s, label: t(`${K}.sensitivity_${s}`) }))}
        />
      </Section>
      {channelId && (
        <Section>
          <DangerRow
            label={t(`${K}.removeTitle`)}
            action={t(`${K}.delete`)}
            confirm={{
              title: t(`${K}.confirmDeleteTitle`),
              description: t(`${K}.confirmDeleteDescription`, { channel: channelName }),
            }}
            onConfirm={() => remove(channelId)}
          />
        </Section>
      )}
    </SettingsPage>
  )
}
