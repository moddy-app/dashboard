import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { createPortal } from "react-dom"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CHART, layoutHierarchy } from "@/components/kit/hierarchy-layout"
import { EditIcon, MoreIcon } from "@/components/kit/icons"
import type { KitIcon } from "@/components/kit/types"
import { cn } from "@/lib/utils"

export interface HierarchyGrade {
  id: string
  name: string
  /** Couleur du rôle Discord : une donnée. */
  color: string
  count?: number
  warning?: string
}

export interface HierarchyLadder {
  id: string
  poleId: string | null
  managerId: string | null
  grades: HierarchyGrade[]
}

export interface HierarchyMenuItem {
  label: string
  icon?: KitIcon
  destructive?: boolean
  disabled?: boolean
  onSelect?: () => void
  /** Sous-menu : « Changer de responsable ». */
  items?: { label: string; onSelect: () => void; disabled?: boolean }[]
}

export type HierarchyDrop = "child" | "above" | "below"

interface HierarchyProps {
  poles: { id: string; name: string; color: string; note?: string }[]
  ladders: HierarchyLadder[]
  labels: {
    menu: (name: string) => string
    members: string
    editPole: (name: string) => string
    emptyPole: string
    nowhere: string
    drop: Record<HierarchyDrop, (target: string) => string>
    dropPole: (pole: string) => string
  }
  canDrop: (gradeId: string, targetId: string) => boolean
  onDrop: (gradeId: string, targetId: string, mode: HierarchyDrop) => void
  onDropPole: (gradeId: string, poleId: string) => void
  onOpen: (gradeId: string) => void
  onEditPole: (poleId: string) => void
  menu: (gradeId: string) => HierarchyMenuItem[]
}

interface Drag {
  id: string
  x: number
  y: number
  hint: string
  target?: { id: string; mode: HierarchyDrop }
  pole?: string
}

const MOVE = "transition-[transform,width,height] duration-200 ease-out motion-reduce:transition-none"
const tint = (color: string, share: number) => `color-mix(in oklab, ${color} ${share}%, var(--background))`
const ink = (color: string) => `color-mix(in oklab, ${color} 50%, var(--foreground))`

/**
 * Organigramme : qui gère qui (traits), la progression (une même carte) et les
 * pôles (rectangles colorés). On glisse un grade, ou on passe par son menu ;
 * sur un écran étroit, c'est une liste.
 */
