import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { Action, FullScreen, LauncherPage, LinkRow, Notice, Section } from "@/components/kit"
import { RefreshIcon } from "@/components/kit/icons"
import { ContestDialog } from "@/components/violations/contest-dialog"
import { ViolationDetailView } from "@/components/violations/violation-detail"
import { ViolationSection } from "@/components/violations/violation-rows"
import { usePageTitle } from "@/hooks/usePageTitle"
import { getAvatarUrl, getDisplayName, logout, type User } from "@/lib/auth"
import { logger } from "@/lib/logger"
import { APPEAL_URL, TERMS_URL } from "@/lib/sanctions"
import { getSubscriptionStatus, openBillingPortal } from "@/services/guilds"
import { getViolations } from "@/services/violations"
import type { SubscriptionData } from "@/types/api"
import type { SubjectSanctionStatus, ViolationGroup } from "@/types/violations"

/** `/violations` n'a pas répondu : le statut du compte porte déjà le motif. */
function groupsFromStatus(status: SubjectSanctionStatus): ViolationGroup[] {
  const sanction = status.sanctions.at(0)
  if (!sanction) return []
  const date = sanction.sanctioned_at ?? new Date().toISOString()
  return [
    {
      group_id: sanction.group_id,
      grouped: true,
      level: sanction.level,
      actions: [sanction.action],
      active_actions: [sanction.action],
      active: true,
      reason: sanction.reason,
      case_count: 1,
      references: status.sanctions.map((s) => s.reference),
      subjects: [{ subject_type: status.subject_type, subject_id: status.subject_id }],
      created_at: date,
      updated_at: date,
      enforcement: null,
    },
  ]
}

/**
 * Remplace tout le dashboard pour un compte suspendu. Seuls `/auth/*`,
 * `/violations*` et la facturation répondent encore : l'écran n'utilise rien d'autre.
 */
export function SuspendedScreen({ status, user }: { status: SubjectSanctionStatus; user: User }) {
  const { t } = useTranslation()
  usePageTitle(t("violations.suspended.title"))
  const [groups, setGroups] = useState<ViolationGroup[]>([])
  const [opened, setOpened] = useState<string | null>(null)
  const [contesting, setContesting] = useState(false)

  useEffect(() => {
    let active = true
    getViolations({ limit: 50 })
      .then((data) => active && setGroups(data))
      .catch((e) => logger.warn("sanctions", "Failed to load violations on suspended screen", e))
    return () => {
      active = false
    }
  }, [])

  if (opened) {
    return (
      <FullScreen>
        <ViolationDetailView
          key={opened}
          groupId={opened}
          back={{ label: t("violations.suspended.backToSummary"), onClick: () => setOpened(null) }}
        />
      </FullScreen>
    )
  }

  const found = groups.filter((g) => g.active)
  const current = found.length > 0 ? found : groupsFromStatus(status)
  const signOut = async () => {
    await logout()
    window.location.reload()
  }

  return (
    <FullScreen>
      <LauncherPage
        person={{ name: getDisplayName(user), image: getAvatarUrl(user.user_id, user.avatar, user.avatar_url) }}
        title={t("violations.suspended.title")}
        description={t("violations.suspended.description")}
        primary={{ label: t("violations.contest.action"), onClick: () => setContesting(true) }}
        actions={
          <Action icon={RefreshIcon} label={t("violations.suspended.recheck")} onClick={() => window.location.reload()} />
        }
      >
        {current.length === 0 && (
          <Notice tone="warning" title={t("violations.suspended.emptyTitle")}>
            {t("violations.suspended.emptyDescription")}
          </Notice>
        )}
        <ViolationSection title={t("violations.suspended.why")} groups={current} onOpen={setOpened} />
        <ViolationSection title={t("violations.list.past")} groups={groups.filter((g) => !g.active)} onOpen={setOpened} />
        <Section>
          <BillingRow />
          <LinkRow label={t("violations.terms")} description={t("violations.termsDescription")} href={TERMS_URL} />
          <LinkRow label={t("navUser.logOut")} onClick={() => void signOut()} />
        </Section>
      </LauncherPage>
      {contesting && (
        <ContestDialog
          references={current.flatMap((g) => g.references)}
          url={APPEAL_URL}
          onClose={() => setContesting(false)}
        />
      )}
    </FullScreen>
  )
}

/**
 * Une sanction ne gèle pas l'argent de quelqu'un : le portail reste ouvert. La
 * ligne ne disparaît que si l'on sait qu'il n'y a rien à gérer, jamais sur un silence.
 */
function BillingRow() {
  const { t } = useTranslation()
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null)

  useEffect(() => {
    let active = true
    getSubscriptionStatus()
      .then((data) => active && setSubscription(data))
      .catch((e) => logger.warn("sanctions", "Subscription status unavailable", e))
    return () => {
      active = false
    }
  }, [])

  const openPortal = async () => {
    try {
      window.location.href = await openBillingPortal()
    } catch (e) {
      logger.warn("sanctions", "Failed to open billing portal", e)
      toast.error(t("violations.suspended.billingError"))
    }
  }

  if (subscription && !subscription.tier && !subscription.stripe_customer_id) return null
  return (
    <LinkRow
      label={t("violations.suspended.billingAction")}
      description={t("violations.suspended.billingDescription")}
      onClick={() => void openPortal()}
    />
  )
}
