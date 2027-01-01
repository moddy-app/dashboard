import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import {
  Action,
  ConfirmDialog,
  EmptyState,
  ItemRow,
  LinkRow,
  ModulePage,
  Notice,
  Section,
  SettingsPage,
  Status,
} from "@/components/kit"
import { AddIcon, TicketIcon } from "@/components/kit/icons"
import {
  CategoryAccess,
  CategoryChannel,
  CategoryFollowUp,
  CategoryHandling,
  CategoryHome,
  CategoryMessages,
  CategoryRole,
  CategoryTeam,
} from "@/components/tickets/config/category-views"
import { ModmailContactView, ModmailView } from "@/components/tickets/config/modmail-views"
import { PanelLookView, PanelView } from "@/components/tickets/config/panel-views"
import { ArchiveSettings, ClosingSettings } from "@/components/tickets/config/settings-views"
import { useGuildContext } from "@/contexts/GuildContext"
import type { TicketsServer } from "@/hooks/useStaffServer"
import { useTicketsConfig } from "@/hooks/useTicketsConfig"
import {
  CATEGORY_VIEW_FIELDS,
  MODMAIL_CONTACT_FIELDS,
  PANEL_LOOK_FIELDS,
  allPanels,
  canAddPanel,
  categoryFieldKey,
  isModmail,
  panelFieldKey,
  retentionShrinks,
  type CategoryView,
} from "@/lib/tickets"

const MODULE_ID = "tickets"

export function TicketsPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData, selectedGuildId } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady || !selectedGuildId) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }
  return <TicketsConfigPage key={selectedGuildId} guildId={selectedGuildId} />
}

/** Une sous-page de la configuration. */
type Target = { panel?: string; category?: string; view?: string; role?: string }

