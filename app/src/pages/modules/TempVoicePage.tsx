import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { ChannelRow, ChannelsRow, LinkRow, ModulePage, Notice, RolesRow, Section } from "@/components/kit"
import { ActiveView, ActivityView } from "@/components/temp-voice/data-views"
import { SettingsView } from "@/components/temp-voice/settings-views"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  emptyTempVoiceConfig,
  exampleChannelName,
  FALLBACK_TEMP_VOICE_CATALOG,
  isSameTempVoiceConfig,
  tempVoiceCreatorChannels,
  tempVoiceNotices,
  tempVoiceRoles,
  TEMP_VOICE_FIELDS,
  TEMP_VOICE_VIEW_FIELDS,
  validateTempVoice,
} from "@/lib/temp-voice"
import type { TempVoiceField, TempVoiceIssue, TempVoiceView as SettingsViewId } from "@/lib/temp-voice"
import {
  deleteTempVoiceConfig,
  getTempVoiceCatalog,
  getTempVoiceConfig,
  getTempVoiceDiagnostics,
  getTempVoiceSummary,
  saveTempVoiceConfig,
} from "@/services/temp-voice"
import type { TempVoiceCatalog, TempVoiceConfig, TempVoiceDiagnostics } from "@/types/temp-voice"

const MODULE_ID = "temp_voice"
const E = "modules.temp_voice"

/** Erreurs rattachées aux champs : issues locales + 422 Pydantic (`loc`). */
type FieldErrors = Partial<Record<TempVoiceField, string>>

export function TempVoicePage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()
  if (guildError || isLoadingGuild || !isGuildReady) {
    return <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>{null}</ModulePage>
  }
  return <TempVoiceView />
}

