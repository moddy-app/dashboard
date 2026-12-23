import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  ChannelRow,
  LinkRow,
  ModulePage,
  Notice,
  RolesRow,
  Section,
  SettingsPage,
  TextListRow,
} from "@/components/kit"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import {
  emptyMemberApplicationsConfig,
  FALLBACK_MEMBER_APPLICATIONS_LIMITS,
  isSameMemberApplicationsConfig,
  memberApplicationsChannels,
  memberApplicationsNotices,
  memberApplicationsRoles,
  validateMemberApplications,
} from "@/lib/member-applications"
import type { MemberApplicationsField, MemberApplicationsIssue } from "@/lib/member-applications"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  deleteMemberApplicationsConfig,
  getMemberApplicationsConfig,
  getMemberApplicationsDiagnostics,
  saveMemberApplicationsConfig,
} from "@/services/member-applications"
import type {
  MemberApplicationsConfig,
  MemberApplicationsDiagnostics,
} from "@/types/member-applications"

const MODULE_ID = "member_applications"
const E = "modules.member_applications"

/** Erreurs rattachées aux champs : issues locales + 422 Pydantic (`loc`). */
type FieldErrors = Partial<Record<MemberApplicationsField, string>>
const FIELDS: MemberApplicationsField[] = [
  "channel_id",
  "ping_role_ids",
  "reviewer_role_ids",
  "rejection_reasons",
]

export function MemberApplicationsPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()
  if (guildError || isLoadingGuild || !isGuildReady) {
    return <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>{null}</ModulePage>
  }
  return <MemberApplicationsView />
}

