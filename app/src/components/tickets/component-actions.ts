import { createContext } from "react"

/**
 * Rend les boutons et menus d'un message cliquables (aperçu des messages perso).
 * Sans lui, comme dans les transcripts, ils restent inertes.
 */
export const ComponentActionContext = createContext<((action: string) => void) | null>(null)
