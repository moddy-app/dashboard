import { useTranslation } from "react-i18next"

import { Comment, Timeline, TimelineEvent, type KitIcon, type Tone } from "@/components/kit"
import { AppealIcon, BanIcon, CasesIcon, CheckIcon, DurationIcon, InfoIcon, OpenIcon, ResetIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { relativeTime } from "@/lib/cases"
import { SANCTION_ACTIONS } from "@/types/cases"
import type { Appeal, CaseDetail, CaseEvent, SanctionAction } from "@/types/cases"
import { describeAction } from "./case-appearance"
import { useEntity } from "./use-entity"

const str = (v: unknown) => (typeof v === "string" ? v : null)
const isAppeal = (e: CaseEvent) => e.type === "comment" && !!str(e.payload?.["kind"])?.startsWith("appeal")

/** Tout ce qui s'est passé, sauf les preuves et les contestations d'automod, qui ont leur section. */
export function CaseActivity({ data }: { data: CaseDetail }) {
  const told = new Set(data.appeals.map((a) => a.id))
  const shown = data.events
    .filter((e) => e.type !== "evidence" && !(isAppeal(e) && told.has(str(e.payload?.["appeal_id"]) ?? "")))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  // La première mesure accompagne presque toujours l'ouverture : une seule ligne pour les deux.
  const first = shown.find((e) => e.type === "sanction_added")
  const together =
    first && first.author_id === data.issuer_id && Date.parse(first.created_at) - Date.parse(data.created_at) < 60_000 ? first : null
  return (
    <Timeline>
      <Opened data={data} action={together && (actionOf(together, data) ?? null)} />
      {shown.filter((e) => e !== together).map((e) =>
        (e.type === "comment" || e.type === "note") && !isAppeal(e) ? (
          <Written key={e.id} event={e} />
        ) : (
          <Happened key={e.id} event={e} data={data} />
        )
      )}
    </Timeline>
  )
}

function actionOf(event: CaseEvent, data: CaseDetail): SanctionAction | undefined {
  const raw = str(event.payload?.["action"]) ?? data.sanctions.find((s) => s.id === event.payload?.["sanction_id"])?.action
  return SANCTION_ACTIONS.find((a) => a === raw)
}

function Opened({ data, action }: { data: CaseDetail; action: SanctionAction | null }) {
  const { t, i18n } = useTranslation()
  const issuer = useEntity(data.issuer_type, data.issuer_id)
  return (
    <TimelineEvent person={issuer} meta={relativeTime(data.created_at, i18n.language)}>
      {action
        ? t("cases.timeline.openedWith", { name: issuer.name, action: describeAction(action, data.type, t).label })
        : t("cases.timeline.opened", { name: issuer.name })}
    </TimelineEvent>
  )
}

function Written({ event }: { event: CaseEvent }) {
  const { t, i18n } = useTranslation()
  const { user } = useGuildContext()
  const author = useEntity(event.author_type, event.author_id)
  return (
    <Comment
      person={author}
      meta={relativeTime(event.created_at, i18n.language)}
      own={event.author_type !== "system" && event.author_id === user.user_id}
      tag={event.type === "note" ? { label: t("cases.timeline.internalNote"), tone: "warning" } : undefined}
    >
      {event.content || "…"}
    </Comment>
  )
}

function Happened({ event, data }: { event: CaseEvent; data: CaseDetail }) {
  const { t, i18n } = useTranslation()
  const author = useEntity(event.author_type, event.author_id)
  const payload = event.payload ?? {}
  const known = actionOf(event, data)
  const action = known ? describeAction(known, data.type, t) : null
  const label = action?.label ?? t("cases.timeline.someMeasure")
  // Sans auteur connu, la phrase s'en passe : « Mesure appliquée : … ».
  const by = event.author_id ? { context: "by", name: author.name } : {}

  const line = ((): { icon: KitIcon; tone?: Tone; text: string } => {
    switch (event.type) {
      case "sanction_added":
        return { icon: action?.icon ?? CasesIcon, tone: action?.tone, text: t("cases.timeline.added", { action: label, ...by }) }
      case "sanction_revoked":
        return { icon: ResetIcon, tone: "success", text: t("cases.timeline.revoked", { action: label, ...by }) }
      case "sanction_expired":
        return { icon: DurationIcon, text: t("cases.timeline.expired", { action: label }) }
      case "status_change": {
        const closed = payload["to"] === "closed"
        const trigger = str(payload["trigger"])
        const auto = trigger === "expiration" || trigger === "revocation"
        return {
          icon: closed ? CheckIcon : OpenIcon,
          tone: closed ? "neutral" : "success",
          text: auto
            ? t(`cases.timeline.${closed ? "closedAuto" : "reopenedAuto"}`)
            : t(`cases.timeline.${closed ? "closed" : "reopened"}`, by),
        }
      }
      case "comment": {
        // Appel de sanction : le motif d'un refus se lit dans la section de l'appel.
        const kind = str(payload["kind"])
        if (kind === "appeal_accepted") return { icon: CheckIcon, tone: "success", text: t("cases.timeline.appealAccepted", by) }
        if (kind === "appeal_refused") return { icon: BanIcon, tone: "danger", text: t("cases.timeline.appealRefused", by) }
        if (kind === "appeal_opened" && !payload["route"]) return { icon: AppealIcon, text: t("cases.timeline.appealSent", by) }
        const status = str(payload["status"])
        return { icon: CasesIcon, tone: "info", text: status ? t("cases.appeals.decided", { status: t(`cases.appealStatus.${status}`) }) : t("cases.timeline.appealed") }
      }
      default:
        return { icon: InfoIcon, text: event.content ?? t("cases.timeline.other") }
    }
  })()

  return (
    <TimelineEvent icon={line.icon} tone={line.tone} meta={relativeTime(event.created_at, i18n.language)}>
      {line.text}
    </TimelineEvent>
  )
}

/** Une contestation : ce que la personne a écrit, puis la réponse. */
export function CaseAppeals({ data }: { data: CaseDetail }) {
  return (
    <Timeline>
      {data.appeals.map((a) => (
        <AppealThread key={a.id} appeal={a} data={data} />
      ))}
    </Timeline>
  )
}

const DECISION_TONE: Record<Appeal["status"], Tone> = {
  pending: "warning",
  accepted: "success",
  refused: "danger",
  transformed: "info",
  cancelled: "neutral",
}

function AppealThread({ appeal, data }: { appeal: Appeal; data: CaseDetail }) {
  const { t, i18n } = useTranslation()
  const { user } = useGuildContext()
  const subject = useEntity("discord_user", appeal.subject_id)
  const decider = useEntity(appeal.decided_by_type, appeal.decided_by_id)
  const status = t(`cases.appealStatus.${appeal.status}`)
  return (
    <>
      <TimelineEvent person={subject} meta={relativeTime(appeal.created_at, i18n.language)}>
        {t(`cases.appeals.opened_${appeal.route}`, { name: subject.name, action: describeAction(appeal.action, data.type, t).label })}
      </TimelineEvent>
      {appeal.reason && (
        <Comment person={subject} meta="" own={appeal.subject_id === user.user_id}>
          {appeal.reason}
        </Comment>
      )}
      <TimelineEvent
        icon={CasesIcon}
        tone={DECISION_TONE[appeal.status]}
        meta={relativeTime(appeal.decided_at ?? appeal.created_at, i18n.language)}
      >
        {appeal.status === "transformed" && appeal.new_action
          ? t("cases.appeals.transformed", { action: describeAction(appeal.new_action, data.type, t).label })
          : t("cases.appeals.decided", { status })}
      </TimelineEvent>
      {appeal.decision_note && (
        <Comment person={decider} meta="">
          {appeal.decision_note}
        </Comment>
      )}
    </>
  )
}
