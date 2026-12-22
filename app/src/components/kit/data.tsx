import { useId, type KeyboardEvent, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Card } from "@/components/ui/card"
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/message"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { PersonAvatar } from "@/components/kit/elements"
import { ArrowUpIcon, BackIcon, OpenRowIcon } from "@/components/kit/icons"
import { PageRoot } from "@/components/kit/page"
import { space } from "@/components/kit/space"
import type { KitIcon } from "@/components/kit/types"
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
  person?: { name: string; image?: string | null }
  title: string
  /** Texte écrit par quelqu'un : il s'affiche en entier, sur plusieurs lignes. */
  wrap?: boolean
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

export function ListRow({ reference, person, title, wrap, cells, meta, pending, onOpen, to, href }: ListRowProps) {
  const body = (
    <>
      {reference && <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{reference}</span>}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 @[800px]/kit:flex-row @[800px]/kit:items-center @[800px]/kit:gap-4">
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {person && <PersonAvatar name={person.name} image={person.image} />}
          <span className={cn("min-w-0", wrap ? "wrap-break-word" : "truncate")}>{title}</span>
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
          <dd className="text-lg leading-6 font-medium tabular-nums">{item.value}</dd>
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

/* ------------------------------------------------------- liste et dossier */

interface SplitPageProps {
  title: string
  /** `<Action iconOnly>` : rechercher, filtrer, créer. */
  actions?: ReactNode
  /** Des `<SplitRow>`. */
  list: ReactNode
  /** Le `<Detail>` ouvert, ou `null`. */
  detail: ReactNode | null
  /** Affiché à droite quand rien n'est ouvert. */
  placeholder: ReactNode
  /** Retour à la liste, sur petit écran. */
  onBack: () => void
}

/** Liste à gauche, dossier ouvert à droite. Sur petit écran, l'un ou l'autre. */
export function SplitPage({ title, actions, list, detail, placeholder, onBack }: SplitPageProps) {
  return (
    <PageRoot fixed>
      <div className="grid h-full grid-cols-1 grid-rows-1 @[760px]/kit:grid-cols-[320px_minmax(0,1fr)]">
        <div
          className={cn(
            "min-h-0 flex-col @[760px]/kit:flex @[760px]/kit:border-r",
            detail ? "hidden" : "flex"
          )}
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-2 pr-3 pl-5">
            <h1 className="truncate text-base font-medium">{title}</h1>
            {actions && <div className="flex items-center">{actions}</div>}
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-6">{list}</div>
        </div>
        <div className={cn("min-h-0 overflow-y-auto @[760px]/kit:block", !detail && "hidden")}>
          {detail ? (
            <>
              <div className="px-2 pt-3 @[760px]/kit:hidden">
                <Button variant="ghost" size="sm" type="button" onClick={onBack} className="text-muted-foreground">
                  <BackIcon data-icon="inline-start" />
                  {title}
                </Button>
              </div>
              {detail}
            </>
          ) : (
            <div className="flex h-full items-center">{placeholder}</div>
          )}
        </div>
      </div>
    </PageRoot>
  )
}

interface SplitRowProps {
  person: { name: string; image?: string | null }
  title: string
  description: string
  /** Icône de la mesure ou de l'état. */
  icon?: ReactNode
  meta?: string
  selected?: boolean
  /** Dossier clos : la ligne s'efface sans disparaître. */
  muted?: boolean
  onOpen: () => void
}

export function SplitRow({ person, title, description, icon, meta, selected, muted, onOpen }: SplitRowProps) {
  return (
    <Item asChild className={cn("flex-nowrap gap-3 border-0 p-3", ROW, selected && "bg-muted hover:bg-muted")}>
      <button type="button" onClick={onOpen} aria-current={selected || undefined}>
        <ItemMedia className="translate-y-0! self-center!">
          <PersonAvatar name={person.name} image={person.image} large />
        </ItemMedia>
        <ItemContent className={cn("min-w-0", space.hint)}>
          <ItemTitle className={cn("block w-full truncate leading-5", muted && "font-normal text-muted-foreground")}>
            {title}
          </ItemTitle>
          <ItemDescription className="line-clamp-1 text-xs leading-4">{description}</ItemDescription>
        </ItemContent>
        <ItemActions className="flex-col items-end gap-1 text-xs leading-4 text-muted-foreground">
          <span className="flex h-5 items-center">{icon}</span>
          {meta}
        </ItemActions>
      </button>
    </Item>
  )
}

interface DetailProps {
  title: string
  description?: string
  /** `<Action>` et `<MoreMenu>`. */
  actions?: ReactNode
  /** Des `<Property>`. */
  properties: ReactNode
  /** Des `<DetailSection>`. */
  children: ReactNode
}

/** Un dossier : le récit au centre, ses propriétés à droite, sans carte autour. */
export function Detail({ title, description, actions, properties, children }: DetailProps) {
  return (
    <article className="@container/detail">
      <div className="mx-auto grid max-w-[640px] grid-cols-1 gap-x-12 gap-y-8 px-5 pt-4 pb-28 @[640px]/detail:px-8 @[640px]/detail:pt-10 @[760px]/detail:max-w-[980px] @[760px]/detail:grid-cols-[minmax(0,1fr)_180px] @[760px]/detail:grid-rows-[auto_1fr]">
        <header className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-4">
            <h1 className="min-w-0 text-xl leading-7 font-medium text-balance">{title}</h1>
            {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
          </div>
          {description && <p className="text-base leading-6 text-pretty">{description}</p>}
        </header>
        <dl className="flex flex-row flex-wrap gap-x-10 gap-y-5 @[760px]/detail:col-start-2 @[760px]/detail:row-span-2 @[760px]/detail:row-start-1 @[760px]/detail:flex-col @[760px]/detail:gap-6">
          {properties}
        </dl>
        <div className="flex min-w-0 flex-col gap-10">{children}</div>
      </div>
    </article>
  )
}

export function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="text-xs leading-4 text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 flex-col gap-1.5 leading-5">{children}</dd>
    </div>
  )
}

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn("flex flex-col", space.heading)}>
      <h2 id={id} className="text-base leading-6 font-medium">
        {title}
      </h2>
      {children}
    </section>
  )
}

