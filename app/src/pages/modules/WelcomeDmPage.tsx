import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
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
  WELCOME_DM_MESSAGE_MAX,
  WELCOME_DM_PLACEHOLDERS,
  buildWelcomeDmConfig,
  canAddWelcomeDm,
  generateWelcomeDmId,
  readWelcomeDmConfig,
  welcomeDmHexToInt,
  welcomeDmIntToHex,
} from "@/lib/welcome-dm"
import { MAX_WELCOME_DMS, WELCOME_DM_DEFAULT_ACCENT } from "@/types/api"
import type { WelcomeDmConfig, WelcomeDmMessage } from "@/types/api"

// Module Welcome DM, jumeau de `welcome_channel` sans salon : la liste, et la
// page d'édition d'un message (`?message=<id>`, ou `?message=new`). Constantes
// propres au module (préfixe `wdm_`, 3 entrées max).

const MODULE_ID = "welcome_dm"
const NEW = "new"
const DEFAULT_ACCENT_HEX = welcomeDmIntToHex(WELCOME_DM_DEFAULT_ACCENT)

export function WelcomeDmPage() {
  const { t } = useTranslation()
  const { modules, isLoadingGuild, isGuildReady, guildError, refreshGuildData, updateModule, disableModule } =
    useGuildContext()
  const [searchParams, setSearchParams] = useSearchParams()

  const config = modules[MODULE_ID] as WelcomeDmConfig | undefined
  const currentState = (config as { state?: string } | undefined)?.state

  // La config vient du chargement du serveur (GET /modules), toujours en v2 :
  // les entrées v1 sont migrées à la lecture (id `wdm_00000000`, conservé).
  const stored = readWelcomeDmConfig(config)
  /** Liste affichée pendant une écriture ; abandonnée si elle échoue. */
  const [optimistic, setOptimistic] = useState<WelcomeDmMessage[] | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const messages = optimistic ?? stored

  /** Écrit la liste complète. Une liste vide désactive le module. */
  const persist = async (next: WelcomeDmMessage[]) => {
    setOptimistic(next)
    try {
      if (next.length === 0) {
        await disableModule(MODULE_ID)
      } else {
        await updateModule(MODULE_ID, {
          ...buildWelcomeDmConfig(next),
          ...(currentState ? { state: currentState } : {}),
        })
      }
      return true
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Save failed", e)
      handleSaveError(e, { title: t("modules.saveError") })
      return false
    } finally {
      // Le contexte porte la nouvelle liste en cas de succès, l'ancienne sinon.
      setOptimistic(null)
    }
  }

  const open = (id: string | null) => setSearchParams(id ? { message: id } : {})

  const handleToggle = async (m: WelcomeDmMessage, enabled: boolean) => {
    setPendingId(m.id)
    if (await persist(messages.map((x) => (x.id === m.id ? { ...x, enabled } : x)))) {
      toast.success(t(`modules.welcome_dm.${enabled ? "resumedSuccess" : "pausedSuccess"}`))
    }
    setPendingId(null)
  }

  const loading = isLoadingGuild || !isGuildReady
  const openId = searchParams.get("message")
  const source = messages.find((m) => m.id === openId) ?? null

  // `stored` et non `messages` : pendant l'ajout du dernier message, la page
  // d'édition doit rester ouverte pour garder la saisie si l'écriture échoue.
  if (!loading && !guildError && (source || (openId === NEW && canAddWelcomeDm(stored)))) {
    return (
      <MessageEditorPage key={openId} source={source} messages={messages} onPersist={persist} onClose={() => open(null)} />
    )
  }

  const canAdd = canAddWelcomeDm(messages)
  const addAction = (
    <Action label={t("modules.welcome_dm.addMessage")} icon={AddIcon} onClick={() => open(NEW)} disabled={!canAdd} />
  )

  return (
    <ModulePage moduleId={MODULE_ID} loading={loading} error={guildError} onRetry={refreshGuildData}>
      <Section
        title={t("modules.welcome_dm.messagesTitle")}
        description={t("modules.welcome_dm.messagesDescription", { used: messages.length, max: MAX_WELCOME_DMS })}
        action={messages.length > 0 && addAction}
      >
        {messages.length === 0 ? (
          <EmptyState
            icon={WelcomeIcon}
            title={t("modules.welcome_dm.empty")}
            description={t("modules.welcome_dm.emptyDescription")}
            action={addAction}
          />
        ) : (
          messages.map((m, index) => (
            <ItemRow
              key={m.id}
              accent={welcomeDmIntToHex(m.accent_color)}
              title={t("modules.welcome_dm.messageNumber", { index: index + 1 })}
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
  message: string
  /** Hex `#RRGGBB`, `null` = couleur par défaut. */
  accent_color: string | null
}

interface MessageEditorPageProps {
  /** `null` = nouveau message. */
  source: WelcomeDmMessage | null
  messages: WelcomeDmMessage[]
  onPersist: (next: WelcomeDmMessage[]) => Promise<boolean>
  onClose: () => void
}

function MessageEditorPage({ source, messages, onPersist, onClose }: MessageEditorPageProps) {
  const { t } = useTranslation()
  const { selectedGuildId } = useGuildContext()

  const saved: MessageDraft = source
    ? {
        message: source.message,
        accent_color: source.accent_color === null ? null : welcomeDmIntToHex(source.accent_color),
      }
    : { message: t("modules.welcome_dm.defaultMessage"), accent_color: null }

  const [draft, setDraft] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<{ message?: string; color?: string }>({})

  const patch = (changes: Partial<MessageDraft>) => {
    setDraft((prev) => ({ ...prev, ...changes }))
    setErrors({})
  }

  const dirty = draft.message !== saved.message || draft.accent_color !== saved.accent_color

  const handleSave = async () => {
    // Le serveur rejette la liste entière au premier manquement : on vérifie
    // donc avant d'envoyer.
    const text = draft.message.trim()
    const accent = draft.accent_color === null ? null : welcomeDmHexToInt(draft.accent_color)
    const found = {
      message: !text
        ? t("modules.welcome_dm.errorMessageRequired")
        : text.length > WELCOME_DM_MESSAGE_MAX
          ? t("modules.welcome_dm.errorMessageTooLong", { max: WELCOME_DM_MESSAGE_MAX })
          : undefined,
      color: draft.accent_color !== null && accent === null ? t("modules.welcome_dm.errorColorInvalid") : undefined,
    }
    setErrors(found)
    if (found.message || found.color) return
    if (!source && !canAddWelcomeDm(messages)) {
      toast.error(t("modules.welcome_dm.errorLimit", { max: MAX_WELCOME_DMS }))
      return
    }

    const values = { message: text, accent_color: accent }
    // `id`, `enabled`, `created_by` et `created_at` sont repris à l'identique :
    // les entrées sont reconnues par id, un id régénéré ferait un message neuf.
    const next = source
      ? messages.map((m) => (m.id === source.id ? { ...m, ...values } : m))
      : [
          ...messages,
          {
            id: generateWelcomeDmId(messages),
            ...values,
            enabled: true,
            created_by: null,
            created_at: new Date().toISOString(),
          },
        ]

    logger.event(`module:${MODULE_ID}`, source ? "Update message" : "Add message", { id: source?.id })
    setSaving(true)
    if (await onPersist(next)) {
      toast.success(t(source ? "modules.saved" : "modules.welcome_dm.addedSuccess"))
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
      toast.success(t("modules.welcome_dm.removedSuccess"))
      onClose()
    }
    setSaving(false)
  }

  const index = messages.findIndex((m) => m.id === source?.id)

  return (
    <SettingsPage
      title={source ? t("modules.welcome_dm.messageNumber", { index: index + 1 }) : t("modules.welcome_dm.addTitle")}
      back={{ label: t("modules.welcome_dm.name"), onClick: onClose }}
      primary={
        source ? undefined : { label: t("modules.welcome_dm.add"), onClick: () => void handleSave(), pending: saving }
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
      <Section title={t("modules.welcome_dm.content")}>
        <DiscordMessageRow
          label={t("modules.welcome_dm.message")}
          description={t("modules.welcome_dm.placeholdersHint")}
          error={errors.message}
          value={draft.message}
          onChange={(message) => patch({ message })}
          placeholder={t("modules.welcome_dm.messagePlaceholder")}
          maxLength={WELCOME_DM_MESSAGE_MAX}
          variables={[...WELCOME_DM_PLACEHOLDERS]}
          guildId={selectedGuildId ?? undefined}
        />
        <ColorRow
          label={t("modules.welcome_dm.accentColor")}
          error={errors.color}
          value={draft.accent_color}
          onChange={(accent_color) => patch({ accent_color })}
          defaultColor={DEFAULT_ACCENT_HEX}
        />
      </Section>
      <Section title={t("modules.welcome_dm.preview")}>
        <PreviewRow accent={draft.accent_color ?? DEFAULT_ACCENT_HEX}>
          <WelcomeMessagePreview message={draft.message} variant="full" />
        </PreviewRow>
      </Section>
      {source && (
        <Section>
          <DangerRow
            label={t("modules.welcome_dm.deleteTitle")}
            description={t("modules.welcome_dm.confirmDeleteDescription")}
            action={t("modules.welcome_dm.delete")}
            confirm={{
              title: t("modules.welcome_dm.confirmDeleteTitle"),
              description: t("modules.welcome_dm.confirmDeleteDescription"),
            }}
            onConfirm={handleDelete}
          />
        </Section>
      )}
    </SettingsPage>
  )
}
