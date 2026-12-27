import type { CustomMessage } from "@/lib/custom-messages"
import { logger } from "@/lib/logger"

// Les messages commencés et pas encore envoyés, gardés dans le navigateur : on
// peut quitter l'éditeur, ou fermer l'onglet, sans rien perdre.

export interface StoredDraft {
  id: string
  message: CustomMessage
  saved_at: string
}

/** Au-delà, le plus ancien s'en va. */
const MAX = 10

const keyOf = (guildId: string) => `moddy_message_drafts:${guildId}`

export function listDrafts(guildId: string): StoredDraft[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(keyOf(guildId)) ?? "[]")
    return Array.isArray(stored) ? (stored as StoredDraft[]).filter((d) => Array.isArray(d?.message?.blocks)) : []
  } catch (e) {
    logger.warn("messages", "Drafts not readable", e)
    return []
  }
}

function write(guildId: string, drafts: StoredDraft[]) {
  try {
    if (drafts.length) localStorage.setItem(keyOf(guildId), JSON.stringify(drafts.slice(0, MAX)))
    else localStorage.removeItem(keyOf(guildId))
  } catch (e) {
    logger.warn("messages", "Draft not kept", e)
  }
}

export function keepDraft(guildId: string, id: string, message: CustomMessage) {
  const draft = { id, message, saved_at: new Date().toISOString() }
  write(guildId, [draft, ...listDrafts(guildId).filter((d) => d.id !== id)])
}

export function dropDraft(guildId: string, id: string) {
  write(guildId, listDrafts(guildId).filter((d) => d.id !== id))
}
