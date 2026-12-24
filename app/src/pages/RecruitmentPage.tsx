import { useEffect } from "react"
import { useLocation, useNavigate, useParams } from "react-router-dom"

import { FullScreen, StandalonePage } from "@/components/kit"
import { Applications } from "@/components/recruitment/applications"
import { useAuth } from "@/hooks/useAuth"
import { useViewportHeight } from "@/hooks/useViewportHeight"
import { login } from "@/lib/auth"

/**
 * `/recruitment/<serveur>/<candidature?>` : le lien du post dans le forum. Un
 * recruteur ne gère pas forcément le serveur, la page vit donc hors du cadre du
 * dashboard ; le backend vérifie ses droits auprès du bot.
 */
export function RecruitmentStandalonePage() {
  const { guildId, applicationId } = useParams<{ guildId: string; applicationId?: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  useViewportHeight()

  useEffect(() => {
    if (auth.status === "unauthenticated") login(window.location.href)
  }, [auth.status])

  if (auth.status !== "authenticated" || !guildId) return <StandalonePage loading />

  return (
    <FullScreen>
      <Applications
        key={guildId}
        guildId={guildId}
        openId={applicationId ?? null}
        onOpen={(id) => navigate(`/recruitment/${guildId}${id ? `/${id}` : ""}${location.search}`)}
      />
    </FullScreen>
  )
}
