import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { Notice, Section, SelectRow, SettingsPage, Status, TextRow } from "@/components/kit"
import { useGuildContext } from "@/contexts/GuildContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { languageNotice, showsEffectiveBadge } from "@/lib/guild-language"
import { logger } from "@/lib/logger"
import { isValidPrefix } from "@/lib/text-commands"
import {
  getGuildLanguage,
  getTextCommands,
  setGuildLanguage,
  setTextCommands,
} from "@/services/guild-settings"
import type { GuildLanguageSettings, TextCommandsMode, TextCommandsSettings } from "@/types/api"

const TEXT_MODES: TextCommandsMode[] = ["mention", "custom", "disabled"]

export function GuildSettingsPage() {
  const { selectedGuildId } = useGuildContext()
  // Un serveur, un état : changer de serveur repart d'un chargement.
  return <ServerSettings key={selectedGuildId} />
}

function ServerSettings() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { selectedGuildId, isLoadingGuild, guildError, refreshGuildData } = useGuildContext()

  /**
   * Libellé d'une locale, **en endonyme** (« Deutsch », pas « Allemand ») :
   * c'est la convention d'un sélecteur de langue. `auto` est le seul libellé
   * traduit, puisqu'il ne nomme pas une langue. Un code inconnu (langue ajoutée
   * côté bot avant le dashboard) s'affiche tel quel plutôt que vide.
   */
  const localeLabel = useCallback(
    (code: string) => t(`guildSettings.language.choices.${code}`, { defaultValue: code }),
    [t]
  )

  const [settings, setSettings] = useState<GuildLanguageSettings | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  // ── Chargement ────────────────────────────────────────────────────────────
  // Relu au montage, **sans cache** : la langue est aussi modifiable depuis
  // `/config` dans Discord et rien n'est publié vers le dashboard dans ce sens.

  useEffect(() => {
    if (!selectedGuildId) return
    let cancelled = false

    getGuildLanguage(selectedGuildId)
      .then((fresh) => {
        if (!cancelled) setSettings(fresh)
      })
      .catch((e) => {
        if (cancelled) return
        logger.error("guild:settings", "Load failed", e)
        // 404 = serveur introuvable : rester sur une page vide n'aide personne.
        if (e instanceof ApiError && e.isNotFound) {
          navigate("/", { replace: true })
          return
        }
        setLoadError(e instanceof Error ? e.message : "Failed to load server settings")
      })
    return () => {
      cancelled = true
    }
  }, [selectedGuildId, navigate])

  // ── Écriture ──────────────────────────────────────────────────────────────

  const handleChange = async (language: string) => {
    if (!selectedGuildId || !settings || language === settings.language) return

    // Optimiste : le sélecteur bouge tout de suite, mais l'ancienne valeur est
    // gardée pour être **restaurée** en cas d'échec — un sélecteur ne doit
    // jamais afficher un choix qui n'a pas été enregistré.
    const previous = settings
    setSettings({ ...settings, language })
    setIsSaving(true)
    logger.event("guild:settings", "Save language", { language })
    try {
      // La réponse est le payload complet, déjà rafraîchi (`effective_language`
      // recalculé) : elle remplace l'état, pas besoin d'un `GET` derrière.
      setSettings(await setGuildLanguage(selectedGuildId, language))
      toast.success(t("guildSettings.language.saved"))
      logger.success("guild:settings", "Language saved", { language })
    } catch (e) {
      logger.error("guild:settings", "Save failed", e)
      setSettings(previous)
      handleSaveError(e, { title: t("guildSettings.language.saveError") })
    } finally {
      setIsSaving(false)
    }
  }

  // ── Commandes texte ───────────────────────────────────────────────────────
  // Brouillon + barre d'enregistrement : un préfixe se tape, il ne s'envoie pas
  // à chaque lettre. Un échec de lecture masque la section, pas la langue.

  const [stored, setStored] = useState<TextCommandsSettings | null>(null)
  const [draft, setDraft] = useState<{ mode: TextCommandsMode; prefix: string } | null>(null)
  const [isSavingText, setIsSavingText] = useState(false)

  const applyText = useCallback((fresh: TextCommandsSettings) => {
    setStored(fresh)
    setDraft({ mode: fresh.mode, prefix: fresh.prefix ?? "!" })
  }, [])

  useEffect(() => {
    if (!selectedGuildId) return
    let cancelled = false
    getTextCommands(selectedGuildId)
      .then((fresh) => {
        if (!cancelled) applyText(fresh)
      })
      .catch((e) => logger.error("guild:settings", "Text commands load failed", e))
    return () => {
      cancelled = true
    }
  }, [selectedGuildId, applyText])

  const custom = draft?.mode === "custom"
  const invalidPrefix =
    custom && stored && !isValidPrefix(draft.prefix, stored.max_prefix_length)
  const dirty = Boolean(
    stored && draft && (draft.mode !== stored.mode || (custom && draft.prefix !== stored.prefix))
  )

  const saveText = async () => {
    if (!selectedGuildId || !stored || !draft || invalidPrefix) return
    setIsSavingText(true)
    try {
      applyText(
        await setTextCommands(selectedGuildId, {
          mode: draft.mode,
          prefix: custom ? draft.prefix : stored.prefix,
        })
      )
      toast.success(t("guildSettings.textCommands.saved"))
    } catch (e) {
      logger.error("guild:settings", "Text commands save failed", e)
      handleSaveError(e, { title: t("guildSettings.textCommands.saveError") })
    } finally {
      setIsSavingText(false)
    }
  }

  // ── Rendu ─────────────────────────────────────────────────────────────────

  const kind = settings ? languageNotice(settings) : "none"
  // Le badge n'a de sens que sur `auto` avec une langue effective connue.
  const effective = settings && showsEffectiveBadge(settings) ? settings.effective_language : null

  const description = [
    t("guildSettings.language.description"),
    kind === "community" && effective && t("guildSettings.language.autoCommunity"),
    kind === "unknown" && t("guildSettings.language.discordUnreachable"),
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <SettingsPage
      title={t("guildSettings.title")}
      loading={isLoadingGuild || !settings}
      error={guildError || loadError}
      onRetry={guildError ? refreshGuildData : () => window.location.reload()}
      form={{
        dirty,
        saving: isSavingText,
        onSave: () => void saveText(),
        onDiscard: () => stored && applyText(stored),
      }}
      status={
        isSaving ? (
          <Status label={t("guildSettings.language.saving")} />
        ) : (
          effective && (
            <Status
              tone="info"
              label={t("guildSettings.language.effectiveBadge", { language: localeLabel(effective) })}
            />
          )
        )
      }
      notice={
        // Hors Communauté, `auto` veut dire anglais : ça doit se voir.
        kind === "notCommunity" && (
          <Notice tone="warning" title={t("guildSettings.language.autoNotCommunity")}>
            {settings?.preferred_locale &&
              t("guildSettings.language.autoNotCommunityLocale", {
                locale: localeLabel(settings.preferred_locale),
              })}
          </Notice>
        )
      }
    >
      {settings && (
        <Section title={t("guildSettings.language.sectionTitle")}>
          {/* Alimenté par `choices` : la liste des langues vit côté backend. */}
          <SelectRow
            label={t("guildSettings.language.title")}
            description={description}
            value={settings.language}
            onChange={(v) => void handleChange(v)}
            options={settings.choices.map((code) => ({ value: code, label: localeLabel(code) }))}
            disabled={isSaving}
          />
        </Section>
      )}
      {draft && stored && (
        <Section title={t("guildSettings.textCommands.sectionTitle")}>
          <SelectRow
            label={t("guildSettings.textCommands.mode")}
            description={t(`guildSettings.textCommands.help.${draft.mode}`)}
            value={draft.mode}
            onChange={(mode) => setDraft({ ...draft, mode: mode as TextCommandsMode })}
            options={TEXT_MODES.map((mode) => ({
              value: mode,
              label: t(`guildSettings.textCommands.modes.${mode}`),
            }))}
            disabled={isSavingText}
          />
          {custom && (
            <TextRow
              label={t("guildSettings.textCommands.prefix")}
              value={draft.prefix}
              onChange={(prefix) => setDraft({ ...draft, prefix })}
              maxLength={stored.max_prefix_length}
              error={invalidPrefix ? t("guildSettings.textCommands.invalid") : undefined}
              disabled={isSavingText}
            />
          )}
        </Section>
      )}
    </SettingsPage>
  )
}
