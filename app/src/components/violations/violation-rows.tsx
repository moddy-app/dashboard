import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Action, ItemRow, Section, Status } from "@/components/kit"
import { ServersIcon, UserIcon } from "@/components/kit/icons"
import { splitReason } from "@/components/cases/case-appearance"
import { useEntity } from "@/components/cases/use-entity"
import { useSanctions } from "@/contexts/SanctionContext"
import { relativeTime } from "@/lib/cases"
import { LEVEL_TONE } from "@/lib/sanctions"
import type { ViolationGroup } from "@/types/violations"

/** Au-delà, la suite se déplie. */
const VISIBLE = 5

interface ViolationSectionProps {
  title: string
  groups: ViolationGroup[]
  onOpen: (groupId: string) => void
}

export function ViolationSection({ title, groups, onOpen }: ViolationSectionProps) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  if (groups.length === 0) return null
  return (
    <Section
      title={title}
      action={
        !all && groups.length > VISIBLE && (
          <Action label={t("violations.list.showAll", { count: groups.length })} onClick={() => setAll(true)} />
        )
      }
    >
      {groups.slice(0, all ? undefined : VISIBLE).map((group) => (
        <ViolationRow key={group.group_id} group={group} onOpen={() => onOpen(group.group_id)} />
      ))}
    </Section>
  )
}

/** Une ligne par infraction, même quand elle vise à la fois le compte et des serveurs. */
function ViolationRow({ group, onOpen }: { group: ViolationGroup; onOpen: () => void }) {
  const { t, i18n } = useTranslation()
  const { user } = useSanctions()
  const servers = group.subjects.filter((s) => s.subject_type === "discord_guild")
  const self = group.subjects.some((s) => s.subject_type === "discord_user")
  const me = useEntity("discord_user", self ? user.subject_id : null)
  const first = useEntity("discord_guild", servers[0]?.subject_id)
  const second = useEntity("discord_guild", servers[1]?.subject_id)

  const targets = [
    self && t("violations.subject.youTitle"),
    servers[0] && first.name,
    servers[1] && second.name,
    servers.length > 2 && t("violations.list.moreServers", { count: servers.length - 2 }),
  ].filter(Boolean)

  return (
    <ItemRow
      icon={self ? UserIcon : ServersIcon}
      image={self ? me.image : first.image}
      title={splitReason(group.reason).line}
      description={`${targets.join(", ")} · ${relativeTime(group.created_at, i18n.language)}`}
      tag={group.active && <Status tone={LEVEL_TONE[group.level]} label={t(`violations.level.${group.level}`)} />}
      onOpen={onOpen}
    />
  )
}
