import { useTranslation } from "react-i18next"

import {
  Action,
  ChannelRow,
  ChoiceRow,
  ColorRow,
  DangerRow,
  DiscordMessageRow,
  EmptyState,
  ItemRow,
  LinkRow,
  PreviewRow,
  Section,
  Status,
  TextRow,
} from "@/components/kit"
import { AddIcon, TicketIcon } from "@/components/kit/icons"
import { OpeningHours } from "@/components/tickets/config/opening-hours"
import { PanelPreview } from "@/components/tickets/panel-preview"
import type { TicketsDraft } from "@/hooks/useTicketsConfig"
import { hexToInt, intToHex } from "@/lib/color"
import { PANEL_LOOK_FIELDS, accentToHex, categoryFieldKey, panelCategoryCap, panelChannels, panelFieldKey } from "@/lib/tickets"
import { TICKET_PANEL_STYLES, TICKET_TEXT_LIMITS } from "@/types/api"
import type { Channel, TicketPanel } from "@/types/api"

export interface PanelViewProps {
  config: TicketsDraft
  panel: TicketPanel
  channels: Channel[]
  guildId: string
  /** Ouvre une catégorie, ou l'apparence du panneau. */
  onOpen: (target: { category?: string; view?: string }) => void
  onRemoved: () => void
}

/** Où il est publié, et ce qu'il propose. */
export function PanelView({ config, panel, channels, onOpen, onRemoved }: PanelViewProps) {
  const { t } = useTranslation()
  const { errors, openCounts } = config
  const err = (field: string) => errors[panelFieldKey(panel.id, field)]
  const customized = panel.title !== null || panel.description !== null || panel.accent_color !== null
  const hasOpen = panel.categories.reduce((n, c) => n + (openCounts[c.id] ?? 0), 0)

  return (
    <>
      <Section title={t("modules.tickets.panel.publication")}>
        <TextRow
          label={t("modules.tickets.panel.name")}
          value={panel.name}
          onChange={(name) => config.patchPanel(panel.id, { name })}
          maxLength={TICKET_TEXT_LIMITS.name}
          error={err("name")}
        />
        <ChannelRow
          label={t("modules.tickets.panel.channel")}
          description={panel.channel_id ? undefined : t("modules.tickets.panel.channelDescription")}
          value={panel.channel_id}
          onChange={(channel_id) => config.patchPanel(panel.id, { channel_id })}
          channels={panelChannels(channels)}
          placeholder={t("modules.tickets.panel.noChannel")}
          optional
          error={err("channel_id")}
        />
        <LinkRow
          label={t("modules.tickets.panel.look")}
          value={t(`modules.tickets.${customized ? "customized" : "byDefault"}`)}
          error={PANEL_LOOK_FIELDS.some((f) => err(f)) ? t("modules.tickets.toFix") : undefined}
          onClick={() => onOpen({ view: "look" })}
        />
      </Section>

      <CategoryListSection
        config={config}
        panel={panel}
        description={t("modules.tickets.panel.categoriesDescription")}
        empty={t("modules.tickets.panel.noCategories")}
        onOpen={onOpen}
      />

      <OpeningHours value={panel.schedule} onChange={(schedule) => config.patchPanel(panel.id, { schedule })} />

      <Section>
        <DangerRow
          label={t("modules.tickets.panel.delete")}
          action={t("modules.tickets.category.delete")}
          confirm={{
            title: t("modules.tickets.category.confirmDeleteTitle", { name: panel.name }),
            description:
              hasOpen > 0
                ? t("modules.tickets.panel.confirmDeleteOpen", { count: hasOpen })
                : t("modules.tickets.panel.confirmDelete"),
          }}
          onConfirm={() => {
            config.removePanel(panel.id)
            onRemoved()
          }}
        />
      </Section>
    </>
  )
}

interface CategoryListSectionProps extends Pick<PanelViewProps, "config" | "panel" | "onOpen"> {
  description: string
  /** Ce qu'une première catégorie débloque. */
  empty: string
}

