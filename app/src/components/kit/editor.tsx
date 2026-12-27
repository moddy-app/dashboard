import { useState, type DragEvent, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { BackIcon, ResetIcon, SaveIcon } from "@/components/kit/icons"
import { ErrorState, PageRoot, PrimaryButton, type HeadingProps } from "@/components/kit/page"
import type { KitForm, KitIcon } from "@/components/kit/types"
import { useTrail } from "@/contexts/WorkspaceContext"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useUnsavedGuard } from "@/hooks/use-unsaved-guard"
import { cn } from "@/lib/utils"

interface EditorPageProps extends Omit<HeadingProps, "description" | "image" | "status"> {
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  /** Enregistrer vit dans l'en-tête, à la place de `primary` : rien ne flotte sur le document. */
  form?: KitForm
  /** `<Segmented>` : ce qu'on fait du document (modifier, essayer), au milieu. */
  mode?: ReactNode
  /** `<EditorTools>` : annuler, façon de voir. */
  tools?: ReactNode
  /** Le document, modifié sur place, dans un `<EditorStage>`. */
  children?: ReactNode
  /** L'`<EditorPanel>` de l'élément choisi. À droite ; sur petit écran, une fenêtre du bas. */
  panel?: ReactNode
  /** De quel élément parle le panneau, et à quelle profondeur : il glisse dans ce sens. */
  panelAt?: { id: string; depth: number }
  /** Sur petit écran, le panneau ne s'ouvre que si l'élément a quelque chose à régler. */
  panelOpen?: boolean
  onPanelClose?: () => void
}

/**
 * Modifier un document tel qu'il sera vu : le document à gauche, les réglages de
 * l'élément choisi à droite. Tout l'en-tête tient sur une ligne : la place est au
 * document. Pour un simple aperçu de réglages, `preview` de `SettingsPage` suffit.
 */
export function EditorPage({ title, back, trail, actions, primary, loading, error, onRetry, form, mode, tools, children, panel, panelAt, panelOpen, onPanelClose }: EditorPageProps) {
  const { t } = useTranslation()
  const wide = useMediaQuery("(min-width: 1100px)")
  useTrail(title, trail === false ? undefined : back)
  const side = panel && <PanelSlide {...(panelAt ?? { id: "", depth: 0 })}>{panel}</PanelSlide>
  return (
    <PageRoot fixed>
      <div className="flex h-full min-h-0 flex-col gap-3 px-3 pt-1 pb-3 @[640px]/kit:px-5 @[640px]/kit:pb-5">
        <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 @[860px]/kit:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]">
          <div className="flex min-w-0 items-center gap-1">
            {back && (
              <Button type="button" variant="ghost" size="icon" aria-label={back.label} title={back.label} onClick={back.onClick} className="-ml-1 shrink-0">
                <BackIcon />
              </Button>
            )}
            <h1 className="min-w-0 truncate text-lg leading-9 font-medium">{title}</h1>
          </div>
          <div className="flex items-center gap-1.5 @[860px]/kit:order-1">
            {actions}
            {form && <EditorSave {...form} alone={!primary} />}
            {primary && !form?.dirty && <PrimaryButton {...primary} />}
          </div>
          <div className="flex items-center gap-1.5">{mode}</div>
          <div className="flex items-center justify-end">{tools}</div>
        </header>
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading ? (
          <div role="status" aria-label={t("kit.loading")} className="flex flex-1 items-center justify-center">
            <Spinner />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 gap-4">
            <div className="min-w-0 flex-1">{children}</div>
            {side && wide && (
              <aside className="-mr-2 -ml-1 w-[376px] shrink-0 animate-in overflow-x-hidden overflow-y-auto mask-b-from-[calc(100%-3rem)] pt-2 pr-2 pb-24 pl-1 duration-300 ease-out fade-in-0 slide-in-from-right-6">
                {side}
              </aside>
            )}
          </div>
        )}
      </div>
      {side && !wide && (
        <Drawer open={!!panelOpen} onOpenChange={(open) => !open && onPanelClose?.()}>
          <DrawerContent aria-describedby={undefined} data-kit className="px-2 pb-2 before:bg-background">
            <DrawerTitle className="sr-only">{t("kit.panel")}</DrawerTitle>
            <div className="max-h-[62vh] overflow-x-hidden overflow-y-auto px-2 pt-3 pb-4">{side}</div>
          </DrawerContent>
        </Drawer>
      )}
    </PageRoot>
  )
}

