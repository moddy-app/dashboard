import type { Location } from "react-router-dom"

/**
 * Onglets du dashboard, comme ceux d'un navigateur : chaque onglet garde sa page
 * ouverte. Ce module ne contient que les règles, sans React.
 *
 * Chaque serveur a ses propres onglets (`scope`) : une page ne peut pas vivre
 * sans les salons, les rôles et les modules de son serveur.
 */
export interface WorkspaceTab {
  id: string
  location: Location
}

interface TabSet {
  tabs: WorkspaceTab[]
  active: string
}

export interface TabsState {
  /** Dernière position du routeur prise en compte. */
  seen: Location
  /** Onglet de chaque entrée d'historique : « Précédent » y revient. */
  keys: Record<string, string>
  scopes: Record<string, TabSet>
}

export const MAX_TABS = 12
const STORAGE_KEY = "moddy_tabs"

export function scopeOf(pathname: string): string {
  if (pathname.startsWith("/staff")) return "staff"
  return pathname.match(/^\/servers\/(\d+)/)?.[1] ?? "home"
}

/** Page d'un nouvel onglet. */
export function homePath(scope: string): string {
  if (scope === "staff") return "/staff"
  return scope === "home" ? "/" : `/servers/${scope}`
}

export const pathOf = (l: Pick<Location, "pathname" | "search" | "hash">) => `${l.pathname}${l.search}${l.hash}`

export function toLocation(path: string): Location {
  const url = new URL(path, "http://x")
  return { pathname: url.pathname, search: url.search, hash: url.hash, state: null, key: "default" }
}

export const newId = () => Math.random().toString(36).slice(2, 10)

const namedTab = (l: Location) => (l.state as { tab?: string } | null)?.tab

/**
 * Onglet qu'une navigation vise : celui qu'elle nomme, celui qui avait cette
 * entrée d'historique, celui où la page est déjà ouverte, sinon l'onglet actif.
 * `null` = il en faut un nouveau. Une page n'est donc jamais ouverte deux fois,
 * ce qui ferait deux brouillons de la même configuration.
 */
export function targetTab(state: TabsState | null, location: Location): WorkspaceTab | null {
  const scope = scopeOf(location.pathname)
  const set = state?.scopes[scope]
  if (!state || !set) return null
  const named = namedTab(location)
  const byId = set.tabs.find((t) => t.id === (named ?? state.keys[location.key]))
  if (byId) return byId

  const inside = scopeOf(state.seen.pathname) === scope && state.seen !== location
  // Onglet nommé mais absent : il vient d'être demandé, ou « Précédent » le rouvre.
  if (named && inside) return null
  const active = set.tabs.find((t) => t.id === set.active) ?? null
  if (inside && active?.location.pathname === location.pathname) return active
  const isHome = location.pathname === homePath(scope)
  const open = set.tabs.find((t) => t.location.pathname === location.pathname && (!inside || !isHome))
  return open ?? (inside ? active : null)
}

/** Le routeur a bougé : on met l'onglet visé à jour et on l'affiche. */
export function land(state: TabsState | null, location: Location): TabsState {
  const base = state ?? { seen: location, keys: {}, scopes: {} }
  const scope = scopeOf(location.pathname)
  const set = base.scopes[scope] ?? { tabs: [], active: "" }
  const target = targetTab(state, location)
  const id = target?.id ?? namedTab(location) ?? newId()
  const tabs = target
    ? set.tabs.map((t) => (t.id === id ? { id, location } : t))
    : [...set.tabs, { id, location }]
  return {
    seen: location,
    keys: { ...base.keys, [location.key]: id },
    scopes: { ...base.scopes, [scope]: { tabs, active: id } },
  }
}

export function restoreTabs(location: Location): TabsState {
  const scopes: TabsState["scopes"] = {}
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, { id: string; path: string }[]>
    for (const [scope, tabs] of Object.entries(stored)) {
      const valid = tabs.filter((t) => typeof t.path === "string" && scopeOf(toLocation(t.path).pathname) === scope)
      if (valid.length > 0) {
        scopes[scope] = { tabs: valid.map((t) => ({ id: t.id, location: toLocation(t.path) })), active: valid[0].id }
      }
    }
  } catch {
    // Stockage indisponible ou illisible : on repart d'un seul onglet.
  }
  return land({ seen: location, keys: {}, scopes }, location)
}

export function storeTabs(state: TabsState) {
  try {
    const out = Object.fromEntries(
      Object.entries(state.scopes).map(([scope, set]) => [
        scope,
        set.tabs.map((t) => ({ id: t.id, path: pathOf(t.location) })),
      ])
    )
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(out))
  } catch {
    // Simple confort : sans stockage, les onglets ne survivent pas au rechargement.
  }
}

/** Remplace les onglets d'un serveur. */
export function withSet(state: TabsState, scope: string, change: (set: TabSet) => TabSet): TabsState {
  const set = state.scopes[scope]
  return set ? { ...state, scopes: { ...state.scopes, [scope]: change(set) } } : state
}

/** Ouvre une page dans un nouvel onglet, sans quitter la page en cours. */
export function addTab(state: TabsState, path: string): TabsState {
  const location = toLocation(path)
  return withSet(state, scopeOf(location.pathname), (set) =>
    set.tabs.length >= MAX_TABS || set.tabs.some((t) => t.location.pathname === location.pathname)
      ? set
      : { ...set, tabs: [...set.tabs, { id: newId(), location }] }
  )
}

/** Paramètres d'URL qui désignent l'élément édité : en changer abandonne le brouillon. */
const DRAFT_PARAMS = ["item", "message", "template"]

/** Une sous-page du même brouillon : rien n'est perdu, on laisse passer. */
export function keepsDraft(from: Location, to: Location): boolean {
  if (from.pathname !== to.pathname) return false
  const a = new URLSearchParams(from.search)
  const b = new URLSearchParams(to.search)
  return DRAFT_PARAMS.every((key) => a.get(key) === b.get(key))
}
