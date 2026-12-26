import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { MoreMenu, Status, type Tone } from "@/components/kit/elements"
import { PauseIcon, PlayIcon, ResetIcon, SimulationIcon } from "@/components/kit/icons"
import { SettingsPage, type SettingsPageProps } from "@/components/kit/page"
import { ConfirmDialog } from "@/components/kit/section"
import type { KitIcon } from "@/components/kit/types"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionLock } from "@/hooks/useSanctionLock"
import { handleSaveError } from "@/lib/handle-error"
import { configuredModules, getModuleDefinition, getPageStatus, readModuleState, type ModuleStatus } from "@/lib/modules"
import type { ModuleState } from "@/types/api"

const TONE: Record<ModuleStatus, Tone> = {
  active: "success",
  paused: "neutral",
  simulation: "warning",
  incomplete: "warning",
  not_configured: "neutral",
}

interface ModulePageProps
  extends Pick<SettingsPageProps, "loading" | "error" | "onRetry" | "form" | "locked" | "notice" | "preview" | "primary"> {
  moduleId: string
  /** Lien vers les données réelles du module, sur leur propre page. */
  link?: { label: string; to: string; icon: KitIcon }
  /** Réinitialisation propre au module ; par défaut, celle du contexte. */
  onReset?: () => Promise<void> | void
  /** Ce que la réinitialisation ne supprime pas. */
  resetNote?: string
  children: ReactNode
}

/**
 * Page de configuration d'un module. Titre, description, état, pause,
 * simulation et réinitialisation viennent du registre (`lib/modules.ts`) : la
 * page ne fournit que ses sections.
 */
export function ModulePage({ moduleId, link, onReset, resetNote, children, ...page }: ModulePageProps) {
  const { t } = useTranslation()
  const { modules, setModuleState, disableModule } = useGuildContext()
  const navigate = useNavigate()
  const sanctioned = useSanctionLock(moduleId)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const def = getModuleDefinition(moduleId)
  if (!def) return null

  const configured = configuredModules(def, modules)
  const status = getPageStatus(def, modules)
  const states = configured.map((id) => readModuleState((modules[id] as { state?: unknown } | undefined)?.state))
  const state = states.includes("active") ? "active" : (states[0] ?? "active")

  const change = async (next: ModuleState) => {
    setBusy(true)
    try {
      for (const id of configured) await setModuleState(id, next)
      toast.success(t(`modules.stateControl.done.${next}`))
    } catch (e) {
      handleSaveError(e, { title: t("modules.stateControl.error") })
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    try {
      if (onReset) await onReset()
      else for (const id of configured) await disableModule(id)
      toast.success(t("modules.stateControl.resetDone"))
    } catch (e) {
      handleSaveError(e, { title: t("modules.stateControl.resetError") })
    }
  }

  const locked = page.locked ?? sanctioned
  const items = [
    link && { label: link.label, icon: link.icon, onSelect: () => navigate(link.to) },
    state !== "active" && {
      label: t("modules.stateControl.resume"),
      icon: PlayIcon,
      onSelect: () => void change("active"),
      disabled: busy,
    },
    def.supportsPause &&
      state !== "paused" && {
        label: t("modules.stateControl.pause"),
        icon: PauseIcon,
        onSelect: () => void change("paused"),
        disabled: busy,
      },
    def.supportsSimulation &&
      state !== "simulation" && {
        label: t("modules.status.simulation"),
        icon: SimulationIcon,
        onSelect: () => void change("simulation"),
        disabled: busy,
      },
    {
      label: t("modules.stateControl.reset"),
      icon: ResetIcon,
      onSelect: () => setConfirmReset(true),
      destructive: true,
    },
  ].filter((item) => !!item)

  return (
    <>
      <SettingsPage
        title={t(def.titleKey)}
        description={t(def.descriptionKey)}
        status={<Status tone={TONE[status]} label={t(`modules.status.${status}`)} />}
        // Rien à arrêter ni à effacer tant que le module n'a jamais servi, ni sous sanction.
        actions={
          status !== "not_configured" && !locked && (
            <MoreMenu items={items} />
          )
        }
        {...page}
        locked={locked}
      >
        {children}
      </SettingsPage>
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t("modules.stateControl.resetTitle")}
        description={[t("modules.stateControl.resetDescription"), resetNote].filter(Boolean).join(" ")}
        action={t("modules.stateControl.reset")}
        onConfirm={reset}
      />
    </>
  )
}
