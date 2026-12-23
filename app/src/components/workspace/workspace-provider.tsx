import { useCallback, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react"
import { matchRoutes, useBlocker, useLocation, useNavigate } from "react-router-dom"

import { WorkspaceContext, type Workspace } from "@/contexts/WorkspaceContext"
import { dashboardRoutes } from "@/dashboard-routes"
import {
  MAX_TABS,
  addTab,
  keepsDraft,
  land,
  newId,
  pathOf,
  restoreTabs,
  scopeOf,
  storeTabs,
  targetTab,
  toLocation,
  withSet,
} from "@/lib/workspace-tabs"

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [stored, setState] = useState(() => restoreTabs(location))
  const [dirty, setDirtySet] = useState<ReadonlySet<string>>(new Set())
  const [trails, setTrails] = useState<Workspace["trails"]>({})
  const [alert, setAlert] = useState<Workspace["alert"]>(null)

  // Suit le routeur pendant le rendu : l'onglet n'a jamais une page de retard.
  let state = stored
  if (state.seen !== location) {
    state = land(state, location)
    setState(state)
  }
  const scope = scopeOf(location.pathname)
  const { tabs, active: activeId } = state.scopes[scope]

  useEffect(() => storeTabs(stored), [stored])

  const go = useCallback(
    (tab: { id: string; location: Parameters<typeof pathOf>[0] }) =>
      navigate(pathOf(tab.location), { state: { tab: tab.id } }),
    [navigate]
  )

  // Changer d'onglet ne perd rien. Quitter la page d'un brouillon, ou le serveur
  // auquel il appartient, si : on retient alors la navigation.
  const blocker = useBlocker(({ nextLocation }) => {
    if (scopeOf(nextLocation.pathname) !== scope) return tabs.some((t) => dirty.has(t.id))
    const target = targetTab(state, nextLocation)
    return !!target && dirty.has(target.id) && !keepsDraft(target.location, nextLocation)
  })

  useEffect(() => {
    if (blocker.state !== "blocked") return
    const next = blocker.location
    const target = scopeOf(next.pathname) === scope ? targetTab(state, next) : null
    const guilty =
      target ?? tabs.find((t) => t.id === activeId && dirty.has(t.id)) ?? tabs.find((t) => dirty.has(t.id))
    blocker.reset()
    if (!guilty) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- réponse à une navigation retenue par le routeur
    setAlert((a) => ({ id: guilty.id, n: (a?.n ?? 0) + 1 }))
    if (guilty.id !== activeId) go(guilty)
  }, [blocker, scope, state, tabs, activeId, dirty, go])

  const setDirty = useCallback((id: string, on: boolean) => {
    setDirtySet((prev) => {
      if (prev.has(id) === on) return prev
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  const setTrail = useCallback<Workspace["setTrail"]>((id, trail) => {
    setTrails((prev) => {
      const next = { ...prev }
      if (trail) next[id] = trail
      else delete next[id]
      return next
    })
  }, [])

  const openInBackground = useCallback((path: string) => setState((s) => addTab(s, path)), [])

  const value = useMemo<Workspace>(
    () => ({
      tabs,
      activeId,
      dirty,
      alert,
      setDirty,
      trails,
      setTrail,
      openInBackground,
      canOpen: tabs.length < MAX_TABS,
      activate: (id) => {
        const tab = tabs.find((t) => t.id === id)
        if (tab && id !== activeId) go(tab)
      },
      close: (id) => {
        if (tabs.length < 2) return
        const index = tabs.findIndex((t) => t.id === id)
        const neighbour = tabs[index + 1] ?? tabs[index - 1]
        setState((s) =>
          withSet(s, scope, (set) => ({
            tabs: set.tabs.filter((t) => t.id !== id),
            active: id === set.active ? neighbour.id : set.active,
          }))
        )
        if (id === activeId) go(neighbour)
      },
      // Nommer un onglet qui n'existe pas encore suffit à le créer.
      openNew: (path) => {
        const location = toLocation(path)
        // Une page n'est jamais ouverte deux fois. Le panneau staff, lui, distingue ses vues par `?tab=`.
        const same = (t: { location: Parameters<typeof pathOf>[0] }) =>
          scope === "staff" ? pathOf(t.location) === path : t.location.pathname === location.pathname
        const open = tabs.find(same)
        if (open || (tabs.length < MAX_TABS && scopeOf(location.pathname) === scope)) {
          go(open ?? { id: newId(), location })
        } else {
          navigate(path)
        }
      },
      move: (id, overId) =>
        setState((s) =>
          withSet(s, scope, (set) => {
            const from = set.tabs.findIndex((t) => t.id === id)
            const to = set.tabs.findIndex((t) => t.id === overId)
            if (from < 0 || to < 0) return set
            const next = [...set.tabs]
            next.splice(to, 0, ...next.splice(from, 1))
            return { ...set, tabs: next }
          })
        ),
      navigateHidden: (id, path) =>
        setState((s) =>
          withSet(s, scope, (set) => ({
            ...set,
            tabs: set.tabs.map((t) => (t.id === id ? { id, location: toLocation(path) } : t)),
          }))
        ),
    }),
    [tabs, activeId, dirty, alert, setDirty, trails, setTrail, openInBackground, scope, go, navigate]
  )

  // Ctrl, ⌘ ou clic molette sur un lien du dashboard : un onglet du dashboard.
  const openLink = (e: MouseEvent) => {
    const link = (e.target as Element).closest?.("a[href]")
    if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.origin !== window.location.origin) return
    const wants = e.type === "auxclick" ? e.button === 1 : e.ctrlKey || e.metaKey
    // Un autre serveur a ses propres onglets : le navigateur ouvre le lien.
    if (!wants || scopeOf(link.pathname) !== scope || !matchRoutes(dashboardRoutes, link.pathname)) return
    e.preventDefault()
    e.stopPropagation()
    openInBackground(link.pathname + link.search)
  }

  return (
    <WorkspaceContext.Provider value={value}>
      <div className="contents" onClickCapture={openLink} onAuxClickCapture={openLink}>
        {children}
      </div>
    </WorkspaceContext.Provider>
  )
}
