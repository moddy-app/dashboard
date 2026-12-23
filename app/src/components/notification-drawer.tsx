import { useEffect, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { DiscordMarkup } from "@/components/discord-markup"
import { EmptyState, ErrorState, LoadMore, Notice } from "@/components/kit"
import { BackIcon, BellIcon, ExternalIcon } from "@/components/kit/icons"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Skeleton } from "@/components/ui/skeleton"
import { VerifiedBadge } from "@/components/verified-badge"
import { useMediaQuery } from "@/hooks/use-media-query"
import type { InboxNotification, NotificationsState } from "@/hooks/useNotifications"
import { getGuildIconUrl, type User } from "@/lib/auth"
import { relativeTime } from "@/lib/cases"
import { degradeDiscordSyntax, notificationOrigin } from "@/lib/notifications"
import { cn } from "@/lib/utils"

// Boîte de réception : la liste, puis le message ouvert à sa place. Le contenu
// arrive déjà résolu par l'API, il n'y a rien à substituer ici.

/** Le texte vient d'un admin de serveur : `DiscordMarkup` le rend sans jamais injecter de HTML. */
const MARKUP = cn(
  "text-base leading-6 wrap-break-word whitespace-pre-wrap",
  "[&_:is(h1,h2,h3)]:font-medium [&_h1]:text-lg [&_small]:text-sm [&_small]:text-muted-foreground",
  "[&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_a]:text-link [&_a]:underline",
  "[&_code]:rounded-md [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-sm"
)

/** Qui envoie : un serveur, un service de Moddy, ou Moddy tout court. */
function useSender(notification: InboxNotification) {
  const { t, i18n } = useTranslation()
  const origin = notificationOrigin(notification)
  if (origin.type === "guild") {
    const { source } = origin
    return {
      name: source.guild_name ?? t("notifications.origin.server"),
      image: getGuildIconUrl(source.guild_id as string, source.guild_icon),
      verified: source.verified || source.official,
      href: source.guild_url,
    }
  }
  const moddy = t("notifications.origin.moddy", { lng: notification.locale || i18n.language })
  return {
    name: (origin.type === "service" && origin.source.service_label) || moddy,
    image: "/favicon.svg",
    verified: false,
    href: null,
  }
}

function useDegrade(notification: InboxNotification, user: User | null) {
  const { t, i18n } = useTranslation()
  // Les mots ajoutés autour du message suivent sa langue, pas celle du lecteur.
  const lng = notification.locale || i18n.language
  // Figé à l'ouverture : lire l'heure pendant le rendu le rendrait impur.
  const [now] = useState(() => Date.now())
  return (text: string) =>
    degradeDiscordSyntax(text, {
      locale: lng,
      now,
      labels: {
        user: t("notifications.mention.user", { lng }),
        role: t("notifications.mention.role", { lng }),
        channel: t("notifications.mention.channel", { lng }),
      },
      selfId: user?.user_id,
      selfName: user?.global_name ?? user?.username,
    })
}

