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

/**
 * `fixed` : ce qui garde sa place quand deux choses se gênent, le reste s'écarte.
 * `null` : aucune ne s'écarte (pendant qu'une carte est tenue).
 */
export function layoutHierarchy(ladders: LayoutLadder[], poleIds: string[], fixed: string[] | null = []): Layout {
  return isFree(ladders) ? freeLayout(ladders, poleIds, fixed) : autoLayout(ladders, poleIds)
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

const around = (boxes: Box[], id: string): Box => {
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return { id, x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

interface Frame { poleId: string; roots: string[]; members: string[]; box: Box }

/** Un rectangle par branche d'un pôle : ses cartes, et les pôles qu'elle contient. */
function framesOf(ladders: LayoutLadder[], placed: Map<string, Box>): Frame[] {
  const owner = new Map(ladders.flatMap((l) => l.grades.map((g) => [g.id, l] as const)))
  const parentOf = (l: LayoutLadder) => (l.managerId ? owner.get(l.managerId) : undefined)
  const frames: Frame[] = []
  const seen = new Set<string>()
  const surround = (roots: LayoutLadder[], poleId: string): Frame => {
    const inside: Box[] = []
    const frame: Frame = { poleId, roots: roots.map((l) => l.id), members: [], box: { id: `${poleId}-${roots[0].id}`, x: 0, y: 0, w: 0, h: 0 } }
    frames.push(frame)
    const visit = (l: LayoutLadder) => {
      if (seen.has(l.id)) return
      seen.add(l.id)
      frame.members.push(l.id)
      inside.push(placed.get(l.id) as Box)
      const under = ladders.filter((k) => parentOf(k) === l && !seen.has(k.id))
      under.filter((k) => k.poleId === poleId).forEach(visit)
      for (const other of new Set(under.map((k) => k.poleId))) {
        if (!other || other === poleId) continue
        const nested = surround(under.filter((k) => k.poleId === other), other)
        inside.push(nested.box)
        frame.members.push(...nested.members)
      }
    }
    roots.forEach(visit)
    const b = around(inside, frame.box.id)
    frame.box = { id: b.id, x: b.x - CHART.pad, y: b.y - CHART.poleTop, w: b.w + 2 * CHART.pad, h: b.h + CHART.poleTop + CHART.pad }
    return frame
  }
  const depth = (l: LayoutLadder): number => {
    let level = 0
    for (let p = parentOf(l); p && level < 50; p = parentOf(p)) level++
    return level
  }
  const starts = ladders.filter((l) => l.poleId && parentOf(l)?.poleId !== l.poleId)
  // Les pôles contenus dans un autre sont dessinés avec lui, juste après.
  for (const l of [...starts].sort((a, b) => depth(a) - depth(b))) {
    if (seen.has(l.id)) continue
    surround(starts.filter((k) => k.poleId === l.poleId && parentOf(k) === parentOf(l) && !seen.has(k.id)), l.poleId as string)
  }
  return frames
}

/**
 * Rien ne se superpose : ce qui gêne monte ou descend, par blocs entiers (une
 * carte, ou un pôle avec tout son contenu), et pousse à son tour ses voisins.
 */
function spread(ladders: LayoutLadder[], placed: Map<string, Box>, fixed: string[]) {
  const way = new Map<string, 1 | -1>()
  for (let turn = 0; turn < 300; turn++) {
    const frames = framesOf(ladders, placed)
    const units = [...frames, ...ladders.map((l) => ({ members: [l.id], box: placed.get(l.id) as Box }))].map((u) => {
      const parent = frames
        .filter((f) => f !== u && f.members.length > u.members.length - ("roots" in u ? 0 : 1) && u.members.every((m) => f.members.includes(m)))
        .sort((a, b) => a.members.length - b.members.length)[0]
      return { ...u, parent, still: u.members.some((m) => fixed.includes(m)), way: way.get(u.members[0]) }
    })
    units.sort((a, b) => a.box.y - b.box.y)
    let hit = false
    search: for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        const [a, b] = [units[i], units[j]]
        if (a.parent !== b.parent || !overlaps(a.box, b.box, CHART.gap - 1)) continue
        // Celle du dessous s'écarte, sauf si elle est tenue ou si l'autre l'est déjà.
        const upper = !a.still && (b.still || (a.way !== undefined && b.way === undefined && a.way === -1))
        const [mover, other] = upper ? [a, b] : [b, a]
        const middle = mover.box.y + mover.box.h / 2 < other.box.y + other.box.h / 2 ? -1 : 1
        const direction = mover.way ?? other.way ?? (other.still ? middle : 1)
        const dy = direction === 1 ? other.box.y + other.box.h + CHART.gap - mover.box.y : other.box.y - CHART.gap - mover.box.h - mover.box.y
        for (const id of mover.members) {
          const box = placed.get(id) as Box
          placed.set(id, { ...box, y: box.y + dy })
          way.set(id, direction)
        }
        hit = true
        break search
      }
    }
    if (!hit) return
  }
}

/** Demi-colonne : une carte se met à côté d'une autre, ou centrée entre deux. */
const STEP = { x: CHART.column / 2, y: 36, magnet: 28 }

/**
 * Où tombent les cartes lâchées : calées sur la grille, alignées avec leurs
 * voisines, jamais perdues loin du reste. La première est celle qu'on tient.
 */
export function landing(ladders: LayoutLadder[], ids: string[], dx: number, dy: number): Map<string, { x: number; y: number }> {
  const cards = layoutHierarchy(ladders, [], null).cards
  const held = cards.filter((c) => ids.includes(c.id))
  const others = cards.filter((c) => !ids.includes(c.id))
  const head = cards.find((c) => c.id === ids[0])
  if (!head) return new Map()
  let [x, y] = [head.x + dx, head.y + dy]
  if (others.length) {
    const rest = around(others, "")
    const own = around(held, "")
    const within = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high)
    const [ox, oy] = [head.x - own.x, head.y - own.y]
    x = within(x, rest.x - own.w - STEP.x + ox, rest.x + rest.w + STEP.x + ox)
    y = within(y, rest.y - own.h - 4 * STEP.y + oy, rest.y + rest.h + 4 * STEP.y + oy)
  }
  x = Math.round(x / STEP.x) * STEP.x
  const lines = others.flatMap((c) => [c.y, c.y + c.h / 2 - head.h / 2, c.y + c.h - head.h])
  const line = lines.sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0]
  y = line !== undefined && Math.abs(line - y) <= STEP.magnet ? line : Math.round(y / STEP.y) * STEP.y
  const at = new Map(cards.map((c) => [c.id, ids.includes(c.id) ? { x: x + Math.round((c.x - head.x) / STEP.x) * STEP.x, y: c.y + y - head.y } : { x: Math.round(c.x / STEP.x) * STEP.x, y: c.y }]))
  const settled = layoutHierarchy(ladders.map((l) => ({ ...l, ...at.get(l.id) })), [], ids)
  return new Map(settled.cards.map((c) => [c.id, { x: Math.round(c.x), y: Math.round(c.y) }]))
}

