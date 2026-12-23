import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { Action, ActionRow, LinkRow, Section, SettingsPage, Standing, Status } from "@/components/kit"
import { RefreshIcon } from "@/components/kit/icons"
import { ViolationDetailView } from "@/components/violations/violation-detail"
import { ViolationSection } from "@/components/violations/violation-rows"
import { useSanctions } from "@/contexts/SanctionContext"
import { LEVEL_TONE, levelRank, TERMS_URL } from "@/lib/sanctions"
import { SANCTION_LEVELS } from "@/types/violations"

/** Où en est le compte, ce que ça change, puis chaque infraction. */
export function ViolationsPage() {
  const { t } = useTranslation()
  const { groups, groupsLoading, groupsFailed, refresh, user } = useSanctions()
  const [params, setParams] = useSearchParams()
  const opened = params.get("group")

  if (opened) {
    return <ViolationDetailView key={opened} groupId={opened} back={{ label: t("violations.title"), onClick: () => setParams({}) }} />
  }

  const active = groups.filter((g) => g.active)
  // Le compte peut être en règle alors qu'un de ses serveurs est sanctionné.
  const serversOnly = user.level === "none" && active.length > 0
  const open = (group: string) => setParams({ group })

  return (
    <SettingsPage
      title={t("violations.title")}
      actions={<Action icon={RefreshIcon} iconOnly label={t("violations.refresh")} onClick={() => void refresh()} />}
      loading={groupsLoading}
      error={groupsFailed ? t("violations.list.loadError") : null}
      onRetry={() => void refresh()}
    >
      <Standing
        title={t(`violations.status.${user.level}.title`)}
        description={t(serversOnly ? "violations.status.serversOnly" : `violations.status.${user.level}.description`)}
        steps={SANCTION_LEVELS.map((level) => t(`violations.ladder.${level}`))}
        current={levelRank(user.level)}
        tone={LEVEL_TONE[user.level]}
      />
      {user.restricted && (
        <Section title={t("violations.access.title")}>
          <ActionRow label={t("violations.access.premium")}>
            <Status label={t("violations.access.closed")} />
          </ActionRow>
          <ActionRow label={t("violations.access.newModule")}>
            <Status label={t("violations.access.closed")} />
          </ActionRow>
          <ActionRow label={t("violations.access.existing")}>
            <Status tone="success" label={t("violations.access.open")} />
          </ActionRow>
        </Section>
      )}
      <ViolationSection title={t("violations.list.active")} groups={active} onOpen={open} />
      <ViolationSection title={t("violations.list.past")} groups={groups.filter((g) => !g.active)} onOpen={open} />
      <Section>
        <LinkRow label={t("violations.terms")} description={t("violations.termsDescription")} href={TERMS_URL} />
      </Section>
    </SettingsPage>
  )
}
