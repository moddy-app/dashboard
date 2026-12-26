import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import {
  Action,
  ActionRow,
  DetailSection,
  LoadMore,
  Modal,
  ModalFields,
  ModalText,
  MoreMenu,
  Section,
  SelectRow,
  SettingsPage,
  Timeline,
  TimelineEvent,
} from "@/components/kit"
import { AddIcon, ArrowDownIcon, ArrowUpIcon, BanIcon, TrashIcon } from "@/components/kit/icons"
import { absoluteTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { errorCode, findGrade } from "@/lib/staff"
import { changeRank, getTeamEvents } from "@/services/team"
import type { RankKind, StaffConfig, TeamAccess, TeamEvent, TeamMember } from "@/types/staff"

const E = "team"

interface Props {
  guildId: string
  member: TeamMember
  config: StaffConfig
  access: TeamAccess
  roleName: (gradeId: string) => string
  onChanged: () => void
  onBack: () => void
}

interface Pending {
  kind: RankKind
  ladderId?: string
  /** Grades proposés ; vide pour un retrait. */
  choices: string[]
}

export function MemberView({ guildId, member, config, access, roleName, onChanged, onBack }: Props) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<Pending | null>(null)
  const [version, setVersion] = useState(0)
  const manageable = new Set(access.manageable_grade_ids)
  const ranks = access.functions.ranks

  const held = new Set(member.posts.map((p) => p.ladder_id))
  const addable = config.ladders.filter((l) => !held.has(l.id)).flatMap((l) => l.grades.map((g) => g.id)).filter((id) => manageable.has(id))
  const pole = (ladderId: string) => config.poles.find((p) => p.id === config.ladders.find((l) => l.id === ladderId)?.pole_id)?.name

  return (
    <SettingsPage
      title={member.name}
      description={`@${member.username}`}
      back={{ label: t(`${E}.title`), onClick: onBack }}
      primary={ranks && addable.length ? { label: t(`${E}.addPost`), icon: AddIcon, onClick: () => setPending({ kind: "add_post", choices: addable }) } : undefined}
    >
      <Section title={t(`${E}.posts`)}>
        {member.posts.map((post) => {
          const found = findGrade(config, post.grade_id)
          const grades = found?.ladder.grades ?? []
          const up = grades.slice(0, found?.index ?? 0).map((g) => g.id).filter((id) => manageable.has(id)).reverse()
          const down = grades.slice((found?.index ?? 0) + 1).map((g) => g.id).filter((id) => manageable.has(id))
          return (
            <ActionRow key={post.ladder_id} label={roleName(post.grade_id)} description={pole(post.ladder_id)}>
              {ranks && post.manageable && (
                <>
                  {up.length > 0 && <Action label={t(`${E}.promote`)} icon={ArrowUpIcon} onClick={() => setPending({ kind: "promote", ladderId: post.ladder_id, choices: up })} />}
                  <MoreMenu
                    items={[
                      ...(down.length ? [{ label: t(`${E}.demote`), icon: ArrowDownIcon, onSelect: () => setPending({ kind: "demote", ladderId: post.ladder_id, choices: down }) }] : []),
                      { label: t(`${E}.removePost`), icon: TrashIcon, onSelect: () => setPending({ kind: "remove_post", ladderId: post.ladder_id, choices: [] }) },
                    ]}
                  />
                </>
              )}
            </ActionRow>
          )
        })}
      </Section>

      <History key={version} guildId={guildId} userId={member.user_id} />

      {ranks && member.can_dismiss && (
        <Section>
          <ActionRow label={t(`${E}.dismiss`)} description={t(`${E}.dismissHint`)}>
            <Action label={t(`${E}.dismissAction`)} icon={BanIcon} onClick={() => setPending({ kind: "dismiss", choices: [] })} />
          </ActionRow>
        </Section>
      )}

      {pending && (
        <RankModal
          guildId={guildId}
          member={member}
          pending={pending}
          roleName={roleName}
          onClose={() => setPending(null)}
          onDone={() => {
            setPending(null)
            setVersion((v) => v + 1)
            onChanged()
          }}
        />
      )}
    </SettingsPage>
  )
}

function RankModal({ guildId, member, pending, roleName, onClose, onDone }: { guildId: string; member: TeamMember; pending: Pending; roleName: (id: string) => string; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const { kind, ladderId, choices } = pending
  const [grade, setGrade] = useState(choices[0])
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  const submit = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await changeRank(guildId, member.user_id, {
        kind,
        ...(ladderId ? { ladder_id: ladderId } : {}),
        ...(grade ? { grade_id: grade } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      })
      toast.success(t(`${E}.done.${kind}`, { name: member.name }))
      onDone()
    } catch (e) {
      logger.error("team", "Rank change failed", e)
      const message = t(`${E}.errors.${errorCode(e)}`, { defaultValue: t(`${E}.errors.unavailable`) })
      setError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={t(`${E}.modal.${kind}`, { name: member.name })}
      description={kind === "dismiss" ? t(`${E}.dismissHint`) : kind === "remove_post" ? t(`${E}.removePostHint`) : undefined}
      onClose={onClose}
      submit={{ label: t(`${E}.confirm.${kind}`), onClick: () => void submit(), pending: busy }}
    >
      {choices.length > 0 && (
        <ModalFields>
          <SelectRow label={t(`${E}.grade`)} value={grade ?? ""} onChange={setGrade} error={error} options={choices.map((id) => ({ value: id, label: roleName(id) }))} />
        </ModalFields>
      )}
      <ModalText label={t(`${E}.reason`)} placeholder={t(`${E}.reasonPlaceholder`)} value={reason} onChange={setReason} maxLength={500} error={choices.length ? undefined : error} />
    </Modal>
  )
}

function History({ guildId, userId }: { guildId: string; userId: string }) {
  const { t, i18n } = useTranslation()
  const [state, setState] = useState<{ events: TeamEvent[]; next: string | null } | null>(null)

  const load = useCallback(
    (before?: string) =>
      getTeamEvents(guildId, userId, before).then(
        (page) => setState((prev) => ({ events: before && prev ? [...prev.events, ...page.events] : page.events, next: page.next })),
        (e) => logger.error("team", "History failed", e)
      ),
    [guildId, userId]
  )
  useEffect(() => {
    void load()
  }, [load])

  if (!state?.events.length) return null
  return (
    <DetailSection inset title={t(`${E}.history`)}>
      <Timeline>
        {state.events.map((event) => (
          <TimelineEvent key={event.id} icon={event.kind === "demoted" || event.kind === "post_removed" || event.kind === "dismissed" ? ArrowDownIcon : ArrowUpIcon} meta={absoluteTime(event.created_at, i18n.language)}>
            {t(`${E}.events.${event.kind}`, { from: event.from_name ?? "", to: event.to_name ?? "" })}
            {event.reason ? ` « ${event.reason} »` : ""}
          </TimelineEvent>
        ))}
      </Timeline>
      {state.next && <LoadMore key={state.next} onVisible={() => void load(state.next as string)} />}
    </DetailSection>
  )
}
