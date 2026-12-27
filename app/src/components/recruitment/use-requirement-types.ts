import { useEffect, useState } from "react"

import { getRequirementTypes } from "@/services/recruitment"
import type { RequirementTypes } from "@/types/recruitment"

/** Types proposés par le serveur : absents tant qu'on ne sait pas. */
export function useRequirementTypes(guildId: string) {
  const [types, setTypes] = useState<RequirementTypes | null>(null)
  useEffect(() => {
    let active = true
    getRequirementTypes(guildId).then((v) => active && setTypes(v), () => {})
    return () => {
      active = false
    }
  }, [guildId])
  return types
}
