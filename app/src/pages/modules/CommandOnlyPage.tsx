import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { ChannelsRow, ModulePage, Notice, RolesRow, Section, SwitchRow } from "@/components/kit"
import { useGuildContext } from "@/contexts/GuildContext"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import type { CommandOnlyConfig } from "@/types/api"

const MODULE_ID = "command_only"
/** Mêmes plafonds que le bot (`core/commandonly/rules.py`). */
const MAX_CHANNELS = 25
const MAX_ROLES = 25

function read(config: CommandOnlyConfig | undefined): Required<CommandOnlyConfig> {
  const ids = (v: unknown) => (Array.isArray(v) ? v.map(String) : [])
  return {
    channel_ids: ids(config?.channel_ids),
    exempt_role_ids: ids(config?.exempt_role_ids),
    warning: config?.warning !== false,
    delete_bots: config?.delete_bots === true,
  }
}

export function CommandOnlyPage() {
  const { selectedGuildId, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }

  return <CommandOnlyForm key={selectedGuildId} />
}

function CommandOnlyForm() {
  const { t } = useTranslation()
  const { modules, updateModule, disableModule } = useGuildContext()
  const saved = read(modules[MODULE_ID] as CommandOnlyConfig | undefined)

  /** `null` tant que rien n'est modifié : la page suit alors la config enregistrée. */
  const [edited, setEdited] = useState<Required<CommandOnlyConfig> | null>(null)
  const [saving, setSaving] = useState(false)
  const draft = edited ?? saved
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const patch = (changes: Partial<CommandOnlyConfig>) => setEdited({ ...draft, ...changes })

  const save = async () => {
    setSaving(true)
    try {
      // Sans salon, la config reste : le module s'affiche « À compléter ».
      await updateModule(MODULE_ID, { ...draft })
      toast.success(t("modules.saved"))
      setEdited(null)
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Save failed", e)
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    await disableModule(MODULE_ID)
    setEdited(null)
  }

  // Rien à signaler sur un module jamais touché.
  const incomplete = draft.channel_ids.length === 0 && (dirty || Boolean(modules[MODULE_ID]))

  return (
    <ModulePage
      moduleId={MODULE_ID}
      notice={incomplete && <Notice tone="warning" title={t("modules.command_only.needsChannel")} />}
      onReset={reset}
      form={{ dirty, saving, onSave: save, onDiscard: () => setEdited(null) }}
    >
      <Section title={t("modules.command_only.channelsTitle")}>
        <ChannelsRow
          label={t("modules.command_only.channels")}
          description={t("modules.command_only.channelsHint")}
          value={draft.channel_ids}
          onChange={(v) => patch({ channel_ids: v })}
          types={["text", "announcement", "voice"]}
          max={MAX_CHANNELS}
          placeholder={t("modules.command_only.addChannel")}
        />
        <RolesRow
          label={t("modules.command_only.roles")}
          description={t("modules.command_only.rolesHint")}
          value={draft.exempt_role_ids}
          onChange={(v) => patch({ exempt_role_ids: v })}
          includeManaged
          max={MAX_ROLES}
          placeholder={t("modules.command_only.addRole")}
        />
      </Section>
      <Section title={t("modules.command_only.optionsTitle")}>
        <SwitchRow
          label={t("modules.command_only.warning")}
          description={t("modules.command_only.warningHint")}
          value={draft.warning}
          onChange={(v) => patch({ warning: v })}
        />
        <SwitchRow
          label={t("modules.command_only.bots")}
          description={t("modules.command_only.botsHint")}
          value={draft.delete_bots}
          onChange={(v) => patch({ delete_bots: v })}
        />
      </Section>
    </ModulePage>
  )
}