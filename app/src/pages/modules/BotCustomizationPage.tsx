import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import {
  ColorRow,
  ImageRow,
  InfoRow,
  LinkRow,
  MessageRow,
  ModulePage,
  Section,
  SelectRow,
  TextRow,
} from "@/components/kit"
import { CustomizationPreview, FontSample } from "@/components/customization-preview"
import { DebugErrorOverlay } from "@/components/debug-error-overlay"
import { NameStylePreview } from "@/components/name-style-preview"
import { useGuildContext } from "@/contexts/GuildContext"
import { useBotProfile } from "@/hooks/useBotProfile"
import { useUserProfile } from "@/hooks/useProfile"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { effectSlug, fontSlug } from "@/lib/discord-name-styles"
import {
  botCustomizationErrorCode,
  colorSlots,
  diffDraft,
  fitColors,
  formatBytes,
  isDirty as computeIsDirty,
  isValidHex,
  stateToDraft,
  validateImage,
  type CustomizationDraft,
  type ImageDraft,
  type StyleDraft,
} from "@/lib/bot-customization"
import {
  getBotCustomization,
  resetBotCustomization,
  saveBotCustomization,
  uploadBotCustomizationImage,
} from "@/services/bot-customization"
import type { BotCustomizationLimits, BotCustomizationState } from "@/types/api"

/** Valeur sentinelle des Select : Radix interdit un SelectItem de valeur vide. */
const NONE = "__none__"

/** Couleur d'un pseudo Discord sans style. */
const DEFAULT_NAME_COLOR = "#FFFFFF"

type FieldErrors = Partial<Record<"nickname" | "bio" | "colors" | "avatar" | "banner", string>>

// ─── Page ─────────────────────────────────────────────────────────────────────

export function BotCustomizationPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady) {
    return (
      <ModulePage moduleId="bot_customization" loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }

  return <BotCustomizationForm />
}

