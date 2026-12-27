import { useId, type ReactNode } from "react"

import { QuietActions } from "@/components/kit/quiet"
import { space } from "@/components/kit/space"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu"
import type { KitIcon } from "@/components/kit/types"
import { cn } from "@/lib/utils"

// Des documents que l'on reconnaît à leur allure plus qu'à leur nom.

interface TilesProps {
  title?: string
  description?: string
  /** `<Action>` liée au groupe, par exemple « Tout voir ». */
  action?: ReactNode
  /** Des `<Tile>`. */
  children: ReactNode
}

/** Une grille de vignettes, avec le même titre qu'une `<Section>`. */
export function Tiles({ title, description, action, children }: TilesProps) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={cn("@container/tiles flex flex-col", space.heading)}>
      {(title || action) && (
        <div className={cn("flex items-end justify-between gap-4", space.inset)}>
          <div className={cn("flex min-w-0 flex-col", space.hint)}>
            <h2 id={id} className="text-lg leading-7 font-medium">
              {title}
            </h2>
            {description && <p className="text-pretty text-muted-foreground">{description}</p>}
          </div>
          {action && (
            <div className="-mr-2.5 shrink-0">
              <QuietActions value={true}>{action}</QuietActions>
            </div>
          )}
        </div>
      )}
      <div className="kit-tiles grid grid-cols-2 gap-3 @[640px]/tiles:grid-cols-3 @[640px]/tiles:gap-4">{children}</div>
    </section>
  )
}

interface TileProps {
  title: string
  description?: string
  /** Mot à droite du titre : « Modifié ». */
  tag?: string
  /** Le document lui-même, en petit. */
  preview?: ReactNode
  /** À la place de l'aperçu, quand il n'y a encore rien à montrer. */
  icon?: KitIcon
  onOpen: () => void
  /** Clic droit : les mêmes actions que dans la page de l'élément. */
  menu?: { label: string; icon: KitIcon; onSelect: () => void; destructive?: boolean }[]
}

export function Tile({ title, description, tag, preview, icon: Icon, onOpen, menu }: TileProps) {
  const tile = (
    <div className="group/tile relative flex min-w-0 flex-col gap-2.5">
      <div className="relative aspect-[8/5] overflow-hidden rounded-2xl bg-card shadow-xs ring-1 ring-border/60 transition-[box-shadow,translate] duration-250 ease-out group-focus-within/tile:ring-2 group-focus-within/tile:ring-ring group-hover/tile:-translate-y-1 group-hover/tile:shadow-lg group-active/tile:translate-y-0 group-active/tile:shadow-xs">
        <div className="size-full transition-transform duration-400 ease-out group-hover/tile:scale-[1.025]">
          {preview ??
            (Icon && (
              <div className="flex size-full items-center justify-center">
                <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-300 ease-out group-hover/tile:scale-110 group-hover/tile:rotate-90">
                  <Icon aria-hidden className="size-6" />
                </span>
              </div>
            ))}
        </div>
      </div>
      <div className={cn("flex min-w-0 flex-col px-1", space.hint)}>
        <div className="flex items-baseline justify-between gap-2">
          {/* Le bouton couvre la vignette : une seule cible, un seul arrêt au clavier. */}
          <button type="button" onClick={onOpen} className="min-w-0 truncate text-left text-base leading-6 font-medium outline-none after:absolute after:inset-0">
            {title}
          </button>
          {tag && <span className="hidden shrink-0 text-muted-foreground @[480px]/tiles:inline">{tag}</span>}
        </div>
        {description && <p className="line-clamp-2 text-pretty text-muted-foreground">{description}</p>}
      </div>
    </div>
  )
  if (!menu) return tile
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{tile}</ContextMenuTrigger>
      <ContextMenuContent>
        {menu.map(({ label, icon: ItemIcon, onSelect, destructive }) => (
          <ContextMenuItem key={label} onSelect={onSelect} variant={destructive ? "destructive" : "default"}>
            <ItemIcon />
            {label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  )
}
