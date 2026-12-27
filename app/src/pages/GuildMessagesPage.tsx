import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { Action, ConfirmDialog, EmptyState, ItemRow, ListPage, Modal, ModalFields, ModalOption, Section, SettingsPage, type KitIcon } from "@/components/kit"
import { AddIcon, AnnounceIcon, EditIcon, FileIcon, FoldIcon, HelpIcon, MessageIcon, NoteIcon, ScaleIcon, UsersIcon } from "@/components/kit/icons"
import { Composer, type Subject } from "@/components/messages/composer"
import { buildStarter, STARTERS, type Starter } from "@/components/messages/starters"
import { useMessageError } from "@/components/messages/use-message-error"
import { useGuildContext } from "@/contexts/GuildContext"
import { emptyDraft, summary, toMessage, type CustomMessage, type MessageTemplate, type SentMessage } from "@/lib/custom-messages"
import { listDrafts } from "@/lib/message-drafts"
import { logger } from "@/lib/logger"
import { deleteTemplate, listSentMessages, listTemplates } from "@/services/custom-messages"
import { resolveMembers } from "@/services/members"

const STARTER_ICONS: Record<Starter, KitIcon> = { announcement: AnnounceIcon, rules: ScaleIcon, roles: UsersIcon, faq: FoldIcon, support: HelpIcon }

/** Un message pas encore envoyé, dans l'URL. */
const DRAFT = "draft-"

/** Messages affichés sur l'accueil ; les autres derrière « Tout voir ». */
const RECENT = 5

/** Messages publiés par Moddy au nom du serveur : composer, envoyer, modifier. */
export function GuildMessagesPage() {
  const { t } = useTranslation()
  const { selectedGuildId, guildError, isGuildReady, refreshGuildData } = useGuildContext()
  if (guildError || !isGuildReady) return <SettingsPage title={t("messages.title")} error={guildError} onRetry={refreshGuildData} loading />
  return selectedGuildId ? <GuildMessages key={selectedGuildId} guildId={selectedGuildId} /> : null
}

function GuildMessages({ guildId }: { guildId: string }) {
  const { t, i18n } = useTranslation()
  const { channels } = useGuildContext()
  const showError = useMessageError()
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
  const loading = !templates || !sent

  /* ------------------------------------------------------------- composer */
  /** Contenu de départ d'un nouveau message, tant qu'il n'a pas été touché. */
  const [seed, setSeed] = useState<{ id: string; message: CustomMessage } | null>(null)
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
  const drafts = useMemo(() => listDrafts(guildId), [guildId, item])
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

  const back = { label: t("messages.title"), onClick: home }

  if (!loading && subject) {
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
        <ConfirmDialog
          open={!!deleting}
          onOpenChange={(open) => !open && setDeleting(null)}
          title={t("messages.deleteTemplate")}
          description={t("messages.deleteTemplateText", { name: deleting?.name ?? "" })}
          action={t("messages.delete")}
          onConfirm={confirmDelete}
        />
      </>
    )
  }

  /* --------------------------------------------------------------- listes */
  const channelName = (id: string) => channels.find((c) => c.id === id)?.name ?? id
  const date = (value: string) => new Date(value).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })
  const sentRow = (message: SentMessage) => (
    <ItemRow
      key={message.message_id}
      icon={MessageIcon}
      image={message.message.sender?.avatar_url}
      title={summary(message.message) || t("messages.noText")}
      description={[`#${channelName(message.channel_id)}`, date(message.created_at), names[message.author_id]].filter(Boolean).join(" · ")}
      tag={message.updated_at ? t("messages.wasEdited") : undefined}
      onOpen={() => go({ item: message.message_id })}
    />
  )

  if (params.get("view") === "sent") {
    return <SentList back={back} loading={loading} error={loadError} onRetry={() => setReloads((n) => n + 1)} sent={sent ?? []} row={sentRow} label={(m) => `${summary(m.message)} ${channelName(m.channel_id)} ${names[m.author_id] ?? ""}`} />
  }

  const empty = !loading && sent.length === 0 && templates.length === 0 && drafts.length === 0
  return (
    <SettingsPage
      title={t("messages.title")}
      description={t("messages.description")}
      loading={loading}
      error={loadError}
      onRetry={() => setReloads((n) => n + 1)}
      primary={empty ? undefined : { label: t("messages.new"), icon: AddIcon, onClick: () => setChoosing(true) }}
    >
      {empty && (
        <EmptyState
          icon={MessageIcon}
          title={t("messages.noSentTitle")}
          description={t("messages.noSentText")}
          action={<Action label={t("messages.new")} icon={AddIcon} onClick={() => setChoosing(true)} />}
        />
      )}
      {drafts.length > 0 && (
        <Section title={t("messages.draftsTitle")} description={t("messages.draftsHint")}>
          {drafts.map((draft) => (
            <ItemRow key={draft.id} icon={EditIcon} title={summary(draft.message) || t("messages.noText")} description={date(draft.saved_at)} onOpen={() => go({ item: draft.id })} />
          ))}
        </Section>
      )}
      {!!sent?.length && (
        <Section title={t("messages.sentTitle")} action={sent.length > RECENT && <Action label={t("messages.seeAll", { count: sent.length })} onClick={() => go({ view: "sent" })} />}>
          {sent.slice(0, RECENT).map(sentRow)}
        </Section>
      )}
      {!!templates?.length && (
        <Section title={t("messages.templatesTitle")}>
          {templates.map((template) => (
            <ItemRow key={template.id} icon={NoteIcon} title={template.name} description={summary(template.message) || t("messages.noText")} onOpen={() => go({ template: template.id })} />
          ))}
        </Section>
      )}

      {choosing && (
        <Modal title={t("messages.new")} onClose={() => setChoosing(false)}>
          <ModalFields>
            <ModalOption icon={FileIcon} label={t("messages.starters.empty.name")} description={t("messages.starters.empty.hint")} onClick={() => compose(toMessage(emptyDraft()))} />
            {STARTERS.map((name) => (
              <ModalOption key={name} icon={STARTER_ICONS[name]} label={t(`messages.starters.${name}.name`)} description={t(`messages.starters.${name}.hint`)} onClick={() => compose(buildStarter(name, t))} />
            ))}
          </ModalFields>
          {!!templates?.length && (
            <ModalFields title={t("messages.yourTemplates")}>
              {templates.map((template) => (
                <ModalOption key={template.id} icon={NoteIcon} label={template.name} onClick={() => compose(template.message)} />
              ))}
            </ModalFields>
          )}
        </Modal>
      )}
    </SettingsPage>
  )
}

interface SentListProps {
  back: { label: string; onClick: () => void }
  loading: boolean
  error: string | null
  onRetry: () => void
  sent: SentMessage[]
  row: (message: SentMessage) => React.ReactNode
  /** Ce que la recherche parcourt. */
  label: (message: SentMessage) => string
}

function SentList({ sent, row, label, ...page }: SentListProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("")
  const wanted = query.trim().toLowerCase()
  const found = sent.filter((m) => label(m).toLowerCase().includes(wanted))
  return (
    <ListPage title={t("messages.sentTitle")} search={{ value: query, onChange: setQuery, placeholder: t("messages.searchSent") }} {...page}>
      {found.length === 0 ? <EmptyState icon={MessageIcon} title={t("messages.noResult")} /> : <Section>{found.map(row)}</Section>}
    </ListPage>
  )
}
