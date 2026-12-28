import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import {
  AddRow,
  ChannelRow,
  ModulePage,
  Notice,
  NumberRow,
  RoleRow,
  Section,
  StepCard,
  Steps,
} from "@/components/kit"
import { CountingIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { botTopRolePosition, isRoleAboveBot } from "@/lib/altguard"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { resolveChannelId } from "@/lib/utils"
import { CHANNEL_TYPES } from "@/types/api"
import type { CountingConfig, Role } from "@/types/api"

const MODULE_ID = "counting"
/** Mêmes plafonds que le bot (`core/counting/rules.py`). */
const MAX_MILESTONES = 10
const MAX_MILESTONE = 1_000_000
const MAX_GOAL = 1_000_000_000_000
const KNOWN_ERRORS = [
  "counting_channel_required",
  "counting_channel_invalid",
  "counting_missing_permission",
  "counting_role_everyone",
  "counting_role_managed",
  "counting_role_too_high",
  "counting_weekly_role_milestone",
] as const
const PERMISSIONS = [
  "view_channel",
  "send_messages",
  "manage_messages",
]

/** `key` ne sert qu'à l'écran : le palier se modifie, il ne peut pas servir d'identité. */
interface Milestone {
  key: number
  count: number
  role_id: string | null
}

interface Draft {
  channel_id: string | null
  milestones: Milestone[]
  goal: number | null
  weekly_role_id: string | null
}

interface SaveProblem {
  title: string
  items: string[]
}

/** La forme comparée et envoyée : sans les clés d'écran. */
const payload = (d: Draft) => ({
  channel_id: d.channel_id,
  milestones: d.milestones.map(({ count, role_id }) => ({ count, role_id })),
  goal: d.goal,
  weekly_role_id: d.weekly_role_id,
})

/** Erreurs du brouillon, en clés i18n. */
function validate(draft: Draft): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!draft.channel_id) errors.channel_id = "modules.counting.channelRequired"
  const seen = new Set<number>()
  for (const m of draft.milestones) {
    if (!Number.isInteger(m.count) || m.count < 1 || m.count > MAX_MILESTONE) {
      errors[`count.${m.key}`] = "modules.counting.countRange"
    } else if (seen.has(m.count)) {
      errors[`count.${m.key}`] = "modules.counting.countTaken"
    }
    seen.add(m.count)
    if (!m.role_id) errors[`role.${m.key}`] = "modules.counting.roleRequired"
  }
  if (draft.goal !== null && (!Number.isInteger(draft.goal) || draft.goal < 1 || draft.goal > MAX_GOAL)) {
    errors.goal = "modules.counting.goalRange"
  }
  if (draft.weekly_role_id && draft.milestones.some((m) => m.role_id === draft.weekly_role_id)) {
    errors.weekly_role_id = "modules.counting.weeklyTaken"
  }
  return errors
}

/** Le formulaire n'est monté qu'une fois les salons et la config disponibles. */
export function CountingPage() {
  const { selectedGuildId, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }

  return <CountingForm key={selectedGuildId} />
}

