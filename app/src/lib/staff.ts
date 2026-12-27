import { ApiError } from "@/lib/auth"
import { isFree, landing, layoutHierarchy } from "@/components/kit/hierarchy-layout"
import type { Role } from "@/types/api"
import type { RankKind, StaffConfig, StaffGrade, StaffLadder } from "@/types/staff"

export const STAFF_LIMITS = { poles: 10, ladders: 30, grades: 50, depth: 8, poleName: 45, common: 5 } as const

type Raw = Record<string, unknown>
const rec = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const id = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v))

export function normalizeStaffConfig(raw: unknown): StaffConfig {
  const r = rec(raw)
  const ranks = rec(r.ranks)
  const absences = rec(r.absences)
  return {
    poles: list(r.poles).map((p) => {
      const pole = rec(p)
      return { id: String(pole.id), name: String(pole.name ?? ""), color: typeof pole.color === "number" ? pole.color : null, role_ids: list(pole.role_ids).map(String) }
    }),
    ladders: list(r.ladders)
      .map((l) => {
        const ladder = rec(l)
        return {
          id: String(ladder.id),
          pole_id: id(ladder.pole_id),
          manager_grade_id: id(ladder.manager_grade_id),
          grades: list(ladder.grades).map((g) => ({ id: String(rec(g).id), role_id: String(rec(g).role_id) })),
          ...(typeof ladder.x === "number" && typeof ladder.y === "number" ? { x: ladder.x, y: ladder.y } : {}),
        }
      })
      .filter((l) => l.grades.length > 0),
    staff_role_ids: list(r.staff_role_ids).map(String),
    ranks: {
      enabled: ranks.enabled !== false,
      announce_channel_id: id(ranks.announce_channel_id),
      log_channel_id: id(ranks.log_channel_id),
      notify_member: ranks.notify_member !== false,
      reason_required: ranks.reason_required === true,
    },
    absences: {
      enabled: absences.enabled === true,
      channel_id: id(absences.channel_id),
      approval_required: absences.approval_required !== false,
      absent_role_id: id(absences.absent_role_id),
      max_days: typeof absences.max_days === "number" ? absences.max_days : 60,
      notify_managers: absences.notify_managers !== false,
    },
    ...(typeof r.state === "string" ? { state: r.state } : {}),
  }
}

export function newStaffId(prefix: "pl" | "l" | "g"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  return `${prefix}_${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`
}

export function findGrade(config: StaffConfig, gradeId: string) {
  for (const ladder of config.ladders) {
    const index = ladder.grades.findIndex((g) => g.id === gradeId)
    if (index >= 0) return { ladder, grade: ladder.grades[index], index }
  }
  return null
}

/** Ce que veut dire donner ce rôle à cette personne : promotion, rétrogradation ou nouveau poste. */
export function deduceRank(config: StaffConfig, posts: { ladder_id: string; grade_id: string }[], roleId: string) {
  for (const ladder of config.ladders) {
    const index = ladder.grades.findIndex((g) => g.role_id === roleId)
    if (index < 0) continue
    const current = posts.find((p) => p.ladder_id === ladder.id)
    const from = current && ladder.grades.findIndex((g) => g.id === current.grade_id)
    const kind: RankKind = from === undefined ? "add_post" : index < from ? "promote" : "demote"
    return { kind, ladderId: ladder.id, gradeId: ladder.grades[index].id, fromId: current?.grade_id }
  }
  return null
}

export const allGrades = (config: StaffConfig): StaffGrade[] => config.ladders.flatMap((l) => l.grades)

/** Progressions gérées par ce grade, directement ou non. */
export function laddersUnder(config: StaffConfig, gradeId: string, seen = new Set<string>()): StaffLadder[] {
  return config.ladders
    .filter((l) => l.manager_grade_id === gradeId && !seen.has(l.id))
    .flatMap((ladder) => {
      seen.add(ladder.id)
      return [ladder, ...ladder.grades.flatMap((g) => laddersUnder(config, g.id, seen))]
    })
}

