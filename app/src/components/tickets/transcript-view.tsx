import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react"
import { useTranslation } from "react-i18next"
import { useLocation, useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { HashIcon, PencilIcon, PinIcon } from "@/components/icons"
import { Action, EmptyState, Notice, Person, Property, ReaderPage, Status } from "@/components/kit"
import { DownloadIcon, LinkIcon, LockIcon, MessageIcon, NoteIcon } from "@/components/kit/icons"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent, BubbleReactions } from "@/components/ui/bubble"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerVisibility,
} from "@/components/ui/message-scroller"
import { Spinner } from "@/components/ui/spinner"
import { DiscordMessageBody, EmojiText } from "@/components/tickets/discord-message"
import { DiscordMentionProvider } from "@/components/discord-mention"
import { MessageContextMenu, UserContextMenu } from "@/components/tickets/message-context-menu"
import { useUserProfile } from "@/hooks/useProfile"
import { cn } from "@/lib/utils"
import { formatDuration } from "@/lib/tickets"
import {
  authorInitials,
  authorName,
  groupTranscriptMessages,
  transcriptDurationSeconds,
  transcriptSearchMatches,
  transcriptUrl,
} from "@/lib/transcripts"
import type {
  TranscriptAuthor,
  TranscriptDetail,
  TranscriptMessage,
} from "@/types/transcripts"

// Lecteur d'archive.
//
// Quatre décisions portent l'écran :
//
// 1. **Le thread privé de l'équipe n'est jamais fusionné dans la conversation.**
//    Il n'arrive que si `viewer.is_staff`, et il a sa propre page (`?thread=staff`).
//    Même règle pour ce que le membre n'a pas reçu d'un ticket par MP
//    (`?thread=internal`).
//    Pour l'auteur du ticket, une propriété dit qu'il a existé.
// 2. **`authors` est un instantané** pris à la fermeture — on rend ce qui est
//    stocké, jamais un profil Discord relu en direct. C'est à ça que la
//    conversation ressemblait.
// 3. **Une archive peut être énorme** (jusqu'à 20 000 messages) : on n'en monte
//    qu'une fenêtre, agrandie à la demande. `MessageScroller` conserve la
//    position quand on déplie vers le haut, et `content-visibility` fait le
//    reste sur ce qui est monté mais hors écran.
// 4. **Les liens de pièces jointes expirent.** Le nom et la taille survivent,
//    pas l'URL : le rendu le dit au lieu d'afficher une image cassée.

/** Blocs montés d'emblée ; le reste se déplie vers le haut, à la demande. */
const INITIAL_WINDOW = 120
const WINDOW_STEP = 200