function BotCustomizationForm() {
  const { t, i18n } = useTranslation()
  const { selectedGuildId, guilds } = useGuildContext()
  // Profil global du bot : sert de valeur de repli à chaque champ vide de
  // l'aperçu (avatar, bannière, bio, nom). Chargé une fois par session.
  const { profile: botProfile, loading: botProfileLoading } = useBotProfile()

  const [state, setState] = useState<BotCustomizationState | null>(null)
  const [draft, setDraft] = useState<CustomizationDraft | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  /** Erreur brute, réservée à l'overlay `?debug=true`. */
  const [loadErrorRaw, setLoadErrorRaw] = useState<unknown>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  // Les URLs d'aperçu local (`URL.createObjectURL`) doivent être révoquées :
  // elles vivent jusqu'au déchargement du document sinon.
  const objectUrls = useRef<string[]>([])
  const trackObjectUrl = useCallback((url: string) => {
    objectUrls.current.push(url)
  }, [])
  useEffect(() => {
    const urls = objectUrls.current
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  const applyState = useCallback((next: BotCustomizationState) => {
    setState(next)
    setDraft(stateToDraft(next))
    setFieldErrors({})
  }, [])

  const load = useCallback(async () => {
    if (!selectedGuildId) return
    setIsLoading(true)
    setLoadError(null)
    setLoadErrorRaw(null)
    try {
      applyState(await getBotCustomization(selectedGuildId))
    } catch (e) {
      logger.error("module:bot_customization", "Load failed", e)
      setLoadErrorRaw(e)
      // Une 5xx porte parfois un message technique (trace SQL, exception
      // interne) : on ne le montre pas à l'utilisateur — `ErrorState` reconnaît
      // le code HTTP et affiche le message « erreur serveur ». Le détail reste
      // dans les logs et dans l'overlay `?debug=true`.
      setLoadError(
        e instanceof ApiError && e.isServerError
          ? `HTTP ${e.status}`
          : e instanceof Error
            ? e.message
            : "Failed to load module config"
      )
    } finally {
      setIsLoading(false)
    }
  }, [selectedGuildId, applyState])

  useEffect(() => {
    void load()
  }, [load])

  // ── Erreurs API ───────────────────────────────────────────────────────────

  const showApiError = useCallback(
    (error: unknown) => {
      const code = botCustomizationErrorCode(error)
      if (!code) {
        // Le code nu ne doit jamais s'afficher : sans code connu on retombe sur
        // la gestion générique (réseau, 403, 5xx…).
        handleSaveError(error, { title: t("modules.saveError") })
        return
      }
      // `bot_timeout` : la tâche reste en file côté bot et sera appliquée à son
      // redémarrage — surtout ne pas rejouer la requête.
      if (code === "bot_timeout") {
        toast.warning(t("modules.bot_customization.errors.bot_timeout"), { duration: 12000 })
        return
      }
      toast.error(t("modules.saveError"), {
        description: t(`modules.bot_customization.errors.${code}`),
        duration: code === "rate_limited" ? 10000 : undefined,
      })
    },
    [t]
  )

  // ── Mutations du brouillon ────────────────────────────────────────────────

  const patch = useCallback((changes: Partial<CustomizationDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
  }, [])

  const patchStyle = useCallback(
    (changes: Partial<StyleDraft>) => {
      setDraft((prev) => (prev ? { ...prev, style: { ...prev.style, ...changes } } : prev))
    },
    []
  )

  const handleEffectChange = useCallback(
    (effectId: number | null, limits: BotCustomizationLimits) => {
      setDraft((prev) => {
        if (!prev) return prev
        // « Aucun effet » veut dire *aucun* effet : on vide aussi les couleurs,
        // sinon le pseudo resterait teinté (effet `solid`) et le retrait n'aurait
        // pas l'air d'avoir pris. Le slot couleur reste disponible pour qui veut
        // une couleur unie sans effet — il faut juste la rechoisir.
        if (effectId === null) {
          return { ...prev, style: { ...prev.style, effect_id: null, colors: [] } }
        }
        // Sinon le nombre de couleurs dépend de l'effet : on ajuste immédiatement
        // (dégradé → 2 slots, autre effet → 1).
        const slots = colorSlots(effectId, limits)
        return {
          ...prev,
          style: { ...prev.style, effect_id: effectId, colors: fitColors(prev.style.colors, slots) },
        }
      })
      setFieldErrors((prev) => ({ ...prev, colors: undefined }))
    },
    []
  )

  const setColor = useCallback((index: number, value: string) => {
    setDraft((prev) => {
      if (!prev) return prev
      const colors = [...prev.style.colors]
      colors[index] = value
      return { ...prev, style: { ...prev.style, colors } }
    })
  }, [])

  const pickImage = useCallback(
    (field: "avatar" | "banner", file: File, limits: BotCustomizationLimits) => {
      const rejection = validateImage(file, limits)
      if (rejection) {
        setFieldErrors((prev) => ({
          ...prev,
          [field]:
            rejection.code === "invalid_image_type"
              ? t("modules.bot_customization.errors.invalid_image_type")
              : t("modules.bot_customization.errors.image_too_large"),
        }))
        return
      }
      const previewUrl = URL.createObjectURL(file)
      trackObjectUrl(previewUrl)
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }))
      // Le fichier est gardé tel quel : l'upload n'a lieu qu'au save, l'URL
      // hébergée n'ayant que 15 min de validité.
      patch({ [field]: { kind: "file", file, previewUrl } as ImageDraft })
    },
    [patch, t, trackObjectUrl]
  )

  // ── Sauvegarde ────────────────────────────────────────────────────────────

  const isDirty = useMemo(
    () => (state && draft ? computeIsDirty(state, draft) : false),
    [state, draft]
  )

  const validate = useCallback(
    (current: BotCustomizationState, value: CustomizationDraft): FieldErrors => {
      const errors: FieldErrors = {}
      const { limits } = current

      if (value.nickname.trim().length > limits.nickname_max_length) {
        errors.nickname = t("modules.bot_customization.nicknameTooLong", {
          max: limits.nickname_max_length,
        })
      }
      if (value.bio.trim().length > limits.bio_max_length) {
        errors.bio = t("modules.bot_customization.bioTooLong", { max: limits.bio_max_length })
      }

      const slots = colorSlots(value.style.effect_id, limits)
      const colors = value.style.colors
      if (colors.some((c) => !isValidHex(c))) {
        errors.colors = t("modules.bot_customization.colorInvalid")
      } else if (colors.length < slots.min || colors.length > slots.max) {
        errors.colors =
          slots.min === 2
            ? t("modules.bot_customization.errors.gradient_needs_two_colors")
            : t("modules.bot_customization.errors.effect_needs_color")
      }

      return errors
    },
    [t]
  )

  const handleSave = useCallback(async () => {
    if (!selectedGuildId || !state || !draft) return

    const errors = validate(state, draft)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    const { body, uploadAvatar, uploadBanner } = diffDraft(state, draft)
    if (Object.keys(body).length === 0 && !uploadAvatar && !uploadBanner) return

    logger.event("module:bot_customization", "Save", {
      keys: Object.keys(body),
      uploads: [uploadAvatar && "avatar", uploadBanner && "banner"].filter(Boolean),
    })
    setIsSaving(true)
    setFieldErrors({})
    try {
      // Upload juste avant l'écriture : l'URL hébergée expire en 15 min, la
      // produire à la sélection du fichier exposerait à `image_download_failed`.
      if (uploadAvatar) {
        body.avatar_url = (await uploadBotCustomizationImage(selectedGuildId, uploadAvatar)).url
      }
      if (uploadBanner) {
        body.banner_url = (await uploadBotCustomizationImage(selectedGuildId, uploadBanner)).url
      }

      await saveBotCustomization(selectedGuildId, body)
    } catch (e) {
      logger.error("module:bot_customization", "Save failed", e)
      showApiError(e)
      setIsSaving(false)
      return
    }
    logger.success("module:bot_customization", "Saved")
    toast.success(t("modules.saved"))
    // La réponse du PATCH est le résultat brut du bot : on relit le GET pour
    // ré-hydrater le formulaire et l'aperçu (hashes frais, `updated_at`,
    // `is_premium`). Hors du try de l'écriture : un échec de relecture n'est
    // pas un échec d'enregistrement.
    try {
      applyState(await getBotCustomization(selectedGuildId))
    } catch (e) {
      logger.warn("module:bot_customization", "Refresh after save failed", e)
      toast.warning(t("modules.bot_customization.refreshFailed"))
    } finally {
      setIsSaving(false)
    }
  }, [selectedGuildId, state, draft, validate, applyState, showApiError, t])

  const handleReset = useCallback(async () => {
    if (!selectedGuildId) return
    logger.event("module:bot_customization", "Reset")
    await resetBotCustomization(selectedGuildId)
    applyState(await getBotCustomization(selectedGuildId))
    logger.success("module:bot_customization", "Reset done")
  }, [selectedGuildId, applyState])

  const handleDiscard = useCallback(() => {
    if (state) applyState(state)
  }, [state, applyState])

  // ── Auteur du dernier changement ──────────────────────────────────────────

  // `updated_by` est un snowflake 64 bits en chaîne — jamais de `Number()`.
  const updatedBy = state?.config.updated_by ?? null
  const updatedByProfile = useUserProfile(updatedBy)

  // ── Rendu ─────────────────────────────────────────────────────────────────

  if (isLoading || loadError || !state || !draft) {
    return (
      <>
        <ModulePage
          moduleId="bot_customization"
          loading={isLoading}
          error={isLoading ? null : (loadError ?? "Failed to load module config")}
          onRetry={load}
        >
          {null}
        </ModulePage>
        {!isLoading && <DebugErrorOverlay error={loadErrorRaw} context="bot_customization/load" />}
      </>
    )
  }

  const { limits, is_premium: isPremium, premium_fields: premiumFields } = state
  const isLocked = (field: string) => !isPremium && premiumFields.includes(field)
  const { style } = draft
  const slots = colorSlots(style.effect_id, limits)

  const fontLabel = (id: number) =>
    t(`modules.bot_customization.fonts.${id}`, {
      defaultValue: t("modules.bot_customization.fontGeneric", { id }),
    })
  const effectLabel = (id: number) =>
    id === limits.gradient_effect_id
      ? t("modules.bot_customization.effectGradient")
      : t(`modules.bot_customization.effects.${id}`, {
          defaultValue: t("modules.bot_customization.effectGeneric", { id }),
        })
  // Un choix enregistré que Discord ne propose plus reste affiché, sans pouvoir être repris.
  const withSaved = (ids: number[], saved: number | null) =>
    saved === null || ids.includes(saved) ? ids : [...ids, saved]

  const imageUrl = (image: ImageDraft, current: string | null) =>
    image.kind === "file" ? image.previewUrl : image.kind === "clear" ? null : current
  const avatarUrl = imageUrl(draft.avatar, state.avatar_url)
  const bannerUrl = imageUrl(draft.banner, state.banner_url)

  // Sans premium, une valeur déjà appliquée peut toujours être effacée.
  const erase = (field: "nickname" | "bio") =>
    isLocked(field) && draft[field] !== "" ? (
      <LinkRow
        label={t(`modules.bot_customization.erase.${field}`)}
        onClick={() => patch({ [field]: "" })}
      />
    ) : null

  const images = (["avatar", "banner"] as const).map((field) => ({
    field,
    url: field === "avatar" ? avatarUrl : bannerUrl,
    current: field === "avatar" ? state.avatar_url : state.banner_url,
  }))

  return (
    <ModulePage
      moduleId="bot_customization"
      onReset={handleReset}
      form={{ dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }}
      preview={
        <CustomizationPreview
          nickname={draft.nickname}
          bio={draft.bio}
          nameStyle={style}
          limits={limits}
          avatarUrl={avatarUrl}
          bannerUrl={bannerUrl}
          botProfile={botProfile}
          botProfileLoading={botProfileLoading}
          mutualGuilds={guilds}
        />
      }
    >
      {/* Ce qui est réglable passe devant ce qui demande Moddy Max. */}
      <Section title={t("modules.bot_customization.styleTitle")}>
        <SelectRow
          label={t("modules.bot_customization.font")}
          value={style.font_id === null ? NONE : String(style.font_id)}
          onChange={(v) => patchStyle({ font_id: v === NONE ? null : Number(v) })}
          options={[
            { value: NONE, label: t("modules.bot_customization.fontDefault") },
            ...withSaved(limits.font_ids, style.font_id).map((id) => ({
              value: String(id),
              label: fontLabel(id),
              preview: <FontSample id={id} name={fontLabel(id)} />,
              disabled: !limits.font_ids.includes(id),
            })),
          ]}
        />
        <SelectRow
          label={t("modules.bot_customization.effect")}
          value={style.effect_id === null ? NONE : String(style.effect_id)}
          onChange={(v) => handleEffectChange(v === NONE ? null : Number(v), limits)}
          options={[
            { value: NONE, label: t("modules.bot_customization.effectNone") },
            ...withSaved(limits.effect_ids, style.effect_id).map((id) => ({
              value: String(id),
              label: effectLabel(id),
              // Sans animation : elle tournerait aussi dans le champ fermé.
              preview: (
                <NameStylePreview
                  name={effectLabel(id)}
                  font={fontSlug(style.font_id)}
                  effect={effectSlug(id, limits.gradient_effect_id)}
                  colors={style.colors.filter(isValidHex)}
                  animated={false}
                />
              ),
              disabled: !limits.effect_ids.includes(id),
            })),
          ]}
        />
        {Array.from({ length: slots.max }, (_, index) => (
          <ColorRow
            key={index}
            label={t(
              `modules.bot_customization.${slots.max === 1 ? "color" : index === 0 ? "colorFrom" : "colorTo"}`
            )}
            value={style.colors[index] ?? null}
            // Sans effet, la couleur est facultative.
            defaultColor={slots.min === 0 ? DEFAULT_NAME_COLOR : undefined}
            onChange={(v) => (v === null ? patchStyle({ colors: [] }) : setColor(index, v))}
            error={index === 0 ? fieldErrors.colors : undefined}
          />
        ))}
      </Section>

      <Section title={t("modules.bot_customization.identityTitle")}>
        {!isPremium && (
          <LinkRow
            label={t("modules.bot_customization.premiumBadge")}
            description={t("modules.bot_customization.premiumLockDescription")}
            to="/premium"
          />
        )}
        <TextRow
          label={t("modules.bot_customization.nickname")}
          value={draft.nickname}
          onChange={(nickname) => patch({ nickname })}
          placeholder={botProfile?.username ?? t("modules.bot_customization.nicknamePlaceholder")}
          maxLength={limits.nickname_max_length}
          disabled={isLocked("nickname")}
          error={fieldErrors.nickname}
        />
        {erase("nickname")}
        {images.map(({ field, url, current }) => (
          <ImageRow
            key={field}
            label={t(`modules.bot_customization.${field}`)}
            description={t("modules.bot_customization.imageMax", { size: formatBytes(limits.image_max_bytes, i18n.language) })}
            wide={field === "banner"}
            value={url}
            accept={limits.image_content_types}
            disabled={isLocked(`${field}_url`)}
            onPick={(file) => pickImage(field, file, limits)}
            onRemove={() =>
              patch({ [field]: { kind: draft[field].kind === "file" || !current ? "keep" : "clear" } })
            }
            error={fieldErrors[field]}
          />
        ))}
        <MessageRow
          label={t("modules.bot_customization.bio")}
          value={draft.bio}
          onChange={(bio) => patch({ bio })}
          placeholder={botProfile?.bio ?? t("modules.bot_customization.bioPlaceholder")}
          maxLength={limits.bio_max_length}
          disabled={isLocked("bio")}
          error={fieldErrors.bio}
        />
        {erase("bio")}
      </Section>

      {state.config.updated_at && (
        <Section>
          <InfoRow
            label={t("modules.bot_customization.lastChange")}
            value={[
              new Date(state.config.updated_at).toLocaleDateString(i18n.language, { dateStyle: "long" }),
              updatedByProfile.data?.display_name,
            ]
              .filter(Boolean)
              .join(", ")}
          />
        </Section>
      )}
    </ModulePage>
  )
}
