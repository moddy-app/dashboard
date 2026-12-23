import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { ActionRow, InfoRow, Notice, Person, PreviewRow, Section, SettingsPage, Status, type KitBack } from "@/components/kit"
import { describeAction, splitReason } from "@/components/cases/case-appearance"
import { useEntity } from "@/components/cases/use-entity"
import { useSanctions } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { absoluteTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { APPEAL_URL, formatDeadline, LEVEL_TONE, remainingParts } from "@/lib/sanctions"
import { getViolation } from "@/services/violations"
import type { IssuerType } from "@/types/cases"
import type { Enforcement, GlobalAction, ViolationCase, ViolationCaseSanction, ViolationDetail } from "@/types/violations"
import { ContestDialog } from "./contest-dialog"

interface ViolationDetailViewProps {
  groupId: string
  back: KitBack
}

/** Une infraction : le motif, qui elle vise, ce qui va se passer. En lecture seule. */
export function ViolationDetailView({ groupId, back }: ViolationDetailViewProps) {
  const { t } = useTranslation()
  const [detail, setDetail] = useState<ViolationDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    getViolation(groupId)
      .then((data) => active && setDetail(data))
      .catch((e) => {
        logger.warn("sanctions", `Failed to load violation ${groupId}`, e)
        if (!active) return
        // Inexistante, ou elle ne nous concerne pas : l'API ne fait pas la différence.
        const missing = e instanceof ApiError && e.isNotFound
        setError(t(`violations.detail.${missing ? "notFoundDescription" : "loadError"}`))
      })
    return () => {
      active = false
    }
  }, [groupId, attempt, t])

  if (!detail) {
    return (
      <SettingsPage
        title={t("violations.detail.breadcrumb")}
        back={back}
        trail={false}
        loading={!error}
        error={error}
        onRetry={() => {
          setError(null)
          setAttempt((n) => n + 1)
        }}
      />
    )
  }
  return <Opened detail={detail} back={back} />
}

const SEVERITY: GlobalAction[] = ["ban", "restrict", "warn"]
const bySeverity = (a: ViolationCaseSanction, b: ViolationCaseSanction) =>
  Number(b.status === "active") - Number(a.status === "active") || SEVERITY.indexOf(a.action) - SEVERITY.indexOf(b.action)

function Opened({ detail, back }: { detail: ViolationDetail; back: KitBack }) {
  const { t, i18n } = useTranslation()
  const [contesting, setContesting] = useState(false)
  const first = detail.cases.at(0)
  const issuer = useEntity((first?.issuer_type ?? "moddy_staff") as IssuerType, first?.issuer_id)
  const references = detail.cases.map((c) => c.reference)
  const sanctions = detail.cases.flatMap((c) => c.sanctions).sort(bySeverity)
  const main = sanctions.at(0)
  const reason = splitReason(first?.reason ?? "")
  const titled = reason.short && reason.line !== ""

  return (
    <>
      <SettingsPage
        title={titled ? reason.line : main ? describeAction(main.action, "global", t).label : t("violations.detail.breadcrumb")}
        back={back}
        trail={false}
        status={
          detail.active ? (
            <Status tone={LEVEL_TONE[detail.level]} label={t(`violations.level.${detail.level}`)} />
          ) : (
            <Status label={t(main ? `violations.sanctionStatus.${main.status}` : "violations.list.resolved")} />
          )
        }
        // Pendant l'examen, la contestation est déjà partie.
        primary={detail.active && detail.enforcement?.status !== "halted" ? { label: t("violations.contest.action"), onClick: () => setContesting(true) } : undefined}
        // Une infraction terminée n'a plus de suite.
        notice={detail.active && detail.enforcement && <WhatHappens enforcement={detail.enforcement} />}
      >
        {!titled && first && (
          <Section>
            <PreviewRow>{first.reason}</PreviewRow>
          </Section>
        )}
        <Section title={t("violations.detail.subjects")}>
          {detail.cases.map((item) => (
            <SubjectRow key={item.id ?? item.reference} item={item} />
          ))}
        </Section>
        <Section title={t("violations.detail.details")}>
          {first && <InfoRow label={t("violations.detail.recordedOn")} value={absoluteTime(first.created_at, i18n.language)} />}
          <ActionRow label={t("violations.detail.issuer")}>
            {first?.issuer_id ? <Person {...issuer} /> : t("violations.detail.issuedByModdy")}
          </ActionRow>
          <InfoRow label={t("violations.detail.reference", { count: references.length })} value={references.join(", ")} />
        </Section>
      </SettingsPage>
      {contesting && (
        <ContestDialog references={references} url={detail.appeal_url || APPEAL_URL} onClose={() => setContesting(false)} />
      )}
    </>
  )
}

/** Qui est visé, par quoi, et jusqu'à quand. Chaque sujet a sa propre mesure. */
function SubjectRow({ item }: { item: ViolationCase }) {
  const { t, i18n } = useTranslation()
  const { user } = useSanctions()
  const subject = useEntity(item.subject_type, item.subject_id)
  const self = item.subject_type === "discord_user" && String(item.subject_id) === user.subject_id

  const duration = (s: ViolationCaseSanction) => {
    if (s.status !== "active") return t(`violations.sanctionStatus.${s.status}`)
    const until = formatDeadline(s.expires_at, i18n.language)
    if (until) return t("violations.detail.until", { date: until })
    // Un avertissement n'a pas de durée : le dire « définitif » l'alourdirait.
    return s.action === "warn" ? null : t("violations.detail.permanent")
  }
  const label = (s: ViolationCaseSanction) => describeAction(s.action, "global", t).label

  const [main, ...others] = [...item.sanctions].sort(bySeverity)
  const description = [
    main && duration(main),
    ...others.map((s) => [label(s), duration(s)?.toLowerCase()].filter(Boolean).join(" ")),
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <ActionRow
      label={self ? t("violations.subject.youTitle") : subject.name}
      image={subject.image ?? null}
      description={description || undefined}
    >
      {main && (
        <Status
          tone={main.status === "active" ? describeAction(main.action, "global", t).tone : "neutral"}
          label={label(main)}
        />
      )}
    </ActionRow>
  )
}

function WhatHappens({ enforcement }: { enforcement: Enforcement }) {
  const { t, i18n } = useTranslation()
  if (enforcement.status === "cancelled") return null
  if (enforcement.status === "halted") {
    return (
      <Notice tone="info" title={t("violations.enforcement.title.halted")}>
        {t("violations.enforcement.haltedDescription")}
      </Notice>
    )
  }
  if (enforcement.status === "executed") {
    const date = formatDeadline(enforcement.executed_at, i18n.language)
    return (
      <Notice tone="danger" title={t("violations.enforcement.title.executed")}>
        {date && t("violations.enforcement.executedDescription", { date })}
      </Notice>
    )
  }

  const left = remainingParts(enforcement.deadline)
  const date = formatDeadline(enforcement.deadline, i18n.language)
  const title = !left
    ? t("violations.enforcement.title.pending")
    : left.days > 0
      ? t("violations.enforcement.inDays", { days: left.days, hours: left.hours })
      : left.hours > 0
        ? t("violations.enforcement.inHours", { hours: left.hours, minutes: left.minutes })
        : t("violations.enforcement.inMinutes", { minutes: Math.max(left.minutes, 1) })
  return (
    <Notice tone="danger" title={title}>
      {date && t("violations.enforcement.pendingDescription", { date })}{" "}
      {/* La conséquence la plus lourde : elle se dit dans la même phrase. */}
      {enforcement.premium && t("violations.enforcement.premiumWarning")}
    </Notice>
  )
}
