import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { useStaffServer } from "@/hooks/useStaffServer"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  allPanels,
  createTicketCategory,
  createTicketPanel,
  isSaveConflict,
  issuesByField,
  mapTicketsApiError,
  normalizeModmail,
  panelFieldKey,
  serializeTicketsConfig,
  staffServerError,
  ticketsApplyFeedback,
  validateTicketsConfig,
  withStaffServer,
  type TicketsApplyFeedback,
} from "@/lib/tickets"
import {
  deleteTicketsConfig,
  getOrphanTickets,
  getTickets,
  getTicketsConfig,
  getTicketsLimits,
  getTicketsStaffServer,
  saveTicketsConfig,
} from "@/services/tickets"
import { TICKET_SETTINGS_DEFAULTS } from "@/types/api"
import type { TicketCategory, TicketPanel, TicketsConfig, TicketsLimits, TicketsSettings, TicketsStaffServer } from "@/types/api"

const MODULE_ID = "tickets"
const EMPTY: TicketsConfig = { panels: [], modmail: normalizeModmail(null), settings: TICKET_SETTINGS_DEFAULTS }
const NO_ERRORS = { fields: {} as Record<string, string>, global: [] as string[] }

/**
 * Brouillon de la configuration des tickets : un seul document, réécrit en
 * entier à chaque sauvegarde, quelle que soit la sous-page ouverte.
 */
