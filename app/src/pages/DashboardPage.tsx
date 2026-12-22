import { useState, useCallback, useEffect, useRef, Fragment } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { useWorkspace, type Trail } from "@/contexts/WorkspaceContext"
import { useCrumbs, type Crumb } from "@/hooks/useCrumbs"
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
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { CommandMenu } from "@/components/command-menu"
import { NotificationDrawer } from "@/components/notification-drawer"
import { SettingsDialog } from "@/components/settings/settings-dialog"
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
import { useBrowserNotifications } from "@/hooks/useBrowserNotifications"
import { useNotifications } from "@/hooks/useNotifications"
import { setPreferences, sidebarStartsOpen, usePreference } from "@/lib/preferences"
import { useGuildContext } from "@/contexts/GuildContext"
import { DebugModeBadge } from "@/components/debug-error-overlay"
import { InfoBanner } from "@/components/info-banner"
import { useBanner } from "@/hooks/useBanner"
import { StatusBanner } from "@/components/status-banner"
import { useStatusBanner } from "@/hooks/useStatusBanner"
import { Panes } from "@/components/workspace/panes"
import { TabStrip } from "@/components/workspace/tab-strip"
import { WorkspaceProvider } from "@/components/workspace/workspace-provider"
import { InstallWelcomeDialog } from "@/components/install/install-welcome-dialog"
import { useInstallWelcome } from "@/hooks/useInstallWelcome"

interface DashboardPageProps {
  user: User | null
}

export function DashboardPage(props: DashboardPageProps) {
  return (
    <WorkspaceProvider>
      <Dashboard {...props} />
    </WorkspaceProvider>
  )
}

/** Prolonge le chemin d'une adresse avec celui de la sous-page affichée. */
function withTrail(crumbs: Crumb[], trail: Trail | undefined): Crumb[] {
  if (!trail) return crumbs
  const page = crumbs[crumbs.length - 1]
  return [
    ...crumbs.slice(0, -1),
    // L'accueil du module garde le nom que lui donne son adresse.
    { label: page.label, onClick: () => trail.open(0) },
    ...trail.labels.slice(1).map((label, i) => ({ label, onClick: () => trail.open(i + 1) })),
  ]
}

