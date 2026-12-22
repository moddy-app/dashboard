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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { UnsavedBar } from "@/components/unsaved-bar"
import { Notice } from "@/components/kit/elements"
import { BackIcon, ErrorIcon, SearchIcon } from "@/components/kit/icons"
import { space } from "@/components/kit/space"
import type { KitForm, KitIcon, KitPrimaryAction, KitTabs } from "@/components/kit/types"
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

interface HeadingProps {
  title: string
  /** Une phrase, seulement si le titre ne suffit pas. */
  description?: string
  /** `<Status>` ou un interrupteur. */
  status?: ReactNode
  /** `<Action>` et `<MoreMenu>`. */
  actions?: ReactNode
  primary?: KitPrimaryAction
  /** Page parente d'une page d'édition. */
  back?: { label: string; onClick: () => void }
}

function Heading({ title, description, status, actions, primary, back }: HeadingProps) {
  const PrimaryIcon = primary?.icon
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
        <div className="flex min-w-0 flex-wrap items-center gap-x-3">
          <h1 className="min-w-0 text-xl leading-9 font-medium text-balance">{title}</h1>
          {status}
        </div>
      {(actions || primary) && (
        <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-2">
          {actions}
          {primary && (
            <Button type="button" onClick={primary.onClick} disabled={primary.disabled || primary.pending}>
              {primary.pending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                PrimaryIcon && <PrimaryIcon data-icon="inline-start" />
              )}
              {primary.label}
            </Button>
          )}
        </div>
      )}
      </div>
      {description && <p className="max-w-prose text-pretty text-muted-foreground">{description}</p>}
    </header>
  )
}

function PageTabs({ value, onChange, items }: KitTabs) {
  return (
    <Tabs value={value} onValueChange={onChange}>
      <TabsList>
        {items.map((item) => (
          <TabsTrigger key={item.value} value={item.value}>
            {item.label}
            {item.count !== undefined && <span className="text-muted-foreground">{item.count}</span>}
            {item.alert && <span role="img" aria-label={item.alert} className="size-1.5 rounded-full bg-destructive" />}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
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
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  )
}

function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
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

/* ------------------------------------------------------------------ pages */

interface BasePageProps extends HeadingProps {
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  tabs?: KitTabs
  children?: ReactNode
}

export interface SettingsPageProps extends BasePageProps {
  form?: KitForm
  /** Page en lecture seule : affiche la raison et désactive tous les champs. */
  locked?: { title: string; description?: string } | null
  /** `<Notice>` : problème qui concerne toute la page. */
  notice?: ReactNode
}

/** Réglages, collection ou édition d'un élément : une colonne de `<Section>`. */
export function SettingsPage({ loading, error, onRetry, tabs, form, locked, notice, children, ...heading }: SettingsPageProps) {
  return (
    <PageRoot>
      <div className={cn("mx-auto flex max-w-[688px] flex-col", space.page, space.header)}>
        <div className={cn("flex flex-col gap-6", space.inset)}>
          <Heading {...heading} />
          {tabs && <PageTabs {...tabs} />}
        </div>
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading ? (
          <SettingsSkeleton />
        ) : (
          <>
            {notice}
            {locked && <Notice title={locked.title}>{locked.description}</Notice>}
            <fieldset disabled={!!locked} className={cn("flex min-w-0 flex-col", space.sections)}>
              {children}
            </fieldset>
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
  search?: { value: string; onChange: (value: string) => void; placeholder: string }
  /** `<Action>` de filtre, à droite de la recherche. */
  filters?: ReactNode
}

/** Données réelles (tickets, archives, membres…) : pleine largeur, sans carte. */
export function ListPage({ loading, error, onRetry, tabs, search, filters, children, ...heading }: ListPageProps) {
  return (
    <PageRoot>
      <div className={cn("flex flex-col gap-6", space.pageWide)}>
        <Heading {...heading} />
        {tabs && <PageTabs {...tabs} />}
        {(search || filters) && (
          <div className={cn("flex flex-wrap items-center", space.group)}>
            {search && <SearchField {...search} />}
            {filters}
          </div>
        )}
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading ? (
          <ListSkeleton />
        ) : (
          <div className="flex flex-col gap-6">{children}</div>
        )}
      </div>
    </PageRoot>
  )
}

/** Choix parmi des éléments (modules, serveurs…) : une grille de `<CatalogCard>`. */
export function CatalogPage({ loading, error, onRetry, tabs, children, ...heading }: BasePageProps) {
  return (
    <PageRoot>
      <div className={cn("mx-auto flex max-w-[1008px] flex-col", space.page, space.header)}>
        <div className={cn("flex flex-col gap-6", space.inset)}>
          <Heading {...heading} />
          {tabs && <PageTabs {...tabs} />}
        </div>
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading ? (
          <SettingsSkeleton />
        ) : (
          <div className={cn("flex flex-col", space.sections)}>{children}</div>
        )}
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
