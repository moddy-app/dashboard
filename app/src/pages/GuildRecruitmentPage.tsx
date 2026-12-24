import { useSearchParams } from "react-router-dom"

import { Applications } from "@/components/recruitment/applications"
import { useGuildContext } from "@/contexts/GuildContext"

/** Les candidatures d'un serveur, dans le dashboard. */
export function GuildRecruitmentPage() {
  const { selectedGuildId } = useGuildContext()
  const [params, setParams] = useSearchParams()

  const open = (id: string | null) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (id) next.set("application", id)
      else next.delete("application")
      return next
    })

  return selectedGuildId ? (
    <Applications key={selectedGuildId} guildId={selectedGuildId} openId={params.get("application")} onOpen={open} />
  ) : null
}