export const gradesUnder = (config: StaffConfig, gradeId: string): Set<string> =>
  new Set(laddersUnder(config, gradeId).flatMap((l) => l.grades.map((g) => g.id)))

function depth(config: StaffConfig): number {
  const of = (ladder: StaffLadder, seen: Set<string>): number => {
    const parent = config.ladders.find((l) => l.grades.some((g) => g.id === ladder.manager_grade_id))
    if (!parent) return 1
    if (seen.has(parent.id)) return Infinity
    return 1 + of(parent, new Set([...seen, parent.id]))
  }
  return Math.max(0, ...config.ladders.map((l) => of(l, new Set([l.id]))))
}

/** Refus certain avant l'appel : boucle ou trop de niveaux. */
export function hierarchyProblem(config: StaffConfig): "staff_cycle" | "staff_too_deep" | null {
  const d = depth(config)
  return d === Infinity ? "staff_cycle" : d > STAFF_LIMITS.depth ? "staff_too_deep" : null
}

export const canDrop = (config: StaffConfig, gradeId: string, targetId: string): boolean =>
  gradeId !== targetId && !gradesUnder(config, gradeId).has(targetId)

/** La branche sous un grade suit son nouveau pôle. */
function paintPole(config: StaffConfig, gradeId: string, poleId: string | null, from: string | null): StaffConfig {
  const under = new Set(laddersUnder(config, gradeId).map((l) => l.id))
  return { ...config, ladders: config.ladders.map((l) => (under.has(l.id) && (l.pole_id === null || l.pole_id === from) ? { ...l, pole_id: poleId } : l)) }
}

/** Retire un grade de sa progression, sans toucher à ce qu'il gère. */
function detach(ladders: StaffLadder[], gradeId: string): StaffLadder[] {
  return ladders
    .map((l) => ({ ...l, grades: l.grades.filter((g) => g.id !== gradeId) }))
    .filter((l) => l.grades.length > 0)
}

export type DropMode = "child" | "above" | "below"

export function moveGrade(config: StaffConfig, gradeId: string, targetId: string, mode: DropMode): StaffConfig {
  const from = findGrade(config, gradeId)
  const target = findGrade(config, targetId)
  if (!from || !target || !canDrop(config, gradeId, targetId)) return config
  let ladders = detach(config.ladders, gradeId)
  const host = ladders.find((l) => l.grades.some((g) => g.id === targetId))
  if (!host) return config
  const pole = host.pole_id ?? from.ladder.pole_id
  if (mode === "child") {
    const ladder: StaffLadder = { id: newStaffId("l"), pole_id: pole, manager_grade_id: targetId, grades: [from.grade] }
    // Après la dernière branche déjà gérée par la cible : l'ordre d'affichage.
    const last = ladders.reduce((at, l, i) => (l.manager_grade_id === targetId ? i : at), ladders.length - 1)
    ladders = [...ladders.slice(0, last + 1), ladder, ...ladders.slice(last + 1)]
  } else {
    ladders = ladders.map((l) => {
      if (l.id !== host.id) return l
      const grades = [...l.grades]
      grades.splice(grades.findIndex((g) => g.id === targetId) + (mode === "below" ? 1 : 0), 0, from.grade)
      return { ...l, grades }
    })
  }
  return paintPole({ ...config, ladders }, gradeId, pole, from.ladder.pole_id)
}

/** Nouveau grade autour de `targetId`, ou en branche à part. Rend aussi son id. */
export function placeGrade(config: StaffConfig, roleId: string, place: { mode: DropMode; targetId: string } | null) {
  const next = addGrade(config, roleId, { managerId: null, poleId: null })
  const gradeId = next.ladders[next.ladders.length - 1].grades[0].id
  return { gradeId, config: place ? moveGrade(next, gradeId, place.targetId, place.mode) : next }
}

