import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { Action, EmptyState, ListPage, Modal, ModalText, MoreMenu, Notice, Section } from "@/components/kit"
import { AddIcon, DeleteIcon, EditIcon, ExternalIcon, MessageIcon, NoteIcon, SendIcon } from "@/components/kit/icons"
import { BlockEditor } from "@/components/messages/block-editor"
import { MessagePreview } from "@/components/messages/message-preview"
import { ChannelPicker } from "@/components/pickers/channel-picker"
import { ColorPicker } from "@/components/pickers/color-picker"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useGuildContext } from "@/contexts/GuildContext"
import { ApiError } from "@/lib/auth"
import {
  emptyDraft,
  LIMITS,
  newBlock,
  summary,
  toDraft,
  toMessage,
  validate,
  type BlockType,
  type Draft,
  type EditorBlock,
  type MessageTemplate,
  type SentMessage,
} from "@/lib/custom-messages"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import {
  createTemplate,
  deleteTemplate,
  editCustomMessage,
  listSentMessages,
  listTemplates,
  sendCustomMessage,
  updateTemplate,
} from "@/services/custom-messages"
import { resolveMembers } from "@/services/members"

const BLOCK_TYPES: BlockType[] = ["text", "separator", "section", "gallery", "buttons"]
const TABS = ["compose", "sent", "templates"] as const
type Tab = (typeof TABS)[number]

/** Messages publiés par Moddy au nom du serveur : composer, envoyer, modifier. */
export function GuildMessagesPage() {
  const { t } = useTranslation()
  const { selectedGuildId, guildError, refreshGuildData } = useGuildContext()
  if (guildError) return <ListPage title={t("messages.title")} error={guildError} onRetry={refreshGuildData} />
  return selectedGuildId ? <GuildMessages key={selectedGuildId} guildId={selectedGuildId} /> : null
}

/** Un refus connu se dit avec ses mots ; le reste suit la gestion commune. */
function useErrorToast() {
  const { t, i18n } = useTranslation()
  return useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && typeof error.detail === "string") {
        const key = `messages.errors.${error.detail}`
        if (i18n.exists(key)) {
          const problem = error.body?.problem
          toast.error(t(key), {
            description: typeof problem === "string" ? t(`messages.invalid.${problem}`) : undefined,
          })
          return
        }
      }
      handleSaveError(error, { title: t("messages.errors.generic") })
    },
    [t, i18n]
  )
}

