import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { Action, ChannelRow, DockItem, EditorDock, EditorPage, EditorStage, EditorTools, Modal, ModalFields, ModalPreview, ModalText, MoreMenu, Segmented, type KitBack } from "@/components/kit"
import {
  BracesIcon,
  ComputerIcon,
  CopyIcon,
  DeleteIcon,
  EditIcon,
  ErrorIcon,
  ExternalIcon,
  MoonIcon,
  NoteIcon,
  PhoneIcon,
  RedoIcon,
  ResetIcon,
  SendIcon,
  SunIcon,
  UndoIcon,
} from "@/components/kit/icons"
import { DiscordContext } from "@/components/discord-message"
import { Canvas, type Identity } from "@/components/messages/canvas"
import { ReplyHeader } from "@/components/messages/discord-window"
import { Inspector } from "@/components/messages/inspector-views"
import { BLOCK_ICONS } from "@/components/messages/labels"
import { MessageThumb } from "@/components/messages/message-thumb"
import { JsonModal } from "@/components/messages/json-modal"
import { TryView } from "@/components/messages/try-view"
import { EditorContext, newKey, useEditor } from "@/components/messages/use-editor"
import { useMessageError } from "@/components/messages/use-message-error"
import { useGuildContext } from "@/contexts/GuildContext"
import { useDraftGuard } from "@/contexts/WorkspaceContext"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useBotProfile } from "@/hooks/useBotProfile"
import { getDisplayName, getGuildIconUrl } from "@/lib/auth"
import { allowedBlocks, keyAtField, LIMITS, ROOT, SENDER, summary, toDraft, toMessage, validate, type CustomMessage, type MessageTemplate, type SentMessage } from "@/lib/custom-messages"
import { dropDraft, keepDraft } from "@/lib/message-drafts"
import { logger } from "@/lib/logger"
import { createTemplate, editCustomMessage, sendCustomMessage, updateTemplate } from "@/services/custom-messages"
import { getTicketsConfig } from "@/services/tickets"

/** Ce qu'on modifie : un message à envoyer, un message publié, ou un modèle. */
export type Subject = { type: "new"; id: string } | { type: "sent"; message: SentMessage } | { type: "template"; template: MessageTemplate }

interface ComposerProps {
  guildId: string
  subject: Subject
  initial: CustomMessage
  back: KitBack
  onSent: (message: SentMessage) => void
  onEdited: (message: SentMessage) => void
  onTemplate: (template: MessageTemplate) => void
  /** Repart de ce contenu pour un nouveau message. */
  onCopy: (message: CustomMessage) => void
  onDeleteTemplate: (template: MessageTemplate) => void
  onDropDraft: () => void
}