export const setGradeRole = (config: StaffConfig, gradeId: string, roleId: string): StaffConfig => ({
  ...config,
  ladders: config.ladders.map((l) => ({ ...l, grades: l.grades.map((g) => (g.id === gradeId ? { ...g, role_id: roleId } : g)) })),
})

/** Toute une progression, d'un geste : gérée par la cible, ou accolée à elle. */
export function moveLadder(config: StaffConfig, ladderId: string, targetId: string, mode: DropMode): StaffConfig {
  const moved = config.ladders.find((l) => l.id === ladderId)
  const host = findGrade(config, targetId)
  if (!moved || !host || !canDropLadder(config, ladderId, targetId)) return config
  const pole = host.ladder.pole_id ?? moved.pole_id
  if (mode === "child") {
    // La branche se range à côté de son nouveau responsable.
    const family = ladderFamily(config, ladderId)
    const last = unplaced({ ...moved, manager_grade_id: targetId })
    const rest = config.ladders.filter((l) => l !== moved).map((l) => (family.includes(l.id) ? unplaced(l) : l))
    return setPole({ ...config, ladders: [...rest, last] }, moved.grades[0].id, pole)
  }
  const at = host.index + (mode === "below" ? 1 : 0)
  const ladders = config.ladders
    .filter((l) => l !== moved)
    .map((l) => (l === host.ladder ? { ...l, grades: [...l.grades.slice(0, at), ...moved.grades, ...l.grades.slice(at)] } : l))
  return moved.grades.reduce((c, g) => paintPole(c, g.id, pole, moved.pole_id), { ...config, ladders })
}

export function canDropLadder(config: StaffConfig, ladderId: string, targetId: string): boolean {
  const own = config.ladders.find((l) => l.id === ladderId)?.grades ?? []
  return own.every((g) => canDrop(config, g.id, targetId))
}

/** Une progression et tout ce qui en dépend : elles se déplacent ensemble. */
export function ladderFamily(config: StaffConfig, ladderId: string): string[] {
  const ladder = config.ladders.find((l) => l.id === ladderId)
  return ladder ? [ladderId, ...ladder.grades.flatMap((g) => laddersUnder(config, g.id).map((l) => l.id))] : []
}

const unplaced = ({ id, pole_id, manager_grade_id, grades }: StaffLadder): StaffLadder => ({ id, pole_id, manager_grade_id, grades })

const cardsOf = (config: StaffConfig) => config.ladders.map((l) => ({ ...l, poleId: l.pole_id, managerId: l.manager_grade_id }))

const placeAt = (config: StaffConfig, at: Map<string, { x: number; y: number }>): StaffConfig => ({
  ...config,
  ladders: config.ladders.map((l) => ({ ...l, ...at.get(l.id) })),
})

export const placedByHand = (config: StaffConfig): boolean => isFree(config.ladders)

/** Fige la position de chaque carte : à partir de là, le placement est libre. */
export const freeze = (config: StaffConfig, fixed: string[] = []): StaffConfig =>
  placeAt(config, new Map(layoutHierarchy(cardsOf(config), [], fixed).cards.map((c) => [c.id, { x: Math.round(c.x), y: Math.round(c.y) }])))

/** Déplace des cartes : elles se calent sur la grille et les autres s'écartent. */
export const shiftLadders = (config: StaffConfig, ids: string[], dx: number, dy: number): StaffConfig =>
  placeAt(config, landing(cardsOf(config), ids, dx, dy))

export function putGrade(config: StaffConfig, gradeId: string, point: { x: number; y: number }): StaffConfig {
  const id = findGrade(config, gradeId)?.ladder.id
  const card = layoutHierarchy(cardsOf(config), []).cards.find((c) => c.id === id)
  return card ? shiftLadders(config, [card.id], point.x - card.x, point.y - card.y) : config
}

/** Retour au placement automatique. */
export const tidy = (config: StaffConfig): StaffConfig => ({ ...config, ladders: config.ladders.map(unplaced) })

