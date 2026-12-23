import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { AddIcon, CloseIcon } from "@/components/kit/icons"
import { ConfirmDialog } from "@/components/kit/section"
import { Button } from "@/components/ui/button"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useWorkspace } from "@/contexts/WorkspaceContext"
import { pageIcon, useCrumbs } from "@/hooks/useCrumbs"
import { scopeOf, type WorkspaceTab } from "@/lib/workspace-tabs"
import { cn } from "@/lib/utils"

function NewTabButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation()
  const { canOpen } = useWorkspace()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClick}
          disabled={!canOpen}
          aria-label={t("workspace.new")}
          className="mb-0.5 shrink-0 text-muted-foreground"
        >
          <AddIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t("workspace.new")}</TooltipContent>
    </Tooltip>
  )
}

// L'onglet actif s'évase dans la feuille : deux quarts de cercle à son pied.
const FLARE =
  "before:absolute before:bottom-0 before:-left-2.5 before:size-2.5 before:bg-[radial-gradient(circle_at_0_0,transparent_9.5px,var(--background)_10px)] after:absolute after:-right-2.5 after:bottom-0 after:size-2.5 after:bg-[radial-gradient(circle_at_100%_0,transparent_9.5px,var(--background)_10px)]"

const scopeOfTabs = (tabs: WorkspaceTab[]) => scopeOf(tabs[0]?.location.pathname ?? "/")

interface Shown {
  tab: WorkspaceTab
  closing: boolean
  /** Ouvert sous nos yeux : lui seul s'anime en arrivant. */
  fresh: boolean
}

/** Onglets à afficher : un onglet fermé reste le temps de son animation, à sa place. */
function useShownTabs(tabs: WorkspaceTab[]) {
  const [seen, setSeen] = useState(tabs)
  const [shown, setShown] = useState<Shown[]>(() => tabs.map((tab) => ({ tab, closing: false, fresh: false })))
  let current = shown
  if (seen !== tabs) {
    // Changer de serveur remplace toute la barre : rien ne s'ouvre ni ne se ferme.
    const same = scopeOfTabs(seen) === scopeOfTabs(tabs)
    current = tabs.map((tab) => {
      const before = shown.find((s) => s.tab.id === tab.id && !s.closing)
      return { tab, closing: false, fresh: before ? before.fresh : same }
    })
    if (same) {
      shown.forEach((s, i) => {
        if (!tabs.some((t) => t.id === s.tab.id)) current.splice(i, 0, { ...s, closing: true })
      })
    }
    setSeen(tabs)
    setShown(current)
  }
  const forget = (id: string) => setShown((all) => all.filter((s) => !(s.closing && s.tab.id === id)))
  return { shown: current, forget }
}

/** Un onglet déplacé glisse vers sa nouvelle place au lieu d'y sauter. */
function useSlide(order: string) {
  const ref = useRef<HTMLElement>(null)
  const before = useRef<{ order: string; left: Map<string, number> }>({ order, left: new Map() })
  useLayoutEffect(() => {
    const nodes = [...(ref.current?.querySelectorAll<HTMLElement>("[data-tab]") ?? [])]
    const left = new Map(nodes.map((n) => [n.dataset.tab!, n.offsetLeft]))
    const sorted = (s: string) => s.split(",").sort().join()
    const moved = order !== before.current.order && sorted(order) === sorted(before.current.order)
    if (moved && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const node of nodes) {
        const from = before.current.left.get(node.dataset.tab!)
        const delta = from === undefined ? 0 : from - node.offsetLeft
        if (delta) node.animate([{ transform: `translateX(${delta}px)` }, { transform: "none" }], { duration: 200, easing: "ease-out" })
      }
    }
    before.current = { order, left }
  }, [order])
  return ref
}

/**
 * Haut du cadre : bouton de la barre latérale, pages ouvertes, « + ».
 * Toujours là, même avec une seule page : rien ne saute quand on en ouvre une autre.
 */
