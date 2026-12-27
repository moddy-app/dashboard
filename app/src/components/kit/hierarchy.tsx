import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { RoleChoice } from "@/components/pickers/role-picker"
import { ColorPicker } from "@/components/pickers/color-picker"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { CHART, landing, layoutHierarchy } from "@/components/kit/hierarchy-layout"
import { AddIcon, ArrowDownIcon, ArrowUpIcon, EditIcon, FitIcon, GripIcon, ManagerIcon, PaletteIcon, PaletteSwatchIcon, RedoIcon, SortIcon, SwitchIcon, TidyIcon, TrashIcon, UndoIcon, UsersIcon, ZoomInIcon, ZoomOutIcon } from "@/components/kit/icons"
import type { KitIcon } from "@/components/kit/types"
import { cn } from "@/lib/utils"
import type { Role } from "@/types/api"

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
  x?: number
  y?: number
}

export type HierarchyDrop = "child" | "above" | "below"
export type HierarchyPlace = { mode: HierarchyDrop; targetId: string } | null

interface Point { x: number; y: number }

interface HierarchyProps {
  poles: { id: string; name: string; color: string; note?: string; roles: string[] }[]
  /** Rôles communs à toute l'équipe. Ceux d'un pôle sont dans `poles[].roles`. */
  teamRoles: string[]
  onTeamRoles: (roles: string[]) => void
  /** Rôles qui peuvent être communs à l'équipe (`null`) ou à un pôle. */
  commonChoices: (poleId: string | null) => Role[]
  maxCommon: number
  onAddToPole: (poleId: string, roleId: string) => void
  /** Remet le pôle dans l'ordre des rôles Discord. */
  onSortPole: (poleId: string) => void
  ladders: HierarchyLadder[]
  /** Rôles encore libres, proposés à l'ajout. */
  roles: Role[]
  labels: {
    canvas: string
    members: string
    noMembers: string
    emptyPole: string
    away: string
    move: string
    grip: string
    addHere: string
    managedBy: string
    nobody: string
    up: string
    down: string
    detach: string
    color: string
    rename: string
    tidy: string
    drop: Record<HierarchyDrop, (target: string) => string>
    dropPole: (pole: string) => string
    add: Record<HierarchyDrop, string>
    addGrade: string
    addPole: string
    addToPole: string
    addToPoleHint: string
    sortPole: string
    teamRoles: string
    teamRolesHint: string
    poleRoles: string
    poleRolesHint: string
    full?: string
    changeRole: string
    pole: string
    noPole: string
    newPole: string
    renamePole: (name: string) => string
    remove: string
    removePole: string
    undo: string
    redo: string
    zoomIn: string
    zoomOut: string
    fit: string
  }
  canDrop: (gradeId: string, targetId: string) => boolean
  onDrop: (gradeId: string, targetId: string, mode: HierarchyDrop) => void
  canDropCard: (ladderId: string, targetId: string) => boolean
  onDropCard: (ladderId: string, targetId: string, mode: HierarchyDrop) => void
  /** Un grade sorti de sa carte et lâché dans le vide : une branche à part, là. */
  onDropAway: (gradeId: string, point: Point) => void
  /** Les cartes qui suivent celle-ci quand on la déplace, elle comprise. */
  family: (ladderId: string) => string[]
  onMoveCards: (ladderIds: string[], dx: number, dy: number, poleId?: string) => void
  onManager: (gradeId: string, managerId: string | null) => void
  onShift: (gradeId: string, step: -1 | 1) => void
  /** Retour au placement automatique, s'il ne l'est pas déjà. */
  onTidy?: () => void
  colors: string[]
  /** Rend l'id du grade créé : il est sélectionné, prêt pour la suite. */
  onAdd: (roleId: string, place: HierarchyPlace, point?: Point) => string
  onChangeRole: (gradeId: string, roleId: string) => void
  onRemove: (gradeId: string) => void
  onSetPole: (gradeId: string, poleId: string | null) => void
  /** Crée un pôle, pour ce grade ou vide, et rend son id. */
  onAddPole?: (gradeId: string | null) => string
  onPole: (poleId: string, change: { name?: string; color?: string; roles?: string[] }) => void
  onRemovePole: (poleId: string) => void
  members: (gradeId: string) => string[] | undefined
  onUndo?: () => void
  onRedo?: () => void
}

interface Drag {
  /** Un grade seul (sa poignée), ou des cartes entières. */
  id?: string
  cards?: string[]
  dx: number
  dy: number
  /** La souris s'est posée : on montre où la carte va tomber. */
  rest?: { x: number; y: number }
  x: number
  y: number
  hint: string
  target?: { id: string; mode: HierarchyDrop }
  pole?: string
  away?: Point
}

type Selection = { kind: "grade" | "pole"; id: string } | null
interface Camera { x: number; y: number; zoom: number }

const MOVE = "transition-[transform,width,height] duration-200 ease-out motion-reduce:transition-none"
const MARGIN = 72
const tint = (color: string, share: number) => `color-mix(in oklab, ${color} ${share}%, var(--background))`
const ink = (color: string) => `color-mix(in oklab, ${color} 50%, var(--foreground))`
const clamp = (zoom: number) => Math.min(1.5, Math.max(0.3, zoom))

/** Les progressions, celle qu'on tient déjà dans le pôle où elle va tomber. */
const joined = (ladders: HierarchyLadder[], drag: Drag) =>
  drag.pole ? ladders.map((l) => (l.id === drag.cards?.[0] ? { ...l, poleId: drag.pole ?? null } : l)) : ladders