export function TranscriptView({
  transcript,
  selfId,
  onBack,
}: {
  transcript: TranscriptDetail
  /**
   * Identifiant Discord du lecteur connecté. **Seuls ses propres messages**
   * passent à droite : un fil de support n'a pas deux camps, il a une personne
   * qui lit et tous les autres.
   */
  selfId?: string | null
  onBack: () => void
}) {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [search, setSearch] = useState({ query: "", index: 0 })
  const viewportRef = useRef<HTMLDivElement>(null)

  const authors = useMemo(
    () => new Map(transcript.authors.map((author) => [author.author_id, author])),
    [transcript.authors]
  )
  const label = useCallback((id: string) => authorName(authors.get(id), id), [authors])

  /** Un id absent de l'archive reste à résoudre par la pastille : jamais de nom inventé. */
  const resolveUser = useCallback(
    (id: string) => {
      const author = authors.get(id)
      return author ? authorName(author, id) : null
    },
    [authors]
  )

  // Ce qui est réservé à l'équipe n'arrive que pour elle, et a sa propre page :
  // jamais mêlé à la conversation avec le membre.
  const sides = [
    { id: "staff", name: "staffThread", icon: LockIcon, messages: transcript.staff_thread },
    { id: "internal", name: "internal", icon: NoteIcon, messages: transcript.internal },
  ].filter((s) => s.messages && (s.id === "staff" || s.messages.length > 0))
  const side = sides.find((s) => s.id === params.get("thread"))
  const messages = side?.messages ?? transcript.messages

  const { query, index } = search
  const matches = useMemo(
    () =>
      query.trim()
        ? messages.filter((m) => transcriptSearchMatches(m, label(m.author_id), query)).map((m) => m.id)
        : [],
    [messages, query, label]
  )

  const jumpTo = useCallback((messageId: string) => {
    const node = viewportRef.current?.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`)
    node?.scrollIntoView({ block: "center", behavior: "smooth" })
    node?.animate?.([{ opacity: 0.4 }, { opacity: 1 }], { duration: 600 })
  }, [])

  // Le résultat courant vient sous les yeux, à la frappe comme aux flèches.
  const current = matches[index]
  useEffect(() => {
    if (current) jumpTo(current)
  }, [current, jumpTo])

  const openSide = (id: string) => {
    setSearch({ query: "", index: 0 })
    setParams({ thread: id }, { state: { fromTicket: true } })
  }
  const closeSide = () => {
    setSearch({ query: "", index: 0 })
    // Revenir en arrière plutôt qu'empiler le ticket une seconde fois dans l'historique.
    if (location.state?.fromTicket) navigate(-1)
    else setParams({}, { replace: true })
  }

  const copyLink = async () => {
    const url = transcriptUrl(transcript.key)
    try {
      await navigator.clipboard.writeText(url)
      toast.success(t("modules.tickets.transcript.linkCopied"), {
        description: t("modules.tickets.transcript.copyLinkHint"),
      })
    } catch {
      // Presse-papiers refusé : le lien reste utile s'il est affiché.
      toast.info(url)
    }
  }

  const download = () => {
    const blob = new Blob([plainTextExport(transcript, label, i18n.language)], {
      type: "text/plain;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `ticket-${transcript.ticket_number}-${transcript.key.slice(0, 8)}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  const ticket = t("modules.tickets.transcript.title", { number: transcript.ticket_number })

  return (
    <DiscordMentionProvider resolveUser={resolveUser} selfId={selfId}>
      <ReaderPage
        title={side ? t(`modules.tickets.transcript.${side.name}`) : ticket}
        description={
          side
            ? t(`modules.tickets.transcript.${side.name}Hint`, { ticket })
            : [
                transcript.category_name,
                t("modules.tickets.list.messages", { count: transcript.message_count }),
              ]
                .filter(Boolean)
                .join(" · ")
        }
        back={
          side
            ? { label: ticket, onClick: closeSide }
            : { label: t("modules.tickets.transcript.back"), onClick: onBack }
        }
        search={{
          value: query,
          onChange: (value) => setSearch({ query: value, index: 0 }),
          placeholder: t("modules.tickets.transcript.searchPlaceholder"),
          result: !query.trim()
            ? undefined
            : matches.length === 0
              ? t("modules.tickets.transcript.noMatch")
              : t("modules.tickets.transcript.matchCount", { index: index + 1, count: matches.length }),
          onStep:
            matches.length > 1
              ? (delta) => setSearch({ query, index: (index + delta + matches.length) % matches.length })
              : undefined,
        }}
        related={
          side
            ? undefined
            : sides.map(({ id, name, icon }) => ({
                label: t(`modules.tickets.transcript.${name}`),
                icon,
                onClick: () => openSide(id),
              }))
        }
        actions={
          <>
            <Action icon={LinkIcon} iconOnly label={t("modules.tickets.transcript.copyLink")} onClick={copyLink} />
            <Action icon={DownloadIcon} iconOnly label={t("modules.tickets.transcript.download")} onClick={download} />
          </>
        }
        // Le début est réellement perdu : le taire ferait lire une conversation
        // amputée comme une conversation complète.
        notice={
          transcript.truncated &&
          !side && (
            <Notice tone="warning" title={t("modules.tickets.transcript.truncatedTitle")}>
              {t("modules.tickets.transcript.truncatedDescription")}
            </Notice>
          )
        }
        properties={{
          title: t("modules.tickets.transcript.details"),
          content: <TranscriptProperties transcript={transcript} authors={authors} />,
        }}
      >
        <Thread
          // Une fenêtre de messages par fil : elle repart de la fin.
          key={side?.id ?? "ticket"}
          messages={messages}
          transcript={transcript}
          selfId={selfId}
          authors={authors}
          label={label}
          matches={matches}
          expanded={Boolean(query.trim())}
          viewportRef={viewportRef}
          onJump={jumpTo}
        />
      </ReaderPage>
    </DiscordMentionProvider>
  )
}

// ─── Fil de conversation ──────────────────────────────────────────────────────

function Thread({
  messages,
  transcript,
  selfId,
  authors,
  label,
  matches,
  expanded,
  viewportRef,
  onJump,
}: {
  messages: TranscriptMessage[]
  transcript: TranscriptDetail
  selfId?: string | null
  authors: Map<string, TranscriptAuthor>
  label: (authorId: string) => string
  matches: string[]
  /** Une recherche porte sur **toute** la conversation : tout est monté. */
  expanded: boolean
  viewportRef: RefObject<HTMLDivElement | null>
  onJump: (messageId: string) => void
}) {
  const { t, i18n } = useTranslation()
  const [window_, setWindow] = useState(INITIAL_WINDOW)

  const blocks = useMemo(() => groupTranscriptMessages(messages), [messages])

  const matchSet = useMemo(() => new Set(matches), [matches])

  const hidden = Math.max(blocks.length - window_, 0)
  const visible = expanded ? blocks : blocks.slice(hidden)

  // Référence stable : l'effet de `LoadEarlier` ne doit se réarmer que sur un
  // changement réel, jamais à cause d'une fonction recréée à chaque rendu — ce
  // serait une boucle de chargement.
  //
  // `preserveScrollOnPrepend` du scroller ne suffit pas ici : sa restauration
  // ne se déclenche que si le premier enfant précédent se retrouve à un index
  // > 0 après coup. Or notre sentinelle (`LOAD_MORE_ID`) reste **toujours** le
  // tout premier enfant tant que `hidden > 0` — les blocs nouvellement révélés
  // s'insèrent *après* elle, jamais avant. Son index reste donc 0 à chaque
  // rechargement, la restauration automatique ne se déclenche jamais, la
  // sentinelle ne bouge jamais à l'écran, reste visible, et `onReach` se
  // redéclenche en boucle — c'est le chargement infini. On ancre donc
  // manuellement sur le premier bloc **réel** actuellement affiché : une fois
  // la fenêtre agrandie, on ramène ce bloc en haut du viewport, ce qui pousse
  // la sentinelle hors champ et arrête la boucle. `scrollToMessage` vient de
  // `useMessageScroller()`, qui n'est lisible que par un **descendant** du
  // `MessageScrollerProvider` rendu plus bas — jamais par `Thread` lui-même,
  // qui le crée : d'où `pendingAnchor` en state, consommé par `ScrollAnchor`,
  // rendu à l'intérieur du provider.
  const visibleRef = useRef(visible)
  useLayoutEffect(() => {
    visibleRef.current = visible
  })
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null)
  const loadMore = useCallback(() => {
    setPendingAnchor(visibleRef.current[0]?.id ?? null)
    setWindow((w) => w + WINDOW_STEP)
  }, [])

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <EmptyState icon={MessageIcon} title={t("modules.tickets.transcript.noMessage")} />
      </div>
    )
  }

  return (
        <MessageScrollerProvider defaultScrollPosition="end">
          <ScrollAnchor pendingId={pendingAnchor} onSettled={() => setPendingAnchor(null)} />
          <MessageScroller>
            <MessageScrollerViewport
              ref={viewportRef}
              preserveScrollOnPrepend
              className="px-3 py-5 sm:px-6 sm:py-8"
            >
              <MessageScrollerContent className="mx-auto w-full max-w-3xl gap-5">
                {/* Fenêtre : le début d'une très longue conversation n'est monté
                    qu'à la demande. Le scroller garde la position au dépliage. */}
                {hidden > 0 && !expanded && (
                  <MessageScrollerItem messageId={LOAD_MORE_ID}>
                    <LoadEarlier remaining={hidden} onReach={loadMore} />
                  </MessageScrollerItem>
                )}

                {visible.map((block) => {
                  if (block.kind === "day") {
                    return (
                      <MessageScrollerItem key={block.id} messageId={block.id}>
                        <Marker variant="separator">
                          <MarkerContent className="text-[11px] font-medium">
                            {formatDay(block.date, i18n.language)}
                          </MarkerContent>
                        </Marker>
                      </MessageScrollerItem>
                    )
                  }

                  if (block.kind === "system") {
                    return (
                      <MessageScrollerItem key={block.id} messageId={block.id}>
                        <SystemRow message={block.message} label={label} />
                      </MessageScrollerItem>
                    )
                  }

                  return (
                    <MessageScrollerItem key={block.id} messageId={block.id}>
                      <MessageBlock
                        authorId={block.authorId}
                        messages={block.messages}
                        transcript={transcript}
                        selfId={selfId}
                        author={authors.get(block.authorId)}
                        label={label}
                        matches={matchSet}
                        onJump={onJump}
                        allMessages={messages}
                      />
                    </MessageScrollerItem>
                  )
                })}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>
  )
}

