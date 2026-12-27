import * as React from "react"
import {
  ActivityIcon,
  AiIcon,
  AnalyticsIcon,
  AutomodIcon,
  CasesIcon,
  CrownIcon,
  FormsIcon,
  MessageIcon,
  ModulesIcon,
  OverviewIcon,
  RecruitmentIcon,
  SearchIcon,
  ServersIcon,
  SettingsIcon,
  AppealIcon, SurveillanceIcon,
  StaffIcon,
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
import { MODULES, getModuleStatus, getPageStatus } from "@/lib/modules"
import { allowedStaffTabs, resolveStaffTab, type StaffTab } from "@/lib/staff-access"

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
        status: getPageStatus(m, modules),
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
        // Les messages perso : une page à part entière, pas un module à activer.
        {
          title: t("messages.title"),
          url: `/servers/${selectedGuildId}/messages`,
          icon: MessageIcon,
          isActive: location.pathname === `/servers/${selectedGuildId}/messages`,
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
        // L'équipe elle-même (personnes, absences), à part des réglages.
        ...(getModuleStatus("staff", modules.staff) !== "not_configured"
          ? [
              {
                title: t("team.title"),
                url: `/servers/${selectedGuildId}/team`,
                icon: UsersIcon,
                isActive: location.pathname === `/servers/${selectedGuildId}/team`,
              },
            ]
          : []),
        // Les candidatures reçues, à part de la configuration du recrutement.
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
        ...(getModuleStatus("surveillance", modules.surveillance) !== "not_configured"
          ? [
              {
                title: t("surveillance.title"),
                url: `/servers/${selectedGuildId}/surveillance`,
                icon: SurveillanceIcon,
                isActive: location.pathname === `/servers/${selectedGuildId}/surveillance`,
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

  // Navigation staff (tabs via URL param ?tab=...). Seuls les onglets permis par les
  // rôles du compte sont proposés ; l'onglet actif suit la même règle que la page
  // (celui demandé s'il est permis, sinon le premier permis).
  const staffRoles = user?.staff_roles ?? []
  const staffTab = resolveStaffTab(staffRoles, new URLSearchParams(location.search).get("tab"))
  const staffTabMeta: Record<StaffTab, { titleKey: string; icon: typeof ActivityIcon }> = {
    stats: { titleKey: "staff.tabs.stats", icon: ActivityIcon },
    analytics: { titleKey: "staff.tabs.analytics", icon: AnalyticsIcon },
    guilds: { titleKey: "staff.tabs.guilds", icon: ServersIcon },
    users: { titleKey: "staff.tabs.users", icon: UsersIcon },
    cases: { titleKey: "staff.tabs.cases", icon: CasesIcon },
    forms: { titleKey: "staff.tabs.forms", icon: FormsIcon },
    automod_budget: { titleKey: "staff.tabs.automodBudget", icon: AutomodIcon },
    team: { titleKey: "staff.tabs.team", icon: StaffIcon },
  }
  const staffNavItems = isOnStaffPage
    ? allowedStaffTabs(staffRoles).map((tab) => ({
        title: t(staffTabMeta[tab].titleKey),
        url: `/staff?tab=${tab}`,
        icon: staffTabMeta[tab].icon,
        isActive: staffTab === tab,
      }))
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