/** Seul, le bouton reste là, éteint, quand tout est enregistré : l'en-tête ne bouge pas. */
function EditorSave({ dirty, saving = false, onSave, onDiscard, alone }: KitForm & { alone: boolean }) {
  const { t } = useTranslation()
  const { ref } = useUnsavedGuard<HTMLButtonElement>(dirty, saving)
  return (
    <>
      {dirty && (
        <Button
          type="button"
          variant="ghost"
          onClick={onDiscard}
          disabled={saving}
          aria-label={t("unsavedBar.discardAll")}
          title={t("unsavedBar.discardAll")}
          className="animate-in duration-200 fade-in-0 zoom-in-95 @max-[859px]/kit:size-9 @max-[859px]/kit:px-0"
        >
          <ResetIcon data-icon="inline-start" className="@[860px]/kit:hidden" />
          <span className="@max-[859px]/kit:hidden">{t("unsavedBar.discardAll")}</span>
        </Button>
      )}
      {(dirty || alone) && (
        <Button
          ref={ref}
          type="button"
          onClick={() => void onSave()}
          disabled={!dirty || saving}
          className="[&.bar-highlight]:ring-3 [&.bar-highlight]:ring-ring/50"
        >
          {saving ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
          {t("unsavedBar.save")}
        </Button>
      )}
    </>
  )
}

/** On entre dans un élément vers la droite, on en ressort vers la gauche. */
function PanelSlide({ id, depth, children }: { id: string; depth: number; children: ReactNode }) {
  const [shown, setShown] = useState({ id, depth, by: 0 })
  if (shown.id !== id) setShown({ id, depth, by: depth - shown.depth })
  return (
    <div
      key={id}
      className={cn(
        "animate-in duration-250 ease-out fade-in-0",
        shown.by > 0 ? "slide-in-from-right-8" : shown.by < 0 ? "slide-in-from-left-8" : "slide-in-from-bottom-1"
      )}
    >
      {children}
    </div>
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
    <section
      aria-label={title}
      // Une ligne qui s'ajoute (« Donner un rôle » allumé) se voit arriver.
      className="flex flex-col gap-6 [&_[data-slot=card]>*]:animate-in [&_[data-slot=card]>*]:duration-250 [&_[data-slot=card]>*]:fade-in-0 [&_[data-slot=card]>*]:slide-in-from-top-1"
    >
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
  const at = options.findIndex((o) => o.value === value)
  return (
    <ToggleGroup
      type="single"
      size="sm"
      value={value}
      onValueChange={(next) => next && onChange(next as T)}
      aria-label={label}
      className="relative isolate grid auto-cols-fr grid-flow-col rounded-4xl bg-muted p-0.5"
    >
      <span aria-hidden className="absolute inset-0.5 -z-10">
        <span
          className="block h-full rounded-4xl bg-background shadow-sm transition-[translate] duration-300 ease-[cubic-bezier(0.3,1.2,0.4,1)] dark:bg-input"
          style={{ width: `${100 / options.length}%`, translate: `${at * 100}% 0` }}
        />
      </span>
      {options.map(({ value: v, label: name, icon: Icon }) => (
        <ToggleGroupItem
          key={v}
          value={v}
          aria-label={Icon ? name : undefined}
          title={Icon ? name : undefined}
          className={cn(
            "h-8 rounded-4xl bg-transparent! font-medium text-muted-foreground transition-colors first:rounded-l-4xl last:rounded-r-4xl hover:text-foreground data-[state=on]:text-foreground",
            Icon ? "px-2.5!" : "px-4!"
          )}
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

interface EditorStageProps {
  /** À la largeur d'un téléphone. */
  narrow: boolean
  /** Posé en bas, par-dessus le document : un `<EditorDock>`. */
  dock?: ReactNode
  children: ReactNode
}

/** La fenêtre où l'on voit le document. Elle change de largeur sans à-coup. */
export function EditorStage({ narrow, dock, children }: EditorStageProps) {
  return (
    <div className="@container/stage relative flex h-full justify-center">
      <div
        className={cn(
          "h-full overflow-hidden ring-1 ring-border/60 transition-[width,border-radius] duration-400 ease-[cubic-bezier(0.2,0,0,1)]",
          narrow ? "w-[min(100%,390px)] rounded-[2.25rem]" : "w-full rounded-3xl"
        )}
      >
        {children}
      </div>
      {dock && (
        <div className="pointer-events-none absolute inset-x-2 bottom-3 z-30 flex justify-center @[640px]/stage:bottom-4">
          {dock}
        </div>
      )}
    </div>
  )
}

/** Ce qu'on peut ajouter au document, toujours sous la main. */
export function EditorDock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className="pointer-events-auto flex max-w-full animate-in gap-0.5 overflow-x-auto rounded-3xl border bg-popover/95 p-1.5 text-popover-foreground shadow-xl backdrop-blur-md [scrollbar-width:none] duration-400 ease-out fade-in-0 slide-in-from-bottom-6"
    >
      {children}
    </div>
  )
}

interface DockItemProps {
  icon: KitIcon
  /** Un mot. */
  label: string
  /** Nom complet et précision, au survol. */
  title: string
  hint?: string
  disabled?: boolean
  onClick: () => void
  onDragStart?: (event: DragEvent) => void
  onDragEnd?: () => void
}

/** Un clic l'ajoute, un glisser le pose où l'on veut. */
export function DockItem({ icon: Icon, label, title, hint, disabled, onClick, onDragStart, onDragEnd }: DockItemProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={title}
          disabled={disabled}
          draggable={!disabled && !!onDragStart}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onClick={onClick}
          className="group/dock flex h-13 min-w-15 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-2 text-[13px] leading-4 transition-[background-color,scale] duration-150 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring active:scale-94 disabled:pointer-events-none disabled:opacity-40"
        >
          <Icon aria-hidden className="size-5 transition-transform duration-200 ease-[cubic-bezier(0.34,1.6,0.64,1)] group-hover/dock:-translate-y-0.5 group-hover/dock:scale-110" />
          {label}
        </button>
      </TooltipTrigger>
      <TooltipContent sideOffset={10}>
        {title}
        {hint && <span className="block opacity-70">{hint}</span>}
      </TooltipContent>
    </Tooltip>
  )
}

/** Un groupe d'outils ; la barre met le premier à gauche, le dernier à droite. */
export function EditorTools({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-1">{children}</div>
}
