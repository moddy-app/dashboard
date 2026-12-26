import { useEffect, useRef, useState, type ComponentProps, type RefObject } from "react"
import { useTranslation } from "react-i18next"

import { Slider } from "@/components/ui/slider"
import { Modal } from "@/components/kit/modal"
import { DEFAULT_CROP, MAX_ZOOM, clampCrop, cropToFile, drawCrop, panCrop, type ImageCrop, type Size } from "@/lib/image-crop"

/** Un appui sur une flèche, en part du cadre. */
const STEP = 0.04
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [STEP, 0],
  ArrowRight: [-STEP, 0],
  ArrowUp: [0, STEP],
  ArrowDown: [0, -STEP],
}

interface FrameProps extends ComponentProps<"canvas"> {
  canvas: RefObject<HTMLCanvasElement | null>
  image: ImageBitmap
  crop: ImageCrop
}

/** Composant à part : la fenêtre se monte après son parent, le dessin doit attendre le cadre. */
function Frame({ canvas, image, crop, ...props }: FrameProps) {
  useEffect(() => {
    if (canvas.current) drawCrop(canvas.current, image, crop)
  }, [canvas, image, crop])
  return <canvas ref={canvas} {...props} />
}

interface ImageCropModalProps {
  image: ImageBitmap
  name: string
  /** Taille du fichier rendu, donc proportions du cadre. */
  size: Size
  onDone: (file: File) => void
  onClose: () => void
}

/** Interne au kit (`ImageRow crop`) : on fait glisser l'image dans son cadre, et on zoome. */
export function ImageCropModal({ image, name, size, onDone, onClose }: ImageCropModalProps) {
  const { t } = useTranslation()
  const canvas = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const [crop, setCrop] = useState(DEFAULT_CROP)
  const [pending, setPending] = useState(false)

  const move = (dx: number, dy: number) => setCrop((c) => panCrop(image, size, c, dx, dy))

  const submit = async () => {
    if (!canvas.current) return
    setPending(true)
    const file = await cropToFile(canvas.current, name)
    setPending(false)
    if (file) onDone(file)
  }

  return (
    <Modal
      title={t("kit.image.cropTitle")}
      description={t("kit.image.cropHint")}
      onClose={onClose}
      submit={{ label: t("kit.image.cropDone"), onClick: () => void submit(), pending }}
    >
      <Frame
        canvas={canvas}
        image={image}
        crop={crop}
        width={size.width}
        height={size.height}
        role="application"
        tabIndex={0}
        aria-label={t("kit.image.cropFrame")}
        className="w-full cursor-grab touch-none rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          last.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          if (!last.current) return
          const box = e.currentTarget.getBoundingClientRect()
          move((e.clientX - last.current.x) / box.width, (e.clientY - last.current.y) / box.height)
          last.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
        onKeyDown={(e) => {
          const step = ARROWS[e.key]
          if (!step) return
          e.preventDefault()
          move(...step)
        }}
      />
      <div className="flex shrink-0 items-center gap-4 px-4 py-2">
        <span>{t("kit.image.zoom")}</span>
        <Slider
          min={1}
          max={MAX_ZOOM}
          // Le gris du rail se confond avec le fond de la fenêtre.
          className="[&_[data-slot=slider-track]]:bg-foreground/15"
          step={0.01}
          value={[crop.zoom]}
          aria-label={t("kit.image.zoom")}
          onValueChange={([zoom]) => setCrop((c) => clampCrop(image, size, { ...c, zoom }))}
        />
      </div>
    </Modal>
  )
}
