import { Spinner } from '@/components/ui/spinner'
import { cn } from "@/lib/utils"
import { useState } from "react"
import { BellIcon, BillingIcon, CrownIcon, DocsIcon, HelpIcon, InfractionIcon, LogOutIcon, ScaleIcon, SettingsIcon, SwitchIcon } from '@/components/kit/icons'
import { useTranslation } from "react-i18next"
import type { NavigateFunction } from "react-router-dom"
import { toast } from "sonner"
import { openBillingPortal } from "@/services/guilds"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { SettingsDialog } from "@/components/settings-dialog"
import { useSanctions } from "@/contexts/SanctionContext"
import { Badge } from "@/components/ui/badge"
import { LEVEL_TONE } from "@/lib/sanctions"
import type { User } from "@/lib/auth"

interface NavUserProps {
  user: {
    name: string
    email: string | null
    avatar: string
    isStaff?: boolean
  }
  fullUser?: User | null
  onLogoutRequest?: () => void
  onOpenNotifications?: () => void
  unreadNotifications?: number
  onNavigate?: NavigateFunction
}

export function NavUser({ user, fullUser, onLogoutRequest, onOpenNotifications, unreadNotifications = 0, onNavigate }: NavUserProps) {
  const { isMobile } = useSidebar()
  const { t } = useTranslation()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [billingLoading, setBillingLoading] = useState(false)
  const { user: sanction } = useSanctions()

  const handleOpenBilling = async () => {
    setBillingLoading(true)
    try {
      const url = await openBillingPortal()
      window.location.href = url
    } catch {
      toast.error(t('settings.billing.portalError'))
    } finally {
      setBillingLoading(false)
    }
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                className="h-10 px-2 group-data-[collapsible=icon]:p-1! data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <Avatar className="size-6 shrink-0">
                  <AvatarImage src={user.avatar} alt="" referrerPolicy="no-referrer" />
                  <AvatarFallback className="text-[10px]">
                    {user.name?.slice(0, 2)?.toUpperCase() ?? '??'}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">{user.name}</span>
                <SwitchIcon className="ml-auto size-3.5! text-muted-foreground" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
              side={isMobile ? "bottom" : "right"}
              align="end"
              sideOffset={4}
            >
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm text-foreground">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarImage src={user.avatar} alt={user.name} referrerPolicy="no-referrer" />
                    <AvatarFallback className="rounded-lg">
                      {user.name?.slice(0, 2)?.toUpperCase() ?? '??'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate text-foreground">@{user.name}</span>
                    <span className="truncate text-xs text-foreground/70">
                      {user.email ?? fullUser?.user_id ?? t('navUser.discordAccount')}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem asChild>
                  <a href="https://www.moddy.app/navigation/subscriptions/" target="_blank" rel="noopener noreferrer">
                    <CrownIcon />
                    {t('navUser.upgradeToMax')}
                  </a>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                  <SettingsIcon />
                  {t('navUser.settings')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleOpenBilling} disabled={billingLoading}>
                  {billingLoading ? (
                    <Spinner />
                  ) : (
                    <BillingIcon />
                  )}
                  {t('navUser.billing')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onOpenNotifications}>
                  <BellIcon />
                  {t('navUser.notifications')}
                  {unreadNotifications > 0 && (
                    <Badge
                      variant="secondary"
                      className="ml-auto h-5 px-1.5 text-[11px] font-medium tabular-nums"
                    >
                      {unreadNotifications}
                    </Badge>
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onNavigate?.('/cases')}>
                  <ScaleIcon />
                  {t('navUser.myPunishments')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onNavigate?.('/violations')}>
                  <InfractionIcon />
                  {t('violations.title')}
                  {sanction.level !== 'none' && (
                    <span
                      className={cn('ml-auto size-1.5 rounded-full', LEVEL_TONE[sanction.level].dot)}
                      aria-hidden
                    />
                  )}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem asChild>
                  <a href="https://moddy.app/support" target="_blank" rel="noopener noreferrer">
                    <HelpIcon />
                    {t('sidebar.getHelp')}
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href="https://docs.moddy.app" target="_blank" rel="noopener noreferrer">
                    <DocsIcon />
                    {t('sidebar.documentation')}
                  </a>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={onLogoutRequest}>
                <LogOutIcon />
                {t('navUser.logOut')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        user={fullUser ?? null}
      />
    </>
  )
}
