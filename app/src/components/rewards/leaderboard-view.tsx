import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { EmptyState, ListPage, ListRow, Pager, type KitBack, type KitForm } from "@/components/kit"
import { UsersIcon } from "@/components/kit/icons"
import { logger } from "@/lib/logger"
import { RK, formatNumber } from "@/lib/rewards"
import { resolveMembers, searchMembers, type GuildMember } from "@/services/members"
import { getLeaderboard, type Leaderboard, type LeaderboardMember, type RewardModuleId } from "@/services/rewards"

interface LeaderboardViewProps {
  guildId: string
  moduleId: RewardModuleId
  /** Nom de la monnaie, pour l'Économie. */
  currency?: string
  back: KitBack
  form?: KitForm
}

interface Result {
  /** Demande à laquelle il répond : une autre est en cours si elle a changé. */
  key: string
  board?: Leaderboard
  people?: GuildMember[]
  failed?: boolean
}

/** Classement du serveur, en lecture seule. */
export function LeaderboardView({ guildId, moduleId, currency, back, form }: LeaderboardViewProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const search = query.trim()
  const key = `${search}|${page}|${attempt}`

  useEffect(() => {
    let cancelled = false
    const load = async (): Promise<Result> => {
      if (search) {
        const { members } = await searchMembers(guildId, search)
        const memberIds = members.map((m) => m.id)
        if (memberIds.length === 0) return { key, board: { page: 1, pages: 1, total: 0, members: [] }, people: [] }
        return { key, board: await getLeaderboard(guildId, moduleId, { page, memberIds }), people: members }
      }
      const board = await getLeaderboard(guildId, moduleId, { page })
      // Sans les noms, le classement reste lisible par identifiants.
      const people = await resolveMembers(guildId, board.members.map((m) => m.member_id))
        .then((r) => r.members)
        .catch(() => [])
      return { key, board, people }
    }
    const timer = setTimeout(
      () =>
        load()
          .catch((e): Result => {
            logger.error(`module:${moduleId}`, "Leaderboard failed", e)
            return { key, failed: true }
          })
          .then((next) => !cancelled && setResult(next)),
      search ? 300 : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [guildId, moduleId, search, page, key])

  const { board, people } = result ?? {}
  const cells = (m: LeaderboardMember) =>
    moduleId === "economy"
      ? [`${formatNumber(m.balance ?? 0)} ${currency}`]
      : [
          m.level ? (m.level_name ?? t(`${RK}.leaderboard.level`, { level: m.level })) : t(`${RK}.leaderboard.noLevel`),
          `${formatNumber(m.xp ?? 0)} XP`,
        ]

  return (
    <ListPage
      title={t(`${RK}.leaderboard.title`)}
      back={back}
      form={form}
      search={{
        value: query,
        onChange: (value) => {
          setQuery(value)
          setPage(1)
        },
        placeholder: t(`${RK}.leaderboard.search`),
      }}
      loading={!result || (Boolean(result.failed) && result.key !== key)}
      error={result?.failed && result.key === key ? t(`${RK}.leaderboard.error`) : null}
      onRetry={() => setAttempt((n) => n + 1)}
    >
      {board && board.members.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title={t(`${RK}.leaderboard.${search ? "noResult" : "empty"}`)}
          description={t(`${RK}.leaderboard.${search ? "noResultHint" : `emptyHint_${moduleId}`}`)}
        />
      ) : (
        <div>
          {board?.members.map((m) => {
            const person = people?.find((p) => p.id === m.member_id)
            const name = person?.display_name ?? m.member_id
            return (
              <ListRow
                key={m.member_id}
                reference={`#${formatNumber(m.rank)}`}
                person={{ name, image: person?.avatar_url }}
                title={name}
                cells={cells(m)}
              />
            )
          })}
        </div>
      )}
      {board && <Pager page={board.page} pages={board.pages} onChange={setPage} disabled={result?.key !== key} />}
    </ListPage>
  )
}