function TempVoiceView() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, syncModule } = useGuildContext()
  const guildId = selectedGuildId as string
  const gates = useSanctionGates(guildId)
  const [searchParams, setSearchParams] = useSearchParams()

  const [saved, setSaved] = useState<TempVoiceConfig | null>(null)
  const [draft, setDraft] = useState<TempVoiceConfig | null>(null)
  /** `false` tant que le serveur n'a jamais configuré le module (GET → 404). */
  const [isConfigured, setIsConfigured] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  /** Refus Discord (permission, salon, rôle) : texte lisible du backend. */
  const [serverError, setServerError] = useState<string | null>(null)
  const [diagnostics, setDiagnostics] = useState<TempVoiceDiagnostics | null>(null)
  const [catalog, setCatalog] = useState<TempVoiceCatalog>(FALLBACK_TEMP_VOICE_CATALOG)
  /** Nombre de vocaux en cours ; `null` tant qu'il n'est pas connu. */
  const [activeCount, setActiveCount] = useState<number | null>(null)

  const voiceChannels = useMemo(() => tempVoiceCreatorChannels(channels), [channels])
  const roleOptions = useMemo(() => tempVoiceRoles(roles, guildId), [roles, guildId])

  // ── Chargement ────────────────────────────────────────────────────────────

  const loadDiagnostics = useCallback(async () => {
    try {
      setDiagnostics(await getTempVoiceDiagnostics(guildId))
    } catch (e) {
      // Complément, pas une condition : son échec ne casse pas la page.
      logger.warn("module:temp_voice", "Diagnostics failed", e)
    }
  }, [guildId])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const config = await getTempVoiceConfig(guildId)
        if (cancelled) return
        const initial = config ?? emptyTempVoiceConfig()
        setIsConfigured(config !== null)
        setSaved(initial)
        setDraft(initial)
      } catch (e) {
        if (cancelled) return
        logger.error("module:temp_voice", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void load()
    void loadDiagnostics()
    getTempVoiceCatalog(guildId)
      .then((value) => !cancelled && setCatalog(value))
      .catch((e) => logger.warn("module:temp_voice", "Catalog failed", e))
    getTempVoiceSummary(guildId)
      .then((value) => !cancelled && setActiveCount(value.total))
      .catch((e) => logger.warn("module:temp_voice", "Summary failed", e))
    return () => {
      cancelled = true
    }
  }, [guildId, loadDiagnostics])

  // ── Brouillon ─────────────────────────────────────────────────────────────

  const patch = useCallback((changes: Partial<TempVoiceConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
    setFieldErrors((prev) => {
      const next = { ...prev }
      for (const key of Object.keys(changes) as TempVoiceField[]) delete next[key]
      return next
    })
    setServerError(null)
  }, [])

  const isDirty = Boolean(saved && draft && !isSameTempVoiceConfig(saved, draft))

  const applyIssues = useCallback(
    (issues: TempVoiceIssue[]) => {
      const mapped: FieldErrors = {}
      for (const issue of issues) {
        mapped[issue.field] ??= t(`${E}.errors.${issue.key}`, issue.params)
      }
      setFieldErrors(mapped)
    },
    [t]
  )

  // ── Sauvegarde ────────────────────────────────────────────────────────────

  const handleSave = useCallback(async () => {
    if (!draft) return

    if (!isConfigured && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), {
        title: t("modules.saveError"),
      })
      return
    }

    const issues = validateTempVoice(draft, catalog, guildId)
    if (issues.length > 0) {
      applyIssues(issues)
      toast.error(t("modules.saveError"), { description: t(`${E}.errors.fixFields`) })
      return
    }

    logger.event("module:temp_voice", "Save", { creators: draft.creator_channel_ids.length })
    setIsSaving(true)
    setFieldErrors({})
    setServerError(null)
    try {
      const config = await saveTempVoiceConfig(guildId, draft)
      setSaved(config)
      setDraft(config)
      setIsConfigured(true)
      syncModule(MODULE_ID, { ...config })
      toast.success(t(`${E}.saved`), { description: t(`${E}.savedHint`) })
      void loadDiagnostics()
    } catch (e) {
      logger.error("module:temp_voice", "Save failed", e)
      if (e instanceof ApiError && e.status === 422) {
        const pydantic = e.validationIssues
        if (pydantic.length > 0) {
          const mapped: FieldErrors = {}
          for (const issue of pydantic) {
            const field = issue.loc?.find((p): p is TempVoiceField =>
              (TEMP_VOICE_FIELDS as readonly unknown[]).includes(p)
            )
            if (field) mapped[field] ??= issue.msg
          }
          setFieldErrors(mapped)
          if (Object.keys(mapped).length > 0) {
            toast.error(t("modules.saveError"), { description: t(`${E}.errors.fixFields`) })
            return
          }
        } else {
          // Vérification Discord : le texte est lisible, affiché tel quel.
          setServerError(e.message)
          toast.error(t("modules.saveError"), { description: e.message })
          return
        }
      }
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setIsSaving(false)
    }
  }, [draft, isConfigured, gates, catalog, guildId, applyIssues, syncModule, loadDiagnostics, t])

  const handleDiscard = useCallback(() => {
    if (!saved) return
    setDraft(saved)
    setFieldErrors({})
    setServerError(null)
  }, [saved])

  /** Réinitialisation (menu de l'en-tête) : DELETE, puis formulaire vierge. */
  const handleReset = useCallback(async () => {
    logger.event("module:temp_voice", "Delete")
    await deleteTempVoiceConfig(guildId)
    const fresh = emptyTempVoiceConfig()
    setSaved(fresh)
    setDraft(fresh)
    setIsConfigured(false)
    setFieldErrors({})
    setServerError(null)
    syncModule(MODULE_ID, null)
    void loadDiagnostics()
  }, [guildId, syncModule, loadDiagnostics])

  // ── Rendu ─────────────────────────────────────────────────────────────────

  const openView = (view: string | null) => setSearchParams(view ? { view } : {})
  const form = { dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }
  const ready = !isLoading && draft && saved
  const back = { label: t(`${E}.name`), onClick: () => openView(null) }
  const serverNotice = serverError && (
    <Notice tone="danger" title={t(`${E}.errors.discordCheckTitle`)}>
      {serverError}
    </Notice>
  )

  // Les données ont leurs pages, les réglages détaillés aussi, dans le même brouillon.
  const view = searchParams.get("view")
  if (ready && view === "active") return <ActiveView guildId={guildId} back={back} form={form} />
  if (ready && view === "activity") return <ActivityView guildId={guildId} back={back} form={form} />
  if (ready && view && view in TEMP_VOICE_VIEW_FIELDS) {
    return (
      <SettingsView
        view={view as SettingsViewId}
        draft={draft}
        catalog={catalog}
        errors={fieldErrors}
        patch={patch}
        back={back}
        form={form}
        notice={serverNotice}
      />
    )
  }

  const errorOf = (id: SettingsViewId) => TEMP_VOICE_VIEW_FIELDS[id].map((field) => fieldErrors[field]).find(Boolean)
  const logsChannel = channels.find((c) => c.id === draft?.logs_channel_id)

  return (
    <ModulePage
      moduleId={MODULE_ID}
      loading={!ready}
      error={loadError}
      onRetry={() => window.location.reload()}
      onReset={handleReset}
      form={form}
      notice={
        <>
          {tempVoiceNotices(diagnostics).map((notice, index) => (
            <Notice
              key={`${notice.key}-${index}`}
              tone={notice.level === "error" ? "danger" : "warning"}
              title={t(`${E}.diagnostics.${notice.key}Title`)}
            >
              {t(`${E}.diagnostics.${notice.key}`, notice.params)}
            </Notice>
          ))}
          {serverNotice}
        </>
      }
    >
      {draft && (
        <>
          <Section title={t(`${E}.creation.title`)} description={t(`${E}.creation.description`)}>
            <ChannelsRow
              label={t(`${E}.creators`)}
              error={fieldErrors.creator_channel_ids}
              value={draft.creator_channel_ids}
              channels={voiceChannels}
              types={["voice"]}
              max={catalog.creators_max}
              onChange={(creator_channel_ids) => patch({ creator_channel_ids })}
              placeholder={t(`${E}.addCreator`)}
            />
            <ChannelRow
              label={t(`${E}.category`)}
              description={t(`${E}.categoryDescription`)}
              error={fieldErrors.category_id}
              value={draft.category_id}
              types={["category"]}
              onChange={(category_id) => patch({ category_id })}
              placeholder={t(`${E}.noCategory`)}
              optional
            />
            <LinkRow
              label={t(`${E}.views.name.title`)}
              error={errorOf("name")}
              value={exampleChannelName(draft.name_template)}
              onClick={() => openView("name")}
            />
            <LinkRow
              label={t(`${E}.views.limits.title`)}
              error={errorOf("limits")}
              value={t(`${E}.summary.${draft.default_locked ? "limitsLocked" : "limits"}`, {
                start: draft.default_limit || t(`${E}.summary.unlimited`),
                max: draft.max_limit,
              })}
              onClick={() => openView("limits")}
            />
          </Section>

          <Section title={t(`${E}.management.title`)} description={t(`${E}.management.description`)}>
            <RolesRow
              label={t(`${E}.managers`)}
              description={t(`${E}.managersDescription`)}
              error={fieldErrors.manager_role_ids}
              value={draft.manager_role_ids}
              roles={roleOptions}
              max={catalog.manager_roles_max}
              onChange={(manager_role_ids) => patch({ manager_role_ids })}
              placeholder={t(`${E}.addRole`)}
            />
            <LinkRow
              label={t(`${E}.views.actions.title`)}
              error={errorOf("actions")}
              value={t(`${E}.summary.actions`, { count: draft.actions.length, total: catalog.actions.length })}
              onClick={() => openView("actions")}
            />
            <LinkRow
              label={t(`${E}.views.behaviour.title`)}
              error={errorOf("behaviour")}
              value={t(`${E}.summary.waitingRoom`, {
                choice: t(`${E}.waitingRoomChoices.${draft.waiting_room}`),
              })}
              onClick={() => openView("behaviour")}
            />
          </Section>

          <Section title={t(`${E}.follow`)}>
            <LinkRow
              label={t(`${E}.views.logs.title`)}
              error={errorOf("logs")}
              value={logsChannel ? `#${logsChannel.name}` : t(`${E}.logs.noChannel`)}
              onClick={() => openView("logs")}
            />
            <LinkRow
              label={t(`${E}.active.title`)}
              value={activeCount === null ? undefined : t(`${E}.summary.active`, { count: activeCount })}
              onClick={() => openView("active")}
            />
            <LinkRow
              label={t(`${E}.activity.title`)}
              value={t(`${E}.summary.activity`)}
              onClick={() => openView("activity")}
            />
          </Section>
        </>
      )}
    </ModulePage>
  )
}
