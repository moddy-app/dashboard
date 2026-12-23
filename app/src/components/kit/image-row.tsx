import { useId, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { CloseIcon, ImageIcon } from "@/components/kit/icons"
import { ImageCropModal } from "@/components/kit/image-crop"
import { FieldRow, type FieldRowProps } from "@/components/kit/row"
import type { Size } from "@/lib/image-crop"
import { cn } from "@/lib/utils"

interface ImageRowProps extends Pick<FieldRowProps, "label" | "description" | "error" | "disabled"> {
  /** Image en place ou choisie, `null` s'il n'y en a pas. */
  value: string | null
  /** Types acceptés : `image/png`. */
  accept: string[]
  /** Bannière plutôt qu'avatar rond. */
  wide?: boolean
  /** Fait cadrer l'image choisie à cette taille : `onPick` reçoit alors un JPEG à ces dimensions. */
  crop?: Size
  onPick: (file: File) => void
  /** Reste permis quand le champ est verrouillé : on peut toujours retirer. */
  onRemove?: () => void
}

/** Une image à choisir : vignette, bouton, croix pour la retirer. */
export function ImageRow({ value, accept, wide, crop, onPick, onRemove, ...row }: ImageRowProps) {
  const { t } = useTranslation()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [cropping, setCropping] = useState<{ image: ImageBitmap; name: string } | null>(null)
  const [unreadable, setUnreadable] = useState(false)

  const pick = async (file: File) => {
    if (!crop) return onPick(file)
    try {
      setCropping({ image: await createImageBitmap(file), name: file.name })
      setUnreadable(false)
    } catch {
      setUnreadable(true)
    }
  }
  return (
    <FieldRow id={id} {...row} error={unreadable ? t("kit.image.unreadable") : row.error}>
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "flex h-9 shrink-0 items-center justify-center overflow-hidden bg-muted text-muted-foreground",
            wide ? "w-20 rounded-lg" : "w-9 rounded-full"
          )}
        >
          {value ? (
            <img src={value} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <ImageIcon aria-hidden className="size-4" />
          )}
        </span>
        <input
          ref={input}
          type="file"
          accept={accept.join(",")}
          className="hidden"
          aria-label={row.label}
          disabled={row.disabled}
          onChange={(e) => {
            const file = e.target.files?.[0]
            // Vidé pour que choisir de nouveau le même fichier compte.
            e.target.value = ""
            if (file) void pick(file)
          }}
        />
        <Button id={id} type="button" variant="outline" disabled={row.disabled} onClick={() => input.current?.click()}>
          {t(value ? "kit.image.replace" : "kit.image.choose")}
        </Button>
        {value && onRemove && (
          <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label={t("kit.image.remove", { name: row.label })}>
            <CloseIcon />
          </Button>
        )}
      </div>
      {crop && cropping && (
        <ImageCropModal
          {...cropping}
          size={crop}
          onClose={() => setCropping(null)}
          onDone={(file) => {
            setCropping(null)
            onPick(file)
          }}
        />
      )}
    </FieldRow>
  )
}
