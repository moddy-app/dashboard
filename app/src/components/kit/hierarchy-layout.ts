// Placement de l'organigramme : les progressions en cartes, en colonnes de
// gauche à droite, et un rectangle derrière chaque branche d'un pôle. Dès qu'une
// carte a une position choisie, le placement est libre. Le bot dessine la même
// carte (`core/staff/chart.py`) : changer les deux ensemble.

export interface LayoutLadder {
  id: string
  poleId: string | null
  managerId: string | null
  grades: { id: string }[]
  /** Position choisie à la main. */
  x?: number | null
  y?: number | null
}

export const CHART = { card: 272, row: 56, column: 316, gap: 16, poleTop: 52, pad: 20 } as const

export interface Box { id: string; x: number; y: number; w: number; h: number }
/** `roots` : les progressions en tête du rectangle, qui emmènent le reste. */
export interface PoleBox extends Box { poleId: string; roots: string[] }
export interface RowBox { id: string; x: number; y: number; ladder: string; follows: boolean }
export interface Wire { id: string; d: string }

interface Group { poleId: string | null; ladders: LayoutLadder[] }

export interface Layout {
  cards: Box[]
  rows: RowBox[]
  wires: Wire[]
  poles: PoleBox[]
  x: number
  y: number
  width: number
  height: number
}

export const isFree = (ladders: Pick<LayoutLadder, "x" | "y">[]) => ladders.some((l) => typeof l.x === "number" && typeof l.y === "number")

export function layoutHierarchy(ladders: LayoutLadder[], poleIds: string[]): Layout {
  return isFree(ladders) ? freeLayout(ladders, poleIds) : autoLayout(ladders, poleIds)
}

function autoLayout(ladders: LayoutLadder[], poleIds: string[]): Layout {
  const cards: Box[] = []
  const rows: RowBox[] = []
  const wires: Wire[] = []
  const poles: PoleBox[] = []
  const known = new Set(ladders.flatMap((l) => l.grades.map((g) => g.id)))
  const childrenOf = (gradeId: string) => ladders.filter((l) => l.managerId === gradeId)
  const done = new Set<string>()
  let right = 0

  /** Les branches voisines d'un même pôle partagent un rectangle. */
  const group = (list: LayoutLadder[]): Group[] => {
    const out: Group[] = []
    for (const ladder of list) {
      const same = out.find((g) => g.poleId === ladder.poleId)
      if (same) same.ladders.push(ladder)
      else out.push({ poleId: ladder.poleId, ladders: [ladder] })
    }
    return out
  }
  const boxed = (g: Group, parent: string | null) => g.poleId !== null && g.poleId !== parent
  const own = (l: LayoutLadder) => l.grades.length * CHART.row

  const groupsHeight = (groups: Group[], parent: string | null): number =>
    groups.reduce((sum, g, i) => {
      const inner = g.ladders.reduce((s, l, j) => s + height(l) + (j ? CHART.gap : 0), 0)
      return sum + inner + (boxed(g, parent) ? CHART.poleTop + CHART.pad : 0) + (i ? CHART.gap : 0)
    }, 0)
  const kids = (l: LayoutLadder) => group(l.grades.flatMap((g) => childrenOf(g.id)))
  const height = (l: LayoutLadder): number => Math.max(own(l), groupsHeight(kids(l), l.poleId))

  const wire = (id: string, x1: number, y1: number, x2: number, y2: number) => {
    const m = (x1 + x2) / 2
    wires.push({ id, d: `M ${x1} ${y1} C ${m} ${y1} ${m} ${y2} ${x2} ${y2}` })
  }

  const placeGroups = (groups: Group[], x: number, top: number, parent: string | null, from: Map<string, number>) => {
    let y = top
    for (const g of groups) {
      const start = y
      const isBox = boxed(g, parent)
      if (isBox) y += CHART.poleTop
      g.ladders.forEach((ladder, i) => {
        if (i) y += CHART.gap
        place(ladder, x, y, from.get(ladder.managerId ?? ""))
        y += height(ladder)
      })
      if (isBox) {
        y += CHART.pad
        poles.push({ id: `${g.poleId}-${g.ladders[0].id}`, poleId: g.poleId as string, x: x - CHART.pad, y: start, w: 0, h: y - start, roots: g.ladders.map((l) => l.id) })
      }
      y += CHART.gap
    }
  }

  const place = (ladder: LayoutLadder, x: number, top: number, fromY?: number) => {
    if (done.has(ladder.id)) return
    done.add(ladder.id)
    const total = height(ladder)
    const y = top + (total - own(ladder)) / 2
    right = Math.max(right, x + CHART.card)
    cards.push({ id: ladder.id, x, y, w: CHART.card, h: own(ladder) })
    ladder.grades.forEach((g, i) => rows.push({ id: g.id, x, y: y + i * CHART.row, ladder: ladder.id, follows: i > 0 }))
    if (fromY !== undefined) wire(ladder.id, x - CHART.column + CHART.card, fromY, x, y + own(ladder) / 2)
    const groups = kids(ladder)
    const from = new Map(ladder.grades.map((g, i) => [g.id, y + i * CHART.row + CHART.row / 2]))
    placeGroups(groups, x + CHART.column, top + (total - groupsHeight(groups, ladder.poleId)) / 2, ladder.poleId, from)
  }

  const roots = ladders.filter((l) => !l.managerId || !known.has(l.managerId))
  const groups = group(roots)
  let height_ = groupsHeight(groups, null)
  // Un pôle sans branche à la racine garde la marge du titre.
  const inset = groups.some((g) => boxed(g, null)) ? CHART.pad : 0
  placeGroups(groups, inset, 0, null, new Map())

  for (const poleId of poleIds) {
    if (ladders.some((l) => l.poleId === poleId)) continue
    const y = height_ ? height_ + CHART.gap : 0
    poles.push({ id: `${poleId}-empty`, poleId, x: 0, y, w: 0, h: CHART.poleTop + CHART.row, roots: [] })
    height_ = y + CHART.poleTop + CHART.row
    right = Math.max(right, CHART.card + CHART.pad)
  }

  // Tous les rectangles finissent au même bord.
  const edge = right + CHART.pad
  for (const pole of poles) pole.w = edge - pole.x
  return { cards, rows, wires, poles, x: 0, y: 0, width: poles.length ? edge : right, height: height_ }
}

