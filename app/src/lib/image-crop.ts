// Recadrage d'une image choisie avant son envoi (fond de l'image de bienvenue).
//
// Le cadre garde les proportions de la bannière du bot (1000 × 360). Le
// réglage tient en trois nombres : un zoom (1 = l'image remplit tout juste le
// cadre) et le point de l'image placé au centre du cadre, en coordonnées
// relatives (0 à 1). Les mêmes fonctions servent à l'affichage du cadre et au
// fichier envoyé : ce que vous voyez est ce qui part.

/** Largeur et hauteur de la bannière du bot. */
export const CROP_WIDTH = 1000
export const CROP_HEIGHT = 360
export const CROP_ASPECT = CROP_WIDTH / CROP_HEIGHT

export const MIN_ZOOM = 1
export const MAX_ZOOM = 4

export interface ImageCrop {
  /** 1 = cadre rempli au plus juste ; jusqu'à {@link MAX_ZOOM}. */
  zoom: number
  /** Position horizontale, dans l'image, du centre du cadre (0 à 1). */
  x: number
  /** Position verticale, dans l'image, du centre du cadre (0 à 1). */
  y: number
}

export const DEFAULT_CROP: ImageCrop = { zoom: 1, x: 0.5, y: 0.5 }

/** Zone de l'image source visible dans le cadre, en pixels de l'image. */
export interface CropRect {
  sx: number
  sy: number
  sw: number
  sh: number
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Taille de la zone visible à un zoom donné, en pixels de l'image source. */
function visibleSize(width: number, height: number, zoom: number) {
  const base =
    width / height > CROP_ASPECT
      ? { w: height * CROP_ASPECT, h: height }
      : { w: width, h: width / CROP_ASPECT }
  return { w: base.w / zoom, h: base.h / zoom }
}

/** Ramène le zoom dans ses bornes et le centre pour que le cadre reste dans l'image. */
export function normalizeCrop(width: number, height: number, crop: ImageCrop): ImageCrop {
  const zoom = clamp(Number.isFinite(crop.zoom) ? crop.zoom : 1, MIN_ZOOM, MAX_ZOOM)
  const { w, h } = visibleSize(width, height, zoom)
  const halfX = w / 2 / width
  const halfY = h / 2 / height
  return {
    zoom,
    x: clamp(Number.isFinite(crop.x) ? crop.x : 0.5, halfX, 1 - halfX),
    y: clamp(Number.isFinite(crop.y) ? crop.y : 0.5, halfY, 1 - halfY),
  }
}

/** Zone de l'image qui remplit le cadre. */
export function cropRect(width: number, height: number, crop: ImageCrop): CropRect {
  const c = normalizeCrop(width, height, crop)
  const { w, h } = visibleSize(width, height, c.zoom)
  return { sx: c.x * width - w / 2, sy: c.y * height - h / 2, sw: w, sh: h }
}

/**
 * Déplace le cadre. `dx` et `dy` sont des glissements exprimés en part de la
 * taille du cadre (1 = toute sa largeur) : tirer l'image vers la droite montre
 * donc ce qui se trouve à sa gauche.
 */
export function panCrop(width: number, height: number, crop: ImageCrop, dx: number, dy: number): ImageCrop {
  const { w, h } = visibleSize(width, height, normalizeCrop(width, height, crop).zoom)
  return normalizeCrop(width, height, {
    zoom: crop.zoom,
    x: crop.x - (dx * w) / width,
    y: crop.y - (dy * h) / height,
  })
}

/** Dessine la zone cadrée sur tout le canvas. */
export function drawCrop(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  width: number,
  height: number,
  crop: ImageCrop
) {
  const { sx, sy, sw, sh } = cropRect(width, height, crop)
  const canvas = ctx.canvas
  ctx.fillStyle = "#1E1F22" // le JPEG n'a pas de transparence : même fond sombre que le bot
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
}

/** Fichier JPEG de la bannière (1000 × 360) pour le cadrage choisi. */
export async function renderCrop(
  bitmap: ImageBitmap,
  crop: ImageCrop,
  sourceName: string
): Promise<File | null> {
  const canvas = document.createElement("canvas")
  canvas.width = CROP_WIDTH
  canvas.height = CROP_HEIGHT
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  drawCrop(ctx, bitmap, bitmap.width, bitmap.height, crop)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92))
  if (!blob) return null
  const base = sourceName.replace(/\.[^./\\]+$/, "") || "fond"
  return new File([blob], `${base}.jpg`, { type: "image/jpeg" })
}
