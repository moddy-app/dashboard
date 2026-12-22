import { useState, useCallback, useEffect, useRef, Fragment } from "react"
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { usePageTitle } from "@/hooks/usePageTitle"
import { useViewportHeight } from "@/hooks/useViewportHeight"
import { OpenRowIcon } from "@/components/kit/icons"
import { AppSidebar } from "@/components/app-sidebar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { CommandMenu } from "@/components/command-menu"
import { NotificationDrawer } from "@/components/notification-drawer"
import { SettingsDialog } from "@/components/settings-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { logout, refreshGuilds } from "@/lib/auth"
import { openBillingPortal } from "@/services/guilds"
import type { User } from "@/lib/auth"
import { useNotifications } from "@/hooks/useNotifications"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctions } from "@/contexts/SanctionContext"
import { DebugModeBadge } from "@/components/debug-error-overlay"
import { InfoBanner } from "@/components/info-banner"
import { useBanner } from "@/hooks/useBanner"
import { StatusBanner } from "@/components/status-banner"
import { useStatusBanner } from "@/hooks/useStatusBanner"
import { DashboardSanctionBanner } from "@/components/violations/sanction-banner"
import { InstallWelcomeDialog } from "@/components/install/install-welcome-dialog"
import { useInstallWelcome } from "@/hooks/useInstallWelcome"

interface DashboardPageProps {
  user: User | null
}

