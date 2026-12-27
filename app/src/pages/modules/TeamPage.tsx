import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { LinkRow, ModulePage, Notice, Section } from "@/components/kit"
import { TeamIcon } from "@/components/kit/icons"
import { RecruitmentViews } from "@/components/recruitment/recruitment-views"
import { useRecruitment } from "@/components/recruitment/use-recruitment"
import { HierarchyView } from "@/components/staff/hierarchy-views"
import { AbsencesView, CommonRolesView, RanksView } from "@/components/staff/settings-views"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { sanctionBlockedError } from "@/lib/sanctions"
import { allGrades, errorCode, errorRoleIds, hierarchyProblem, normalizeStaffConfig } from "@/lib/staff"
import { saveStaffConfig } from "@/services/team"
import type { StaffConfig } from "@/types/staff"

const E = "modules.staff"

export function TeamPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData, selectedGuildId } = useGuildContext()
  if (guildError || isLoadingGuild || !isGuildReady) {
    return <ModulePage moduleId="staff" loading={!guildError} error={guildError} onRetry={refreshGuildData}>{null}</ModulePage>
  }
  return <TeamView key={selectedGuildId} />
}

// Un seul écran pour deux modules du bot (`staff` et `recruitment`), chacun avec
// son brouillon. `?view=hierarchy|common|ranks|absences|recruitment`.
function TeamView() {
  const { t } = useTranslation()
  const { selectedGuildId, modules, roles, syncModule, disableModule } = useGuildContext()
  const guildId = selectedGuildId as string
  const gates = useSanctionGates(guildId)
  const [params, setParams] = useSearchParams()
  const recruitment = useRecruitment(guildId)

  const stored = normalizeStaffConfig(modules.staff)
  /** `null` : rien de modifié. */
  const [edited, setEdited] = useState<StaffConfig | null>(null)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const config = edited ?? stored
  const dirty = edited !== null && JSON.stringify(edited) !== JSON.stringify(stored)
  const change = (next: StaffConfig) => {
    setEdited(next)
    setServerError(null)
  }
  const channelMissing = config.absences.enabled && config.absences.approval_required && !config.absences.channel_id

  const save = async () => {
    if (!(modules.staff && Object.keys(modules.staff).length) && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), { title: t("modules.saveError") })
      return
    }
    const problem = hierarchyProblem(config) ?? (channelMissing ? "staff_channel_required" : null)
    if (problem) {
      setTried(true)
      toast.error(t("modules.saveError"), { description: t(`${E}.errors.${problem}`) })
      return
    }
    setSaving(true)
    setServerError(null)
    try {
      const saved = await saveStaffConfig(guildId, config)
      syncModule("staff", { ...(modules.staff ?? {}), ...saved })
      setEdited(null)
      setTried(false)
      toast.success(t(`${E}.saved`))
    } catch (e) {
      logger.error("module:staff", "Save failed", e)
      const code = errorCode(e)
      // Le brouillon reste : on dit quel rôle bloque pour corriger et réessayer.
      const names = errorRoleIds(e).map((id) => roles.find((r) => String(r.id) === id)?.name ?? id)
      const message = t(`${E}.errors.${code}`, { defaultValue: "", roles: names.join(", ") || t(`${E}.errors.thisRole`) })
      if (message) {
        setServerError(message)
        toast.error(t("modules.saveError"), { description: message })
      } else handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setSaving(false)
    }
  }

  const form = {
    dirty,
    saving,
    onSave: save,
    onDiscard: () => {
      setEdited(null)
      setTried(false)
      setServerError(null)
    },
  }
  // Un seul brouillon à l'écran : les deux modules s'enregistrent ensemble, où qu'on soit.
  const both = {
    dirty: dirty || recruitment.dirty,
    saving: saving || recruitment.saving,
    onSave: async () => {
      if (dirty) await save()
      if (recruitment.dirty) await recruitment.save()
    },
    onDiscard: () => {
      form.onDiscard()
      recruitment.discard()
    },
  }

  const notice = serverError && <Notice tone="danger" title={t("modules.saveError")}>{serverError}</Notice>
  const back = { label: t(`${E}.name`), onClick: () => setParams({}) }
  const view = params.get("view")
  const page = { config, onChange: change, form: both, notice, back }

  if (view === "hierarchy") return <HierarchyView {...page} />
  if (view === "common") return <CommonRolesView {...page} />
  if (view === "ranks") return <RanksView {...page} />
  if (view === "absences") {
    return <AbsencesView {...page} channelError={tried && channelMissing ? t(`${E}.errors.staff_channel_required`) : undefined} />
  }
  if (view === "recruitment") return <RecruitmentViews form={both} recruitment={recruitment} staff={config} back={back} />

  const grades = allGrades(config).length
  const common = new Set([...config.staff_role_ids, ...config.poles.flatMap((p) => p.role_ids)]).size
  const positions = recruitment.draft?.positions ?? []
  const paused = (modules.recruitment as { state?: string } | undefined)?.state === "paused"
  return (
    <ModulePage
      moduleId="staff"
      link={{ label: t(`${E}.viewTeam`), to: `/servers/${guildId}/team`, icon: TeamIcon }}
      form={both}
      notice={notice}
      onReset={async () => {
        for (const id of ["staff", "recruitment"]) if (modules[id]) await disableModule(id)
        setEdited(null)
        recruitment.reload()
      }}
      resetNote={t(`${E}.resetNote`)}
    >
      <Section>
        <LinkRow
          label={t(`${E}.hierarchy.title`)}
          value={
            grades
              ? [config.poles.length ? t(`${E}.poleCount`, { count: config.poles.length }) : null, t(`${E}.gradeCount`, { count: grades })].filter(Boolean).join(" · ")
              : t(`${E}.toConfigure`)
          }
          onClick={() => setParams({ view: "hierarchy" })}
        />
        <LinkRow label={t(`${E}.common.title`)} value={common ? t(`${E}.common.count`, { count: common }) : t(`${E}.common.none`)} onClick={() => setParams({ view: "common" })} />
        <LinkRow label={t(`${E}.ranks.title`)} value={t(config.ranks.enabled ? `${E}.on` : `${E}.off`)} onClick={() => setParams({ view: "ranks" })} />
        <LinkRow
          label={t(`${E}.absences.title`)}
          value={t(config.absences.enabled ? `${E}.on` : `${E}.off`)}
          error={channelMissing && tried ? t(`${E}.errors.staff_channel_required`) : undefined}
          onClick={() => setParams({ view: "absences" })}
        />
        <LinkRow
          label={t("modules.recruitment.name")}
          value={
            positions.length
              ? paused
                ? t("modules.status.paused")
                : t(`${E}.positionSummary`, { count: positions.length, open: positions.filter((p) => p.open).length })
              : t(`${E}.toConfigure`)
          }
          onClick={() => setParams({ view: "recruitment" })}
        />
      </Section>
    </ModulePage>
  )
}
