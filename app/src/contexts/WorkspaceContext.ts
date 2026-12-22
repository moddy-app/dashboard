import { createContext, useContext, useEffect } from "react"
import type { WorkspaceTab } from "@/lib/workspace-tabs"

export interface Workspace {
  /** Onglets du serveur affiché. */
  tabs: WorkspaceTab[]
  activeId: string
  /** Onglets qui portent des modifications non enregistrées. */
  dirty: ReadonlySet<string>
  canOpen: boolean
  activate: (id: string) => void
  close: (id: string) => void
  /** Ouvre un onglet vierge et l'affiche. */
  openNew: () => void
  /** Ouvre une page dans un onglet, en arrière-plan. */
  openInBackground: (path: string) => void
  move: (id: string, overId: string) => void
  setDirty: (id: string, dirty: boolean) => void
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
