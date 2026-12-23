import * as React from "react"
import { useTranslation } from "react-i18next"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { BellIcon, BookOpenIcon, CreditCardIcon, GavelIcon, InfoIcon, LogOutIcon, PlusIcon, ServerIcon, SettingsIcon, ShieldAlertIcon, ShieldIcon, SparklesIcon, TicketIcon } from '@/components/icons'
import { useNavigate } from "react-router-dom"
import { Badge } from "@/components/ui/badge"
import { getGuildIconUrl } from "@/lib/auth"
import { useSearchPages } from "@/hooks/useSearchPages"
import { useWorkspace } from "@/contexts/WorkspaceContext"
import { logger } from "@/lib/logger"

interface Server {
  name: string
  id: string
  icon?: string | null
}

interface CommandMenuProps {
  /** La page choisie s'ouvre dans un nouvel onglet. */
  newTab?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  servers?: Server[]
  onSelectServer?: (id: string) => void
  onLogoutRequest?: () => void
  onOpenNotifications?: () => void
  onOpenSettings?: () => void
  onOpenBilling?: () => void
  onNavigateToStaff?: () => void
  isStaff?: boolean
}

export function CommandMenu({
  newTab = false,
  open,
  onOpenChange,
  servers = [],
  onSelectServer,
  onLogoutRequest,
  onOpenNotifications,
  onOpenSettings,
  onOpenBilling,
  onNavigateToStaff,
  isStaff = false,
}: CommandMenuProps) {
  const { t } = useTranslation()

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        onOpenChange(!open)
      }
    }

    document.addEventListener("keydown", down)
    return () => document.removeEventListener("keydown", down)
  }, [open, onOpenChange])

  const navigate = useNavigate()
  const { openNew } = useWorkspace()
  const pages = useSearchPages()
  const openPage = (path: string) => runCommand(() => (newTab ? openNew(path) : navigate(path)))

  const runCommand = (fn: () => void) => {
    onOpenChange(false)
    setTimeout(fn, 50)
  }

  const openExternal = (url: string) => {
    window.open(url, "_blank", "noopener,noreferrer")
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <Command>
        <CommandInput placeholder={t(newTab ? 'commandMenu.newTabPlaceholder' : 'commandMenu.placeholder')} />
        {/* Hauteur fixe : la fenêtre est centrée, le champ sauterait à chaque lettre. */}
        <CommandList className="h-[min(420px,60vh)] max-h-none">
          <CommandEmpty>{t('commandMenu.noResults')}</CommandEmpty>

          {pages.map(({ heading, items }) => (
            <CommandGroup key={heading} heading={heading}>
              {items.map(({ path, label, badge, icon: Icon }) => (
                // Un module et sa page de données peuvent porter le même nom : l'adresse les distingue.
                <CommandItem key={path} value={`${label} ${path}`} onSelect={() => openPage(path)}>
                  <Icon />
                  <span>{label}</span>
                  {badge && <Badge variant="secondary" >{badge}</Badge>}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}

          {/* Mes serveurs */}
          <CommandGroup heading={t('commandMenu.groups.myServers')}>
            {servers.length > 0 ? (
              servers.map((server) => {
                const iconUrl = getGuildIconUrl(server.id, server.icon ?? null)
                return (
                  <CommandItem
                    key={server.id}
                    value={server.name}
                    onSelect={() => runCommand(() => onSelectServer?.(server.id))}
                  >
                    <Avatar className="size-5 rounded-sm">
                      <AvatarImage
                        src={iconUrl ?? undefined}
                        alt={server.name}
                        referrerPolicy="no-referrer"
                        onError={() => logger.warn("avatar", `CommandMenu: failed to load guild icon ${server.id}`, iconUrl)}
                      />
                      <AvatarFallback className="rounded-sm text-[10px]">
                        {server.name.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span>{server.name}</span>
                  </CommandItem>
                )
              })
            ) : (
              <CommandItem disabled>
                <ServerIcon />
                <span className="text-muted-foreground">{t('commandMenu.noServers')}</span>
              </CommandItem>
            )}
          </CommandGroup>

          <CommandSeparator />

          {/* Liens utiles */}
          <CommandGroup heading={t('commandMenu.groups.usefulLinks')}>
            <CommandItem
              onSelect={() =>
                runCommand(() =>
                  openExternal(
                    "https://discord.com/oauth2/authorize?client_id=1373916203814490194"
                  )
                )
              }
            >
              <PlusIcon />
              <span>{t('commandMenu.items.addModdy')}</span>
            </CommandItem>
            <CommandItem
              onSelect={() => runCommand(() => openExternal("https://moddy.app/support"))}
            >
              <TicketIcon />
              <span>{t('commandMenu.items.openTicket')}</span>
            </CommandItem>
            <CommandItem
              onSelect={() => runCommand(() => openExternal("https://docs.moddy.app"))}
            >
              <BookOpenIcon />
              <span>{t('commandMenu.items.documentation')}</span>
            </CommandItem>
            <CommandItem
              onSelect={() =>
                runCommand(() =>
                  openExternal("https://www.moddy.app/navigation/subscriptions/")
                )
              }
            >
              <SparklesIcon />
              <span>{t('commandMenu.items.subscriptions')}</span>
            </CommandItem>
            <CommandItem
              onSelect={() => runCommand(() => openExternal("https://status.moddy.app"))}
            >
              <InfoIcon />
              <span>{t('commandMenu.items.servicesStatus')}</span>
            </CommandItem>
          </CommandGroup>

          <CommandSeparator />

          {/* Mon compte */}
          <CommandGroup heading={t('commandMenu.groups.myAccount')}>
            <CommandItem onSelect={() => openPage("/cases")}>
              <GavelIcon />
              <span>{t('commandMenu.items.myPunishments')}</span>
            </CommandItem>
            <CommandItem onSelect={() => openPage("/violations")}>
              <ShieldAlertIcon />
              <span>{t('violations.title')}</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => onOpenNotifications?.())}>
              <BellIcon />
              <span>{t('commandMenu.items.notifications')}</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => onOpenBilling?.())}>
              <CreditCardIcon />
              <span>{t('commandMenu.items.billing')}</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => onOpenSettings?.())}>
              <SettingsIcon />
              <span>{t('commandMenu.items.settings')}</span>
            </CommandItem>
            {isStaff && (
              <CommandItem onSelect={() => runCommand(() => onNavigateToStaff?.())}>
                <ShieldIcon />
                <span>{t('navUser.staffPanel')}</span>
              </CommandItem>
            )}
            <CommandItem
              onSelect={() => runCommand(() => onLogoutRequest?.())}
              className="text-destructive data-selected:text-destructive data-selected:bg-destructive/10"
            >
              <LogOutIcon className="!text-destructive" />
              <span>{t('commandMenu.items.logOut')}</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
