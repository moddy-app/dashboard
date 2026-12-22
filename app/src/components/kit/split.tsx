import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupTextarea } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/message"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { PersonAvatar, type Tone } from "@/components/kit/elements"
import { ArrowUpIcon, BackIcon, CloseIcon, SearchIcon, TickIcon } from "@/components/kit/icons"
import { ErrorState, PageRoot } from "@/components/kit/page"
import { QuietActions } from "@/components/kit/quiet"
import { space } from "@/components/kit/space"
import type { KitIcon, KitPerson, KitPrimaryAction } from "@/components/kit/types"
import { cn } from "@/lib/utils"

const ROW =
  "rounded-2xl text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"

interface SplitPageProps {
  title: string
  /** `<Action iconOnly>` et `<MoreMenu>`. */
  actions?: ReactNode
  search?: { value: string; onChange: (value: string) => void; placeholder: string }
  /** `<FilterMenu>`, à côté de la recherche. */
  filter?: ReactNode
  /** `<FilterTags>` ou `<SelectionBar>`, sous la recherche. */
  toolbar?: ReactNode
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  /** Des `<SplitRow>`, puis `<LoadMore>`. */
  list: ReactNode
  /** Le `<Detail>` ou le `<PaneForm>` ouvert, ou `null`. */
  detail: ReactNode | null
  /** Affiché à droite quand rien n'est ouvert. */
  placeholder: ReactNode
  /** Retour à la liste, sur petit écran. */
  onBack: () => void
}