function GuildMessages({ guildId }: { guildId: string }) {
  const { t, i18n } = useTranslation()
  const { channels } = useGuildContext()
  const showError = useErrorToast()
  const [params, setParams] = useSearchParams()
  const requested = params.get("tab") as Tab | null
  const tab: Tab = requested && TABS.includes(requested) ? requested : "compose"
  const setTab = useCallback(
    (next: string) =>
      setParams((prev) => {
        const p = new URLSearchParams(prev)
        if (next === "compose") p.delete("tab")
        else p.set("tab", next)
        return p
      }),
    [setParams]
  )

  // ── Ce qui est en cours d'écriture ─────────────────────────────────────────
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [channelId, setChannelId] = useState<string | null>(null)
  /** Message déjà publié qu'on réécrit ; son salon ne change pas. */
  const [editing, setEditing] = useState<{ messageId: string; url: string } | null>(null)
  const [template, setTemplate] = useState<MessageTemplate | null>(null)
  const [sending, setSending] = useState(false)
  const [showIssues, setShowIssues] = useState(false)
  const issues = useMemo(() => validate(draft), [draft])

  // ── Modèles et historique ──────────────────────────────────────────────────
  const [templates, setTemplates] = useState<MessageTemplate[] | null>(null)
  const [sent, setSent] = useState<SentMessage[] | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    let alive = true
    Promise.all([listTemplates(guildId), listSentMessages(guildId)])
      .then(([nextTemplates, nextSent]) => {
        if (!alive) return
        setTemplates(nextTemplates)
        setSent(nextSent)
        setLoadError(null)
        if (nextSent.length === 0) return
        // Les noms des auteurs sont un confort : leur absence ne bloque rien.
        resolveMembers(guildId, nextSent.map((m) => m.author_id))
          .then((res) => alive && setNames(Object.fromEntries(res.members.map((m) => [m.id, m.display_name]))))
          .catch((e) => logger.warn("messages", "Authors not resolved", e))
      })
      .catch((e) => {
        logger.error("messages", "Messages not loaded", e)
        if (alive) setLoadError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      alive = false
    }
  }, [guildId, reloads])

  const reload = () => setReloads((n) => n + 1)

  // ── Actions ────────────────────────────────────────────────────────────────
  const reset = () => {
    setDraft(emptyDraft())
    setChannelId(null)
    setEditing(null)
    setTemplate(null)
    setShowIssues(false)
  }

  const submit = async () => {
    setShowIssues(true)
    if (issues.length > 0) {
      toast.error(t("messages.fixFirst"))
      return
    }
    if (!editing && !channelId) {
      toast.error(t("messages.pickChannel"))
      return
    }
    setSending(true)
    try {
      const result = editing
        ? await editCustomMessage(guildId, editing.messageId, toMessage(draft), i18n.language)
        : await sendCustomMessage(guildId, channelId as string, toMessage(draft), i18n.language)
      const url = result.url ?? editing?.url ?? ""
      toast.success(t(editing ? "messages.edited" : "messages.sent"), {
        action: url ? { label: t("messages.open"), onClick: () => window.open(url, "_blank", "noopener,noreferrer") } : undefined,
      })
      // On reste sur le message publié : un second clic le modifie au lieu de le doubler.
      setEditing({ messageId: result.message_id ?? editing?.messageId, url })
      reload()
    } catch (error) {
      showError(error)
    } finally {
      setSending(false)
    }
  }

  const openSent = (message: SentMessage) => {
    setDraft(toDraft(message.message))
    setChannelId(message.channel_id)
    setEditing({ messageId: message.message_id, url: message.url })
    setTemplate(null)
    setShowIssues(false)
    setTab("compose")
  }

  const applyTemplate = (next: MessageTemplate) => {
    setDraft(toDraft(next.message))
    setTemplate(next)
    // Un modèle part comme un nouveau message : il n'écrase pas celui qu'on modifiait.
    if (editing) {
      setEditing(null)
      setChannelId(null)
    }
    setShowIssues(false)
    setTab("compose")
  }

  // ── Enregistrer / supprimer un modèle ──────────────────────────────────────
  const [naming, setNaming] = useState<string | null>(null)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [deleting, setDeleting] = useState<MessageTemplate | null>(null)

  const askName = () => {
    setShowIssues(true)
    if (issues.length > 0) {
      toast.error(t("messages.fixFirst"))
      return
    }
    setNaming(template?.name ?? "")
  }

  const saveTemplate = async () => {
    const name = (naming ?? "").trim()
    if (!name) return
    // Le même nom met à jour le modèle ouvert ; un autre en crée un.
    const existing = templates?.find((x) => x.name === name && x.id === template?.id)
    setSavingTemplate(true)
    try {
      const saved = existing
        ? await updateTemplate(guildId, existing.id, name, toMessage(draft))
        : await createTemplate(guildId, name, toMessage(draft))
      setTemplate(saved)
      setNaming(null)
      toast.success(t("messages.templateSaved"))
      reload()
    } catch (error) {
      showError(error)
    } finally {
      setSavingTemplate(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    try {
      await deleteTemplate(guildId, deleting.id)
      if (template?.id === deleting.id) setTemplate(null)
      setDeleting(null)
      reload()
    } catch (error) {
      showError(error)
    }
  }

  const changeBlock = (next: EditorBlock) =>
    setDraft((d) => ({ ...d, blocks: d.blocks.map((b) => (b.key === next.key ? next : b)) }))
  const moveBlock = (index: number, offset: -1 | 1) =>
    setDraft((d) => {
      const blocks = [...d.blocks]
      const [moved] = blocks.splice(index, 1)
      blocks.splice(index + offset, 0, moved)
      return { ...d, blocks }
    })

  const channelName = (id: string) => channels.find((c) => c.id === id)?.name ?? id
  const date = (value: string) =>
    new Date(value).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })
  const general = issues.filter((i) => i.block === undefined)

  return (
    <ListPage
      title={t("messages.title")}
      description={t("messages.description")}
      error={loadError}
      onRetry={reload}
      actions={
        // Dans « … » : le titre garde la place du seul bouton d'envoi, même sur mobile.
        tab === "compose" && (
          <MoreMenu
            items={[
              { label: t("messages.saveTemplate"), icon: NoteIcon, onSelect: askName },
              { label: t("messages.new"), icon: AddIcon, onSelect: reset },
            ]}
          />
        )
      }
      primary={
        tab === "compose"
          ? {
              label: t(editing ? "messages.saveChanges" : "messages.send"),
              icon: SendIcon,
              onClick: submit,
              pending: sending,
            }
          : undefined
      }
    >
      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList>
          {TABS.map((name) => (
            <TabsTrigger key={name} value={name}>
              {t(`messages.tabs.${name}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="compose">
          <div className="grid gap-6 @[900px]/kit:grid-cols-2 @[900px]/kit:items-start">
            <div className="flex min-w-0 flex-col gap-4">
              {editing && (
                <Notice tone="info" title={t("messages.editingTitle", { channel: `#${channelName(channelId ?? "")}` })}>
                  {t("messages.editingText")}
                </Notice>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-56 flex-1">
                  <ChannelPicker
                    value={channelId}
                    onChange={setChannelId}
                    types={["text", "announcement", "voice", "stage", "thread"]}
                    placeholder={t("messages.channel")}
                    disabled={!!editing}
                  />
                </div>
                <ColorPicker
                  value={draft.accent_color === null ? null : `#${draft.accent_color.toString(16).padStart(6, "0").toUpperCase()}`}
                  onChange={(hex) => setDraft((d) => ({ ...d, accent_color: hex ? parseInt(hex.slice(1), 16) : null }))}
                  defaultColor="#2B2D31"
                  allowReset
                  resetLabel={t("messages.noColor")}
                />
              </div>

              {draft.blocks.map((block, index) => (
                <BlockEditor
                  key={block.key}
                  block={block}
                  index={index}
                  count={draft.blocks.length}
                  guildId={guildId}
                  issues={showIssues ? issues.filter((i) => i.block === index) : []}
                  onChange={changeBlock}
                  onMove={(offset) => moveBlock(index, offset)}
                  onRemove={() => setDraft((d) => ({ ...d, blocks: d.blocks.filter((b) => b.key !== block.key) }))}
                />
              ))}

              {showIssues && general.length > 0 && (
                <p role="alert" className="text-sm text-destructive">
                  {general.map((i) => t(`messages.invalid.${i.code}`)).join(" ")}
                </p>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" className="self-start" disabled={draft.blocks.length >= LIMITS.blocks}>
                    <AddIcon data-icon="inline-start" />
                    {t("messages.addBlock")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-max">
                  {BLOCK_TYPES.map((type) => (
                    <DropdownMenuItem key={type} onSelect={() => setDraft((d) => ({ ...d, blocks: [...d.blocks, newBlock(type)] }))}>
                      {t(`messages.blocks.${type}`)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="min-w-0 @[900px]/kit:sticky @[900px]/kit:top-6">
              <MessagePreview draft={draft} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="sent">
          {sent && sent.length === 0 ? (
            <EmptyState icon={MessageIcon} title={t("messages.noSentTitle")} description={t("messages.noSentText")} />
          ) : (
            <Section>
              {(sent ?? []).map((message) => (
                <Item key={message.message_id} className="rounded-none px-4">
                  <ItemContent className="min-w-0">
                    <ItemTitle>{summary(message.message) || t("messages.noText")}</ItemTitle>
                    <ItemDescription>
                      {`#${channelName(message.channel_id)} · ${date(message.created_at)}`}
                      {names[message.author_id] && ` · ${names[message.author_id]}`}
                      {message.updated_at && ` · ${t("messages.editedOn", { date: date(message.updated_at) })}`}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Action label={t("messages.edit")} icon={EditIcon} onClick={() => openSent(message)} />
                    <Button variant="ghost" size="icon" asChild>
                      <a href={message.url} target="_blank" rel="noopener noreferrer" aria-label={t("messages.open")}>
                        <ExternalIcon />
                      </a>
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </Section>
          )}
        </TabsContent>

        <TabsContent value="templates">
          {templates && templates.length === 0 ? (
            <EmptyState icon={NoteIcon} title={t("messages.noTemplateTitle")} description={t("messages.noTemplateText")} />
          ) : (
            <Section>
              {(templates ?? []).map((item) => (
                <Item key={item.id} className="rounded-none px-4">
                  <ItemContent className="min-w-0">
                    <ItemTitle>{item.name}</ItemTitle>
                    <ItemDescription>{summary(item.message) || t("messages.noText")}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Action label={t("messages.useTemplate")} icon={EditIcon} onClick={() => applyTemplate(item)} />
                    <MoreMenu
                      items={[{ label: t("messages.deleteTemplate"), icon: DeleteIcon, destructive: true, onSelect: () => setDeleting(item) }]}
                    />
                  </ItemActions>
                </Item>
              ))}
            </Section>
          )}
        </TabsContent>
      </Tabs>

      {naming !== null && (
        <Modal
          title={t("messages.saveTemplate")}
          description={template ? t("messages.templateSameName") : undefined}
          onClose={() => setNaming(null)}
          submit={{ label: t("messages.save"), onClick: saveTemplate, pending: savingTemplate, disabled: !naming.trim() }}
        >
          <ModalText
            label={t("messages.templateName")}
            value={naming}
            onChange={setNaming}
            placeholder={t("messages.templateNamePlaceholder")}
            maxLength={LIMITS.templateName}
          />
        </Modal>
      )}

      {deleting && (
        <Modal
          title={t("messages.deleteTemplate")}
          description={t("messages.deleteTemplateText", { name: deleting.name })}
          onClose={() => setDeleting(null)}
          submit={{ label: t("messages.delete"), onClick: confirmDelete }}
        >
          {null}
        </Modal>
      )}
    </ListPage>
  )
}