function CountingForm() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, modules, updateModule, disableModule } = useGuildContext()

  const textChannels = channels.filter(
    (c) => c.type === CHANNEL_TYPES.TEXT || c.type === CHANNEL_TYPES.ANNOUNCEMENT
  )
  const config = modules.counting as (CountingConfig & { state?: string }) | undefined
  const saved: Draft = {
    channel_id: resolveChannelId(config?.channel_id ?? "", textChannels.map((c) => c.id)) || null,
    milestones: (config?.milestones ?? []).map((m, i) => ({ key: i, count: m.count, role_id: String(m.role_id) })),
    goal: config?.goal ?? null,
    weekly_role_id: config?.weekly_role_id ? String(config.weekly_role_id) : null,
  }

  /** `null` tant que rien n'est modifié : la page suit alors la config enregistrée. */
  const [edited, setEdited] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  /** Une fois « Enregistrer » tenté, les erreurs suivent la saisie. */
  const [attempted, setAttempted] = useState(false)
  const [problem, setProblem] = useState<SaveProblem | null>(null)

  const draft = edited ?? saved
  const dirty = JSON.stringify(payload(draft)) !== JSON.stringify(payload(saved))
  const errors = attempted ? validate(draft) : {}
  const errorFor = (field: string) => (errors[field] ? t(errors[field]) : undefined)

  const botTop = botTopRolePosition(roles)
  const disabledReason = (role: Role) => (isRoleAboveBot(role, botTop) ? t("modules.counting.aboveBot") : null)

  const patch = (changes: Partial<Draft>) => {
    setEdited({ ...draft, ...changes })
    setProblem(null)
  }
  const patchMilestone = (key: number, changes: Partial<Milestone>) =>
    patch({ milestones: draft.milestones.map((m) => (m.key === key ? { ...m, ...changes } : m)) })

  const addMilestone = () => {
    const highest = Math.max(0, ...draft.milestones.map((m) => m.count).filter(Number.isFinite))
    const key = Math.max(-1, ...draft.milestones.map((m) => m.key)) + 1
    patch({ milestones: [...draft.milestones, { key, count: Math.min(highest + 100, MAX_MILESTONE), role_id: null }] })
  }

  const discard = () => {
    setEdited(null)
    setAttempted(false)
    setProblem(null)
  }

  /** Refus du backend, traduit ; `null` si ce n'en est pas un que l'on connaît. */
  const toProblem = (e: unknown): SaveProblem | null => {
    if (!(e instanceof ApiError) || e.status !== 422) return null
    const body = e.body ?? {}
    const raw = String(body.code ?? body.error ?? "")
    if (!(KNOWN_ERRORS as readonly string[]).includes(raw)) return { title: e.message, items: [] }
    const roleIds = Array.isArray(body.role_ids) ? body.role_ids.map(String) : []
    const missing = Array.isArray(body.missing) ? body.missing.map(String) : []
    return {
      title: t(`modules.counting.errors.${raw}`),
      items: [
        ...roleIds.map((id) => `@${roles.find((r) => r.id === id)?.name ?? id}`),
        ...missing.map((p) => (PERMISSIONS.includes(p) ? t(`modules.counting.permissions.${p}`) : p)),
      ],
    }
  }

  const save = async () => {
    if (!selectedGuildId) return
    setAttempted(true)
    setProblem(null)
    if (Object.keys(validate(draft)).length > 0) return
    logger.event(`module:${MODULE_ID}`, "Submit", draft)

    setSaving(true)
    try {
      // `state` repart avec la config : sans lui, un module en pause s'afficherait actif.
      await updateModule(MODULE_ID, { ...payload(draft), ...(config?.state ? { state: config.state } : {}) })
      setEdited(null)
      setAttempted(false)
      toast.success(t("modules.saved"))
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Save failed", e)
      const refusal = toProblem(e)
      if (refusal) setProblem(refusal)
      else handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    await disableModule(MODULE_ID)
    discard()
  }

  return (
    <ModulePage
      moduleId={MODULE_ID}
      onReset={reset}
      resetNote={t("modules.counting.resetNote")}
      form={{ dirty, saving, onSave: save, onDiscard: discard }}
      notice={problem && <Notice tone="danger" title={problem.title} items={problem.items} />}
    >
      <Section title={t("modules.counting.gameTitle")} description={t("modules.counting.gameDescription")}>
        <ChannelRow
          label={t("modules.counting.channel")}
          error={errorFor("channel_id")}
          value={draft.channel_id}
          onChange={(channel_id) => patch({ channel_id })}
          channels={textChannels}
          placeholder={t("modules.selectChannel")}
        />
      </Section>

      <Section title={t("modules.counting.challengeTitle")}>
        <NumberRow
          label={t("modules.counting.goal")}
          description={t("modules.counting.goalDescription")}
          error={errorFor("goal")}
          value={draft.goal ?? Number.NaN}
          onChange={(goal) => patch({ goal: Number.isNaN(goal) ? null : goal })}
          min={1}
          max={MAX_GOAL}
        />
        <RoleRow
          label={t("modules.counting.weeklyRole")}
          description={t("modules.counting.weeklyRoleDescription")}
          error={errorFor("weekly_role_id")}
          value={draft.weekly_role_id}
          onChange={(weekly_role_id) => patch({ weekly_role_id })}
          disabledReason={disabledReason}
          placeholder={t("modules.counting.chooseRole")}
          optional
        />
      </Section>

      <Steps title={t("modules.counting.milestonesTitle")} description={t("modules.counting.milestonesDescription")}>
        {draft.milestones.map((m) => (
          <StepCard
            key={m.key}
            icon={CountingIcon}
            title={
              Number.isInteger(m.count) && m.count > 0
                ? t("modules.counting.milestone", { count: m.count })
                : t("modules.counting.newMilestone")
            }
            removeLabel={t("modules.counting.removeMilestone")}
            onRemove={() => patch({ milestones: draft.milestones.filter((o) => o.key !== m.key) })}
          >
            <NumberRow
              label={t("modules.counting.count")}
              error={errorFor(`count.${m.key}`)}
              value={m.count}
              onChange={(count) => patchMilestone(m.key, { count })}
              min={1}
              max={MAX_MILESTONE}
            />
            <RoleRow
              label={t("modules.counting.role")}
              error={errorFor(`role.${m.key}`)}
              value={m.role_id}
              onChange={(role_id) => patchMilestone(m.key, { role_id })}
              disabledReason={disabledReason}
              placeholder={t("modules.counting.chooseRole")}
            />
          </StepCard>
        ))}
        {draft.milestones.length < MAX_MILESTONES && (
          <AddRow label={t("modules.counting.addMilestone")} onClick={addMilestone} />
        )}
      </Steps>
    </ModulePage>
  )
}
