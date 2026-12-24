import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ChannelsRow,
  ChecksRow,
  LinkRow,
  ModulePage,
  Notice,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  SwitchRow,
} from "@/components/kit"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import {
  buildLogsBody,
  categoryDescription,
  categoryLabel,
  categoryOf,
  diagnosticNotices,
  emptyLogsConfig,
  eventLabel,
  isSameLogsConfig,
  linkedChannelIds,
  logsDestinationChannels,
  mapLogsError,
  validateLogsBody,
} from "@/lib/logs"
import type { LogsErrors, LogsIssue } from "@/lib/logs"
import { sanctionBlockedError } from "@/lib/sanctions"
import { deleteLogsConfig, getLogsCatalog, getLogsConfig, getLogsDiagnostics, saveLogsConfig } from "@/services/logs"
import { CHANNEL_TYPES } from "@/types/api"
import type { LogCategoryConfig, LogsCatalog, LogsConfig, LogsDiagnostics } from "@/types/api"

const MODULE_ID = "logs"
const DESTINATIONS = ["text", "announcement", "forum", "thread"] as const

/** Le formulaire attend les salons et les rôles du serveur. */
export function LogsPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData, selectedGuildId } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady || !selectedGuildId) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }
  return <LogsForm key={selectedGuildId} />
}

const NO_ERRORS: LogsErrors = {
  global: [],
  byPath: new Map(),
  categories: new Set(),
  channels: new Set(),
}

