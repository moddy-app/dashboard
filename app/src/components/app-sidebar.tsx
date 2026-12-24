import * as React from "react"
import {
  ActivityIcon,
  AiIcon,
  AnalyticsIcon,
  AutomodIcon,
  CasesIcon,
  CrownIcon,
  FormsIcon,
  ModulesIcon,
  OverviewIcon,
  SearchIcon,
  ServersIcon,
  SettingsIcon,
  AppealIcon, RecruitmentIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/kit/icons"
import { useTranslation } from "react-i18next"
import { useNavigate, useLocation } from "react-router-dom"

import { NavMain } from "@/components/nav-main"
import { NavUser } from "@/components/nav-user"
import { TeamSwitcher } from "@/components/team-switcher"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import { getAvatarUrl, getDisplayName, type User } from "@/lib/auth"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSubscription } from "@/hooks/useSubscription"
import { useSanctions } from "@/contexts/SanctionContext"
import { useAiStatus } from "@/hooks/useAiStatus"
import { MODULES, getModuleStatus } from "@/lib/modules"

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: User | null
  onLogoutRequest?: () => void
  onOpenCommandMenu?: () => void
  onOpenNotifications?: () => void
  /** Ouvre les paramètres, sur une section si elle est donnée. */
  onOpenSettings?: (section?: string) => void
  /** Non-lues, pour la pastille du menu utilisateur. */
  unreadNotifications?: number
  onRefreshGuilds?: () => void
}

