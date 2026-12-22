import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { ChannelRow, EmojiRow, ModulePage, NumberRow, Section } from "@/components/kit"
import { useGuildContext } from "@/contexts/GuildContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { resolveChannelId } from "@/lib/utils"
import { CHANNEL_TYPES } from "@/types/api"
import type { StarboardConfig } from "@/types/api"

// Format Discord des emojis custom/serveur : <:name:id> ou animé <a:name:id>.
// Le backend les refuse (422) — on bloque côté client pour éviter l'aller-retour.
const DISCORD_CUSTOM_EMOJI_RE = /<a?:\w{2,32}:\d{15,20}>/
// Un emoji Unicode standard porte la propriété Extended_Pictographic (⭐, 🔥…)
// ou Regional_Indicator (drapeaux 🇫🇷) — sert à rejeter le texte brut collé par erreur.
const UNICODE_EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u

const FIELDS = ["channel_id", "emoji", "reaction_count"] as const
type Field = (typeof FIELDS)[number]
type Errors = Partial<Record<Field, string>>

/** Erreurs du brouillon, en clés i18n. */
function validate(draft: StarboardConfig): Errors {
  const errors: Errors = {}
  if (!draft.channel_id) errors.channel_id = "modules.starboard.channelRequired"
  if (DISCORD_CUSTOM_EMOJI_RE.test(draft.emoji)) errors.emoji = "modules.starboard.emojiCustomNotAllowed"
  else if (!UNICODE_EMOJI_RE.test(draft.emoji)) errors.emoji = "modules.starboard.emojiInvalid"
  const count = draft.reaction_count
  if (!Number.isInteger(count) || count < 1 || count > 100) errors.reaction_count = "modules.starboard.countRange"
  return errors
}

/** Le formulaire n'est monté qu'une fois les salons et la config disponibles. */
export function StarboardPage() {
  const { selectedGuildId, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady) {
    return (
      <ModulePage moduleId="starboard" loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }

  return <StarboardForm key={selectedGuildId} />
}

function StarboardForm() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, modules, updateModule, disableModule } = useGuildContext()

  const textChannels = channels.filter(
    (c) => c.type === CHANNEL_TYPES.TEXT || c.type === CHANNEL_TYPES.ANNOUNCEMENT
  )
  const config = modules.starboard as StarboardConfig | undefined
  const saved: StarboardConfig = {
    channel_id: resolveChannelId(config?.channel_id, textChannels.map((c) => c.id)),
    reaction_count: config?.reaction_count ?? 5,
    emoji: config?.emoji ?? "⭐",
  }

  /** `null` tant que rien n'est modifié : la page suit alors la config enregistrée. */
  const [edited, setEdited] = useState<StarboardConfig | null>(null)
  const [saving, setSaving] = useState(false)
  /** Une fois « Enregistrer » tenté, les erreurs suivent la saisie. */
  const [attempted, setAttempted] = useState(false)
  const [serverErrors, setServerErrors] = useState<Errors>({})

  const draft = edited ?? saved
  const dirty = FIELDS.some((f) => !Object.is(draft[f], saved[f]))
  const localErrors: Errors = attempted ? validate(draft) : {}
  const errorFor = (field: Field) => {
    const key = localErrors[field]
    return key ? t(key) : serverErrors[field]
  }

  const patch = (changes: Partial<StarboardConfig>) => {
    setEdited({ ...draft, ...changes })
    setServerErrors((prev) => {
      const next = { ...prev }
      for (const key of Object.keys(changes) as Field[]) delete next[key]
      return next
    })
  }

  const discard = () => {
    logger.event("module:starboard", "Discard clicked")
    setEdited(null)
    setAttempted(false)
    setServerErrors({})
  }

  const save = async () => {
    if (!selectedGuildId) return
    setAttempted(true)
    setServerErrors({})
    if (Object.keys(validate(draft)).length > 0) return
    logger.event("module:starboard", "Submit", draft)

    setSaving(true)
    try {
      await updateModule("starboard", {
        channel_id: draft.channel_id,
        reaction_count: draft.reaction_count,
        emoji: draft.emoji,
      })
      setEdited(null)
      setAttempted(false)
      logger.success("module:starboard", "Saved")
      toast.success(t("modules.saved"))
    } catch (e) {
      logger.error("module:starboard", "Save failed", e)
      const mapped: Errors = {}
      if (e instanceof ApiError && e.status === 422) {
        for (const issue of e.validationIssues) {
          const field = issue.loc?.find((p): p is Field => FIELDS.includes(p as Field))
          if (field) mapped[field] = issue.msg
        }
      }
      // Une 422 sous forme de chaîne n'est rattachée à aucun champ : toast.
      if (Object.keys(mapped).length > 0) setServerErrors(mapped)
      else handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    logger.event("module:starboard", "Reset")
    await disableModule("starboard")
    discard()
  }

  return (
    <ModulePage moduleId="starboard" onReset={reset} form={{ dirty, saving, onSave: save, onDiscard: discard }}>
      <Section title={t("modules.starboard.sectionTitle")}>
        <ChannelRow
          label={t("modules.starboard.channel")}
          error={errorFor("channel_id")}
          value={draft.channel_id || null}
          onChange={(v) => patch({ channel_id: v ?? "" })}
          channels={textChannels}
          placeholder={t("modules.selectChannel")}
        />
        <EmojiRow
          label={t("modules.starboard.emoji")}
          error={errorFor("emoji")}
          value={draft.emoji || null}
          onChange={(v) => patch({ emoji: v ?? "" })}
          unicodeOnly
        />
        <NumberRow
          label={t("modules.starboard.reactionCount")}
          error={errorFor("reaction_count")}
          value={draft.reaction_count}
          onChange={(v) => patch({ reaction_count: v })}
          min={1}
          max={100}
        />
      </Section>
    </ModulePage>
  )
}
