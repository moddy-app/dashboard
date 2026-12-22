import type { ComponentType, SVGProps } from "react"

export type KitIcon = ComponentType<SVGProps<SVGSVGElement>>

/** État d'enregistrement d'une page : la barre s'affiche toute seule. */
export interface KitForm {
  dirty: boolean
  saving?: boolean
  onSave: () => Promise<void> | void
  onDiscard: () => void
}

export interface KitTabs {
  value: string
  onChange: (value: string) => void
  items: { value: string; label: string; count?: number; alert?: string }[]
}

/** L'action principale. Il n'y en a qu'une par page, toujours en haut à droite. */
export interface KitPrimaryAction {
  label: string
  icon?: KitIcon
  onClick: () => void
  pending?: boolean
  disabled?: boolean
}
