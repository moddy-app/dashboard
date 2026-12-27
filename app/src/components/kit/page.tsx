import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { UnsavedBar } from "@/components/unsaved-bar"
import { Notice, PersonAvatar } from "@/components/kit/elements"
import { BackIcon, ErrorIcon, RefreshIcon, SearchIcon } from "@/components/kit/icons"
import { space } from "@/components/kit/space"
import type { KitBack, KitForm, KitIcon, KitPerson, KitPrimaryAction } from "@/components/kit/types"
import { useTrail } from "@/contexts/WorkspaceContext"
import { cn } from "@/lib/utils"

/* ------------------------------------------------------------------ cadre */

/** Racine de toute page du kit : elle défile, et mesure sa propre largeur. */
export function PageRoot({ children, fixed }: { children: ReactNode; fixed?: boolean }) {
  return (
    <div
      data-kit
      className={cn(
        "@container/kit h-full min-h-0 w-full flex-1 bg-background text-foreground",
        fixed ? "overflow-hidden" : "overflow-y-auto"
      )}
    >
      {children}
    </div>
  )
}

export interface HeadingProps {
  title: string
  /** Icône du serveur ou photo, pour la page d'accueil de cet élément. */
  image?: { src: string | null }
  /** Une phrase, seulement si le titre ne suffit pas. */
  description?: string
  /** `<Status>` ou un interrupteur. */
  status?: ReactNode
  /** `<Action>` et `<MoreMenu>`. */
  actions?: ReactNode
  primary?: KitPrimaryAction
  /** Page parente d'une sous-page. Alimente aussi le fil d'Ariane. */
  back?: KitBack
  /** `false` quand l'adresse donne déjà le fil d'Ariane (`useCrumbs`). */
  trail?: false
}

/** Interne au kit : l'en-tête commun à toutes les pages. */
export function Heading({ title, image, description, status, actions, primary, back, trail }: HeadingProps) {
  useTrail(title, trail === false ? undefined : back)
  return (
    <header className="flex flex-col gap-1">
      {back && (
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={back.onClick}
          // Le bouton a sa propre marge : c'est son contenu qui s'aligne.
          className="mb-1 -ml-3 self-start text-muted-foreground"
        >
          <BackIcon data-icon="inline-start" />
          {back.label}
        </Button>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-3 gap-y-1">
          {image && <PersonAvatar name={title} image={image.src} size="large" />}
          <h1 className="min-w-0 text-2xl leading-9 font-medium text-balance">{title}</h1>
          {status}
        </div>
      {(actions || primary) && (
        <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-2">
          {actions}
          {primary && <PrimaryButton {...primary} />}
        </div>
      )}
      </div>
      {description && <p className="max-w-prose text-pretty text-muted-foreground">{description}</p>}
    </header>
  )
}

/** Interne au kit. */
export function PrimaryButton({ label, icon: Icon, onClick, pending, disabled }: KitPrimaryAction) {
  return (
    <Button type="button" onClick={onClick} disabled={disabled || pending}>
      {pending ? <Spinner data-icon="inline-start" /> : Icon && <Icon data-icon="inline-start" />}
      {label}
    </Button>
  )
}

/* ------------------------------------------------------------------ états */

interface EmptyStateProps {
  icon: KitIcon
  title: string
  description?: string
  action?: ReactNode
}

/** Rien à afficher : dit pourquoi, et propose la suite. */
export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <Empty className="px-4">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle className="text-lg">{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  )
}

/** Le chargement a échoué : la raison, et de quoi réessayer. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={ErrorIcon}
      title={t("kit.errorTitle")}
      description={message}
      action={
        onRetry && (
          <Button variant="outline" type="button" onClick={onRetry}>
            {t("kit.retry")}
          </Button>
        )
      }
    />
  )
}

function SettingsSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t("kit.loading")} className={cn("flex flex-col", space.sections)}>
      {[3, 2].map((rows) => (
        <div key={rows} className={cn("flex flex-col", space.heading)}>
          <Skeleton className="mx-4 h-5 w-32" />
          <div className={cn("flex flex-col divide-y rounded-2xl bg-card shadow-xs", space.inset)}>
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className={cn("flex items-center justify-between gap-6", space.row)}>
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-3 w-52" />
                </div>
                <Skeleton className="h-9 w-32 rounded-4xl" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function ListSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t("kit.loading")} className="flex flex-col">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex h-11 items-center gap-3">
          <Skeleton className="size-5 rounded-full" />
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="ml-auto h-3.5 w-12" />
        </div>
      ))}
    </div>
  )
}

/** Mêmes boîtes que `Tile` : rien ne bouge quand les vraies arrivent. */
function TilesSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t("kit.loading")} className={cn("@container/tiles flex flex-col", space.heading)}>
      <SkeletonLine className="h-7 px-4" width="w-36" />
      <div className="grid grid-cols-2 gap-3 @[640px]/tiles:grid-cols-3 @[640px]/tiles:gap-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2.5">
            <Skeleton className="aspect-[8/5] rounded-2xl" />
            <div className={cn("flex flex-col px-1", space.hint)}>
              <SkeletonLine className="h-6" width="w-2/3" />
              <SkeletonLine className="h-5" width="w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Mêmes boîtes que `CatalogCard`. */
function CardsSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t("kit.loading")} className={cn("flex flex-col", space.sections)}>
      {[3, 6].map((cards) => (
        <div key={cards} className={cn("flex flex-col", space.heading)}>
          <SkeletonLine className="h-7 px-4" width="w-32" />
          <div className="grid grid-cols-1 gap-3 @[560px]/kit:grid-cols-2 @[860px]/kit:grid-cols-3">
            {Array.from({ length: cards }, (_, i) => (
              <div key={i} className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-xs">
                <Skeleton className="size-9 shrink-0" />
                <div className={cn("flex flex-1 flex-col", space.hint)}>
                  <SkeletonLine className="h-6" width="w-1/2" />
                  <SkeletonLine className="h-5" width="w-1/3" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Mêmes hauteurs que `Figures`. */
export function FiguresSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden className="flex flex-wrap gap-x-10 gap-y-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cn("flex w-16 flex-col", space.hint)}>
          <SkeletonLine className="h-4" width="w-12" />
          <SkeletonLine className="h-8" width="w-16" />
        </div>
      ))}
    </div>
  )
}

/** Un texte absent : la hauteur de sa ligne, un trait plus fin dedans. */
function SkeletonLine({ className, width }: { className: string; width: string }) {
  return (
    <div className={cn("flex items-center", className)}>
      <Skeleton className={cn("h-3.5", width)} />
    </div>
  )
}

/* ------------------------------------------------------------------ pages */

interface BasePageProps extends HeadingProps {
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  children?: ReactNode
}

export interface SettingsPageProps extends BasePageProps {
  form?: KitForm
  /** Page en lecture seule : affiche la raison et désactive tous les champs. */
  locked?: { title: string; description?: string; action?: { label: string; onClick: () => void } } | null
  /** `<Notice>` : problème qui concerne toute la page. */
  notice?: ReactNode
  /** Aperçu de ce qu'on règle. À côté des réglages et toujours visible ; au-dessus si la place manque. */
  preview?: ReactNode
  /** Un schéma qui a besoin de toute la largeur (organigramme). */
  width?: "wide"
}

/** Réglages, collection ou édition d'un élément : une colonne de `<Section>`. */
export function SettingsPage({ loading, error, onRetry, form, locked, notice, preview, width, children, ...heading }: SettingsPageProps) {
  return (
    <PageRoot>
      <div
        className={cn("mx-auto flex max-w-[688px] flex-col", preview && "@[1000px]/kit:max-w-[1040px]", width === "wide" && "max-w-[1240px]", space.page, heading.back && space.pageBack, space.header)}
      >
        <div className={cn("flex flex-col gap-6", space.inset)}>
          <Heading {...heading} primary={locked ? undefined : heading.primary} />
        </div>
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading ? (
          <SettingsSkeleton />
        ) : (
          <>
            {notice}
            {locked && (
              <Notice tone="warning" title={locked.title} action={locked.action}>
                {locked.description}
              </Notice>
            )}
            <div className={cn("flex flex-col", space.sections, preview && "@[1000px]/kit:flex-row-reverse @[1000px]/kit:items-start")}>
              {preview && <aside className="flex shrink-0 justify-center @[1000px]/kit:sticky @[1000px]/kit:top-6">{preview}</aside>}
              <fieldset disabled={!!locked} className={cn("flex min-w-0 flex-1 flex-col", space.sections)}>
                {children}
              </fieldset>
            </div>
          </>
        )}
      </div>
      {form && (
        <UnsavedBar isDirty={form.dirty} isSaving={form.saving} onSave={form.onSave} onDiscard={form.onDiscard} />
      )}
    </PageRoot>
  )
}

interface ListPageProps extends BasePageProps {
  /** Ce que la page va montrer, pour que le chargement lui ressemble. */
  shape?: "rows" | "tiles"
  search?: { value: string; onChange: (value: string) => void; placeholder: string }
  /** `<Action>` de filtre, à droite de la recherche. */
  filters?: ReactNode
  /** Page ouverte depuis des réglages : leur brouillon reste signalé. */
  form?: KitForm
}