/** Placement libre : chaque carte à sa position, les nouvelles près de leur responsable. */
function freeLayout(ladders: LayoutLadder[], poleIds: string[], fixed: string[] | null): Layout {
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

  if (fixed) spread(ladders, placed, fixed)
  const cards = ladders.map((l) => placed.get(l.id) as Box)
  const rows = ladders.flatMap((l) => {
    const box = placed.get(l.id) as Box
    return l.grades.map((g, i) => ({ id: g.id, x: box.x, y: box.y + i * CHART.row, ladder: l.id, follows: i > 0 }))
  })

  let detour = Infinity
  const wires = ladders.flatMap((l): Wire[] => {
    const from = l.managerId ? owner.get(l.managerId) : undefined
    if (!from || from.ladder === l) return []
    const a = placed.get(from.ladder.id) as Box
    const b = placed.get(l.id) as Box
    const y1 = a.y + from.index * CHART.row + CHART.row / 2
    const y2 = b.y + b.h / 2
    if (b.x < a.x + a.w && a.x < b.x + b.w) {
      // L'une sous l'autre : d'un bord à l'autre, ou par la gauche si le chemin
      // traverserait une carte ou le nom du pôle.
      const [left, wide] = [Math.min(a.x, b.x) + CHART.card / 2, Math.abs(a.x - b.x)]
      const between = cards.some((c) => c !== a && c !== b && c.x < left + wide && left < c.x + c.w && c.y > Math.min(a.y, b.y) && c.y < Math.max(a.y, b.y))
      if (a.x === b.x || between) {
        detour = Math.min(detour, Math.min(a.x, b.x) - 36)
        return [{ id: l.id, d: `M ${a.x} ${y1} C ${a.x - 44} ${y1} ${b.x - 44} ${y2} ${b.x} ${y2}` }]
      }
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

  const poles: PoleBox[] = framesOf(ladders, placed).map((f) => ({ ...f.box, poleId: f.poleId, roots: f.roots }))
  const boxes = [...cards, ...poles]
  const x = Math.min(detour, ...boxes.map((b) => b.x))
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
