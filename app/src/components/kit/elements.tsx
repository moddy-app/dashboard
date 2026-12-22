import { useContext, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { CheckIcon, CloseIcon, ErrorIcon, InfoIcon, MoreIcon, WarningIcon } from "@/components/kit/icons"
import { QuietActions } from "@/components/kit/quiet"
import type { KitIcon, KitPerson } from "@/components/kit/types"
import { cn } from "@/lib/utils"

interface ActionProps {
  label: string
  icon?: KitIcon
  /** N'affiche que l'icône ; `label` devient le nom accessible. */
  iconOnly?: boolean
  onClick?: () => void
  to?: string
  pending?: boolean
  disabled?: boolean
}

/** Bouton secondaire. L'action principale passe par `primary` de la page. */
export function Action({ label, icon: Icon, iconOnly, onClick, to, pending, disabled }: ActionProps) {
  const quiet = useContext(QuietActions)
  const content = (
    <>
      {pending ? <Spinner data-icon="inline-start" /> : Icon && <Icon data-icon={iconOnly ? undefined : "inline-start"} />}
      {!iconOnly && label}
    </>
  )
  const props = {
    variant: iconOnly || quiet ? "ghost" : "outline",
    size: iconOnly ? (quiet ? "icon-sm" : "icon") : quiet ? "xs" : "default",
    className: cn((iconOnly || quiet) && "text-muted-foreground", quiet && "font-normal"),
    "aria-label": iconOnly ? label : undefined,
  } as const
  return to ? (
    <Button {...props} asChild>
      <Link to={to}>{content}</Link>
    </Button>
  ) : (
    <Button {...props} type="button" onClick={onClick} disabled={disabled || pending}>
      {content}
    </Button>
  )
}

interface MoreMenuProps {
  items: { label: string; icon?: KitIcon; onSelect: () => void; destructive?: boolean; disabled?: boolean }[]
}

/** Menu « … » : tout ce qui n'est pas l'action courante. */
export function MoreMenu({ items }: MoreMenuProps) {
  const { t } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="-mr-2 text-muted-foreground" aria-label={t("kit.more")}>
          <MoreIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max">
        {items.map(({ label, icon: Icon, onSelect, destructive, disabled }) => (
          <DropdownMenuItem
            key={label}
            onSelect={onSelect}
            disabled={disabled}
            variant={destructive ? "destructive" : "default"}
          >
            {Icon && <Icon />}
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export type Tone = "neutral" | "success" | "warning" | "danger" | "info"

const DOT: Record<Tone, string> = {
  neutral: "bg-muted-foreground/40",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  info: "bg-info",
}

const TEXT: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
}

/**
 * État : un point de couleur et un mot, jamais la couleur seule. Sans fond ni
 * contour (`plain`) à côté d'un titre, où un badge ferait concurrence aux boutons.
 */
export function Status({ tone = "neutral", label, plain }: { tone?: Tone; label: string; plain?: boolean }) {
  if (plain) {
    return (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} />
        {label}
      </span>
    )
  }
  return (
    <Badge variant="outline" className="font-normal">
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} />
      {label}
    </Badge>
  )
}

/** Icône et mot côte à côte (mesure, type…). Seule l'icône prend la couleur. */
export function Tag({ icon: Icon, tone = "neutral", label }: { icon: KitIcon; tone?: Tone; label: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Icon aria-hidden className={cn("size-4 shrink-0", TEXT[tone])} />
      <span className="truncate">{label}</span>
    </span>
  )
}

export function PersonAvatar({ name, image, icon: Icon, large }: KitPerson & { large?: boolean }) {
  return (
    <Avatar className={large ? "size-8" : "size-5"}>
      {image && <AvatarImage src={image} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback className={cn("font-medium", large ? "text-xs" : "text-[9px]")}>
        {Icon ? <Icon aria-hidden className={large ? "size-4" : "size-3"} /> : name.slice(0, 2).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  )
}

export function Person({ name, image, icon }: KitPerson) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <PersonAvatar name={name} image={image} icon={icon} />
      <span className="truncate">{name}</span>
    </span>
  )
}

const NOTICE_ICON = { info: InfoIcon, success: CheckIcon, warning: WarningIcon, danger: ErrorIcon }

interface NoticeProps {
  tone?: "info" | "success" | "warning" | "danger"
  title: string
  /** Plusieurs problèmes : un par ligne. */
  items?: string[]
  /** Bouton qui règle le problème. */
  action?: { label: string; onClick: () => void; pending?: boolean }
  onDismiss?: () => void
  children?: ReactNode
}

/** Encart en haut de page ou de section : il manque quelque chose, ou ça a échoué. */
export function Notice({ tone = "info", title, items, action, onDismiss, children }: NoticeProps) {
  const { t } = useTranslation()
  const Icon = NOTICE_ICON[tone]
  return (
    <Alert className="rounded-2xl border-transparent shadow-xs">
      <Icon className={TEXT[tone]} />
      <AlertTitle>{title}</AlertTitle>
      {children && <AlertDescription>{children}</AlertDescription>}
      {items && items.length > 0 && (
        <AlertDescription>
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </AlertDescription>
      )}
      {action && (
        // Sous le texte : dans la première colonne, le bouton élargirait celle de l'icône.
        <AlertDescription className="col-start-2">
          <Button type="button" variant="outline" size="sm" onClick={action.onClick} disabled={action.pending} className="mt-1">
            {action.pending && <Spinner data-icon="inline-start" />}
            {action.label}
          </Button>
        </AlertDescription>
      )}
      {onDismiss && (
        <AlertAction>
          <Button type="button" variant="ghost" size="icon-xs" onClick={onDismiss} aria-label={t("common.dismiss")}>
            <CloseIcon />
          </Button>
        </AlertAction>
      )}
    </Alert>
  )
}