/** Après un changement en placement libre : ce qui a changé garde sa place, le reste s'écarte. */
export function settle(previous: StaffConfig, next: StaffConfig): StaffConfig {
  if (!isFree(next.ladders)) return next
  const before = new Map(previous.ladders.map((l) => [l.id, l]))
  const changed = next.ladders.filter((l) => {
    const old = before.get(l.id)
    return !old || old.grades.length !== l.grades.length || old.pole_id !== l.pole_id || old.x !== l.x || old.y !== l.y
  })
  return freeze(next, changed.length < next.ladders.length ? changed.map((l) => l.id) : [])
}

/**
 * Ajoute un grade dans un pôle, à sa place dans l'ordre des rôles Discord :
 * juste au-dessus du premier rôle plus bas que lui, sinon tout en bas.
 */
export function addToPole(config: StaffConfig, poleId: string, roleId: string, position: (roleId: string) => number): StaffConfig {
  const grades = config.ladders.filter((l) => l.pole_id === poleId).flatMap((l) => l.grades)
  if (!grades.length) return addGrade(config, roleId, { managerId: null, poleId })
  const height = position(roleId)
  const sorted = [...grades].sort((a, b) => position(b.role_id) - position(a.role_id))
  const lower = sorted.find((g) => position(g.role_id) < height)
  return placeGrade(config, roleId, lower ? { mode: "above", targetId: lower.id } : { mode: "below", targetId: sorted[sorted.length - 1].id }).config
}

/** Remet chaque progression d'un pôle dans l'ordre des rôles Discord. */
export const sortPole = (config: StaffConfig, poleId: string, position: (roleId: string) => number): StaffConfig => ({
  ...config,
  ladders: config.ladders.map((l) =>
    l.pole_id === poleId ? { ...l, grades: [...l.grades].sort((a, b) => position(b.role_id) - position(a.role_id)) } : l
  ),
})

/** Un grade seul qui rejoint un pôle prend sa place dans l'ordre ; une branche reste entière. */
export function joinPole(config: StaffConfig, gradeId: string, poleId: string | null, position: (roleId: string) => number): StaffConfig {
  const found = findGrade(config, gradeId)
  const alone = found && found.ladder.grades.length === 1 && !found.ladder.manager_grade_id && !config.ladders.some((l) => l.manager_grade_id === gradeId)
  const joins = poleId && config.ladders.some((l) => l.pole_id === poleId && l !== found?.ladder)
  if (!found || !alone || !joins) return setPole(config, gradeId, poleId)
  const added = addToPole({ ...config, ladders: config.ladders.filter((l) => l !== found.ladder) }, poleId, found.grade.role_id, position)
  // Même identifiant : l'historique et la sélection le suivent.
  return {
    ...added,
    ladders: added.ladders.map((l) => ({ ...l, grades: l.grades.map((g) => (g.role_id === found.grade.role_id ? found.grade : g)) })),
  }
}

/** Une branche à part, gérée par `managerId` ; un grade seul quitte sa progression. */
export function setManager(config: StaffConfig, gradeId: string, managerId: string | null): StaffConfig {
  if (managerId) return moveGrade(config, gradeId, managerId, "child")
  const from = findGrade(config, gradeId)
  if (!from) return config
  const ladder = { id: newStaffId("l"), pole_id: from.ladder.pole_id, manager_grade_id: null, grades: [from.grade] }
  return { ...config, ladders: [...detach(config.ladders, gradeId), ladder] }
}

export function shiftGrade(config: StaffConfig, gradeId: string, step: -1 | 1): StaffConfig {
  const found = findGrade(config, gradeId)
  const target = found?.ladder.grades[found.index + step]
  return target ? moveGrade(config, gradeId, target.id, step < 0 ? "above" : "below") : config
}

