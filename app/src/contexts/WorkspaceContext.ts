import { createContext, useContext, useEffect, useLayoutEffect, useRef } from "react"
import type { WorkspaceTab } from "@/lib/workspace-tabs"

/** Page au-dessus d'une sous-page, et celle au-dessus encore. */
export interface TrailLink {
  label: string
  onClick: () => void
  parent?: TrailLink
}

/** Chemin d'une sous-page depuis l'accueil de sa page, titre courant compris. */
export interface Trail {
  labels: string[]
  open: (index: number) => void
}

export interface Workspace {
  /** Onglets du serveur affiché. */
  tabs: WorkspaceTab[]
  activeId: string
  /** Onglets qui portent des modifications non enregistrées. */
  dirty: ReadonlySet<string>
  canOpen: boolean
  activate: (id: string) => void
  close: (id: string) => void
  /** Ouvre une page dans un nouvel onglet et l'affiche, ou va à celui où elle est déjà. */
  openNew: (path: string) => void
  /** Ouvre une page dans un onglet, en arrière-plan. */
  openInBackground: (path: string) => void
  move: (id: string, overId: string) => void
  setDirty: (id: string, dirty: boolean) => void
  /** Sous-page affichée dans chaque onglet. */
  trails: Readonly<Record<string, Trail>>
  setTrail: (id: string, trail: Trail | null) => void
  /** Navigation retenue par un brouillon : `n` augmente à chaque fois. */
  alert: { id: string; n: number } | null
  navigateHidden: (id: string, path: string) => void
}

export const WorkspaceContext = createContext<Workspace | null>(null)

export function useWorkspace(): Workspace {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider")
  return ctx
}

/** Onglet dans lequel une page est affichée. `null` hors du dashboard (galerie `/design`). */
export const PaneContext = createContext<{ id: string; active: boolean } | null>(null)

/** Signale un brouillon à l'onglet. Renvoie `true` si la page est visible, et l'alerte en cours. */
export function useDraftGuard(dirty: boolean): { visible: boolean; alert: number } {
  const pane = useContext(PaneContext)
  const workspace = useContext(WorkspaceContext)
  const id = pane?.id
  const setDirty = workspace?.setDirty
  useEffect(() => {
    if (!id || !setDirty || !dirty) return
    setDirty(id, true)
    return () => setDirty(id, false)
  }, [id, setDirty, dirty])
  return {
    visible: pane?.active ?? true,
    alert: workspace?.alert && workspace.alert.id === id ? workspace.alert.n : 0,
  }
}

/** Donne au fil d'Ariane le chemin d'une sous-page : elle seule connaît le nom de ce qu'elle montre. */
export function useTrail(title: string, back: TrailLink | undefined) {
  const id = useContext(PaneContext)?.id
  const setTrail = useContext(WorkspaceContext)?.setTrail
  const links: TrailLink[] = []
  for (let link = back; link; link = link.parent) links.unshift(link)
  const latest = useRef(links)
  useLayoutEffect(() => {
    latest.current = links
  })
  const path = back ? JSON.stringify([...links.map((l) => l.label), title]) : null
  useLayoutEffect(() => {
    if (!id || !setTrail || !path) return
    setTrail(id, { labels: JSON.parse(path) as string[], open: (i) => latest.current[i]?.onClick() })
    return () => setTrail(id, null)
  }, [id, setTrail, path])
}
