import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/hooks/useAuth'
import { DashboardPage } from '@/pages/DashboardPage'
import { GuildProvider } from '@/contexts/GuildContext'
import { SanctionProvider } from '@/contexts/SanctionContext'
import { login } from '@/lib/auth'
import { ApiDownScreen } from '@/components/api-down-screen'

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
        <GuildProvider guilds={auth.user.guilds} user={auth.user}>
          <DashboardPage user={auth.user} />
        </GuildProvider>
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
