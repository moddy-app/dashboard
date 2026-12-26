import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import {
  Action,
  AnswerCard,
  Detail,
  DetailSection,
  DetailSkeleton,
  ErrorState,
  Person,
  Property,
  RecordCard,
  RecordRow,
  Tag,
} from "@/components/kit"
import { CasesIcon, ExternalIcon, WarningIcon } from "@/components/kit/icons"
import { describeAction } from "@/components/cases/case-appearance"
import { useEntity } from "@/components/cases/use-entity"
import { absoluteTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { getSanctionAppeal } from "@/services/sanction-appeals"
import { SANCTION_ACTIONS } from "@/types/cases"
import type { SanctionAppeal } from "@/types/sanction-appeals"
import { describeAppeal } from "./appeal-appearance"

/** Un appel, chargé par son identifiant : il peut ne pas être dans la liste affichée. */
export function AppealDetailView({ guildId, appealId }: { guildId: string; appealId: string }) {
  const [data, setData] = useState<SanctionAppeal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    getSanctionAppeal(guildId, appealId)
      .then((appeal) => {
        if (!active) return
        setData(appeal)
        setError(null)
      })
      .catch((e) => {
        logger.error("appeals", "Load failed", e)
        if (active) setError(e instanceof Error ? e.message : "Failed to load")
      })
    return () => {
      active = false
    }
  }, [guildId, appealId, attempt])

  if (error) return <ErrorState message={error} onRetry={() => setAttempt((n) => n + 1)} />
  if (!data) return <DetailSkeleton />
  return <Appeal guildId={guildId} appeal={data} />
}

function Appeal({ guildId, appeal }: { guildId: string; appeal: SanctionAppeal }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const member = useEntity("discord_user", appeal.user_id)
  const moderator = useEntity(appeal.sanction.moderator_id ? "discord_user" : "system", appeal.sanction.moderator_id)
  const decider = useEntity("discord_user", appeal.decided_by)
  const name = member.name === "…" || member.name === appeal.user_id ? (appeal.member_name ?? member.name) : member.name

  const action = SANCTION_ACTIONS.find((a) => a === appeal.sanction.action)
  const sanction = action
    ? describeAction(action, null, t)
    : { icon: WarningIcon, tone: "neutral" as const, label: t("appeals.sanction") }
  const status = describeAppeal(appeal.status, t)
  const at = (iso: string | null) => (iso ? absoluteTime(iso, i18n.language) : "—")
  const openPost = () => window.open(`https://discord.com/channels/${guildId}/${appeal.thread_id}`, "_blank", "noopener")

  return (
    <Detail
      title={name}
      // La décision se prend dans Discord : le bouton y mène.
      actions={appeal.thread_id && <Action label={t("appeals.openPost")} icon={ExternalIcon} onClick={openPost} />}
      properties={
        <>
          <Property label={t("appeals.detail.status")}>
            <Tag {...status} />
          </Property>
          <Property label={t("appeals.detail.member")}>
            <Person {...member} name={name} />
          </Property>
          <Property label={t("appeals.detail.submitted")}>{at(appeal.submitted_at)}</Property>
          {appeal.decided_by && (
            <Property label={t("appeals.detail.decidedBy")}>
              <Person {...decider} />
            </Property>
          )}
          {appeal.next_appeal_at && <Property label={t("appeals.detail.nextAppeal")}>{at(appeal.next_appeal_at)}</Property>}
        </>
      }
    >
      <DetailSection
        title={t("appeals.sanction")}
        action={
          appeal.case_reference && (
            <Action
              label={t("appeals.openCase", { reference: appeal.case_reference })}
              icon={CasesIcon}
              onClick={() => navigate(`/servers/${guildId}/cases?case=${appeal.case_reference}`)}
            />
          )
        }
      >
        <RecordCard>
          <RecordRow
            {...sanction}
            note={appeal.sanction.reason}
            meta={at(appeal.sanction.created_at)}
          />
        </RecordCard>
        {appeal.sanction.moderator_id && (
          <Person {...moderator} name={t("appeals.sanctionedBy", { name: moderator.name })} />
        )}
      </DetailSection>
      {appeal.sections.map((section, index) => (
        <DetailSection key={index} title={section.title}>
          <AnswerCard
            items={section.questions.map((question, i) => ({ question, answer: section.answers[i] || "—" }))}
          />
        </DetailSection>
      ))}
      {appeal.status !== "pending" && (
        <DetailSection title={t("appeals.decision")}>
          <RecordCard>
            <RecordRow {...status} note={appeal.decision_reason} meta={at(appeal.decided_at)} />
          </RecordCard>
        </DetailSection>
      )}
    </Detail>
  )
}