function Dashboard({ user }: DashboardPageProps) {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const { selectGuild, guilds, selectedGuildId } = useGuildContext()
  const [sidebarOpen] = useState(sidebarStartsOpen)
  useEffect(() => {
    if (selectedGuildId) setPreferences({ lastServer: selectedGuildId })
  }, [selectedGuildId])
  useViewportHeight()

  const [commandMenuOpen, setCommandMenuOpen] = useState(false)
  // Ouverte par le « + » des onglets : la page choisie prend son propre onglet.
  const [searchForTab, setSearchForTab] = useState(false)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false)
  // Fermés, ou ouverts sur une section (`section: null` = la première).
  const [settings, setSettings] = useState<{ section: string | null } | null>(null)
  const showWelcome = usePreference("welcomeToast") !== false
  const showBadge = usePreference("notificationBadge") !== false
  const browserNotifications = usePreference("browserNotifications") === true
  const handleOpenNotifications = useCallback(() => {
    setNotificationDrawerOpen(true)
  }, [])
  const [dismissedBannerId, setDismissedBannerId] = useState<number | null>(null)
  const [dismissedStatusKey, setDismissedStatusKey] = useState<string | null>(null)
  const welcomeToastShown = useRef(false)
  const banner = useBanner("show_dashboard")
  const statusBanner = useStatusBanner()
  // La boîte de réception est chargée ici plutôt que dans le tiroir : la pastille
  // du menu utilisateur a besoin du compte de non-lues sans qu'on l'ouvre.
  const notifications = useNotifications()
  useBrowserNotifications(browserNotifications, notifications.receive, handleOpenNotifications)
  // Retour d'installation (`?installed=`, ou repli sur `/install/latest`) —
  // monté ici pour être visible quelle que soit la route d'arrivée.
  const installWelcome = useInstallWelcome()
  // Pas d'id dans le payload `health.moddy.app` : on fabrique une clé à partir
  // du contenu, stable tant que l'incident/la fenêtre de maintenance ne change pas.
  const statusBannerKey = statusBanner ? (statusBanner.url ?? statusBanner.title ?? statusBanner.message) : null
  const activeStatusBanner = statusBanner && statusBannerKey !== dismissedStatusKey ? statusBanner : null
  // Le statut de service passe avant tout le reste : un incident/une
  // maintenance en cours prime sur une simple annonce éditoriale, qui
  // resterait à côté du sujet tant que le premier n'est pas résolu.
  const activeBanner = !activeStatusBanner && banner && banner.id !== dismissedBannerId ? banner : null

  // Ouvre les paramètres sur la section donnée par ?openSettings=<section> est dans l'URL
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const tab = params.get("openSettings")
    if (tab) {
      setSettings({ section: tab })
      navigate(location.pathname, { replace: true })
    }
  }, [location.search, location.pathname, navigate])

  // Toast de bienvenue à la connexion
  useEffect(() => {
    if (user && !welcomeToastShown.current) {
      welcomeToastShown.current = true
      if (!showWelcome) return
      toast.success(t("dashboard.toast.connected", { username: user.username }), {
        description: t("dashboard.toast.welcome"),
        duration: 4000,
      })
    }
  }, [user, t, showWelcome])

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
    setSearchForTab(false)
    setCommandMenuOpen(true)
  }, [])

  const handleNewTab = useCallback(() => {
    setSearchForTab(true)
    setCommandMenuOpen(true)
  }, [])

  const handleOpenSettings = useCallback((section: string | null = null) => {
    setSettings({ section })
  }, [])

  const handleRefreshGuilds = useCallback(async () => {
    await refreshGuilds()
    window.location.reload()
  }, [])

  const handleNavigateToStaff = useCallback(() => {
    navigate("/staff")
  }, [navigate])

  const handleOpenBilling = useCallback(async () => {
    try {
      const url = await openBillingPortal()
      window.location.href = url
    } catch {
      toast.error(t("settings.billing.portalError"))
    }
  }, [t])

  const crumbs = useCrumbs()
  const { activeId, trails } = useWorkspace()
  const breadcrumbItems = withTrail(crumbs(location), trails[activeId])
  usePageTitle(breadcrumbItems[breadcrumbItems.length - 1].label)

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
        <StatusBanner banner={activeStatusBanner} onDismiss={() => setDismissedStatusKey(statusBannerKey)} />
      )}
      {activeBanner && <InfoBanner banner={activeBanner} onDismiss={() => setDismissedBannerId(activeBanner.id)} />}
      <SidebarProvider defaultOpen={sidebarOpen} className="flex-1 min-h-0">
        <AppSidebar
          user={user}
          onLogoutRequest={handleLogoutRequest}
          onOpenCommandMenu={handleOpenCommandMenu}
          onOpenNotifications={handleOpenNotifications}
          unreadNotifications={showBadge ? notifications.unreadCount : 0}
          onOpenSettings={handleOpenSettings}
          onRefreshGuilds={handleRefreshGuilds}
        />
        {/* Un seul cadre : barre latérale et onglets ; la page est une feuille posée dedans. */}
        <SidebarInset className="overflow-hidden bg-sidebar">
          <TabStrip onNew={handleNewTab} />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background md:mr-2 md:mb-2 md:rounded-xl">
            {/* Sur téléphone, l'onglet actif dit déjà où l'on est. */}
            <header data-frame className="hidden h-10 shrink-0 items-end px-6 md:flex">
              <div className="flex min-w-0 items-center gap-2">
                <Breadcrumb>
                  <BreadcrumbList className="flex-nowrap gap-2 sm:gap-2">
                    {breadcrumbItems.map((crumb, i) => {
                      const isLast = i === breadcrumbItems.length - 1
                      return (
                        <Fragment key={`${crumb.label}-${i}`}>
                          <BreadcrumbItem className={isLast ? "min-w-0" : "hidden md:block"}>
                            {isLast ? (
                              <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
                            ) : crumb.href ? (
                              <BreadcrumbLink asChild>
                                <Link to={crumb.href}>{crumb.label}</Link>
                              </BreadcrumbLink>
                            ) : crumb.onClick ? (
                              <BreadcrumbLink asChild>
                                <button type="button" onClick={crumb.onClick} className="cursor-pointer">
                                  {crumb.label}
                                </button>
                              </BreadcrumbLink>
                            ) : (
                              <span>{crumb.label}</span>
                            )}
                            {isLast && crumb.badge && <Badge variant="outline">{crumb.badge}</Badge>}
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
            <Panes />
          </div>
        </SidebarInset>

        <CommandMenu
          open={commandMenuOpen}
          onOpenChange={(open) => {
            setCommandMenuOpen(open)
            // Au clavier, la recherche navigue dans l'onglet en cours.
            if (open) setSearchForTab(false)
          }}
          newTab={searchForTab}
          servers={servers}
          onSelectServer={selectGuild}
          onLogoutRequest={handleLogoutRequest}
          onOpenNotifications={handleOpenNotifications}
          onOpenSettings={() => handleOpenSettings()}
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

        <InstallWelcomeDialog state={installWelcome.state} onDismiss={installWelcome.dismiss} guilds={guilds} />

        {settings && user && (
          <SettingsDialog
            section={settings.section}
            onSectionChange={(section) => setSettings({ section })}
            onClose={() => setSettings(null)}
            user={user}
            onLogout={handleLogoutRequest}
            onOpenInbox={handleOpenNotifications}
          />
        )}

        {/* Badge debug — visible uniquement si ?debug=true dans l'URL */}
        <DebugModeBadge />

        <Dialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("navUser.logoutDialog.title")}</DialogTitle>
              <DialogDescription>{t("navUser.logoutDialog.description")}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setLogoutDialogOpen(false)}>
                {t("navUser.logoutDialog.cancel")}
              </Button>
              <Button variant="destructive" onClick={handleLogout}>
                {t("navUser.logoutDialog.confirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SidebarProvider>
    </div>
  )
}