/** Petit bouton d'icône avec son nom au survol. */
function Tool({ icon: Icon, label, onClick, disabled }: { icon: KitIcon; label: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} disabled={disabled} onClick={onClick}>
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

const PANEL = "flex items-center gap-0.5 rounded-2xl bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"

/**
 * Carte mentale : qui gère qui (traits), la progression (une même carte) et les
 * pôles (rectangles colorés). Tout se fait dessus : cliquer un grade montre les
 * « + » autour de lui, le clic droit donne le reste. Une carte se pose où l'on
 * veut avec ce qu'elle gère, ou sur un grade pour changer la hiérarchie ; la
 * poignée d'une ligne sort ce seul grade.
 */
export function Hierarchy(props: HierarchyProps) {
  const { poles, ladders, labels } = props
  const canvas = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<Selection>(null)
  const [adding, setAdding] = useState<HierarchyDrop | "root" | "here" | "role" | "poleGrades" | "poleRoles" | "teamRoles" | null>(null)
  /** Où le clic droit ou le double clic a eu lieu, sur la carte. */
  const [spot, setSpot] = useState<Point>({ x: 0, y: 0 })
  const [menuOn, setMenuOn] = useState<Selection>(null)
  /** Ouvert une fois le menu fermé, sinon il reprend le focus. */
  const after = useRef<(() => void) | null>(null)
  const [camera, setCamera] = useState<Camera | null>(null)
  const [panning, setPanning] = useState(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const moved = useRef(false)
  const cancel = useRef<() => void>(() => {})
  useEffect(() => () => cancel.current(), [])

  const grades = new Map(ladders.flatMap((l) => l.grades.map((g) => [g.id, g] as const)))
  const ladderOf = (gradeId: string) => ladders.find((l) => l.grades.some((g) => g.id === gradeId))
  const poleIds = poles.map((p) => p.id)
  const still = layoutHierarchy(ladders, poleIds)
  // Une carte tenue suit la souris. Dès que la souris se pose, les autres
  // s'écartent et sa place apparaît en pointillés, comme des icônes qu'on range.
  const placed = ladders.map((l) => {
    const box = still.cards.find((c) => c.id === l.id)
    return { ...l, x: box?.x ?? 0, y: box?.y ?? 0 }
  })
  const slots = drag?.cards && drag.rest && !drag.target ? landing(joined(placed, drag), drag.cards, drag.dx, drag.dy) : null
  const layout = !drag?.cards
    ? still
    : slots
      ? layoutHierarchy(joined(ladders, drag).map((l) => ({ ...l, ...slots.get(l.id) })), poleIds, drag.cards)
      : layoutHierarchy(
          placed.map((l) => (drag.cards?.includes(l.id) ? { ...l, x: l.x + drag.dx, y: l.y + drag.dy } : l)),
          poleIds,
          null
        )
  /** Une carte tenue reste sous la souris, même quand sa place est montrée ailleurs. */
  const float = <T extends { id: string; x: number; y: number }>(item: T, from: T[], ladderId: string): T => {
    const origin = slots && drag?.cards?.includes(ladderId) ? from.find((o) => o.id === item.id) : undefined
    return origin && drag ? { ...item, x: origin.x + drag.dx, y: origin.y + drag.dy } : item
  }
  const poleOf = new Map(poles.map((p) => [p.id, p]))
  // Un élément disparu (annulation, abandon) n'est plus sélectionné.
  const selected = picked && (picked.kind === "grade" ? grades : poleOf).has(picked.id) ? picked : null
  const full = labels.full !== undefined

  // ------------------------------------------------------------------ caméra
  const fitted = (floor: number): Camera => {
    if (!ladders.length && !poles.length) return { x: MARGIN, y: MARGIN, zoom: 1 }
    const box = canvas.current?.getBoundingClientRect()
    if (!box) return { x: MARGIN, y: MARGIN, zoom: 1 }
    const fit = Math.min(1, (box.width - 2 * MARGIN) / layout.width, (box.height - 2 * MARGIN) / layout.height)
    const zoom = clamp(Math.max(fit, floor))
    const centre = (room: number, size: number) => Math.max((room - size * zoom) / 2, 32)
    return { zoom, x: centre(box.width, layout.width) - layout.x * zoom, y: Math.max(centre(box.height, layout.height), 80) - layout.y * zoom }
  }
  const open = useRef(fitted)
  useEffect(() => {
    open.current = fitted
  })
  useEffect(() => {
    // À l'ouverture : tout voir, sans descendre sous une taille lisible.
    const observer = new ResizeObserver(() => setCamera((c) => c ?? open.current(0.7)))
    if (canvas.current) observer.observe(canvas.current)
    return () => observer.disconnect()
  }, [])
  const view = camera ?? { x: MARGIN, y: MARGIN, zoom: 1 }

  const zoomBy = (factor: number, at?: { x: number; y: number }) =>
    setCamera((c) => {
      const box = canvas.current?.getBoundingClientRect()
      if (!c || !box) return c
      const point = at ?? { x: box.width / 2, y: box.height / 2 }
      const zoom = clamp(c.zoom * factor)
      const ratio = zoom / c.zoom
      return { zoom, x: point.x - (point.x - c.x) * ratio, y: point.y - (point.y - c.y) * ratio }
    })

  useEffect(() => {
    const node = canvas.current
    if (!node) return
    // Non passif : la molette déplace la carte, pas la page.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const box = node.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY * 0.005), { x: e.clientX - box.left, y: e.clientY - box.top })
      else setCamera((c) => c && { ...c, x: c.x - (e.shiftKey ? e.deltaY : e.deltaX), y: c.y - (e.shiftKey ? 0 : e.deltaY) })
    }
    node.addEventListener("wheel", wheel, { passive: false })
    return () => node.removeEventListener("wheel", wheel)
  }, [])

  const row = selected?.kind === "grade" ? layout.rows.find((r) => r.id === selected.id) : undefined
  const poleBox = selected?.kind === "pole" ? layout.poles.find((b) => b.poleId === selected.id) : undefined
  const isPole = poleBox !== undefined
  const rowX = (row ?? poleBox)?.x
  const rowY = (row ?? poleBox)?.y
  useEffect(() => {
    // Ce qu'on sélectionne reste à l'écran, avec la place de sa barre d'actions.
    if (rowX === undefined || rowY === undefined) return
    setCamera((c) => {
      const box = canvas.current?.getBoundingClientRect()
      if (!c || !box) return c
      const left = c.x + rowX * c.zoom, right = left + CHART.card * c.zoom
      const top = c.y + rowY * c.zoom, bottom = top + CHART.row * c.zoom
      const dx = left < 16 ? 16 - left : right > box.width - 48 ? Math.max(box.width - 48 - right, 16 - left) : 0
      // Sur mobile, la barre d'un pôle tient sur deux lignes.
      const above = isPole && box.width < 640 ? 172 : 128
      const dy = top < above ? above - top : bottom > box.height - 96 ? box.height - 96 - bottom : 0
      return dx || dy ? { ...c, x: c.x + dx, y: c.y + dy } : c
    })
  }, [rowX, rowY, isPole, selected?.id])

  const focusCanvas = () => canvas.current?.focus({ preventScroll: true })
  const select = (next: Selection) => {
    setPicked(next)
    setAdding(null)
  }

  // ------------------------------------------------------------------ souris
  const track = (onMove: (e: PointerEvent) => void, onEnd: (dropped: boolean) => void) => {
    const stop = (dropped: boolean) => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", abort)
      window.removeEventListener("keydown", key)
      cancel.current = () => {}
      onEnd(dropped)
    }
    const up = () => stop(true)
    const abort = () => stop(false)
    const key = (e: globalThis.KeyboardEvent) => e.key === "Escape" && stop(false)
    cancel.current = abort
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", abort)
    window.addEventListener("keydown", key)
  }

  const world = (clientX: number, clientY: number): Point => {
    const box = canvas.current?.getBoundingClientRect()
    return { x: (clientX - (box?.left ?? 0) - view.x) / view.zoom, y: (clientY - (box?.top ?? 0) - view.y) / view.zoom }
  }

  const pan = (event: ReactPointerEvent) => {
    // Les menus ouverts depuis la carte remontent ici par React : on les ignore.
    if (!canvas.current?.contains(event.target as Node) || event.button > 1) return
    const onItem = (event.target as HTMLElement).closest("button, input, [data-tools], [data-pole]")
    if (onItem && event.pointerType !== "touch") return
    if ((event.target as HTMLElement).closest("[data-tools], input")) return
    const origin = { x: event.clientX, y: event.clientY }
    let last = origin
    moved.current = false
    track(
      (e) => {
        if (!moved.current && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 5) return
        moved.current = true
        setPanning(true)
        const dx = e.clientX - last.x, dy = e.clientY - last.y
        last = { x: e.clientX, y: e.clientY }
        setCamera((c) => c && { ...c, x: c.x + dx, y: c.y + dy })
      },
      () => {
        setPanning(false)
        if (!moved.current && !onItem) select(null)
      }
    )
  }

  /** Glisser : `id` seul par sa poignée, sinon des cartes entières (`cards`, celle saisie en premier). */
  const startDrag = (what: { id: string } | { cards: string[] }) => (event: ReactPointerEvent) => {
    if (event.button !== 0 || event.pointerType === "touch") return
    if ((event.target as HTMLElement).closest("input")) return
    event.stopPropagation()
    const id = "id" in what ? what.id : undefined
    const single = event.currentTarget.closest("[data-grade]") !== null
    const cards = "cards" in what ? (single && event.altKey ? what.cards.slice(0, 1) : what.cards) : undefined
    if (cards && !cards.length) return
    const origin = { x: event.clientX, y: event.clientY }
    // Alt ne change que la position : ni responsable, ni pôle.
    let resting = 0
    const alone = !id && event.altKey
    const allowed = (target: string) => (id ? props.canDrop(id, target) : single && cards ? props.canDropCard(cards[0], target) : false)
    moved.current = false
    track(
      (e) => {
        if (!moved.current && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 6) return
        moved.current = true
        // Ce qu'on tient ne reçoit pas la souris : on lit ce qu'il y a dessous.
        const over = document.elementsFromPoint(e.clientX, e.clientY).find((n) => !n.closest("[data-held]"))
        const item = over?.closest<HTMLElement>("[data-grade]")
        const target = item?.dataset.grade
        const pole = over?.closest<HTMLElement>("[data-pole]")?.dataset.pole
        const next: Drag = { id, cards, x: e.clientX, y: e.clientY, dx: (e.clientX - origin.x) / view.zoom, dy: (e.clientY - origin.y) / view.zoom, hint: "" }
        if (item && target && !alone) {
          if (allowed(target)) {
            const box = item.getBoundingClientRect()
            const at = (e.clientY - box.top) / box.height
            const mode: HierarchyDrop = at < 0.3 ? "above" : at > 0.7 ? "below" : "child"
            next.target = { id: target, mode }
            next.hint = labels.drop[mode](grades.get(target)?.name ?? "")
          }
        } else if (over && canvas.current?.contains(over)) {
          next.away = world(e.clientX, e.clientY)
          if (id) next.hint = labels.away
          else if (single && !alone && pole && pole !== ladders.find((l) => l.id === cards?.[0])?.poleId) {
            next.pole = pole
            next.hint = labels.dropPole(poleOf.get(pole)?.name ?? "")
          }
        }
        // Un petit tremblement ne remet pas les voisines en place.
        const rest = dragRef.current?.rest
        if (rest && !next.target && Math.hypot(e.clientX - rest.x, e.clientY - rest.y) < 14) next.rest = rest
        dragRef.current = next
        setDrag(next)
        window.clearTimeout(resting)
        resting = window.setTimeout(() => {
          if (!dragRef.current) return
          dragRef.current = { ...dragRef.current, rest: { x: e.clientX, y: e.clientY } }
          setDrag(dragRef.current)
        }, 140)
      },
      (dropped) => {
        window.clearTimeout(resting)
        const done = dragRef.current
        dragRef.current = null
        setDrag(null)
        if (!dropped || !done) return
        if (id) {
          if (done.target) props.onDrop(id, done.target.id, done.target.mode)
          else if (done.away) props.onDropAway(id, { x: done.away.x - CHART.card / 2, y: done.away.y - CHART.row / 2 })
          else return
          select({ kind: "grade", id })
        } else if (cards) {
          if (done.target) props.onDropCard(cards[0], done.target.id, done.target.mode)
          else if (done.away) props.onMoveCards(cards, done.dx, done.dy, done.pole)
        }
      }
    )
  }

  // ----------------------------------------------------------------- clavier
  const remove = () => {
    if (!selected) return
    if (selected.kind === "pole") props.onRemovePole(selected.id)
    else {
      const siblings = ladderOf(selected.id)?.grades ?? []
      const index = siblings.findIndex((g) => g.id === selected.id)
      const next = siblings[index - 1]?.id ?? siblings[index + 1]?.id ?? ladderOf(selected.id)?.managerId
      props.onRemove(selected.id)
      setPicked(next ? { kind: "grade", id: next } : null)
    }
    focusCanvas()
  }

  const neighbour = (key: string): string | undefined => {
    const from = layout.rows.find((r) => r.id === selected?.id)
    if (!from) return layout.rows[0]?.id
    if (key === "ArrowLeft") return ladderOf(from.id)?.managerId ?? undefined
    if (key === "ArrowRight") return ladders.find((l) => l.managerId === from.id)?.grades[0].id
    const step = key === "ArrowUp" ? -1 : 1
    return layout.rows.filter((r) => r.x === from.x && (r.y - from.y) * step > 0).sort((a, b) => (a.y - b.y) * step)[0]?.id
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    if (!canvas.current?.contains(target) || target.closest("input, [data-tools]")) return
    const done = () => event.preventDefault()
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      done()
      if (event.shiftKey) props.onRedo?.()
      else props.onUndo?.()
    } else if (event.ctrlKey || event.metaKey || event.altKey) {
      return
    } else if (event.key.startsWith("Arrow")) {
      done()
      const id = neighbour(event.key)
      if (id) select({ kind: "grade", id })
    } else if (event.key === "Escape") {
      select(null)
    } else if (event.key === "Delete" || event.key === "Backspace") {
      done()
      remove()
    } else if (selected?.kind === "grade" && !full && ((event.key === "Tab" && !event.shiftKey) || event.key === "Enter")) {
      // Un grade seulement atteint au clavier se sélectionne d'abord (clic du bouton).
      const focused = target.closest<HTMLElement>("[data-grade]")?.dataset.grade
      if (focused && focused !== selected.id) return
      done()
      setAdding(event.key === "Tab" ? "child" : "below")
    }
  }

  // ----------------------------------------------------------------- éléments
  const createPole = props.onAddPole
  const chooseRole = (mode: HierarchyDrop | "root" | "here", trigger: ReactNode) => (
    <Popover open={adding === mode} onOpenChange={(open) => setAdding(open ? mode : null)}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        className="w-64 p-0"
        side={mode === "child" ? "right" : mode === "above" ? "top" : "bottom"}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          focusCanvas()
        }}
      >
        <RoleChoice
          roles={props.roles}
          onSelect={(roleId) => {
            const place = mode === "root" || mode === "here" || !selected ? null : { mode, targetId: selected.id }
            select({ kind: "grade", id: props.onAdd(roleId, place, mode === "here" ? spot : undefined) })
          }}
        />
      </PopoverContent>
    </Popover>
  )

  /** Liste qui reste ouverte : on y coche ou ajoute plusieurs rôles d'affilée. */
  const manyRoles = (mode: "poleGrades" | "poleRoles" | "teamRoles", trigger: ReactNode, hint: string, list: { roles: Role[]; selected?: string[]; onSelect: (id: string) => void }) => (
    <Popover open={adding === mode} onOpenChange={(open) => setAdding(open ? mode : null)}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className="w-72 gap-0 p-0">
        <p className="px-4 pt-3 pb-1 text-sm text-muted-foreground">{hint}</p>
        <RoleChoice {...list} max={list.selected && props.maxCommon} />
      </PopoverContent>
    </Popover>
  )
  const toggled = (list: string[], id: string) => (list.includes(id) ? list.filter((r) => r !== id) : [...list, id])
  const count = (list: string[]) => list.length > 0 && <span className="text-muted-foreground tabular-nums">{list.length}</span>

  const handle = (mode: HierarchyDrop, x: number, y: number) => (
    <div key={mode} data-tools className="absolute top-0 left-0 z-20 animate-in duration-150 fade-in-0 zoom-in-75 motion-reduce:animate-none" style={{ translate: `${x - 14}px ${y - 14}px` }}>
      {chooseRole(
        mode,
        <button
          type="button"
          aria-label={labels.add[mode]}
          title={labels.add[mode]}
          className="flex size-7 cursor-pointer items-center justify-center rounded-full border-2 border-primary bg-background text-primary outline-none transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:bg-primary data-[state=open]:text-primary-foreground dark:border-ring dark:text-foreground"
        >
          <AddIcon className="size-4" />
        </button>
      )}
    </div>
  )

  const gradeTools = (id: string) => {
    const poleId = ladderOf(id)?.poleId ?? null
    const people = props.members(id)
    return (
      <>
        <RoleSwap open={adding === "role"} onOpenChange={(open) => setAdding(open ? "role" : null)} label={labels.changeRole} roles={props.roles} onSelect={(roleId) => props.onChangeRole(id, roleId)} onClosed={focusCanvas} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="sm">{labels.pole}</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56" onCloseAutoFocus={(e) => e.preventDefault()}>
            <DropdownMenuCheckboxItem checked={!poleId} onSelect={() => props.onSetPole(id, null)}>{labels.noPole}</DropdownMenuCheckboxItem>
            {poles.map((p) => (
              <DropdownMenuCheckboxItem key={p.id} checked={p.id === poleId} onSelect={() => props.onSetPole(id, p.id)}>
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                <span className="truncate">{p.name}</span>
              </DropdownMenuCheckboxItem>
            ))}
            {createPole && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => select({ kind: "pole", id: createPole(id) })}>
                  <AddIcon />
                  {labels.newPole}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {people && (
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="sm" aria-label={labels.members}>
                <UsersIcon data-icon="inline-start" />
                {people.length}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="max-h-64 w-56 overflow-y-auto">
              {people.length ? people.map((name, i) => <span key={i} className="truncate">{name}</span>) : <span className="text-muted-foreground">{labels.noMembers}</span>}
            </PopoverContent>
          </Popover>
        )}
        <Tool icon={TrashIcon} label={labels.remove} onClick={remove} />
      </>
    )
  }

  /** Barre d'actions au-dessus de l'élément, ou dessous s'il touche le haut. */
  const toolbar = (x: number, top: number, bottom: number, children: ReactNode) => (
    <div
      data-tools
      className={cn(PANEL, "absolute left-(--x) z-30 w-max max-w-[calc(100%-1rem)] animate-in flex-wrap duration-150 fade-in-0 motion-reduce:animate-none @max-[640px]/kit:left-2")}
      style={{ ["--x" as string]: `${Math.max(x, 8)}px`, ...(top > 116 ? { top: top - 22, translate: "0 -100%" } : { top: bottom + 22 }) }}
    >
      {children}
    </div>
  )

  const at = (x: number, y: number) => ({ x: view.x + x * view.zoom, y: view.y + y * view.zoom })
  const overlay = () => {
    if (!selected || drag || panning) return null
    if (selected.kind === "pole") {
      const box = layout.poles.find((b) => b.poleId === selected.id)
      const pole = poleOf.get(selected.id)
      if (!box || !pole) return null
      const p = at(box.x, box.y)
      return toolbar(p.x, p.y + 6, p.y + CHART.poleTop * view.zoom, (
        <>
          <div className="w-36">
            <ColorPicker value={pole.color} onChange={(color) => color && props.onPole(pole.id, { color })} />
          </div>
          {manyRoles("poleGrades", (
            <Button type="button" variant="ghost" size="sm" disabled={full} title={labels.full}>
              <AddIcon data-icon="inline-start" />
              {labels.addToPole}
            </Button>
          ), labels.addToPoleHint, { roles: props.roles, onSelect: (id) => props.onAddToPole(pole.id, id) })}
          {manyRoles("poleRoles", (
            <Button type="button" variant="ghost" size="sm">{labels.poleRoles}{count(pole.roles)}</Button>
          ), labels.poleRolesHint, { roles: props.commonChoices(pole.id), selected: pole.roles, onSelect: (id) => props.onPole(pole.id, { roles: toggled(pole.roles, id) }) })}
          <Tool icon={TrashIcon} label={labels.removePole} onClick={remove} />
        </>
      ))
    }
    if (!row) return null
    const start = at(row.x, row.y), end = at(row.x + CHART.card, row.y + CHART.row)
    const middle = (start.x + end.x) / 2
    // Au-dessus de toute la carte : la barre ne cache aucun grade voisin.
    const card = layout.cards.find((c) => c.id === row.ladder)
    return (
      <>
        {!full && handle("above", middle, start.y)}
        {!full && handle("below", middle, end.y)}
        {!full && handle("child", end.x + 4, (start.y + end.y) / 2)}
        {toolbar(start.x, card ? at(0, card.y).y : start.y, card ? at(0, card.y + card.h).y : end.y, gradeTools(selected.id))}
      </>
    )
  }

  const later = (run: () => void) => () => {
    after.current = run
  }
  const swatch = (color: string) => <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />

  const contextMenu = () => {
    if (menuOn?.kind === "pole") {
      const pole = poleOf.get(menuOn.id)
      return (
        <>
          <ContextMenuItem disabled={full} onSelect={later(() => { select(menuOn); setAdding("poleGrades") })}><AddIcon />{labels.addToPole}</ContextMenuItem>
          <ContextMenuItem onSelect={later(() => { select(menuOn); setAdding("poleRoles") })}><UsersIcon />{labels.poleRoles}</ContextMenuItem>
          <ContextMenuItem onSelect={() => props.onSortPole(menuOn.id)}><SortIcon />{labels.sortPole}</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={later(() => select(menuOn))}><EditIcon />{labels.rename}</ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger><PaletteIcon />{labels.color}</ContextMenuSubTrigger>
            <ContextMenuSubContent className="z-[10000] flex min-w-0 gap-1">
              {props.colors.map((color) => (
                <ContextMenuItem key={color} aria-label={color} className="size-9 justify-center p-0" onSelect={() => props.onPole(menuOn.id, { color })}>
                  <span aria-hidden className={cn("size-5 rounded-full", pole?.color === color && "ring-2 ring-foreground ring-offset-2 ring-offset-popover")} style={{ backgroundColor: color }} />
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSeparator />
          <ContextMenuItem variant="destructive" onSelect={() => props.onRemovePole(menuOn.id)}><TrashIcon />{labels.removePole}</ContextMenuItem>
        </>
      )
    }
    const ladder = menuOn && ladderOf(menuOn.id)
    if (menuOn && ladder) {
      const id = menuOn.id
      const index = ladder.grades.findIndex((g) => g.id === id)
      const several = ladder.grades.length > 1
      const managers = [...grades.values()].filter((g) => props.canDropCard(ladder.id, g.id))
      return (
        <>
          {(["child", "above", "below"] as const).map((mode) => (
            <ContextMenuItem key={mode} disabled={full} onSelect={later(() => setAdding(mode))}>
              {mode === "child" ? <ManagerIcon /> : mode === "above" ? <ArrowUpIcon /> : <ArrowDownIcon />}
              {labels.add[mode]}
            </ContextMenuItem>
          ))}
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={later(() => setAdding("role"))}><SwitchIcon />{labels.changeRole}</ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger><UsersIcon />{labels.managedBy}</ContextMenuSubTrigger>
            <ContextMenuSubContent className="z-[10000] max-h-72 w-56 overflow-y-auto">
              <ContextMenuCheckboxItem checked={!ladder.managerId} onSelect={() => props.onManager(id, null)}>{labels.nobody}</ContextMenuCheckboxItem>
              {managers.map((g) => (
                <ContextMenuCheckboxItem key={g.id} checked={g.id === ladder.managerId} onSelect={() => props.onManager(id, g.id)}>
                  {swatch(g.color)}<span className="truncate">{g.name}</span>
                </ContextMenuCheckboxItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSub>
            <ContextMenuSubTrigger><PaletteSwatchIcon />{labels.pole}</ContextMenuSubTrigger>
            <ContextMenuSubContent className="z-[10000] max-h-72 w-56 overflow-y-auto">
              <ContextMenuCheckboxItem checked={!ladder.poleId} onSelect={() => props.onSetPole(id, null)}>{labels.noPole}</ContextMenuCheckboxItem>
              {poles.map((p) => (
                <ContextMenuCheckboxItem key={p.id} checked={p.id === ladder.poleId} onSelect={() => props.onSetPole(id, p.id)}>
                  {swatch(p.color)}<span className="truncate">{p.name}</span>
                </ContextMenuCheckboxItem>
              ))}
              {createPole && <ContextMenuItem onSelect={later(() => select({ kind: "pole", id: createPole(id) }))}><AddIcon />{labels.newPole}</ContextMenuItem>}
            </ContextMenuSubContent>
          </ContextMenuSub>
          {several && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem disabled={index === 0} onSelect={() => props.onShift(id, -1)}><ArrowUpIcon />{labels.up}</ContextMenuItem>
              <ContextMenuItem disabled={index === ladder.grades.length - 1} onSelect={() => props.onShift(id, 1)}><ArrowDownIcon />{labels.down}</ContextMenuItem>
              <ContextMenuItem onSelect={() => props.onDropAway(id, { x: spot.x + 40, y: spot.y + 40 })}><GripIcon />{labels.detach}</ContextMenuItem>
            </>
          )}
          <ContextMenuSeparator />
          <ContextMenuItem variant="destructive" onSelect={remove}><TrashIcon />{labels.remove}</ContextMenuItem>
        </>
      )
    }
    return (
      <>
        <ContextMenuItem disabled={full} onSelect={later(() => setAdding("here"))}><AddIcon />{labels.addHere}</ContextMenuItem>
        <ContextMenuItem disabled={!createPole} onSelect={later(() => createPole && select({ kind: "pole", id: createPole(null) }))}><PaletteSwatchIcon />{labels.newPole}</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem disabled={!props.onUndo} onSelect={props.onUndo}><UndoIcon />{labels.undo}</ContextMenuItem>
        <ContextMenuItem disabled={!props.onRedo} onSelect={props.onRedo}><RedoIcon />{labels.redo}</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem disabled={!props.onTidy} onSelect={props.onTidy}><TidyIcon />{labels.tidy}</ContextMenuItem>
        <ContextMenuItem onSelect={() => setCamera(fitted(0))}><FitIcon />{labels.fit}</ContextMenuItem>
      </>
    )
  }

  const held = (ladderId?: string) => !!ladderId && !!drag?.cards?.includes(ladderId)
  const motion = (ladderId?: string) => (held(ladderId) ? "" : MOVE)

  const gradeRow = (grade: HierarchyGrade, follows: boolean) => {
    const mode = drag?.target?.id === grade.id ? drag.target.mode : null
    const active = selected?.kind === "grade" && selected.id === grade.id
    const ladder = ladderOf(grade.id) as HierarchyLadder
    return (
      <div
        data-grade={grade.id}
        className={cn(
          "group/grade relative flex h-14 items-center rounded-2xl transition-colors hover:bg-foreground/4",
          (mode === "child" || active) && "bg-primary/8 ring-2 ring-primary hover:bg-primary/8 dark:ring-ring",
          drag?.id === grade.id && "opacity-35"
        )}
      >
        {follows && <span aria-hidden className="absolute -top-7 left-[21px] h-14 w-0.5 bg-foreground/15" />}
        {(mode === "above" || mode === "below") && (
          <span aria-hidden className={cn("absolute inset-x-3 z-10 h-1 rounded-full bg-primary dark:bg-ring", mode === "above" ? "-top-0.5" : "-bottom-0.5")} />
        )}
        <button
          type="button"
          aria-pressed={active}
          title={labels.move}
          onPointerDown={startDrag({ cards: props.family(ladder.id) })}
          onClick={() => !moved.current && select({ kind: "grade", id: grade.id })}
          className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl px-4 text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-hidden className="relative size-3 shrink-0 rounded-full" style={{ backgroundColor: grade.color }} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{grade.name}</span>
            {grade.warning && <span className="block truncate text-[13px] leading-4 text-[color-mix(in_oklab,var(--warning)_55%,var(--foreground))]">{grade.warning}</span>}
          </span>
          {grade.count !== undefined && <span title={labels.members} className="text-muted-foreground tabular-nums">{grade.count}</span>}
        </button>
        {ladder.grades.length > 1 && (
          <span
            title={labels.grip}
            onPointerDown={startDrag({ id: grade.id })}
            className="absolute top-1/2 -left-0.5 flex h-8 w-4 -translate-y-1/2 cursor-grab items-center justify-center opacity-0 group-hover/grade:opacity-60 hover:opacity-100 [&_svg]:size-4 pointer-coarse:hidden"
          >
            <GripIcon />
          </span>
        )}
      </div>
    )
  }

  const poleTitle = (id: string) => {
    const pole = poleOf.get(id)
    if (!pole) return null
    if (selected?.kind === "pole" && selected.id === id) {
      return <PoleName key={id} name={pole.name} label={labels.renamePole(pole.name)} color={ink(pole.color)} onCommit={(name) => props.onPole(id, { name })} onDone={() => { select(null); focusCanvas() }} />
    }
    return (
      <button
        type="button"
        onClick={() => !moved.current && select({ kind: "pole", id })}
        aria-label={labels.renamePole(pole.name)}
        className="flex h-13 max-w-full cursor-text items-center px-5 text-left font-medium outline-none focus-visible:underline"
        style={{ color: ink(pole.color) }}
      >
        <span className="truncate">{[pole.name, pole.note].filter(Boolean).join(" · ")}</span>
      </button>
    )
  }

  return (
    <ContextMenu>
    <ContextMenuTrigger asChild>
    <div
      ref={canvas}
      role="group"
      aria-label={labels.canvas}
      tabIndex={-1}
      onPointerDown={pan}
      onKeyDown={onKeyDown}
      onDoubleClick={(e) => {
        if (full || (e.target as HTMLElement).closest("button, input, [data-tools], [data-pole]") || !canvas.current?.contains(e.target as Node)) return
        const p = world(e.clientX, e.clientY)
        setSpot({ x: p.x - CHART.card / 2, y: p.y - CHART.row / 2 })
        setAdding("here")
      }}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement
        if (!canvas.current?.contains(target) || target.closest("[data-tools], input")) return e.preventDefault()
        cancel.current()
        const p = world(e.clientX, e.clientY)
        setSpot({ x: p.x - CHART.card / 2, y: p.y - CHART.row / 2 })
        const grade = target.closest<HTMLElement>("[data-grade]")?.dataset.grade
        const pole = target.closest<HTMLElement>("[data-pole]")?.dataset.pole
        const on: Selection = grade ? { kind: "grade", id: grade } : pole ? { kind: "pole", id: pole } : null
        setMenuOn(on)
        // Le pôle s'édite dès qu'il est sélectionné : ici, seulement son menu.
        select(on?.kind === "grade" ? on : null)
      }}
      className={cn(
        "relative h-[calc(100dvh-15rem)] min-h-[440px] touch-none overflow-clip rounded-3xl bg-background outline-none select-none",
        panning ? "cursor-grabbing" : "cursor-grab"
      )}
      style={{
        backgroundImage: "radial-gradient(color-mix(in oklab, var(--foreground) 14%, transparent) 1px, transparent 1.5px)",
        backgroundSize: `${24 * view.zoom}px ${24 * view.zoom}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`, width: layout.width, height: layout.height, visibility: camera ? undefined : "hidden" }}
      >
        {layout.poles.map((box) => (
          <section
            key={box.id}
            data-pole={box.poleId}
            data-held={box.roots.some(held) || undefined}
            onPointerDown={startDrag({ cards: [...new Set(box.roots.flatMap(props.family))] })}
            className={cn("absolute top-0 left-0 cursor-grab rounded-3xl", drag?.cards && !slots ? "" : MOVE, (drag?.pole === box.poleId || selected?.id === box.poleId) && "ring-2 ring-primary dark:ring-ring")}
            style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, backgroundColor: tint(poleOf.get(box.poleId)?.color ?? "gray", 14) }}
          >
            {poleTitle(box.poleId)}
            {box.id.endsWith("-empty") && <p className="px-5 text-muted-foreground">{labels.emptyPole}</p>}
          </section>
        ))}
        <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width={layout.width} height={layout.height}>
          {layout.wires.map((w) => (
            <path
              key={w.id}
              d={w.d}
              fill="none"
              className={cn("stroke-foreground/20", (!drag?.cards || slots) && "transition-[d] duration-200 ease-out motion-reduce:transition-none")}
              style={{ d: `path("${w.d}")` }}
              strokeWidth={2}
            />
          ))}
        </svg>
        {slots && layout.cards.filter((c) => held(c.id)).map((c) => (
          <div
            key={`slot-${c.id}`}
            aria-hidden
            className="absolute top-0 left-0 animate-in rounded-2xl border-2 border-dashed border-primary/60 bg-primary/5 duration-150 fade-in-0 motion-reduce:animate-none dark:border-ring"
            style={{ transform: `translate(${c.x}px, ${c.y}px)`, width: c.w, height: c.h }}
          />
        ))}
        {layout.cards.map((c) => float(c, still.cards, c.id)).map((c) => (
          <div
            key={c.id}
            aria-hidden
            data-held={held(c.id) || undefined}
            className={cn("absolute top-0 left-0 animate-in rounded-2xl bg-card shadow-sm ring-1 ring-foreground/8 fade-in-0 motion-reduce:animate-none", motion(c.id), held(c.id) && "z-10 shadow-lg", held(c.id) && drag?.target && "opacity-50")}
            style={{ transform: `translate(${c.x}px, ${c.y}px)`, width: c.w, height: c.h }}
          />
        ))}
        {/* Une ligne par grade, à part des cartes : elle glisse d'une carte à l'autre. */}
        {layout.rows.map((r) => float(r, still.rows, r.ladder)).sort((a, b) => a.id.localeCompare(b.id)).map((r) => (
          <div key={r.id} data-held={held(r.ladder) || undefined} className={cn("absolute top-0 left-0", motion(r.ladder), held(r.ladder) && "z-10", held(r.ladder) && drag?.target && "opacity-50")} style={{ transform: `translate(${r.x}px, ${r.y}px)`, width: CHART.card }}>
            {gradeRow(grades.get(r.id) as HierarchyGrade, r.follows)}
          </div>
        ))}
      </div>

      {camera && overlay()}
      {adding === "here" && (
        <div data-tools className="absolute top-0 left-0" style={{ translate: `${at(spot.x + CHART.card / 2, 0).x}px ${at(0, spot.y + CHART.row / 2).y}px` }}>
          {chooseRole("here", <span className="block size-0" />)}
        </div>
      )}

      <div data-tools className={cn(PANEL, "absolute top-3 left-3 z-20")}>
        {chooseRole("root", (
          <Button type="button" variant="ghost" size="sm" disabled={full} title={labels.full}>
            <AddIcon data-icon="inline-start" />
            {labels.addGrade}
          </Button>
        ))}
        <Button type="button" variant="ghost" size="sm" disabled={!createPole} onClick={() => createPole && select({ kind: "pole", id: createPole(null) })}>
          <PaletteSwatchIcon data-icon="inline-start" />
          {labels.addPole}
        </Button>
        {manyRoles("teamRoles", (
          <Button type="button" variant="ghost" size="sm" aria-label={labels.teamRoles}>
            <UsersIcon data-icon="inline-start" />
            <span className="@max-[640px]/kit:hidden">{labels.teamRoles}</span>
            {count(props.teamRoles)}
          </Button>
        ), labels.teamRolesHint, { roles: props.commonChoices(null), selected: props.teamRoles, onSelect: (id) => props.onTeamRoles(toggled(props.teamRoles, id)) })}
      </div>
      <div data-tools className={cn(PANEL, "absolute top-3 right-3 z-20")}>
        <Tool icon={UndoIcon} label={labels.undo} disabled={!props.onUndo} onClick={props.onUndo} />
        <Tool icon={RedoIcon} label={labels.redo} disabled={!props.onRedo} onClick={props.onRedo} />
        <span className="contents @max-[640px]/kit:hidden">
          <Tool icon={ZoomOutIcon} label={labels.zoomOut} onClick={() => zoomBy(0.8)} />
          <Tool icon={ZoomInIcon} label={labels.zoomIn} onClick={() => zoomBy(1.25)} />
        </span>
        <span className="contents @max-[640px]/kit:hidden">
          <Tool icon={TidyIcon} label={labels.tidy} disabled={!props.onTidy} onClick={props.onTidy} />
        </span>
        <Tool icon={FitIcon} label={labels.fit} onClick={() => setCamera(fitted(0))} />
      </div>

      {drag && (drag.id || drag.hint) &&
        createPortal(
          <div
            className="pointer-events-none fixed z-50 flex max-w-72 flex-col rounded-2xl bg-popover px-4 py-2.5 text-popover-foreground shadow-xl ring-1 ring-foreground/10"
            style={{ left: Math.min(drag.x + 14, window.innerWidth - 300), top: drag.y + (drag.cards ? 40 : 14) }}
          >
            {drag.id && <span className="truncate font-medium">{grades.get(drag.id)?.name}</span>}
            {drag.hint && <span role="status" className="text-sm font-medium">{drag.hint}</span>}
          </div>,
          document.body
        )}
    </div>
    </ContextMenuTrigger>
    <ContextMenuContent
      // Au-dessus de la barre d'enregistrement.
      className="z-[10000] w-64"
      onCloseAutoFocus={(e) => {
        e.preventDefault()
        focusCanvas()
        after.current?.()
        after.current = null
      }}
    >
      {contextMenu()}
    </ContextMenuContent>
    </ContextMenu>
  )
}

