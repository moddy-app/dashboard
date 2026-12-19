import { useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { RestartAltIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import {
  CROP_HEIGHT,
  CROP_WIDTH,
  DEFAULT_CROP,
  MAX_ZOOM,
  MIN_ZOOM,
  drawCrop,
  normalizeCrop,
  panCrop,
  renderCrop,
  type ImageCrop,
} from "@/lib/image-crop"

interface WelcomeImageCropperProps {
  /** Fichier choisi, tel quel : le cadrage repart toujours de lui. */
  source: File
  crop: ImageCrop
  /** Appelé quand un geste se termine, avec le fichier recadré à envoyer. */
  onCommit: (crop: ImageCrop, file: File) => void
  disabled?: boolean
}

// Contour de la zone visible sur la carte de la bannière : 24 px de marge sur
// 1000 × 360 (voir `welcome-image-preview.tsx`).
const GUIDE_INSET = 2.4 // en cqw, sur les quatre côtés
const GUIDE_RADIUS = 2.8
const KEY_STEP = 0.03 // part de la taille du cadre par appui sur une flèche

/**
 * Cadrage de l'image de fond : on fait glisser l'image dans un cadre aux
 * proportions de la bannière et on règle le zoom. Le canvas est dessiné avec les
 * mêmes fonctions que le fichier envoyé. Un format que le navigateur ne sait pas
 * décoder n'affiche rien : le fichier d'origine part alors tel quel, et le bot le
 * recadre au centre.
 */
export function WelcomeImageCropper({ source, crop, onCommit, disabled }: WelcomeImageCropperProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const sequence = useRef(0)
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null)
  const [live, setLive] = useState<ImageCrop>(crop)

  useEffect(() => {
    let cancelled = false
    let decoded: ImageBitmap | null = null
    createImageBitmap(source)
      .then((result) => {
        if (cancelled) {
          result.close()
          return
        }
        decoded = result
        setBitmap(result)
        setLive((current) => normalizeCrop(result.width, result.height, current))
      })
      .catch(() => {})
    return () => {
      cancelled = true
      decoded?.close()
    }
  }, [source])

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d")
    if (ctx && bitmap) drawCrop(ctx, bitmap, bitmap.width, bitmap.height, live)
  }, [bitmap, live])

  // Fichier recadré pour un cadrage terminé. Un geste plus récent rend le
  // résultat d'un geste plus ancien caduc.
  const commit = useCallback(
    async (next: ImageCrop) => {
      if (!bitmap) return
      const turn = ++sequence.current
      const file = await renderCrop(bitmap, next, source.name)
      if (file && turn === sequence.current) onCommit(next, file)
    },
    [bitmap, source.name, onCommit]
  )

  if (!bitmap) return null

  const move = (dx: number, dy: number) => {
    const next = panCrop(bitmap.width, bitmap.height, live, dx, dy)
    setLive(next)
    return next
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        className="@container relative aspect-[1000/360] w-full touch-none overflow-hidden rounded-lg border bg-muted select-none"
        style={{ cursor: disabled ? "default" : "grab" }}
        role="group"
        tabIndex={disabled ? -1 : 0}
        aria-label={t("modules.welcome_channel.image.cropLabel")}
        onPointerDown={(e) => {
          if (disabled) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          const last = drag.current
          if (!last) return
          const rect = e.currentTarget.getBoundingClientRect()
          drag.current = { x: e.clientX, y: e.clientY }
          move((e.clientX - last.x) / rect.width, (e.clientY - last.y) / rect.height)
        }}
        onPointerUp={() => {
          if (!drag.current) return
          drag.current = null
          void commit(live)
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        onKeyDown={(e) => {
          if (disabled) return
          const step = { ArrowLeft: [KEY_STEP, 0], ArrowRight: [-KEY_STEP, 0], ArrowUp: [0, KEY_STEP], ArrowDown: [0, -KEY_STEP] }[e.key]
          if (!step) return
          e.preventDefault()
          void commit(move(step[0], step[1]))
        }}
      >
        <canvas ref={canvasRef} width={CROP_WIDTH} height={CROP_HEIGHT} className="size-full" />
        <div
          className="pointer-events-none absolute"
          style={{
            inset: `${GUIDE_INSET}cqw`,
            borderRadius: `${GUIDE_RADIUS}cqw`,
            border: "0.2cqw dashed rgb(255 255 255 / 0.9)",
            boxShadow: "0 0 0 100cqw rgb(0 0 0 / 0.4)",
          }}
        />
      </div>

      <div className="flex items-center gap-3">
        <span className="shrink-0 text-sm text-muted-foreground">{t("modules.welcome_channel.image.zoom")}</span>
        <Slider
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={[live.zoom]}
          disabled={disabled}
          aria-label={t("modules.welcome_channel.image.zoom")}
          onValueChange={([zoom]) => setLive((current) => normalizeCrop(bitmap.width, bitmap.height, { ...current, zoom }))}
          onValueCommit={([zoom]) => void commit(normalizeCrop(bitmap.width, bitmap.height, { ...live, zoom }))}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={t("modules.welcome_channel.image.cropReset")}
          onClick={() => {
            setLive(DEFAULT_CROP)
            void commit(DEFAULT_CROP)
          }}
        >
          <RestartAltIcon />
        </Button>
      </div>
    </div>
  )
}