/** Données réelles (tickets, archives, membres…) : pleine largeur, sans carte. */
export function ListPage({ shape = "rows", loading, error, onRetry, search, filters, form, children, ...heading }: ListPageProps) {
  return (
    <PageRoot>
      <div className={cn("flex flex-col gap-6", space.pageWide, heading.back && space.pageBack)}>
        <Heading {...heading} />
        {(search || filters) && (
          <div className={cn("flex flex-wrap items-center", space.group)}>
            {search && <SearchField {...search} />}
            {filters}
          </div>
        )}
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading ? (
          shape === "tiles" ? <TilesSkeleton /> : <ListSkeleton />
        ) : (
          <div className="flex flex-col gap-6">{children}</div>
        )}
      </div>
      {form && <UnsavedBar isDirty={form.dirty} isSaving={form.saving} onSave={form.onSave} onDiscard={form.onDiscard} />}
    </PageRoot>
  )
}

interface CatalogPageProps extends BasePageProps {
  /** Ce que la page va montrer, pour que le chargement lui ressemble. */
  shape?: "cards" | "tiles"
  /** `<Figures>` : l'essentiel en chiffres, sous le titre ; `<FiguresSkeleton>` en attendant. */
  figures?: ReactNode
}

/** Choix parmi des éléments (modules, serveurs…) : une grille de `<CatalogCard>`. */
export function CatalogPage({ shape = "cards", loading, error, onRetry, figures, children, ...heading }: CatalogPageProps) {
  return (
    <PageRoot>
      <div className={cn("mx-auto flex max-w-[1008px] flex-col", space.page, heading.back && space.pageBack, space.header)}>
        <div className={cn("flex flex-col gap-6", space.inset)}>
          <Heading {...heading} />
          {!error && figures}
        </div>
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading ? (
          shape === "tiles" ? <TilesSkeleton /> : <CardsSkeleton />
        ) : (
          <div className={cn("flex flex-col", space.sections)}>{children}</div>
        )}
      </div>
    </PageRoot>
  )
}

interface LauncherPageProps {
  /** « Bonjour Jules ». */
  title: string
  description: string
  person: KitPerson
  /** Au-delà de quelques éléments ; Entrée ouvre le premier résultat. */
  search?: ListPageProps["search"] & { onSubmit: () => void }
  /** Boutons sous la description, quand la page demande d'agir plutôt que de choisir. */
  primary?: KitPrimaryAction
  /** `<Action>`, à côté du bouton principal. */
  actions?: ReactNode
  /** Petite icône après la description, qui tourne pendant l'actualisation. */
  refresh?: { label: string; onClick: () => void; pending: boolean }
  /** `<LauncherGrid>` puis des `<Section>`. */
  children: ReactNode
}

/** Page d'arrivée : qui l'on est, puis où l'on va. */
export function LauncherPage({ title, description, person, search, primary, actions, refresh, children }: LauncherPageProps) {
  return (
    <PageRoot>
      <div className={cn("mx-auto flex max-w-[784px] flex-col", space.page, space.sections)}>
        <header className={cn("flex flex-col items-center gap-4 text-center", space.inset)}>
          <PersonAvatar {...person} size="hero" />
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl leading-9 font-medium text-balance">{title}</h1>
            <p className="text-base text-pretty text-muted-foreground">
              {description}
              {refresh && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      // Marges négatives : le bouton ne change pas la hauteur de la ligne.
                      className="-my-2 ml-1 align-middle text-foreground"
                      aria-label={refresh.label}
                      aria-busy={refresh.pending}
                      // Pas de `disabled` : l'icône pâlirait à chaque chargement de la page.
                      onClick={refresh.pending ? undefined : refresh.onClick}
                    >
                      <RefreshIcon className={cn(refresh.pending && "animate-spin motion-reduce:animate-none")} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{refresh.label}</TooltipContent>
                </Tooltip>
              )}
            </p>
          </div>
          {(primary || actions) && (
            <div className={cn("flex flex-wrap items-center justify-center", space.group)}>
              {primary && <PrimaryButton {...primary} />}
              {actions}
            </div>
          )}
          {search && (
            <form
              className="mt-2 w-full max-w-[480px]"
              onSubmit={(e) => {
                e.preventDefault()
                search.onSubmit()
              }}
            >
              <InputGroup className="h-12 border-transparent bg-card shadow-xs">
                <InputGroupAddon className="pl-4">
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  value={search.value}
                  onChange={(e) => search.onChange(e.target.value)}
                  placeholder={search.placeholder}
                  aria-label={search.placeholder}
                  className="text-base"
                />
              </InputGroup>
            </form>
          )}
        </header>
        {children}
      </div>
    </PageRoot>
  )
}

function SearchField({ value, onChange, placeholder }: NonNullable<ListPageProps["search"]>) {
  return (
    <InputGroup className="w-full @[560px]/kit:w-72">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </InputGroup>
  )
}
