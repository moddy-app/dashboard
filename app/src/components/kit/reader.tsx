import { useState, type KeyboardEvent, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { Action } from "@/components/kit/elements"
import { BackIcon, CloseIcon, CollapseIcon, InfoIcon, SearchIcon, UncollapseIcon } from "@/components/kit/icons"
import { Modal } from "@/components/kit/modal"
import { PageRoot } from "@/components/kit/page"
import type { KitBack, KitIcon } from "@/components/kit/types"
import { cn } from "@/lib/utils"

interface ReaderSearch {
  value: string
  onChange: (value: string) => void
  placeholder: string
  /** « 2 sur 5 », ou « Aucun résultat ». */
  result?: string
  /** Passe d'un résultat à l'autre. Absent quand il n'y en a pas. */
  onStep?: (delta: 1 | -1) => void
}

interface ReaderPageProps {
  title: string
  description?: ReactNode
  back?: KitBack
  search?: ReaderSearch
  /** Les autres parties du document, chacune sur sa propre page. */
  related?: { label: string; icon: KitIcon; onClick: () => void }[]
  /** `<Action>`. */
  actions?: ReactNode
  /** `<Notice>` qui change la façon de lire la suite. */
  notice?: ReactNode
  /** Des `<Property>`. À droite, ou dans une fenêtre quand la place manque. */
  properties: { title: string; content: ReactNode }
  /** Le document. Il défile seul, et garde sa propre mise en forme. */
  children: ReactNode
}

/**
 * Lecture d'un document hors du cadre du dashboard : une feuille claire posée sur
 * le même fond que la barre latérale. `data-kit` s'arrête à l'en-tête et aux
 * propriétés, pour ne rien changer aux tailles du document.
 */
export function ReaderPage({ title, description, back, search, related, actions, notice, properties, children }: ReaderPageProps) {
  const [showProperties, setShowProperties] = useState(false)
  return (
    <div className="@container/kit flex h-[var(--app-height,100dvh)] w-full flex-col bg-sidebar text-foreground">
      <header className="shrink-0">
        <div data-kit className="flex flex-wrap items-center gap-x-1 gap-y-2 px-3 pt-3 pb-3 @[960px]/kit:px-5 @[960px]/kit:pt-4">
        {back && (
          <Button type="button" variant="ghost" size="icon" onClick={back.onClick} aria-label={back.label} title={back.label}>
            <BackIcon />
          </Button>
        )}
        <div className={cn("flex min-w-0 flex-1 flex-col", !back && "pl-3")}>
          <h1 className="truncate text-xl leading-7 font-medium">{title}</h1>
          {description && <p className="truncate text-muted-foreground">{description}</p>}
        </div>
        {/* Faute de place, la recherche et les autres parties passent sous le titre. */}
        <div className="order-last flex w-full items-center gap-2 empty:hidden @[960px]/kit:order-none @[960px]/kit:w-auto @[960px]/kit:gap-1">
          {search && (
            <div className="min-w-0 flex-1 @[960px]/kit:mr-2 @[960px]/kit:w-80 @[960px]/kit:flex-none">
              <ReaderSearchField {...search} />
            </div>
          )}
          {related?.map(({ label, icon: Icon, onClick }) => (
            <Button key={label} type="button" variant="outline" onClick={onClick} aria-label={label} title={label} className="@[960px]/kit:mr-1">
              <Icon />
              <span className="hidden @[720px]/kit:inline">{label}</span>
            </Button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          <span className="@[960px]/kit:hidden">
            <Action icon={InfoIcon} iconOnly label={properties.title} onClick={() => setShowProperties(true)} />
          </span>
        </div>
        {notice && <div className="order-last w-full">{notice}</div>}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 @[960px]/kit:pb-3 @[960px]/kit:pl-3">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-t-3xl bg-background @[960px]/kit:rounded-3xl">
          {children}
        </main>
        <aside aria-label={properties.title} className="hidden shrink-0 overflow-y-auto @[960px]/kit:block">
          <dl data-kit className="flex w-72 flex-col gap-6 px-7 pt-4 pb-10">{properties.content}</dl>
        </aside>
      </div>

      {showProperties && (
        <Modal title={properties.title} onClose={() => setShowProperties(false)}>
          <Card className="shrink-0 gap-0 rounded-2xl border px-4 py-4 shadow-none ring-0">
            <dl className="flex flex-col gap-5">{properties.content}</dl>
          </Card>
        </Modal>
      )}
    </div>
  )
}

function ReaderSearchField({ value, onChange, placeholder, result, onStep }: ReaderSearch) {
  const { t } = useTranslation()
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") onStep?.(e.shiftKey ? -1 : 1)
    if (e.key === "Escape") onChange("")
  }
  return (
    <InputGroup className="border-transparent bg-background shadow-xs">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {value && (
        <InputGroupAddon align="inline-end" className="gap-0.5">
          {result && (
            <span role="status" className="mr-1 text-xs font-normal whitespace-nowrap text-muted-foreground tabular-nums">
              {result}
            </span>
          )}
          {onStep && (
            <>
              <InputGroupButton size="icon-xs" onClick={() => onStep(-1)} aria-label={t("kit.previousMatch")}>
                <UncollapseIcon />
              </InputGroupButton>
              <InputGroupButton size="icon-xs" onClick={() => onStep(1)} aria-label={t("kit.nextMatch")}>
                <CollapseIcon />
              </InputGroupButton>
            </>
          )}
          <InputGroupButton size="icon-xs" onClick={() => onChange("")} aria-label={t("kit.clearSearch")}>
            <CloseIcon />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

/** Toute la fenêtre, sans barre latérale ni onglets, pour une page du kit affichée hors du cadre. */
export function FullScreen({ children }: { children: ReactNode }) {
  return <div className="h-[var(--app-height,100dvh)]">{children}</div>
}

/** Rien d'autre à montrer qu'un chargement ou un `<EmptyState>`, au centre. */
export function CenteredPage({ loading, children }: { loading?: boolean; children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <PageRoot>
      <div className="flex min-h-full items-center justify-center py-10">
        {loading ? (
          <span role="status" aria-label={t("kit.loading")}>
            <Spinner className="size-6 text-primary" />
          </span>
        ) : (
          children
        )}
      </div>
    </PageRoot>
  )
}

/** Page hors du cadre qui n'a encore rien à lire : chargement, ou `<EmptyState>`. */
export function StandalonePage(props: { loading?: boolean; children?: ReactNode }) {
  return (
    <FullScreen>
      <CenteredPage {...props} />
    </FullScreen>
  )
}
