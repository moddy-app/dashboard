// Placement de l'organigramme : les progressions en cartes, en colonnes de
// gauche à droite, et un rectangle derrière chaque branche d'un pôle.

export interface LayoutLadder {
  id: string
  poleId: string | null
  managerId: string | null
  grades: { id: string }[]
}

export const CHART = { card: 272, row: 56, column: 316, gap: 16, poleTop: 52, pad: 20 } as const

export interface Box { id: string; x: number; y: number; w: number; h: number }
export interface PoleBox extends Box { poleId: string }
export interface RowBox { id: string; x: number; y: number; ladder: string; follows: boolean }
export interface Wire { id: string; d: string }

interface Group { poleId: string | null; ladders: LayoutLadder[] }

export function layoutHierarchy(ladders: LayoutLadder[], poleIds: string[]) {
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
        poles.push({ id: `${g.poleId}-${g.ladders[0].id}`, poleId: g.poleId as string, x: x - CHART.pad, y: start, w: 0, h: y - start })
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
    poles.push({ id: `${poleId}-empty`, poleId, x: 0, y, w: 0, h: CHART.poleTop + CHART.row })
    height_ = y + CHART.poleTop + CHART.row
    right = Math.max(right, CHART.card + CHART.pad)
  }

  // Tous les rectangles finissent au même bord.
  const edge = right + CHART.pad
  for (const pole of poles) pole.w = edge - pole.x
  return { cards, rows, wires, poles, width: poles.length ? edge : right, height: height_ }
}
