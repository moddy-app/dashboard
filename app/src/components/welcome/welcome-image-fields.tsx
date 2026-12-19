import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { UploadIcon, XIcon } from "@/components/icons"
import { ColorPicker } from "@/components/pickers"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { WelcomeImageCropper } from "@/components/welcome/welcome-image-cropper"
import { WelcomeImagePreview } from "@/components/welcome/welcome-image-preview"
import { DEFAULT_CROP } from "@/lib/image-crop"
import { buildImage, imageFileError, type ImageDraft } from "@/lib/welcome-image"
import { fetchWelcomeBackground } from "@/services/welcome-image"
import {
  WELCOME_IMAGE_DEFAULT_PRESET,
  WELCOME_IMAGE_MAX_BYTES,
  WELCOME_IMAGE_PRESETS,
  WELCOME_IMAGE_TEXT_MAX,
} from "@/types/api"

// Section « Image » du formulaire d'un message de bienvenue : activation, fond
// (couleur ou image envoyée), texte, et aperçu avec l'avatar de la personne
// connectée. L'image elle-même est dessinée par le bot à chaque arrivée.

/** Empreinte factice d'un fichier pas encore envoyé (aperçu seulement, jamais écrite). */
const PENDING_SHA = "0".repeat(64)

interface WelcomeImageFieldsProps {
  draft: ImageDraft
  onChange: (patch: Partial<ImageDraft>) => void
  guildId: string | null
  /** Id du message modifié ; `null` tant qu'il n'est pas enregistré. */
  entryId: string | null
  disabled?: boolean
}