/**
 * Exécute le rattrapage de scroll décrit plus haut. `useMessageScroller()` ne
 * peut être lu que par un **descendant** de `MessageScrollerProvider` — jamais
 * par le composant qui le crée — d'où ce composant séparé, rendu à l'intérieur.
 */
function ScrollAnchor({ pendingId, onSettled }: { pendingId: string | null; onSettled: () => void }) {
  const { scrollToMessage } = useMessageScroller()

  useLayoutEffect(() => {
    if (!pendingId) return
    scrollToMessage(pendingId, { align: "start" })
    onSettled()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingId])

  return null
}

/** Identifiant de la sentinelle de chargement, connu du scroller. */
const LOAD_MORE_ID = "load-more"

/**
 * Chargement du début de la conversation **en remontant**, sans bouton.
 *
 * La visibilité est lue sur `useMessageScrollerVisibility` — l'échappatoire
 * prévue par le scroller — plutôt que sur un `IntersectionObserver` maison : le
 * scroller sait déjà quels éléments sont à l'écran, et c'est lui qui conserve la
 * position quand des blocs s'insèrent au-dessus.
 *
 * ⚠️ **Une tranche par passage à l'écran, jamais plus.** `visibleMessageIds` est
 * alimenté par un `IntersectionObserver`, donc **de façon asynchrone** : il ne
 * reflète pas le DOM du rendu en cours mais celui du dernier tir de l'observer.
 * Or charger une tranche fait changer `remaining`, ce qui rejoue cet effet dans
 * la foulée — et `visible` y vaut encore `true`, puisque l'observer n'a pas eu
 * la main. Enchaîner sur cette valeur périmée rechargeait aussitôt la tranche
 * suivante, et ainsi de suite : toute la conversation était montée d'un bloc,
 * en une rafale qui fige l'onglet sur une grosse archive.
 *
 * Le verrou ne se réarme donc que lorsque la sentinelle est **réellement**
 * ressortie de l'écran (`visible === false`, constaté par l'observer). C'est
 * l'ancrage du scroll côté `Thread` qui l'y pousse à chaque tranche : le
 * premier bloc réel est ramené en haut du viewport, et la sentinelle, qui vit
 * au-dessus de lui, passe hors champ.
 */
