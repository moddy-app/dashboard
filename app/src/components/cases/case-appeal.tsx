import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import { describeAppeal } from "@/components/appeals/appeal-appearance"
import { Action, DetailSection, RecordCard, RecordRow } from "@/components/kit"
import { ExternalIcon } from "@/components/kit/icons"
import { absoluteTime } from "@/lib/cases"
import type { CaseDetail } from "@/types/cases"

/**
 * Les appels de la sanction. L'équipe du serveur ouvre les réponses ; le membre
 * visé ouvre sa page d'appel, y compris pour en envoyer un premier.
 */
export function CaseSanctionAppeals({ data, guildId }: { data: CaseDetail; guildId?: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const appeals = [...(data.sanction_appeals ?? [])].reverse()
  // Dans la modération d'un serveur, on lit le dossier pour l'équipe.
  const page = guildId ? null : data.appeal_page

  if (appeals.length === 0 && !page) return null
  const at = (iso: string | null) => (iso ? absoluteTime(iso, i18n.language) : undefined)

  return (
    <DetailSection
      title={t("appeals.caseSection")}
      action={
        page && (
          <Action
            label={t(!page.can_appeal ? "appeals.openPage" : appeals.length > 0 ? "appeals.sendAgain" : "appeals.send")}
            icon={ExternalIcon}
            onClick={() => window.open(page.url, "_blank", "noopener")}
          />
        )
      }
    >
      {appeals.length === 0 ? (
        t("appeals.canSend")
      ) : (
        <RecordCard>
          {appeals.map((appeal) => (
            <RecordRow
              key={appeal.id}
              {...describeAppeal(appeal.status, t)}
              note={appeal.decision_reason}
              meta={at(appeal.decided_at ?? appeal.submitted_at ?? appeal.created_at)}
              action={
                guildId
                  ? { label: t("appeals.view"), onClick: () => navigate(`/servers/${guildId}/appeals?appeal=${appeal.id}`) }
                  : undefined
              }
            />
          ))}
        </RecordCard>
      )}
    </DetailSection>
  )
}
