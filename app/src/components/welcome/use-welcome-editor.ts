import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import type { Welcome } from "@/components/welcome/use-welcome"
import { useGuildContext } from "@/contexts/GuildContext"
import { stableStringify } from "@/lib/automod"
import { hexToInt } from "@/lib/color"
import { logger } from "@/lib/logger"
import {
  WELCOME_MESSAGE_MAX,
  accentToHex,
  generateWelcomeId,
  type WelcomeEntry,
  type WelcomeKind,
} from "@/lib/welcome"
import { imageUploadErrorKey, readWelcomeImage } from "@/lib/welcome-image"
import { fetchWelcomeBackground, uploadWelcomeBackground } from "@/services/welcome-image"
import type { WelcomeImage } from "@/types/api"

const K = "modules.welcome_channel"
const LOG = "module:welcome"

export interface WelcomeDraft {
  /** Toujours `null` en message privé. */
  channel_id: string | null
  message: string
  /** Hex, `null` = couleur par défaut. */
  accent_color: string | null
  image: WelcomeImage
}

export interface WelcomeErrors {
  channel?: string
  message?: string
  picture?: string
}

interface EditorOptions {
  kind: WelcomeKind
  /** `null` = nouveau message. */
  source: WelcomeEntry | null
  welcome: Welcome
  /** Où continuer après une création, ou devant une erreur. */
  goTo: (place: "home" | "message" | "image", id?: string) => void
}

/** Brouillon d'un message, partagé par sa page et celle de son image. */
export function useWelcomeEditor({ kind, source, welcome, goTo }: EditorOptions) {
  const { t } = useTranslation()
  const { selectedGuildId } = useGuildContext()

  const saved: WelcomeDraft = source
    ? {
        channel_id: source.channel_id ?? null,
        message: source.message,
        accent_color: source.accent_color === null ? null : accentToHex(source.accent_color),
        image: readWelcomeImage(source.image),
      }
    : {
        channel_id: null,
        message: t(`${K}.${kind === "dm" ? "defaultDm" : "defaultMessage"}`),
        accent_color: null,
        image: readWelcomeImage(null),
      }

  const [draft, setDraft] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<WelcomeErrors>({})
  /** Fond choisi, envoyé seulement à l'enregistrement. */
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null)
  const [stored, setStored] = useState<{ sha: string; url: string } | null>(null)

  // Une adresse locale remplacée ne sert plus.
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked])
  useEffect(() => () => void (stored && URL.revokeObjectURL(stored.url)), [stored])

  const entryId = source?.id
  const sha = source?.image?.background_image ?? null
  const known = stored?.sha === sha
  useEffect(() => {
    if (!sha || !entryId || !selectedGuildId || known) return
    const request = new AbortController()
    fetchWelcomeBackground(selectedGuildId, entryId, request.signal)
      .then((url) => url && setStored({ sha, url }))
      .catch((e) => !request.signal.aborted && logger.warn(LOG, "Background unavailable", e))
    return () => request.abort()
  }, [sha, entryId, selectedGuildId, known])

  const patch = (changes: Partial<WelcomeDraft>) => {
    setDraft((d) => ({ ...d, ...changes }))
    setErrors({})
  }
  const patchImage = (changes: Partial<WelcomeImage>) => {
    setDraft((d) => ({ ...d, image: { ...d.image, ...changes } }))
    setErrors({})
  }

  const save = async () => {
    const message = draft.message.trim()
    const image = { ...draft.image, text: draft.image.text.trim() }
    const onPicture = image.background_type === "image"
    // Une couleur a remplacé l'image : le fond envoyé n'est plus référencé.
    if (!onPicture) image.background_image = null
    const file = kind === "channel" && image.enabled && onPicture ? (picked?.file ?? null) : null

    // Le backend refuse la liste entière au premier défaut : on le dit ici, sur le bon champ.
    const found: WelcomeErrors = {}
    if (kind === "channel" && !draft.channel_id) found.channel = t(`${K}.errorChannelRequired`)
    if (!message) found.message = t(`${K}.errorMessageRequired`)
    else if (message.length > WELCOME_MESSAGE_MAX) found.message = t(`${K}.errorMessageTooLong`, { max: WELCOME_MESSAGE_MAX })
    if (image.enabled && onPicture && !file && !image.background_image) found.picture = t(`${K}.image.errors.required`)
    setErrors(found)
    if (found.channel || found.message) return goTo("message")
    if (found.picture) return goTo("image")
    if (!selectedGuildId) return

    const all = welcome.entries[kind]
    const entry: WelcomeEntry = {
      // `id` et date de création repris tels quels : Moddy reconnaît un message à son id.
      ...(source ?? {
        id: generateWelcomeId(kind, all),
        enabled: true,
        created_by: null,
        created_at: new Date().toISOString(),
      }),
      message,
      accent_color: draft.accent_color === null ? null : hexToInt(draft.accent_color),
      ...(kind === "channel" ? { channel_id: draft.channel_id!, image } : {}),
    }
    const withEntry = (next: WelcomeEntry) => (source ? all.map((m) => (m.id === next.id ? next : m)) : [...all, next])

    logger.event(LOG, source ? "Update message" : "Add message", { id: entry.id, kind })
    setSaving(true)
    let created = false
    try {
      if (file) {
        // L'image s'attache à un message qui existe : on le crée d'abord, sans elle.
        if (!source) {
          await welcome.persist(kind, withEntry({ ...entry, image: { ...image, enabled: false } }))
          created = true
        }
        image.background_image = await uploadWelcomeBackground(selectedGuildId, entry.id, file)
      }
      await welcome.persist(kind, withEntry(entry))
      if (file && image.background_image) setStored({ sha: image.background_image, url: URL.createObjectURL(file) })
      if (sha && !image.background_image) await welcome.dropPicture(entry.id)
      toast.success(t(source ? "modules.saved" : `${K}.addedSuccess`))
      setPicked(null)
      setDraft({ ...draft, message, image })
      if (!source) goTo("home")
    } catch (e) {
      const key = imageUploadErrorKey(e)
      if (key) {
        logger.warn(LOG, "Background refused", e)
        const reason = t(`${K}.image.errors.${key}`)
        toast.error(t(created ? `${K}.image.addedWithout` : "modules.saveError"), { description: reason })
        setErrors({ picture: reason })
      } else welcome.fail(e)
      if (created) goTo("image", entry.id)
      else if (key) goTo("image")
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!source) return
    try {
      await welcome.remove(kind, source)
      toast.success(t(`${K}.removedSuccess`))
      goTo("home")
    } catch (e) {
      welcome.fail(e)
    }
  }

  return {
    draft,
    patch,
    patchImage,
    errors,
    saving,
    save,
    remove,
    form: {
      dirty: picked !== null || stableStringify(draft) !== stableStringify(saved),
      saving,
      onSave: save,
      onDiscard: () => {
        setDraft(saved)
        setErrors({})
        setPicked(null)
      },
    },
    picture: {
      url: picked?.url ?? (draft.image.background_image && known ? (stored?.url ?? null) : null),
      onPick: (file: File) => {
        setPicked({ file, url: URL.createObjectURL(file) })
        setErrors({})
      },
      onRemove: () => {
        setPicked(null)
        patchImage({ background_image: null })
      },
    },
  }
}

export type WelcomeEditor = ReturnType<typeof useWelcomeEditor>
