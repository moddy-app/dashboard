import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ChannelsRow,
  ChecksRow,
  ChoiceRow,
  DangerRow,
  DurationRow,
  ItemRow,
  LinkRow,
  MessageRow,
  Modal,
  ModalFields,
  ModulePage,
  Notice,
  NumberRow,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  Status,
  SwitchRow,
  TextListRow,
} from "@/components/kit"
import { AddIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import {
  DISCORD_AUTOMOD_ACTIONS,
  DISCORD_AUTOMOD_CATEGORIES,
  DISCORD_AUTOMOD_LIMITS,
  DISCORD_AUTOMOD_RULES,
  TIMEOUT_CHOICES,
  WINDOW_CHOICES,
  discordAutomodExemptChannels,
  discordAutomodRoles,
  emptyDiscordAutomodConfig,
  isRuleEmpty,
  validateDiscordAutomod,
  type DiscordAutomodIssue,
} from "@/lib/discord-automod"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  deleteDiscordAutomodConfig,
  getDiscordAutomodConfig,
  getDiscordAutomodStatus,
  saveDiscordAutomodConfig,
} from "@/services/discord-automod"
import type {
  DiscordAutomodAction,
  DiscordAutomodCategory,
  DiscordAutomodConfig,
  DiscordAutomodProtections,
  DiscordAutomodRuleId,
  DiscordAutomodRuleStatus,
  DiscordAutomodRuleStatuses,
  DiscordAutomodStep,
} from "@/types/discord-automod"

const MODULE_ID = "discord_automod"
const E = "modules.discord_automod"

type Translate = ReturnType<typeof useTranslation>["t"]

/** `3600` → `1 heure` : la plus grande unité qui tombe juste. */
function duration(t: Translate, seconds: number): string {
  if (seconds % 86400 === 0) return t(`${E}.duration.day`, { count: seconds / 86400 })
  if (seconds % 3600 === 0) return t(`${E}.duration.hour`, { count: seconds / 3600 })
  return t(`${E}.duration.minute`, { count: Math.round(seconds / 60) })
}

/** Les choix proposés, plus la valeur enregistrée si elle vient d'ailleurs. */
function withCurrent(choices: readonly number[], current: number): number[] {
  return choices.includes(current) ? [...choices] : [...choices, current].sort((a, b) => a - b)
}

/** Une liste d'une entrée par ligne. Les lignes vides partent à l'enregistrement. */
const toLines = (values: string[]) => values.join("\n")
const fromLines = (text: string) => (text ? text.split("\n") : [])

export function DiscordAutomodPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()
  if (guildError || isLoadingGuild || !isGuildReady) {
    return <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>{null}</ModulePage>
  }
  return <DiscordAutomodView />
}