export function Composer({ guildId, subject, initial, back, onSent, onEdited, onTemplate, onCopy, onDeleteTemplate, onDropDraft }: ComposerProps) {
  const { t, i18n } = useTranslation()
  const { channels, roles, user, guildDetail, guilds } = useGuildContext()
  const { profile } = useBotProfile()
  const showError = useMessageError()

  /* ------------------------------------------------------------ brouillon */
  const [start] = useState(() => toDraft(initial))
  const editor = useEditor(start)
  const { draft } = editor
  const current = useMemo(() => JSON.stringify(toMessage(draft)), [draft])
  const [baseline, setBaseline] = useState(() => JSON.stringify(toMessage(start)))
  const dirty = current !== baseline

  const [checking, setChecking] = useState(false)
  const allIssues = useMemo(() => validate(draft), [draft])
  const issues = useMemo(() => (checking ? allIssues : []), [checking, allIssues])

  const [saving, setSaving] = useState(false)
  const isNew = subject.type === "new"
  // Un message pas encore envoyé se garde tout seul dans le navigateur : rien à retenir.
  const { visible } = useDraftGuard(false)
  const draftId = subject.type === "new" ? subject.id : null
  useEffect(() => {
    if (!draftId || !dirty) return
    const timer = setTimeout(() => keepDraft(guildId, draftId, JSON.parse(current) as CustomMessage), 400)
    return () => clearTimeout(timer)
  }, [draftId, dirty, current, guildId])
  // Quitter juste après une frappe ne doit pas la perdre.
  const latest = useRef<string | null>(null)
  useEffect(() => {
    latest.current = draftId && dirty ? current : null
  })
  useEffect(
    () => () => {
      if (draftId && latest.current) keepDraft(guildId, draftId, JSON.parse(latest.current) as CustomMessage)
    },
    [draftId, guildId]
  )

  /* ------------------------------------------------------------- affichage */
  const [mode, setMode] = useState<"edit" | "try">("edit")
  const [theme, setTheme] = useState<"dark" | "light">(() => (document.documentElement.classList.contains("dark") ? "dark" : "light"))
  const [screen, setScreen] = useState<"computer" | "phone">("computer")
  // Sur un téléphone, le message a déjà la bonne largeur.
  const wide = useMediaQuery("(min-width: 640px)")
  const [time] = useState(() => new Intl.DateTimeFormat(i18n.language, { timeStyle: "short" }).format(new Date()))

  const guild = guilds.find((g) => String(g.id) === guildId)
  const guildName = guildDetail?.name ?? guild?.name ?? t("messages.discord.server")
  const guildIcon = guild ? getGuildIconUrl(guildId, guild.icon) : null
  const moddy: Identity = useMemo(() => ({ name: profile?.username ?? "Moddy", avatar: profile?.avatar_url ?? null, verified: true }), [profile])
  const { name, avatar_url } = draft.sender
  const identity: Identity =
    name.trim() || avatar_url.trim() ? { name: name.trim() || moddy.name, avatar: avatar_url.trim() || moddy.avatar, verified: false } : moddy

  const discord = useMemo(
    () => ({ roles, channels, user: { id: user.user_id, name: getDisplayName(user) }, theme, interactive: mode === "try" }),
    [roles, channels, user, theme, mode]
  )

  const [tickets, setTickets] = useState<{ value: string; label: string }[] | null>(null)
  useEffect(() => {
    let alive = true
    getTicketsConfig(guildId)
      .then((config) => {
        const all = (config?.panels ?? []).flatMap((panel) => panel.categories.map((c) => ({ value: `${panel.id}:${c.id}`, label: c.name })))
        if (alive) setTickets(all.length ? all : null)
      })
      .catch((e) => logger.warn("messages", "Tickets not loaded", e))
    return () => {
      alive = false
    }
  }, [guildId])

  /* ------------------------------------------------------------- à corriger */
  const nextIssue = useRef(0)
  const { select, openDoc, index } = editor
  const goTo = useCallback(
    (key: string) => {
      setMode("edit")
      if (key === SENDER) {
        openDoc(ROOT)
        select(SENDER)
      } else if (index.docs.has(key)) openDoc(key)
      else select(key)
    },
    [index, openDoc, select]
  )
  const showNext = () => {
    const issue = allIssues[nextIssue.current % allIssues.length]
    nextIssue.current += 1
    if (issue) goTo(issue.key)
  }
  /** `true` : rien à corriger. */
  const check = () => {
    setChecking(true)
    if (allIssues.length === 0) return true
    nextIssue.current = 1
    goTo(allIssues[0].key)
    toast.error(t("messages.fixFirst", { count: allIssues.length }))
    return false
  }
  const failed = (error: unknown) => {
    const field = showError(error)
    const key = field && keyAtField(draft, field)
    if (key) goTo(key)
  }

  /* ----------------------------------------------------------------- actions */
  const field = useRef<HTMLTextAreaElement>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  /** Change pour recommencer l'essai depuis le début. */
  const [tries, setTries] = useState(0)
  const [asking, setAsking] = useState<"send" | "template" | "json" | null>(null)
  const [channelId, setChannelId] = useState<string | null>(null)
  const [templateName, setTemplateName] = useState("")

  const send = async () => {
    if (!channelId) return
    setSaving(true)
    const message = toMessage(draft)
    try {
      const result = await sendCustomMessage(guildId, channelId, message, i18n.language)
      setAsking(null)
      toast.success(t("messages.sent"), { action: { label: t("messages.open"), onClick: () => window.open(result.url, "_blank", "noopener,noreferrer") } })
      latest.current = null
      if (draftId) dropDraft(guildId, draftId)
      setBaseline(current)
      onSent({
        message_id: result.message_id,
        channel_id: result.channel_id ?? channelId,
        author_id: user.user_id,
        source: "dashboard",
        message,
        created_at: new Date().toISOString(),
        updated_by: null,
        updated_at: null,
        url: result.url,
      })
    } catch (error) {
      setAsking(null)
      failed(error)
    } finally {
      setSaving(false)
    }
  }

  const save = async () => {
    if (!check()) return
    setSaving(true)
    const message = toMessage(draft)
    try {
      if (subject.type === "sent") {
        await editCustomMessage(guildId, subject.message.message_id, message, i18n.language)
        onEdited({ ...subject.message, message, updated_by: user.user_id, updated_at: new Date().toISOString() })
        toast.success(t("messages.edited"))
      } else if (subject.type === "template") {
        onTemplate(await updateTemplate(guildId, subject.template.id, subject.template.name, message))
        toast.success(t("messages.templateSaved"))
      }
      setBaseline(current)
    } catch (error) {
      failed(error)
    } finally {
      setSaving(false)
    }
  }

  const saveTemplate = async () => {
    setSaving(true)
    try {
      const wanted = templateName.trim()
      if (subject.type === "template") {
        const saved = await updateTemplate(guildId, subject.template.id, wanted, toMessage(draft))
        onTemplate(saved)
        setBaseline(current)
      } else {
        onTemplate(await createTemplate(guildId, wanted, toMessage(draft)))
      }
      setAsking(null)
      toast.success(t("messages.templateSaved"))
    } catch (error) {
      failed(error)
    } finally {
      setSaving(false)
    }
  }

  /* ---------------------------------------------------------------- clavier */
  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined)
  useEffect(() => {
    keys.current = (event) => {
      const target = event.target as HTMLElement | null
      // Une fenêtre ouverte par-dessus garde ses raccourcis.
      if (!visible || mode !== "edit" || target?.closest("[role=dialog],[role=menu],[data-radix-popper-content-wrapper]")) return
      const typing = !!target?.closest("input,textarea,[contenteditable=true]")
      if ((event.ctrlKey || event.metaKey) && !event.altKey && ["z", "y"].includes(event.key.toLowerCase())) {
        event.preventDefault()
        const redo = event.shiftKey || event.key.toLowerCase() === "y"
        ;(redo ? editor.redo : editor.undo)?.()
      } else if (event.key === "Escape" && editor.selected) {
        editor.select(null)
      } else if (!typing && (event.key === "Delete" || event.key === "Backspace") && editor.place?.list) {
        event.preventDefault()
        editor.remove(editor.place.node.key)
      }
    }
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => keys.current(event)
    window.addEventListener("keydown", listen)
    return () => window.removeEventListener("keydown", listen)
  }, [])

  /* ------------------------------------------------------------------- page */
  const channelName = (id: string) => channels.find((c) => c.id === id)?.name ?? id
  const title =
    subject.type === "new"
      ? t("messages.new")
      : subject.type === "template"
        ? subject.template.name
        : t("messages.messageIn", { channel: `#${channelName(subject.message.channel_id)}` })
  const inReply = editor.doc.key !== ROOT
  const owner = index.docs.get(editor.doc.key)?.owner
  const ownerNode = owner ? index.places.get(owner)?.node : null
  const ownerLabel = ownerNode && "label" in ownerNode && ownerNode.label ? ownerNode.label : t("messages.button.title")
  const channel = channels.find((c) => c.id === (subject.type === "sent" ? subject.message.channel_id : channelId))
  // La profondeur dit au panneau de quel côté glisser.
  const depth = useMemo(() => {
    if (editor.selected === SENDER) return 1
    let n = 0
    for (let at = editor.place; at; at = index.places.get(at.parent) ?? null) n += 1
    return n + (inReply ? 5 : 0)
  }, [editor.selected, editor.place, index, inReply])
  const inline = editor.place?.kind === "text" || (editor.place?.kind === "block" && "content" in editor.place.node)

  const askSend = () => check() && setAsking("send")

  return (
    <DiscordContext.Provider value={discord}>
      <EditorContext.Provider value={{ editor, issues, field }}>
        <EditorPage
          title={title}
          back={back}
          form={isNew ? undefined : { dirty, saving, onSave: save, onDiscard: () => onDiscardTo(initial) }}
          primary={
            isNew
              ? { label: t("messages.send"), icon: SendIcon, onClick: askSend, pending: saving }
              : subject.type === "template"
                ? { label: t("messages.useTemplate"), icon: SendIcon, onClick: () => onCopy(toMessage(draft)) }
                : undefined
          }
          actions={
            <>
              {subject.type === "sent" && (
                <Action label={t("messages.open")} icon={ExternalIcon} onClick={() => window.open(subject.message.url, "_blank", "noopener,noreferrer")} />
              )}
              <MoreMenu
                items={[
                  subject.type === "template"
                    ? {
                        label: t("messages.renameTemplate"),
                        icon: EditIcon,
                        onSelect: () => {
                          setTemplateName(subject.template.name)
                          if (check()) setAsking("template")
                        },
                      }
                    : {
                        label: t("messages.saveTemplate"),
                        icon: NoteIcon,
                        onSelect: () => {
                          setTemplateName(summary(toMessage(draft)).slice(0, LIMITS.templateName))
                          if (check()) setAsking("template")
                        },
                      },
                  ...(subject.type === "sent" ? [{ label: t("messages.sendCopy"), icon: CopyIcon, onSelect: () => onCopy(toMessage(draft)) }] : []),
                  { label: t("messages.json.menu"), icon: BracesIcon, onSelect: () => setAsking("json") },
                  ...(subject.type === "template"
                    ? [{ label: t("messages.deleteTemplate"), icon: DeleteIcon, destructive: true, onSelect: () => onDeleteTemplate(subject.template) }]
                    : []),
                  ...(draftId && dirty
                    ? [
                        {
                          label: t("messages.deleteDraft"),
                          icon: DeleteIcon,
                          destructive: true,
                          onSelect: () => {
                            latest.current = null
                            dropDraft(guildId, draftId)
                            // Le minuteur de sauvegarde ne doit pas le faire revenir.
                            setBaseline(current)
                            onDropDraft()
                          },
                        },
                      ]
                    : []),
                ]}
              />
            </>
          }
          mode={
            <>
              <Segmented
                label={t("messages.view.label")}
                value={mode}
                onChange={(next) => {
                  setMode(next)
                  if (next === "try") openDoc(ROOT)
                }}
                options={[
                  { value: "edit", label: t("messages.view.edit") },
                  { value: "try", label: t("messages.view.try") },
                ]}
              />
              {issues.length > 0 && <Action label={t("messages.issues", { count: issues.length })} icon={ErrorIcon} onClick={showNext} />}
            </>
          }
          tools={
            <EditorTools>
              {mode === "edit" ? (
                <>
                  <Action iconOnly icon={UndoIcon} label={t("messages.undo")} onClick={() => editor.undo?.()} disabled={!editor.undo} />
                  <Action iconOnly icon={RedoIcon} label={t("messages.redo")} onClick={() => editor.redo?.()} disabled={!editor.redo} />
                </>
              ) : (
                <Action iconOnly icon={ResetIcon} label={t("messages.try.restart")} onClick={() => setTries((n) => n + 1)} />
              )}
              <Action
                iconOnly
                icon={theme === "dark" ? SunIcon : MoonIcon}
                label={t(theme === "dark" ? "messages.view.light" : "messages.view.dark")}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              />
              {wide && (
                <Segmented
                  label={t("messages.view.screen")}
                  value={screen}
                  onChange={setScreen}
                  options={[
                    { value: "computer", label: t("messages.view.computer"), icon: ComputerIcon },
                    { value: "phone", label: t("messages.view.phone"), icon: PhoneIcon },
                  ]}
                />
              )}
            </EditorTools>
          }
          panel={
            mode === "edit" ? (
              <Inspector
                senderLocked={subject.type === "sent"}
                guild={{ name: guildName, icon: guildIcon }}
                tickets={tickets}
                destination={isNew ? { value: channelId, onChange: setChannelId } : undefined}
              />
            ) : undefined
          }
          panelAt={{ id: `${editor.doc.key}:${editor.selected ?? ""}`, depth }}
          panelOpen={editor.selected !== null && !inline}
          onPanelClose={() => editor.select(null)}
        >
          <EditorStage
            narrow={screen === "phone"}
            raised={!isNew && dirty}
            dock={
              mode === "edit" && (
                <EditorDock label={t("messages.dock.label")}>
                  {allowedBlocks(index, editor.doc.key).map((type) => {
                    const target = editor.target(type)
                    return (
                      <DockItem
                        key={type}
                        icon={BLOCK_ICONS[type]}
                        label={t(`messages.dock.${type}`)}
                        title={t(`messages.blocks.${type}`)}
                        hint={t(`messages.blockHints.${type}`)}
                        disabled={!target}
                        onClick={() => target && editor.insert(target.list, target.at, type)}
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = "copyMove"
                          e.dataTransfer.setData("text/plain", t(`messages.blocks.${type}`))
                          setTimeout(() => setDragging(newKey(type)))
                        }}
                        onDragEnd={() => setDragging(null)}
                      />
                    )
                  })}
                </EditorDock>
              )
            }
          >
            {mode === "edit" ? (
              <Canvas
                key={editor.doc.key}
                identity={inReply ? moddy : identity}
                time={time}
                theme={theme}
                channel={channel}
                dragging={dragging}
                setDragging={setDragging}
                header={
                  inReply ? (
                    <ReplyHeader name={ownerLabel} onBack={() => (owner ? select(owner) : openDoc(ROOT))} />
                  ) : undefined
                }
              />
            ) : (
              <TryView key={tries} draft={draft} identity={identity} moddy={moddy} time={time} guildName={guildName} channel={channel} />
            )}
          </EditorStage>
        </EditorPage>

        {asking === "send" && (
          <Modal
            title={t("messages.sendTitle")}
            description={identity.verified ? undefined : t("messages.sender.webhook")}
            onClose={() => setAsking(null)}
            submit={{ label: t("messages.send"), onClick: send, pending: saving, disabled: !channelId }}
          >
            <ModalPreview>
              <MessageThumb message={toMessage(draft)} />
            </ModalPreview>
            <ModalFields>
              <ChannelRow label={t("messages.channel")} value={channelId} onChange={setChannelId} types={["text", "announcement", "voice", "stage", "thread"]} placeholder={t("messages.pickChannel")} />
            </ModalFields>
          </Modal>
        )}
        {asking === "template" && (
          <Modal
            title={t(subject.type === "template" ? "messages.renameTemplate" : "messages.saveTemplate")}
            onClose={() => setAsking(null)}
            submit={{ label: t("messages.save"), onClick: saveTemplate, pending: saving, disabled: !templateName.trim() }}
          >
            <ModalText label={t("messages.templateName")} value={templateName} onChange={setTemplateName} placeholder={t("messages.templateNamePlaceholder")} maxLength={LIMITS.templateName} secondary />
          </Modal>
        )}
        {asking === "json" && (
          <JsonModal
            message={toMessage(draft)}
            onClose={() => setAsking(null)}
            onLoad={(message) => {
              onDiscardTo(subject.type === "sent" ? { ...message, sender: initial.sender } : message)
              setChecking(true)
              setAsking(null)
              toast.success(t("messages.json.loaded"))
            }}
          />
        )}
      </EditorContext.Provider>
    </DiscordContext.Provider>
  )

  /** Remplace tout le contenu ; « Annuler » de l'éditeur le ramène. */
  function onDiscardTo(message: CustomMessage) {
    const next = toDraft(message)
    editor.openDoc(ROOT)
    editor.change((d) => {
      Object.assign(d, next)
      return null
    })
    setChecking(false)
  }
}
