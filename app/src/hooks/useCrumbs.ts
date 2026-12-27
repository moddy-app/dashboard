import { useTranslation } from "react-i18next"
import type { Location } from "react-router-dom"

import {
  AiIcon,
  AppealIcon,
  SurveillanceIcon,
  MessageIcon,
  CasesIcon,
  CrownIcon,
  InfractionIcon,
  OverviewIcon,
  RecruitmentIcon,
  UsersIcon,
  ServersIcon,
  SettingsIcon,
  ShieldIcon,
  TicketIcon,
} from "@/components/kit/icons"
import type { KitIcon } from "@/components/kit/types"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctions } from "@/contexts/SanctionContext"
import { getModuleDefinition } from "@/lib/modules"
import { resolveStaffTab } from "@/lib/staff-access"

/**
 * Un segment du fil d'Ariane ; le dernier est la page courante. `badge` :
 * étiquette d'état (« Beta »), affichée sur le dernier segment seulement.
 */
export interface Crumb {
  label: string
  href?: string | null
  /** Page parente ouverte par la page elle-même : son brouillon est conservé. */
  onClick?: () => void
  badge?: string
}

/** Fil d'Ariane d'une adresse. Le dernier segment sert aussi de nom à l'onglet. */
export function useCrumbs() {
  const { t } = useTranslation()
  const { user, guilds, guildDetail, selectedGuildId } = useGuildContext()
  // La liste des serveurs est connue avant le détail : le nom s'affiche tout de suite.
  const guildName =
    guildDetail?.name ?? guilds.find((g) => String(g.id) === selectedGuildId)?.name ?? t("dashboard.breadcrumb.overview")
  const { groups: sanctionGroups } = useSanctions()

  return (location: Pick<Location, "pathname" | "search">): Crumb[] => {
    const path = location.pathname
    // Case ouverte (?case=REF) → segment final partagé par les 3 vues.
    const caseRef = new URLSearchParams(location.search).get('case')

    // /cases — mes sanctions (vue personnelle)
    if (path === '/cases') {
      const items: Crumb[] = [
        { label: t('dashboard.breadcrumb.app'), href: '/' },
        { label: t('cases.my.title'), href: caseRef ? '/cases' : null },
      ]
      if (caseRef) items.push({ label: caseRef })
      return items
    }

    // /violations — infractions & sanctions globales
    if (path === '/violations') {
      const groupId = new URLSearchParams(location.search).get('group')
      const items: Crumb[] = [
        { label: t('dashboard.breadcrumb.app'), href: '/' },
        { label: t('violations.title'), href: groupId ? '/violations' : null },
      ]
      if (groupId) {
        // La référence (KEZK6T), pas un libellé générique — comme /cases
        // affiche directement sa référence puisqu'elle vit déjà dans l'URL.
        // Ici l'URL porte le group_id (UUID) : on relit la référence depuis
        // la liste déjà chargée par SanctionProvider, sans appel réseau de plus.
        const references = sanctionGroups.find((g) => g.group_id === groupId)?.references
        items.push({ label: references?.[0] || t('violations.detail.breadcrumb') })
      }
      return items
    }

    // /servers/:guildId/cases — modération du serveur
    if (path.match(/^\/servers\/\d+\/cases$/)) {
      const items: Crumb[] = [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('cases.guild.navTitle'), href: caseRef ? `/servers/${selectedGuildId}/cases` : null },
      ]
      if (caseRef) items.push({ label: caseRef })
      return items
    }

    // /servers/:guildId/brocoli — assistant IA
    if (path.match(/^\/servers\/\d+\/brocoli$/)) {
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('brocoli.title'), badge: t('brocoli.beta') },
      ]
    }

    // /servers/:guildId/tickets — les vrais tickets
    if (path.match(/^\/servers\/\d+\/tickets$/)) {
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('modules.tickets.name') },
      ]
    }

    // /servers/:guildId/messages — messages publiés par Moddy
    if (path.match(/^\/servers\/\d+\/messages$/)) {
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('messages.title') },
      ]
    }

    // /servers/:guildId/appeals — les appels reçus
    if (path.match(/^\/servers\/\d+\/appeals$/)) {
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('appeals.title') },
      ]
    }

    // /servers/:guildId/team — les personnes, les absences
    if (path.match(/^\/servers\/\d+\/team$/)) {
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('team.title') },
      ]
    }

    // /servers/:guildId/recruitment — les candidatures reçues
    if (path.match(/^\/servers\/\d+\/recruitment$/)) {
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('recruitment.title') },
      ]
    }

    // /servers/:guildId/surveillance — les surveillances
    if (path.match(/^\/servers\/\d+\/surveillance$/)) {
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('surveillance.title') },
      ]
    }

    // /servers/:guildId/settings — réglages du serveur
    if (path.match(/^\/servers\/\d+\/settings$/)) {
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: t('guildSettings.title') },
      ]
    }

    // /servers/:guildId/modules/:moduleId
    const moduleMatch = path.match(/^\/servers\/\d+\/modules\/(.+)$/)
    if (moduleMatch) {
      const moduleId = moduleMatch[1]
      // Les vrais tickets ont leur propre page, au même nom.
      const moduleName =
        moduleId === 'tickets' ? t('modules.tickets.configCrumb') : t(`modules.${moduleId}.name`, { defaultValue: moduleId })
      return [
        { label: guildName, href: `/servers/${selectedGuildId}` },
        { label: moduleName },
      ]
    }

    // /servers/:guildId
    if (path.match(/^\/servers\/\d+/)) {
      return [
        { label: t('dashboard.breadcrumb.app'), href: '/' },
        { label: guildName },
      ]
    }

    // /staff — Panel Staff > onglet actif (> case)
    if (path === '/staff') {
      // Même règle que la page et la barre latérale : l'onglet demandé s'il est permis.
      const staffTab = resolveStaffTab(user.staff_roles ?? [], new URLSearchParams(location.search).get('tab'))
      if (!staffTab) return [{ label: t('staff.title') }]
      const items: Crumb[] = [
        { label: t('staff.title'), href: '/staff' },
        {
          label: t(`staff.tabs.${staffTab === 'automod_budget' ? 'automodBudget' : staffTab}`),
          href: staffTab === 'cases' && caseRef ? '/staff?tab=cases' : null,
        },
      ]
      if (staffTab === 'cases' && caseRef) items.push({ label: caseRef })
      return items
    }

    // /premium
    if (path === '/premium') {
      return [
        { label: t('dashboard.breadcrumb.app'), href: '/' },
        { label: 'Moddy Max' },
      ]
    }

    // /
    return [
      { label: t('dashboard.breadcrumb.app') },
      { label: t('dashboard.breadcrumb.servers') },
    ]
  }
}

/** Icône de la page, la même que dans la barre latérale. */
export function pageIcon(pathname: string): KitIcon {
  const moduleId = pathname.match(/^\/servers\/\d+\/modules\/(\w+)/)?.[1]
  if (moduleId) return getModuleDefinition(moduleId)?.icon ?? OverviewIcon
  if (pathname === "/") return ServersIcon
  if (pathname === "/staff") return ShieldIcon
  if (pathname === "/premium") return CrownIcon
  if (pathname === "/violations") return InfractionIcon
  if (pathname.endsWith("/cases")) return CasesIcon
  if (pathname.endsWith("/tickets")) return TicketIcon
  if (pathname.endsWith("/appeals")) return AppealIcon
  if (pathname.endsWith("/team")) return UsersIcon
  if (pathname.endsWith("/recruitment")) return RecruitmentIcon
  if (pathname.endsWith("/surveillance")) return SurveillanceIcon
  if (pathname.endsWith("/messages")) return MessageIcon
  if (pathname.endsWith("/settings")) return SettingsIcon
  if (pathname.endsWith("/brocoli")) return AiIcon
  return OverviewIcon
}
