import type { ComponentType, SVGProps } from "react"

export type KitIcon = ComponentType<SVGProps<SVGSVGElement>>

/** Une personne, un serveur, ou un auteur sans visage (`icon`). */
export interface KitPerson {
  name: string
  image?: string | null
  icon?: KitIcon
}

/** État d'enregistrement d'une page : la barre s'affiche toute seule. */
export interface KitForm {
  dirty: boolean
  saving?: boolean
  onSave: () => Promise<void> | void
  onDiscard: () => void
}

/** L'action principale. Il n'y en a qu'une par page, toujours en haut à droite. */
export interface KitPrimaryAction {
  label: string
  icon?: KitIcon
  onClick: () => void
  pending?: boolean
  disabled?: boolean
}
