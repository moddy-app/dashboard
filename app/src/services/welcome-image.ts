import { api, API_BASE, ApiError } from "@/lib/auth"
import type { WelcomeBackgroundUpload } from "@/types/api"

// Image de fond d'un message de bienvenue (module welcome_channel).
//
// Le backend relaie l'envoi au bot, qui normalise l'image (recadrage, JPEG,
// métadonnées retirées) et la conserve : elle ne dépend pas d'une URL Discord
// qui expire. La config ne garde que l'empreinte `sha256` renvoyée ici.
//
// L'envoi exige que le message existe déjà dans la config : l'enregistrer
// d'abord, puis envoyer l'image, puis écrire la config qui la référence.

const path = (guildId: string | number, entryId: string) =>
  `/guilds/${guildId}/modules/welcome_channel/messages/${entryId}/background`

/** Envoie (ou remplace) l'image de fond d'un message déjà enregistré. */
export async function uploadWelcomeBackground(
  guildId: string | number,
  entryId: string,
  file: File
): Promise<WelcomeBackgroundUpload> {
  const form = new FormData()
  form.append("file", file)
  return (await api(path(guildId, entryId), { method: "POST", body: form })) as WelcomeBackgroundUpload
}

/** Supprime l'image de fond stockée. Sans effet quand il n'y en a pas. */
export async function deleteWelcomeBackground(guildId: string | number, entryId: string): Promise<void> {
  await api(path(guildId, entryId), { method: "DELETE" })
}

/**
 * Image de fond stockée, sous forme d'URL locale (`blob:`) pour l'aperçu.
 * `null` quand il n'y en a pas. Le cookie de session doit accompagner la
 * requête, ce qu'un `<img src>` vers une autre origine ne garantit pas.
 * L'appelant libère l'URL avec `URL.revokeObjectURL`.
 */
export async function fetchWelcomeBackground(
  guildId: string | number,
  entryId: string,
  signal?: AbortSignal
): Promise<string | null> {
  const response = await fetch(`${API_BASE}${path(guildId, entryId)}`, {
    credentials: "include",
    signal,
  })
  if (response.status === 404) return null
  if (!response.ok) throw new ApiError(response.status, `HTTP ${response.status}`)
  return URL.createObjectURL(await response.blob())
}

/**
 * Clé i18n (sous `modules.welcome_channel.image.errors`) pour une image refusée,
 * ou `null` quand le backend a répondu autre chose : le message du backend est
 * alors affiché tel quel.
 */
export function welcomeUploadErrorKey(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  const code = typeof error.detail === "string" ? error.detail : ""
  switch (code) {
    case "image_too_large":
    case "too_large":
    case "too_many_pixels":
      return "tooLarge"
    case "invalid_image_type":
    case "unsupported_media_type":
    case "unsupported_image":
      return "notAnImage"
    case "unknown_entry":
      return "unknownMessage"
    default:
      return error.status === 413 ? "tooLarge" : error.status === 415 ? "notAnImage" : null
  }
}
