import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { Action, CatalogPage, ConfirmDialog, EditorPage, EmptyState, ListPage, Modal, Tile, Tiles } from "@/components/kit"
import { AddIcon, CopyIcon, DeleteIcon, EditIcon, ExternalIcon, MessageIcon } from "@/components/kit/icons"
import { DiscordContext } from "@/components/discord-message"
import { Composer, type Subject } from "@/components/messages/composer"
import { MessageThumb } from "@/components/messages/message-thumb"
import { buildStarter, STARTERS } from "@/components/messages/starters"
import { useMessageError } from "@/components/messages/use-message-error"
import { useGuildContext } from "@/contexts/GuildContext"
import { emptyDraft, summary, toMessage, type CustomMessage, type MessageTemplate, type SentMessage } from "@/lib/custom-messages"
import { useDark } from "@/hooks/use-dark"
import { getDisplayName } from "@/lib/auth"
import { dropDraft, listDrafts } from "@/lib/message-drafts"
import { logger } from "@/lib/logger"
import { deleteTemplate, listSentMessages, listTemplates } from "@/services/custom-messages"
import { resolveMembers } from "@/services/members"

/** Un message pas encore envoyé, dans l'URL. */
const DRAFT = "draft-"

/** Messages affichés sur l'accueil ; les autres derrière « Tout voir ». */
const RECENT = 6

