import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ColorRow,
  DangerRow,
  DiscordMessageRow,
  EmptyState,
  ItemRow,
  ModulePage,
  PreviewRow,
  Section,
  SettingsPage,
} from "@/components/kit"
import { AddIcon, WelcomeIcon } from "@/components/kit/icons"
import { WelcomeMessagePreview } from "@/components/welcome/welcome-preview"
import { useGuildContext } from "@/contexts/GuildContext"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import {
  WELCOME_PLACEHOLDERS,
  accentHexToInt,
  accentIntToHex,
  buildWelcomeConfig,
  canAddWelcomeMessage,
  generateWelcomeId,
  readWelcomeConfig,
} from "@/lib/welcome"
import { MAX_WELCOME_MESSAGES, WELCOME_DEFAULT_ACCENT } from "@/types/api"
import type { WelcomeChannelConfig, WelcomeMessage } from "@/types/api"

// Module Welcome Messages : la liste, et la page d'édition d'un message
// (`?message=<id>`, ou `?message=new`). Constantes propres au module (préfixe
// `wm_`, 5 entrées max).

const MODULE_ID = "welcome_channel"
const MESSAGE_MAX = 1500
const NEW = "new"
const DEFAULT_ACCENT_HEX = accentIntToHex(WELCOME_DEFAULT_ACCENT)

export function WelcomeChannelPage() {
  const { t } = useTranslation()
  const { modules, channels, isLoadingGuild, isGuildReady, guildError, refreshGuildData, updateModule, disableModule } =
    useGuildContext()
  const [searchParams, setSearchParams] = useSearchParams()

  const config = modules[MODULE_ID] as WelcomeChannelConfig | undefined
  const currentState = (config as { state?: string } | undefined)?.state

  const [messages, setMessages] = useState<WelcomeMessage[]>(() => readWelcomeConfig(config))
  const [pendingId, setPendingId] = useState<string | null>(null)

  // La config vient du chargement du serveur (GET /modules), toujours en v2 :
  // les entrées v1 sont migrées côté backend à la lecture.
  useEffect(() => {
    setMessages(readWelcomeConfig(config))
  }, [config])

  /** Écrit la liste complète. Une liste vide désactive le module. */
  const persist = useCallback(
    async (next: WelcomeMessage[]) => {
      const previous = messages
      setMessages(next)
      try {
        if (next.length === 0) {
          await disableModule(MODULE_ID)
        } else {
          await updateModule(MODULE_ID, {
            ...buildWelcomeConfig(next),
            ...(currentState ? { state: currentState } : {}),
          })
        }
        return true
      } catch (e) {
        // Rollback : l'état local ne doit jamais diverger du backend.
        setMessages(previous)
        logger.error(`module:${MODULE_ID}`, "Save failed", e)
        handleSaveError(e, { title: t("modules.saveError") })
        return false
      }
    },
    [messages, updateModule, disableModule, currentState, t]
  )

  const open = (id: string | null) => setSearchParams(id ? { message: id } : {})

  const handleToggle = async (m: WelcomeMessage, enabled: boolean) => {
    setPendingId(m.id)
    if (await persist(messages.map((x) => (x.id === m.id ? { ...x, enabled } : x)))) {
      toast.success(t(`modules.welcome_channel.${enabled ? "resumedSuccess" : "pausedSuccess"}`))
    }
    setPendingId(null)
  }

  const loading = isLoadingGuild || !isGuildReady
  const canAdd = canAddWelcomeMessage(messages)
  // La limite se juge sur la liste enregistrée : pendant l'ajout du dernier
  // message, la page doit rester ouverte pour garder la saisie si l'écriture échoue.
  const stored = readWelcomeConfig(config)
  const openId = searchParams.get("message")
  const source = messages.find((m) => m.id === openId) ?? null

  if (!loading && !guildError && (source || (openId === NEW && canAddWelcomeMessage(stored)))) {
    return (
      <MessageEditorPage key={openId} source={source} messages={messages} onPersist={persist} onClose={() => open(null)} />
    )
  }

  const channelLabel = (id: string) => `# ${channels.find((c) => String(c.id) === String(id))?.name ?? id}`

  return (
    <ModulePage moduleId={MODULE_ID} loading={loading} error={guildError} onRetry={refreshGuildData}>
      <Section
        title={t("modules.welcome_channel.messagesTitle")}
        description={t("modules.welcome_channel.messagesDescription", {
          used: messages.length,
          max: MAX_WELCOME_MESSAGES,
        })}
        action={
          messages.length > 0 && (
            <Action
              label={t("modules.welcome_channel.addMessage")}
              icon={AddIcon}
              onClick={() => open(NEW)}
              disabled={!canAdd}
            />
          )
        }
      >
        {messages.length === 0 ? (
          <EmptyState
            icon={WelcomeIcon}
            title={t("modules.welcome_channel.empty")}
            description={t("modules.welcome_channel.emptyDescription")}
            action={
              <Action label={t("modules.welcome_channel.addMessage")} icon={AddIcon} onClick={() => open(NEW)} />
            }
          />
        ) : (
          messages.map((m) => (
            <ItemRow
              key={m.id}
              accent={accentIntToHex(m.accent_color)}
              title={channelLabel(m.channel_id)}
              description={<WelcomeMessagePreview message={m.message} variant="row" />}
              enabled={m.enabled}
              onEnabledChange={(enabled) => void handleToggle(m, enabled)}
              pending={pendingId === m.id}
              onOpen={() => open(m.id)}
            />
          ))
        )}
      </Section>
    </ModulePage>
  )
}

