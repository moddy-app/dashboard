import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { validateRecruitment } from "@/lib/recruitment"
import { sanctionBlockedError } from "@/lib/sanctions"
import { errorCode } from "@/lib/staff"
import { getRecruitmentConfig, saveRecruitmentConfig } from "@/services/recruitment"
import type { RecruitmentConfig } from "@/types/recruitment"

const E = "modules.recruitment"

/** Brouillon du recrutement : sa config a sa propre route. */
export function useRecruitment(guildId: string) {
  const { t } = useTranslation()
  const { modules, syncModule } = useGuildContext()
  const gates = useSanctionGates(guildId)
  const [saved, setSaved] = useState<RecruitmentConfig | null>(null)
  const [draft, setDraft] = useState<RecruitmentConfig | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  /** Un enregistrement refusé : les oublis sont signalés jusqu'à correction. */
  const [tried, setTried] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    getRecruitmentConfig(guildId).then(
      (config) => {
        if (!active) return
        setSaved(config)
        setDraft(config)
        setLoadError(null)
      },
      (e) => {
        logger.error("module:recruitment", "Load failed", e)
        if (active) setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      }
    )
    return () => {
      active = false
    }
  }, [guildId, attempt])

  const patch = useCallback((changes: Partial<RecruitmentConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
    setServerError(null)
  }, [])

  const dirty = Boolean(saved && draft && JSON.stringify(saved) !== JSON.stringify(draft))
  const issues = tried && draft ? validateRecruitment(draft) : []

  const save = async () => {
    if (!draft) return
    const stored_ = modules.recruitment
    if (!(stored_ && Object.keys(stored_).length) && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), { title: t("modules.saveError") })
      return
    }
    const found = validateRecruitment(draft)
    if (found.length > 0) {
      setTried(true)
      toast.error(t("modules.saveError"), { description: t(`${E}.errors.${found[0].key}`) })
      return
    }
    setIsSaving(true)
    setServerError(null)
    try {
      const stored = await saveRecruitmentConfig(guildId, draft)
      setSaved(stored)
      setDraft(stored)
      setTried(false)
      syncModule("recruitment", { ...(modules.recruitment ?? {}), ...stored })
      toast.success(t(`${E}.saved`))
    } catch (e) {
      logger.error("module:recruitment", "Save failed", e)
      // Vérification Discord : le texte est lisible, affiché tel quel.
      if (e instanceof ApiError && e.status === 422 && e.validationIssues.length === 0) {
        const message = t(`modules.staff.errors.${errorCode(e)}`, { defaultValue: e.message })
        setServerError(message)
        toast.error(t("modules.saveError"), { description: message })
        return
      }
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setIsSaving(false)
    }
  }

  const discard = () => {
    setDraft(saved)
    setTried(false)
    setServerError(null)
  }

  return {
    draft,
    patch,
    dirty,
    issues,
    saving: isSaving,
    save,
    discard,
    serverError,
    loadError,
    reload: () => setAttempt((n) => n + 1),
  }
}

export type Recruitment = ReturnType<typeof useRecruitment>