/** La page demandée, vide : l'accueil, la liste ou l'éditeur, selon l'adresse. */
function MessagesLoading({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const state = { loading: true, error, onRetry }
  const back = { label: t("messages.title"), onClick: () => setParams({}) }
  if (params.get("item") || params.get("template")) return <EditorPage title={t("messages.panel.message")} back={back} {...state} />
  if (params.get("view") === "sent") return <SentList back={back} sent={[]} tile={() => null} label={() => ""} {...state} />
  return (
    <CatalogPage
      title={t("messages.title")}
      description={t("messages.description")}
      primary={{ label: t("messages.new"), icon: AddIcon, onClick: () => {}, disabled: true }}
      shape="tiles"
      {...state}
    />
  )
}

/** Messages publiés par Moddy au nom du serveur : composer, envoyer, modifier. */
export function GuildMessagesPage() {
  const { selectedGuildId, guildError, isGuildReady, refreshGuildData } = useGuildContext()
  if (guildError || !isGuildReady) return <MessagesLoading error={guildError} onRetry={refreshGuildData} />
  return selectedGuildId ? <GuildMessages key={selectedGuildId} guildId={selectedGuildId} /> : null
}

function GuildMessages({ guildId }: { guildId: string }) {
  const { t, i18n } = useTranslation()
  const { channels, roles, user } = useGuildContext()
  const showError = useMessageError()
  const dark = useDark()
  const [params, setParams] = useSearchParams()
  const item = params.get("item")
  const templateId = params.get("template")
  const go = useCallback((next: Record<string, string>, replace = false) => setParams(next, { replace }), [setParams])
  const home = useCallback(() => go({}), [go])

  /* -------------------------------------------------------------- données */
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
        resolveMembers(guildId, [...new Set(nextSent.map((m) => m.author_id))])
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

  /* ------------------------------------------------------------- composer */
  /** Contenu de départ d'un nouveau message, tant qu'il n'a pas été touché. */
  const [seed, setSeed] = useState<{ id: string; message: CustomMessage } | null>(null)
  const [dropped, setDropped] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const [deleting, setDeleting] = useState<MessageTemplate | null>(null)
  const compose = (message: CustomMessage) => {
    setChoosing(false)
    const id = `${DRAFT}${crypto.randomUUID().slice(0, 8)}`
    setSeed({ id, message })
    go({ item: id })
  }

  // Relus à chaque retour sur l'accueil : l'éditeur les écrit de son côté.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `item` change quand on quitte l'éditeur
  const drafts = useMemo(() => listDrafts(guildId), [guildId, item, dropped])
  const isDraft = item?.startsWith(DRAFT)
  const started = isDraft ? (seed?.id === item ? seed.message : drafts.find((d) => d.id === item)?.message) : undefined

  const subject = useMemo<Subject | null>(() => {
    if (item && started) return { type: "new", id: item }
    const message = item && sent?.find((m) => m.message_id === item)
    if (message) return { type: "sent", message }
    const template = templateId && templates?.find((x) => x.id === templateId)
    return template ? { type: "template", template } : null
  }, [item, started, templateId, sent, templates])

  const confirmDelete = async () => {
    if (!deleting) return
    try {
      await deleteTemplate(guildId, deleting.id)
    } catch (error) {
      showError(error)
      throw error
    }
    setTemplates((all) => all?.filter((x) => x.id !== deleting.id) ?? null)
    home()
  }

  /** Les vignettes suivent le thème du dashboard. */
  const discord = useMemo(
    () => ({
      roles,
      channels,
      user: { id: user.user_id, name: getDisplayName(user) },
      theme: dark ? ("dark" as const) : ("light" as const),
      interactive: false,
    }),
    [roles, channels, user, dark]
  )

  const deleteDialog = (
    <ConfirmDialog
      open={!!deleting}
      onOpenChange={(open) => !open && setDeleting(null)}
      title={t("messages.deleteTemplate")}
      description={t("messages.deleteTemplateText", { name: deleting?.name ?? "" })}
      action={t("messages.delete")}
      onConfirm={confirmDelete}
    />
  )

  const back = { label: t("messages.title"), onClick: home }

  if (!templates || !sent) return <MessagesLoading error={loadError} onRetry={() => setReloads((n) => n + 1)} />

  if (subject) {
    const key = subject.type === "new" ? subject.id : subject.type === "sent" ? subject.message.message_id : subject.template.id
    const initial = subject.type === "new" ? (started as CustomMessage) : subject.type === "sent" ? subject.message.message : subject.template.message
    return (
      <>
        <Composer
          key={key}
          guildId={guildId}
          subject={subject}
          initial={initial}
          back={back}
          onSent={(message) => {
            setSent((all) => [message, ...(all ?? [])])
            // On reste sur le message publié : la suite le modifie au lieu de le doubler.
            go({ item: message.message_id }, true)
          }}
          onEdited={(message) => setSent((all) => all?.map((m) => (m.message_id === message.message_id ? message : m)) ?? null)}
          onTemplate={(template) => setTemplates((all) => [template, ...(all ?? []).filter((x) => x.id !== template.id)])}
          onCopy={compose}
          onDeleteTemplate={setDeleting}
          onDropDraft={home}
        />
        {deleteDialog}
      </>
    )
  }

  /* --------------------------------------------------------------- listes */
  const channelName = (id: string) => channels.find((c) => c.id === id)?.name ?? id
  const date = (value: string) => new Date(value).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })
  const sentTile = (message: SentMessage) => (
    <Tile
      key={message.message_id}
      title={summary(message.message) || t("messages.noText")}
      description={[`#${channelName(message.channel_id)}`, date(message.created_at), names[message.author_id]].filter(Boolean).join(" · ")}
      tag={message.updated_at ? t("messages.wasEdited") : undefined}
      preview={<MessageThumb message={message.message} />}
      onOpen={() => go({ item: message.message_id })}
      menu={[
        { label: t("messages.edit"), icon: EditIcon, onSelect: () => go({ item: message.message_id }) },
        { label: t("messages.duplicate"), icon: CopyIcon, onSelect: () => compose(message.message) },
        {
          label: t("messages.open"),
          icon: ExternalIcon,
          onSelect: () => window.open(`https://discord.com/channels/${guildId}/${message.channel_id}/${message.message_id}`, "_blank", "noopener"),
        },
      ]}
    />
  )
  const starters = (
    <>
      <Tile icon={AddIcon} title={t("messages.starters.empty.name")} description={t("messages.starters.empty.hint")} onOpen={() => compose(toMessage(emptyDraft()))} />
      {STARTERS.map((name) => {
        const message = buildStarter(name, t)
        return <Tile key={name} title={t(`messages.starters.${name}.name`)} description={t(`messages.starters.${name}.hint`)} preview={<MessageThumb message={message} />} onOpen={() => compose(message)} />
      })}
    </>
  )

  if (params.get("view") === "sent") {
    return (
      <DiscordContext.Provider value={discord}>
        <SentList back={back} sent={sent} tile={sentTile} label={(m) => `${summary(m.message)} ${channelName(m.channel_id)} ${names[m.author_id] ?? ""}`} />
      </DiscordContext.Provider>
    )
  }

  const empty = sent.length === 0 && templates.length === 0 && drafts.length === 0
  return (
    <DiscordContext.Provider value={discord}>
      <CatalogPage
        title={t("messages.title")}
        description={t("messages.description")}
        primary={empty ? undefined : { label: t("messages.new"), icon: AddIcon, onClick: () => setChoosing(true) }}
      >
        {empty && <Tiles title={t("messages.startTitle")}>{starters}</Tiles>}
        {drafts.length > 0 && (
          <Tiles title={t("messages.draftsTitle")} description={t("messages.draftsHint")}>
            {drafts.map((draft) => (
              <Tile
                key={draft.id}
                title={summary(draft.message) || t("messages.noText")}
                description={date(draft.saved_at)}
                preview={<MessageThumb message={draft.message} />}
                onOpen={() => go({ item: draft.id })}
                menu={[
                  { label: t("messages.edit"), icon: EditIcon, onSelect: () => go({ item: draft.id }) },
                  { label: t("messages.duplicate"), icon: CopyIcon, onSelect: () => compose(draft.message) },
                  {
                    label: t("messages.deleteDraft"),
                    icon: DeleteIcon,
                    destructive: true,
                    onSelect: () => {
                      dropDraft(guildId, draft.id)
                      setDropped((n) => n + 1)
                    },
                  },
                ]}
              />
            ))}
          </Tiles>
        )}
        {sent.length > 0 && (
          <Tiles title={t("messages.sentTitle")} action={sent.length > RECENT && <Action label={t("messages.seeAll", { count: sent.length })} onClick={() => go({ view: "sent" })} />}>
            {sent.slice(0, RECENT).map(sentTile)}
          </Tiles>
        )}
        {templates.length > 0 && (
          <Tiles title={t("messages.templatesTitle")}>
            {templates.map((template) => (
              <Tile key={template.id} title={template.name} preview={<MessageThumb message={template.message} />} onOpen={() => go({ template: template.id })}
                menu={[
                  { label: t("messages.edit"), icon: EditIcon, onSelect: () => go({ template: template.id }) },
                  { label: t("messages.duplicate"), icon: CopyIcon, onSelect: () => compose(template.message) },
                  { label: t("messages.deleteTemplate"), icon: DeleteIcon, destructive: true, onSelect: () => setDeleting(template) },
                ]}
              />
            ))}
          </Tiles>
        )}

        {deleteDialog}
        {choosing && (
          <Modal wide title={t("messages.new")} onClose={() => setChoosing(false)}>
            <Tiles>{starters}</Tiles>
            {templates.length > 0 && (
              <Tiles title={t("messages.yourTemplates")}>
                {templates.map((template) => (
                  <Tile key={template.id} title={template.name} preview={<MessageThumb message={template.message} />} onOpen={() => compose(template.message)} />
                ))}
              </Tiles>
            )}
          </Modal>
        )}
      </CatalogPage>
    </DiscordContext.Provider>
  )
}

interface SentListProps {
  back: { label: string; onClick: () => void }
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  sent: SentMessage[]
  tile: (message: SentMessage) => React.ReactNode
  /** Ce que la recherche parcourt. */
  label: (message: SentMessage) => string
}

function SentList({ sent, tile, label, ...page }: SentListProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("")
  const wanted = query.trim().toLowerCase()
  const found = sent.filter((m) => label(m).toLowerCase().includes(wanted))
  return (
    <ListPage title={t("messages.sentTitle")} search={{ value: query, onChange: setQuery, placeholder: t("messages.searchSent") }} shape="tiles" {...page}>
      {found.length === 0 ? <EmptyState icon={MessageIcon} title={t("messages.noResult")} /> : <Tiles>{found.map(tile)}</Tiles>}
    </ListPage>
  )
}