function LoadEarlier({ remaining, onReach }: { remaining: number; onReach: () => void }) {
  const { t } = useTranslation()
  const { visibleMessageIds } = useMessageScrollerVisibility()
  const visible = visibleMessageIds.includes(LOAD_MORE_ID)
  const armedRef = useRef(true)

  useEffect(() => {
    if (!visible) {
      armedRef.current = true
      return
    }
    if (!armedRef.current) return
    armedRef.current = false
    onReach()
  }, [visible, onReach])

  return (
    // La hauteur n'est pas décorative : le scroller observe ses éléments avec un
    // `rootMargin` négatif en haut (son `scrollPreviousItemPeek`, 64 px). Une
    // sentinelle plus courte que ce seuil n'intersecte **jamais** la zone de
    // détection quand on est tout en haut du fil — elle est entièrement
    // au-dessus — et le chargement ne repartait plus.
    <div className="flex min-h-24 items-center justify-center gap-2 py-2 text-xs text-muted-foreground">
      <Spinner />
      {t("modules.tickets.transcript.loadingEarlier", { count: remaining })}
    </div>
  )
}

/** Un groupe de messages consécutifs d'un même auteur — l'unité visuelle. */
function MessageBlock({
  authorId,
  messages,
  transcript,
  selfId,
  author,
  label,
  matches,
  onJump,
  allMessages,
}: {
  authorId: string
  messages: TranscriptMessage[]
  transcript: TranscriptDetail
  selfId?: string | null
  author: TranscriptAuthor | undefined
  label: (authorId: string) => string
  matches: Set<string>
  onJump: (messageId: string) => void
  allMessages: TranscriptMessage[]
}) {
  const { t, i18n } = useTranslation()

  // **Seuls les messages du lecteur connecté** passent à droite. Une archive de
  // support n'oppose pas deux camps : il y a celui qui lit, et tous les autres.
  const mine = Boolean(selfId) && authorId === selfId
  const align = mine ? "end" : "start"
  const name = label(authorId)
  const isOwner = authorId === transcript.owner_id

  // Le rôle ne se dit que lorsqu'il apprend quelque chose : un bot, ou l'auteur
  // du ticket. Étiqueter chaque groupe transformerait le fil en mur de badges.
  const role = author?.is_bot
    ? t("modules.tickets.transcript.roles.bot")
    : isOwner
      ? t("modules.tickets.transcript.roles.author")
      : null

  return (
    <Message align={align}>
      {/* L'avatar se pose en haut du groupe, en face du nom — collé en bas, il
          flottait loin de la personne à qui il appartient. */}
      <MessageAvatar className="translate-y-0! self-start">
        <Avatar className="size-7">
          {author?.avatar_url && <AvatarImage src={author.avatar_url} alt="" />}
          <AvatarFallback className="text-[11px]">{authorInitials(name)}</AvatarFallback>
        </Avatar>
      </MessageAvatar>

      <MessageContent className="gap-1.5">
        <MessageHeader className="gap-2 px-1">
          <span className="truncate font-medium text-foreground">{name}</span>
          {role && (
            <span className="shrink-0 text-muted-foreground/80">{role}</span>
          )}
          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground/70">
            {formatTime(messages[0].created_at, i18n.language)}
          </span>
        </MessageHeader>

        {messages.map((message) => (
          // Clic droit : copier l'identifiant du message, de son auteur, du
          // salon ou du serveur. Une archive s'ouvre pour enquêter, et tout y
          // est rendu sous forme lisible — l'identifiant n'apparaît nulle part
          // ailleurs.
          <MessageContextMenu
            key={message.id}
            message={message}
            transcript={transcript}
            authorLabel={name}
          >
          <Bubble
            align={align}
            // Un message qui n'est fait que de composants V2 ou d'embeds porte
            // déjà son propre cadre (conteneur à barre d'accent) : l'enfermer
            // dans une bulle ferait un cadre dans un cadre. Sinon : le bleu
            // d'accentuation pour le lecteur (`default`), un gris calme pour
            // les autres, un contour pour le bot — une archive se lit
            // longtemps, une seule couleur vive suffit à s'y repérer.
            variant={
              isSelfFramed(message)
                ? "ghost"
                : mine
                  ? "default"
                  : author?.is_bot
                    ? "outline"
                    : "muted"
            }
            data-message-id={message.id}
            className={cn(
              "max-w-full sm:max-w-[85%]",
              // Le cluster de réactions déborde sous la bulle : sans cette
              // marge il recouvrirait la ligne suivante.
              message.reactions.length > 0 && "mb-3",
              matches.has(message.id) && "rounded-3xl ring-2 ring-primary/60"
            )}
          >
            <BubbleContent
              className={cn(
                "flex flex-col gap-2",
                // Une pastille de mention se peint en `primary` sur `primary` :
                // sur la bulle pleine du lecteur, elle disparaissait purement et
                // simplement. On la repeint dans le contraste de ce fond.
                mine &&
                  !isSelfFramed(message) &&
                  "[&_[data-mention]]:bg-primary-foreground/20 [&_[data-mention]]:text-primary-foreground [&_[data-mention]:hover]:bg-primary-foreground/30"
              )}
            >
              {message.reply_to && (
                <ReplyPreview
                  message={message}
                  messages={allMessages}
                  label={label}
                  onJump={onJump}
                  onPrimary={mine && !isSelfFramed(message)}
                />
              )}

              <DiscordMessageBody message={message} />

              {(message.edited_at || message.pinned) && (
                <p
                  className={cn(
                    "flex items-center gap-2 text-[11px]",
                    // Sur la bulle pleine, `muted-foreground` devient illisible :
                    // on atténue la couleur du texte au lieu de la remplacer.
                    mine ? "opacity-70" : "text-muted-foreground"
                  )}
                >
                  {message.edited_at && (
                    <span className="inline-flex items-center gap-1">
                      <PencilIcon className="size-3" />
                      {t("modules.tickets.transcript.edited")}
                    </span>
                  )}
                  {message.pinned && (
                    <span className="inline-flex items-center gap-1">
                      <PinIcon className="size-3" />
                      {t("modules.tickets.transcript.pinned")}
                    </span>
                  )}
                </p>
              )}
            </BubbleContent>

            {message.reactions.length > 0 && (
              <BubbleReactions side="bottom" align={align}>
                {message.reactions.map((reaction, index) => (
                  <Badge key={index} variant="secondary" className="gap-1">
                    {/* Une réaction peut être un émoji du serveur : c'est une
                        image du CDN, pas un caractère. */}
                    <EmojiText text={reaction.emoji} />
                    <span className="tabular-nums">{reaction.count}</span>
                  </Badge>
                ))}
              </BubbleReactions>
            )}
          </Bubble>
          </MessageContextMenu>
        ))}
      </MessageContent>
    </Message>
  )
}

