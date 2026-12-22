import { memo, useContext, useLayoutEffect, useMemo, useRef, useState } from "react"
import { UNSAFE_NavigationContext, useRoutes, type Location } from "react-router-dom"

import { DashboardSanctionBanner } from "@/components/violations/sanction-banner"
import { PaneContext, useWorkspace, type Workspace } from "@/contexts/WorkspaceContext"
import { dashboardRoutes } from "@/dashboard-routes"

/** Toutes les pages ouvertes. Celles des autres onglets restent montées, cachées. */
export function Panes() {
  const { tabs, activeId, navigateHidden } = useWorkspace()
  // Un onglet jamais affiché ne charge rien.
  const [visited, setVisited] = useState<string[]>([activeId])
  if (!visited.includes(activeId)) setVisited([...visited, activeId])

  return tabs
    .filter((t) => t.id === activeId || visited.includes(t.id))
    // Ordre stable : déplacer un onglet ne doit pas déplacer sa page dans le DOM,
    // elle perdrait sa position de défilement.
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((t) => (
      <Pane key={t.id} id={t.id} location={t.location} active={t.id === activeId} navigateHidden={navigateHidden} />
    ))
}

interface PaneProps {
  id: string
  location: Location
  active: boolean
  navigateHidden: Workspace["navigateHidden"]
}

const Pane = memo(function Pane({ id, location, active, navigateHidden }: PaneProps) {
  const navigation = useContext(UNSAFE_NavigationContext)
  const pane = useMemo(() => ({ id, active }), [id, active])

  // Une page cachée qui finit une action (« Ajouter », puis retour à la liste)
  // change d'adresse chez elle, sans emmener la personne ailleurs.
  const activeRef = useRef(active)
  useLayoutEffect(() => {
    activeRef.current = active
  }, [active])
  const scoped = useMemo(() => {
    const { navigator } = navigation
    const wrap =
      (method: typeof navigator.push): typeof navigator.push =>
      (to, state, options) =>
        activeRef.current ? method(to, state, options) : navigateHidden(id, navigator.createHref(to))
    return {
      ...navigation,
      navigator: { ...navigator, push: wrap(navigator.push), replace: wrap(navigator.replace) },
    }
  }, [navigation, id, navigateHidden])

  return (
    <div hidden={!active} // Rejoue à chaque retour sur l'onglet : un élément caché perd son animation.
      className="flex min-h-0 flex-1 animate-in flex-col gap-6 overflow-y-auto p-6 duration-200 fade-in-0 motion-reduce:animate-none">
      <PaneContext.Provider value={pane}>
        <UNSAFE_NavigationContext.Provider value={scoped}>
          <PaneRoutes location={location} />
        </UNSAFE_NavigationContext.Provider>
      </PaneContext.Provider>
    </div>
  )
})

const PaneRoutes = memo(function PaneRoutes({ location }: { location: Location }) {
  return useRoutes(framed, location)
})

// Le bandeau de sanction dépend de la page : il est rendu avec elle.
const framed = dashboardRoutes.map((route) => ({
  ...route,
  element: (
    <>
      <DashboardSanctionBanner />
      {route.element}
    </>
  ),
}))
