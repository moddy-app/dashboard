import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { ChannelRow, LinkRow, ModulePage, Notice, RoleRow, Section } from "@/components/kit"
import i18n from "@/i18n"
import { handleSaveError } from "@/lib/handle-error"
import { ApiError } from "@/lib/auth"
import { logger } from "@/lib/logger"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  altGuardChannels,
  altGuardRoles,
  applyFeedback,
  botTopRolePosition,
  emptyAltGuardConfig,
  isRoleAboveBot,
  isSameAltGuardConfig,
} from "@/lib/altguard"
import type { ApplyFeedback } from "@/lib/altguard"
import {
  deleteAltGuardConfig,
  getAltGuardConfig,
  saveAltGuardConfig,
} from "@/services/altguard"
import type {
  AltGuardConfig,
  Role,
} from "@/types/api"

/** Champs sur lesquels une erreur 422 peut être rattachée. */
type FieldKey =
  | "channel_id"
  | "unverified_role_id"
  | "verified_role_id"
  | "log_channel_id"

const FIELD_KEYS: FieldKey[] = [
  "channel_id",
  "unverified_role_id",
  "verified_role_id",
  "log_channel_id",
]

type FieldErrors = Partial<Record<FieldKey, string>>

/**
 * Rattache une 422 à ses champs. Le backend renvoie soit un tableau Pydantic
 * (mappé via `loc`), soit une chaîne lisible dont le champ est nommé au début
 * (« channel_id invalide: … n'est pas un salon texte du serveur »).
 */
function mapValidationError(error: ApiError): FieldErrors {
  const mapped: FieldErrors = {}
  for (const issue of error.validationIssues) {
    const field = issue.loc?.find((p): p is FieldKey => FIELD_KEYS.includes(p as FieldKey))
    if (field) mapped[field] = issue.msg
  }
  if (Object.keys(mapped).length > 0) return mapped

  const named = FIELD_KEYS.find((f) => error.message.startsWith(f))
  if (named) mapped[named] = error.message
  return mapped
}

/**
 * Garde de chargement : le formulaire attend les salons et les rôles du serveur.
 * Sans ça, une arrivée directe sur l'URL monte des sélecteurs vides.
 */
export function AltGuardPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady) {
    return (
      <ModulePage moduleId="altguard" loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }

  return <AltGuardForm />
}