/** Liste à gauche, dossier ouvert à droite. Sur petit écran, l'un ou l'autre. */
export function SplitPage({
  title,
  actions,
  search,
  filter,
  toolbar,
  loading,
  error,
  onRetry,
  list,
  detail,
  placeholder,
  onBack,
}: SplitPageProps) {
  return (
    <PageRoot fixed>
      <div className="grid h-full grid-cols-1 grid-rows-1 @[760px]/kit:grid-cols-[320px_minmax(0,1fr)]">
        <div
          className={cn("min-h-0 min-w-0 flex-col @[760px]/kit:flex @[760px]/kit:border-r", detail ? "hidden" : "flex")}
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-2 pr-4 pl-6">
            <h1 className="truncate text-base font-medium">{title}</h1>
            {actions && <div className="flex items-center">{actions}</div>}
          </div>
          {(search || filter) && (
            <div className="flex shrink-0 items-center gap-1 px-3 pb-3">
              {search && (
                <InputGroup className="min-w-0 flex-1">
                  <InputGroupAddon>
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    type="search"
                    value={search.value}
                    onChange={(e) => search.onChange(e.target.value)}
                    placeholder={search.placeholder}
                    aria-label={search.placeholder}
                  />
                </InputGroup>
              )}
              {filter}
            </div>
          )}
          {toolbar}
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-6">
            {error ? <ErrorState message={error} onRetry={onRetry} /> : loading ? <RowsSkeleton /> : list}
          </div>
        </div>
        <div className={cn("min-h-0 min-w-0 overflow-y-auto @[760px]/kit:block", !detail && "hidden")}>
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

function RowsSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t("kit.loading")} className="flex flex-col gap-0.5">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 p-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

interface SplitRowProps {
  person: KitPerson
  title: string
  description: string
  /** Icône de la mesure ou de l'état. */
  icon?: { icon: KitIcon; tone?: Tone; label: string }
  meta?: string
  selected?: boolean
  /** Dossier clos : la ligne s'efface sans disparaître. */
  muted?: boolean
  /** Sélection multiple en cours : la ligne se coche au lieu de s'ouvrir. */
  checked?: boolean
  /** Clic droit. */
  menu?: { label: string; icon?: KitIcon; onSelect: () => void }[]
  onOpen: () => void
}

export function SplitRow({ person, title, description, icon, meta, selected, muted, checked, menu, onOpen }: SplitRowProps) {
  const checking = checked !== undefined
  const row = (
    <Item asChild className={cn("flex-nowrap gap-3 border-0 p-3", ROW, (checking ? checked : selected) && "bg-muted hover:bg-muted")}>
      <button
        type="button"
        onClick={onOpen}
        role={checking ? "checkbox" : undefined}
        aria-checked={checked}
        aria-current={(!checking && selected) || undefined}
      >
        <ItemMedia className="size-8 translate-y-0! self-center!">
          {checking ? (
            // La ligne entière est la case : celle-ci ne fait que la montrer.
            <span
              aria-hidden
              className={cn(
                "flex size-4 items-center justify-center rounded-[5px] border shadow-xs [&_svg]:size-3",
                checked ? "border-primary bg-primary text-primary-foreground" : "border-input"
              )}
            >
              {checked && <TickIcon />}
            </span>
          ) : (
            <PersonAvatar {...person} large />
          )}
        </ItemMedia>
        <ItemContent className={cn("min-w-0", space.hint)}>
          <ItemTitle className={cn("block w-full truncate leading-5", muted && "font-normal text-muted-foreground")}>
            {title}
          </ItemTitle>
          <ItemDescription className="line-clamp-1 text-xs leading-4">{description}</ItemDescription>
        </ItemContent>
        <ItemActions className="flex-col items-end gap-1 text-xs leading-4 text-muted-foreground">
          <span className="flex h-5 items-center">{icon && <IconOnly {...icon} />}</span>
          {meta}
        </ItemActions>
      </button>
    </Item>
  )
  if (!menu) return row
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent>
        {menu.map(({ label, icon: Icon, onSelect }) => (
          <ContextMenuItem key={label} onSelect={onSelect}>
            {Icon && <Icon />}
            {label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  )
}

const ICON_TONE: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
}

function IconOnly({ icon: Icon, tone = "neutral", label }: { icon: KitIcon; tone?: Tone; label: string }) {
  return (
    <span role="img" aria-label={label} title={label}>
      <Icon aria-hidden className={cn("size-4", ICON_TONE[tone])} />
    </span>
  )
}

/** En bas d'une liste : la suite se charge quand on y arrive. */
export function LoadMore({ onVisible }: { onVisible: () => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver((entries) => entries[0]?.isIntersecting && onVisible())
    observer.observe(el)
    return () => observer.disconnect()
  }, [onVisible])
  return (
    <div ref={ref} role="status" aria-label={t("kit.loading")} className="flex justify-center py-4 text-muted-foreground">
      <Spinner />
    </div>
  )
}

interface SelectionBarProps {
  /** « 3 dossiers sélectionnés ». */
  label: string
  /** `<Action>` appliquées à la sélection. */
  actions: ReactNode
  /** Quitte la sélection multiple. */
  onClose: () => void
}

export function SelectionBar({ label, actions, onClose }: SelectionBarProps) {
  const { t } = useTranslation()
  return (
    <div role="toolbar" aria-label={label} className="flex shrink-0 items-center gap-1 pr-3 pb-2 pl-6">
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{label}</span>
      <QuietActions value={true}>{actions}</QuietActions>
      <Button type="button" variant="ghost" size="icon-xs" onClick={onClose} aria-label={t("kit.closeSelection")} className="text-muted-foreground">
        <CloseIcon />
      </Button>
    </div>
  )
}

interface PaneFormProps {
  title: string
  description?: string
  onCancel: () => void
  submit: KitPrimaryAction
  /** Des `<Section>`. */
  children: ReactNode
}

/** Petit formulaire à la place du dossier : en créer un, lui ajouter une mesure. */
export function PaneForm({ title, description, onCancel, submit, children }: PaneFormProps) {
  const { t } = useTranslation()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!submit.disabled && !submit.pending) submit.onClick()
      }}
      className={cn("mx-auto flex max-w-[600px] flex-col px-3 pt-4 pb-28 @[1000px]/kit:pt-10", space.header)}
    >
      <header className={cn("flex flex-col gap-1", space.inset)}>
        <h1 className="text-xl leading-7 font-medium">{title}</h1>
        {description && <p className="text-pretty text-muted-foreground">{description}</p>}
      </header>
      {children}
      <div className={cn("flex justify-end", space.group)}>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={submit.pending}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" disabled={submit.disabled || submit.pending}>
          {submit.pending && <Spinner data-icon="inline-start" />}
          {submit.label}
        </Button>
      </div>
    </form>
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

/** Pendant qu'un dossier se charge : même place, même forme. */
export function DetailSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t("kit.loading")} className="mx-auto flex max-w-[980px] flex-col gap-4 px-5 pt-6 @[1000px]/kit:px-8 @[1000px]/kit:pt-10">
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="mt-6 h-4 w-24" />
      <Skeleton className="h-10 w-2/3 rounded-2xl" />
      <Skeleton className="h-10 w-1/2 rounded-2xl" />
    </div>
  )
}

