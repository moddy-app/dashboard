import { useParams, useSearchParams } from "react-router-dom"

import { Applications } from "@/components/recruitment/applications"

/** Les candidatures reçues, à part de la configuration du recrutement. */
export function GuildRecruitmentPage() {
  const { guildId = "" } = useParams<{ guildId: string }>()
  const [params, setParams] = useSearchParams()
  return (
    <Applications
      key={guildId}
      guildId={guildId}
      openId={params.get("application")}
      onOpen={(id) =>
        setParams((prev) => {
          const next = new URLSearchParams(prev)
          if (id) next.set("application", id)
          else next.delete("application")
          return next
        })
      }
    />
  )
}
