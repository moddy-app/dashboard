// Cadrage d'une image avant son envoi : un zoom (1 = l'image remplit tout juste
// le cadre) et le point de l'image placé au centre du cadre, de 0 à 1. Le cadre
// affiché et le fichier envoyé passent par le même dessin.

export const MAX_ZOOM = 4

export interface ImageCrop {
  zoom: number
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

export const DEFAULT_CROP: ImageCrop = { zoom: 1, x: 0.5, y: 0.5 }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Partie de l'image visible dans le cadre, en pixels de l'image. */
function visible(image: Size, frame: Size, zoom: number): Size {
  const scale = Math.max(frame.width / image.width, frame.height / image.height) * zoom
  return { width: frame.width / scale, height: frame.height / scale }
}

/** Garde le cadre dans l'image. */
export function clampCrop(image: Size, frame: Size, crop: ImageCrop): ImageCrop {
  const zoom = clamp(crop.zoom, 1, MAX_ZOOM)
  const { width, height } = visible(image, frame, zoom)
  const x = width / 2 / image.width
  const y = height / 2 / image.height
  return { zoom, x: clamp(crop.x, x, 1 - x), y: clamp(crop.y, y, 1 - y) }
}

/** Fait glisser l'image de `dx`, `dy`, en part de la taille du cadre. */
export function panCrop(image: Size, frame: Size, crop: ImageCrop, dx: number, dy: number): ImageCrop {
  const { width, height } = visible(image, frame, crop.zoom)
  return clampCrop(image, frame, {
    zoom: crop.zoom,
    x: crop.x - (dx * width) / image.width,
    y: crop.y - (dy * height) / image.height,
  })
}

export function drawCrop(canvas: HTMLCanvasElement, image: ImageBitmap, crop: ImageCrop): void {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const { zoom, x, y } = clampCrop(image, canvas, crop)
  const { width, height } = visible(image, canvas, zoom)
  // Le fichier envoyé n'a pas de transparence : le même fond sombre que Moddy.
  ctx.fillStyle = "#14151B"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(image, x * image.width - width / 2, y * image.height - height / 2, width, height, 0, 0, canvas.width, canvas.height)
}

/** Le contenu du cadre, en JPEG. `null` si le navigateur ne sait pas l'écrire. */
export async function cropToFile(canvas: HTMLCanvasElement, name: string): Promise<File | null> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92))
  return blob && new File([blob], `${name.replace(/\.[^.]+$/, "") || "image"}.jpg`, { type: "image/jpeg" })
}