export function Hierarchy(props: HierarchyProps) {
  const { poles, ladders, labels } = props
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const dragged = useRef(false)
  const cancel = useRef<() => void>(() => {})
  useEffect(() => () => cancel.current(), [])

  const grades = new Map(ladders.flatMap((l) => l.grades.map((g) => [g.id, g] as const)))
  const layout = layoutHierarchy(ladders, poles.map((p) => p.id))
  const poleOf = new Map(poles.map((p) => [p.id, p]))

  const start = (id: string) => (event: ReactPointerEvent) => {
    if (event.button !== 0 || event.pointerType === "touch") return
    const origin = { x: event.clientX, y: event.clientY }
    const scroller = (event.currentTarget as HTMLElement).closest("[data-kit]")
    dragged.current = false

    const move = (e: PointerEvent) => {
      if (!dragged.current && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 6) return
      dragged.current = true
      if (scroller) {
        if (e.clientY > window.innerHeight - 64) scroller.scrollBy(0, 12)
        else if (e.clientY < 96) scroller.scrollBy(0, -12)
      }
      const over = document.elementFromPoint(e.clientX, e.clientY)
      const row = over?.closest<HTMLElement>("[data-grade]")
      const pole = over?.closest<HTMLElement>("[data-pole]")?.dataset.pole
      const next: Drag = { id, x: e.clientX, y: e.clientY, hint: labels.nowhere }
      const target = row?.dataset.grade
      if (row && target && props.canDrop(id, target)) {
        const box = row.getBoundingClientRect()
        const at = (e.clientY - box.top) / box.height
        const mode: HierarchyDrop = at < 0.3 ? "above" : at > 0.7 ? "below" : "child"
        next.target = { id: target, mode }
        next.hint = labels.drop[mode](grades.get(target)?.name ?? "")
      } else if (!row && pole) {
        next.pole = pole
        next.hint = labels.dropPole(poleOf.get(pole)?.name ?? "")
      }
      dragRef.current = next
      setDrag(next)
    }
    const stop = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("keydown", key)
      dragRef.current = null
      setDrag(null)
    }
    const up = () => {
      const done = dragRef.current
      stop()
      if (done?.target) props.onDrop(done.id, done.target.id, done.target.mode)
      else if (done?.pole) props.onDropPole(done.id, done.pole)
    }
    const key = (e: KeyboardEvent) => e.key === "Escape" && stop()
    cancel.current = stop
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("keydown", key)
  }

  const row = (grade: HierarchyGrade, follows: boolean, draggable: boolean) => {
    const mode = drag?.target?.id === grade.id ? drag.target.mode : null
    return (
      <div
        data-grade={grade.id}
        className={cn(
          "group/grade relative flex h-14 items-center rounded-2xl transition-colors",
          "hover:bg-foreground/4 has-focus-visible:bg-foreground/4",
          mode === "child" && "bg-primary/8 ring-2 ring-primary",
          drag?.id === grade.id && "opacity-35"
        )}
      >
        {follows && <span aria-hidden className="absolute -top-7 left-[21px] h-14 w-0.5 bg-foreground/15" />}
        {(mode === "above" || mode === "below") && (
          <span aria-hidden className={cn("absolute inset-x-3 z-10 h-1 rounded-full bg-primary", mode === "above" ? "-top-0.5" : "-bottom-0.5")} />
        )}
        <button
          type="button"
          onPointerDown={draggable ? start(grade.id) : undefined}
          onClick={() => !dragged.current && props.onOpen(grade.id)}
          className={cn(
            "flex h-full min-w-0 flex-1 items-center gap-3 rounded-2xl pl-4 text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-ring",
            draggable && "cursor-grab active:cursor-grabbing"
          )}
        >
          <span aria-hidden className="relative size-3 shrink-0 rounded-full" style={{ backgroundColor: grade.color }} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{grade.name}</span>
            {grade.warning && <span className="block truncate text-[13px] leading-4 text-[color-mix(in_oklab,var(--warning)_55%,var(--foreground))]">{grade.warning}</span>}
          </span>
          {grade.count !== undefined && (
            <span title={labels.members} className="text-muted-foreground tabular-nums">{grade.count}</span>
          )}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={labels.menu(grade.name)} className="mr-1.5 ml-1 opacity-40 group-hover/grade:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100">
              <MoreIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            {props.menu(grade.id).map((item) =>
              item.items ? (
                <DropdownMenuSub key={item.label}>
                  <DropdownMenuSubTrigger disabled={item.disabled}>
                    {item.icon && <item.icon />}
                    {item.label}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-72 w-56 overflow-y-auto">
                    {item.items.map((sub) => (
                      <DropdownMenuItem key={sub.label} onSelect={sub.onSelect} disabled={sub.disabled}>
                        {sub.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ) : (
                <div key={item.label}>
                  {item.destructive && <DropdownMenuSeparator />}
                  <DropdownMenuItem onSelect={item.onSelect} disabled={item.disabled} variant={item.destructive ? "destructive" : "default"}>
                    {item.icon && <item.icon />}
                    {item.label}
                  </DropdownMenuItem>
                </div>
              )
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    )
  }

  const poleHeading = (id: string) => {
    const pole = poleOf.get(id)
    if (!pole) return null
    return (
      <button
        type="button"
        onClick={() => props.onEditPole(id)}
        aria-label={labels.editPole(pole.name)}
        className="group/pole flex h-13 w-full items-center gap-2 px-5 text-left font-medium outline-none focus-visible:underline"
        style={{ color: ink(pole.color) }}
      >
        <span className="truncate">{[pole.name, pole.note].filter(Boolean).join(" · ")}</span>
        <EditIcon className="size-3.5 shrink-0 opacity-0 group-hover/pole:opacity-100 group-focus-visible/pole:opacity-100" />
      </button>
    )
  }

  // Liste : les pôles l'un après l'autre, les branches en retrait sous leur responsable.
  const known = new Set(grades.keys())
  const branch = (ladder: HierarchyLadder, level: number, pole: string | null): React.ReactNode => (
    <div key={ladder.id} className="flex flex-col gap-2">
      <div className="rounded-2xl bg-card" style={{ marginLeft: Math.min(level, 4) * 12 }}>
        {ladder.grades.map((g, i) => (
          <div key={g.id}>{row(g, i > 0, false)}</div>
        ))}
      </div>
      {ladders
        .filter((l) => l.poleId === pole && ladder.grades.some((g) => g.id === l.managerId))
        .map((l) => branch(l, level + 1, pole))}
    </div>
  )
  const heads = (pole: string | null) =>
    ladders.filter((l) => {
      if (l.poleId !== pole) return false
      const parent = ladders.find((p) => p.grades.some((g) => g.id === l.managerId))
      return !l.managerId || !known.has(l.managerId) || parent?.poleId !== pole
    })

  return (
    <div className="@container/chart">
      <div className="hidden overflow-x-auto pb-2 @min-[720px]/chart:block">
        <div className="relative mx-auto" style={{ width: layout.width, height: layout.height }}>
          {layout.poles.map((box) => (
            <section
              key={box.id}
              data-pole={box.poleId}
              className={cn("absolute top-0 left-0 rounded-3xl", MOVE, drag?.pole === box.poleId && "ring-2 ring-primary")}
              style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, backgroundColor: tint(poleOf.get(box.poleId)?.color ?? "gray", 14) }}
            >
              {poleHeading(box.poleId)}
              {box.id.endsWith("-empty") && <p className="px-5 text-muted-foreground">{labels.emptyPole}</p>}
            </section>
          ))}
          <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width={layout.width} height={layout.height}>
            {layout.wires.map((w) => (
              <path
                key={w.id}
                d={w.d}
                fill="none"
                className="stroke-foreground/20 transition-[d] duration-200 ease-out motion-reduce:transition-none"
                style={{ d: `path("${w.d}")` }}
                strokeWidth={2}
              />
            ))}
          </svg>
          {layout.cards.map((c) => (
            <div
              key={c.id}
              aria-hidden
              className={cn("absolute top-0 left-0 animate-in rounded-2xl bg-card shadow-xs fade-in-0 motion-reduce:animate-none", MOVE)}
              style={{ transform: `translate(${c.x}px, ${c.y}px)`, width: c.w, height: c.h }}
            />
          ))}
          {/* Une ligne par grade, à part des cartes : elle glisse d'une carte à l'autre. */}
          {[...layout.rows].sort((a, b) => a.id.localeCompare(b.id)).map((r) => (
            <div key={r.id} className={cn("absolute top-0 left-0", MOVE)} style={{ transform: `translate(${r.x}px, ${r.y}px)`, width: CHART.card }}>
              {row(grades.get(r.id) as HierarchyGrade, r.follows, true)}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 @min-[720px]/chart:hidden">
        {heads(null).map((l) => branch(l, 0, null))}
        {poles.map((p) => (
          <section key={p.id} className="flex flex-col gap-2 rounded-3xl px-2 pb-2" style={{ backgroundColor: tint(p.color, 14) }}>
            {poleHeading(p.id)}
            {heads(p.id).map((l) => branch(l, 0, p.id))}
          </section>
        ))}
      </div>

      {drag &&
        createPortal(
          <div
            className="pointer-events-none fixed z-50 flex max-w-72 flex-col rounded-2xl bg-popover px-4 py-2.5 text-popover-foreground shadow-xl ring-1 ring-foreground/10"
            style={{ left: Math.min(drag.x + 14, window.innerWidth - 300), top: drag.y + 14 }}
          >
            <span className="truncate font-medium">{grades.get(drag.id)?.name}</span>
            <span role="status" className="text-sm font-medium">{drag.hint}</span>
          </div>,
          document.body
        )}
    </div>
  )
}