/** Un dossier : le récit au centre, ses propriétés à droite, sans carte autour. */
export function Detail({ title, description, actions, properties, children }: DetailProps) {
  return (
    <article className="@container/detail">
      <div className="mx-auto grid max-w-[640px] grid-cols-1 gap-x-12 gap-y-8 px-5 pt-4 pb-28 @[640px]/detail:px-8 @[640px]/detail:pt-10 @[760px]/detail:max-w-[980px] @[760px]/detail:grid-cols-[minmax(0,1fr)_180px] @[760px]/detail:grid-rows-[auto_1fr]">
        <header className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-4">
            <h1 className="min-w-0 text-xl leading-7 font-medium text-balance">{title}</h1>
            {actions && <div className="-my-1 flex shrink-0 items-center gap-1">{actions}</div>}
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

interface RecordRowProps {
  icon: KitIcon
  tone?: Tone
  label: string
  /** Texte écrit par quelqu'un, sous le nom. */
  note?: string | null
  /** Durée ou date de fin, à droite. */
  meta?: string
  /** N'a plus d'effet. */
  muted?: boolean
  action?: { label: string; onClick: () => void }
}

/** Les décisions d'un dossier (mesures en vigueur, passées) : une carte de `<RecordRow>`. */
export function RecordCard({ children }: { children: ReactNode }) {
  return <Card className={cn("gap-0 divide-y py-0 shadow-xs ring-0", space.inset)}>{children}</Card>
}

export function RecordRow({ icon: Icon, tone = "neutral", label, note, meta, muted, action }: RecordRowProps) {
  return (
    <div className={cn("flex items-center gap-3", space.row, muted && "text-muted-foreground")}>
      <Icon aria-hidden className={cn("size-5 shrink-0", ICON_TONE[muted ? "neutral" : tone])} />
      <span className={cn("flex min-w-0 flex-1 flex-col", space.hint)}>
        <span className={cn("leading-5", !muted && "font-medium")}>{label}</span>
        {note && <span className="wrap-break-word text-muted-foreground">{note}</span>}
      </span>
      {meta && <span className="shrink-0 text-right text-muted-foreground">{meta}</span>}
      {action && (
        <Button type="button" variant="outline" size="sm" onClick={action.onClick} className="-mr-1">
          {action.label}
        </Button>
      )}
    </div>
  )
}

interface DetailSectionProps {
  title: string
  /** `<Action>` liée à la section, par exemple « Ajouter ». */
  action?: ReactNode
  children: ReactNode
}

export function DetailSection({ title, action, children }: DetailSectionProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn("flex flex-col", space.heading)}>
      <div className="flex items-center justify-between gap-4">
        <h2 id={id} className="text-base leading-6 font-medium">
          {title}
        </h2>
        {action && <QuietActions value={true}>{action}</QuietActions>}
      </div>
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
  person?: KitPerson
  icon?: KitIcon
  tone?: Tone
  meta: string
  children: ReactNode
}

export function TimelineEvent({ person, icon: Icon, tone = "neutral", meta, children }: TimelineEventProps) {
  return (
    <li>
      <Marker>
        <MarkerIcon className="flex size-5 items-center justify-center">
          {person ? <PersonAvatar {...person} /> : Icon && <Icon aria-hidden className={ICON_TONE[tone]} />}
        </MarkerIcon>
        <MarkerContent>
          {children} <span className="whitespace-nowrap">· {meta}</span>
        </MarkerContent>
      </Marker>
    </li>
  )
}

interface CommentProps {
  person: KitPerson
  meta: string
  /** Écrit par la personne connectée : à droite, dans la couleur principale. */
  own?: boolean
  /** Ce qui distingue ce message des autres : « Note interne », « Signalé ». */
  tag?: { label: string; tone: "warning" | "danger" }
  children: ReactNode
}

/** Message d'un dossier : composants `Message` et `Bubble` de shadcn. */
export function Comment({ person, meta, own, tag, children }: CommentProps) {
  const align = own ? "end" : "start"
  return (
    <li>
      <Message align={align}>
        {!own && (
          <MessageAvatar className="min-w-5 self-start bg-transparent pt-0.5">
            <PersonAvatar {...person} />
          </MessageAvatar>
        )}
        <MessageContent className="gap-1">
          <MessageHeader className="gap-2 px-0 font-normal">
            {!own && <span className="truncate text-foreground">{person.name}</span>}
            <span className="shrink-0">{meta}</span>
            {tag && <span className={cn("shrink-0", tag.tone === "danger" ? "text-destructive" : "text-warning")}>{tag.label}</span>}
          </MessageHeader>
          <Bubble variant={tag ? "outline" : own ? "default" : "muted"} align={align}>
            <BubbleContent className="whitespace-pre-wrap">{children}</BubbleContent>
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
  maxLength?: number
}

export function Composer({ value, onChange, onSubmit, placeholder, pending, maxLength }: ComposerProps) {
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
        maxLength={maxLength}
        className="min-h-12"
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

