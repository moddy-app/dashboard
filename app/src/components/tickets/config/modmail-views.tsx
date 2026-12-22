import { useTranslation } from "react-i18next"

import {
  ChannelRow,
  ColorRow,
  DiscordMessageRow,
  LinkRow,
  PreviewRow,
  Section,
  SwitchRow,
  TextRow,
} from "@/components/kit"
import { CategoryListSection, type PanelViewProps } from "@/components/tickets/config/panel-views"
import { PanelPreview } from "@/components/tickets/panel-preview"
import { hexToInt, intToHex } from "@/lib/color"
import { MODMAIL_CONTACT_FIELDS, accentToHex, panelChannels, panelFieldKey } from "@/lib/tickets"
import { TICKET_TEXT_LIMITS } from "@/types/api"
import type { TicketPanel } from "@/types/api"

type ModmailViewProps = Pick<PanelViewProps, "config" | "channels" | "onOpen">

/** Les membres écrivent à Moddy : l'activer, puis les sujets proposés. */
export function ModmailView({ config, channels, onOpen }: ModmailViewProps) {
  const { t } = useTranslation()
  const { errors, saved } = config
  const { modmail } = config.draft
  const channel = channels.find((c) => c.id === modmail.channel_id)

  return (
    <>
      <Section>
        <SwitchRow
          label={t("modules.tickets.modmail.enable")}
          // Couper ne ferme rien : à dire au moment où l'on coupe.
          description={!modmail.enabled && saved?.modmail.enabled ? t("modules.tickets.modmail.turningOff") : undefined}
          value={modmail.enabled}
          onChange={(enabled) => config.patchPanel(modmail.id, { enabled })}
          error={errors[panelFieldKey(modmail.id, "enabled")]}
        />
        <LinkRow
          label={t("modules.tickets.modmail.contact")}
          description={t("modules.tickets.modmail.contactDescription")}
          value={
            modmail.channel_id
              ? channel
                ? `# ${channel.name}`
                : undefined
              : t("modules.tickets.modmail.noContact")
          }
          error={
            MODMAIL_CONTACT_FIELDS.some((f) => errors[panelFieldKey(modmail.id, f)])
              ? t("modules.tickets.toFix")
              : undefined
          }
          onClick={() => onOpen({ view: "look" })}
        />
      </Section>
      <CategoryListSection
        config={config}
        panel={modmail}
        description={t("modules.tickets.modmail.categoriesDescription")}
        empty={t("modules.tickets.modmail.noCategories")}
        onOpen={onOpen}
      />
    </>
  )
}

/** Le message facultatif dont le bouton ouvre la conversation avec Moddy. */
export function ModmailContactView({ config, channels, guildId }: Pick<PanelViewProps, "config" | "channels" | "guildId">) {
  const { t } = useTranslation()
  const { modmail } = config.draft
  const err = (field: string) => config.errors[panelFieldKey(modmail.id, field)]
  const patch = (changes: Partial<TicketPanel>) => config.patchPanel(modmail.id, changes)

  return (
    <>
      <Section>
        <ChannelRow
          label={t("modules.tickets.panel.channel")}
          description={modmail.channel_id ? undefined : t("modules.tickets.modmail.channelDescription")}
          value={modmail.channel_id}
          onChange={(channel_id) => patch({ channel_id })}
          channels={panelChannels(channels)}
          placeholder={t("modules.tickets.panel.noChannel")}
          optional
          error={err("channel_id")}
        />
      </Section>
      {/* Sans salon, rien n'est publié : ses textes n'auraient aucun effet. */}
      {modmail.channel_id && (
        <>
          <Section title={t("modules.tickets.preview")}>
            <PreviewRow accent={accentToHex(modmail.accent_color)}>
              <PanelPreview
                panel={modmail}
                title={modmail.title ?? t("modules.tickets.modmail.default_title")}
                description={modmail.description ?? t("modules.tickets.modmail.default_description")}
                button={t("modules.tickets.modmail.default_button")}
              />
            </PreviewRow>
          </Section>
          <Section title={t("modules.tickets.panel.look")} description={t("modules.tickets.leaveEmptyForDefault")}>
            <TextRow
              label={t("modules.tickets.panel.title")}
              value={modmail.title ?? ""}
              onChange={(v) => patch({ title: v || null })}
              placeholder={t("modules.tickets.modmail.default_title")}
              maxLength={TICKET_TEXT_LIMITS.title}
              error={err("title")}
            />
            <DiscordMessageRow
              label={t("modules.tickets.panel.description")}
              value={modmail.description ?? ""}
              onChange={(v) => patch({ description: v || null })}
              placeholder={t("modules.tickets.modmail.default_description")}
              maxLength={TICKET_TEXT_LIMITS.description}
              guildId={guildId}
              error={err("description")}
            />
            <ColorRow
              label={t("modules.tickets.panel.accentColor")}
              value={modmail.accent_color === null ? null : intToHex(modmail.accent_color)}
              onChange={(v) => patch({ accent_color: v === null ? null : hexToInt(v) })}
              defaultColor={accentToHex(null)}
              error={err("accent_color")}
            />
          </Section>
        </>
      )}
    </>
  )
}
