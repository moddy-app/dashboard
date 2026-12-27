import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { Action, ActionRow, EmptyState, Modal, ModalText, Section, SettingsPage } from "@/components/kit"
import { BanIcon, CheckIcon, DurationIcon } from "@/components/kit/icons"
import { logger } from "@/lib/logger"
import { errorCode } from "@/lib/staff"
import { cancelAbsence, decideAbsence, getAbsences } from "@/services/team"
import type { TeamAbsence } from "@/types/staff"

const E = "team.absences"

export function AbsencesList({ guildId, onBack }: { guildId: string; onBack: () => void }) {
  const { t, i18n } = useTranslation()
  const [data, setData] = useState<{ pending: TeamAbsence[]; approved: TeamAbsence[]; at: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refusing, setRefusing] = useState<TeamAbsence | null>(null)
  const [reason, setReason] = useState("")

  const load = useCallback(
    () =>
      Promise.all([getAbsences(guildId, "pending"), getAbsences(guildId, "approved")]).then(
        ([pending, approved]) => {
          setData({ pending, approved, at: Date.now() })
          setError(null)
        },
        (e) => {
          logger.error("team", "Absences failed", e)
          setError(t("team.loadFailed"))
        }
      ),
    [guildId, t]
  )
  useEffect(() => {
    void load()
  }, [load])

  const act = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action()
      toast.success(t(done))
      setRefusing(null)
    } catch (e) {
      logger.error("team", "Absence action failed", e)
      toast.error(t(`team.errors.${errorCode(e)}`, { defaultValue: t("team.errors.unavailable") }))
    }
    await load()
  }

  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { day: "numeric", month: "long" })
  const now = data?.at ?? 0
  const row = (a: TeamAbsence, actions: React.ReactNode) => (
    <ActionRow
      key={a.id}
      label={a.member.name ?? a.user_id}
      description={[t(`${E}.range`, { from: day(a.starts_at), to: day(a.ends_at) }), a.reason].filter(Boolean).join(" · ")}
      image={a.member.avatar_url ?? undefined}
    >
      {actions}
    </ActionRow>
  )
  const current = data?.approved.filter((a) => new Date(a.ends_at).getTime() > now) ?? []
  const groups = [
    { id: "current", items: current.filter((a) => new Date(a.starts_at).getTime() <= now) },
    { id: "upcoming", items: current.filter((a) => new Date(a.starts_at).getTime() > now) },
  ]

  return (
    <SettingsPage
      title={t(`${E}.title`)}
      back={{ label: t("team.title"), onClick: onBack }}
      loading={!data && !error}
      error={error}
      onRetry={() => void load()}
    >
      {data && data.pending.length === 0 && current.length === 0 && (
        <EmptyState icon={DurationIcon} title={t(`${E}.empty`)} description={t(`${E}.emptyDescription`)} />
      )}
      {data && data.pending.length > 0 && (
        <Section title={t(`${E}.pending`)}>
          {data.pending.map((a) =>
            row(
              a,
              <>
                <Action label={t(`${E}.refuse`)} icon={BanIcon} onClick={() => { setReason(""); setRefusing(a) }} />
                <Action label={t(`${E}.approve`)} icon={CheckIcon} onClick={() => void act(() => decideAbsence(guildId, a.id, true), `${E}.approved`)} />
              </>
            )
          )}
        </Section>
      )}
      {groups.filter((g) => g.items.length).map((g) => (
        <Section key={g.id} title={t(`${E}.${g.id}`)}>
          {g.items.map((a) =>
            row(a, <Action label={t(`${E}.cancel`)} icon={BanIcon} onClick={() => void act(() => cancelAbsence(guildId, a.id), `${E}.cancelled`)} />)
          )}
        </Section>
      ))}
      {refusing && (
        <Modal
          title={t(`${E}.refuseTitle`)}
          onClose={() => setRefusing(null)}
          submit={{ label: t(`${E}.refuse`), onClick: () => void act(() => decideAbsence(guildId, refusing.id, false, reason.trim() || undefined), `${E}.refused`) }}
        >
          <ModalText label={t("team.reason")} placeholder={t("team.reasonPlaceholder")} value={reason} onChange={setReason} maxLength={500} />
        </Modal>
      )}
    </SettingsPage>
  )
}
