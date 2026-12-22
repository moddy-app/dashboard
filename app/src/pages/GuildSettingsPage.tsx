import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { Notice, Section, SelectRow, SettingsPage, Status } from "@/components/kit"
import { useGuildContext } from "@/contexts/GuildContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { languageNotice, showsEffectiveBadge } from "@/lib/guild-language"
import { logger } from "@/lib/logger"
import { getGuildLanguage, setGuildLanguage } from "@/services/guild-settings"
import type { GuildLanguageSettings } from "@/types/api"

export function GuildSettingsPage() {
  const { selectedGuildId } = useGuildContext()
  // Un serveur, un état : changer de serveur repart d'un chargement.
  return <LanguageSettings key={selectedGuildId} />
}

function LanguageSettings() {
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
    </SettingsPage>
  )
}