/** Change le pôle de la progression du grade et de tout ce qu'elle gère. */
export function setPole(config: StaffConfig, gradeId: string, poleId: string | null): StaffConfig {
  const found = findGrade(config, gradeId)
  if (!found) return config
  const painted = paintPole(config, gradeId, poleId, found.ladder.pole_id)
  const inLadder = found.ladder.grades.reduce((c, g) => paintPole(c, g.id, poleId, found.ladder.pole_id), painted)
  return { ...inLadder, ladders: inLadder.ladders.map((l) => (l.id === found.ladder.id ? { ...l, pole_id: poleId } : l)) }
}

export function removeGrade(config: StaffConfig, gradeId: string): StaffConfig {
  const found = findGrade(config, gradeId)
  if (!found) return config
  // Ce qu'il gérait passe au grade voisin, sinon à son propre responsable.
  const heir = found.ladder.grades[found.index - 1]?.id ?? found.ladder.grades[found.index + 1]?.id ?? found.ladder.manager_grade_id
  return {
    ...config,
    ladders: detach(config.ladders, gradeId).map((l) => (l.manager_grade_id === gradeId ? { ...l, manager_grade_id: heir } : l)),
  }
}

export function addGrade(
  config: StaffConfig,
  roleId: string,
  place: { after: string } | { managerId: string | null; poleId: string | null }
): StaffConfig {
  const grade = { id: newStaffId("g"), role_id: roleId }
  if ("after" in place) {
    return {
      ...config,
      ladders: config.ladders.map((l) => {
        const at = l.grades.findIndex((g) => g.id === place.after)
        if (at < 0) return l
        const grades = [...l.grades]
        grades.splice(at + 1, 0, grade)
        return { ...l, grades }
      }),
    }
  }
  const ladder = { id: newStaffId("l"), pole_id: place.poleId, manager_grade_id: place.managerId, grades: [grade] }
  return { ...config, ladders: [...config.ladders, ladder] }
}

export function removePole(config: StaffConfig, poleId: string): StaffConfig {
  return {
    ...config,
    poles: config.poles.filter((p) => p.id !== poleId),
    ladders: config.ladders.map((l) => (l.pole_id === poleId ? { ...l, pole_id: null } : l)),
  }
}

/** Un point de départ avec les rôles du serveur, à ajuster avant d'enregistrer. */
export function exampleHierarchy(config: StaffConfig, roles: Role[], guildId: string, poleName: string): StaffConfig {
  const usable = roles.filter((r) => r.id !== guildId && !r.managed).sort((a, b) => b.position - a.position)
  const staffish = usable.filter((r) => /admin|fondat|owner|gérant|respons|modé|mod\b|staff|helper|support|anim/i.test(r.name))
  const [top, ...rest] = (staffish.length >= 2 ? staffish : usable).slice(0, 4)
  if (!top) return config
  const pole = { id: newStaffId("pl"), name: poleName, color: 0x22a566, role_ids: [] }
  let next = addGrade(config, top.id, { managerId: null, poleId: null })
  const root = next.ladders[next.ladders.length - 1].grades[0].id
  if (!rest.length) return next
  next = addGrade({ ...next, poles: [...next.poles, pole] }, rest[0].id, { managerId: root, poleId: pole.id })
  for (const role of rest.slice(1)) {
    const ladder = next.ladders[next.ladders.length - 1]
    next = addGrade(next, role.id, { after: ladder.grades[ladder.grades.length - 1].id })
  }
  return next
}

/** Code d'un refus, quelle que soit la forme de la réponse. */
export function errorCode(e: unknown): string {
  if (!(e instanceof ApiError)) return "unavailable"
  const detail = e.detail as { code?: unknown } | undefined
  const code = detail?.code ?? (e as { body?: { code?: unknown } | null }).body?.code
  return typeof code === "string" ? code : e.message
}

/** Rôles cités par un refus (`staff_role_above_you`). */
export function errorRoleIds(e: unknown): string[] {
  const ids = e instanceof ApiError ? (e as { body?: { role_ids?: unknown } | null }).body?.role_ids : undefined
  return Array.isArray(ids) ? ids.map(String) : []
}
