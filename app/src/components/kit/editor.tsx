import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { UnsavedBar } from "@/components/unsaved-bar"
import { BackIcon } from "@/components/kit/icons"
import { ErrorState, Heading, PageRoot, type HeadingProps } from "@/components/kit/page"
import type { KitForm, KitIcon } from "@/components/kit/types"
import { useMediaQuery } from "@/hooks/use-media-query"
import { cn } from "@/lib/utils"

interface EditorPageProps extends HeadingProps {
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  form?: KitForm
  /** `<Segmented>` et `<Action iconOnly>`, au-dessus de ce qu'on modifie. */
  toolbar?: ReactNode
  /** Le document, modifié sur place. */
  children?: ReactNode
  /** L'`<EditorPanel>` de l'élément choisi. À droite ; sur petit écran, une fenêtre du bas. */
  panel?: ReactNode
  /** Sur petit écran, le panneau ne s'ouvre que si l'élément a quelque chose à régler. */
  panelOpen?: boolean
  onPanelClose?: () => void
}

/**
 * Modifier un document tel qu'il sera vu : le document à gauche, les réglages de
 * l'élément choisi à droite. Pour un simple aperçu de réglages, `preview` de
 * `SettingsPage` suffit.
 */
export function EditorPage({ loading, error, onRetry, form, toolbar, children, panel, panelOpen, onPanelClose, ...heading }: EditorPageProps) {
  const { t } = useTranslation()
  const wide = useMediaQuery("(min-width: 1100px)")
  return (
    <PageRoot fixed>
      <div className="flex h-full min-h-0 flex-col gap-4 px-3 pt-5 pb-3 @[640px]/kit:px-6 @[640px]/kit:pb-6">
        <div className="px-1">
          <Heading {...heading} />
        </div>
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading ? (
          <div role="status" aria-label={t("kit.loading")} className="flex flex-1 items-center justify-center">
            <Spinner />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              {toolbar && <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">{toolbar}</div>}
              <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl ring-1 ring-border/60">{children}</div>
            </div>
            {panel && wide && <aside className="-mr-2 w-[372px] shrink-0 overflow-y-auto pr-2 pb-24">{panel}</aside>}
          </div>
        )}
      </div>
      {panel && !wide && (
        <Drawer open={!!panelOpen} onOpenChange={(open) => !open && onPanelClose?.()}>
          <DrawerContent aria-describedby={undefined} data-kit className="px-2 pb-2 before:bg-background">
            <DrawerTitle className="sr-only">{t("kit.panel")}</DrawerTitle>
            <div className="max-h-[62vh] overflow-y-auto px-2 pt-3 pb-4">{panel}</div>
          </DrawerContent>
        </Drawer>
      )}
      {form && <UnsavedBar isDirty={form.dirty} isSaving={form.saving} onSave={form.onSave} onDiscard={form.onDiscard} />}
    </PageRoot>
  )
}

interface EditorPanelProps {
  title: string
  description?: string
  /** L'élément qui contient celui-ci. */
  back?: { label: string; onClick: () => void }
  /** `<Action iconOnly>` et `<MoreMenu>`. */
  actions?: ReactNode
  /** Des `<Section>`. */
  children?: ReactNode
}

/** Réglages de l'élément choisi. */
export function EditorPanel({ title, description, back, actions, children }: EditorPanelProps) {
  return (
    <section aria-label={title} className="flex flex-col gap-6">
      <header className="flex flex-col gap-0.5 px-4">
        {back && (
          <Button type="button" variant="ghost" size="sm" onClick={back.onClick} className="mb-1 -ml-3 max-w-full self-start text-muted-foreground">
            <BackIcon data-icon="inline-start" />
            <span className="truncate">{back.label}</span>
          </Button>
        )}
        <div className="flex min-h-9 items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-lg leading-7 font-medium">{title}</h2>
          {actions && <div className="-mr-2 flex shrink-0 items-center">{actions}</div>}
        </div>
        {description && <p className="text-pretty text-muted-foreground">{description}</p>}
      </header>
      {children}
    </section>
  )
}

interface SegmentedProps<T extends string> {
  label: string
  value: T
  onChange: (value: T) => void
  /** Avec une icône, `label` devient le nom accessible. */
  options: { value: T; label: string; icon?: KitIcon }[]
}

/** Façon de voir la page : deux ou trois choix, dans la barre d'un éditeur. Un réglage passe par `ChoiceRow`. */
export function Segmented<T extends string>({ label, value, onChange, options }: SegmentedProps<T>) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(next) => next && onChange(next as T)}
      aria-label={label}
      className="rounded-4xl bg-card"
    >
      {options.map(({ value: v, label: name, icon: Icon }) => (
        <ToggleGroupItem
          key={v}
          value={v}
          aria-label={Icon ? name : undefined}
          title={Icon ? name : undefined}
          className={cn("font-normal first:rounded-l-4xl last:rounded-r-4xl", !Icon && "px-3")}
        >
          {Icon ? <Icon /> : name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Mots discrets d'une barre d'éditeur ou d'un pied de panneau : « Tout est enregistré ». */
export function EditorNote({ children }: { children: ReactNode }) {
  return <p className="px-4 text-xs text-pretty text-muted-foreground">{children}</p>
}

/** Un document plus étroit, comme sur un téléphone. */
export function EditorFrame({ narrow, children }: { narrow: boolean; children: ReactNode }) {
  return <div className={cn("h-full", narrow && "mx-auto max-w-[390px]")}>{children}</div>
}

/** Un groupe d'outils ; la barre met le premier à gauche, le dernier à droite. */
export function EditorTools({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5">{children}</div>
}