function SenderAvatar({ name, image }: { name: string; image: string | null }) {
  return (
    <Avatar className="size-10">
      {image && <AvatarImage src={image} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback>{name.slice(0, 2).toUpperCase()}</AvatarFallback>
    </Avatar>
  )
}

/** Première ligne d'un message, sans sa mise en forme. */
const excerpt = (text: string) =>
  text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<a?:(\w+):\d+>/g, ":$1:")
    .replace(/^\s*(#{1,3}|-#|>|[-*])\s+/gm, "")
    .replace(/[*_~`|]{2,}|`/g, "")
    .replace(/\s+/g, " ")
    .trim()

interface RowProps {
  notification: InboxNotification
  user: User | null
  onOpen: () => void
}

function Row({ notification, user, onOpen }: RowProps) {
  const { t, i18n } = useTranslation()
  const sender = useSender(notification)
  const degrade = useDegrade(notification, user)
  const { content, read } = notification
  const text = excerpt(degrade(content.body || content.sections[0]?.body || ""))
  return (
    <button
      type="button"
      onClick={onOpen}
      className="-mx-4 flex items-start gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-accent/60 focus-visible:bg-accent"
    >
      <SenderAvatar {...sender} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline gap-3">
          <span className={cn("min-w-0 flex-1 truncate text-base leading-6", !read && "font-medium")}>
            {content.title || sender.name}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">{relativeTime(notification.created_at, i18n.language)}</span>
        </span>
        <span className="flex items-start gap-3">
          <span className="line-clamp-2 min-w-0 flex-1 text-muted-foreground">
            {content.title && <span className="text-foreground">{sender.name}</span>}
            {content.title && text && " · "}
            {text}
          </span>
          {!read && (
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary">
              <span className="sr-only">{t("notifications.unread")}</span>
            </span>
          )}
        </span>
      </span>
    </button>
  )
}

const DAY = 86_400_000

/** Aujourd'hui, les sept derniers jours, puis le reste. */
function byPeriod(items: InboxNotification[], now: number) {
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  const periodOf = (n: InboxNotification) => {
    const at = Date.parse(n.created_at)
    return at >= midnight ? "today" : at >= midnight - 6 * DAY ? "week" : "older"
  }
  return (["today", "week", "older"] as const)
    .map((period) => ({ period, items: items.filter((n) => periodOf(n) === period) }))
    .filter((g) => g.items.length > 0)
}

function List({ state, user, onOpen }: { state: NotificationsState; user: User | null; onOpen: (id: string) => void }) {
  const { t } = useTranslation()
  const [now] = useState(() => Date.now())

  if (state.loading) {
    return (
      <Card role="status" aria-label={t("kit.loading")} className="gap-0 divide-y px-4 py-0 shadow-xs ring-0">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 py-4">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-4/5" />
            </div>
          </div>
        ))}
      </Card>
    )
  }
  if (state.error) return <ErrorState message={t("notifications.loadError")} onRetry={state.refresh} />
  if (state.notifications.length === 0) {
    return <EmptyState icon={BellIcon} title={t("notifications.empty")} description={t("notifications.emptyDescription")} />
  }
  return (
    <>
      {byPeriod(state.notifications, now).map(({ period, items }) => (
        <section key={period} aria-label={t(`notifications.period.${period}`)} className="flex flex-col gap-2">
          <h3 className="px-4 font-medium text-muted-foreground">{t(`notifications.period.${period}`)}</h3>
          <Card className="gap-0 divide-y px-4 py-0 shadow-xs ring-0">
            {items.map((n) => (
              <Row key={n.id} notification={n} user={user} onOpen={() => onOpen(n.id)} />
            ))}
          </Card>
        </section>
      ))}
      {state.hasMore && <LoadMore key={state.notifications.length} onVisible={state.loadMore} />}
    </>
  )
}

