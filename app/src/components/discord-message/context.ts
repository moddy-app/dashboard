import { createContext } from "react"

import type { Channel, Role } from "@/types/api"

export interface DiscordContextValue {
  roles: Role[]
  channels: Channel[]
  /** La personne connectée : c'est elle qui « clique » dans l'essai. */
  user: { id: string; name: string }
  theme: "dark" | "light"
  /** `true` : liens, spoilers et parties repliables réagissent au clic. */
  interactive: boolean
}

export const DiscordContext = createContext<DiscordContextValue>({
  roles: [],
  channels: [],
  user: { id: "", name: "" },
  theme: "dark",
  interactive: false,
})

export function buttonClass(style: string, disabled: boolean) {
  return `d-button d-${style} ${disabled ? "d-disabled" : ""}`
}