export function useTicketsConfig(guildId: string) {
  const { t } = useTranslation()
  const { channels, syncModule } = useGuildContext()
  const gates = useSanctionGates(guildId)

  const [saved, setSaved] = useState<TicketsConfig | null>(null)
  const [draft, setDraft] = useState<TicketsConfig>(EMPTY)
  /** `false` tant que le serveur n'a jamais configuré le module (GET → 404). */
  const [isConfigured, setIsConfigured] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const [limits, setLimits] = useState<TicketsLimits | null>(null)
  /** Le serveur de l'équipe tel qu'il est enregistré. */
  const [staffServer, setStaffServer] = useState<TicketsStaffServer | null>()
  const staff = useStaffServer(draft.modmail.staff_guild_id, staffServer)
  const [orphanCount, setOrphanCount] = useState(0)
  const [openCounts, setOpenCounts] = useState<Record<string, number>>({})

  const [saving, setSaving] = useState(false)
  /** Une seule sauvegarde en vol : deux écritures croisées s'écraseraient. */
  const savingRef = useRef(false)
  const [apiErrors, setApiErrors] = useState(NO_ERRORS)
  const [feedback, setFeedback] = useState<TicketsApplyFeedback | null>(null)
  /** Une sauvegarde est déjà en cours, peut-être depuis un autre onglet (409). */
  const [conflict, setConflict] = useState(false)

  const loadSideData = useCallback(async () => {
    // Aucune de ces routes n'est critique : la page reste utilisable sans.
    const [limitsResult, orphansResult, openResult, staffResult] = await Promise.allSettled([
      getTicketsLimits(guildId),
      getOrphanTickets(guildId),
      getTickets(guildId, { status: "open", limit: 200 }),
      getTicketsStaffServer(guildId),
    ])
    if (limitsResult.status === "fulfilled") setLimits(limitsResult.value)
    else logger.warn("module:tickets", "Limits failed", limitsResult.reason)
    if (staffResult.status === "fulfilled") setStaffServer(staffResult.value)
    else {
      setStaffServer(null)
      logger.warn("module:tickets", "Staff server failed", staffResult.reason)
    }
    if (orphansResult.status === "fulfilled") setOrphanCount(orphansResult.value.count)
    if (openResult.status === "fulfilled") {
      const counts: Record<string, number> = {}
      for (const { category_id: id } of openResult.value.tickets) if (id) counts[id] = (counts[id] ?? 0) + 1
      setOpenCounts(counts)
    }
  }, [guildId])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const config = await getTicketsConfig(guildId)
        if (cancelled) return
        // 404 = jamais configuré : on part d'une liste vide, pas d'une erreur.
        setIsConfigured(config !== null)
        setSaved(config ?? EMPTY)
        setDraft(config ?? EMPTY)
        await loadSideData()
      } catch (e) {
        if (cancelled) return
        logger.error("module:tickets", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [guildId, loadSideData, attempt])

  const retry = () => {
    setLoadError(null)
    setAttempt((n) => n + 1)
  }

  /* ------------------------------------------------------------ brouillon */

  const patchSettings = (changes: Partial<TicketsSettings>) =>
    setDraft((d) => ({ ...d, settings: { ...d.settings, ...changes } }))

  /** Panneau ou MP : les deux ont la même forme, seul l'endroit où ils vivent change. */
  const updatePanel = (panelId: string, update: (panel: TicketPanel) => TicketPanel) =>
    setDraft((d) => ({
      ...d,
      panels: d.panels.map((p) => (p.id === panelId ? update(p) : p)),
      modmail: d.modmail.id === panelId ? { ...d.modmail, ...update(d.modmail) } : d.modmail,
    }))

  const patchPanel = (panelId: string, changes: Partial<TicketPanel>) =>
    updatePanel(panelId, (p) => ({ ...p, ...changes }))

  const patchCategory = (panelId: string, categoryId: string, changes: Partial<TicketCategory>) =>
    updatePanel(panelId, (p) => ({
      ...p,
      categories: p.categories.map((c) => (c.id === categoryId ? { ...c, ...changes } : c)),
    }))

  const addPanel = (): string => {
    const panel = createTicketPanel(
      t("modules.tickets.panel.defaultName", { index: draft.panels.length + 1 }),
      draft.panels
    )
    setDraft((d) => ({ ...d, panels: [...d.panels, panel] }))
    return panel.id
  }

  const addCategory = (panel: TicketPanel): string => {
    const category = createTicketCategory(
      t("modules.tickets.category.defaultName", { index: panel.categories.length + 1 }),
      allPanels(draft).flatMap((p) => p.categories.map((c) => c.id))
    )
    patchPanel(panel.id, { categories: [...panel.categories, category] })
    return category.id
  }

  const removePanel = (panelId: string) =>
    setDraft((d) => ({ ...d, panels: d.panels.filter((p) => p.id !== panelId) }))

  const changeStaffServer = (id: string | null) => {
    setApiErrors(NO_ERRORS)
    setDraft((d) => ({ ...d, modmail: withStaffServer(d.modmail, id, saved?.modmail) }))
  }

  /** Les MP reviennent à leur état d'origine ; `message_id` reste à Moddy, qui retire son message. */
  const resetModmail = () => {
    setApiErrors(NO_ERRORS)
    setDraft((d) => ({ ...d, modmail: { ...normalizeModmail(null), message_id: d.modmail.message_id } }))
  }

  const removeCategory = (panel: TicketPanel, categoryId: string) =>
    patchPanel(panel.id, { categories: panel.categories.filter((c) => c.id !== categoryId) })

  /* ----------------------------------------------------------- validation */

  const staffChannels = useMemo(
    () => (staff.editable && !staff.loading && !staff.failed ? staff.channels : []),
    [staff.editable, staff.loading, staff.failed, staff.channels]
  )
  const issues = useMemo(
    () => validateTicketsConfig(draft, { limits, channels, staffChannels, saved }),
    [draft, limits, channels, staffChannels, saved]
  )

  const errors = useMemo(() => {
    const map: Record<string, string> = {}
    for (const [field, issue] of issuesByField(issues)) map[field] = t(issue.key, issue.params)
    // Le message du serveur l'emporte : il est plus précis que le nôtre.
    return { ...map, ...apiErrors.fields }
  }, [issues, apiErrors.fields, t])

  const globalErrors = useMemo(
    () => [...issues.filter((i) => i.field === null).map((i) => t(i.key, i.params)), ...apiErrors.global],
    [issues, apiErrors.global, t]
  )

  const dirty = useMemo(
    () =>
      saved !== null &&
      JSON.stringify(serializeTicketsConfig(draft)) !==
        JSON.stringify(serializeTicketsConfig(saved)),
    [draft, saved]
  )

  /* ----------------------------------------------------------- sauvegarde */

  const save = async () => {
    if (savingRef.current) return

    if (!isConfigured && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), { title: t("modules.saveError") })
      return
    }

    if (issues.length > 0) {
      toast.error(t("modules.saveError"), {
        description: t("modules.tickets.validation.blocked", { count: issues.length }),
      })
      return
    }

    savingRef.current = true
    setSaving(true)
    setConflict(false)
    setApiErrors(NO_ERRORS)
    const sent = draft
    logger.event("module:tickets", "Save", { panels: sent.panels.length })

    try {
      const { config, apply } = await saveTicketsConfig(guildId, sent)
      // La réponse porte les `message_id` frais : c'est elle le nouvel état.
      setSaved(config)
      setDraft(config)
      setIsConfigured(true)
      syncModule(MODULE_ID, { panels: config.panels, modmail: config.modmail, settings: config.settings })
      const result = ticketsApplyFeedback(apply)
      setFeedback(result.level === "success" ? null : result)
      announce(result, t)
      logger.success("module:tickets", "Saved", { level: result.level })
      await loadSideData()
    } catch (e) {
      logger.error("module:tickets", "Save failed", e)
      if (isSaveConflict(e)) {
        // Jamais de nouvel essai automatique : une écriture est déjà en cours.
        setConflict(true)
      } else if (staffServerError(e)) {
        const message = t(staffServerError(e)!)
        setApiErrors({ fields: { [panelFieldKey(sent.modmail.id, "staff_guild_id")]: message }, global: [] })
        toast.error(t("modules.saveError"), { description: message })
        await loadSideData()
      } else if (e instanceof ApiError && e.status === 422) {
        const mapped = mapTicketsApiError(e, sent)
        setApiErrors(mapped)
        toast.error(t("modules.saveError"), {
          description: mapped.global[0] ?? t("modules.tickets.validation.fieldErrors"),
        })
      } else {
        handleSaveError(e, { title: t("modules.saveError") })
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const discard = () => {
    if (saved) setDraft(saved)
    setApiErrors(NO_ERRORS)
  }

  const disable = async () => {
    const apply = await deleteTicketsConfig(guildId)
    setSaved(EMPTY)
    setDraft(EMPTY)
    setIsConfigured(false)
    setStaffServer(null)
    setApiErrors(NO_ERRORS)
    syncModule(MODULE_ID, null)
    const result = ticketsApplyFeedback(apply)
    setFeedback(result.level === "success" ? null : result)
    announce(result, t)
    await loadSideData()
  }

  return {
    saved,
    draft,
    loading: saved === null && !loadError,
    loadError,
    retry,
    limits,
    staff,
    staffServer,
    changeStaffServer,
    resetModmail,
    orphanCount,
    openCounts,
    patchSettings,
    patchPanel,
    patchCategory,
    addPanel,
    addCategory,
    removePanel,
    removeCategory,
    errors,
    globalErrors,
    dirty,
    saving,
    save,
    discard,
    disable,
    conflict,
    dismissConflict: () => setConflict(false),
    feedback,
    dismissFeedback: () => setFeedback(null),
  }
}

export type TicketsDraft = ReturnType<typeof useTicketsConfig>

/** Un enregistrement peut réussir sans que Discord ait suivi : le dire. */
function announce(feedback: TicketsApplyFeedback, t: (key: string, params?: Record<string, unknown>) => string) {
  const show = { error: toast.error, warning: toast.warning, info: toast.info, success: toast.success }[feedback.level]
  const description = feedback.problems.map((p) => t(p.key, p.params)).join(" ")
  show(t(feedback.key, feedback.params), { description: description || undefined })
}
