import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useParams, useSearchParams } from "react-router-dom"

import { EmptyState, LinkRow, ListGroup, ListPage, ListRow, Section, Status } from "@/components/kit"
import { UsersIcon } from "@/components/kit/icons"
import { Applications } from "@/components/recruitment/applications"
import { AbsencesList } from "@/components/staff/absences-views"
import { MemberView } from "@/components/staff/member-views"
import { useGuildContext } from "@/contexts/GuildContext"
import { ApiError } from "@/lib/auth"
import { logger } from "@/lib/logger"
import { findGrade, normalizeStaffConfig } from "@/lib/staff"
import { getTeamAccess, getTeamMembers } from "@/services/team"
import type { StaffConfig, TeamAccess, TeamMember } from "@/types/staff"

export function GuildTeamPage() {
  const { guildId = "" } = useParams<{ guildId: string }>()
  const [params, setParams] = useSearchParams()
  const view = params.get("view")
  if (view === "applications") {
    return (
      <Applications
        key={guildId}
        guildId={guildId}
        openId={params.get("application")}
        onOpen={(id) =>
          setParams((prev) => {
            const next = new URLSearchParams(prev)
            if (id) next.set("application", id)
            else next.delete("application")
            return next
          })
        }
      />
    )
  }
  return <Team key={guildId} guildId={guildId} />
}

function Team({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const { modules, roles, isGuildReady } = useGuildContext()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState<{ access: TeamAccess; members: TeamMember[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([getTeamAccess(guildId), getTeamMembers(guildId)]).then(
      ([access, members]) => {
        if (!active) return
        setData({ access, members })
        setError(null)
      },
      (e) => {
        logger.error("team", "Load failed", e)
        if (!active) return
        setError(e instanceof ApiError && e.isForbidden ? t("team.denied") : t("team.loadFailed"))
      }
    )
    return () => {
      active = false
    }
  }, [guildId, attempt, t])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const config: StaffConfig = normalizeStaffConfig(modules.staff)
  const roleName = (gradeId: string) => {
    const role = roles.find((r) => String(r.id) === findGrade(config, gradeId)?.grade.role_id)
    return role?.name ?? t("modules.staff.hierarchy.missingRole")
  }

  if (!data || !isGuildReady) {
    return <ListPage title={t("team.title")} loading={!error} error={error} onRetry={reload}>{null}</ListPage>
  }

  const selected = data.members.find((m) => m.user_id === params.get("member"))
  if (selected) {
    return (
      <MemberView
        guildId={guildId}
        member={selected}
        config={config}
        access={data.access}
        roleName={roleName}
        onChanged={reload}
        onBack={() => setParams({})}
      />
    )
  }
  const view = params.get("view")
  if (view === "absences") return <AbsencesList guildId={guildId} onBack={() => setParams({})} />

  const query = search.trim().toLowerCase()
  const shown = data.members.filter((m) => !query || `${m.name} ${m.username}`.toLowerCase().includes(query))
  const poleOfLadder = (ladderId: string) => config.ladders.find((l) => l.id === ladderId)?.pole_id ?? null
  // Une personne apparaît dans chacun de ses pôles, avec tous ses postes.
  const groups = [...config.poles.map((p) => ({ id: p.id, label: p.name })), { id: null, label: t("team.noPole") }]
    .map((g) => ({ ...g, members: shown.filter((m) => m.posts.some((p) => (config.poles.some((x) => x.id === poleOfLadder(p.ladder_id)) ? poleOfLadder(p.ladder_id) : null) === g.id)) }))
    .filter((g) => g.members.length > 0)
  const away = data.members.filter((m) => m.absence).length

  return (
    <ListPage
      title={t("team.title")}
      search={{ value: search, onChange: setSearch, placeholder: t("team.search") }}
    >
      {(data.access.functions.absences || data.access.functions.recruitment) && (
        <Section>
          {data.access.functions.absences && (
            <LinkRow label={t("team.absences.title")} value={away ? t("team.awayCount", { count: away }) : undefined} onClick={() => setParams({ view: "absences" })} />
          )}
          {data.access.functions.recruitment && (
            <LinkRow label={t("team.applications.title")} to={`/servers/${guildId}/team?view=applications`} />
          )}
        </Section>
      )}
      {groups.length === 0 ? (
        <EmptyState icon={UsersIcon} title={t(query ? "team.noMatch" : "team.empty")} description={query ? undefined : t("team.emptyDescription")} />
      ) : (
        groups.map((group) => (
          <ListGroup key={group.id ?? "none"} label={group.label} count={group.members.length}>
            {group.members.map((m) => (
              <ListRow
                key={m.user_id}
                person={{ name: m.name, image: m.avatar_url }}
                title={m.name}
                tag={m.absence && <Status tone="warning" label={t("team.away")} />}
                cells={[m.posts.map((p) => roleName(p.grade_id)).join(", ")]}
                onOpen={() => setParams({ member: m.user_id })}
              />
            ))}
          </ListGroup>
        ))
      )}
    </ListPage>
  )
}
