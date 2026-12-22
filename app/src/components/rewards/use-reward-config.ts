import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { stableStringify } from "@/lib/automod"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { RK, cardImageError, rewardRefusal, type RewardErrors } from "@/lib/rewards"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  cardImageUrl,
  deleteCardImage,
  deleteRewardConfig,
  getRewardCatalog,
  getRewardConfig,
  saveRewardConfig,
  uploadCardImage,
  type RewardModuleId,
  type RewardModules,
} from "@/services/rewards"

type ImageChange = { file: File; url: string } | "removed" | null

/**
 * Chargement, brouillon et enregistrement communs aux Niveaux et à l'Économie.
 * L'image de fond se choisit dans le brouillon mais s'envoie à part, à
 * l'enregistrement.
 */
export function useRewardConfig<M extends RewardModuleId>(
  guildId: string,
  moduleId: M,
  validate: (config: RewardModules[M]["config"], catalog: RewardModules[M]["catalog"]) => RewardErrors
) {
  type Config = RewardModules[M]["config"]
  const { t } = useTranslation()
  const { roles, syncModule } = useGuildContext()
  const gates = useSanctionGates(guildId)

  const [catalog, setCatalog] = useState<RewardModules[M]["catalog"] | null>(null)
  /** `undefined` = pas encore lue, `null` = jamais configuré. */
  const [saved, setSaved] = useState<Config | null | undefined>(undefined)
  const [draft, setDraft] = useState<Config | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<RewardErrors>({})
  const [refusal, setRefusal] = useState<string | null>(null)
  const [imageVersion, setImageVersion] = useState<string | null>(null)
  const [image, setImage] = useState<ImageChange>(null)
  const [imageError, setImageError] = useState<string | undefined>()

  useEffect(() => {
    let cancelled = false
    Promise.all([getRewardCatalog(guildId, moduleId), getRewardConfig(guildId, moduleId)])
      .then(([nextCatalog, config]) => {
        if (cancelled) return
        setCatalog(nextCatalog)
        setImageVersion(nextCatalog.card.image_updated_at)
        setSaved(config)
        setDraft(config)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        logger.error(`module:${moduleId}`, "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      })
    return () => {
      cancelled = true
    }
  }, [guildId, moduleId])

  const patch = useCallback((changes: Partial<Config>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
    setErrors({})
  }, [])

  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? id

  const fail = (e: unknown) => {
    logger.error(`module:${moduleId}`, "Save failed", e)
    const message = rewardRefusal(e, roleName)
    if (message) setRefusal(message)
    else handleSaveError(e, { title: t("modules.saveError") })
  }

  /** Écrit une config complète. Ne touche pas au brouillon : à l'appelant de le réaligner. */
  const write = async (next: Partial<Config>): Promise<Config> => {
    // La pause se règle par le menu de l'en-tête : sans `state`, elle est conservée.
    const result = await saveRewardConfig<Config>(guildId, moduleId, { ...next, state: undefined })
    setSaved(result)
    syncModule(moduleId, { ...result })
    return result
  }

  /** Première mise en route, avec les réglages de Moddy. */
  const activate = async () => {
    if (!gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), { title: t("modules.saveError") })
      return
    }
    logger.event(`module:${moduleId}`, "Activate")
    setSaving(true)
    setRefusal(null)
    try {
      setDraft(await write({}))
      toast.success(t(`modules.${moduleId}.activated`))
    } catch (e) {
      fail(e)
    } finally {
      setSaving(false)
    }
  }

  const save = async () => {
    if (!draft || !catalog) return
    const found = validate(draft, catalog)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      toast.error(t("modules.saveError"), { description: t(`${RK}.errors.fix`) })
      return
    }
    logger.event(`module:${moduleId}`, "Save")
    setSaving(true)
    setRefusal(null)
    try {
      // L'image d'abord : une carte réglée sur « image » ne passe pas par un moment sans fond.
      if (image && image !== "removed") setImageVersion(await uploadCardImage(guildId, image.file))
      setDraft(await write(draft))
      if (image === "removed") {
        await deleteCardImage(guildId)
        setImageVersion(null)
      }
      setImage(null)
      toast.success(t("modules.saved"))
    } catch (e) {
      fail(e)
    } finally {
      setSaving(false)
    }
  }

  const discard = () => {
    setDraft(saved ?? null)
    setErrors({})
    setRefusal(null)
    setImage(null)
    setImageError(undefined)
  }

  const reset = async () => {
    logger.event(`module:${moduleId}`, "Delete")
    await deleteRewardConfig(guildId, moduleId)
    setSaved(null)
    setDraft(null)
    setImage(null)
    setErrors({})
    setRefusal(null)
    syncModule(moduleId, null)
  }

  const pickImage = (file: File) => {
    if (!catalog) return
    const error = cardImageError(file, catalog.card)
    setImageError(error ?? undefined)
    if (!error) setImage({ file, url: URL.createObjectURL(file) })
  }

  // L'adresse locale d'une image remplacée ou enregistrée ne sert plus.
  useEffect(() => {
    if (!image || image === "removed") return
    return () => URL.revokeObjectURL(image.url)
  }, [image])

  const imageUrl =
    image === "removed" ? null : image ? image.url : imageVersion ? cardImageUrl(guildId, imageVersion) : null

  const dirty = useMemo(
    () => image !== null || stableStringify(draft) !== stableStringify(saved ?? null),
    [draft, saved, image]
  )

  return {
    catalog,
    saved,
    draft,
    patch,
    setDraft,
    loadError,
    loading: !loadError && (!catalog || saved === undefined),
    saving,
    errors,
    refusal,
    setRefusal,
    fail,
    write,
    activate,
    reset,
    form: { dirty, saving, onSave: save, onDiscard: discard },
    image: {
      url: imageUrl,
      error: imageError,
      onPick: pickImage,
      onRemove: () => setImage(imageVersion ? "removed" : null),
    },
  }
}

export type CardImageControl = ReturnType<typeof useRewardConfig>["image"]