/** Remplace le rôle d'un grade sans le déplacer. */
function RoleSwap({ open, onOpenChange, label, roles, onSelect, onClosed }: { open: boolean; onOpenChange: (open: boolean) => void; label: string; roles: Role[]; onSelect: (id: string) => void; onClosed: () => void }) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm">{label}</Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 p-0"
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          onClosed()
        }}
      >
        <RoleChoice roles={roles} onSelect={(id) => { onOpenChange(false); onSelect(id) }} />
      </PopoverContent>
    </Popover>
  )
}

/** Le nom du pôle, modifiable sur place : Entrée ou un clic ailleurs valide. */
function PoleName({ name, label, color, onCommit, onDone }: { name: string; label: string; color: string; onCommit: (name: string) => void; onDone: () => void }) {
  const [draft, setDraft] = useState(name)
  const input = useRef<HTMLInputElement>(null)
  // Sans défilement : c'est la carte qui se déplace, pas la page.
  useEffect(() => input.current?.focus({ preventScroll: true }), [])
  const commit = () => draft.trim() && draft.trim() !== name && onCommit(draft.trim())
  return (
    <input
      ref={input}
      aria-label={label}
      value={draft}
      maxLength={45}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          commit()
          onDone()
        } else if (e.key === "Escape") {
          setDraft(name)
          onDone()
        }
      }}
      className="block h-13 w-full cursor-text bg-transparent px-5 font-medium outline-none select-text"
      style={{ color }}
    />
  )
}