export function WelcomeImageFields({ draft, onChange, guildId, entryId, disabled }: WelcomeImageFieldsProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const { fileUrl, storedUrl, loadingStored } = useBackgroundUrls(draft, guildId, entryId)

  // Un fichier choisi n'a pas encore d'empreinte : une valeur d'attente suffit
  // pour que l'aperçu le traite comme un fond « image ».
  const image = buildImage(draft, draft.file ? PENDING_SHA : draft.storedImage)
  const previewUrl = draft.mode === "image" ? (fileUrl ?? storedUrl) : null
  const hasPicture = draft.file !== null || draft.storedImage !== null

  const pick = (file: File) => {
    const error = imageFileError(file)
    if (error) {
      toast.error(t(`modules.welcome_channel.image.errors.${error}`, { max: WELCOME_IMAGE_MAX_BYTES / (1024 * 1024) }))
      return
    }
    onChange({ file, source: file, crop: DEFAULT_CROP })
  }

  return (
    <FieldGroup>
      <Field orientation="horizontal">
        <div className="flex flex-1 flex-col gap-1">
          <FieldLabel>{t("modules.welcome_channel.image.enable")}</FieldLabel>
          <FieldDescription>{t("modules.welcome_channel.image.enableHint")}</FieldDescription>
        </div>
        <Switch checked={draft.enabled} onCheckedChange={(v) => onChange({ enabled: v })} disabled={disabled} />
      </Field>

      {draft.enabled && (
        <>
          <WelcomeImagePreview image={{ ...image, enabled: true, text: draft.text }} backgroundUrl={previewUrl} />

          <Field>
            <FieldLabel>{t("modules.welcome_channel.image.background")}</FieldLabel>
            <ToggleGroup
              type="single"
              variant="outline"
              value={draft.mode}
              onValueChange={(v) => v && onChange({ mode: v as ImageDraft["mode"] })}
              className="w-full"
              disabled={disabled}
            >
              <ToggleGroupItem value="color" className="flex-1">
                {t("modules.welcome_channel.image.modeColor")}
              </ToggleGroupItem>
              <ToggleGroupItem value="image" className="flex-1">
                {t("modules.welcome_channel.image.modeImage")}
              </ToggleGroupItem>
            </ToggleGroup>
          </Field>

          {draft.mode === "color" ? (
            <Field>
              <FieldLabel>{t("modules.welcome_channel.image.color")}</FieldLabel>
              <ColorPicker
                value={draft.color}
                onChange={(v) => onChange({ color: v })}
                defaultColor={WELCOME_IMAGE_PRESETS[WELCOME_IMAGE_DEFAULT_PRESET]}
                swatches={Object.values(WELCOME_IMAGE_PRESETS)}
                allowReset
                disabled={disabled}
              />
            </Field>
          ) : (
            <Field>
              <FieldLabel>{t("modules.welcome_channel.image.picture")}</FieldLabel>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  // Réinitialise la valeur : re-choisir le même fichier après un
                  // refus doit redéclencher `change`.
                  e.target.value = ""
                  if (file) pick(file)
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
                  <UploadIcon data-icon="inline-start" />
                  {hasPicture ? t("modules.welcome_channel.image.replace") : t("modules.welcome_channel.image.choose")}
                </Button>
                {draft.source && (
                  <>
                    <span className="min-w-0 truncate text-sm text-muted-foreground">{draft.source.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={disabled}
                      onClick={() => onChange({ file: null, source: null, crop: DEFAULT_CROP })}
                      aria-label={t("modules.welcome_channel.image.cancelPicture")}
                    >
                      <XIcon />
                    </Button>
                  </>
                )}
                {!draft.file && loadingStored && <Skeleton className="h-4 w-24" />}
              </div>
              {draft.source && (
                <WelcomeImageCropper
                  key={`${draft.source.name}:${draft.source.size}:${draft.source.lastModified}`}
                  source={draft.source}
                  crop={draft.crop}
                  onCommit={(crop, file) => onChange({ crop, file })}
                  disabled={disabled}
                />
              )}
              <FieldDescription>
                {draft.source
                  ? t("modules.welcome_channel.image.cropHint")
                  : t("modules.welcome_channel.image.pictureHint", { max: WELCOME_IMAGE_MAX_BYTES / (1024 * 1024) })}
              </FieldDescription>
            </Field>
          )}

          <Field>
            <FieldLabel>{t("modules.welcome_channel.image.text")}</FieldLabel>
            <Input
              value={draft.text}
              maxLength={WELCOME_IMAGE_TEXT_MAX}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder={t("modules.welcome_channel.image.textPlaceholder")}
              disabled={disabled}
            />
            <FieldDescription>{t("modules.welcome_channel.image.textHint")}</FieldDescription>
          </Field>
        </>
      )}
    </FieldGroup>
  )
}

/**
 * Adresses des deux images que l'aperçu peut montrer : le fichier choisi, et
 * celle déjà stockée (téléchargée une fois par message).
 */
function useBackgroundUrls(draft: ImageDraft, guildId: string | null, entryId: string | null) {
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null)
  const [stored, setStored] = useState<{ key: string; url: string | null } | null>(null)

  // Aperçu du fichier choisi : lu en data URL, sans adresse locale à libérer.
  useEffect(() => {
    const file = draft.file
    if (!file) return
    let cancelled = false
    const reader = new FileReader()
    reader.onload = () => {
      if (!cancelled && typeof reader.result === "string") setPicked({ file, url: reader.result })
    }
    reader.readAsDataURL(file)
    return () => {
      cancelled = true
      reader.abort()
    }
  }, [draft.file])
  const fileUrl = picked && picked.file === draft.file ? picked.url : null

  const key = guildId && entryId && draft.storedImage ? `${guildId}/${entryId}/${draft.storedImage}` : null
  const wanted = draft.enabled && draft.mode === "image" && !draft.file && key !== null
  useEffect(() => {
    if (!wanted || !guildId || !entryId) return
    const controller = new AbortController()
    let created: string | null = null
    fetchWelcomeBackground(guildId, entryId, controller.signal)
      .then((url) => {
        created = url
        if (controller.signal.aborted) {
          if (url) URL.revokeObjectURL(url)
          return
        }
        setStored({ key: key!, url })
      })
      // L'aperçu se passe de l'image stockée si elle ne se charge pas.
      .catch(() => {})
    return () => {
      controller.abort()
      if (created) URL.revokeObjectURL(created)
    }
  }, [wanted, guildId, entryId, key])

  const storedUrl = stored && stored.key === key ? stored.url : null
  return { fileUrl, storedUrl, loadingStored: wanted && stored?.key !== key }
}

