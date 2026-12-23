import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ChecksRow,
  DangerRow,
  ItemRow,
  LinkRow,
  ModulePage,
  Notice,
  RolesRow,
  Section,
  SettingsPage,
  TextListRow,
  TextRow,
} from "@/components/kit"
import { AddIcon, AppealIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import {
  APPEAL_LIMITS,
  APPEAL_SANCTION_TYPES,
  emptySanctionAppealsConfig,
  isBlankSection,
  sanctionAppealsChannels,
  sanctionAppealsRoles,
  validateSanctionAppeals,
  type SanctionAppealsField,
} from "@/lib/sanction-appeals"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  deleteSanctionAppealsConfig,
  getSanctionAppealsConfig,
  saveSanctionAppealsConfig,
} from "@/services/sanction-appeals"
import type { AppealSanctionType, AppealSection, SanctionAppealsConfig } from "@/types/sanction-appeals"

const MODULE_ID = "sanction_appeals"
const E = "modules.sanction_appeals"

type FieldErrors = Partial<Record<SanctionAppealsField, string>>

export function SanctionAppealsPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()
  if (guildError || isLoadingGuild || !isGuildReady) {
    return <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>{null}</ModulePage>
  }
  return <SanctionAppealsView />
}

function SanctionAppealsView() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, syncModule } = useGuildContext()
  const guildId = selectedGuildId as string
  const gates = useSanctionGates(guildId)
  const [searchParams, setSearchParams] = useSearchParams()

  const [saved, setSaved] = useState<SanctionAppealsConfig | null>(null)
  const [draft, setDraft] = useState<SanctionAppealsConfig | null>(null)
  const [isConfigured, setIsConfigured] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  /** Étapes incomplètes, signalées sur leur ligne. */
  const [badSteps, setBadSteps] = useState<Record<number, string>>({})
  /** Refus Discord (permission, forum, rôle) : texte lisible du backend. */
  const [serverError, setServerError] = useState<string | null>(null)

  const forums = useMemo(() => sanctionAppealsChannels(channels), [channels])
  const roleOptions = useMemo(() => sanctionAppealsRoles(roles, guildId), [roles, guildId])

  useEffect(() => {
    let cancelled = false
    getSanctionAppealsConfig(guildId).then(
      (config) => {
        if (cancelled) return
        const initial = config ?? emptySanctionAppealsConfig()
        setIsConfigured(config !== null)
        setSaved(initial)
        setDraft(initial)
        setLoadError(null)
        setIsLoading(false)
      },
      (e) => {
        if (cancelled) return
        logger.error("module:sanction_appeals", "Load failed", e)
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
    setBadSteps({})
    setServerError(null)
  }, [])

  const patch = useCallback(
    (changes: Partial<SanctionAppealsConfig>) => {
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

    // Une étape ajoutée puis laissée vierge n'est pas une erreur : elle part.
    const config = { ...draft, sections: draft.sections.filter((s) => !isBlankSection(s)) }
    const issues = validateSanctionAppeals(config)
    if (issues.length > 0) {
      const mapped: FieldErrors = {}
      const steps: Record<number, string> = {}
      for (const issue of issues) {
        const message = t(`${E}.errors.${issue.key}`)
        mapped[issue.field] ??= message
        if (issue.index !== undefined) steps[issue.index] = message
      }
      setDraft(config)
      setFieldErrors(mapped)
      setBadSteps(steps)
      toast.error(t("modules.saveError"), { description: Object.values(mapped)[0] })
      return
    }

    logger.event("module:sanction_appeals", "Save", { steps: config.sections.length })
    setIsSaving(true)
    clearErrors()
    try {
      const stored = await saveSanctionAppealsConfig(guildId, config)
      setSaved(stored)
      setDraft(stored)
      setIsConfigured(true)
      syncModule(MODULE_ID, { ...stored })
      toast.success(t(`${E}.saved`))
    } catch (e) {
      logger.error("module:sanction_appeals", "Save failed", e)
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
    logger.event("module:sanction_appeals", "Delete")
    await deleteSanctionAppealsConfig(guildId)
    const fresh = emptySanctionAppealsConfig()
    setSaved(fresh)
    setDraft(fresh)
    setIsConfigured(false)
    clearErrors()
    syncModule(MODULE_ID, null)
  }, [guildId, syncModule, clearErrors])

  const form = { dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }
  const serverNotice = serverError && (
    <Notice tone="danger" title={t(`${E}.errors.discordCheckTitle`)}>
      {serverError}
    </Notice>
  )

  const sections = draft?.sections ?? []
  const stepName = (section: AppealSection, index: number) =>
    section.title.trim() || t(`${E}.step`, { index: index + 1 })
  const openStep = (index: number) => setSearchParams({ step: String(index + 1) })

  const addStep = () => {
    patch({ sections: [...sections, { title: "", questions: [""] }] })
    openStep(sections.length)
  }

  const closeStep = () => {
    patch({ sections: sections.filter((s) => !isBlankSection(s)) })
    setSearchParams({})
  }

  // Chaque étape a sa page, dans le même brouillon et la même barre.
  const stepIndex = Number(searchParams.get("step")) - 1
  const section = sections[stepIndex]
  if (!isLoading && section) {
    const change = (changes: Partial<AppealSection>) =>
      patch({ sections: sections.map((s, i) => (i === stepIndex ? { ...s, ...changes } : s)) })
    return (
      <SettingsPage
        title={stepName(section, stepIndex)}
        back={{ label: t(`${E}.name`), onClick: closeStep }}
        form={form}
        notice={serverNotice}
      >
        <Section>
          <TextRow
            label={t(`${E}.stepTitle`)}
            description={t(`${E}.stepTitleDescription`)}
            error={badSteps[stepIndex] && !section.title.trim() ? badSteps[stepIndex] : undefined}
            value={section.title}
            onChange={(title) => change({ title })}
            placeholder={t(`${E}.stepTitlePlaceholder`)}
            maxLength={APPEAL_LIMITS.title}
          />
          <TextListRow
            label={t(`${E}.questions`)}
            error={badSteps[stepIndex] && section.title.trim() ? badSteps[stepIndex] : undefined}
            value={section.questions}
            onChange={(questions) => change({ questions })}
            addLabel={t(`${E}.addQuestion`)}
            itemLabel={(index) => t(`${E}.question`, { index: index + 1 })}
            removeLabel={t(`${E}.removeQuestion`)}
            placeholder={t(`${E}.questionPlaceholder`)}
            max={APPEAL_LIMITS.questions}
            maxLength={APPEAL_LIMITS.question}
          />
        </Section>
        <Section>
          <DangerRow
            label={t(`${E}.removeStep`)}
            action={t(`${E}.remove`)}
            confirm={{ title: t(`${E}.removeStepTitle`), description: t(`${E}.removeStepDescription`) }}
            onConfirm={() => {
              patch({ sections: sections.filter((_, i) => i !== stepIndex) })
              setSearchParams({})
            }}
          />
        </Section>
      </SettingsPage>
    )
  }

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
      form={form}
      link={{ label: t(`${E}.viewAppeals`), to: `/servers/${guildId}/appeals`, icon: AppealIcon }}
      notice={
        <>
          {forums.length === 0 && (
            <Notice tone="warning" title={t(`${E}.noForumTitle`)}>
              {t(`${E}.noForumDescription`)}
            </Notice>
          )}
          {serverNotice}
        </>
      }
    >
      {draft && (
        <>
          <Section title={t(`${E}.receptionTitle`)}>
            <ChannelRow
              label={t(`${E}.forum`)}
              description={t(`${E}.forumDescription`)}
              error={fieldErrors.forum_channel_id}
              value={draft.forum_channel_id}
              channels={forums}
              // Par défaut le sélecteur ne montre que les salons texte et annonces.
              types={["forum"]}
              onChange={(forum_channel_id) => patch({ forum_channel_id })}
              placeholder={t(`${E}.forumPlaceholder`)}
            />
            <RolesRow
              label={t(`${E}.reviewerRoles`)}
              description={t(`${E}.reviewerRolesDescription`)}
              error={fieldErrors.reviewer_role_ids}
              value={draft.reviewer_role_ids}
              roles={roleOptions}
              max={APPEAL_LIMITS.reviewer_roles}
              onChange={(reviewer_role_ids) => patch({ reviewer_role_ids })}
              placeholder={t(`${E}.addRole`)}
            />
            <RolesRow
              label={t(`${E}.pingRoles`)}
              error={fieldErrors.ping_role_ids}
              value={draft.ping_role_ids}
              roles={roleOptions}
              max={APPEAL_LIMITS.ping_roles}
              onChange={(ping_role_ids) => patch({ ping_role_ids })}
              placeholder={t(`${E}.addRole`)}
            />
          </Section>

          <Section
            title={t(`${E}.formTitle`)}
            description={t(`${E}.formDescription`)}
            action={
              sections.length > 0 &&
              sections.length < APPEAL_LIMITS.sections && (
                <Action label={t(`${E}.addStep`)} icon={AddIcon} onClick={addStep} />
              )
            }
          >
            {sections.length === 0 ? (
              <LinkRow
                label={t(`${E}.addStep`)}
                error={fieldErrors.sections}
                value={t(`${E}.noStep`)}
                onClick={addStep}
              />
            ) : (
              sections.map((s, index) => (
                <ItemRow
                  key={index}
                  title={stepName(s, index)}
                  description={badSteps[index] ?? t(`${E}.questionCount`, { count: s.questions.filter((q) => q.trim()).length })}
                  onOpen={() => openStep(index)}
                />
              ))
            )}
          </Section>

          <Section title={t(`${E}.typesTitle`)} description={fieldErrors.sanction_types ?? t(`${E}.typesDescription`)}>
            <ChecksRow
              label={t(`${E}.typesTitle`)}
              options={APPEAL_SANCTION_TYPES.map((type) => ({ value: type, label: t(`${E}.types.${type}`) }))}
              value={draft.sanction_types}
              onChange={(types) => patch({ sanction_types: types as AppealSanctionType[] })}
            />
          </Section>
        </>
      )}
    </ModulePage>
  )
}
