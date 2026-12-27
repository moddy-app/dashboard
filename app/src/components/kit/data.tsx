import { useId, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { PersonAvatar, type Tone } from "@/components/kit/elements"
import { BackIcon, OpenRowIcon, RefreshIcon } from "@/components/kit/icons"
import { space } from "@/components/kit/space"
import type { KitIcon, KitPerson } from "@/components/kit/types"
import { cn } from "@/lib/utils"

const ROW =
  "rounded-2xl text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"

/* ------------------------------------------------------------------ liste */

export function ListGroup({ label, count, children }: { label?: string; count?: number; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={label ? id : undefined} className="flex flex-col gap-1">
      {label && (
        <h2 id={id} className="flex h-8 items-center gap-2 text-sm font-normal text-muted-foreground">
          {label}
          {count !== undefined && <span className="tabular-nums">{count}</span>}
        </h2>
      )}
      <div className="flex flex-col">{children}</div>
    </section>
  )
}

interface ListRowProps {
  /** Numéro ou référence courte, en tête de ligne. */
  reference?: string
  person?: KitPerson
  title: string
  /** Texte écrit par quelqu'un : il s'affiche en entier, sur plusieurs lignes. */
  wrap?: boolean
  /** Ce qui distingue cette ligne des autres, à côté du titre : `<Status>` ou `<Tag>`. */
  tag?: ReactNode
  /** Colonnes secondaires, dans le même ordre sur toutes les lignes. Sous le titre si la place manque. */
  cells?: ReactNode[]
  /** Date ou durée, à l'extrémité droite. */
  meta?: string
  /** Ouverture en cours. */
  pending?: boolean
  onOpen?: () => void
  /** Page du dashboard. */
  to?: string
  /** Adresse hors du dashboard, ouverte dans un nouvel onglet. */
  href?: string
}

export function ListRow({ reference, person, title, wrap, tag, cells, meta, pending, onOpen, to, href }: ListRowProps) {
  const body = (
    <>
      {reference && <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{reference}</span>}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 @[800px]/kit:flex-row @[800px]/kit:items-center @[800px]/kit:gap-4">
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {person && <PersonAvatar {...person} />}
          <span className={cn("min-w-0 text-base leading-6", wrap ? "wrap-break-word" : "truncate")}>{title}</span>
          {tag && <span className="flex shrink-0">{tag}</span>}
        </span>
        {cells && (
          <span className="flex min-w-0 flex-wrap gap-x-3 text-xs text-muted-foreground @[800px]/kit:contents @[800px]/kit:text-sm">
            {cells.map((cell, i) => (
              <span key={i} className="truncate empty:hidden @[800px]/kit:w-40 @[800px]/kit:shrink-0 @[800px]/kit:text-sm @[800px]/kit:text-muted-foreground @[800px]/kit:empty:block">
                {cell}
              </span>
            ))}
          </span>
        )}
      </span>
      {pending ? (
        <Spinner className="shrink-0 text-muted-foreground" />
      ) : (
        meta && <span className="w-20 shrink-0 text-right text-muted-foreground tabular-nums">{meta}</span>
      )}
    </>
  )
  // Dans une carte de `Section`, la ligne va d'un bord à l'autre, comme un réglage.
  const className =
    "-mx-3 flex min-h-11 items-center gap-4 px-3 py-2 text-sm in-data-[slot=card]:-mx-4 in-data-[slot=card]:rounded-none in-data-[slot=card]:px-4"
  if (to) {
    return (
      <Link to={to} className={cn(className, ROW)}>
        {body}
      </Link>
    )
  }
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cn(className, ROW)}>
        {body}
      </a>
    )
  }
  if (!onOpen) return <div className={className}>{body}</div>
  return (
    <button type="button" onClick={onOpen} disabled={pending} className={cn(className, ROW)}>
      {body}
    </button>
  )
}

