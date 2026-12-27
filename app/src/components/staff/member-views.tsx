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
  RoleRow,
  SettingsPage,
  Timeline,
  TimelineEvent,
} from "@/components/kit"
import { ArrowDownIcon, ArrowUpIcon, BanIcon, StaffIcon, TrashIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { absoluteTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { deduceRank, errorCode } from "@/lib/staff"
import { changeRank, getTeamEvents } from "@/services/team"
import type { StaffConfig, TeamAccess, TeamEvent, TeamMember } from "@/types/staff"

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

/** `rank` : on choisit un rôle, le reste s'en déduit. */
type Pending = { kind: "rank" } | { kind: "remove_post"; ladderId: string } | { kind: "dismiss" }

export function MemberView({ guildId, member, config, access, roleName, onChanged, onBack }: Props) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<Pending | null>(null)
  const [version, setVersion] = useState(0)
  const manageable = new Set(access.manageable_grade_ids)
  const ranks = access.functions.ranks

  const held = new Set(member.posts.map((p) => p.grade_id))
  const roleIds = config.ladders.flatMap((l) => l.grades).filter((g) => manageable.has(g.id) && !held.has(g.id)).map((g) => g.role_id)
  const pole = (ladderId: string) => config.poles.find((p) => p.id === config.ladders.find((l) => l.id === ladderId)?.pole_id)?.name

  return (
    <SettingsPage
      title={member.name}
      description={`@${member.username}`}
      back={{ label: t(`${E}.title`), onClick: onBack }}
      primary={ranks && roleIds.length ? { label: t(`${E}.changeRank`), icon: StaffIcon, onClick: () => setPending({ kind: "rank" }) } : undefined}
    >
      <Section title={t(`${E}.posts`)}>
        {member.posts.map((post) => (
          <ActionRow key={post.ladder_id} label={roleName(post.grade_id)} description={pole(post.ladder_id)}>
            {ranks && post.manageable && (
              <MoreMenu items={[{ label: t(`${E}.removePost`), icon: TrashIcon, onSelect: () => setPending({ kind: "remove_post", ladderId: post.ladder_id }) }]} />
            )}
          </ActionRow>
        ))}
      </Section>

      <History key={version} guildId={guildId} userId={member.user_id} />

      {ranks && member.can_dismiss && (
        <Section>
          <ActionRow label={t(`${E}.dismiss`)} description={t(`${E}.dismissHint`)}>
            <Action label={t(`${E}.dismissAction`)} icon={BanIcon} onClick={() => setPending({ kind: "dismiss" })} />
          </ActionRow>
        </Section>
      )}

      {pending && (
        <RankModal
          guildId={guildId}
          member={member}
          pending={pending}
          config={config}
          roleIds={roleIds}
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

interface RankModalProps {
  guildId: string
  member: TeamMember
  pending: Pending
  config: StaffConfig
  /** Rôles que ce compte peut donner à cette personne. */
  roleIds: string[]
  roleName: (gradeId: string) => string
  onClose: () => void
  onDone: () => void
}

function RankModal({ guildId, member, pending, config, roleIds, roleName, onClose, onDone }: RankModalProps) {
  const { t } = useTranslation()
  const { roles } = useGuildContext()
  const [roleId, setRoleId] = useState<string | null>(null)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  const picking = pending.kind === "rank"
  const change = picking && roleId ? deduceRank(config, member.posts, roleId) : null
  const kind = picking ? change?.kind : pending.kind
  const meaning = change && t(`${E}.meaning.${change.kind}`, { from: change.fromId ? roleName(change.fromId) : "", to: roleName(change.gradeId) })

  const submit = async () => {
    if (!kind) return setError(t(`${E}.pickRole`))
    setBusy(true)
    setError(undefined)
    try {
      await changeRank(guildId, member.user_id, {
        kind,
        ...(change ? { ladder_id: change.ladderId, grade_id: change.gradeId } : {}),
        ...(pending.kind === "remove_post" ? { ladder_id: pending.ladderId } : {}),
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
      title={t(`${E}.modal.${pending.kind}`, { name: member.name })}
      description={pending.kind === "dismiss" ? t(`${E}.dismissHint`) : pending.kind === "remove_post" ? t(`${E}.removePostHint`) : undefined}
      onClose={onClose}
      submit={{ label: t(`${E}.confirm.${kind ?? "rank"}`), onClick: () => void submit(), pending: busy }}
    >
      {picking && (
        <ModalFields>
          <RoleRow
            label={t(`${E}.newRole`)}
            description={meaning ?? undefined}
            value={roleId}
            onChange={(id) => {
              setRoleId(id)
              setError(undefined)
            }}
            roles={roles.filter((r) => roleIds.includes(String(r.id)))}
            placeholder={t(`${E}.pickRole`)}
            error={error}
          />
        </ModalFields>
      )}
      <ModalText label={t(`${E}.reason`)} placeholder={t(`${E}.reasonPlaceholder`)} value={reason} onChange={setReason} maxLength={500} error={picking ? undefined : error} />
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