function TicketsConfigPage({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const { channels, roles: allRoles } = useGuildContext()
  const config = useTicketsConfig(guildId)
  const [params, setParams] = useSearchParams()
  const [confirmRetention, setConfirmRetention] = useState(false)

  const { draft, saved, errors, limits } = config
  const roles = allRoles.filter((r) => r.name !== "@everyone")
  const view = params.get("view")
  const panel = allPanels(draft).find((p) => p.id === params.get("panel"))
  const category = panel?.categories.find((c) => c.id === params.get("category"))
  const roleId = params.get("role")

  const go = (target: Target = {}, replace = false) =>
    setParams(Object.fromEntries(Object.entries(target).filter(([, v]) => v)) as Record<string, string>, { replace })

  /** Une erreur se corrige là où elle est : on y emmène directement. */
  const goToFirstError = () => {
    for (const p of allPanels(draft)) {
      for (const c of p.categories) {
        const has = (fields: string[]) => fields.some((f) => errors[categoryFieldKey(p.id, c.id, f)])
        const views = Object.entries(CATEGORY_VIEW_FIELDS) as [CategoryView, string[]][]
        const target = views.find(([, fields]) => has(fields))
        if (target) return go({ panel: p.id, category: c.id, view: target[0] })
        if (has(["name", "emoji", "button_style", "description"])) return go({ panel: p.id, category: c.id })
      }
      const lookFields = isModmail(p) ? MODMAIL_CONTACT_FIELDS : PANEL_LOOK_FIELDS
      if (lookFields.some((f) => errors[panelFieldKey(p.id, f)])) return go({ panel: p.id, view: "look" })
      if (Object.keys(errors).some((k) => k.startsWith(panelFieldKey(p.id, "")))) return go({ panel: p.id })
    }
    if (Object.keys(errors).some((k) => k.startsWith("settings."))) go({ view: "archives" })
  }

  const requestSave = () => {
    if (Object.keys(errors).length > 0) goToFirstError()
    else if (saved && retentionShrinks(saved.settings.transcript_retention_days, draft.settings.transcript_retention_days)) {
      // Raccourcir la conservation efface des conversations : jamais sans un oui.
      return setConfirmRetention(true)
    }
    return config.save()
  }

  const form = { dirty: config.dirty, saving: config.saving, onSave: requestSave, onDiscard: config.discard }

  const notice = config.conflict ? (
    <Notice
      tone="warning"
      title={t("modules.tickets.conflict.title")}
      action={{ label: t("modules.tickets.conflict.retry"), onClick: () => void config.save(), pending: config.saving }}
      onDismiss={config.dismissConflict}
    >
      {t("modules.tickets.conflict.description")}
    </Notice>
  ) : config.globalErrors.length > 0 ? (
    <Notice tone="danger" title={t("modules.tickets.validation.title")} items={config.globalErrors} />
  ) : config.feedback ? (
    <Notice
      tone={config.feedback.level === "error" ? "danger" : config.feedback.level}
      title={t(config.feedback.key, config.feedback.params)}
      items={config.feedback.problems.map((p) => t(p.key, p.params))}
      onDismiss={config.dismissFeedback}
    />
  ) : config.orphanCount > 0 && !panel && !view ? (
    <Notice tone="warning" title={t("modules.tickets.orphans.title", { count: config.orphanCount })}>
      {t("modules.tickets.orphans.description")}
    </Notice>
  ) : undefined

  const root = { label: t("modules.tickets.name"), onClick: () => go() }
  const page = { form, notice }
  /** L'équipe des panneaux est toujours sur ce serveur. */
  const here: TicketsServer = {
    remote: false,
    name: "",
    channels,
    roles,
    editable: true,
    gone: false,
    loading: false,
    failed: false,
    retry: () => {},
  }

  const content = () => {
    if (panel && category) {
      const at = { panel: panel.id, category: category.id }
      const staff = isModmail(panel) ? config.staff : here
      // Réglé là où est l'équipe : la page attend les listes de ce serveur.
      const remotePage = {
        ...page,
        loading: staff.loading,
        error: staff.failed ? t("modules.tickets.modmail.staffServerFailed", { server: staff.name }) : null,
        onRetry: staff.retry,
      }
      const locked = staff.editable
        ? null
        : {
            title: t(`modules.tickets.modmail.${staff.gone ? "goneTitle" : "lockedTitle"}`, { server: staff.name }),
            description: t(`modules.tickets.modmail.${staff.gone ? "goneDescription" : "lockedDescription"}`),
          }
      const props = {
        config,
        panel,
        category,
        roles,
        staff,
        guildId,
        onOpen: (target: Target) => go({ ...at, ...target }),
      }
      const name = category.name || t("modules.tickets.category.untitled")
      const toPanel = {
        label: isModmail(panel) ? t("modules.tickets.modmail.name") : panel.name || t("modules.tickets.panel.untitled"),
        onClick: () => go({ panel: panel.id }),
        parent: root,
      }
      const back = { label: name, onClick: () => go(at), parent: toPanel }

      if (view === "team" && roleId && roleId in category.permissions) {
        const toTeam = () => go({ ...at, view: "team" })
        return (
          <SettingsPage
            key={roleId}
            title={staff.roles.find((r) => r.id === roleId)?.name ?? t("modules.tickets.permissions.deletedRole")}
            back={{ label: t("modules.tickets.category.views.team"), onClick: toTeam, parent: back }}
            {...remotePage}
            locked={locked}
          >
            <CategoryRole {...props} roleId={roleId} onRemoved={toTeam} />
          </SettingsPage>
        )
      }

      const views = {
        access: CategoryAccess,
        team: CategoryTeam,
        channel: CategoryChannel,
        messages: CategoryMessages,
        followUp: CategoryFollowUp,
        handling: CategoryHandling,
      }
      if (view && view in views) {
        const View = views[view as CategoryView]
        const description: Partial<Record<CategoryView, string>> = {
          messages: t("modules.tickets.leaveEmptyForDefault"),
          followUp: t("modules.tickets.followUp.description"),
          access: staff.remote ? t("modules.tickets.modmail.membersSide") : undefined,
        }
        return (
          <SettingsPage
            key={view}
            title={t(`modules.tickets.category.views.${view}`)}
            description={description[view as CategoryView]}
            back={back}
            {...(view === "team" || view === "channel" ? remotePage : page)}
            locked={view === "team" ? locked : null}
          >
            <View {...props} />
          </SettingsPage>
        )
      }
      return (
        <SettingsPage
          key={category.id}
          title={name}
          back={toPanel}
          {...page}
        >
          <CategoryHome {...props} onRemoved={() => go({ panel: panel.id }, true)} />
        </SettingsPage>
      )
    }

    if (panel && isModmail(panel)) {
      const toModmail = { label: t("modules.tickets.modmail.name"), onClick: () => go({ panel: panel.id }), parent: root }
      return view === "look" ? (
        <SettingsPage key="contact" title={t("modules.tickets.modmail.contact")} back={toModmail} {...page}>
          <ModmailContactView config={config} channels={channels} guildId={guildId} />
        </SettingsPage>
      ) : (
        <SettingsPage
          key={panel.id}
          title={t("modules.tickets.modmail.name")}
          description={t("modules.tickets.modmail.description")}
          back={root}
          {...page}
        >
          <ModmailView config={config} channels={channels} onOpen={(target) => go({ panel: panel.id, ...target })} />
        </SettingsPage>
      )
    }

    if (panel) {
      const name = panel.name || t("modules.tickets.panel.untitled")
      return view === "look" ? (
        <SettingsPage
          key="look"
          title={t("modules.tickets.panel.look")}
          back={{ label: name, onClick: () => go({ panel: panel.id }), parent: root }}
          {...page}
        >
          <PanelLookView config={config} panel={panel} guildId={guildId} />
        </SettingsPage>
      ) : (
        <SettingsPage key={panel.id} title={name} back={root} {...page}>
          <PanelView
            config={config}
            panel={panel}
            channels={channels}
            guildId={guildId}
            onOpen={(target) => go({ panel: panel.id, ...target })}
            onRemoved={() => go({}, true)}
          />
        </SettingsPage>
      )
    }

    if (!config.loading && !config.loadError && (view === "archives" || view === "closing")) {
      return (
        <SettingsPage key={view} title={t(`modules.tickets.settings.${view}`)} back={root} {...page}>
          {view === "archives" ? (
            <ArchiveSettings config={config} channels={channels} />
          ) : (
            <ClosingSettings config={config} />
          )}
        </SettingsPage>
      )
    }

    const canAdd = canAddPanel(draft.panels, limits)
    const add = () => go({ panel: config.addPanel() })
    const { transcripts_enabled, transcript_retention_days: days } = draft.settings
    const archiveSummary = !transcripts_enabled
      ? t("modules.tickets.settings.archivesOff")
      : days === 0
        ? t("modules.tickets.settings.retentionUnlimited")
        : t("modules.tickets.settings.retentionDays", { count: days })
    const hasSettingsError = Object.keys(errors).some((k) => k.startsWith("settings."))

    return (
      <ModulePage
        moduleId={MODULE_ID}
        loading={config.loading}
        error={config.loadError}
        onRetry={config.retry}
        link={{ label: t("modules.tickets.seeTickets"), to: `/servers/${guildId}/tickets`, icon: TicketIcon }}
        onReset={config.disable}
        {...page}
      >
        <Section
          title={
            limits && draft.panels.length > 0
              ? t("modules.tickets.panelQuota", { count: draft.panels.length, max: limits.max_panels })
              : t("modules.tickets.tabs.settings")
          }
          action={
            draft.panels.length > 0 && (
              <Action label={t("modules.tickets.add")} icon={AddIcon} onClick={add} disabled={!canAdd} />
            )
          }
        >
          {draft.panels.length === 0 ? (
            <EmptyState
              icon={TicketIcon}
              title={t("modules.tickets.empty.title")}
              description={t("modules.tickets.empty.description")}
              action={<Action label={t("modules.tickets.addPanel")} icon={AddIcon} onClick={add} />}
            />
          ) : (
            draft.panels.map((p) => {
              const channel = channels.find((c) => c.id === p.channel_id)
              const broken = Object.keys(errors).some((k) => k.startsWith(`p:${p.id}.`))
              return (
                <ItemRow
                  key={p.id}
                  icon={TicketIcon}
                  title={p.name || t("modules.tickets.panel.untitled")}
                  description={[
                    channel ? `# ${channel.name}` : t("modules.tickets.panel.draft"),
                    t("modules.tickets.panel.categoryCount", { count: p.categories.length }),
                  ].join(" · ")}
                  tag={broken && <Status tone="danger" label={t("modules.tickets.toFix")} />}
                  enabled={p.enabled}
                  onEnabledChange={(enabled) => config.patchPanel(p.id, { enabled })}
                  onOpen={() => go({ panel: p.id })}
                />
              )
            })
          )}
        </Section>
        <Section>
          <LinkRow
            label={t("modules.tickets.modmail.name")}
            description={t("modules.tickets.modmail.linkDescription")}
            value={
              draft.modmail.enabled
                ? t("modules.tickets.panel.categoryCount", { count: draft.modmail.categories.length })
                : t("modules.tickets.modmail.off")
            }
            error={
              config.staff.gone || Object.keys(errors).some((k) => k.startsWith(panelFieldKey(draft.modmail.id, "")))
                ? t("modules.tickets.toFix")
                : undefined
            }
            onClick={() => go({ panel: draft.modmail.id })}
          />
        </Section>
        {/* Personne ne peut ouvrir de ticket : archives et fermeture n'ont encore rien à régler. */}
        {(draft.panels.length > 0 || draft.modmail.enabled) && (
          <Section title={t("modules.tickets.closingTitle")}>
            <LinkRow
              label={t("modules.tickets.settings.archives")}
              value={archiveSummary}
              error={hasSettingsError ? t("modules.tickets.toFix") : undefined}
              onClick={() => go({ view: "archives" })}
            />
            <LinkRow
              label={t("modules.tickets.settings.closing")}
              value={t(`modules.tickets.settings.rating${draft.settings.rating_enabled ? "On" : "Off"}`)}
              onClick={() => go({ view: "closing" })}
            />
          </Section>
        )}
      </ModulePage>
    )
  }

  return (
    <>
      {content()}
      <ConfirmDialog
        open={confirmRetention}
        onOpenChange={setConfirmRetention}
        title={t("modules.tickets.settings.confirmRetentionTitle")}
        description={t("modules.tickets.settings.confirmRetentionDescription", {
          days: draft.settings.transcript_retention_days,
        })}
        action={t("modules.tickets.settings.confirmRetentionAction")}
        onConfirm={config.save}
      />
    </>
  )
}
