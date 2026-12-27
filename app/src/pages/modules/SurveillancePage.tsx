import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { ChannelRow, ModulePage, Notice, NumberRow, RolesRow, Section } from "@/components/kit"
import { SurveillanceIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  emptySurveillanceConfig,
  SURVEILLANCE_LIMITS,
  validateSurveillance,
  type SurveillanceField,
} from "@/lib/surveillance"
import { deleteSurveillanceConfig, getSurveillanceConfig, saveSurveillanceConfig } from "@/services/surveillance"
import { CHANNEL_TYPES } from "@/types/api"
import type { SurveillanceConfig } from "@/types/surveillance"

const MODULE_ID = "surveillance"
const E = "modules.surveillance"

export function SurveillancePage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()
  if (guildError || isLoadingGuild || !isGuildReady) {
    return <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>{null}</ModulePage>
  }
  return <SurveillanceView />
}

function SurveillanceView() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, syncModule } = useGuildContext()
  const guildId = selectedGuildId as string
  const gates = useSanctionGates(guildId)

  const [saved, setSaved] = useState<SurveillanceConfig | null>(null)
  const [draft, setDraft] = useState<SurveillanceConfig | null>(null)
  const [isConfigured, setIsConfigured] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<SurveillanceField, string>>>({})
  /** Refus Discord (permission, forum, rôle) : texte lisible du backend. */
  const [serverError, setServerError] = useState<string | null>(null)

  const forums = useMemo(() => channels.filter((c) => c.type === CHANNEL_TYPES.FORUM), [channels])
  const roleOptions = useMemo(
    () => roles.filter((r) => r.id !== guildId && r.name !== "@everyone").sort((a, b) => b.position - a.position),
    [roles, guildId]
  )

  useEffect(() => {
    let cancelled = false
    getSurveillanceConfig(guildId).then(
      (config) => {
        if (cancelled) return
        const initial = config ?? emptySurveillanceConfig()
        setIsConfigured(config !== null)
        setSaved(initial)
        setDraft(initial)
        setLoadError(null)
        setIsLoading(false)
      },
      (e) => {
        if (cancelled) return
        logger.error("module:surveillance", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
        setIsLoading(false)
      }
    )
    return () => {
      cancelled = true
    }
  }, [guildId, attempt])

  const clearErrors = useCallback(() => {
    setFieldErrors({})
    setServerError(null)
  }, [])

  const patch = useCallback(
    (changes: Partial<SurveillanceConfig>) => {
      setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
      clearErrors()
    },
    [clearErrors]
  )

  const isDirty = Boolean(saved && draft && JSON.stringify(saved) !== JSON.stringify(draft))

  const handleSave = useCallback(async () => {
    if (!draft) return
    if (!isConfigured && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), { title: t("modules.saveError") })
      return
    }
    const issues = validateSurveillance(draft)
    if (issues.length > 0) {
      const mapped: Partial<Record<SurveillanceField, string>> = {}
      for (const issue of issues) mapped[issue.field] ??= t(`${E}.errors.${issue.key}`)
      setFieldErrors(mapped)
      toast.error(t("modules.saveError"), { description: Object.values(mapped)[0] })
      return
    }

    logger.event("module:surveillance", "Save", {})
    setIsSaving(true)
    clearErrors()
    try {
      const stored = await saveSurveillanceConfig(guildId, draft)
      setSaved(stored)
      setDraft(stored)
      setIsConfigured(true)
      syncModule(MODULE_ID, { ...stored })
      toast.success(t(`${E}.saved`))
    } catch (e) {
      logger.error("module:surveillance", "Save failed", e)
      // Vérification Discord : le texte est lisible, affiché tel quel.
      if (e instanceof ApiError && e.status === 422 && e.validationIssues.length === 0) {
        setServerError(e.message)
        toast.error(t("modules.saveError"), { description: e.message })
        return
      }
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setIsSaving(false)
    }
  }, [draft, isConfigured, gates, guildId, clearErrors, syncModule, t])

  const handleDiscard = useCallback(() => {
    if (!saved) return
    setDraft(saved)
    clearErrors()
  }, [saved, clearErrors])

  const handleReset = useCallback(async () => {
    logger.event("module:surveillance", "Delete")
    await deleteSurveillanceConfig(guildId)
    const fresh = emptySurveillanceConfig()
    setSaved(fresh)
    setDraft(fresh)
    setIsConfigured(false)
    clearErrors()
    syncModule(MODULE_ID, null)
  }, [guildId, syncModule, clearErrors])

  return (
    <ModulePage
      moduleId={MODULE_ID}
      loading={isLoading || !draft}
      error={loadError}
      onRetry={() => {
        setIsLoading(true)
        setAttempt((n) => n + 1)
      }}
      onReset={handleReset}
      resetNote={t(`${E}.resetNote`)}
      form={{ dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }}
      link={{ label: t(`${E}.viewList`), to: `/servers/${guildId}/surveillance`, icon: SurveillanceIcon }}
      notice={
        <>
          {/* Les obligations se lisent avant d'activer, pas après. */}
          {!isConfigured && (
            <Notice
              tone="warning"
              title={t(`${E}.duties.title`)}
              items={[t(`${E}.duties.reason`), t(`${E}.duties.inform`), t(`${E}.duties.retention`)]}
            />
          )}
          {serverError && (
            <Notice tone="danger" title={t(`${E}.errors.discordCheckTitle`)}>
              {serverError}
            </Notice>
          )}
        </>
      }
    >
      {draft && (
        <>
          <Section title={t(`${E}.alertTitle`)} description={t(`${E}.alertDescription`)}>
            <ChannelRow
              label={t(`${E}.forum`)}
              description={t(`${E}.forumDescription`)}
              error={fieldErrors.forum_channel_id}
              value={draft.forum_channel_id}
              channels={forums}
              // Par défaut le sélecteur ne montre que les salons texte et annonces.
              types={["forum"]}
              optional
              onChange={(forum_channel_id) => patch({ forum_channel_id })}
              placeholder={t(`${E}.noForum`)}
            />
            <RolesRow
              label={t(`${E}.pingRoles`)}
              description={t(`${E}.pingRolesDescription`)}
              value={draft.ping_role_ids}
              roles={roleOptions}
              max={SURVEILLANCE_LIMITS.ping_roles}
              onChange={(ping_role_ids) => patch({ ping_role_ids })}
              placeholder={t(`${E}.addRole`)}
            />
          </Section>
          <Section title={t(`${E}.rulesTitle`)}>
            <RolesRow
              label={t(`${E}.staffRoles`)}
              description={t(`${E}.staffRolesDescription`)}
              value={draft.staff_role_ids}
              roles={roleOptions}
              max={SURVEILLANCE_LIMITS.staff_roles}
              onChange={(staff_role_ids) => patch({ staff_role_ids })}
              placeholder={t(`${E}.addRole`)}
            />
            <NumberRow
              label={t(`${E}.maxDuration`)}
              error={fieldErrors.max_duration_days}
              value={draft.max_duration_days}
              min={1}
              max={SURVEILLANCE_LIMITS.days}
              unit={t(`${E}.days`)}
              onChange={(max_duration_days) => patch({ max_duration_days })}
            />
            <NumberRow
              label={t(`${E}.retention`)}
              description={t(`${E}.retentionDescription`)}
              error={fieldErrors.retention_days}
              value={draft.retention_days}
              min={1}
              max={SURVEILLANCE_LIMITS.days}
              unit={t(`${E}.days`)}
              onChange={(retention_days) => patch({ retention_days })}
            />
          </Section>
        </>
      )}
    </ModulePage>
  )
}
