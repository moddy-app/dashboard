import { createContext, useContext } from "react"

/**
 * Interne au kit : une `<Action>` posée à côté d'un titre de section (ou au-dessus
 * d'une liste) s'efface devant lui. Le grand bouton est réservé à l'en-tête de page.
 */
export const QuietActions = createContext(false)

/** Dans une fenêtre, les sections n'ont pas de carte : la fenêtre en est déjà une. */
const FlatContext = createContext(false)
export const FlatSections = FlatContext.Provider
export const useFlat = () => useContext(FlatContext)
