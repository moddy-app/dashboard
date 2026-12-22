import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router-dom'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/hooks/useAuth'
import { DashboardPage } from '@/pages/DashboardPage'
import { GuildProvider } from '@/contexts/GuildContext'
import { SanctionProvider } from '@/contexts/SanctionContext'
import { login, type Guild } from '@/lib/auth'
import { getPreferences } from '@/lib/preferences'
import { ApiDownScreen } from '@/components/api-down-screen'

/** Vraie arrivée sur le dashboard : ni un rechargement, ni un retour en arrière. */
const isArrival = () =>
  (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'navigate'

/** Dernier serveur ouvert, si la personne a choisi d'y arriver et qu'elle y a toujours accès. */
function startServer(guilds: Guild[]): string | null {
  const { startPage, lastServer } = getPreferences()
  return startPage === 'last' && guilds.some((g) => String(g.id) === lastServer) ? lastServer! : null
}

/** Emmène vers le serveur d'arrivée, une seule fois : la liste des serveurs reste accessible ensuite. */
function Arrival({ guilds, children }: { guilds: Guild[]; children: ReactNode }) {
  const { pathname, search } = useLocation()
  // Une adresse avec des paramètres (retour d'installation, paramètres) garde sa page.
  const [server, setServer] = useState(() => (pathname === '/' && !search && isArrival() ? startServer(guilds) : null))
  if (server && pathname !== '/') setServer(null)
  return server && pathname === '/' ? <Navigate to={`/servers/${server}`} replace /> : children
}

export function HomePage() {
  const { t } = useTranslation()
  const auth = useAuth()

  useEffect(() => {
    if (auth.status === 'unauthenticated') login()
  }, [auth.status])

  if (auth.status === 'authenticated') {
    return (
      // SanctionProvider est *au-dessus* de GuildProvider : un compte suspendu
      // ne doit pas déclencher le chargement d'un serveur (tout renverrait 403),
      // il bascule directement sur l'écran de suspension.
      <SanctionProvider user={auth.user}>
        <Arrival guilds={auth.user.guilds}>
          <GuildProvider guilds={auth.user.guilds} user={auth.user}>
            <DashboardPage user={auth.user} />
          </GuildProvider>
        </Arrival>
      </SanctionProvider>
    )
  }

  if (auth.status === 'down') return <ApiDownScreen />

  return (
    <div role="status" aria-label={t('kit.loading')} className="flex h-dvh items-center justify-center bg-background">
      <Spinner className="size-7 text-link" />
    </div>
  )
}
