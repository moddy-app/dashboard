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
    size: iconOnly ? (quiet ? "icon-sm" : "icon") : quiet ? "sm" : "default",
    className: cn(iconOnly && "text-foreground", quiet && !iconOnly && "text-link hover:text-link"),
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

// Fond pâle et texte foncé de la même teinte, lisibles en clair comme en sombre.
const TINT: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success/15 text-[color-mix(in_oklab,var(--success)_50%,var(--foreground))]",
  warning: "bg-warning/20 text-[color-mix(in_oklab,var(--warning)_45%,var(--foreground))]",
  danger: "bg-destructive/12 text-[color-mix(in_oklab,var(--destructive)_65%,var(--foreground))]",
  info: "bg-info/15 text-[color-mix(in_oklab,var(--info)_45%,var(--foreground))]",
}

const TEXT: Record<Tone, string> = {
  neutral: "text-foreground",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
}

/** État : une pastille teintée, un point et un mot. Jamais la couleur seule. */
export function Status({ tone = "neutral", label }: { tone?: Tone; label: string }) {
  return (
    <Badge variant="outline" className={cn("w-fit border-transparent", TINT[tone])}>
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

const AVATAR = {
  small: { root: "size-5", text: "text-[9px]", icon: "size-3" },
  large: { root: "size-8", text: "text-xs", icon: "size-4" },
  tile: { root: "size-10 @[420px]/kit:size-16", text: "text-sm @[420px]/kit:text-xl", icon: "size-5 @[420px]/kit:size-7" },
  hero: { root: "size-20", text: "text-2xl", icon: "size-8" },
}

export function PersonAvatar({ name, image, icon: Icon, size = "small" }: KitPerson & { size?: keyof typeof AVATAR }) {
  const look = AVATAR[size]
  return (
    <Avatar className={look.root}>
      {image && <AvatarImage src={image} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback className={look.text}>
        {Icon ? <Icon aria-hidden className={look.icon} /> : name.slice(0, 2).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  )
}

export function Person({ name, image, icon }: KitPerson) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar name={name} image={image} icon={icon} />
      <span className="truncate">{name}</span>
    </span>
  )
}

// `Alert` peint ses icônes dans la couleur du texte : il faut insister.
const NOTICE_TONE = { info: "text-info!", success: "text-success!", warning: "text-warning!", danger: "text-destructive!" }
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
      <Icon className={NOTICE_TONE[tone]} />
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

/** L'action principale d'un état vide : bouton plein. */
export function PrimaryAction({ label, onClick, pending }: { label: string; onClick: () => void; pending?: boolean }) {
  return (
    <Button type="button" onClick={onClick} disabled={pending}>
      {label}
    </Button>
  )
}
