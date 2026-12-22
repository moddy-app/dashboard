import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ChannelRow, NumberRow, Section, SelectRow, SwitchRow } from "@/components/kit"
import type { TicketsDraft } from "@/hooks/useTicketsConfig"
import { panelChannels, retentionShrinks, settingsFieldKey } from "@/lib/tickets"
import { TICKET_RETENTION_PRESETS, TICKET_RETENTION_RANGE } from "@/types/api"
import type { Channel } from "@/types/api"

const CUSTOM = "custom"
const isPreset = (days: number) => (TICKET_RETENTION_PRESETS as readonly number[]).includes(days)

export function ArchiveSettings({ config, channels }: { config: TicketsDraft; channels: Channel[] }) {
  const { t } = useTranslation()
  const { settings } = config.draft
  const days = settings.transcript_retention_days
  const [custom, setCustom] = useState(() => !isPreset(days))
  const showCustom = custom || !isPreset(days)
  const shrinks =
    config.saved !== null && retentionShrinks(config.saved.settings.transcript_retention_days, days)
  const warning = shrinks ? t("modules.tickets.settings.retentionWarning", { count: days }) : undefined
  const invalid = config.errors[settingsFieldKey("transcript_retention_days")]

  return (
    <>
      <Section>
        <SwitchRow
          label={t("modules.tickets.settings.transcripts")}
          description={t("modules.tickets.settings.transcriptsDescription")}
          value={settings.transcripts_enabled}
          onChange={(transcripts_enabled) => config.patchSettings({ transcripts_enabled })}
        />
        {settings.transcripts_enabled && (
          <SelectRow
            label={t("modules.tickets.settings.retention")}
            value={showCustom ? CUSTOM : String(days)}
            onChange={(v) => {
              setCustom(v === CUSTOM)
              if (v !== CUSTOM) config.patchSettings({ transcript_retention_days: Number(v) })
            }}
            options={[
              ...TICKET_RETENTION_PRESETS.map((d) => ({
                value: String(d),
                label:
                  d === 0
                    ? t("modules.tickets.settings.retentionUnlimited")
                    : t("modules.tickets.settings.retentionDays", { count: d }),
              })),
              { value: CUSTOM, label: t("modules.tickets.settings.retentionCustom") },
            ]}
            error={showCustom ? undefined : (invalid ?? warning)}
          />
        )}
        {settings.transcripts_enabled && showCustom && (
          <NumberRow
            label={t("modules.tickets.settings.retentionCustomLabel")}
            value={days}
            onChange={(transcript_retention_days) => config.patchSettings({ transcript_retention_days })}
            min={TICKET_RETENTION_RANGE.min}
            max={TICKET_RETENTION_RANGE.max}
            unit={t("modules.tickets.settings.days")}
            error={invalid ?? warning}
          />
        )}
      </Section>
      <Section>
        <ChannelRow
          label={t("modules.tickets.settings.logChannel")}
          description={t("modules.tickets.settings.logChannelDescription")}
          value={settings.log_channel_id}
          onChange={(log_channel_id) => config.patchSettings({ log_channel_id })}
          channels={panelChannels(channels)}
          placeholder={t("modules.tickets.settings.noLogChannel")}
          optional
          error={config.errors[settingsFieldKey("log_channel_id")]}
        />
      </Section>
    </>
  )
}

export function ClosingSettings({ config }: { config: TicketsDraft }) {
  const { t } = useTranslation()
  const { settings } = config.draft
  return (
    <Section>
      <SwitchRow
        label={t("modules.tickets.settings.rating")}
        description={t("modules.tickets.settings.ratingDescription")}
        value={settings.rating_enabled}
        onChange={(rating_enabled) => config.patchSettings({ rating_enabled })}
      />
      <SwitchRow
        label={t("modules.tickets.settings.closureDetection")}
        description={t("modules.tickets.settings.closureDetectionDescription")}
        value={settings.closure_detection_enabled}
        onChange={(closure_detection_enabled) => config.patchSettings({ closure_detection_enabled })}
      />
      <SwitchRow
        label={t("modules.tickets.settings.keepChannelOnClose")}
        description={t("modules.tickets.settings.keepChannelOnCloseDescription")}
        value={settings.keep_channel_on_close}
        onChange={(keep_channel_on_close) => config.patchSettings({ keep_channel_on_close })}
      />
    </Section>
  )
}
