import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { AddIcon, CloseIcon } from "@/components/kit/icons"
import { ConfirmDialog } from "@/components/kit/section"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useWorkspace } from "@/contexts/WorkspaceContext"
import { pageIcon, useCrumbs } from "@/hooks/useCrumbs"
import { cn } from "@/lib/utils"

/** « + » : dans l'en-tête tant qu'il n'y a qu'une page, puis au bout des onglets. */
export function NewTabButton({ className, inStrip }: { className?: string; inStrip?: boolean }) {
  const { t } = useTranslation()
  const { tabs, canOpen, openNew } = useWorkspace()
  if (!inStrip && tabs.length > 1) return null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={openNew}
          disabled={!canOpen}
          aria-label={t("workspace.new")}
          className={cn("shrink-0 text-muted-foreground", className)}
        >
          <AddIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t("workspace.new")}</TooltipContent>
    </Tooltip>
  )
}

/** Pages ouvertes, comme les onglets d'un navigateur. Invisible tant qu'il n'y en a qu'une. */
export function TabStrip() {
  const { t } = useTranslation()
  const { tabs, activeId, dirty, activate, close, move } = useWorkspace()
  const crumbs = useCrumbs()
  const [closing, setClosing] = useState<{ id: string; name: string } | null>(null)
  const dragged = useRef<string | null>(null)
  const activeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [activeId, tabs.length])

  const requestClose = (id: string, name: string) => (dirty.has(id) ? setClosing({ id, name }) : close(id))

  return (
    <>
      {tabs.length > 1 && (
        <nav
          aria-label={t("workspace.list")}
          data-frame
          className="flex h-10 shrink-0 items-end gap-1 overflow-x-auto bg-sidebar px-2 [scrollbar-width:none]"
        >
          {tabs.map((tab) => {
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
                  "group relative flex h-9 w-44 min-w-28 shrink items-center rounded-t-xl transition-colors",
                  active ? "bg-background text-foreground" : "text-muted-foreground hover:bg-sidebar-accent"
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
                <button
                  type="button"
                  onClick={() => requestClose(tab.id, name)}
                  aria-label={t("workspace.close", { name })}
                  className={cn(
                    "absolute right-2 flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
                    (!active || unsaved) && "opacity-0 group-hover:opacity-100"
                  )}
                >
                  <CloseIcon className="size-3" />
                </button>
              </div>
            )
          })}
          <NewTabButton inStrip className="self-center" />
        </nav>
      )}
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