export function TabStrip({ onNew }: { onNew: () => void }) {
  const { t } = useTranslation()
  const { tabs, activeId, dirty, activate, close, move } = useWorkspace()
  const crumbs = useCrumbs()
  const [closing, setClosing] = useState<{ id: string; name: string } | null>(null)
  const { shown, forget } = useShownTabs(tabs)
  const navRef = useSlide(tabs.map((tab) => tab.id).join())
  const dragged = useRef<string | null>(null)
  const activeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [activeId, tabs.length])

  const requestClose = (id: string, name: string) => (dirty.has(id) ? setClosing({ id, name }) : close(id))

  return (
    <>
      <div data-frame className="flex h-11 shrink-0 items-end pl-2 md:pl-0">
        <SidebarTrigger className="mr-1 mb-0.5 shrink-0 text-muted-foreground" />
        <nav
          ref={navRef}
          aria-label={t("workspace.list")}
          className="flex h-full min-w-0 flex-1 items-end gap-1 overflow-x-auto pr-2 pl-2.5 [scrollbar-width:none]"
        >
          {shown.map(({ tab, closing: leaving, fresh }, i) => {
            const active = tab.id === activeId
            // Les onglets sont déjà ceux d'un serveur : répéter son nom n'aiderait pas.
            const name = /^\/servers\/\d+$/.test(tab.location.pathname)
              ? t("sidebar.guild.overview")
              : crumbs(tab.location).at(-1)!.label
            const Icon = pageIcon(tab.location.pathname)
            const unsaved = dirty.has(tab.id)
            return (
              <div
                key={tab.id}
                ref={active ? activeRef : undefined}
                data-tab={tab.id}
                data-state={leaving ? "closed" : fresh ? "open" : undefined}
                onAnimationEnd={(e) => leaving && e.target === e.currentTarget && forget(tab.id)}
                aria-hidden={leaving || undefined}
                inert={leaving}
                draggable
                onDragStart={(e) => {
                  dragged.current = tab.id
                  e.dataTransfer.effectAllowed = "move"
                }}
                onDragOver={(e) => {
                  if (!dragged.current) return
                  e.preventDefault()
                  if (dragged.current !== tab.id) move(dragged.current, tab.id)
                }}
                onDragEnd={() => {
                  dragged.current = null
                }}
                onAuxClick={(e) => e.button === 1 && requestClose(tab.id, name)}
                className={cn(
                  "group relative flex h-9 w-48 min-w-32 shrink items-center rounded-t-xl font-medium transition-colors duration-200",
                  active ? cn("bg-background text-foreground", FLARE) : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
                  // Un trait fin entre deux onglets au repos, jamais contre l'onglet actif.
                  !active &&
                    i > 0 &&
                    shown[i - 1].tab.id !== activeId &&
                    "before:absolute before:-left-0.5 before:h-4 before:w-px before:bg-sidebar-border",
                )}
              >
                <button
                  type="button"
                  onClick={() => activate(tab.id)}
                  aria-current={active ? "page" : undefined}
                  title={name}
                  className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-t-xl pr-8 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">{name}</span>
                  {unsaved && <span className="sr-only">{t("workspace.unsaved")}</span>}
                </button>
                {/* Le point « non enregistré » cède sa place à la croix au survol. */}
                {unsaved && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute right-3.5 size-1.5 rounded-full bg-warning group-focus-within:opacity-0 group-hover:opacity-0"
                  />
                )}
                {tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => requestClose(tab.id, name)}
                    aria-label={t("workspace.close", { name })}
                    className={cn(
                      "absolute right-2 flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
                      (!active || unsaved) && "opacity-0 group-hover:opacity-100",
                    )}
                  >
                    <CloseIcon className="size-3" />
                  </button>
                )}
              </div>
            )
          })}
          <NewTabButton onClick={onNew} />
        </nav>
      </div>
      <ConfirmDialog
        open={closing !== null}
        onOpenChange={(open) => !open && setClosing(null)}
        title={t("workspace.confirmTitle")}
        description={t("workspace.confirmDescription", { name: closing?.name ?? "" })}
        action={t("workspace.confirmAction")}
        onConfirm={() => {
          if (closing) close(closing.id)
        }}
      />
    </>
  )
}