/** Quelques chiffres en tête de page, sans cadre autour. Un chiffre qui a sa page s'ouvre. */
export function Figures({ items }: { items: { label: string; value: string; to?: string }[] }) {
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-4">
      {items.map((item) => (
        <div key={item.label} className="group relative flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">
            {item.to ? (
              <Link to={item.to} className="outline-none group-hover:text-foreground after:absolute after:-inset-2 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring/50">
                {item.label}
              </Link>
            ) : (
              item.label
            )}
          </dt>
          <dd className="text-2xl leading-8 font-medium tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

interface FilterSelectProps {
  /** Nom accessible : « Période ». */
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}

/** Filtre à choix unique d'une page de données. */
export function FilterSelect({ label, value, onChange, options }: FilterSelectProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

interface PagerProps {
  page: number
  pages: number
  onChange: (page: number) => void
  disabled?: boolean
}

/** Rien à afficher tant que tout tient sur une page. */
export function Pager({ page, pages, onChange, disabled }: PagerProps) {
  const { t } = useTranslation()
  if (pages <= 1) return null
  return (
    <nav className="flex items-center justify-between gap-4 text-muted-foreground">
      <span className="tabular-nums">{t("kit.page", { page, pages })}</span>
      <span className="flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" onClick={() => onChange(page - 1)} disabled={disabled || page <= 1} aria-label={t("kit.previousPage")}>
          <BackIcon />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={() => onChange(page + 1)} disabled={disabled || page >= pages} aria-label={t("kit.nextPage")}>
          <OpenRowIcon />
        </Button>
      </span>
    </nav>
  )
}

/* -------------------------------------------------------------- catalogue */

export function CatalogGrid({ title, children }: { title?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={cn("flex flex-col", space.heading)}>
      {title && (
        <h2 id={id} className={cn("text-lg leading-7 font-medium", space.inset)}>
          {title}
        </h2>
      )}
      <div className="grid grid-cols-1 gap-3 @[560px]/kit:grid-cols-2 @[860px]/kit:grid-cols-3">{children}</div>
    </section>
  )
}

interface CatalogCardProps {
  icon: KitIcon
  title: string
  /** À quoi il sert. Inutile une fois l'élément en service : son état suffit. */
  description?: string
  /** `<Status>`. */
  status?: ReactNode
  to: string
}

export function CatalogCard({ icon: Icon, title, description, status, to }: CatalogCardProps) {
  return (
    <Link to={to} className="group rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
      <Card
        className={cn(
          "h-full flex-row gap-3 p-4 shadow-xs ring-0 transition-colors group-hover:bg-accent/60",
          !description && "items-center"
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-tint">
          <Icon aria-hidden className="size-4.5" />
        </span>
        <span className={cn("flex min-w-0 flex-1 flex-col", space.hint)}>
          <span className="truncate text-base leading-6 font-medium">{title}</span>
          {status}
          {description && <span className="text-pretty text-muted-foreground">{description}</span>}
        </span>
      </Card>
    </Link>
  )
}

/* ---------------------------------------------------------- page d'accueil */

interface RefreshActionProps {
  label: string
  onClick: () => void
  pending: boolean
}

/** Actualiser une liste : petite icône discrète, qui tourne pendant l'actualisation. */
export function RefreshAction({ label, onClick, pending }: RefreshActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-foreground"
          aria-label={label}
          aria-busy={pending}
          // Pas de `disabled` : l'icône pâlirait à chaque chargement de la page.
          onClick={pending ? undefined : onClick}
        >
          <RefreshIcon className={cn(pending && "animate-spin motion-reduce:animate-none")} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Destinations de la page d'accueil : on les reconnaît à leur image. `refresh` se place après la dernière. */
export function LauncherGrid({ refresh, children }: { refresh?: RefreshActionProps; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col items-center", space.heading)}>
      <div className="grid w-full grid-cols-1 gap-3 @[420px]/kit:grid-cols-2 @[680px]/kit:grid-cols-3">{children}</div>
      {refresh && <RefreshAction {...refresh} />}
    </div>
  )
}

interface LauncherTileProps {
  title: string
  image?: string | null
  /** Coche à côté du nom. */
  mark?: ReactNode
  /** `<Status>` ou `<Tag>`, seulement s'il apprend quelque chose. */
  tag?: ReactNode
  disabled?: boolean
  onOpen: () => void
}

export function LauncherTile({ title, image, mark, tag, disabled, onOpen }: LauncherTileProps) {
  return (
    <Card className="relative flex-row items-center gap-4 px-4 py-3 shadow-xs @[420px]/kit:flex-col @[420px]/kit:gap-3 @[420px]/kit:py-6 @[420px]/kit:text-center ring-0 transition-colors has-[button:enabled:hover]:bg-tint">
      <span className={cn("contents", disabled && "[&>*]:opacity-50")}>
        <PersonAvatar name={title} image={image} size="tile" />
      </span>
      <span className="flex w-full min-w-0 flex-col items-start gap-1.5 @[420px]/kit:items-center">
        <span className="flex max-w-full items-center gap-1.5">
          {/* Le bouton couvre la tuile : une seule cible, un seul arrêt au clavier. */}
          <button
            type="button"
            onClick={onOpen}
            disabled={disabled}
            className="min-w-0 truncate text-base leading-6 font-medium outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring/50"
          >
            {title}
          </button>
          {mark && <span className="relative z-10 flex shrink-0">{mark}</span>}
        </span>
        {tag}
      </span>
    </Card>
  )
}

/* --------------------------------------------------------------- situation */

const SCALE: Record<Tone, string> = {
  neutral: "bg-muted-foreground/40",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  info: "bg-info",
}

interface StandingProps {
  title: string
  description: string
  /** Du meilleur au pire. */
  steps: string[]
  /** Rang de l'étape en cours. */
  current: number
  tone: Tone
}

/** Où l'on en est sur une échelle courte : la phrase d'abord, l'échelle dessous. */
export function Standing({ title, description, steps, current, tone }: StandingProps) {
  return (
    <Card className="gap-6 px-4 py-5 shadow-xs ring-0">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg leading-7 font-medium">{title}</h2>
        <p className="text-pretty text-muted-foreground">{description}</p>
      </div>
      <ol className="flex gap-1.5">
        {steps.map((step, i) => (
          <li key={step} aria-current={i === current ? "step" : undefined} className="flex min-w-0 flex-1 flex-col gap-2">
            <span aria-hidden className={cn("h-1.5 rounded-full", i <= current ? SCALE[tone] : "bg-muted")} />
            <span className={cn("truncate text-xs", i === current ? "font-medium" : "text-muted-foreground")}>{step}</span>
          </li>
        ))}
      </ol>
    </Card>
  )
}