/* --------------------------------------------------------------- activité */

/** Suite d'événements et de commentaires, du plus ancien au plus récent. */
export function Timeline({ children }: { children: ReactNode }) {
  return <ol className="flex flex-col gap-3">{children}</ol>
}

interface TimelineEventProps {
  person?: { name: string; image?: string | null }
  icon?: ReactNode
  meta: string
  children: ReactNode
}

export function TimelineEvent({ person, icon, meta, children }: TimelineEventProps) {
  return (
    <li>
      <Marker>
        <MarkerIcon className="size-5 [&_svg]:mx-auto [&_svg]:h-full">
          {person ? <PersonAvatar name={person.name} image={person.image} /> : icon}
        </MarkerIcon>
        <MarkerContent>
          {children} <span className="whitespace-nowrap">· {meta}</span>
        </MarkerContent>
      </Marker>
    </li>
  )
}

interface CommentProps {
  person: { name: string; image?: string | null }
  meta: string
  /** Écrit par la personne connectée : à droite, dans la couleur principale. */
  own?: boolean
  actions?: ReactNode
  children: ReactNode
}

/** Message d'un dossier : composants `Message` et `Bubble` de shadcn. */
export function Comment({ person, meta, own, actions, children }: CommentProps) {
  const align = own ? "end" : "start"
  return (
    <li>
      <Message align={align}>
        {!own && (
          <MessageAvatar className="min-w-5 self-start bg-transparent pt-0.5">
            <PersonAvatar name={person.name} image={person.image} />
          </MessageAvatar>
        )}
        <MessageContent className="gap-1">
          <MessageHeader className="gap-2 px-0 font-normal">
            {!own && <span className="truncate text-foreground">{person.name}</span>}
            <span className="shrink-0">{meta}</span>
            {actions}
          </MessageHeader>
          <Bubble variant={own ? "default" : "muted"} align={align}>
            <BubbleContent>{children}</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    </li>
  )
}

interface ComposerProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  placeholder: string
  pending?: boolean
}

export function Composer({ value, onChange, onSubmit, placeholder, pending }: ComposerProps) {
  const { t } = useTranslation()
  const canSend = value.trim().length > 0 && !pending
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canSend) onSubmit()
  }
  return (
    <InputGroup>
      <InputGroupTextarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <InputGroupAddon align="block-end">
        <InputGroupButton
          variant="default"
          size="icon-sm"
          className="ml-auto"
          onClick={onSubmit}
          disabled={!canSend}
          aria-label={t("kit.send")}
        >
          {pending ? <Spinner /> : <ArrowUpIcon />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}

/* -------------------------------------------------------------- catalogue */

export function CatalogGrid({ title, children }: { title?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={cn("flex flex-col", space.heading)}>
      {title && (
        <h2 id={id} className={cn("text-base leading-6 font-medium", space.inset)}>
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
  /** `<Status plain>`. */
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
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted">
          <Icon aria-hidden className="size-4.5" />
        </span>
        <span className={cn("flex min-w-0 flex-1 flex-col", space.hint)}>
          <span className="truncate leading-5 font-medium">{title}</span>
          {status}
          {description && <span className="text-pretty text-muted-foreground">{description}</span>}
        </span>
      </Card>
    </Link>
  )
}
