import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { useGuildContext } from "@/contexts/GuildContext"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { readModuleState } from "@/lib/modules"
import { WELCOME_KINDS, readWelcomeEntries, type WelcomeEntry, type WelcomeKind } from "@/lib/welcome"
import { deleteWelcomeBackground } from "@/services/welcome-image"
import type { WelcomeChannelConfig, WelcomeDmConfig } from "@/types/api"

const LOG = "module:welcome"

/** Les messages des deux modules, et de quoi les écrire. */
export function useWelcome() {
  const { t } = useTranslation()
  const { modules, selectedGuildId, updateModule, disableModule } = useGuildContext()
  // Écriture en cours : l'écran montre déjà le résultat, et revient en arrière si elle échoue.
  const [writing, setWriting] = useState<{ kind: WelcomeKind; next: WelcomeEntry[]; id?: string } | null>(null)

  const read = (kind: WelcomeKind) =>
    writing?.kind === kind
      ? writing.next
      : readWelcomeEntries(modules[WELCOME_KINDS[kind].moduleId] as unknown as WelcomeChannelConfig | WelcomeDmConfig)
  const entries: Record<WelcomeKind, WelcomeEntry[]> = { channel: read("channel"), dm: read("dm") }

  const stateOf = (kind: WelcomeKind) =>
    (modules[WELCOME_KINDS[kind].moduleId] as { state?: string } | undefined)?.state

  /** Écrit la liste complète d'un côté ; une liste vide retire la config. L'erreur remonte. */
  const persist = async (kind: WelcomeKind, next: WelcomeEntry[], id?: string) => {
    const { moduleId } = WELCOME_KINDS[kind]
    // Page en pause : le premier message de l'autre côté ne la relance pas.
    const other = stateOf(kind === "dm" ? "channel" : "dm")
    const state = modules[moduleId] ? stateOf(kind) : readModuleState(other) === "paused" ? "paused" : undefined
    setWriting({ kind, next, id })
    try {
      if (next.length === 0) await disableModule(moduleId)
      else await updateModule(moduleId, { version: 2, messages: next, ...(state ? { state } : {}) })
    } finally {
      setWriting(null)
    }
  }

  /** Le fond envoyé ne sert plus à rien. Son oubli ne gêne personne : on n'affiche pas l'échec. */
  const dropPicture = async (id: string) => {
    if (!selectedGuildId) return
    try {
      await deleteWelcomeBackground(selectedGuildId, id)
    } catch (e) {
      logger.warn(LOG, `Background of ${id} not deleted`, e)
    }
  }

  const fail = (e: unknown) => {
    logger.error(LOG, "Save failed", e)
    handleSaveError(e, { title: t("modules.saveError") })
  }

  const toggle = async (kind: WelcomeKind, id: string, enabled: boolean) => {
    try {
      await persist(kind, entries[kind].map((m) => (m.id === id ? { ...m, enabled } : m)), id)
      toast.success(t(`modules.welcome_channel.${enabled ? "resumedSuccess" : "pausedSuccess"}`))
    } catch (e) {
      fail(e)
    }
  }

  const remove = async (kind: WelcomeKind, entry: WelcomeEntry) => {
    logger.event(LOG, "Delete message", { id: entry.id })
    await persist(kind, entries[kind].filter((m) => m.id !== entry.id))
    if (entry.image?.background_image) await dropPicture(entry.id)
  }

  /** Les deux configs, et les fonds envoyés. */
  const reset = async () => {
    const pictures = entries.channel.filter((m) => m.image?.background_image)
    for (const { moduleId } of Object.values(WELCOME_KINDS)) if (modules[moduleId]) await disableModule(moduleId)
    await Promise.all(pictures.map((m) => dropPicture(m.id)))
  }

  return { entries, pendingId: writing?.id, persist, toggle, remove, reset, dropPicture, fail }
}

export type Welcome = ReturnType<typeof useWelcome>