export function DashboardPage({ user }: DashboardPageProps) {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const { selectGuild, guilds, guildDetail, selectedGuildId } = useGuildContext()
  const { groups: sanctionGroups } = useSanctions()
  usePageTitle(t('pageTitle.dashboard'))
  useViewportHeight()

  const [commandMenuOpen, setCommandMenuOpen] = useState(false)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsDefaultTab, setSettingsDefaultTab] = useState('account')
  const [dismissedBannerId, setDismissedBannerId] = useState<number | null>(null)
  const [dismissedStatusKey, setDismissedStatusKey] = useState<string | null>(null)
  const welcomeToastShown = useRef(false)
  const banner = useBanner('show_dashboard')
  const statusBanner = useStatusBanner()
  // La boîte de réception est chargée ici plutôt que dans le tiroir : la pastille
  // du menu utilisateur a besoin du compte de non-lues sans qu'on l'ouvre.
  const notifications = useNotifications()
  // Retour d'installation (`?installed=`, ou repli sur `/install/latest`) —
  // monté ici pour être visible quelle que soit la route d'arrivée.
  const installWelcome = useInstallWelcome()
  // Pas d'id dans le payload `health.moddy.app` : on fabrique une clé à partir
  // du contenu, stable tant que l'incident/la fenêtre de maintenance ne change pas.
  const statusBannerKey = statusBanner
    ? (statusBanner.url ?? statusBanner.title ?? statusBanner.message)
    : null
  const activeStatusBanner =
    statusBanner && statusBannerKey !== dismissedStatusKey ? statusBanner : null
  // Le statut de service passe avant tout le reste : un incident/une
  // maintenance en cours prime sur une simple annonce éditoriale, qui
  // resterait à côté du sujet tant que le premier n'est pas résolu.
  const activeBanner =
    !activeStatusBanner && banner && banner.id !== dismissedBannerId ? banner : null

  // Ouvre les paramètres sur l'onglet ciblé si ?openSettings=<tab> est dans l'URL
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const tab = params.get('openSettings')
    if (tab) {
      setSettingsDefaultTab(tab)
      setSettingsOpen(true)
      navigate(location.pathname, { replace: true })
    }
  }, [location.search, location.pathname, navigate])

  // Toast de bienvenue à la connexion
  useEffect(() => {
    if (user && !welcomeToastShown.current) {
      welcomeToastShown.current = true
      toast.success(t('dashboard.toast.connected', { username: user.username }), {
        description: t('dashboard.toast.welcome'),
        duration: 4000,
      })
    }
  }, [user, t])

  const handleLogout = useCallback(async () => {
    setLogoutDialogOpen(false)
    const success = await logout()
    if (success) {
      window.location.reload()
    }
  }, [])

  const handleLogoutRequest = useCallback(() => {
    setLogoutDialogOpen(true)
  }, [])

  const handleOpenCommandMenu = useCallback(() => {
    setCommandMenuOpen(true)
  }, [])

  const handleOpenNotifications = useCallback(() => {
    setNotificationDrawerOpen(true)
  }, [])

  const handleOpenSettings = useCallback(() => {
    setSettingsOpen(true)
  }, [])

  const handleRefreshGuilds = useCallback(async () => {
    await refreshGuilds()
    window.location.reload()
  }, [])

  const handleNavigateToStaff = useCallback(() => {
    navigate('/staff')
  }, [navigate])

  const handleOpenBilling = useCallback(async () => {
    try {
      const url = await openBillingPortal()
      window.location.href = url
    } catch {
      toast.error(t('settings.billing.portalError'))
    }
  }, [t])

  // Détermine le breadcrumb (liste de segments) selon la route courante.
  // Chaque segment : { label, href? }. Le dernier segment est la page courante.
  // `badge` : étiquette d'état (« Beta »…) posée après le segment. Elle n'est
  // rendue que sur le dernier segment — c'est la page où l'on se trouve.
  type Crumb = { label: string; href?: string | null; badge?: string }
  const getBreadcrumb = (): Crumb[] => {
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
        items.push({ label: references?.join(', ') || t('violations.detail.breadcrumb') })
      }
      return items
    }

    // /servers/:guildId/cases — modération du serveur
    if (path.match(/^\/servers\/\d+\/cases$/) && guildDetail) {
      const items: Crumb[] = [
        { label: guildDetail.name, href: `/servers/${selectedGuildId}` },
        { label: t('cases.guild.navTitle'), href: caseRef ? `/servers/${selectedGuildId}/cases` : null },
      ]
      if (caseRef) items.push({ label: caseRef })
      return items
    }

    // /servers/:guildId/brocoli — assistant IA
    if (path.match(/^\/servers\/\d+\/brocoli$/) && guildDetail) {
      return [
        { label: guildDetail.name, href: `/servers/${selectedGuildId}` },
        { label: t('brocoli.title'), badge: t('brocoli.beta') },
      ]
    }

    // /servers/:guildId/tickets — les vrais tickets
    if (path.match(/^\/servers\/\d+\/tickets$/) && guildDetail) {
      return [
        { label: guildDetail.name, href: `/servers/${selectedGuildId}` },
        { label: t('modules.tickets.name') },
      ]
    }

    // /servers/:guildId/settings — réglages du serveur
    if (path.match(/^\/servers\/\d+\/settings$/) && guildDetail) {
      return [
        { label: guildDetail.name, href: `/servers/${selectedGuildId}` },
        { label: t('guildSettings.title') },
      ]
    }

    // /servers/:guildId/modules/:moduleId
    const moduleMatch = path.match(/^\/servers\/\d+\/modules\/(.+)$/)
    if (moduleMatch && guildDetail) {
      const moduleId = moduleMatch[1]
      const moduleName = t(`modules.${moduleId}.name`, { defaultValue: moduleId })
      return [
        { label: guildDetail.name, href: `/servers/${selectedGuildId}` },
        { label: moduleName },
      ]
    }

    // /servers/:guildId
    if (path.match(/^\/servers\/\d+/) && guildDetail) {
      return [
        { label: t('dashboard.breadcrumb.app'), href: '/' },
        { label: guildDetail.name },
      ]
    }

    // /staff — Panel Staff > onglet actif (> case)
    if (path === '/staff') {
      const staffTab = new URLSearchParams(location.search).get('tab') ?? 'stats'
      const items: Crumb[] = [
        { label: t('staff.title'), href: '/staff' },
        {
          label: t(`staff.tabs.${staffTab}`),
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
      { label: t('dashboard.breadcrumb.overview') },
    ]
  }

  const breadcrumbItems = getBreadcrumb()

  // Prépare la liste des serveurs pour le command menu (avec icône)
  const servers = guilds.map((g) => ({ name: g.name, id: String(g.id), icon: g.icon ?? null }))

  return (
    // Hauteur bornée au viewport **visuel** (`--app-height`, posé par
    // `useViewportHeight`) et non à `100vh` : sur mobile, le clavier réduit la
    // zone visible sans réduire `100vh`, le navigateur fait alors défiler la
    // page et l'en-tête — fil d'Ariane, bouton de sidebar — sort par le haut.
    // `100dvh` est le repli tant que la mesure n'est pas posée.
    <div className="flex h-[var(--app-height,100dvh)] flex-col">
      {activeStatusBanner && (
        <StatusBanner
          banner={activeStatusBanner}
          onDismiss={() => setDismissedStatusKey(statusBannerKey)}
        />
      )}
      {activeBanner && (
        <InfoBanner
          banner={activeBanner}
          onDismiss={() => setDismissedBannerId(activeBanner.id)}
        />
      )}
      <SidebarProvider className="flex-1 min-h-0">
      <AppSidebar
        user={user}
        onLogoutRequest={handleLogoutRequest}
        onOpenCommandMenu={handleOpenCommandMenu}
        onOpenNotifications={handleOpenNotifications}
        unreadNotifications={notifications.unreadCount}
        onRefreshGuilds={handleRefreshGuilds}
      />
      <SidebarInset className="overflow-hidden">
        <header data-frame className="z-10 flex h-11 shrink-0 items-center border-b bg-background">
          <div className="flex min-w-0 items-center gap-2 px-3">
            <SidebarTrigger />
            <Breadcrumb>
              <BreadcrumbList className="flex-nowrap gap-2 sm:gap-2">
                {breadcrumbItems.map((crumb, i) => {
                  const isLast = i === breadcrumbItems.length - 1
                  return (
                    <Fragment key={`${crumb.label}-${i}`}>
                      <BreadcrumbItem className={isLast ? 'min-w-0' : 'hidden md:block'}>
                        {isLast ? (
                          <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
                        ) : crumb.href ? (
                          <BreadcrumbLink asChild>
                            <Link to={crumb.href}>{crumb.label}</Link>
                          </BreadcrumbLink>
                        ) : (
                          <span>{crumb.label}</span>
                        )}
                        {isLast && crumb.badge && (
                          <Badge variant="outline">{crumb.badge}</Badge>
                        )}
                      </BreadcrumbItem>
                      {!isLast && (
                        <BreadcrumbSeparator className="hidden opacity-60 md:block [&>svg]:size-3">
                          <OpenRowIcon />
                        </BreadcrumbSeparator>
                      )}
                    </Fragment>
                  )
                })}
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>
        {/* Contenu de la route courante via Outlet */}
        <div className="flex flex-1 flex-col gap-6 p-6 overflow-y-auto">
          {/* Sanctions globales — le bandeau décide seul s'il a quelque chose
              à dire selon la route (serveur suspendu, module non activable…). */}
          <DashboardSanctionBanner />
          <Outlet />
        </div>
      </SidebarInset>

      <CommandMenu
        open={commandMenuOpen}
        onOpenChange={setCommandMenuOpen}
        servers={servers}
        onSelectServer={selectGuild}
        onLogoutRequest={handleLogoutRequest}
        onOpenNotifications={handleOpenNotifications}
        onOpenSettings={handleOpenSettings}
        onOpenBilling={handleOpenBilling}
        onNavigateToStaff={handleNavigateToStaff}
        isStaff={user?.is_staff ?? false}
      />

      <NotificationDrawer
        open={notificationDrawerOpen}
        onOpenChange={setNotificationDrawerOpen}
        state={notifications}
        user={user}
      />

      <InstallWelcomeDialog
        state={installWelcome.state}
        onDismiss={installWelcome.dismiss}
        guilds={guilds}
      />

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        user={user}
        defaultTab={settingsDefaultTab}
      />

      {/* Badge debug — visible uniquement si ?debug=true dans l'URL */}
      <DebugModeBadge />

      <Dialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('navUser.logoutDialog.title')}</DialogTitle>
            <DialogDescription>
              {t('navUser.logoutDialog.description')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLogoutDialogOpen(false)}>
              {t('navUser.logoutDialog.cancel')}
            </Button>
            <Button variant="destructive" onClick={handleLogout}>
              {t('navUser.logoutDialog.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
    </div>
  )
}
