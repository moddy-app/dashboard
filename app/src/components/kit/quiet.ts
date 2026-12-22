import { createContext, useContext } from "react"

/**
 * Interne au kit : une `<Action>` posée à côté d'un titre de section (ou au-dessus
 * d'une liste) s'efface devant lui. Le grand bouton est réservé à l'en-tête de page.
 */
export const QuietActions = createContext(false)

/** Dans une fenêtre, les lignes de réglage se resserrent. */
const ModalContext = createContext(false)
export const InModal = ModalContext.Provider
export const useInModal = () => useContext(ModalContext)
