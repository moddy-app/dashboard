import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { ModulePage, Notice, RolesRow, Section } from "@/components/kit"
import { useGuildContext } from "@/contexts/GuildContext"
import { getGuildTag, type GuildTagInfo } from "@/services/auto-role"
import { ApiError } from "@/lib/auth"
import { botTopRolePosition, isRoleAboveBot } from "@/lib/altguard"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import type { AutoRoleConfig, Role } from "@/types/api"

const MODULE_ID = "auto_role"
/** Même plafond que le sélecteur du panneau `/config` côté bot. */
const MAX_ROLES = 25
const GUILD_TAGS_FEATURE = "GUILD_TAGS"
const KNOWN_ERRORS = [
  "auto_role_role_not_found",
  "auto_role_everyone",
  "auto_role_managed",
  "auto_role_too_high",
  "auto_role_missing_permission",
] as const

interface Lists {
  member: string[]
  bot: string[]
  tag: string[]
}

/** Ancien format `role_ids` lu comme `member_roles`. */
function readLists(config: AutoRoleConfig | undefined): Lists {
  const strings = (v: unknown) => (Array.isArray(v) ? v.map(String) : [])
  const member = strings(config?.member_roles)
  return {
    member: member.length > 0 ? member : strings(config?.role_ids),
    bot: strings(config?.bot_roles),
    tag: strings(config?.tag_roles),
  }
}

const sameList = (a: string[], b: string[]) => [...a].sort().join(",") === [...b].sort().join(",")
const isEmpty = (l: Lists) => l.member.length === 0 && l.bot.length === 0 && l.tag.length === 0

interface SaveProblem {
  /** Code connu (traduit) ou `null` : on montre alors le message du backend. */
  code: string | null
  message: string
  roleIds: string[]
}

function toProblem(e: unknown): SaveProblem | null {
  if (!(e instanceof ApiError) || e.status !== 422) return null
  const body = e.body ?? {}
  const raw = String(body.code ?? body.error ?? "")
  const code = (KNOWN_ERRORS as readonly string[]).includes(raw) ? raw : null
  const roleIds = Array.isArray(body.role_ids) ? body.role_ids.map(String) : []
  return { code, message: e.message, roleIds }
}

export function AutoRolePage() {
  const { selectedGuildId, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }

  return <AutoRoleForm key={selectedGuildId} />
}

function AutoRoleForm() {
  const { t } = useTranslation()
  const { guildDetail, roles, modules, updateModule, disableModule } = useGuildContext()
  const guildId = guildDetail?.guild_id ?? null

  const saved = readLists(modules[MODULE_ID] as AutoRoleConfig | undefined)

  /** `null` tant que rien n'est modifié : la page suit alors la config enregistrée. */
  const [edited, setEdited] = useState<Lists | null>(null)
  const [tagInfo, setTagInfo] = useState<GuildTagInfo | null>(null)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<SaveProblem | null>(null)

  useEffect(() => {
    if (!guildId) return
    let cancelled = false
    getGuildTag(guildId)
      .then((info) => {
        if (!cancelled) setTagInfo(info)
      })
      .catch((e) => logger.warn(`module:${MODULE_ID}`, "Guild tag lookup failed", e))
    return () => {
      cancelled = true
    }
  }, [guildId])

  const draft = edited ?? saved
  const dirty =
    !sameList(draft.member, saved.member) || !sameList(draft.bot, saved.bot) || !sameList(draft.tag, saved.tag)

  // `supported: null` (Discord injoignable) retombe sur les features déjà chargées.
  const tagSupported = tagInfo?.supported ?? (guildDetail?.features ?? []).includes(GUILD_TAGS_FEATURE)
  // Des rôles déjà enregistrés gardent la section visible : sinon impossible de les retirer.
  const showTagSection = tagSupported || saved.tag.length > 0 || draft.tag.length > 0

  const botTop = botTopRolePosition(roles)
  const disabledReason = (role: Role) => (isRoleAboveBot(role, botTop) ? t("modules.auto_role.aboveBot") : null)

  const discard = () => {
    setEdited(null)
    setProblem(null)
  }

  const save = async () => {
    setSaving(true)
    setProblem(null)
    try {
      if (isEmpty(draft)) {
        await disableModule(MODULE_ID)
        toast.success(t("modules.auto_role.disabledSuccess"))
      } else {
        await updateModule(MODULE_ID, { member_roles: draft.member, bot_roles: draft.bot, tag_roles: draft.tag })
        toast.success(t("modules.saved"))
      }
      setEdited(null)
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Save failed", e)
      const p = toProblem(e)
      if (p) setProblem(p)
      else handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    await disableModule(MODULE_ID)
    discard()
  }

  const rolesRow = (key: keyof Lists, label: string, hint?: string) => (
    <RolesRow
      label={label}
      // La limite ne se dit qu'au moment où elle bloque.
      description={draft[key].length >= MAX_ROLES ? t("modules.auto_role.max", { max: MAX_ROLES }) : hint}
      value={draft[key]}
      onChange={(v) => setEdited({ ...draft, [key]: v })}
      max={MAX_ROLES}
      disabledReason={disabledReason}
      placeholder={t("modules.auto_role.addRole")}
    />
  )

  const faultyNames = (problem?.roleIds ?? []).map((id) => roles.find((r) => r.id === id)?.name ?? id)
  const offerReset = dirty && isEmpty(draft) && !isEmpty(saved)

  return (
    <ModulePage
      moduleId={MODULE_ID}
      onReset={reset}
      form={{ dirty, saving, onSave: save, onDiscard: discard }}
      notice={
        (problem || offerReset) && (
          <>
            {problem && (
              <Notice
                tone="danger"
                title={problem.code ? t(`modules.auto_role.errors.${problem.code}`) : problem.message}
                items={faultyNames}
              />
            )}
            {offerReset && (
              <Notice
                tone="warning"
                title={t("modules.auto_role.emptyHint")}
                action={{ label: t("modules.stateControl.reset"), onClick: () => void save(), pending: saving }}
              />
            )}
          </>
        )
      }
    >
      <Section title={t("modules.auto_role.arrivalTitle")}>
        {rolesRow("member", t("modules.auto_role.memberLabel"))}
        {rolesRow("bot", t("modules.auto_role.botLabel"))}
      </Section>
      {showTagSection && (
        <Section title={t("modules.auto_role.tagTitle")}>
          {rolesRow(
            "tag",
            tagInfo?.tag
              ? t("modules.auto_role.tagLabelWithTag", { tag: tagInfo.tag })
              : t("modules.auto_role.tagLabel"),
            t("modules.auto_role.tagDescription")
          )}
        </Section>
      )}
    </ModulePage>
  )
}
