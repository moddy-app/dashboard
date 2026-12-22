import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useLocation, useNavigate, useParams } from "react-router-dom"

import { Action, EmptyState, StandalonePage } from "@/components/kit"
import { ArchiveMissingIcon, ErrorIcon, ShieldIcon } from "@/components/kit/icons"
import { TranscriptView } from "@/components/tickets/transcript-view"
import { useAuth } from "@/hooks/useAuth"
import { useViewportHeight } from "@/hooks/useViewportHeight"
import { login } from "@/lib/auth"
import { logger } from "@/lib/logger"
import { transcriptErrorKind, type TranscriptErrorKind } from "@/lib/transcripts"
import { getTranscript } from "@/services/tickets"
import type { TranscriptDetail } from "@/types/transcripts"

/**
 * `https://dashboard.moddy.app/transcripts/<uuid>` : le lien que le bot donne au
 * salon de journal (l'équipe) **et** au message privé de fermeture (l'auteur du
 * ticket). Ce dernier n'administre peut-être aucun serveur, donc la page vit
 * **hors du cadre du dashboard** : une session valide suffit.
 */
export function TranscriptPage() {
  const { t } = useTranslation()
  const { key } = useParams<{ key: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  useViewportHeight()

  // L'état porte la clé résolue : tant qu'elle n'est pas celle de l'URL, on charge.
  const [result, setResult] = useState<{
    key: string
    transcript: TranscriptDetail | null
    errorKind: TranscriptErrorKind | null
  } | null>(null)

  useEffect(() => {
    // En gardant l'adresse courante, pour revenir sur l'archive et pas sur l'accueil.
    if (auth.status === "unauthenticated") login(window.location.href)
  }, [auth.status])

  useEffect(() => {
    if (auth.status !== "authenticated" || !key) return
    let cancelled = false
    getTranscript(key)
      .then((data) => {
        if (!cancelled) setResult({ key, transcript: data, errorKind: null })
      })
      .catch((e) => {
        if (cancelled) return
        logger.error("transcript", "Load failed", e)
        setResult({ key, transcript: null, errorKind: transcriptErrorKind(e) })
      })
    return () => {
      cancelled = true
    }
  }, [auth.status, key])

  const loaded = result?.key === key ? result : null

  if (loaded?.errorKind) {
    // Le `404` est volontairement indistinguable (clé inconnue ou lecteur non
    // autorisé) : ne jamais dire « accès refusé », ce serait confirmer la clé.
    const kind = loaded.errorKind
    return (
      <StandalonePage>
        <EmptyState
          icon={kind === "notFound" ? ArchiveMissingIcon : kind === "suspended" ? ShieldIcon : ErrorIcon}
          title={t(`modules.tickets.transcript.errors.${kind}Title`)}
          description={t(`modules.tickets.transcript.errors.${kind}Description`)}
          action={<Action label={t("modules.tickets.transcript.backToDashboard")} onClick={() => navigate("/")} />}
        />
      </StandalonePage>
    )
  }
  if (!loaded?.transcript) return <StandalonePage loading />
  return (
    <TranscriptView
      transcript={loaded.transcript}
      // Seuls les messages du compte connecté s'alignent à droite.
      selfId={auth.status === "authenticated" ? auth.user.user_id : null}
      // Ouverte depuis Discord, la page n'a rien derrière elle : on va à l'accueil.
      onBack={() => (location.key === "default" ? navigate("/") : navigate(-1))}
    />
  )
}
