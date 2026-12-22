import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import { Notice } from "@/components/kit"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { formatDeadline, violationsPath } from "@/lib/sanctions"

/**
 * Limitation du serveur, ou à défaut du compte. Un avertissement ne bloque rien :
 * il n'affiche rien ici.
 */
export function SanctionNotice({ guildId }: { guildId?: string | null }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const gates = useSanctionGates(guildId)

  const server = Boolean(guildId) && !gates.canWriteAutomod
  if (!server && gates.canSubscribe) return null

  const status = server ? gates.guild : gates.user
  const key = server ? "guildLimited" : "userLimited"
  const until = formatDeadline(status?.sanctions[0]?.expires_at, i18n.language)
  return (
    <Notice
      tone="warning"
      title={t(`violations.banner.${key}Title`)}
      action={{ label: t("violations.banner.seeDetails"), onClick: () => navigate(violationsPath(status)) }}
    >
      {t(`violations.banner.${key}Description`)} {until && t("violations.banner.until", { date: until })}
    </Notice>
  )
}