function AltGuardForm() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, syncModule } = useGuildContext()
  const gates = useSanctionGates(selectedGuildId)

  const [savedConfig, setSavedConfig] = useState<AltGuardConfig | null>(null)
  const [draft, setDraft] = useState<AltGuardConfig | null>(null)
  /** `false` tant que le serveur n'a jamais configuré le module (GET → 404). */
  const [isConfigured, setIsConfigured] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  /**
   * Dernier accusé du bot. Affiché de façon persistante : un toast se rate, et
   * une permission manquante ne doit pas disparaître au bout de 4 secondes.
   */
  const [feedback, setFeedback] = useState<ApplyFeedback | null>(null)

  const textChannels = useMemo(() => altGuardChannels(channels), [channels])
  const assignableRoles = useMemo(
    () => altGuardRoles(roles, selectedGuildId),
    [roles, selectedGuildId]
  )
  const botTop = useMemo(() => botTopRolePosition(roles), [roles])

  // ── Chargement ────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!selectedGuildId) return
    let cancelled = false

    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const config = await getAltGuardConfig(selectedGuildId)
        if (cancelled) return
        // 404 = jamais configuré → formulaire vierge, ce n'est pas une erreur.
        const initial = config ?? emptyAltGuardConfig()
        setIsConfigured(config !== null)
        setSavedConfig(initial)
        setDraft({ ...initial })
      } catch (e) {
        if (cancelled) return
        logger.error("module:altguard", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [selectedGuildId])

  // ── Mutations du brouillon ────────────────────────────────────────────────

  const patch = useCallback((changes: Partial<AltGuardConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
    setFieldErrors((prev) => {
      const next = { ...prev }
      for (const key of Object.keys(changes) as FieldKey[]) delete next[key]
      return next
    })
  }, [])

  const isDirty = Boolean(savedConfig && draft && !isSameAltGuardConfig(savedConfig, draft))

  // ── Sauvegarde ────────────────────────────────────────────────────────────

  const handleSave = useCallback(async () => {
    if (!selectedGuildId || !draft) return

    // Sous sanction, activer un module *jamais configuré* est refusé. On le dit
    // ici plutôt que d'attendre le 403 : le message est le même, mais la
    // sauvegarde (jusqu'à 25 s) n'est pas lancée pour rien.
    if (!isConfigured && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), {
        title: t("modules.saveError"),
      })
      return
    }

    logger.event("module:altguard", "Save")
    setIsSaving(true)
    setFieldErrors({})
    try {
      // Une config incomplète est acceptée : elle renvoie `enabled: false` et
      // le bot retire le panneau. On ne bloque donc pas l'enregistrement.
      const { config, apply } = await saveAltGuardConfig(selectedGuildId, draft)
      setSavedConfig(config)
      setDraft({ ...config })
      setIsConfigured(true)
      // La vue d'ensemble et la sidebar lisent `modules` du contexte : sans
      // cette synchro, elles resteraient sur l'état d'avant la sauvegarde.
      syncModule("altguard", { ...config })

      // Un 200 ne veut pas dire que Discord a suivi — l'accusé du bot décide.
      const result = applyFeedback(apply)
      setFeedback(result)
      notify(result)
      logger.success("module:altguard", "Saved", { level: result.level })
    } catch (e) {
      logger.error("module:altguard", "Save failed", e)
      if (e instanceof ApiError && e.status === 422) {
        const mapped = mapValidationError(e)
        setFieldErrors(mapped)
        // Message 422 non rattachable à un champ → toast générique.
        if (Object.keys(mapped).length > 0) {
          toast.error(t("modules.saveError"), { description: e.message })
          return
        }
      }
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setIsSaving(false)
    }
  }, [selectedGuildId, draft, isConfigured, gates, syncModule, t])

  const handleDiscard = useCallback(() => {
    if (!savedConfig) return
    logger.event("module:altguard", "Discard")
    setDraft({ ...savedConfig })
    setFieldErrors({})
  }, [savedConfig])

  const handleDisable = useCallback(async () => {
    if (!selectedGuildId) return
    logger.event("module:altguard", "Disable")
    const apply = await deleteAltGuardConfig(selectedGuildId)
    const fresh = emptyAltGuardConfig()
    setSavedConfig(fresh)
    setDraft({ ...fresh })
    setIsConfigured(false)
    setFieldErrors({})
    syncModule("altguard", null)
    const result = applyFeedback(apply)
    setFeedback(result)
    notify(result)
    logger.success("module:altguard", "Disabled", { level: result.level })
  }, [selectedGuildId, syncModule])

  // ── Rendu ─────────────────────────────────────────────────────────────────

  /** Rôle visible mais non choisissable : déjà pris par l'autre champ, ou trop haut. */
  const roleDisabledReason = (otherId: string | null) => (role: Role) => {
    if (role.id === otherId) return t("modules.altguard.roleAlreadyUsed")
    return isRoleAboveBot(role, botTop) ? t("modules.altguard.roleAboveBot") : null
  }

  return (
    <ModulePage
      moduleId="altguard"
      loading={isLoading || !draft}
      error={loadError}
      onRetry={() => window.location.reload()}
      onReset={handleDisable}
      form={{ dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }}
      notice={
        // Le dernier accusé du bot reste à l'écran : c'est le seul endroit où
        // l'admin apprend que son serveur n'est pas protégé malgré un
        // enregistrement réussi.
        feedback && (
          <Notice
            tone={feedback.level === "error" ? "danger" : feedback.level}
            title={t(feedback.key)}
            items={feedback.problems.map((p) => t(p.key, p.params))}
            onDismiss={() => setFeedback(null)}
          />
        )
      }
    >
      {draft && (
        <>
          <Section title={t("modules.altguard.configTitle")}>
            <ChannelRow
              label={t("modules.altguard.channel")}
              description={t("modules.altguard.channelDescription")}
              error={fieldErrors.channel_id}
              value={draft.channel_id}
              onChange={(v) => patch({ channel_id: v })}
              channels={textChannels}
              placeholder={t("modules.selectChannel")}
            />
            <RoleRow
              label={t("modules.altguard.unverifiedRole")}
              description={t("modules.altguard.unverifiedRoleDescription")}
              error={fieldErrors.unverified_role_id}
              value={draft.unverified_role_id}
              onChange={(v) => patch({ unverified_role_id: v })}
              roles={assignableRoles}
              disabledReason={roleDisabledReason(draft.verified_role_id)}
              placeholder={t("modules.altguard.selectRole")}
            />
            <RoleRow
              label={t("modules.altguard.verifiedRole")}
              description={t("modules.altguard.verifiedRoleDescription")}
              error={fieldErrors.verified_role_id}
              value={draft.verified_role_id}
              onChange={(v) => patch({ verified_role_id: v })}
              roles={assignableRoles}
              disabledReason={roleDisabledReason(draft.unverified_role_id)}
              placeholder={t("modules.altguard.selectRole")}
            />
          </Section>
          <Section title={t("modules.altguard.moreTitle")}>
            <ChannelRow
              label={t("modules.altguard.logChannel")}
              description={t("modules.altguard.logChannelDescription")}
              error={fieldErrors.log_channel_id}
              value={draft.log_channel_id}
              onChange={(v) => patch({ log_channel_id: v })}
              channels={textChannels}
              placeholder={t("modules.altguard.noLogChannel")}
              optional
            />
            <LinkRow
              label={t("modules.altguard.language")}
              description={t("modules.altguard.languageDescription")}
              to={`/servers/${selectedGuildId}/settings`}
            />
          </Section>
        </>
      )}
    </ModulePage>
  )
}

// ─── Retour utilisateur ───────────────────────────────────────────────────────

/** Toast correspondant à l'accusé du bot (le détail reste affiché sur la page). */
function notify(feedback: ApplyFeedback) {
  const t = i18n.t.bind(i18n)
  const message = t(feedback.key)
  const description =
    feedback.problems.length > 0
      ? feedback.problems.map((p) => t(p.key, p.params)).join(" ")
      : undefined

  switch (feedback.level) {
    case "error":
      toast.error(message, { description })
      break
    case "warning":
      toast.warning(message, { description })
      break
    case "info":
      toast.info(message, { description })
      break
    default:
      toast.success(message, { description })
  }
}