/** Les catégories d'un panneau, ou des tickets par MP. */
export function CategoryListSection({ config, panel, description, empty, onOpen }: CategoryListSectionProps) {
  const { t } = useTranslation()
  const { errors, limits, openCounts } = config
  const cap = panelCategoryCap(limits, panel.style)
  const full = panel.categories.length >= cap
  const add = () => onOpen({ category: config.addCategory(panel) })

  return (
    <Section
      title={t("modules.tickets.panel.categories")}
      description={
        errors[panelFieldKey(panel.id, "categories")] ??
        (full ? t("modules.tickets.panel.categoryCapReached", { max: cap }) : description)
      }
      action={
        panel.categories.length > 0 && (
          <Action label={t("modules.tickets.add")} icon={AddIcon} onClick={add} disabled={full} />
        )
      }
    >
      {panel.categories.length === 0 ? (
        <EmptyState
          icon={TicketIcon}
          title={t("modules.tickets.panel.noCategoriesTitle")}
          description={empty}
          action={<Action label={t("modules.tickets.panel.addCategory")} icon={AddIcon} onClick={add} />}
        />
      ) : (
        panel.categories.map((c) => {
          const prefix = categoryFieldKey(panel.id, c.id, "")
          const open = openCounts[c.id] ?? 0
          return (
            <ItemRow
              key={c.id}
              icon={TicketIcon}
              emoji={c.emoji}
              title={c.name || t("modules.tickets.category.untitled")}
              description={open > 0 ? t("modules.tickets.category.openTickets", { count: open }) : undefined}
              tag={
                Object.keys(errors).some((k) => k.startsWith(prefix)) && (
                  <Status tone="danger" label={t("modules.tickets.toFix")} />
                )
              }
              enabled={c.enabled}
              onEnabledChange={(enabled) => config.patchCategory(panel.id, c.id, { enabled })}
              onOpen={() => onOpen({ category: c.id })}
            />
          )
        })
      )}
    </Section>
  )
}

/** Le message publié dans Discord, avec son aperçu. */
export function PanelLookView({ config, panel, guildId }: Pick<PanelViewProps, "config" | "panel" | "guildId">) {
  const { t } = useTranslation()
  const err = (field: string) => config.errors[panelFieldKey(panel.id, field)]
  const patch = (changes: Partial<TicketPanel>) => config.patchPanel(panel.id, changes)

  return (
    <>
      <Section title={t("modules.tickets.preview")}>
        <PreviewRow accent={accentToHex(panel.accent_color)}>
          <PanelPreview
            panel={panel}
            title={panel.title ?? t("modules.tickets.panel.default_title")}
            description={panel.description ?? t("modules.tickets.panel.default_description")}
            placeholder={panel.placeholder ?? t("modules.tickets.panel.default_placeholder")}
          />
        </PreviewRow>
      </Section>
      <Section title={t("modules.tickets.panel.texts")} description={t("modules.tickets.leaveEmptyForDefault")}>
        <TextRow
          label={t("modules.tickets.panel.title")}
          value={panel.title ?? ""}
          onChange={(v) => patch({ title: v || null })}
          placeholder={t("modules.tickets.panel.default_title")}
          maxLength={TICKET_TEXT_LIMITS.title}
          error={err("title")}
        />
        {panel.style === "select" && (
          <TextRow
            label={t("modules.tickets.panel.placeholder")}
            value={panel.placeholder ?? ""}
            onChange={(v) => patch({ placeholder: v || null })}
            placeholder={t("modules.tickets.panel.default_placeholder")}
            maxLength={TICKET_TEXT_LIMITS.placeholder}
            error={err("placeholder")}
          />
        )}
        <DiscordMessageRow
          label={t("modules.tickets.panel.description")}
          value={panel.description ?? ""}
          onChange={(v) => patch({ description: v || null })}
          placeholder={t("modules.tickets.panel.default_description")}
          maxLength={TICKET_TEXT_LIMITS.description}
          guildId={guildId}
          error={err("description")}
        />
      </Section>
      <Section>
        <ChoiceRow
          label={t("modules.tickets.panel.style")}
          description={t("modules.tickets.panel.styleDescription")}
          value={panel.style}
          onChange={(style) => patch({ style })}
          options={TICKET_PANEL_STYLES.map((s) => ({ value: s, label: t(`modules.tickets.panel.styles.${s}`) }))}
          error={err("style")}
        />
        <ColorRow
          label={t("modules.tickets.panel.accentColor")}
          value={panel.accent_color === null ? null : intToHex(panel.accent_color)}
          onChange={(v) => patch({ accent_color: v === null ? null : hexToInt(v) })}
          defaultColor={accentToHex(null)}
          error={err("accent_color")}
        />
      </Section>
    </>
  )
}