function Reader({ notification, user }: { notification: InboxNotification; user: User | null }) {
  const { t, i18n } = useTranslation()
  const sender = useSender(notification)
  const degrade = useDegrade(notification, user)
  const { content, delivery } = notification
  const lng = notification.locale || i18n.language
  const date = new Date(notification.created_at).toLocaleString(i18n.language, { dateStyle: "long", timeStyle: "short" })
  // Un message privé refusé par Discord : c'est ici, et seulement ici, qu'on l'apprend.
  const undelivered = delivery.discord?.status === "failed" || delivery.discord?.status === "skipped" ? delivery.discord.status : null

  return (
    <>
      <div className="flex items-center gap-3 px-4">
        <SenderAvatar {...sender} />
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1.5">
            {sender.href ? (
              <a href={sender.href} target="_blank" rel="noopener noreferrer" className="truncate text-base leading-6 font-medium hover:underline">
                {sender.name}
              </a>
            ) : (
              <span className="truncate text-base leading-6 font-medium">{sender.name}</span>
            )}
            {sender.verified && <VerifiedBadge kind="official" />}
          </span>
          <time dateTime={notification.created_at} className="text-muted-foreground">
            {date}
          </time>
        </div>
      </div>

      <Card className="relative gap-4 px-5 py-5 shadow-xs ring-0">
        {/* Couleur choisie par le serveur : une donnée. */}
        {content.accent_color && (
          <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: content.accent_color }} />
        )}
        {content.title && (
          <h3 className="flex items-center gap-2 text-lg leading-7 font-medium">
            {content.icon_url && <img src={content.icon_url} alt="" referrerPolicy="no-referrer" className="size-5 shrink-0" />}
            <span className="min-w-0 wrap-break-word">{content.title}</span>
          </h3>
        )}
        {content.body && (
          <div className={MARKUP}>
            <DiscordMarkup text={degrade(content.body)} />
          </div>
        )}
        {content.sections.map((section, i) => (
          <div key={i} className="flex flex-col gap-1">
            {section.title && <h4 className="text-base leading-6 font-medium">{section.title}</h4>}
            {section.body && (
              <div className={MARKUP}>
                <DiscordMarkup text={degrade(section.body)} />
              </div>
            )}
          </div>
        ))}
        {content.links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {content.links.map((link, i) => (
              <Button key={i} variant={i === 0 ? "default" : "outline"} asChild>
                <a href={link.url} target="_blank" rel="noopener noreferrer">
                  {link.label || link.url}
                  <ExternalIcon data-icon="inline-end" />
                </a>
              </Button>
            ))}
          </div>
        )}
        {content.footer && <p className="text-muted-foreground">{content.footer}</p>}
      </Card>

      {undelivered && (
        <Notice tone={undelivered === "failed" ? "warning" : "info"} title={t(`notifications.delivery.${undelivered}`, { lng })} />
      )}
    </>
  )
}

interface NotificationDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  state: NotificationsState
  user: User | null
}

export function NotificationDrawer({ open, onOpenChange, state, user }: NotificationDrawerProps) {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery("(min-width: 768px)")
  const [reading, setReading] = useState<string | null>(null)
  const current = state.notifications.find((n) => n.id === reading)

  // Ouvrir la boîte la remet à jour : pas de bouton pour ça.
  const { refresh } = state
  useEffect(() => {
    if (open) refresh()
  }, [open, refresh])

  const change = (next: boolean) => {
    onOpenChange(next)
    if (!next) setReading(null)
  }

  const body = (Title: typeof DialogTitle | typeof DrawerTitle): ReactNode => (
    <>
      <header className={cn("flex h-16 shrink-0 items-center gap-1", current ? "pl-4" : "pl-8", isDesktop ? "pr-14" : "pr-4")}>
        {current && (
          <Button type="button" variant="ghost" size="icon" onClick={() => setReading(null)} aria-label={t("notifications.back")}>
            <BackIcon />
          </Button>
        )}
        <Title className="min-w-0 flex-1 truncate text-xl font-medium">{t("notifications.title")}</Title>
        {!current && state.unreadCount > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={state.markAllRead} className="text-link hover:text-link">
            {t("notifications.markAllAsRead")}
          </Button>
        )}
      </header>
      {/* La clé rejoue le fondu et repart du haut à chaque message ouvert. */}
      <div
        key={current?.id ?? "list"}
        className="flex min-h-0 flex-1 animate-in flex-col gap-5 overflow-y-auto px-4 pt-1 pb-6 duration-200 fade-in-0 motion-reduce:animate-none *:shrink-0"
      >
        {current ? (
          <Reader notification={current} user={user} />
        ) : (
          <List
            state={state}
            user={user}
            onOpen={(id) => {
              state.markRead(id)
              setReading(id)
            }}
          />
        )}
      </div>
    </>
  )

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={change}>
        <DialogContent
          data-kit-modal
          aria-describedby={undefined}
          className="flex max-h-[min(720px,calc(100dvh-4rem))] min-h-96 flex-col gap-0 overflow-hidden bg-background p-0 sm:max-w-[600px]"
        >
          {body(DialogTitle)}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Drawer open={open} onOpenChange={change}>
      <DrawerContent data-kit-modal aria-describedby={undefined} className="h-[90dvh] px-0 before:bg-background">
        {body(DrawerTitle)}
      </DrawerContent>
    </Drawer>
  )
}