function DiscordAutomodView() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, modules, syncModule } = useGuildContext()
  const guildId = selectedGuildId as string
  const gates = useSanctionGates(guildId)
  const [searchParams, setSearchParams] = useSearchParams()

  const [saved, setSaved] = useState<DiscordAutomodConfig | null>(null)
  const [draft, setDraft] = useState<DiscordAutomodConfig | null>(null)
  const [isConfigured, setIsConfigured] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [issues, setIssues] = useState<DiscordAutomodIssue[]>([])
  /** Refus du serveur (permission, salon, rôle) : texte lisible du backend. */
  const [serverError, setServerError] = useState<string | null>(null)
  /** `null` : Discord n'a pas laissé lire les règles. */
  const [statuses, setStatuses] = useState<DiscordAutomodRuleStatuses | null>({})
  const [editedStep, setEditedStep] = useState<number | "new" | null>(null)

  const roleOptions = useMemo(() => discordAutomodRoles(roles, guildId), [roles, guildId])
  const exemptChannels = useMemo(() => discordAutomodExemptChannels(channels), [channels])
  const moduleState = (modules[MODULE_ID] as { state?: string } | undefined)?.state

  useEffect(() => {
    let cancelled = false
    getDiscordAutomodConfig(guildId).then(
      (config) => {
        if (cancelled) return
        const initial = config ?? emptyDiscordAutomodConfig()
        setIsConfigured(config !== null)
        setSaved(initial)
        setDraft(initial)
        setLoadError(null)
        setIsLoading(false)
      },
      (e) => {
        if (cancelled) return
        logger.error("module:discord_automod", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
        setIsLoading(false)
      }
    )
    return () => {
      cancelled = true
    }
  }, [guildId, attempt])

  // Relu aussi après une mise en pause ou une reprise, faite depuis le menu.
  useEffect(() => {
    let cancelled = false
    getDiscordAutomodStatus(guildId).then(
      (next) => !cancelled && setStatuses(next),
      (e) => {
        if (cancelled) return
        logger.warn("module:discord_automod", "Status failed", e)
        setStatuses(null)
      }
    )
    return () => {
      cancelled = true
    }
  }, [guildId, attempt, moduleState])

  const clearErrors = useCallback(() => {
    setIssues([])
    setServerError(null)
  }, [])

  const patch = useCallback(
    (changes: Partial<DiscordAutomodConfig>) => {
      setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
      clearErrors()
    },
    [clearErrors]
  )

  const patchRule = useCallback(
    <K extends DiscordAutomodRuleId>(id: K, changes: Partial<DiscordAutomodProtections[K]>) => {
      setDraft((prev) =>
        prev
          ? { ...prev, protections: { ...prev.protections, [id]: { ...prev.protections[id], ...changes } } }
          : prev
      )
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

    const found = validateDiscordAutomod(draft)
    if (found.length > 0) {
      setIssues(found)
      const [first] = found
      toast.error(t("modules.saveError"), {
        description: `${t(`${E}.rules.${first.rule}.name`)} : ${t(`${E}.errors.${first.key}`, first.params)}`,
      })
      return
    }

    logger.event("module:discord_automod", "Save")
    setIsSaving(true)
    clearErrors()
    try {
      const { config, apply } = await saveDiscordAutomodConfig(guildId, draft)
      setSaved(config)
      setDraft(config)
      setIsConfigured(true)
      // L'état (en pause…) n'est pas dans le formulaire : il reste dans le contexte.
      syncModule(MODULE_ID, { ...config, ...(moduleState ? { state: moduleState } : {}) })

      const rules = apply?.rules
      if (rules) setStatuses(rules)
      else getDiscordAutomodStatus(guildId).then(setStatuses, () => setStatuses(null))

      const refused = Object.values(rules ?? {}).some((s) => s === "forbidden" || s === "rejected" || s === "limit")
      if (apply?.ok === false) {
        // Enregistré ; le bot appliquera la tâche à son retour.
        toast.info(t(`${E}.savedPending`))
      } else if (refused) {
        toast.warning(t(`${E}.savedPartly`))
      } else {
        toast.success(t(`${E}.saved`))
      }
    } catch (e) {
      logger.error("module:discord_automod", "Save failed", e)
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
  }, [draft, isConfigured, gates, guildId, moduleState, clearErrors, syncModule, t])

  const handleDiscard = useCallback(() => {
    if (!saved) return
    setDraft(saved)
    clearErrors()
  }, [saved, clearErrors])

  const handleReset = useCallback(async () => {
    logger.event("module:discord_automod", "Delete")
    await deleteDiscordAutomodConfig(guildId)
    const fresh = emptyDiscordAutomodConfig()
    setSaved(fresh)
    setDraft(fresh)
    setIsConfigured(false)
    setStatuses({})
    clearErrors()
    syncModule(MODULE_ID, null)
  }, [guildId, syncModule, clearErrors])

  const form = { dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }
  const serverNotice = serverError && (
    <Notice tone="danger" title={t(`${E}.errors.refusedTitle`)}>
      {serverError}
    </Notice>
  )
  const back = { label: t(`${E}.name`), onClick: () => setSearchParams({}) }
  const issueFor = (rule: DiscordAutomodRuleId, field: DiscordAutomodIssue["field"]) => {
    const issue = issues.find((i) => i.rule === rule && i.field === field)
    return issue ? t(`${E}.errors.${issue.key}`, issue.params) : undefined
  }

  /** L'état lu dans Discord, seulement tant que la protection n'a pas été modifiée. */
  const statusOf = (id: DiscordAutomodRuleId): DiscordAutomodRuleStatus | null => {
    if (!draft || !saved || !draft.protections[id].enabled) return null
    if (JSON.stringify(draft.protections[id]) !== JSON.stringify(saved.protections[id])) return null
    if (isRuleEmpty(draft.protections, id)) return "empty"
    const status = statuses?.[id]
    return status && status !== "off" ? status : null
  }

  const loading = isLoading || !draft
  const view = searchParams.get("view")
  const ruleId = DISCORD_AUTOMOD_RULES.find((id) => id === searchParams.get("rule"))

  /* ------------------------------------------------------- une protection */

  if (!loading && ruleId) {
    const rule = draft.protections[ruleId]
    const status = statusOf(ruleId)
    const { words, invites, links, mentions, presets, profiles } = draft.protections

    const allowedWords = (id: "words" | "presets" | "profiles", value: string[]) => (
      <MessageRow
        label={t(`${E}.allowed`)}
        description={t(`${E}.allowedDescription`)}
        error={issueFor(id, "allowed")}
        value={toLines(value)}
        onChange={(text) => patchRule(id, { allowed: fromLines(text) })}
        placeholder={t(`${E}.allowedPlaceholder`)}
      />
    )
    const bannedWords = (id: "words" | "profiles", value: string[]) => (
      <MessageRow
        label={t(`${E}.words`)}
        description={t(`${E}.wordsDescription`)}
        error={issueFor(id, "words")}
        value={toLines(value)}
        onChange={(text) => patchRule(id, { words: fromLines(text) })}
        placeholder={t(`${E}.wordsPlaceholder`)}
      />
    )

    return (
      <SettingsPage
        title={t(`${E}.rules.${ruleId}.name`)}
        description={t(`${E}.rules.${ruleId}.description`)}
        back={back}
        form={form}
        notice={
          <>
            {status && status !== "active" && status !== "paused" && (
              <Notice tone="warning" title={t(`${E}.status.${status}`)}>
                {t(`${E}.statusHelp.${status}`)}
              </Notice>
            )}
            {serverNotice}
          </>
        }
      >
        <Section>
          <SwitchRow
            label={t(`${E}.enable`)}
            value={rule.enabled}
            onChange={(enabled) => patchRule(ruleId, { enabled })}
          />
          {ruleId === "words" && (
            <>
              {bannedWords("words", words.words)}
              {allowedWords("words", words.allowed)}
            </>
          )}
          {ruleId === "profiles" && (
            <>
              {bannedWords("profiles", profiles.words)}
              {allowedWords("profiles", profiles.allowed)}
            </>
          )}
          {ruleId === "invites" && (
            <TextListRow
              label={t(`${E}.allowedInvites`)}
              error={issueFor("invites", "allowed")}
              value={invites.allowed}
              onChange={(allowed) => patchRule("invites", { allowed })}
              addLabel={t(`${E}.addInvite`)}
              itemLabel={(index) => t(`${E}.invite`, { index: index + 1 })}
              removeLabel={t(`${E}.remove`)}
              placeholder="discord.gg/monserveur"
              max={DISCORD_AUTOMOD_LIMITS.invites}
            />
          )}
          {ruleId === "links" && (
            <TextListRow
              label={t(`${E}.allowedSites`)}
              error={issueFor("links", "allowed")}
              value={links.allowed}
              onChange={(allowed) => patchRule("links", { allowed })}
              addLabel={t(`${E}.addSite`)}
              itemLabel={(index) => t(`${E}.site`, { index: index + 1 })}
              removeLabel={t(`${E}.remove`)}
              placeholder="youtube.com"
              max={DISCORD_AUTOMOD_LIMITS.domains}
            />
          )}
          {ruleId === "mentions" && (
            <>
              <NumberRow
                label={t(`${E}.mentionLimit`)}
                error={issueFor("mentions", "limit")}
                value={mentions.limit}
                onChange={(limit) => patchRule("mentions", { limit })}
                min={1}
                max={DISCORD_AUTOMOD_LIMITS.mentions}
              />
              <SwitchRow
                label={t(`${E}.raid`)}
                description={t(`${E}.raidDescription`)}
                value={mentions.raid_protection}
                onChange={(raid_protection) => patchRule("mentions", { raid_protection })}
              />
            </>
          )}
          {ruleId === "presets" && allowedWords("presets", presets.allowed)}
        </Section>

        {ruleId === "words" && (
          <Section title={t(`${E}.optionsTitle`)}>
            <SwitchRow
              label={t(`${E}.partial`)}
              description={t(`${E}.partialDescription`)}
              value={words.partial}
              onChange={(partial) => patchRule("words", { partial })}
            />
            <SwitchRow
              label={t(`${E}.antiBypass`)}
              description={t(`${E}.antiBypassDescription`)}
              value={words.anti_bypass}
              onChange={(anti_bypass) => patchRule("words", { anti_bypass })}
            />
          </Section>
        )}

        {ruleId === "presets" && (
          <Section title={t(`${E}.categoriesTitle`)}>
            <ChecksRow
              label={t(`${E}.categoriesTitle`)}
              options={DISCORD_AUTOMOD_CATEGORIES.map((c) => ({ value: c, label: t(`${E}.categories.${c}`) }))}
              value={presets.categories}
              onChange={(next) =>
                patchRule("presets", {
                  categories: DISCORD_AUTOMOD_CATEGORIES.filter((c: DiscordAutomodCategory) => next.includes(c)),
                })
              }
            />
          </Section>
        )}

        {"message" in rule && (
          <Section title={t(`${E}.blockedTitle`)}>
            <MessageRow
              label={t(`${E}.message`)}
              description={t(`${E}.messageDescription`)}
              value={rule.message}
              onChange={(message) => patchRule(ruleId as "spam", { message })}
              placeholder={t(`${E}.messagePlaceholder`)}
              maxLength={DISCORD_AUTOMOD_LIMITS.message}
            />
            {"timeout_seconds" in rule && (
              <SelectRow
                label={t(`${E}.timeout`)}
                description={t(`${E}.timeoutDescription`)}
                value={String(rule.timeout_seconds)}
                onChange={(value) => patchRule(ruleId as "scams", { timeout_seconds: Number(value) })}
                options={withCurrent(TIMEOUT_CHOICES, rule.timeout_seconds).map((seconds) => ({
                  value: String(seconds),
                  label: seconds === 0 ? t(`${E}.noTimeout`) : duration(t, seconds),
                }))}
              />
            )}
          </Section>
        )}
      </SettingsPage>
    )
  }

  const steps = draft?.escalation.steps ?? []
  const stepSummary = (step: DiscordAutomodStep) => {
    if (step.action === "mute") return duration(t, step.duration_seconds || 3600)
    if (step.action !== "ban") return undefined
    return step.duration_seconds ? duration(t, step.duration_seconds) : t(`${E}.permanent`)
  }

  /* --------------------------------------------------- sanctions, paliers */

  if (!loading && view === "escalation") {
    const setSteps = (next: DiscordAutomodStep[]) =>
      patch({ escalation: { ...draft.escalation, steps: [...next].sort((a, b) => a.count - b.count) } })
    const canAdd = steps.length < DISCORD_AUTOMOD_LIMITS.steps

    return (
      <>
        <SettingsPage
          title={t(`${E}.escalation`)}
          description={t(`${E}.escalationDescription`)}
          back={back}
          form={form}
          notice={serverNotice}
        >
          <Section>
            <SelectRow
              label={t(`${E}.window`)}
              value={String(draft.escalation.window_minutes)}
              onChange={(value) => patch({ escalation: { ...draft.escalation, window_minutes: Number(value) } })}
              options={withCurrent(WINDOW_CHOICES, draft.escalation.window_minutes).map((minutes) => ({
                value: String(minutes),
                label: duration(t, minutes * 60),
              }))}
            />
          </Section>
          <Section
            title={t(`${E}.steps`)}
            action={
              steps.length > 0 &&
              canAdd && <Action label={t(`${E}.addStep`)} icon={AddIcon} onClick={() => setEditedStep("new")} />
            }
          >
            {steps.length === 0 ? (
              <LinkRow label={t(`${E}.addStep`)} value={t(`${E}.noStep`)} onClick={() => setEditedStep("new")} />
            ) : (
              steps.map((step, index) => (
                <ItemRow
                  key={step.count}
                  title={t(`${E}.stepName`, { count: step.count, action: t(`${E}.actions.${step.action}`) })}
                  description={stepSummary(step)}
                  onOpen={() => setEditedStep(index)}
                />
              ))
            )}
          </Section>
        </SettingsPage>
        {editedStep !== null && (
          <StepModal
            step={editedStep === "new" ? null : steps[editedStep]}
            taken={steps.filter((_, i) => i !== editedStep).map((s) => s.count)}
            onClose={() => setEditedStep(null)}
            onSubmit={(step) => {
              setSteps([...steps.filter((_, i) => i !== editedStep), step])
              setEditedStep(null)
            }}
            onRemove={() => {
              setSteps(steps.filter((_, i) => i !== editedStep))
              setEditedStep(null)
            }}
          />
        )}
      </>
    )
  }

  /* ----------------------------------------------------------- exceptions */

  if (!loading && view === "exemptions") {
    return (
      <SettingsPage
        title={t(`${E}.exemptions`)}
        description={t(`${E}.exemptionsDescription`)}
        back={back}
        form={form}
        notice={serverNotice}
      >
        <Section>
          <RolesRow
            label={t(`${E}.exemptRoles`)}
            value={draft.exempt_role_ids}
            roles={roleOptions}
            includeManaged
            max={DISCORD_AUTOMOD_LIMITS.exempt_roles}
            onChange={(exempt_role_ids) => patch({ exempt_role_ids })}
            placeholder={t(`${E}.addRole`)}
          />
          <ChannelsRow
            label={t(`${E}.exemptChannels`)}
            value={draft.exempt_channel_ids}
            channels={exemptChannels}
            types={["text", "announcement", "voice", "category", "forum"]}
            max={DISCORD_AUTOMOD_LIMITS.exempt_channels}
            onChange={(exempt_channel_ids) => patch({ exempt_channel_ids })}
            placeholder={t(`${E}.addChannel`)}
          />
        </Section>
      </SettingsPage>
    )
  }

  /* -------------------------------------------------------------- accueil */

  const exemptionSummary = [
    draft?.exempt_role_ids.length ? t(`${E}.roleCount`, { count: draft.exempt_role_ids.length }) : null,
    draft?.exempt_channel_ids.length ? t(`${E}.channelCount`, { count: draft.exempt_channel_ids.length }) : null,
  ]
    .filter(Boolean)
    .join(", ")

  return (
    <ModulePage
      moduleId={MODULE_ID}
      loading={loading}
      error={loadError}
      onRetry={() => {
        setIsLoading(true)
        setAttempt((n) => n + 1)
      }}
      onReset={handleReset}
      resetNote={t(`${E}.resetNote`)}
      form={form}
      notice={
        <>
          {statuses === null && isConfigured && (
            <Notice tone="warning" title={t(`${E}.unreadableTitle`)}>
              {t(`${E}.unreadableDescription`)}
            </Notice>
          )}
          {serverNotice}
        </>
      }
    >
      {draft && (
        <>
          <Section title={t(`${E}.rulesTitle`)} description={t(`${E}.rulesDescription`)}>
            {DISCORD_AUTOMOD_RULES.map((id) => {
              const status = statusOf(id)
              const issue = issues.find((i) => i.rule === id)
              return (
                <ItemRow
                  key={id}
                  title={t(`${E}.rules.${id}.name`)}
                  description={issue ? t(`${E}.errors.${issue.key}`, issue.params) : t(`${E}.rules.${id}.description`)}
                  tag={
                    status && (
                      <Status
                        tone={status === "active" ? "success" : status === "paused" ? "neutral" : "warning"}
                        label={t(`${E}.status.${status}`)}
                      />
                    )
                  }
                  enabled={draft.protections[id].enabled}
                  onEnabledChange={(enabled) => patchRule(id, { enabled })}
                  onOpen={() => setSearchParams({ rule: id })}
                />
              )
            })}
          </Section>

          <Section title={t(`${E}.followUpTitle`)}>
            <ChannelRow
              label={t(`${E}.alerts`)}
              description={t(`${E}.alertsDescription`)}
              value={draft.alert_channel_id}
              types={["text", "announcement"]}
              optional
              onChange={(alert_channel_id) => patch({ alert_channel_id })}
              placeholder={t(`${E}.noAlerts`)}
            />
            <LinkRow
              label={t(`${E}.escalation`)}
              value={steps.length ? t(`${E}.stepCount`, { count: steps.length }) : t(`${E}.noStep`)}
              onClick={() => setSearchParams({ view: "escalation" })}
            />
            <LinkRow
              label={t(`${E}.exemptions`)}
              value={exemptionSummary || t(`${E}.noExemption`)}
              onClick={() => setSearchParams({ view: "exemptions" })}
            />
          </Section>
        </>
      )}
    </ModulePage>
  )
}

interface StepModalProps {
  /** `null` : un nouveau palier. */
  step: DiscordAutomodStep | null
  /** Nombres de blocages déjà pris par les autres paliers. */
  taken: number[]
  onClose: () => void
  onSubmit: (step: DiscordAutomodStep) => void
  onRemove: () => void
}

function StepModal({ step, taken, onClose, onSubmit, onRemove }: StepModalProps) {
  const { t } = useTranslation()
  const [count, setCount] = useState(step?.count ?? (Math.max(0, ...taken) + 3))
  const [action, setAction] = useState<DiscordAutomodAction>(step?.action ?? "mute")
  const [mute, setMute] = useState(step?.action === "mute" && step.duration_seconds ? step.duration_seconds : 3600)
  const [ban, setBan] = useState(step?.action === "ban" ? step.duration_seconds : 0)

  const L = DISCORD_AUTOMOD_LIMITS
  const countError = taken.includes(count)
    ? t(`${E}.errors.stepTaken`)
    : !Number.isInteger(count) || count < 1 || count > L.step_count
      ? t(`${E}.errors.stepCount`, { max: L.step_count })
      : undefined
  const muteError = action === "mute" && !(mute >= 60 && mute <= L.mute_seconds) ? t(`${E}.errors.mute`) : undefined
  const banError = action === "ban" && !(ban === 0 || (ban >= 60 && ban <= L.ban_seconds)) ? t(`${E}.errors.ban`) : undefined

  return (
    <Modal
      title={step ? t(`${E}.editStep`) : t(`${E}.addStep`)}
      onClose={onClose}
      submit={{
        label: step ? t(`${E}.apply`) : t(`${E}.add`),
        disabled: Boolean(countError || muteError || banError),
        onClick: () =>
          onSubmit({
            id: `at${count}`,
            count,
            action,
            duration_seconds: action === "mute" ? mute : action === "ban" ? ban : 0,
          }),
      }}
    >
      <ModalFields>
        <NumberRow
          label={t(`${E}.stepBlocks`)}
          error={countError}
          value={count}
          onChange={setCount}
          min={1}
          max={L.step_count}
        />
        <SelectRow
          label={t(`${E}.sanction`)}
          value={action}
          onChange={(value) => setAction(value as DiscordAutomodAction)}
          options={DISCORD_AUTOMOD_ACTIONS.map((a) => ({ value: a, label: t(`${E}.actions.${a}`) }))}
        />
        {action === "mute" && (
          <DurationRow
            label={t(`${E}.durationLabel`)}
            error={muteError}
            value={mute}
            onChange={setMute}
            units={["min", "h", "d"]}
          />
        )}
        {action === "ban" && (
          <ChoiceRow
            label={t(`${E}.durationLabel`)}
            value={ban === 0 ? "permanent" : "temporary"}
            onChange={(value) => setBan(value === "permanent" ? 0 : 7 * 86400)}
            options={[
              { value: "permanent", label: t(`${E}.permanent`) },
              { value: "temporary", label: t(`${E}.temporary`) },
            ]}
          />
        )}
        {action === "ban" && ban !== 0 && (
          <DurationRow label={t(`${E}.banFor`)} error={banError} value={ban} onChange={setBan} units={["h", "d"]} />
        )}
        {step && (
          <DangerRow
            label={t(`${E}.removeStep`)}
            action={t(`${E}.delete`)}
            confirm={{ title: t(`${E}.removeStepTitle`), description: t(`${E}.removeStepDescription`) }}
            onConfirm={onRemove}
          />
        )}
      </ModalFields>
    </Modal>
  )
}
