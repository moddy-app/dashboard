import * as React from "react"
import {
  ActivityIcon,
  AlertTriangleIcon,
  BookOpenIcon,
  ChartLineIcon,
  ClipboardListIcon,
  CrownIcon,
  LayoutDashboardIcon,
  LifeBuoyIcon,
  PuzzleIcon,
  RefreshCwIcon,
  SearchIcon,
  ServerIcon,
  SettingsIcon,
  ShieldAlertIcon,
  SparkleIcon,
  SparklesIcon,
  UsersIcon,
} from "@/components/icons"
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
import { allowedStaffTabs, resolveStaffTab, type StaffTab } from "@/lib/staff-access"

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: User | null
  onLogoutRequest?: () => void
  onOpenCommandMenu?: () => void
  onOpenNotifications?: () => void
  /** Non-lues, pour la pastille du menu utilisateur. */
  unreadNotifications?: number
  onRefreshGuilds?: () => void
}

export function AppSidebar({
  user,
  onLogoutRequest,
  onOpenCommandMenu,
  onOpenNotifications,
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

  const [isRefreshing, setIsRefreshing] = React.useState(false)

  const isOnStaffPage = location.pathname === "/staff"

  const navUser = {
    name: user ? getDisplayName(user) : "User",
    email: user?.email ?? null,
    avatar: user ? getAvatarUrl(user.user_id, user.avatar, user.avatar_url) : "",
    isStaff: user?.is_staff ?? false,
  }

  const handleRefreshGuildData = async () => {
    setIsRefreshing(true)
    try {
      await refreshGuildData()
    } finally {
      setIsRefreshing(false)
    }
  }

  // Modules du registre, dans l'ordre des groupes, avec leur statut.
  const moduleNavItems = selectedGuildId
    ? MODULES.map((m, i) => ({
        title: t(m.titleKey),
        url: m.path(selectedGuildId),
        icon: m.icon,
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
          icon: LayoutDashboardIcon,
          isActive: location.pathname === `/servers/${selectedGuildId}`,
        },
        {
          title: t("cases.guild.navTitle"),
          url: `/servers/${selectedGuildId}/cases`,
          icon: ShieldAlertIcon,
          isActive: location.pathname === `/servers/${selectedGuildId}/cases`,
        },
        ...(isBrocoliEnabled
          ? [
              {
                title: t("brocoli.title"),
                badge: t("brocoli.beta"),
                url: `/servers/${selectedGuildId}/brocoli`,
                icon: SparkleIcon,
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
          icon: PuzzleIcon,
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
          title: t("dashboard.breadcrumb.overview"),
          url: "/",
          icon: LayoutDashboardIcon,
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
    analytics: { titleKey: "staff.tabs.analytics", icon: ChartLineIcon },
    guilds: { titleKey: "staff.tabs.guilds", icon: ServerIcon },
    users: { titleKey: "staff.tabs.users", icon: UsersIcon },
    cases: { titleKey: "staff.tabs.cases", icon: AlertTriangleIcon },
    forms: { titleKey: "staff.tabs.forms", icon: ClipboardListIcon },
    automod_budget: { titleKey: "staff.tabs.automodBudget", icon: SparklesIcon },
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
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher onRefreshGuilds={onRefreshGuilds} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navItems} label={navLabel} />
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu className="gap-0.5">
          {selectedGuildId && !isOnStaffPage && (
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip={t("guildOverview.refresh")}
                onClick={handleRefreshGuildData}
                disabled={isRefreshing}
              >
                <RefreshCwIcon className={isRefreshing ? "animate-spin" : ""} />
                <span>{t("guildOverview.refresh")}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {!hidePremiumEntry && (
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={hasBilling ? t("sidebar.manageSubscription") : "Moddy Max"}
              onClick={() => navigate(hasBilling ? "/?openSettings=billing" : "/premium")}
              isActive={location.pathname === "/premium"}
              className="text-primary hover:bg-primary/10 hover:text-primary data-[active=true]:bg-primary/10 data-[active=true]:text-primary"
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
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip={t("sidebar.getHelp")}>
              <a href="https://moddy.app/support" target="_blank" rel="noopener noreferrer">
                <LifeBuoyIcon />
                <span>{t("sidebar.getHelp")}</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip={t("sidebar.documentation")}>
              <a href="https://docs.moddy.app" target="_blank" rel="noopener noreferrer">
                <BookOpenIcon />
                <span>{t("sidebar.documentation")}</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <NavUser
          user={navUser}
          fullUser={user}
          onLogoutRequest={onLogoutRequest}
          onOpenNotifications={onOpenNotifications}
          unreadNotifications={unreadNotifications}
          onNavigate={navigate}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