/**
 * Un message sans texte, fait uniquement de composants V2 ou d'embeds, porte
 * déjà son propre cadre : la bulle passerait en double encadrement.
 */
function isSelfFramed(message: TranscriptMessage): boolean {
  if (message.content) return false
  return message.components.length > 0 || message.embeds.length > 0
}

/**
 * Aperçu d'une citation : le markdown y serait illisible sur une seule ligne
 * tronquée (`**gras**`, `### titre`), on le retire plutôt que de le rendre.
 */
function plainPreview(text: string, label: (id: string) => string): string {
  return text
    .replace(/<@!?(\d+)>/g, (_, id: string) => `@${label(id)}`)
    .replace(/<a?:(\w+):\d+>/g, ":$1:")
    .replace(/```[\s\S]*?```/g, "…")
    .replace(/[*_~`>|]/g, "")
    .replace(/^#{1,3}\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Citation du message auquel on répond.
 *
 * Trois sources, dans cet ordre — chacune sait quelque chose que la suivante
 * ignore :
 *
 * 1. **Le message lui-même**, s'il est dans l'archive : la citation devient
 *    cliquable, on saute dessus.
 * 2. **`reference_preview`** (la clé `pr` du corps stocké) : un aperçu autonome
 *    écrit à l'export. Il couvre exactement les cas où le 1 échoue — début
 *    tronqué, message supprimé depuis — et il porte le texte même quand le
 *    message d'origine était une carte sans `content`. Pas de saut possible :
 *    la cible n'est pas montée.
 * 3. **Rien** : Discord n'avait pas su résoudre la référence à l'export. On le
 *    dit, plutôt que d'afficher une citation vide.
 */
function ReplyPreview({
  message,
  messages,
  label,
  onJump,
  onPrimary = false,
}: {
  message: TranscriptMessage
  messages: TranscriptMessage[]
  label: (authorId: string) => string
  onJump: (messageId: string) => void
  /**
   * La citation est-elle posée sur la bulle pleine du lecteur ? `muted-foreground`
   * et la couleur de bordure par défaut y sont presque illisibles : sur ce fond,
   * le contraste se prend sur `primary-foreground`, pas sur les tokens neutres.
   */
  onPrimary?: boolean
}) {
  const { t } = useTranslation()
  const messageId = message.reply_to
  const target = messageId ? messages.find((m) => m.id === messageId) : undefined
  const preview = message.reference_preview

  const quote = cn(
    "border-l-2 pl-2 text-xs",
    onPrimary
      ? "border-primary-foreground/50 text-primary-foreground/80"
      : "text-muted-foreground"
  )

  if (target && messageId) {
    return (
      <button
        type="button"
        onClick={() => onJump(messageId)}
        className={cn(
          quote,
          "flex min-w-0 items-baseline gap-1.5 text-left transition-colors",
          onPrimary ? "hover:text-primary-foreground" : "hover:text-foreground"
        )}
      >
        <span className="shrink-0 font-medium">{label(target.author_id)}</span>
        <span className="truncate">
          {target.content
            ? plainPreview(target.content, label)
            : t("modules.tickets.transcript.noTextContent")}
        </span>
      </button>
    )
  }

  // Le message d'origine a bien existé, il n'existait plus à l'export. C'est une
  // information — souvent celle qu'on cherchait — pas un trou à masquer.
  if (preview?.kind === "deleted") {
    return <p className={cn(quote, "italic")}>{t("modules.tickets.transcript.replyDeleted")}</p>
  }

  if (preview?.kind === "preview") {
    return (
      <div className={cn(quote, "flex min-w-0 items-baseline gap-1.5")}>
        <span className="shrink-0 font-medium">
          {preview.author_id
            ? label(preview.author_id)
            : t("modules.tickets.transcript.unknownAuthor")}
        </span>
        <span className="truncate">
          {preview.content
            ? plainPreview(preview.content, label)
            : t("modules.tickets.transcript.noTextContent")}
        </span>
      </div>
    )
  }

  return <p className={cn(quote, "italic")}>{t("modules.tickets.transcript.replyUnavailable")}</p>
}

/**
 * Un **événement du salon** : épinglage, arrivée, départ, renommage. Une réponse
 * n'en est pas un et ne passe jamais ici — voir `isSystemEvent()`.
 *
 * Deux champs additifs du corps stocké rendent ces lignes utiles plutôt que
 * décoratives : `system_target` nomme la personne **concernée** par un
 * `recipient_add` / `recipient_remove` (sans lui, « quelqu'un a été ajouté »
 * n'apprend rien), et `reference_preview` cite le message épinglé — Discord
 * attache la même référence à un `pin_add` qu'à une réponse.
 */
function SystemRow({
  message,
  label,
}: {
  message: TranscriptMessage
  label: (authorId: string) => string
}) {
  const { t, i18n } = useTranslation()
  const target = message.system_target
  // Une clé `_target` dédiée quand la cible est connue : « X a ajouté Y » et
  // « X a ajouté quelqu'un » sont deux phrases, pas une phrase à trou.
  const base = `modules.tickets.transcript.system.${message.system_type}`
  const key = target && i18n.exists(`${base}_target`) ? `${base}_target` : base
  const known = i18n.exists(key)
  const preview = message.reference_preview

  return (
    <Marker>
      <MarkerIcon>{message.system_type === "pin_add" ? <PinIcon /> : <HashIcon />}</MarkerIcon>
      <MarkerContent className="flex min-w-0 flex-col gap-1 text-xs">
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          {/* Un type système inconnu n'est pas masqué : on montre son identifiant
              plutôt que de faire disparaître une ligne de l'historique. */}
          <span>
            {known
              ? t(key, { user: label(message.author_id), target: target ? label(target) : "" })
              : t("modules.tickets.transcript.system.unknown", {
                  user: label(message.author_id),
                  type: message.system_type,
                })}
          </span>
          <span className="tabular-nums opacity-70">
            {formatTime(message.created_at, i18n.language)}
          </span>
        </span>

        {/* « A épinglé un message » sans dire lequel obligeait à recroiser toute
            la conversation — quand le message y est encore. */}
        {preview?.kind === "preview" && (
          <span className="flex min-w-0 items-baseline gap-1.5 border-l-2 pl-2 text-muted-foreground">
            <span className="shrink-0 font-medium">
              {preview.author_id
                ? label(preview.author_id)
                : t("modules.tickets.transcript.unknownAuthor")}
            </span>
            <span className="truncate">
              {preview.content
                ? plainPreview(preview.content, label)
                : t("modules.tickets.transcript.noTextContent")}
            </span>
          </span>
        )}
      </MarkerContent>
    </Marker>
  )
}

// ─── Propriétés du ticket ─────────────────────────────────────────────────────

function TranscriptProperties({
  transcript,
  authors,
}: {
  transcript: TranscriptDetail
  authors: Map<string, TranscriptAuthor>
}) {
  const { t, i18n } = useTranslation()
  const duration = formatDuration(transcriptDurationSeconds(transcript), t("kit.dayShort"))
  const { owner_id: owner, claimed_by: claimer, closed_by: closer, rating } = transcript
  // Chacun n'est cité qu'une fois : ceux qui ont déjà un rôle ne reviennent pas ici.
  const others = transcript.authors.filter((a) => ![owner, claimer, closer].includes(a.author_id))
  const prop = (key: string) => t(`modules.tickets.transcript.props.${key}`)

  return (
    <>
      {rating && (
        <Property label={t("modules.tickets.ratings.title")}>
          {/* L'appréciation, jamais `n/5` : la personne n'a vu que ces mots. */}
          <Status
            tone={rating.score <= 2 ? "danger" : rating.score >= 4 ? "success" : "neutral"}
            label={t(`modules.tickets.ratings.scores.${rating.score_key}`)}
          />
          {rating.comment && <span className="wrap-break-word">{rating.comment}</span>}
        </Property>
      )}
      <Property label={prop("author")}>
        <Someone id={owner} author={authors.get(owner)} />
      </Property>
      {claimer && (
        <Property label={prop("claimedBy")}>
          <Someone id={claimer} author={authors.get(claimer)} />
        </Property>
      )}
      {closer && closer !== claimer && (
        <Property label={prop("closedBy")}>
          <Someone id={closer} author={authors.get(closer)} />
        </Property>
      )}
      {transcript.close_reason && (
        <Property label={prop("closeReason")}>
          <span className="wrap-break-word">{transcript.close_reason}</span>
        </Property>
      )}
      {transcript.source === "modmail" && (
        <Property label={prop("source")}>{t("modules.tickets.modmail.source")}</Property>
      )}
      <Property label={prop("opened")}>{formatDateTime(transcript.opened_at, i18n.language)}</Property>
      <Property label={prop("closed")}>{formatDateTime(transcript.closed_at, i18n.language)}</Property>
      {duration && <Property label={prop("duration")}>{duration}</Property>}
      {others.length > 0 && (
        <Property label={prop("others")}>
          {others.map((author) => (
            <Someone key={author.author_id} id={author.author_id} author={author} />
          ))}
        </Property>
      )}
      {/* L'équipe a eu un fil privé, le lecteur n'y a pas droit. Le cacher ferait
          croire à une archive incomplète. */}
      {transcript.staff_thread_withheld && !transcript.staff_thread && (
        <Property label={t("modules.tickets.transcript.staffThread")}>
          <span className="text-pretty">{t("modules.tickets.transcript.staffThreadWithheldDescription")}</span>
        </Property>
      )}
    </>
  )
}

/** Clic droit : copier l'identifiant. Qui n'a rien écrit n'est pas dans l'archive : son profil le nomme. */
function Someone({ id, author }: { id: string; author?: TranscriptAuthor }) {
  const profile = useUserProfile(author ? null : id).data
  const name = author ? authorName(author, id) : (profile?.display_name ?? id)
  return (
    <UserContextMenu userId={id} label={name}>
      <div className="min-w-0">
        <Person name={name} image={author ? author.avatar_url : profile?.avatar_url} />
      </div>
    </UserContextMenu>
  )
}

// ─── Dates et export ──────────────────────────────────────────────────────────

function formatDateTime(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })
}

function formatTime(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
}

function formatDay(date: Date, locale: string): string {
  return date.toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

/**
 * Export texte — une archive lisible hors du dashboard, sans dépendance. Le
 * thread privé de l'équipe n'y figure que s'il a été servi (donc seulement pour
 * un lecteur staff) : l'export ne doit pas être une porte dérobée.
 */
function plainTextExport(
  transcript: TranscriptDetail,
  label: (authorId: string) => string,
  locale: string
): string {
  const lines: string[] = [
    `Ticket #${transcript.ticket_number}`,
    transcript.category_name ?? "",
    `${formatDateTime(transcript.opened_at, locale)} → ${formatDateTime(transcript.closed_at, locale)}`,
    "",
  ]

  const render = (messages: TranscriptMessage[]) => {
    for (const message of messages) {
      const time = formatDateTime(message.created_at, locale)
      const body = message.content ?? ""
      lines.push(`[${time}] ${label(message.author_id)}: ${body}`)
      for (const attachment of message.attachments) {
        lines.push(`    📎 ${attachment.filename}${attachment.url ? ` — ${attachment.url}` : ""}`)
      }
    }
  }

  render(transcript.messages)

  if (transcript.staff_thread) {
    lines.push("", "— Staff thread —", "")
    render(transcript.staff_thread)
  }

  if (transcript.internal?.length) {
    lines.push("", "— Internal messages —", "")
    render(transcript.internal)
  }

  return lines.join("\n")
}
