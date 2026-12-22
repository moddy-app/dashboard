import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { getModuleDefinition } from "@/lib/modules"
import { violationsPath } from "@/lib/sanctions"

/** Pourquoi une sanction bloque ce module, ou `null` s'il reste modifiable. */
export function useSanctionLock(moduleId: string) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { selectedGuildId, modules, isLoadingGuild } = useGuildContext()
  const gates = useSanctionGates(selectedGuildId)
  if (isLoadingGuild) return null

  // Automod suit le serveur, jamais la personne. Pour le reste, seul un module
  // encore jamais configuré est bloqué.
  const automod = moduleId === "automod_ai" && !gates.canWriteAutomod
  const configured = (getModuleDefinition(moduleId)?.modules ?? [moduleId]).some((id) => modules[id])
  if (!automod && (gates.canEnableNewModule || configured)) return null

  const key = automod ? "automodBlocked" : "newModuleBlocked"
  return {
    title: t(`violations.banner.${key}Title`),
    description: t(`violations.banner.${key}Description`),
    action: {
      label: t("violations.banner.seeDetails"),
      onClick: () => navigate(violationsPath(automod ? gates.guild : gates.effective)),
    },
  }
}