function LogsForm() {
  const [params, setParams] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, syncModule } = useGuildContext()
  const gates = useSanctionGates(selectedGuildId)

  const [catalog, setCatalog] = useState<LogsCatalog | null>(null)
  const [savedConfig, setSavedConfig] = useState<LogsConfig | null>(null)
  const [draft, setDraft] = useState<LogsConfig | null>(null)
  /** `false` tant que le serveur n'a jamais configuré le module (GET → 404). */
  const [isConfigured, setIsConfigured] = useState(false)
  const [diagnostics, setDiagnostics] = useState<LogsDiagnostics | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [errors, setErrors] = useState<LogsErrors>(NO_ERRORS)
  const [clientIssues, setClientIssues] = useState<LogsIssue[]>([])
  /**
   * Salons déliés lors de la dernière écriture. Leur webhook « Moddy Logs »
   * reste dans Discord : ni le bot ni le backend ne le suppriment, et le
   * dashboard n'a pas de jeton pour le faire — il le signale donc.
   */
  const [orphanWebhooks, setOrphanWebhooks] = useState<string[]>([])

  const destinations = useMemo(() => logsDestinationChannels(channels), [channels])
  const ignorableRoles = useMemo(
    () => roles.filter((r) => r.id !== selectedGuildId && r.name !== "@everyone"),
    [roles, selectedGuildId]
  )

  // ── Chargement ────────────────────────────────────────────────────────────

  const refreshDiagnostics = useCallback(async (guildId: string) => {
    try {
      setDiagnostics(await getLogsDiagnostics(guildId))
    } catch (e) {
      // Le diagnostic est un complément : son échec ne casse pas la page.
      logger.warn("module:logs", "Diagnostics unavailable", e)
      setDiagnostics(null)
    }
  }, [])

  useEffect(() => {
    if (!selectedGuildId) return
    let cancelled = false

    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const [loadedCatalog, loadedConfig] = await Promise.all([
          getLogsCatalog(selectedGuildId),
          getLogsConfig(selectedGuildId),
        ])
        if (cancelled) return
        // 404 = jamais configuré → formulaire vierge, ce n'est pas une erreur.
        const initial = loadedConfig ?? emptyLogsConfig()
        setCatalog(loadedCatalog)
        setIsConfigured(loadedConfig !== null)
        setSavedConfig(initial)
        setDraft(initial)
      } catch (e) {
        if (cancelled) return
        logger.error("module:logs", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    refreshDiagnostics(selectedGuildId)
    return () => {
      cancelled = true
    }
  }, [selectedGuildId, refreshDiagnostics, attempt])

  // ── Mutations du brouillon ────────────────────────────────────────────────

  const patch = useCallback((changes: Partial<LogsConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
  }, [])

  const patchCategory = useCallback(
    (categoryId: string, changes: Partial<LogCategoryConfig>) => {
      setDraft((prev) => {
        if (!prev) return prev
        const current = categoryOf(prev, categoryId)
        return {
          ...prev,
          categories: { ...prev.categories, [categoryId]: { ...current, ...changes } },
        }
      })
      setErrors((prev) => {
        if (!prev.categories.has(categoryId)) return prev
        const next = new Set(prev.categories)
        next.delete(categoryId)
        return { ...prev, categories: next }
      })
    },
    []
  )

  const isDirty = Boolean(
    catalog && savedConfig && draft && !isSameLogsConfig(savedConfig, draft, catalog)
  )

  // ── Sauvegarde ────────────────────────────────────────────────────────────

  const handleSave = useCallback(async () => {
    if (!selectedGuildId || !draft || !catalog || !savedConfig) return

    const body = buildLogsBody(draft, catalog)

    // Miroir des règles du backend : le 422 est le filet, pas l'UX.
    const issues = validateLogsBody(body, catalog)
    if (issues.length > 0) {
      setClientIssues(issues)
      setErrors(NO_ERRORS)
      toast.error(t("modules.saveError"), { description: t(issues[0].key, issues[0].params) })
      return
    }

    // Sous sanction, activer un module *jamais configuré* est refusé. On le dit
    // ici plutôt que d'attendre le 403 — le message est le même.
    if (!isConfigured && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), {
        title: t("modules.saveError"),
      })
      return
    }

    logger.event("module:logs", "Save", {
      categories: Object.keys(body.categories).length,
    })
    setIsSaving(true)
    setClientIssues([])
    setErrors(NO_ERRORS)
    const before = linkedChannelIds(savedConfig)
    try {
      // ⚠️ La réponse fait foi : le backend a pu retirer des catégories sans
      // salon ni exclusion. Garder le brouillon ferait diverger l'écran de la base.
      const saved = await saveLogsConfig(selectedGuildId, body)
      setSavedConfig(saved)
      setDraft(saved)
      setIsConfigured(true)
      // La vue d'ensemble et la sidebar lisent `modules` du contexte.
      syncModule("logs", { ...saved })

      const after = linkedChannelIds(saved)
      setOrphanWebhooks(before.filter((id) => !after.includes(id)))

      // `enabled: false` après un enregistrement réussi = « rien ne sera
      // logué ». Sans ce retour, l'admin croit avoir configuré ses logs.
      if (saved.enabled) toast.success(t("modules.saved"))
      else toast.warning(t("modules.saved"), { description: t("modules.logs.savedButInactive") })

      logger.success("module:logs", "Saved", { enabled: saved.enabled })
      // Le diagnostic inspecte la config en base : il n'a de sens qu'après l'écriture.
      await refreshDiagnostics(selectedGuildId)
    } catch (e) {
      logger.error("module:logs", "Save failed", e)
      if (e instanceof ApiError && (e.status === 422 || e.status === 400)) {
        const mapped = mapLogsError(e, catalog)
        setErrors(mapped)
        toast.error(t("modules.saveError"), {
          description: mapped.global[0] ?? [...mapped.byPath.values()][0]?.[0] ?? e.message,
        })
        return
      }
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setIsSaving(false)
    }
  }, [
    selectedGuildId,
    draft,
    catalog,
    savedConfig,
    isConfigured,
    gates,
    syncModule,
    refreshDiagnostics,
    t,
  ])

  const handleDiscard = useCallback(() => {
    if (!savedConfig) return
    logger.event("module:logs", "Discard")
    setDraft(savedConfig)
    setErrors(NO_ERRORS)
    setClientIssues([])
  }, [savedConfig])

  /** Réinitialisation : `DELETE`, donc perte des exclusions et des ignorés. */
  const handleReset = useCallback(async () => {
    if (!selectedGuildId || !savedConfig) return
    logger.event("module:logs", "Reset")
    const before = linkedChannelIds(savedConfig)
    await deleteLogsConfig(selectedGuildId)
    const fresh = emptyLogsConfig()
    setSavedConfig(fresh)
    setDraft(fresh)
    setIsConfigured(false)
    setErrors(NO_ERRORS)
    setClientIssues([])
    setOrphanWebhooks(before)
    syncModule("logs", null)
    setDiagnostics(null)
    logger.success("module:logs", "Reset")
  }, [selectedGuildId, savedConfig, syncModule])

  // ── Rendu ─────────────────────────────────────────────────────────────────

  const ready = !isLoading && draft && catalog && savedConfig
  if (!ready) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!loadError} error={loadError} onRetry={() => setAttempt((n) => n + 1)}>
        {null}
      </ModulePage>
    )
  }

  const channelName = (id: string) => `#${channels.find((c) => c.id === id)?.name ?? id}`
  const diagnosed = diagnosticNotices(diagnostics)
  const refused = [...clientIssues.map((i) => t(i.key, i.params)), ...errors.global]
  const form = { dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }

  const notice =
    refused.length > 0 ? (
      <Notice tone="danger" title={t("modules.logs.errorsTitle")} items={refused} />
    ) : diagnosed.length > 0 ? (
      <Notice
        tone={diagnosed.some((n) => n.level === "error") ? "danger" : "warning"}
        title={t("modules.logs.diagnostics.title")}
        items={diagnosed.map((n) => t(n.key, { ...n.params, channel: channelName(n.channelId) }))}
      />
    ) : orphanWebhooks.length > 0 ? (
      <Notice title={t("modules.logs.orphanWebhookTitle")} onDismiss={() => setOrphanWebhooks([])}>
        {t("modules.logs.orphanWebhookDescription", { channels: orphanWebhooks.map(channelName).join(", ") })}
      </Notice>
    ) : undefined

  const ids = Object.keys(catalog.categories)
  const { limits } = catalog
  const go = (next: Record<string, string>, replace = false) => setParams(next, { replace })

  /* ---------------------------------------------------------- une catégorie */

  const open = params.get("category")
  if (open && catalog.categories[open]) {
    const category = categoryOf(draft, open)
    const { events, unimplemented } = catalog.categories[open]
    const disabled = new Set(category.disabled_events)
    const allOn = disabled.size === 0
    const inForum = category.channel_ids.some(
      (id) => channels.find((c) => c.id === id)?.type === CHANNEL_TYPES.FORUM
    )
    const error = [
      ...(errors.byPath.get(`categories.${open}.channel_ids`) ?? []),
      ...(errors.byPath.get(`categories.${open}.disabled_events`) ?? []),
    ].join(" ")

    return (
      <SettingsPage
        key={open}
        title={categoryLabel(open)}
        description={categoryDescription(open) ?? undefined}
        back={{ label: t("modules.logs.name"), onClick: () => go({}) }}
        form={form}
        notice={notice}
      >
        <Section>
          <ChannelsRow
            label={t("modules.logs.sendTo")}
            description={inForum ? t("modules.logs.forumHint", { post: categoryLabel(open) }) : undefined}
            value={category.channel_ids}
            onChange={(channel_ids) => patchCategory(open, { channel_ids })}
            channels={destinations}
            types={[...DESTINATIONS]}
            max={limits.channels_per_category}
            placeholder={t("modules.logs.noChannel")}
            error={error || undefined}
          />
        </Section>
        <Section
          title={t("modules.logs.eventsLabel")}
          description={t("modules.logs.eventsHint")}
          action={
            <Action
              label={t(`modules.logs.${allOn ? "uncheckAll" : "checkAll"}`)}
              // On n'enregistre que les exclusions : un événement ajouté plus
              // tard par Moddy démarre donc coché.
              onClick={() => patchCategory(open, { disabled_events: allOn ? [...events] : [] })}
            />
          }
        >
          <ChecksRow
            label={t("modules.logs.eventsLabel")}
            options={events.map((event) => ({
              value: event,
              label: eventLabel(catalog, open, event),
              // `case_update` marche pour une partie des sanctions seulement.
              tag: !unimplemented.includes(event)
                ? undefined
                : t(`modules.logs.${open === "moderation" && event === "case_update" ? "partial" : "soon"}`),
            }))}
            value={events.filter((e) => !disabled.has(e))}
            onChange={(on) => patchCategory(open, { disabled_events: events.filter((e) => !on.includes(e)) })}
          />
        </Section>
      </SettingsPage>
    )
  }

  /* --------------------------------------------------------------- réglages */

  const back = { label: t("modules.logs.name"), onClick: () => go({}) }
  const view = params.get("view")
  if (view === "ignored") {
    return (
      <SettingsPage key={view} title={t("modules.logs.filtersTitle")} back={back} form={form} notice={notice}>
        <Section>
          <ChannelsRow
            label={t("modules.logs.ignoredChannels")}
            value={draft.ignored_channel_ids}
            onChange={(ignored_channel_ids) => patch({ ignored_channel_ids })}
            channels={channels}
            // Une exclusion, pas une destination : tous les types conviennent.
            types={["text", "announcement", "thread", "voice", "stage", "forum"]}
            max={limits.ignored_channels}
            placeholder={t("modules.logs.noChannel")}
            error={errors.byPath.get("ignored_channel_ids")?.join(" ")}
          />
          <RolesRow
            label={t("modules.logs.ignoredRoles")}
            value={draft.ignored_role_ids}
            onChange={(ignored_role_ids) => patch({ ignored_role_ids })}
            roles={ignorableRoles}
            includeManaged
            max={limits.ignored_roles}
            placeholder={t("modules.logs.noRole")}
            error={errors.byPath.get("ignored_role_ids")?.join(" ")}
          />
          <SwitchRow
            label={t("modules.logs.ignoreBots")}
            value={draft.ignore_bots}
            onChange={(ignore_bots) => patch({ ignore_bots })}
          />
        </Section>
      </SettingsPage>
    )
  }
  if (view === "output") {
    return (
      <SettingsPage key={view} title={t("modules.logs.outputTitle")} back={back} form={form} notice={notice}>
        <Section>
          <SwitchRow
            label={t("modules.logs.mergeDuplicates")}
            description={t("modules.logs.mergeDuplicatesHint")}
            value={draft.merge_duplicates}
            onChange={(merge_duplicates) => patch({ merge_duplicates })}
          />
          <SwitchRow
            label={t("modules.logs.attachTranscripts")}
            description={t("modules.logs.attachTranscriptsHint")}
            value={draft.attach_transcripts}
            onChange={(attach_transcripts) => patch({ attach_transcripts })}
          />
          <LinkRow
            label={t("modules.logs.language")}
            description={t("modules.logs.languageHint")}
            to={`/servers/${selectedGuildId}/settings`}
          />
        </Section>
      </SettingsPage>
    )
  }

  /* ----------------------------------------------------------------- racine */

  const ignoredSummary =
    [
      draft.ignored_channel_ids.length > 0 &&
        t("modules.logs.channelCount", { count: draft.ignored_channel_ids.length }),
      draft.ignored_role_ids.length > 0 && t("modules.logs.roleCount", { count: draft.ignored_role_ids.length }),
      draft.ignore_bots && t("modules.logs.bots"),
    ]
      .filter(Boolean)
      .join(", ") || t("modules.logs.nothingIgnored")

  const used = ids.filter((id) => {
    const c = categoryOf(draft, id)
    return c.channel_ids.length > 0 || c.disabled_events.length > 0
  })
  const unused = ids.filter((id) => !used.includes(id))
  const problem = (id: string) =>
    errors.categories.has(id) ||
    categoryOf(draft, id).channel_ids.some(
      (c) => errors.channels.has(c) || diagnosed.some((n) => n.level === "error" && n.channelId === c)
    )
  const summary = (id: string) => {
    const { channel_ids } = categoryOf(draft, id)
    if (channel_ids.length === 0) return t("modules.logs.noChannel")
    return channel_ids.length === 1 ? channelName(channel_ids[0]) : t("modules.logs.channelCount", { count: channel_ids.length })
  }

  return (
    <ModulePage
      moduleId={MODULE_ID}
      onReset={handleReset}
      form={form}
      notice={notice}
    >
      {used.length === 0 && (
        <Section title={t("modules.logs.quickTitle")} description={t("modules.logs.quickHint")}>
          <ChannelRow
            label={t("modules.logs.quickLabel")}
            value={null}
            onChange={(id) =>
              id &&
              patch({ categories: Object.fromEntries(ids.map((c) => [c, { channel_ids: [id], disabled_events: [] }])) })
            }
            channels={destinations}
            types={[...DESTINATIONS]}
          />
        </Section>
      )}
      <Section title={t(`modules.logs.${used.length === 0 ? "oneByOne" : "categoriesTitle"}`)}>
        {used.map((id) => {
          const total = catalog.categories[id].events.length
          const off = categoryOf(draft, id).disabled_events.length
          return (
            <LinkRow
              key={id}
              label={categoryLabel(id)}
              description={off > 0 ? t("modules.logs.eventCount", { active: total - off, total }) : undefined}
              value={summary(id)}
              error={problem(id) ? t("modules.logs.toFix") : undefined}
              onClick={() => go({ category: id })}
            />
          )
        })}
        {unused.length > 0 && (
          <SelectRow
            label={t("modules.logs.addCategory")}
            value=""
            onChange={(id) => go({ category: id })}
            options={unused.map((id) => ({ value: id, label: categoryLabel(id) }))}
            placeholder={t("modules.logs.choose")}
          />
        )}
      </Section>
      <Section title={t("modules.logs.settingsTab")}>
        <LinkRow
          label={t("modules.logs.filtersTitle")}
          value={ignoredSummary}
          error={
            errors.byPath.has("ignored_channel_ids") || errors.byPath.has("ignored_role_ids")
              ? t("modules.logs.toFix")
              : undefined
          }
          onClick={() => go({ view: "ignored" })}
        />
        <LinkRow label={t("modules.logs.outputTitle")} onClick={() => go({ view: "output" })} />
      </Section>
    </ModulePage>
  )
}
