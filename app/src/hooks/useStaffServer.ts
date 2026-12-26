import { useEffect, useState } from "react"

import { useGuildContext } from "@/contexts/GuildContext"
import { ApiError } from "@/lib/auth"
import { logger } from "@/lib/logger"
import { getGuildDiscordData } from "@/services/guilds"
import { CHANNEL_TYPES } from "@/types/api"
import type { Channel, Role, TicketsStaffServer } from "@/types/api"

/** Un serveur où se règle une partie des tickets : ses listes, et ce qu'on peut y faire. */
export interface TicketsServer {
  /** Un autre serveur que celui de la page. */
  remote: boolean
  name: string
  channels: Channel[]
  roles: Role[]
  /** Sans accès, `channels` et `roles` ne contiennent que ce que la configuration cite. */
  editable: boolean
  /** Moddy n'y est plus. */
  gone: boolean
  loading: boolean
  failed: boolean
  retry: () => void
}

type Lists = { id: string; channels: Channel[]; roles: Role[]; status: "ready" | "failed" | "forbidden" }

const toRole = (r: TicketsStaffServer["roles"][number]): Role => ({
  ...r,
  position: 0,
  permissions: "0",
  mentionable: false,
  managed: false,
  hoist: false,
})

const toCategory = (c: TicketsStaffServer["categories"][number]): Channel => ({
  ...c,
  type: CHANNEL_TYPES.CATEGORY,
  position: 0,
  parent_id: null,
  permission_overwrites: [],
  topic: null,
})

/**
 * Le serveur d'où l'équipe répond aux tickets par MP. `staffGuildId` vient du
 * brouillon, `saved` décrit celui qui est enregistré : ils diffèrent tant que le
 * changement n'est pas enregistré. `undefined` : pas encore lu, on attend avant de
 * demander des listes auxquelles la personne n'a peut-être pas droit.
 */
export function useStaffServer(staffGuildId: string | null, saved: TicketsStaffServer | null | undefined): TicketsServer {
  const { channels, roles, guilds, guildDetail } = useGuildContext()
  const [lists, setLists] = useState<Lists | null>(null)
  const [attempt, setAttempt] = useState(0)

  const known = saved && saved.staff_guild_id === staffGuildId ? saved : null
  const pending = saved === undefined
  const gone = known?.bot_present === false
  const readOnly = known !== null && (!known.editable || gone)

  useEffect(() => {
    if (!staffGuildId || pending || readOnly) return
    let cancelled = false
    getGuildDiscordData(staffGuildId).then(
      (data) => {
        if (cancelled) return
        // Un serveur a toujours au moins @everyone : vide, Discord n'a pas répondu.
        const ready = Boolean(data.channels) && data.roles?.length > 0
        setLists({
          id: staffGuildId,
          channels: data.channels ?? [],
          roles: data.roles ?? [],
          status: ready ? "ready" : "failed",
        })
      },
      (e) => {
        logger.warn("module:tickets", "Staff server failed", e)
        if (cancelled) return
        const forbidden = e instanceof ApiError && e.isForbidden
        setLists({ id: staffGuildId, channels: [], roles: [], status: forbidden ? "forbidden" : "failed" })
      }
    )
    return () => {
      cancelled = true
    }
  }, [staffGuildId, pending, readOnly, attempt])

  const retry = () => {
    setLists(null)
    setAttempt((n) => n + 1)
  }

  if (!staffGuildId) {
    return {
      remote: false,
      name: guildDetail?.name ?? "",
      channels,
      roles,
      editable: true,
      gone: false,
      loading: false,
      failed: false,
      retry,
    }
  }

  const base = {
    remote: true,
    name: guilds.find((g) => String(g.id) === staffGuildId)?.name ?? known?.name ?? staffGuildId,
    gone,
    retry,
  }
  // Une réponse arrivée pour un autre serveur ne doit jamais remplir ces listes.
  const current = lists?.id === staffGuildId ? lists : null
  if (readOnly || current?.status === "forbidden") {
    return {
      ...base,
      channels: (known?.categories ?? []).map(toCategory),
      roles: (known?.roles ?? []).map(toRole),
      editable: false,
      loading: false,
      failed: false,
    }
  }
  return {
    ...base,
    channels: current?.channels ?? [],
    roles: current?.roles ?? [],
    editable: true,
    loading: current === null,
    failed: current?.status === "failed",
  }
}