const overlaps = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

/** Placement libre : chaque carte à sa position, les nouvelles près de leur responsable. */
function freeLayout(ladders: LayoutLadder[], poleIds: string[]): Layout {
  const placed = new Map<string, Box>()
  const height = (l: LayoutLadder) => l.grades.length * CHART.row
  for (const l of ladders) {
    if (typeof l.x === "number" && typeof l.y === "number") placed.set(l.id, { id: l.id, x: l.x, y: l.y, w: CHART.card, h: height(l) })
  }
  const owner = new Map(ladders.flatMap((l) => l.grades.map((g, i) => [g.id, { ladder: l, index: i }] as const)))
  const parentOf = (l: LayoutLadder) => (l.managerId ? owner.get(l.managerId)?.ladder : undefined)

  let waiting = ladders.filter((l) => !placed.has(l.id))
  while (waiting.length) {
    // D'abord celles dont le responsable est placé ; une branche seule, sous les autres.
    const next = waiting.find((l) => { const p = parentOf(l); return !p || placed.has(p.id) }) ?? waiting[0]
    const parent = parentOf(next) && placed.get((parentOf(next) as LayoutLadder).id)
    const all = [...placed.values()]
    const box: Box = {
      id: next.id,
      x: parent ? parent.x + CHART.column : Math.min(...all.map((b) => b.x)),
      y: parent ? parent.y : Math.max(...all.map((b) => b.y + b.h)) + CHART.pad * 3,
      w: CHART.card,
      h: height(next),
    }
    for (let hit; (hit = all.find((b) => overlaps(box, b, CHART.gap - 1))); ) box.y = hit.y + hit.h + CHART.gap
    placed.set(next.id, box)
    waiting = waiting.filter((l) => l !== next)
  }

  const cards = ladders.map((l) => placed.get(l.id) as Box)
  const rows = ladders.flatMap((l) => {
    const box = placed.get(l.id) as Box
    return l.grades.map((g, i) => ({ id: g.id, x: box.x, y: box.y + i * CHART.row, ladder: l.id, follows: i > 0 }))
  })

  const wires = ladders.flatMap((l): Wire[] => {
    const from = l.managerId ? owner.get(l.managerId) : undefined
    if (!from || from.ladder === l) return []
    const a = placed.get(from.ladder.id) as Box
    const b = placed.get(l.id) as Box
    const y1 = a.y + from.index * CHART.row + CHART.row / 2
    const y2 = b.y + b.h / 2
    if (b.x < a.x + a.w && a.x < b.x + b.w) {
      // L'une sous l'autre : le trait part du bord de la carte.
      const down = b.y > a.y
      const top = down ? a.y + a.h : a.y
      const end = down ? b.y : b.y + b.h
      const m = (top + end) / 2
      const x1 = a.x + a.w / 2, x2 = b.x + b.w / 2
      return [{ id: l.id, d: `M ${x1} ${top} C ${x1} ${m} ${x2} ${m} ${x2} ${end}` }]
    }
    const right = b.x >= a.x + a.w
    const x1 = right ? a.x + a.w : a.x
    const x2 = right ? b.x : b.x + b.w
    const m = (x1 + x2) / 2
    return [{ id: l.id, d: `M ${x1} ${y1} C ${m} ${y1} ${m} ${y2} ${x2} ${y2}` }]
  })

  // Un rectangle par branche d'un pôle : ses cartes, et les pôles qu'elle contient.
  const poles: PoleBox[] = []
  const seen = new Set<string>()
  const surround = (roots: LayoutLadder[], poleId: string): PoleBox => {
    const inside: Box[] = []
    const at = poles.length
    poles.push({ id: "", poleId, x: 0, y: 0, w: 0, h: 0, roots: roots.map((l) => l.id) })
    const visit = (l: LayoutLadder) => {
      if (seen.has(l.id)) return
      seen.add(l.id)
      inside.push(placed.get(l.id) as Box)
      const own = new Set(l.grades.map((g) => g.id))
      const under = ladders.filter((k) => k.managerId !== null && own.has(k.managerId) && !seen.has(k.id))
      under.filter((k) => k.poleId === poleId).forEach(visit)
      for (const other of new Set(under.map((k) => k.poleId))) {
        if (other && other !== poleId) inside.push(surround(under.filter((k) => k.poleId === other), other))
      }
    }
    roots.forEach(visit)
    const x = Math.min(...inside.map((b) => b.x)) - CHART.pad
    const y = Math.min(...inside.map((b) => b.y)) - CHART.poleTop
    const w = Math.max(...inside.map((b) => b.x + b.w)) + CHART.pad - x
    const h = Math.max(...inside.map((b) => b.y + b.h)) + CHART.pad - y
    poles[at] = { id: `${poleId}-${roots[0].id}`, poleId, x, y, w, h, roots: roots.map((l) => l.id) }
    return poles[at]
  }
  const starts = ladders.filter((l) => l.poleId && parentOf(l)?.poleId !== l.poleId)
  // Les pôles contenus dans un autre sont dessinés avec lui, juste après.
  const depth = (l: LayoutLadder): number => {
    let level = 0
    for (let p = parentOf(l); p && level < 50; p = parentOf(p)) level++
    return level
  }
  for (const l of [...starts].sort((a, b) => depth(a) - depth(b))) {
    if (seen.has(l.id)) continue
    const parent = parentOf(l)
    surround(starts.filter((k) => k.poleId === l.poleId && parentOf(k) === parent && !seen.has(k.id)), l.poleId as string)
  }

  const boxes = [...cards, ...poles]
  const x = Math.min(...boxes.map((b) => b.x))
  let bottom = Math.max(...boxes.map((b) => b.y + b.h))
  let right = Math.max(...boxes.map((b) => b.x + b.w))
  const y = Math.min(...boxes.map((b) => b.y))
  for (const poleId of poleIds) {
    if (ladders.some((l) => l.poleId === poleId)) continue
    poles.push({ id: `${poleId}-empty`, poleId, x, y: bottom + CHART.gap, w: CHART.card + 2 * CHART.pad, h: CHART.poleTop + CHART.row, roots: [] })
    bottom += CHART.gap + CHART.poleTop + CHART.row
    right = Math.max(right, x + CHART.card + 2 * CHART.pad)
  }
  return { cards, rows, wires, poles, x, y, width: right - x, height: bottom - y }
}
