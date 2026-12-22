import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import { describeAppeal } from "@/components/appeals/appeal-appearance"
import { DetailSection, RecordCard, RecordRow } from "@/components/kit"
import { absoluteTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { listSanctionAppeals } from "@/services/sanction-appeals"
import type { SanctionAppeal } from "@/types/sanction-appeals"

/** L'appel de sanction du dossier, s'il existe, avec un accès aux réponses. */
export function CaseSanctionAppeals({ guildId, caseId }: { guildId: string; caseId: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [found, setFound] = useState<{ caseId: string; appeals: SanctionAppeal[] } | null>(null)

  useEffect(() => {
    let active = true
    listSanctionAppeals(guildId, { caseId }).then(
      (page) => active && setFound({ caseId, appeals: page.appeals }),
      // Un complément du dossier : sans droit ou en panne, la section ne s'affiche pas.
      (e) => logger.warn("cases", "Appeals failed", e)
    )
    return () => {
      active = false
    }
  }, [guildId, caseId])

  if (found?.caseId !== caseId || found.appeals.length === 0) return null

  return (
    <DetailSection title={t("appeals.caseSection")}>
      <RecordCard>
        {found.appeals.map((appeal) => (
          <RecordRow
            key={appeal.id}
            {...describeAppeal(appeal.status, t)}
            note={appeal.decision_reason}
            meta={absoluteTime(appeal.submitted_at, i18n.language)}
            action={{ label: t("appeals.view"), onClick: () => navigate(`/servers/${guildId}/appeals?appeal=${appeal.id}`) }}
          />
        ))}
      </RecordCard>
    </DetailSection>
  )
}
