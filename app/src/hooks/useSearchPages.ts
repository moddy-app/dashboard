import { useTranslation } from "react-i18next"
import { useLocation } from "react-router-dom"

import { AiIcon, AppealIcon, SurveillanceIcon, CasesIcon, MessageIcon, OverviewIcon, SettingsIcon, ShieldIcon, TicketIcon } from "@/components/kit/icons"
import type { KitIcon } from "@/components/kit/types"
import { useGuildContext } from "@/contexts/GuildContext"
import { useAiStatus } from "@/hooks/useAiStatus"
import { MODULES, getModuleStatus } from "@/lib/modules"
import { allowedStaffTabs } from "@/lib/staff-access"

interface SearchPage {
  path: string
  label: string
  icon: KitIcon
  badge?: string
}

/** Pages qu'on peut ouvrir d'où l'on est : celles du serveur affiché, ou du panneau staff. */
export function useSearchPages(): { heading: string; items: SearchPage[] }[] {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { user, selectedGuildId, modules } = useGuildContext()
  // Assistant coupé : l'entrée disparaît, elle ne mène pas à une erreur.
  const { enabled: hasBrocoli } = useAiStatus()

  if (pathname === "/staff") {
    return [
      {
        heading: t("sidebar.staffLabel"),
        items: allowedStaffTabs(user.staff_roles ?? []).map((tab) => ({ path: `/staff?tab=${tab}`, label: t(`staff.tabs.${tab === "automod_budget" ? "automodBudget" : tab}`), icon: ShieldIcon })),
      },
    ]
  }
  if (!selectedGuildId) return []
  const base = `/servers/${selectedGuildId}`
  const pages: (SearchPage | false)[] = [
    { path: base, label: t("sidebar.guild.overview"), icon: OverviewIcon },
    { path: `${base}/cases`, label: t("cases.guild.navTitle"), icon: CasesIcon },
    { path: `${base}/messages`, label: t("messages.title"), icon: MessageIcon },
    getModuleStatus("sanction_appeals", modules.sanction_appeals) !== "not_configured" && { path: `${base}/appeals`, label: t("appeals.title"), icon: AppealIcon },
    getModuleStatus("surveillance", modules.surveillance) !== "not_configured" && { path: `${base}/surveillance`, label: t("surveillance.title"), icon: SurveillanceIcon },
    getModuleStatus("tickets", modules.tickets) !== "not_configured" && { path: `${base}/tickets`, label: t("modules.tickets.name"), icon: TicketIcon },
    hasBrocoli && { path: `${base}/brocoli`, label: t("brocoli.title"), badge: t("brocoli.beta"), icon: AiIcon },
    { path: `${base}/settings`, label: t("guildSettings.title"), icon: SettingsIcon },
  ]
  return [
    { heading: t("commandMenu.groups.pages"), items: pages.filter((p): p is SearchPage => !!p) },
    {
      heading: t("sidebar.guild.modules"),
      items: MODULES.map((m) => ({
        path: m.path(selectedGuildId),
        label: m.id === "tickets" ? t("modules.tickets.configCrumb") : t(m.titleKey),
        icon: m.icon,
      })),
    },
  ]
}
