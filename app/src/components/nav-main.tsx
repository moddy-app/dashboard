import type { IconComponent } from "@/components/icons"
import { OpenRowIcon } from "@/components/kit/icons"
import { ModuleStatusDot } from "@/components/module/module-status-dot"
import type { ModuleStatus } from "@/lib/modules"
import { Link, useLocation } from "react-router-dom"

import * as React from "react"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"

interface NavSubItem {
  title: string
  url: string
  icon?: IconComponent
  disabled?: boolean
  /** Étiquette d'état (« Beta »…) posée après le titre. */
  badge?: string
  /** Statut d'un module : petit point à droite de l'entrée. */
  status?: ModuleStatus
  /** Titre de groupe affiché au-dessus de cette entrée. */
  group?: string
}

interface NavItem {
  title: string
  url: string
  icon?: IconComponent
  isActive?: boolean
  disabled?: boolean
  /** Étiquette d'état (« Beta »…) posée après le titre. */
  badge?: string
  items?: NavSubItem[]
}

/**
 * État d'un module dans la navigation. Seul ce qui sort de l'ordinaire se voit :
 * actif ou jamais configuré, le nom suffit (l'état reste lu par les lecteurs
 * d'écran, et s'affiche en toutes lettres sur la page du module).
 */
function NavStatus({ status }: { status: ModuleStatus }) {
  const silent = status === "active" || status === "not_configured"
  return <ModuleStatusDot status={status} className={cn("ml-auto size-1.5", silent && "sr-only")} />
}

/**
 * Étiquette d'état d'une entrée de navigation. Elle disparaît quand la sidebar
 * est repliée en icônes : il n'y reste plus de titre à qualifier.
 */
function NavBadge({ children }: { children: string }) {
  return (
    <span className="ml-auto shrink-0 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
      {children}
    </span>
  )
}

/** Barre repliée : il n'y a plus la place de déplier la section, elle s'ouvre en menu à côté. */
function NavFlyout({ item, current }: { item: NavItem; current: string }) {
  const inside = item.items?.some((sub) => sub.url === current)
  return (
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton isActive={inside} aria-label={item.title} title={item.title}>
            {item.icon && <item.icon />}
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" sideOffset={8} className="w-56">
          {item.items?.map((sub) => (
            <React.Fragment key={sub.url}>
              {sub.group && <DropdownMenuLabel>{sub.group}</DropdownMenuLabel>}
              <DropdownMenuItem asChild disabled={sub.disabled} className={cn(sub.url === current && "bg-accent font-medium")}>
                <Link to={sub.url} aria-current={sub.url === current ? "page" : undefined}>
                  {sub.icon && <sub.icon />}
                  <span className="truncate">{sub.title}</span>
                  {sub.status && <NavStatus status={sub.status} />}
                </Link>
              </DropdownMenuItem>
            </React.Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  )
}

export function NavMain({
  items,
  label,
}: {
  items: NavItem[]
  label?: string
}) {
  const location = useLocation()
  const { state, isMobile } = useSidebar()
  const folded = state === "collapsed" && !isMobile

  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarMenu className="gap-px">
        {items.map((item) => {
          const hasChildren = item.items && item.items.length > 0
          const isCurrentlyActive =
            item.isActive ?? location.pathname === item.url

          // Item avec sous-menu
          if (hasChildren && folded) return <NavFlyout key={item.title} item={item} current={location.pathname} />
          if (hasChildren) {
            const isSubActive = item.items?.some(
              (sub) => location.pathname === sub.url
            )
            return (
              <Collapsible
                key={item.title}
                asChild
                defaultOpen={isCurrentlyActive || isSubActive}
                className="group/collapsible"
              >
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip={item.title}
                      className={cn(
                        item.disabled && "opacity-50 cursor-not-allowed pointer-events-none"
                      )}
                    >
                      {item.icon && <item.icon />}
                      <span>{item.title}</span>
                      <OpenRowIcon className="ml-auto size-3! transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub className="mx-0 gap-px border-l-0 px-0 pt-0 pb-2">
                      {item.items?.map((subItem) => {
                        const isSubCurrent = location.pathname === subItem.url
                        return (
                          <React.Fragment key={subItem.title}>
                          {subItem.group && (
                            <li className="py-1 pr-2.5 pl-9 text-xs text-muted-foreground not-first:pt-3">
                              {subItem.group}
                            </li>
                          )}
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton
                              asChild={!subItem.disabled}
                              isActive={isSubCurrent}
                              className={cn(
                                "translate-x-0 pr-2.5 pl-9",
                                subItem.disabled &&
                                  "opacity-40 cursor-not-allowed pointer-events-none"
                              )}
                            >
                              {subItem.disabled ? (
                                <span>
                                  {subItem.icon && (
                                    <subItem.icon />
                                  )}
                                  <span className="truncate">{subItem.title}</span>
                                  {subItem.badge && (
                                    <NavBadge>{subItem.badge}</NavBadge>
                                  )}
                                </span>
                              ) : (
                                <Link to={subItem.url}>
                                  {subItem.icon && (
                                    <subItem.icon />
                                  )}
                                  <span className="truncate">{subItem.title}</span>
                                  {subItem.badge && (
                                    <NavBadge>{subItem.badge}</NavBadge>
                                  )}
                                  {subItem.status && (
                                    <NavStatus status={subItem.status} />
                                  )}
                                </Link>
                              )}
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                          </React.Fragment>
                        )
                      })}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            )
          }

          // Item simple (sans sous-menu)
          return (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                asChild={!item.disabled && item.url !== '#'}
                tooltip={item.title}
                isActive={isCurrentlyActive}
                className={cn(
                  item.disabled && "opacity-50 cursor-not-allowed pointer-events-none"
                )}
              >
                {item.disabled || item.url === '#' ? (
                  <span>
                    {item.icon && <item.icon />}
                    <span className="truncate">{item.title}</span>
                    {item.badge && <NavBadge>{item.badge}</NavBadge>}
                  </span>
                ) : (
                  <Link to={item.url}>
                    {item.icon && <item.icon />}
                    <span className="truncate">{item.title}</span>
                    {item.badge && <NavBadge>{item.badge}</NavBadge>}
                  </Link>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
