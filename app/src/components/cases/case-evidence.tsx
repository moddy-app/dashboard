import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { Comment, DetailSection, MediaCard, QuoteCard, Timeline } from "@/components/kit"
import { useAutomodCategoryLabel } from "@/hooks/useAutomodCategoryLabel"
import { parseAutomodContext, type AutomodContextMessage } from "@/lib/automod-context"
import { relativeTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { getCaseEvidence } from "@/services/cases"
import { isMessageLink } from "@/types/cases"
import type { CaseEvent, CaseEvidence as Evidence, EvidenceAttachment, EvidenceMessageLink } from "@/types/cases"
import { useEntity } from "./use-entity"

// Le contenu d'une preuve n'a pas de schéma garanti : chaque champ est vérifié.
const str = (v: unknown) => (typeof v === "string" && v ? v : null)
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null)
const epoch = (sec: number | null) => (sec ? new Date(sec * 1000).toISOString() : null)

interface CaseEvidenceProps {
  reference: string
  events: CaseEvent[]
  /** Serveur de la page, pour nommer les infractions comme il l'a fait. */
  guildId?: string
}

export function CaseEvidence({ reference, events, guildId }: CaseEvidenceProps) {
  const { t } = useTranslation()
  const [evidence, setEvidence] = useState<Evidence[]>([])
  const detections = events.filter((e) => e.type === "evidence" && e.payload?.["source"] === "automod")

  useEffect(() => {
    let active = true
    getCaseEvidence(reference)
      .then((data) => active && setEvidence(data))
      .catch((e) => logger.warn("cases", "Failed to load evidence", e))
    return () => {
      active = false
    }
  }, [reference])

  if (detections.length + evidence.length === 0) return null
  return (
    <DetailSection title={t("cases.evidence.title")}>
      {detections.map((e) => (
        <Detection key={e.id} event={e} guildId={guildId ?? null} />
      ))}
      {evidence.map((e) =>
        isMessageLink(e) ? <CitedMessage key={e.event_id} item={e} /> : <Attachment key={e.event_id} item={e} />
      )}
    </DetailSection>
  )
}

function CitedMessage({ item }: { item: EvidenceMessageLink }) {
  const { t, i18n } = useTranslation()
  const author = useEntity("discord_user", item.message_author_id)
  const added = useEntity(item.author_type, item.author_id)
  return (
    <QuoteCard
      person={{ ...author, name: item.message_author_name ?? author.name }}
      meta={relativeTime(epoch(item.message_created_at) ?? item.created_at, i18n.language)}
      text={item.content}
      emptyText={t("cases.evidence.noContent")}
      images={item.attachments}
      source={item.author_id ? t("cases.evidence.addedBy", { name: added.name }) : undefined}
      link={item.jump_url ? { label: t("cases.evidence.viewOnDiscord"), href: item.jump_url } : undefined}
    />
  )
}

function Attachment({ item }: { item: EvidenceAttachment }) {
  const { t, i18n } = useTranslation()
  const added = useEntity(item.author_type, item.author_id)
  const kind = !item.media ? "file" : item.kind === "video" ? "video" : "image"
  return (
    <MediaCard
      kind={kind}
      url={item.url}
      label={item.author_id ? t("cases.evidence.addedBy", { name: added.name }) : t(`cases.evidence.${kind}`)}
      meta={relativeTime(item.created_at, i18n.language)}
      openLabel={t("cases.evidence.openOriginal")}
    />
  )
}

const PROFILE_ORIGINS = ["profil_avatar", "profil_banniere", "profil_pseudo"]
const LEVELS = ["low", "medium", "high"]

function Detection({ event, guildId }: { event: CaseEvent; guildId: string | null }) {
  const { t, i18n } = useTranslation()
  const categoryLabel = useAutomodCategoryLabel(guildId)
  const p = event.payload ?? {}
  const author = useEntity("discord_user", str(p["author_id"]))
  const name = str(p["author_name"])
  const context = str(p["context_text"])
  const messages = context ? parseAutomodContext(context) : []

  const origin = str(p["origine"])
  const severity = str(p["gravite"])
  const confidence = str(p["confiance"])
  const score = num(p["score_detecteur"])
  const jump = str(p["jump_url"])

  const details = [
    [t("cases.evidence.category"), categoryLabel(str(p["categorie"]), str(p["categorie_label"]))],
    [t("cases.evidence.origin"), origin && PROFILE_ORIGINS.includes(origin) ? t(`cases.evidence.profileOrigin.${origin}`) : null],
    [t("cases.evidence.reason"), str(p["raison"])],
    [t("cases.evidence.explanation"), str(p["explication"])],
    [t("cases.evidence.severity"), severity && severity.charAt(0).toUpperCase() + severity.slice(1)],
    [
      t("cases.evidence.confidence"),
      [
        confidence && LEVELS.includes(confidence) ? t(`cases.evidence.level.${confidence}`) : confidence,
        score === null ? null : `${Math.round(score * 100)} %`,
      ]
        .filter(Boolean)
        .join(", "),
    ],
  ].flatMap(([label, value]) => (label && value ? [{ label, value }] : []))

  return (
    <QuoteCard
      person={name || str(p["author_id"]) ? { ...author, name: name ?? author.name } : { name: t("cases.actor.automod") }}
      meta={relativeTime(epoch(num(p["ts"])) ?? event.created_at, i18n.language)}
      text={str(p["extrait"]) ?? event.content}
      emptyText={t("cases.evidence.noContent")}
      details={details}
      link={jump ? { label: t("cases.evidence.viewOnDiscord"), href: jump } : undefined}
      context={
        messages.length > 0
          ? {
              label: t("cases.evidence.context"),
              children: (
                <Timeline>
                  {messages.map((m, i) => (
                    <ContextMessage key={i} message={m} />
                  ))}
                </Timeline>
              ),
            }
          : undefined
      }
    />
  )
}

function ContextMessage({ message }: { message: AutomodContextMessage }) {
  const { t } = useTranslation()
  const author = useEntity("discord_user", message.id)
  return (
    <Comment
      person={{ ...author, name: message.name || "…" }}
      meta={message.timestamp}
      tag={message.flagged ? { label: t("cases.evidence.flagged"), tone: "danger" } : undefined}
    >
      {message.content || "…"}
    </Comment>
  )
}