function MemberApplicationsView() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, syncModule } = useGuildContext()
  const guildId = selectedGuildId as string
  const gates = useSanctionGates(guildId)
  const [searchParams, setSearchParams] = useSearchParams()

  const [saved, setSaved] = useState<MemberApplicationsConfig | null>(null)
  const [draft, setDraft] = useState<MemberApplicationsConfig | null>(null)
  /** `false` tant que le serveur n'a jamais configuré le module (GET → 404). */
  const [isConfigured, setIsConfigured] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  /** Index des motifs fautifs, pour surligner la bonne ligne. */
  const [badReasons, setBadReasons] = useState<Set<number>>(new Set())
  /** Refus Discord (permission, salon, rôle) : texte lisible du backend. */
  const [serverError, setServerError] = useState<string | null>(null)
  const [diagnostics, setDiagnostics] = useState<MemberApplicationsDiagnostics | null>(null)

  const textChannels = useMemo(() => memberApplicationsChannels(channels), [channels])
  const roleOptions = useMemo(() => memberApplicationsRoles(roles, guildId), [roles, guildId])
  const limits = diagnostics?.limits ?? FALLBACK_MEMBER_APPLICATIONS_LIMITS

  // ── Chargement ────────────────────────────────────────────────────────────

  const loadDiagnostics = useCallback(async () => {
    try {
      setDiagnostics(await getMemberApplicationsDiagnostics(guildId))
    } catch (e) {
      // Complément, pas une condition : son échec ne casse pas la page.
      logger.warn("module:member_applications", "Diagnostics failed", e)
    }
  }, [guildId])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const config = await getMemberApplicationsConfig(guildId)
        if (cancelled) return
        const initial = config ?? emptyMemberApplicationsConfig()
        setIsConfigured(config !== null)
        setSaved(initial)
        setDraft(initial)
      } catch (e) {
        if (cancelled) return
        logger.error("module:member_applications", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void load()
    void loadDiagnostics()
    return () => {
      cancelled = true
    }
  }, [guildId, loadDiagnostics])

  // ── Brouillon ─────────────────────────────────────────────────────────────

  const patch = useCallback((changes: Partial<MemberApplicationsConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
    setFieldErrors((prev) => {
      const next = { ...prev }
      for (const key of Object.keys(changes) as MemberApplicationsField[]) delete next[key]
      return next
    })
    if ("rejection_reasons" in changes) setBadReasons(new Set())
    setServerError(null)
  }, [])

  const isDirty = Boolean(saved && draft && !isSameMemberApplicationsConfig(saved, draft))

  const applyIssues = useCallback(
    (issues: MemberApplicationsIssue[]) => {
      const mapped: FieldErrors = {}
      const bad = new Set<number>()
      for (const issue of issues) {
        mapped[issue.field] ??= t(`${E}.errors.${issue.key}`, issue.params)
        if (issue.index !== undefined) bad.add(issue.index)
      }
      setFieldErrors(mapped)
      setBadReasons(bad)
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

    const issues = validateMemberApplications(draft, limits, guildId)
    if (issues.length > 0) {
      applyIssues(issues)
      toast.error(t("modules.saveError"), { description: t(`${E}.errors.fixFields`) })
      return
    }

    logger.event("module:member_applications", "Save", { hasChannel: draft.channel_id !== null })
    setIsSaving(true)
    setFieldErrors({})
    setServerError(null)
    try {
      const config = await saveMemberApplicationsConfig(guildId, draft)
      setSaved(config)
      setDraft(config)
      setIsConfigured(true)
      syncModule(MODULE_ID, { ...config })
      // Aucun accusé : le bot relit la config en ~2 min, on le dit.
      toast.success(t(`${E}.saved`), { description: t(`${E}.savedDelay`) })
      void loadDiagnostics()
    } catch (e) {
      logger.error("module:member_applications", "Save failed", e)
      if (e instanceof ApiError && e.status === 422) {
        const pydantic = e.validationIssues
        if (pydantic.length > 0) {
          const mapped: FieldErrors = {}
          for (const issue of pydantic) {
            const field = issue.loc?.find((p): p is MemberApplicationsField =>
              FIELDS.includes(p as MemberApplicationsField)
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
  }, [draft, isConfigured, gates, limits, guildId, applyIssues, syncModule, loadDiagnostics, t])

  const handleDiscard = useCallback(() => {
    if (!saved) return
    setDraft(saved)
    setFieldErrors({})
    setBadReasons(new Set())
    setServerError(null)
  }, [saved])

  /** Réinitialisation (menu de l’en-tête) : DELETE, puis formulaire vierge. */
  const handleReset = useCallback(async () => {
    logger.event("module:member_applications", "Delete")
    await deleteMemberApplicationsConfig(guildId)
    const fresh = emptyMemberApplicationsConfig()
    setSaved(fresh)
    setDraft(fresh)
    setIsConfigured(false)
    setFieldErrors({})
    setBadReasons(new Set())
    setServerError(null)
    syncModule(MODULE_ID, null)
    void loadDiagnostics()
  }, [guildId, syncModule, loadDiagnostics])

  // ── Rendu ─────────────────────────────────────────────────────────────────

  const openView = (view: "reasons" | null) => setSearchParams(view ? { view } : {})
  const form = { dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }
  const ready = !isLoading && draft && saved
  const serverNotice = serverError && (
    <Notice tone="danger" title={t(`${E}.errors.discordCheckTitle`)}>
      {serverError}
    </Notice>
  )

  // Les motifs ont leur page, dans le même brouillon et la même barre.
  if (ready && searchParams.get("view") === "reasons") {
    const reasons = draft.rejection_reasons
    return (
      <SettingsPage
        title={t(`${E}.rejectionReasons`)}
        description={t(`${E}.rejectionReasonsDescription`)}
        back={{ label: t(`${E}.name`), onClick: () => openView(null) }}
        form={form}
        notice={serverNotice}
      >
        <Section>
          <TextListRow
            label={t(`${E}.reasonsLabel`)}
            description={t(`${E}.reasonsUsed`, { used: reasons.length, max: limits.rejection_reasons })}
            error={fieldErrors.rejection_reasons}
            invalid={badReasons}
            value={reasons}
            onChange={(rejection_reasons) => patch({ rejection_reasons })}
            addLabel={t(`${E}.addReason`)}
            itemLabel={(index) => t(`${E}.rejectionReasonLabel`, { index: index + 1 })}
            removeLabel={t(`${E}.removeReason`)}
            placeholder={t(`${E}.rejectionReasonPlaceholder`)}
            max={limits.rejection_reasons}
            maxLength={limits.rejection_reason_length}
          />
        </Section>
      </SettingsPage>
    )
  }

  const reasonCount = draft?.rejection_reasons.filter((r) => r.trim()).length ?? 0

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
          {memberApplicationsNotices(diagnostics).map((notice) => (
            <Notice
              key={notice.key}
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
        <Section title={t(`${E}.reviewTitle`)} description={t(`${E}.reviewDescription`)}>
          <ChannelRow
            label={t(`${E}.channel`)}
            description={t(`${E}.channelDescription`)}
            error={fieldErrors.channel_id}
            value={draft.channel_id}
            channels={textChannels}
            onChange={(channel_id) => patch({ channel_id })}
            placeholder={t(`${E}.noChannel`)}
            optional
          />
          <RolesRow
            label={t(`${E}.reviewerRoles`)}
            description={t(`${E}.reviewerRolesDescription`)}
            error={fieldErrors.reviewer_role_ids}
            value={draft.reviewer_role_ids}
            roles={roleOptions}
            max={limits.reviewer_roles}
            onChange={(reviewer_role_ids) => patch({ reviewer_role_ids })}
            placeholder={t(`${E}.addRole`)}
          />
          <RolesRow
            label={t(`${E}.pingRoles`)}
            error={fieldErrors.ping_role_ids}
            value={draft.ping_role_ids}
            roles={roleOptions}
            max={limits.ping_roles}
            onChange={(ping_role_ids) => patch({ ping_role_ids })}
            placeholder={t(`${E}.addRole`)}
          />
          <LinkRow
            label={t(`${E}.rejectionReasons`)}
            error={fieldErrors.rejection_reasons && t(`${E}.reasonsInvalid`)}
            value={reasonCount ? t(`${E}.reasonCount`, { count: reasonCount }) : t(`${E}.noReason`)}
            onClick={() => openView("reasons")}
          />
        </Section>
      )}
    </ModulePage>
  )
}