export function AppSidebar({
  user,
  onLogoutRequest,
  onOpenCommandMenu,
  onOpenNotifications,
  onOpenSettings,
  unreadNotifications,
  onRefreshGuilds,
  ...props
}: AppSidebarProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { selectedGuildId, refreshGuildData, modules } = useGuildContext()
  const subscription = useSubscription()
  const { user: sanction, isExempt } = useSanctions()
  // `enabled: false` → l'entrée Brocoli est **masquée**, pas grisée : un
  // bouton qui répond 503 est pire que pas de bouton.
  const { enabled: isBrocoliEnabled } = useAiStatus()
  // Une sanction globale ferme la souscription : on **retire** l'entrée plutôt
  // que de la laisser mener à un refus. Un abonnement déjà payé garde la
  // sienne, même rendu inopérant par la sanction (`is_active` retombe alors à
  // `false`) : le portail Stripe n'est jamais bloqué, et résilier doit rester
  // possible.
  const hasBilling = Boolean(subscription?.tier || subscription?.stripe_customer_id)
  const hidePremiumEntry = !isExempt && !hasBilling && sanction.restricted

  const { isMobile, setOpenMobile } = useSidebar()

  // Sur mobile, la sidebar est un panneau **superposé** à la page. Naviguer
  // sans la refermer laisse la nouvelle page derrière elle : l'utilisateur voit
  // la sidebar inchangée et croit que son clic n'a rien fait. On ferme donc au
  // changement de route plutôt qu'au clic — ça couvre aussi la palette de
  // commandes et le fil d'Ariane, pas seulement les entrées de la sidebar.
  React.useEffect(() => {
    if (isMobile) setOpenMobile(false)
  }, [location.pathname, isMobile, setOpenMobile])

  const isOnStaffPage = location.pathname === "/staff"

  const navUser = {
    name: user ? getDisplayName(user) : "User",
    email: user?.email ?? null,
    avatar: user ? getAvatarUrl(user.user_id, user.avatar, user.avatar_url) : "",
    isStaff: user?.is_staff ?? false,
  }

  // Modules du registre, dans l'ordre des groupes, avec leur statut.
  const moduleNavItems = selectedGuildId
    ? MODULES.map((m, i) => ({
        title: t(m.titleKey),
        url: m.path(selectedGuildId),
        status: getModuleStatus(m.id, modules[m.id]),
        group: i === 0 || MODULES[i - 1].group !== m.group ? t(`modules.groups.${m.group}`) : undefined,
      }))
    : []

  // Navigation quand un serveur est sélectionné (modules disponibles uniquement)
  const guildNavItems = selectedGuildId && !isOnStaffPage
    ? [
        {
          title: t("sidebar.guild.overview"),
          url: `/servers/${selectedGuildId}`,
          icon: OverviewIcon,
          isActive: location.pathname === `/servers/${selectedGuildId}`,
        },
        {
          title: t("cases.guild.navTitle"),
          url: `/servers/${selectedGuildId}/cases`,
          icon: CasesIcon,
          isActive: location.pathname === `/servers/${selectedGuildId}/cases`,
        },
        // Les appels reçus, à part de la configuration du module.
        ...(getModuleStatus("sanction_appeals", modules.sanction_appeals) !== "not_configured"
          ? [
              {
                title: t("appeals.title"),
                url: `/servers/${selectedGuildId}/appeals`,
                icon: AppealIcon,
                isActive: location.pathname === `/servers/${selectedGuildId}/appeals`,
              },
            ]
          : []),
        // Les candidatures reçues, à part de la configuration du module.
        ...(getModuleStatus("recruitment", modules.recruitment) !== "not_configured"
          ? [
              {
                title: t("recruitment.title"),
                url: `/servers/${selectedGuildId}/recruitment`,
                icon: RecruitmentIcon,
                isActive: location.pathname === `/servers/${selectedGuildId}/recruitment`,
              },
            ]
          : []),
        // Les vrais tickets, à part de la configuration du module.
        ...(getModuleStatus("tickets", modules.tickets) !== "not_configured"
          ? [
              {
                title: t("modules.tickets.name"),
                url: `/servers/${selectedGuildId}/tickets`,
                icon: TicketIcon,
                isActive: location.pathname === `/servers/${selectedGuildId}/tickets`,
              },
            ]
          : []),
        ...(isBrocoliEnabled
          ? [
              {
                title: t("brocoli.title"),
                badge: t("brocoli.beta"),
                url: `/servers/${selectedGuildId}/brocoli`,
                icon: AiIcon,
                isActive: location.pathname === `/servers/${selectedGuildId}/brocoli`,
              },
            ]
          : []),
        {
          // Les modules sont regroupés sous une seule entrée repliable : à
          // quatorze lignes à plat, la sidebar débordait et noyait les entrées
          // qui ne sont pas des modules (vue d'ensemble, modération, réglages).
          // `NavMain` ouvre d'office la section qui contient la page courante,
          // donc on ne perd pas le repère de « où je suis ».
          title: t("sidebar.guild.modules"),
          url: "#",
          icon: ModulesIcon,
          items: moduleNavItems,
        },
        {
          title: t("guildSettings.title"),
          url: `/servers/${selectedGuildId}/settings`,
          icon: SettingsIcon,
          isActive: location.pathname === `/servers/${selectedGuildId}/settings`,
        },
      ]
    : !isOnStaffPage
    ? [
        {
          title: t("dashboard.breadcrumb.servers"),
          url: "/",
          icon: ServersIcon,
          isActive: location.pathname === "/",
        },
      ]
    : []

  // Navigation staff (tabs via URL param ?tab=...)
  const staffTab = new URLSearchParams(location.search).get("tab") ?? "stats"
  const staffNavItems = isOnStaffPage
    ? [
        {
          title: t("staff.tabs.stats"),
          url: "/staff?tab=stats",
          icon: ActivityIcon,
          isActive: staffTab === "stats",
        },
        {
          title: t("staff.tabs.analytics"),
          url: "/staff?tab=analytics",
          icon: AnalyticsIcon,
          isActive: staffTab === "analytics",
        },
        {
          title: t("staff.tabs.guilds"),
          url: "/staff?tab=guilds",
          icon: ServersIcon,
          isActive: staffTab === "guilds",
        },
        {
          title: t("staff.tabs.users"),
          url: "/staff?tab=users",
          icon: UsersIcon,
          isActive: staffTab === "users",
        },
        {
          title: t("staff.tabs.cases"),
          url: "/staff?tab=cases",
          icon: CasesIcon,
          isActive: staffTab === "cases",
        },
        {
          title: t("staff.tabs.forms"),
          url: "/staff?tab=forms",
          icon: FormsIcon,
          isActive: staffTab === "forms",
        },
        {
          title: t("staff.tabs.automodBudget"),
          url: "/staff?tab=automod_budget",
          icon: AutomodIcon,
          isActive: staffTab === "automod_budget",
        },
      ]
    : []

  const navLabel = isOnStaffPage
    ? t("sidebar.staffLabel")
    : selectedGuildId
    ? t("sidebar.guild.label")
    : t("sidebar.general")

  const navItems = isOnStaffPage ? staffNavItems : guildNavItems

  return (
    <Sidebar collapsible="icon" className="border-r-0!" {...props}>
      <SidebarHeader>
        <TeamSwitcher onRefreshGuilds={onRefreshGuilds} onRefreshGuild={selectedGuildId ? refreshGuildData : undefined} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navItems} label={navLabel} />
      </SidebarContent>
      <SidebarFooter className="gap-1">
        <SidebarMenu className="gap-px">
          {!hidePremiumEntry && (
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={hasBilling ? t("sidebar.manageSubscription") : "Moddy Max"}
              onClick={() => (hasBilling ? onOpenSettings?.("billing") : navigate("/premium"))}
              isActive={location.pathname === "/premium"}
            >
              <CrownIcon />
              <span>{hasBilling ? t("sidebar.manageSubscription") : "Moddy Max"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            <SidebarMenuButton tooltip={t("sidebar.search")} onClick={onOpenCommandMenu}>
              <SearchIcon />
              <span>{t("sidebar.search")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <NavUser
          user={navUser}
          fullUser={user}
          onLogoutRequest={onLogoutRequest}
          onOpenNotifications={onOpenNotifications}
          onOpenSettings={onOpenSettings}
          unreadNotifications={unreadNotifications}
          onNavigate={navigate}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