// ─── Édition d'un message ─────────────────────────────────────────────────────

interface MessageDraft {
  channel_id: string | null
  message: string
  /** Hex `#RRGGBB`, `null` = couleur par défaut. */
  accent_color: string | null
}

interface MessageEditorPageProps {
  /** `null` = nouveau message. */
  source: WelcomeMessage | null
  messages: WelcomeMessage[]
  onPersist: (next: WelcomeMessage[]) => Promise<boolean>
  onClose: () => void
}

function MessageEditorPage({ source, messages, onPersist, onClose }: MessageEditorPageProps) {
  const { t } = useTranslation()
  const { selectedGuildId, channels } = useGuildContext()

  const saved: MessageDraft = source
    ? {
        channel_id: String(source.channel_id),
        message: source.message,
        accent_color: source.accent_color === null ? null : accentIntToHex(source.accent_color),
      }
    : { channel_id: null, message: t("modules.welcome_channel.defaultMessage"), accent_color: null }

  const [draft, setDraft] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<{ channel?: string; message?: string }>({})

  const patch = (changes: Partial<MessageDraft>) => {
    setDraft((prev) => ({ ...prev, ...changes }))
    setErrors({})
  }

  const dirty =
    draft.channel_id !== saved.channel_id ||
    draft.message !== saved.message ||
    draft.accent_color !== saved.accent_color

  const handleSave = async () => {
    const text = draft.message.trim()
    // Le backend rejette la config entière au premier manquement, pas
    // seulement l'entrée fautive : on vérifie donc avant d'envoyer.
    const found = {
      channel: draft.channel_id ? undefined : t("modules.welcome_channel.errorChannelRequired"),
      message: !text
        ? t("modules.welcome_channel.errorMessageRequired")
        : text.length > MESSAGE_MAX
          ? t("modules.welcome_channel.errorMessageTooLong", { max: MESSAGE_MAX })
          : undefined,
    }
    setErrors(found)
    if (!draft.channel_id || found.message) return

    const values = {
      channel_id: draft.channel_id,
      message: text,
      accent_color: draft.accent_color === null ? null : accentHexToInt(draft.accent_color),
    }
    // `id`, `created_by` et `created_at` sont repris à l'identique : le bot
    // reconnaît les entrées par id, un id régénéré ferait un message neuf.
    const next = source
      ? messages.map((m) => (m.id === source.id ? { ...m, ...values } : m))
      : [
          ...messages,
          {
            id: generateWelcomeId(messages),
            ...values,
            enabled: true,
            created_by: null,
            created_at: new Date().toISOString(),
          },
        ]

    logger.event(`module:${MODULE_ID}`, source ? "Update message" : "Add message", { id: source?.id })
    setSaving(true)
    const ok = await onPersist(next)
    if (ok) {
      toast.success(t(source ? "modules.saved" : "modules.welcome_channel.addedSuccess"))
      setDraft((prev) => ({ ...prev, message: text }))
      if (!source) onClose()
    }
    setSaving(false)
  }

  const handleDelete = async () => {
    if (!source) return
    logger.event(`module:${MODULE_ID}`, "Delete message", { id: source.id })
    setSaving(true)
    if (await onPersist(messages.filter((m) => m.id !== source.id))) {
      toast.success(t("modules.welcome_channel.removedSuccess"))
      onClose()
    }
    setSaving(false)
  }

  const channelName = channels.find((c) => String(c.id) === saved.channel_id)?.name ?? saved.channel_id
  const duplicate = messages.some((m) => m.id !== source?.id && String(m.channel_id) === draft.channel_id)

  return (
    <SettingsPage
      title={source ? `# ${channelName}` : t("modules.welcome_channel.addTitle")}
      back={{ label: t("modules.welcome_channel.name"), onClick: onClose }}
      primary={
        source
          ? undefined
          : { label: t("modules.welcome_channel.add"), onClick: () => void handleSave(), pending: saving }
      }
      form={
        source
          ? {
              dirty,
              saving,
              onSave: handleSave,
              onDiscard: () => {
                setDraft(saved)
                setErrors({})
              },
            }
          : undefined
      }
    >
      <Section>
        <ChannelRow
          label={t("modules.welcome_channel.channel")}
          description={duplicate ? t("modules.welcome_channel.duplicateChannelHint") : undefined}
          error={errors.channel}
          value={draft.channel_id}
          onChange={(channel_id) => patch({ channel_id })}
          placeholder={t("modules.selectChannel")}
        />
      </Section>
      <Section title={t("modules.welcome_channel.content")}>
        <DiscordMessageRow
          label={t("modules.welcome_channel.message")}
          description={t("modules.welcome_channel.placeholdersHint")}
          error={errors.message}
          value={draft.message}
          onChange={(message) => patch({ message })}
          placeholder={t("modules.welcome_channel.messagePlaceholder")}
          maxLength={MESSAGE_MAX}
          variables={[...WELCOME_PLACEHOLDERS]}
          guildId={selectedGuildId ?? undefined}
        />
        <ColorRow
          label={t("modules.welcome_channel.accentColor")}
          value={draft.accent_color}
          onChange={(accent_color) => patch({ accent_color })}
          defaultColor={DEFAULT_ACCENT_HEX}
        />
      </Section>
      <Section title={t("modules.welcome_channel.preview")}>
        <PreviewRow accent={draft.accent_color ?? DEFAULT_ACCENT_HEX}>
          <WelcomeMessagePreview message={draft.message} variant="full" />
        </PreviewRow>
      </Section>
      {source && (
        <Section>
          <DangerRow
            label={t("modules.welcome_channel.deleteTitle")}
            description={t("modules.welcome_channel.confirmDeleteDescription")}
            action={t("modules.welcome_channel.delete")}
            confirm={{
              title: t("modules.welcome_channel.confirmDeleteTitle"),
              description: t("modules.welcome_channel.confirmDeleteDescription"),
            }}
            onConfirm={handleDelete}
          />
        </Section>
      )}
    </SettingsPage>
  )
}
