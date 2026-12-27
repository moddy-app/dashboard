import { useState, type DragEvent } from "react"

/** Ce qu'une ligne doit savoir pour être déplacée ou recevoir une autre ligne. */
export interface SortHandlers {
  dragging: boolean
  /** Où la ligne déplacée tomberait. */
  drop: "before" | "after" | null
  /** Absent sur une ligne qui reçoit sans se déplacer (« Ajouter »). */
  onDragStart?: (event: DragEvent) => void
  onDragOver: (event: DragEvent) => void
  onDragLeave: () => void
  onDrop: (event: DragEvent) => void
  onDragEnd: () => void
}

/**
 * Ordre d'une collection, à la souris : un trait montre où la ligne va tomber,
 * rien ne bouge avant qu'on la lâche. Au clavier et au doigt, le menu de
 * l'élément (« Monter », « Descendre ») fait la même chose.
 */
export function useSort(onMove: (id: string, target: string, side: "before" | "after") => void) {
  const [dragged, setDragged] = useState<string | null>(null)
  const [over, setOver] = useState<{ id: string; side: "before" | "after" } | null>(null)
  const reset = () => {
    setDragged(null)
    setOver(null)
  }
  return (id: string, { fixed }: { fixed?: boolean } = {}): SortHandlers => ({
    dragging: dragged === id,
    drop: over?.id === id && dragged !== id ? over.side : null,
    onDragStart: fixed
      ? undefined
      : (e) => {
          e.dataTransfer.effectAllowed = "move"
          // Firefox ne déplace rien sans donnée.
          e.dataTransfer.setData("text/plain", "")
          setDragged(id)
        },
    onDragOver: (e) => {
      if (!dragged) return
      e.preventDefault()
      const box = e.currentTarget.getBoundingClientRect()
      const side = fixed || e.clientY < box.top + box.height / 2 ? "before" : "after"
      if (over?.id !== id || over.side !== side) setOver({ id, side })
    },
    onDragLeave: () => setOver((now) => (now?.id === id ? null : now)),
    onDrop: (e) => {
      e.preventDefault()
      if (dragged && over && dragged !== id) onMove(dragged, id, over.side)
      reset()
    },
    onDragEnd: reset,
  })
}
